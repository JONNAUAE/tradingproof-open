// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — CoinGecko inputs of the liquidation heatmap (server only)
//
//   · Open interest + funding: /derivatives/exchanges/{id}?include_tickers=all for each
//     venue in LIQ_VENUES (the aggregate /derivatives list is capped at 100 tickers, so it
//     misses most venues for BNB and XRP). Only USDT-margined perpetuals of the asset.
//   · Candles: /coins/{id}/ohlc (hourly with a Pro key, 4-hourly on the public API) for
//     high/low, and /coins/{id}/market_chart for volume (CoinGecko gives a rolling 24 h
//     volume per point; per candle we take its share of the day).
// Every call goes through the repo's one CoinGecko client (src/server/cg/client.ts: one budget,
// one cache, key handling); the bodies are parsed into small summaries on the way out.
// ═══════════════════════════════════════════════════════════════════

import type { DataSource, LiqAsset } from '@/open/contracts'
import type { CgClient } from '@/server/cg/client'
import type { LiqCandle } from './model'

/** Derivatives venues read by the model (CoinGecko derivatives exchange ids). */
export const LIQ_VENUES: readonly string[] = ['binance_futures', 'bybit', 'okex_swap', 'gate_futures', 'bitget_futures']

export const LIQ_COIN_IDS: Readonly<Record<LiqAsset, string>> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
  BNB: 'binancecoin',
  XRP: 'ripple',
}

/** Maintenance margin rate of the first risk tier on the large venues (BTC/ETH lower). */
export const MAINTENANCE_MARGIN: Readonly<Record<LiqAsset, number>> = {
  BTC: 0.004,
  ETH: 0.004,
  SOL: 0.005,
  BNB: 0.005,
  XRP: 0.005,
}

const VENUE_TTL_MS = 120_000
const CANDLES_TTL_MS = 5 * 60_000
const CANDLE_DAYS = 30
const DAY_MS = 86_400_000

export interface VenueAssetStats {
  openInterestUsd: number
  /** OI-weighted funding, % per interval; null when the venue gives none. */
  fundingPct: number | null
  indexPrice: number | null
}

export interface VenueSummary {
  exchange: string
  assets: Partial<Record<LiqAsset, VenueAssetStats>>
}

const ASSET_SET = new Set<string>(['BTC', 'ETH', 'SOL', 'BNB', 'XRP'])
const num = (v: unknown): number => (typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : Number.NaN)

/** One venue's tickers → OI, funding and index per asset (USDT perpetuals only). */
export function parseVenueTickers(body: unknown): VenueSummary | null {
  if (!body || typeof body !== 'object') return null
  const b = body as { name?: unknown; tickers?: unknown }
  const exchange = typeof b.name === 'string' ? b.name : ''
  if (!exchange || !Array.isArray(b.tickers)) return null
  const acc: Partial<Record<LiqAsset, { oi: number; fundingW: number; fundingOi: number; index: number | null; indexOi: number }>> = {}
  for (const raw of b.tickers) {
    if (!raw || typeof raw !== 'object') continue
    const t = raw as Record<string, unknown>
    const base = String(t.base ?? '').toUpperCase()
    if (!ASSET_SET.has(base) || String(t.target ?? '').toUpperCase() !== 'USDT') continue
    if (t.contract_type !== 'perpetual' || (t.expired_at !== null && t.expired_at !== undefined)) continue
    const oi = num(t.open_interest_usd)
    if (!(oi > 0) || !Number.isFinite(oi)) continue
    const asset = base as LiqAsset
    const a = (acc[asset] ??= { oi: 0, fundingW: 0, fundingOi: 0, index: null, indexOi: 0 })
    a.oi += oi
    const f = num(t.funding_rate)
    if (Number.isFinite(f)) { a.fundingW += f * oi; a.fundingOi += oi }
    const idx = num(t.index)
    if (idx > 0 && oi > a.indexOi) { a.index = idx; a.indexOi = oi }
  }
  const assets: VenueSummary['assets'] = {}
  for (const [k, a] of Object.entries(acc)) {
    if (!a) continue
    assets[k as LiqAsset] = { openInterestUsd: a.oi, fundingPct: a.fundingOi > 0 ? a.fundingW / a.fundingOi : null, indexPrice: a.index }
  }
  return { exchange, assets }
}

interface RawOhlc { end: number; open: number; high: number; low: number; close: number }

/** /coins/{id}/ohlc rows [closeTime, o, h, l, c] (CoinGecko stamps the candle END). */
export function parseOhlc(body: unknown): RawOhlc[] {
  if (!Array.isArray(body)) return []
  const out: RawOhlc[] = []
  for (const r of body) {
    if (!Array.isArray(r) || r.length < 5) continue
    const [end, open, high, low, close] = r.map(num)
    if (![end, open, high, low, close].every(Number.isFinite) || low <= 0 || high < low) continue
    out.push({ end, open, high, low, close })
  }
  out.sort((a, b) => a.end - b.end)
  return out
}

/** Median spacing of the rows, ms (the candle length). */
export function candleSpacing(rows: RawOhlc[]): number {
  const diffs: number[] = []
  for (let i = 1; i < rows.length; i++) diffs.push(rows[i].end - rows[i - 1].end)
  if (diffs.length === 0) return 3_600_000
  diffs.sort((a, b) => a - b)
  return diffs[Math.floor(diffs.length / 2)]
}

