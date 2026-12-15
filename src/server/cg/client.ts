// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — the one CoinGecko client of the repo (server only).
//
// Plans, picked from the environment (never from the request):
//   · COINGECKO_API_KEY set (default plan 'pro') → https://pro-api.coingecko.com/api/v3,
//     header x-cg-pro-api-key. Token-level OHLCV and token trades (all pools) are available.
//   · COINGECKO_API_KEY + COINGECKO_API_PLAN=demo → https://api.coingecko.com/api/v3,
//     header x-cg-demo-api-key (pool-level on-chain data only).
//   · no key → public GeckoTerminal API (https://api.geckoterminal.com/api/v2, ~30 calls/min)
//     for on-chain data and the public CoinGecko API for /coins, so a fresh clone works.
//
// Fair use: a per-host request budget per minute (COINGECKO_BUDGET_PER_MIN), an in-memory cache per URL (TTL chosen by
// the caller), one request in flight per URL, one retry honouring Retry-After (short waits
// only), a timeout, and stale-on-error from the cache. The key travels only in the header:
// no error, log or response ever carries it (errors carry code, status and path only).
// ═══════════════════════════════════════════════════════════════════

import type { DataSource } from '@/open/contracts'

export type CgPlan = 'pro' | 'demo' | 'public'

export const CG_PRO_BASE = 'https://pro-api.coingecko.com/api/v3'
export const CG_PUBLIC_BASE = 'https://api.coingecko.com/api/v3'
export const GT_PUBLIC_BASE = 'https://api.geckoterminal.com/api/v2'

export type CgErrorCode = 'cg_rate_limited' | 'cg_http' | 'cg_timeout' | 'cg_network' | 'cg_bad_json'

export class CgApiError extends Error {
  constructor(
    public readonly code: CgErrorCode,
    public readonly status: number | null,
    path: string,
    public readonly retryAfterMs: number | null = null,
  ) {
    // Code, status and the path without its query: never the key, never a full URL.
    super(`${code}${status != null ? ` ${status}` : ''} ${path.split('?')[0]}`)
    this.name = 'CgApiError'
  }
}

export interface CgGetOpts {
  /** Keep the response this long (ms). 0 = no cache. */
  ttlMs?: number
  /** On an upstream error, serve a cached copy up to this old (ms). Default 10 × ttlMs. */
  staleMs?: number
}

export interface CgClient {
  plan(): CgPlan
  /** Attribution value of the contract (`DataSource`). */
  source(): DataSource
  hasKey(): boolean
  /** True when token-level OHLCV and token trades (all pools of a token) are available. */
  tokenLevel(): boolean
  /** On-chain path in GeckoTerminal form, e.g. `/networks/solana/tokens/<addr>/trades`. */
  onchain<T = unknown>(path: string, opts?: CgGetOpts): Promise<T>
  /** Coins API path, e.g. `/coins/markets?vs_currency=usd`. */
  coins<T = unknown>(path: string, opts?: CgGetOpts): Promise<T>
  /** Requests sent in the last minute, per host (tests and diagnostics). */
  usage(): Record<string, number>
}

export interface CgClientDeps {
  fetch?: typeof fetch
  now?: () => number
  sleep?: (ms: number) => Promise<void>
  /** Reads the key, plan and optional budget override. Default: process.env. */
  env?: () => { key: string; plan: string; budgetPerMin?: string }
  requestTimeoutMs?: number
  /**
   * One line per request that actually leaves the process (cache hits and joined flights are silent):
   * host, path, status and time — never the key, which only travels in a header.
   * Default: console.log when OPEN_CG_LOG=1, else nothing.
   */
  log?: ((line: string) => void) | null
}

const MINUTE = 60_000
const CACHE_MAX_ENTRIES = 800
/** Longest Retry-After we wait for inside one request; longer ⇒ error with retryAfterMs. */
const MAX_INLINE_WAIT_MS = 3_000
/** Longest wait for a free slot of the per-minute budget. */
const MAX_QUEUE_WAIT_MS = 3_000
const RATE_LIMIT_FALLBACK_MS = 30_000

/** Requests per minute we allow ourselves per host (below each plan's limit). */
export const DEFAULT_BUDGET: Readonly<Record<string, number>> = {
  'pro': 400,
  'demo': 25,
  // GeckoTerminal documents ~30/min but answered 429 after ~11 calls in one minute when measured.
  'gt-public': 12,
  'cg-public': 8,
}

const KEYED_HOSTS = new Set(['pro', 'demo'])
const MAX_BUDGET = 10_000

