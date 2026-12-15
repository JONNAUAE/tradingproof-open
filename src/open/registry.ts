// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — asset registry (shared contract, see src/open/contracts.ts)
//
//   registerOpenAsset(item) — the chart learns an asset id: ticker / name to show, price decimals and
//                             step from its price, and for on-chain tokens (OC_…) the tape order flow
//                             spec (footprint row, tick, big-trade threshold; no order book: wallUsd 0).
//   openAsset(item)         — registerOpenAsset + switch the chart to it.
//
// The chart code resolves ids through two runtime hooks in packages/types (setRuntimeSymbolResolver,
// setRuntimeOfCgSpecResolver): an OC_ id then behaves like TradingProof's tape-only CoinGecko pairs
// (order flow from trades, no book) and a CG_ id like a candles-only pair. Registered items are kept in
// localStorage so a reload (or a shared link) shows the ticker before the lists load; an id that was
// never registered still resolves, with a short label from its address / coin id — never the hex id.
// ═══════════════════════════════════════════════════════════════════
import {
  CG_ATTRIBUTION_TEXT,
  setRuntimeOfCgSpecResolver,
  setRuntimeSymbolResolver,
  type OfSymbolSpec,
  type SymbolMeta,
} from '@tp/types'
import { decodeOpenSymbol, encodeOpenSymbol } from './symbols'
import type { MarketItem } from './contracts'
import { footprintBin, priceDecimals, priceStep } from './bins'
import { clampLabel } from './shell/format'

// ─── Pure sizing rules (unit-tested in registry.test.ts and bins.test.ts) ──
// Price decimals, price step and the footprint step live in ./bins (shared with the server).
export { footprintBin, niceStep, priceDecimals, priceStep } from './bins'

/**
 * "Big trade" threshold in US$, scaled with the pool liquidity (0.05 % of it), so a thin meme pool and
 * a deep one both show their few outsized prints. Falls back to 24 h volume, then to US$5,000.
 */
export function bigTradeUsdFor(liquidityUsd: number | null | undefined, volume24hUsd: number | null | undefined): number {
  const clamp = (v: number) => Math.round(Math.min(100_000, Math.max(250, v)))
  if (typeof liquidityUsd === 'number' && Number.isFinite(liquidityUsd) && liquidityUsd > 0) return clamp(liquidityUsd * 0.0005)
  if (typeof volume24hUsd === 'number' && Number.isFinite(volume24hUsd) && volume24hUsd > 0) return clamp(volume24hUsd * 0.0002)
  return 5_000
}

/** Label for an id that was never registered: never the hex id. */
export function fallbackTicker(id: string): string {
  const s = decodeOpenSymbol(id)
  if (!s) return id
  if (s.kind === 'coin') return s.coinId.toUpperCase().slice(0, 12)
  const a = s.address
  return a.length > 10 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a
}

/** Longest ticker the chart shows (code points, with the ellipsis); API tickers can be any length. */
export const TICKER_MAX = 14
/** Longest asset name the chart shows. */
export const NAME_MAX = 48

/** The chart's symbol meta for an Open asset (pure). */
export function symbolMetaFor(id: string, item: Pick<MarketItem, 'ticker' | 'name' | 'priceUsd'> | null): SymbolMeta {
  const ticker = clampLabel((item?.ticker || fallbackTicker(id)).toUpperCase(), TICKER_MAX)
  const decimals = priceDecimals(item?.priceUsd)
  return {
    id,
    display: ticker,
    assetClass: 'crypto',
    source: 'coingecko',
    quotePrecision: decimals,
    pipSize: priceStep(decimals),
    session: '24/7',
    providerSymbol: `${ticker}/USD`,
    name: clampLabel(item?.name || ticker, NAME_MAX),
    precisionSource: 'price',
    attribution: CG_ATTRIBUTION_TEXT,
  }
}

/** The tape-only order flow spec of an on-chain token (pure). Null for a candles-only coin. */
export function ofSpecFor(id: string, item: Pick<MarketItem, 'ticker' | 'name' | 'priceUsd' | 'liquidityUsd' | 'volume24hUsd'> | null): OfSymbolSpec | null {
  const s = decodeOpenSymbol(id)
  if (!s || s.kind !== 'onchain') return null
  const label = clampLabel(item?.name || item?.ticker || fallbackTicker(id), NAME_MAX)
  return {
    symbol: id,
    name: { es: label, en: label },
    group: 'crypto',
    tick: priceStep(priceDecimals(item?.priceUsd)),
    bin: footprintBin(item?.priceUsd),
    bigTradeUsd: bigTradeUsdFor(item?.liquidityUsd, item?.volume24hUsd),
    wallUsd: 0,
    core: false,
  }
}

// ─── Registry ───────────────────────────────────────────────────────

const STORAGE_KEY = 'tpo:assets:v1'
const STORAGE_MAX = 60

type StoredItem = Pick<MarketItem, 'id' | 'ticker' | 'name' | 'priceUsd' | 'liquidityUsd' | 'volume24hUsd' | 'network' | 'address' | 'coinId' | 'image' | 'hasOrderFlow'>

const items = new Map<string, StoredItem>()
const metaCache = new Map<string, SymbolMeta>()
const specCache = new Map<string, OfSymbolSpec | null>()
let installed = false

