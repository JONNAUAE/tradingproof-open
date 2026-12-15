// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — SYNTHETIC market data for development and QA (OPEN_FIXTURES=1 only).
//
// Nothing here comes from CoinGecko or any market: prices are a deterministic multi-scale random walk
// (value noise) seeded by the symbol id, so every request — and every reload — sees the same history,
// and the open candle keeps moving as the clock advances. Trades are generated per minute along the
// same path (sizes log-normal, aggressor side biased by the local slope), which gives the footprint,
// delta, CVD and big-trade bubbles something realistic to draw.
//
// Shapes are exactly what the chart reads:
//   candlesBody      → GET /api/candles            (TradingProof candle page)
//   latestBody       → GET /api/candles/latest     ({ candle })
//   orderflowBody    → GET /api/candles/cg-orderflow (1-min OfCandle with levels + OfEvent big trades)
//   marketsBody      → GET /api/open/markets       (MarketsResponse)
//   assetBody        → GET /api/open/asset         (MarketItem)
// Pure: no I/O, no Date.now() unless passed in.
// ═══════════════════════════════════════════════════════════════════
import { TF_MS, ofBinOf, type OfCandle, type OfEvent, type OfLevel } from '@tp/types'
import { encodeOpenSymbol, decodeOpenSymbol } from '../symbols'
import { bigTradeUsdFor, footprintBin, priceDecimals } from '../registry'
import type { MarketItem, MarketList, MarketsResponse } from '../contracts'

const MINUTE = 60_000

// ─── Deterministic hashing / noise ──────────────────────────────────