/**
 * Budget per minute for a host, from COINGECKO_BUDGET_PER_MIN (a positive integer).
 * Keyed plans (pro/demo): the value replaces the default, up or down — a deployment that
 * shares its key (like the public demo) caps itself, a bigger plan can raise it.
 * Keyless public APIs: the value can only lower the default (their limit is not ours).
 * Unset or malformed ⇒ the default of the plan.
 */
export function budgetPerMinute(host: string, raw: string | undefined | null): number {
  const base = DEFAULT_BUDGET[host] ?? 25
  const s = String(raw ?? '').trim()
  if (!/^\d+$/.test(s)) return base
  const n = Math.min(MAX_BUDGET, Number(s))
  if (n < 1) return base
  return KEYED_HOSTS.has(host) ? n : Math.min(n, base)
}

/** Retry-After in seconds or as an HTTP date ⇒ ms; missing or bad ⇒ fallback. */
export function parseRetryAfterMs(raw: string | null, fallbackMs: number, nowMs: number): number {
  if (!raw) return fallbackMs
  const s = raw.trim()
  if (/^\d+(\.\d+)?$/.test(s)) return Math.min(10 * MINUTE, Math.round(Number(s) * 1000))
  const t = Date.parse(s)
  return Number.isFinite(t) ? Math.min(10 * MINUTE, Math.max(0, t - nowMs)) : fallbackMs
}

interface CgEnv { key: string; plan: string; budgetPerMin?: string }

function defaultEnv(): CgEnv {
  return {
    key: String(process.env.COINGECKO_API_KEY ?? '').trim(),
    plan: String(process.env.COINGECKO_API_PLAN ?? '').trim().toLowerCase(),
    budgetPerMin: process.env.COINGECKO_BUDGET_PER_MIN,
  }
}

interface CacheEntry { at: number; ttlMs: number; staleMs: number; value: unknown }

interface Target { url: string; host: string; headers: Record<string, string> }

