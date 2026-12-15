// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — GET /api/open/liq-heatmap?asset=&tf=&from=&to= (logic, testable)
//
// The route file only wires this to the real CoinGecko client. Here: parameter checks,
// the 60 s response cache (keyed by the snapped window, so panning reuses it), CDN
// headers and clear JSON errors.
// ═══════════════════════════════════════════════════════════════════

import { LIQ_ASSETS, type LiqAsset, type LiqHeatmapResponse } from '@/open/contracts'
import { LOOKBACK_MS, buildLiqModel, longShareFromFunding, modelSentence } from './model'
import { CgApiError } from '@/server/cg/client'
import { LiqDataError, type LiqMarketData } from './data'

const MIN_TF_MS = 60_000
const MAX_TF_MS = 7 * 86_400_000
export const DEFAULT_TF_MS = 3_600_000
/** Widest window one request may ask for. */
export const MAX_SPAN_MS = 30 * 86_400_000
/** CoinGecko candles cover 30 days; the first LOOKBACK_MS of them only feed older positions. */
export const DATA_HORIZON_MS = 30 * 86_400_000 - LOOKBACK_MS
const MAX_FUTURE_MS = 7 * 86_400_000
/** Most columns per response (the column width grows in whole timeframes to stay under it). */
export const MAX_COLS = 180
const DEFAULT_COLS = 150
const CACHE_TTL_MS = 60_000
const CACHE_MAX = 200

export const CACHE_HEADER_OK = 'public, s-maxage=60, stale-while-revalidate=120'

export interface LiqParams {
  asset: LiqAsset
  tf: number
  from: number
  to: number
  colMs: number
}

export type LiqParamsResult = { ok: true; value: LiqParams } | { ok: false; status: number; code: string; message: string }

function intParam(raw: string | null): number | null | undefined {
  if (raw === null || raw.trim() === '') return undefined
  if (!/^\d{1,16}$/.test(raw.trim())) return null
  return Number(raw.trim())
}

/** Validates and snaps the query to whole columns. */
export function parseLiqParams(search: URLSearchParams, now: number): LiqParamsResult {
  const bad = (status: number, code: string, message: string): LiqParamsResult => ({ ok: false, status, code, message })
  const assetRaw = (search.get('asset') ?? '').trim().toUpperCase()
  if (!(LIQ_ASSETS as readonly string[]).includes(assetRaw)) return bad(400, 'bad_asset', `asset must be one of ${LIQ_ASSETS.join(', ')}`)
  const asset = assetRaw as LiqAsset

  const tfRaw = intParam(search.get('tf'))
  if (tfRaw === null) return bad(400, 'bad_tf', 'tf must be the chart timeframe in ms (an integer)')
  const tf = tfRaw ?? DEFAULT_TF_MS
  if (tf < MIN_TF_MS || tf > MAX_TF_MS) return bad(400, 'bad_tf', `tf must be between ${MIN_TF_MS} and ${MAX_TF_MS} ms`)

  const toRaw = intParam(search.get('to'))
  const fromRaw = intParam(search.get('from'))
  if (toRaw === null || fromRaw === null) return bad(400, 'bad_range', 'from and to must be times in ms (integers)')
  const to = toRaw ?? now
  let from = fromRaw ?? to - Math.min(MAX_SPAN_MS, DEFAULT_COLS * tf)
  if (from >= to) return bad(400, 'bad_range', 'from must be before to')
  if (to - from > MAX_SPAN_MS) return bad(400, 'range_too_wide', `the window can span at most ${MAX_SPAN_MS / 86_400_000} days`)
  if (to > now + MAX_FUTURE_MS) return bad(400, 'bad_range', 'to is too far in the future')
  const earliest = now - DATA_HORIZON_MS
  if (to <= earliest) return bad(422, 'out_of_range', `the estimate covers only the last ${Math.floor(DATA_HORIZON_MS / 86_400_000)} days`)
  from = Math.max(from, earliest)

  const colMs = tf * Math.max(1, Math.ceil((to - from) / tf / MAX_COLS))
  const snappedFrom = Math.floor(from / colMs) * colMs
  const snappedTo = Math.ceil(to / colMs) * colMs
  return { ok: true, value: { asset, tf, from: snappedFrom, to: snappedTo, colMs } }
}