function hashStr(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Integer hash → [0, 1). */
function rnd(seed: number, a: number, b = 0): number {
  let h = (seed ^ Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((a / 4294967296) | 0, 0x85ebca77) ^ Math.imul(b | 0, 0xc2b2ae3d)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** Smooth value noise in [-1, 1] at continuous position x. */
function valueNoise(seed: number, x: number): number {
  const i = Math.floor(x)
  const f = x - i
  const u = f * f * (3 - 2 * f)
  const a = rnd(seed, i) * 2 - 1
  const b = rnd(seed, i + 1) * 2 - 1
  return a + (b - a) * u
}

/** Octaves: period (ms) and amplitude (log-price). Longer periods move more, like a real chart. */
const OCTAVES: ReadonlyArray<readonly [number, number]> = [
  [3 * MINUTE, 0.0025],
  [17 * MINUTE, 0.006],
  [2 * 60 * MINUTE, 0.015],
  [11 * 60 * MINUTE, 0.03],
  [3 * 24 * 60 * MINUTE, 0.07],
  [17 * 24 * 60 * MINUTE, 0.16],
  [90 * 24 * 60 * MINUTE, 0.3],
]

export interface SyntheticAsset {
  item: MarketItem
  seed: number
  base: number
}

function logPriceOffset(seed: number, t: number): number {
  let v = 0
  for (let k = 0; k < OCTAVES.length; k++) {
    const [period, amp] = OCTAVES[k]
    v += amp * valueNoise(seed + k * 7919, t / period)
  }
  return v
}

/** Price of the asset at time t (ms). */
export function priceAt(a: SyntheticAsset, t: number): number {
  return a.base * Math.exp(logPriceOffset(a.seed, t))
}

// ─── Synthetic assets ───────────────────────────────────────────────

const FIXTURE_TOKENS: ReadonlyArray<{ ticker: string; name: string; base: number; liq: number; vol: number }> = [
  { ticker: 'FIXA', name: 'Fixture Alpha', base: 0.0000245, liq: 8_000_000, vol: 40_000_000 },
  { ticker: 'FIXB', name: 'Fixture Beta', base: 1.84, liq: 25_000_000, vol: 90_000_000 },
  { ticker: 'FIXC', name: 'Fixture Gamma', base: 0.0123, liq: 1_200_000, vol: 6_000_000 },
  { ticker: 'FIXD', name: 'Fixture Delta', base: 0.000781, liq: 450_000, vol: 2_500_000 },
  { ticker: 'FIXE', name: 'Fixture Epsilon', base: 0.3361, liq: 3_000_000, vol: 12_000_000 },
  { ticker: 'FIXF', name: 'Fixture Zeta', base: 142.7, liq: 60_000_000, vol: 300_000_000 },
]

const FIXTURE_COINS: ReadonlyArray<{ ticker: string; name: string; coinId: string; base: number; mcap: number }> = [
  { ticker: 'FXBTC', name: 'Fixture Coin One', coinId: 'fixture-coin-one', base: 64_250, mcap: 1.2e12 },
  { ticker: 'FXETH', name: 'Fixture Coin Two', coinId: 'fixture-coin-two', base: 3_120, mcap: 3.7e11 },
]

function fixtureAddress(i: number): string {
  // Not a real token: an obviously synthetic base58-looking string.
  return `Fixture${String(i + 1).padStart(2, '0')}Synthetic1111111111111111111`
}

function assetFromItem(item: MarketItem, base: number): SyntheticAsset {
  return { item, seed: hashStr(item.id), base }
}

const ASSETS: SyntheticAsset[] = [
  ...FIXTURE_TOKENS.map((t, i) => {
    const id = encodeOpenSymbol({ kind: 'onchain', network: 'solana', address: fixtureAddress(i) })
    const item: MarketItem = {
      id, ticker: t.ticker, name: t.name, network: 'solana', address: fixtureAddress(i), coinId: null, image: null,
      priceUsd: t.base, change24hPct: null, volume24hUsd: t.vol, marketCapUsd: null, liquidityUsd: t.liq,
      rank: i + 1, hasOrderFlow: true,
    }
    return assetFromItem(item, t.base)
  }),
  ...FIXTURE_COINS.map((c, i) => {
    const id = encodeOpenSymbol({ kind: 'coin', coinId: c.coinId })
    const item: MarketItem = {
      id, ticker: c.ticker, name: c.name, network: null, address: null, coinId: c.coinId, image: null,
      priceUsd: c.base, change24hPct: null, volume24hUsd: c.mcap / 40, marketCapUsd: c.mcap, liquidityUsd: null,
      rank: i + 1, hasOrderFlow: false,
    }
    return assetFromItem(item, c.base)
  }),
]

/** The synthetic asset of an id; any other valid Open id gets a stable made-up one (base from its hash). */
export function syntheticAsset(idRaw: string): SyntheticAsset | null {
  const id = String(idRaw ?? '').trim().toUpperCase()
  const known = ASSETS.find((a) => a.item.id === id)
  if (known) return known
  const s = decodeOpenSymbol(id)
  if (!s) return null
  const h = hashStr(id)
  const base = (1 + (h % 9)) * 10 ** ((h >>> 8) % 9 - 6)
  const onchain = s.kind === 'onchain'
  const item: MarketItem = {
    id, ticker: onchain ? s.address.slice(0, 4).toUpperCase() : s.coinId.slice(0, 6).toUpperCase(), name: 'Synthetic asset',
    network: onchain ? s.network : null, address: onchain ? s.address : null, coinId: onchain ? null : s.coinId,
    image: null, priceUsd: base, change24hPct: null, volume24hUsd: 5_000_000, marketCapUsd: null,
    liquidityUsd: onchain ? 1_000_000 : null, rank: null, hasOrderFlow: onchain,
  }
  return assetFromItem(item, base)
}

/** Current price, 24 h change and a live-ish market item. */
function liveItem(a: SyntheticAsset, now: number): MarketItem {
  const p = priceAt(a, now)
  const p24 = priceAt(a, now - 24 * 60 * MINUTE)
  return { ...a.item, priceUsd: round(p, a), change24hPct: Math.round(((p / p24) - 1) * 10_000) / 100 }
}

function round(p: number, a: SyntheticAsset): number {
  const d = priceDecimals(a.base)
  return Number(p.toFixed(d))
}

// ─── Candles ────────────────────────────────────────────────────────

export interface WireCandle { time: number; open: number; high: number; low: number; close: number; volume: number }

function tfMsOf(tf: string): number {
  const ms = (TF_MS as Record<string, number>)[tf]
  return Number.isFinite(ms) && ms > 0 ? ms : 60 * MINUTE
}

/** One candle [t, t + tfMs) sampled along the path up to `now` (the open candle is partial). */
function candleAt(a: SyntheticAsset, t: number, tfMs: number, now: number): WireCandle {
  const end = Math.min(t + tfMs, now)
  const samples = Math.max(2, Math.min(90, Math.round((end - t) / MINUTE) + 1))
  let open = 0, high = -Infinity, low = Infinity, close = 0
  for (let i = 0; i < samples; i++) {
    const p = priceAt(a, t + ((end - t) * i) / (samples - 1))
    if (i === 0) open = p
    if (p > high) high = p
    if (p < low) low = p
    close = p
  }
  // Wicks: a bit beyond the sampled path.
  const wick = (rnd(a.seed, t, 11) * 0.6 + 0.1) * (high - low)
  high += wick * rnd(a.seed, t, 12)
  low -= wick * rnd(a.seed, t, 13)
  const minutes = Math.max(1, (end - t) / MINUTE)
  const usdPerMinute = ((a.item.volume24hUsd ?? 2_000_000) / 1440) * (0.4 + 1.2 * rnd(a.seed, t, 14))
  const volume = (usdPerMinute * minutes) / ((open + close) / 2)
  return { time: t, open: round(open, a), high: round(high, a), low: round(Math.max(low, a.base * 1e-6), a), close: round(close, a), volume: Math.round(volume * 100) / 100 }
}

export function candlesBody(idRaw: string, timeframe: string, q: { limit?: number; before?: number }, now: number) {
  const a = syntheticAsset(idRaw)
  if (!a) return null
  const tfMs = tfMsOf(timeframe)
  const limit = Math.max(1, Math.min(1500, Math.floor(q.limit ?? 500)))
  const lastOpen = Math.floor(now / tfMs) * tfMs
  const endOpen = q.before !== undefined && Number.isFinite(q.before) ? Math.floor((q.before - 1) / tfMs) * tfMs : lastOpen
  const out: WireCandle[] = []
  for (let i = limit - 1; i >= 0; i--) {
    const t = endOpen - i * tfMs
    if (t > lastOpen) continue
    out.push(candleAt(a, t, tfMs, now))
  }
  return {
    symbol: a.item.id.toLowerCase(), timeframe, count: out.length, candles: out,
    source: 'coingecko', hasMore: true, oldestAvailable: null, timezone: 'UTC', synthetic: true,
  }
}

export function latestBody(idRaw: string, timeframe: string, now: number) {
  const a = syntheticAsset(idRaw)
  if (!a) return null
  const tfMs = tfMsOf(timeframe)
  const t = Math.floor(now / tfMs) * tfMs
  return { candle: candleAt(a, t, tfMs, now), source: 'coingecko', timezone: 'UTC', synthetic: true }
}

// ─── Order flow (tape) ──────────────────────────────────────────────

interface Trade { t: number; p: number; q: number; side: 'buy' | 'sell'; usd: number }

function tradesOfMinute(a: SyntheticAsset, m: number, now: number): Trade[] {
  const n = 6 + Math.floor(rnd(a.seed, m, 21) * 34)
  const out: Trade[] = []
  const usdMean = ((a.item.volume24hUsd ?? 2_000_000) / 1440) / n
  for (let i = 0; i < n; i++) {
    const t = m + Math.floor(rnd(a.seed, m, 100 + i) * MINUTE)
    if (t > now) continue
    const p = priceAt(a, t) * (1 + (rnd(a.seed, m, 200 + i) - 0.5) * 0.0008)
    const slope = priceAt(a, t + 5_000) - priceAt(a, t - 5_000)
    const buyBias = slope > 0 ? 0.62 : 0.38
    const side: 'buy' | 'sell' = rnd(a.seed, m, 300 + i) < buyBias ? 'buy' : 'sell'
    // Log-normal size with a fat tail (a few whales).
    const z = Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd(a.seed, m, 400 + i)))) * Math.cos(2 * Math.PI * rnd(a.seed, m, 500 + i))
    const usd = usdMean * Math.exp(0.9 * z - 0.4)
    out.push({ t, p, q: usd / p, side, usd })
  }
  return out.sort((x, y) => x.t - y.t)
}