export function createCgClient(deps: CgClientDeps = {}): CgClient {
  const doFetch = deps.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a))
  const now = deps.now ?? Date.now
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const readEnv = deps.env ?? defaultEnv
  const timeoutMs = deps.requestTimeoutMs ?? 8_000
  const log = deps.log !== undefined ? deps.log : process.env.OPEN_CG_LOG === '1' ? (line: string) => console.log(line) : null

  const stamps = new Map<string, number[]>()
  const pausedUntil = new Map<string, number>()
  const cache = new Map<string, CacheEntry>()
  const inflight = new Map<string, Promise<unknown>>()

  const planOf = (): CgPlan => {
    const { key, plan } = readEnv()
    if (!key) return 'public'
    return plan === 'demo' ? 'demo' : 'pro'
  }

  function target(kind: 'onchain' | 'coins', path: string): Target {
    const { key } = readEnv()
    const plan = planOf()
    const accept = { accept: 'application/json' }
    if (plan === 'pro') {
      return { url: `${CG_PRO_BASE}${kind === 'onchain' ? '/onchain' : ''}${path}`, host: 'pro', headers: { ...accept, 'x-cg-pro-api-key': key } }
    }
    if (plan === 'demo') {
      return { url: `${CG_PUBLIC_BASE}${kind === 'onchain' ? '/onchain' : ''}${path}`, host: 'demo', headers: { ...accept, 'x-cg-demo-api-key': key } }
    }
    return kind === 'onchain'
      ? { url: `${GT_PUBLIC_BASE}${path}`, host: 'gt-public', headers: accept }
      : { url: `${CG_PUBLIC_BASE}${path}`, host: 'cg-public', headers: accept }
  }

  function prune(host: string, t: number): number[] {
    let list = stamps.get(host)
    if (!list) { list = []; stamps.set(host, list) }
    while (list.length > 0 && list[0] <= t - MINUTE) list.shift()
    return list
  }

  async function takeSlot(host: string, path: string): Promise<void> {
    const started = now()
    for (;;) {
      const t = now()
      const paused = pausedUntil.get(host) ?? 0
      if (t < paused) throw new CgApiError('cg_rate_limited', 429, path, paused - t)
      const list = prune(host, t)
      if (list.length < budgetPerMinute(host, readEnv().budgetPerMin)) { list.push(t); return }
      const wait = list[0] + MINUTE - t + 1
      if (t + wait - started > MAX_QUEUE_WAIT_MS) throw new CgApiError('cg_rate_limited', null, path, wait)
      await sleep(wait)
    }
  }

  async function once(tg: Target, path: string): Promise<{ ok: true; value: unknown } | { ok: false; err: CgApiError; retryInMs: number | null }> {
    await takeSlot(tg.host, path)
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    const started = now()
    let res: Response
    try {
      res = await doFetch(tg.url, { headers: tg.headers, signal: ctrl.signal, redirect: 'error', cache: 'no-store' })
    } catch (e: unknown) {
      clearTimeout(timer)
      const aborted = ctrl.signal.aborted || (e as { name?: string })?.name === 'AbortError'
      log?.(`[cg] ${tg.host} ${path} ${aborted ? 'timeout' : 'network-error'} ${now() - started}ms`)
      return { ok: false, err: new CgApiError(aborted ? 'cg_timeout' : 'cg_network', null, path), retryInMs: 300 }
    }
    log?.(`[cg] ${tg.host} ${path} ${res.status} ${now() - started}ms`)
    try {
      if (res.status === 429) {
        const wait = parseRetryAfterMs(res.headers.get('retry-after'), RATE_LIMIT_FALLBACK_MS, now())
        void res.body?.cancel().catch(() => {})
        if (wait > MAX_INLINE_WAIT_MS) pausedUntil.set(tg.host, now() + wait)
        return { ok: false, err: new CgApiError('cg_rate_limited', 429, path, wait), retryInMs: wait <= MAX_INLINE_WAIT_MS ? wait : null }
      }
      if (!res.ok) {
        void res.body?.cancel().catch(() => {})
        return { ok: false, err: new CgApiError('cg_http', res.status, path), retryInMs: res.status >= 500 ? 400 : null }
      }
      try {
        return { ok: true, value: await res.json() }
      } catch {
        return { ok: false, err: new CgApiError('cg_bad_json', res.status, path), retryInMs: null }
      }
    } finally {
      clearTimeout(timer)
    }
  }

  async function request(tg: Target, path: string): Promise<unknown> {
    const first = await once(tg, path)
    if (first.ok) return first.value
    if (first.retryInMs === null) throw first.err
    await sleep(first.retryInMs)
    const second = await once(tg, path)
    if (second.ok) return second.value
    throw second.err
  }

  function remember(url: string, entry: CacheEntry): void {
    if (cache.has(url)) cache.delete(url)
    while (cache.size >= CACHE_MAX_ENTRIES) {
      const oldest = cache.keys().next().value
      if (oldest === undefined) break
      cache.delete(oldest)
    }
    cache.set(url, entry)
  }

  function get<T>(kind: 'onchain' | 'coins', path: string, opts: CgGetOpts = {}): Promise<T> {
    const tg = target(kind, path)
    const ttlMs = Math.max(0, opts.ttlMs ?? 0)
    const staleMs = Math.max(ttlMs, opts.staleMs ?? ttlMs * 10)
    const hit = cache.get(tg.url)
    if (hit && now() - hit.at < hit.ttlMs) return Promise.resolve(hit.value as T)
    const running = inflight.get(tg.url)
    if (running) return running as Promise<T>
    const p = request(tg, path).then(
      (value) => {
        if (ttlMs > 0) remember(tg.url, { at: now(), ttlMs, staleMs, value })
        return value
      },
      (err: unknown) => {
        // Stale-on-error: a recent copy beats an error page on the chart.
        const old = cache.get(tg.url)
        if (old && now() - old.at < old.staleMs) return old.value
        throw err
      },
    ).finally(() => { inflight.delete(tg.url) })
    inflight.set(tg.url, p)
    return p as Promise<T>
  }

  return {
    plan: planOf,
    source(): DataSource {
      const p = planOf()
      return p === 'pro' ? 'coingecko-pro' : p === 'demo' ? 'coingecko-demo' : 'geckoterminal-public'
    },
    hasKey: () => readEnv().key !== '',
    tokenLevel: () => planOf() === 'pro',
    onchain: (path, opts) => get('onchain', path, opts),
    coins: (path, opts) => get('coins', path, opts),
    usage() {
      const out: Record<string, number> = {}
      for (const host of stamps.keys()) out[host] = prune(host, now()).length
      return out
    },
  }
}

// One client per server process (one budget and one cache for every route).
const GLOBAL_KEY = '__tpoCgClient'

/** The process-wide client. */
export function getCgClient(): CgClient {
  const g = globalThis as unknown as Record<string, CgClient | undefined>
  if (!g[GLOBAL_KEY]) g[GLOBAL_KEY] = createCgClient()
  return g[GLOBAL_KEY] as CgClient
}

/** Tests only: swap (or clear with null) the process-wide client. */
export function __setCgClientForTests(c: CgClient | null): void {
  const g = globalThis as unknown as Record<string, CgClient | undefined>
  if (c) g[GLOBAL_KEY] = c
  else delete g[GLOBAL_KEY]
}