/** /coins/{id}/market_chart → rolling-24h volume points and the last price. */
export function parseMarketChart(body: unknown): { volumes: Array<[number, number]>; lastPrice: number | null } {
  if (!body || typeof body !== 'object') return { volumes: [], lastPrice: null }
  const b = body as { total_volumes?: unknown; prices?: unknown }
  const volumes: Array<[number, number]> = []
  if (Array.isArray(b.total_volumes)) {
    for (const r of b.total_volumes) {
      if (!Array.isArray(r)) continue
      const t = num(r[0])
      const v = num(r[1])
      if (Number.isFinite(t) && Number.isFinite(v) && v >= 0) volumes.push([t, v])
    }
  }
  volumes.sort((a, b) => a[0] - b[0])
  let lastPrice: number | null = null
  if (Array.isArray(b.prices) && b.prices.length > 0) {
    const last = b.prices[b.prices.length - 1]
    const p = Array.isArray(last) ? num(last[1]) : Number.NaN
    if (p > 0) lastPrice = p
  }
  return { volumes, lastPrice }
}

/**
 * Candles with a USD volume weight: the rolling-24h volume nearest to the candle's end,
 * times the candle's share of a day. Candles with no volume point nearby get the median.
 */
export function mergeCandles(ohlc: RawOhlc[], volumes: Array<[number, number]>, candleMs: number): LiqCandle[] {
  const sorted = volumes.map((v) => v[1]).sort((a, b) => a - b)
  const median = sorted.length > 0 ? sorted[Math.floor(sorted.length / 2)] : 0
  const share = candleMs / DAY_MS
  let k = 0
  return ohlc.map((c) => {
    while (k + 1 < volumes.length && Math.abs(volumes[k + 1][0] - c.end) <= Math.abs(volumes[k][0] - c.end)) k++
    const near = volumes[k]
    const vol24 = near && Math.abs(near[0] - c.end) <= 2 * candleMs ? near[1] : median
    return { t: c.end - candleMs, open: c.open, high: c.high, low: c.low, close: c.close, volumeUsd: vol24 * share }
  })
}

export interface LiqMarketData {
  candles: LiqCandle[]
  candleMs: number
  openInterestUsd: number
  /** OI-weighted across venues, % per interval. */
  fundingPct: number | null
  /** Venues that had the asset, largest open interest first. */
  exchanges: string[]
  priceUsd: number
  maintenanceMargin: number
  source: DataSource
}

export class LiqDataError extends Error {
  constructor(public readonly code: 'no_derivatives' | 'no_candles') {
    super(code)
    this.name = 'LiqDataError'
  }
}

/** Everything the model needs for one asset (the raw bodies are cached by the shared client). */
export async function loadLiqMarket(client: CgClient, asset: LiqAsset): Promise<LiqMarketData> {
  const coin = LIQ_COIN_IDS[asset]
  // Hourly OHLC is a paid-plan feature: the demo key and the keyless API get 4-hourly candles.
  const pro = client.plan() === 'pro'
  const venues = await Promise.allSettled(
    LIQ_VENUES.map((id) => client.coins(`/derivatives/exchanges/${id}?include_tickers=all`, { ttlMs: VENUE_TTL_MS }).then(parseVenueTickers)),
  )
  const rows: Array<{ exchange: string; s: VenueAssetStats }> = []
  for (const v of venues) {
    if (v.status !== 'fulfilled' || !v.value) continue
    const s = v.value.assets[asset]
    if (s) rows.push({ exchange: v.value.exchange, s })
  }
  if (rows.length === 0) throw new LiqDataError('no_derivatives')
  rows.sort((a, b) => b.s.openInterestUsd - a.s.openInterestUsd)
  const openInterestUsd = rows.reduce((t, r) => t + r.s.openInterestUsd, 0)
  let fW = 0
  let fOi = 0
  for (const r of rows) {
    if (r.s.fundingPct !== null) { fW += r.s.fundingPct * r.s.openInterestUsd; fOi += r.s.openInterestUsd }
  }

  // Hourly candles need a paid plan; the public API returns 4-hourly ones for 30 days.
  const ohlcPath = `/coins/${coin}/ohlc?vs_currency=usd&days=${CANDLE_DAYS}${pro ? '&interval=hourly' : ''}`
  const [ohlc, chart] = await Promise.all([
    client.coins(ohlcPath, { ttlMs: CANDLES_TTL_MS }).then(parseOhlc),
    client.coins(`/coins/${coin}/market_chart?vs_currency=usd&days=${CANDLE_DAYS}`, { ttlMs: CANDLES_TTL_MS }).then(parseMarketChart),
  ])
  if (ohlc.length < 2) throw new LiqDataError('no_candles')
  const candleMs = candleSpacing(ohlc)
  const candles = mergeCandles(ohlc, chart.volumes, candleMs)
  const priceUsd = rows[0].s.indexPrice ?? chart.lastPrice ?? ohlc[ohlc.length - 1].close
  return {
    candles,
    candleMs,
    openInterestUsd,
    fundingPct: fOi > 0 ? fW / fOi : null,
    exchanges: rows.map((r) => r.exchange),
    priceUsd,
    maintenanceMargin: MAINTENANCE_MARGIN[asset],
    source: client.source(),
  }
}