const r8 = (x: number) => Math.round(x * 1e8) / 1e8

export function orderflowBody(idRaw: string, from: number, to: number, now: number) {
  const a = syntheticAsset(idRaw)
  if (!a || !a.item.hasOrderFlow) return null
  const hi = Math.min(to, now)
  const lo = Math.max(from, hi - 24 * 60 * MINUTE)
  const bin = footprintBin(a.base)
  const big = bigTradeUsdFor(a.item.liquidityUsd, a.item.volume24hUsd)
  const candles: OfCandle[] = []
  const events: OfEvent[] = []
  const lastMinute = Math.floor(now / MINUTE) * MINUTE
  for (let m = Math.floor(lo / MINUTE) * MINUTE; m <= hi; m += MINUTE) {
    const trades = tradesOfMinute(a, m, now)
    if (trades.length === 0) continue
    const levels = new Map<number, OfLevel>()
    let buy = 0, sell = 0
    let o = trades[0].p, h = -Infinity, l = Infinity, c = o
    for (const tr of trades) {
      const p = ofBinOf(tr.p, bin)
      const lv = levels.get(p) ?? { p, sell: 0, buy: 0 }
      if (tr.side === 'buy') { lv.buy = r8(lv.buy + tr.q); buy += tr.q } else { lv.sell = r8(lv.sell + tr.q); sell += tr.q }
      levels.set(p, lv)
      if (tr.p > h) h = tr.p
      if (tr.p < l) l = tr.p
      c = tr.p
      if (tr.usd >= big) {
        events.push({ kind: 'big_trade', t: tr.t, price: round(tr.p, a), side: tr.side, qty: r8(tr.q), usd: Math.round(tr.usd), basis: 'tape' })
      }
    }
    const sorted = [...levels.values()].sort((x, y) => x.p - y.p)
    let poc = sorted[0].p
    let best = -1
    for (const lv of sorted) { const v = lv.buy + lv.sell; if (v > best) { best = v; poc = lv.p } }
    o = round(o, a)
    candles.push({
      t: m, tfMs: MINUTE, bin, o, h: round(h, a), l: round(l, a), c: round(c, a), levels: sorted,
      buy: r8(buy), sell: r8(sell), delta: r8(buy - sell), trades: trades.length, poc, live: m === lastMinute,
    })
  }
  return {
    symbol: a.item.id, source: 'coingecko', attribution: 'Data by CoinGecko API', basis: 'tape', book: false,
    pool: 'synthetic', pools: ['synthetic'], from: lo, to: hi, candles, events,
    freshness: { lagMs: 2_000, stale: false }, synthetic: true,
  }
}

// ─── Lists ──────────────────────────────────────────────────────────

export function marketsBody(list: MarketList, q: string | null, now: number): MarketsResponse {
  let items: MarketItem[]
  if (list === 'trending') items = ASSETS.filter((a) => a.item.hasOrderFlow).map((a) => liveItem(a, now))
  else if (list === 'top') items = ASSETS.filter((a) => !a.item.hasOrderFlow).map((a) => liveItem(a, now))
  else {
    const needle = (q ?? '').trim().toLowerCase()
    items = ASSETS.filter((a) => needle !== '' && (a.item.ticker.toLowerCase().includes(needle) || a.item.name.toLowerCase().includes(needle)))
      .map((a) => liveItem(a, now))
  }
  return { list, items, updatedAt: now, source: 'coingecko-pro' }
}

export function assetBody(idRaw: string, now: number): MarketItem | null {
  const a = syntheticAsset(idRaw)
  return a ? liveItem(a, now) : null
}

/** The first trending fixture (the dashboard's initial symbol under fixtures). */
export const FIXTURE_FIRST_ID = ASSETS[0].item.id