/** Response body for one validated request. */
export function buildLiqResponse(p: LiqParams, m: LiqMarketData, now: number): LiqHeatmapResponse {
  const refTime = Math.max(p.from, Math.min(now, p.to - 1))
  const out = buildLiqModel({
    candles: m.candles,
    candleMs: m.candleMs,
    from: p.from,
    to: p.to,
    colMs: p.colMs,
    priceUsd: m.priceUsd,
    refTime,
    openInterestUsd: m.openInterestUsd,
    longShare: longShareFromFunding(m.fundingPct),
    maintenanceMargin: m.maintenanceMargin,
  })
  return {
    asset: p.asset,
    priceUsd: m.priceUsd,
    openInterestUsd: Math.round(m.openInterestUsd),
    exchanges: m.exchanges,
    bucketUsd: out.bucketUsd,
    times: out.times,
    prices: out.prices,
    cells: out.cells,
    longLevels: out.longLevels,
    shortLevels: out.shortLevels,
    model: modelSentence(m.exchanges),
    updatedAt: now,
    source: m.source,
  }
}

export interface LiqHandlerDeps {
  now?: () => number
  loadMarket: (asset: LiqAsset) => Promise<LiqMarketData>
}

function json(body: unknown, status: number, cache: string, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, ...extra },
  })
}

function errorBody(code: string, message: string) {
  return { error: { code, message } }
}

/** The GET handler. Keeps its own 60 s cache of finished responses. */
export function createLiqHeatmapHandler(deps: LiqHandlerDeps): (req: Request) => Promise<Response> {
  const now = deps.now ?? Date.now
  const cache = new Map<string, { at: number; body: string }>()
  const inflight = new Map<string, Promise<string>>()

  return async (req: Request): Promise<Response> => {
    const t = now()
    const parsed = parseLiqParams(new URL(req.url).searchParams, t)
    if (!parsed.ok) return json(errorBody(parsed.code, parsed.message), parsed.status, 'no-store')
    const p = parsed.value
    const key = `${p.asset}|${p.colMs}|${p.from}|${p.to}`

    const hit = cache.get(key)
    if (hit && t - hit.at < CACHE_TTL_MS) {
      return new Response(hit.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': CACHE_HEADER_OK } })
    }
    try {
      let run = inflight.get(key)
      if (!run) {
        run = deps.loadMarket(p.asset)
          .then((m) => JSON.stringify(buildLiqResponse(p, m, now())))
          .finally(() => inflight.delete(key))
        inflight.set(key, run)
      }
      const body = await run
      if (cache.size >= CACHE_MAX) {
        const oldest = cache.keys().next().value
        if (oldest !== undefined) cache.delete(oldest)
      }
      cache.set(key, { at: t, body })
      return new Response(body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': CACHE_HEADER_OK } })
    } catch (e: unknown) {
      if (e instanceof CgApiError && e.code === 'cg_rate_limited') {
        // CoinGecko's own wait when the shared client knows it (1 s … 10 min), else a minute.
        const waitS = e.retryAfterMs != null ? Math.min(600, Math.max(1, Math.ceil(e.retryAfterMs / 1000))) : 60
        return json(errorBody('rate_limited', 'CoinGecko rate limit reached, try again in a minute'), 429, 'public, s-maxage=30', { 'retry-after': String(waitS) })
      }
      if (e instanceof LiqDataError) {
        const msg = e.code === 'no_derivatives' ? 'no perpetual open interest available for this asset right now' : 'no candles available for this asset right now'
        return json(errorBody(e.code, msg), 502, 'public, s-maxage=15')
      }
      return json(errorBody('upstream_error', 'the market data provider did not answer, try again shortly'), 502, 'public, s-maxage=15')
    }
  }
}