function slim(item: MarketItem): StoredItem {
  const { id, ticker, name, priceUsd, liquidityUsd, volume24hUsd, network, address, coinId, image, hasOrderFlow } = item
  return { id, ticker, name, priceUsd, liquidityUsd, volume24hUsd, network, address, coinId, image, hasOrderFlow }
}

// Ids of the known assets, most recent first (a stable snapshot for useSyncExternalStore).
// Not frozen: chart menus receive these arrays as `string[]`.
const EMPTY_IDS: readonly string[] = []
let idsSnapshot: readonly string[] = EMPTY_IDS
const idListeners = new Set<() => void>()

function refreshIds(): void {
  idsSnapshot = [...items.keys()].reverse()
  for (const l of [...idListeners]) {
    try { l() } catch { /* a broken listener does not stop the others */ }
  }
}

/** Known Open asset ids, most recent first. Same reference until the set changes. */
export function openAssetIds(): readonly string[] {
  return idsSnapshot
}

/** Server snapshot (no storage there). */
export function emptyOpenAssetIds(): readonly string[] {
  return EMPTY_IDS
}

export function subscribeOpenAssets(cb: () => void): () => void {
  idListeners.add(cb)
  return () => { idListeners.delete(cb) }
}

function loadStored(): void {
  if (typeof localStorage === 'undefined') return
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const list = raw ? (JSON.parse(raw) as StoredItem[]) : []
    if (!Array.isArray(list)) return
    for (const it of list) {
      if (it && typeof it.id === 'string' && decodeOpenSymbol(it.id)) items.set(it.id.toUpperCase(), it)
    }
  } catch { /* corrupt or blocked storage: start empty */ }
  refreshIds()
}

function saveStored(): void {
  if (typeof localStorage === 'undefined') return
  try {
    const list = [...items.values()].slice(-STORAGE_MAX)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch { /* quota / private mode: memory only */ }
}

function resolveMeta(id: string): SymbolMeta | null {
  if (!id.startsWith('OC_') && !id.startsWith('CG_')) return null
  const hit = metaCache.get(id)
  if (hit) return hit
  if (!decodeOpenSymbol(id)) return null
  const meta = symbolMetaFor(id, items.get(id) ?? null)
  metaCache.set(id, meta)
  return meta
}

function resolveSpec(id: string): OfSymbolSpec | null {
  if (!id.startsWith('OC_')) return null
  if (specCache.has(id)) return specCache.get(id) ?? null
  const item = items.get(id) ?? null
  if (item && item.hasOrderFlow === false) {
    specCache.set(id, null)
    return null
  }
  const spec = ofSpecFor(id, item)
  // Without a price the footprint row cannot be sized: do not cache, a later registration fixes it.
  if (item?.priceUsd != null) specCache.set(id, spec)
  return spec
}

/** Installs the runtime resolvers once (idempotent). Called by registerOpenAsset / openAsset and the dashboard. */
export function installOpenRegistry(): void {
  if (installed) return
  installed = true
  loadStored()
  setRuntimeSymbolResolver(resolveMeta)
  setRuntimeOfCgSpecResolver(resolveSpec)
}

/** The registered item of an id (case-insensitive), if any. */
export function registeredOpenAsset(id: string): StoredItem | null {
  return items.get(String(id ?? '').toUpperCase()) ?? null
}

/** Makes the chart know an asset (name, decimals, order flow). Ignores ids that are not Open ids. */
export function registerOpenAsset(item: MarketItem): void {
  installOpenRegistry()
  const id = String(item?.id ?? '').toUpperCase()
  if (!decodeOpenSymbol(id)) return
  items.delete(id) // re-insert last: most recent kept on trim
  items.set(id, slim({ ...item, id }))
  metaCache.delete(id)
  specCache.delete(id)
  saveStored()
  refreshIds()
}

type SymbolSetter = (id: string) => void
let symbolSetter: SymbolSetter | null = null

/** The dashboard wires the chart store here (keeps this module free of React and the store). */
export function setOpenSymbolSetter(fn: SymbolSetter | null): void {
  symbolSetter = fn
}

/** Registers the asset and switches the chart to it. */
export function openAsset(item: MarketItem): void {
  registerOpenAsset(item)
  const id = String(item?.id ?? '').toUpperCase()
  if (!decodeOpenSymbol(id)) return
  if (symbolSetter) symbolSetter(id)
  else pendingOpen = id
}

let pendingOpen: string | null = null
/** The asset opened before the chart mounted (consumed once by the dashboard). */
export function takePendingOpenAsset(): string | null {
  const id = pendingOpen
  pendingOpen = null
  return id
}

/** Fixed test asset, used when there is no trending list (fixtures, offline): BONK on Solana. */
export const OPEN_TEST_ASSET: MarketItem = {
  id: encodeOpenSymbol({ kind: 'onchain', network: 'solana', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' }),
  ticker: 'BONK',
  name: 'Bonk',
  network: 'solana',
  address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  coinId: 'bonk',
  image: null,
  priceUsd: 0.0000245,
  change24hPct: null,
  volume24hUsd: 40_000_000,
  marketCapUsd: null,
  liquidityUsd: 8_000_000,
  rank: null,
  hasOrderFlow: true,
}
