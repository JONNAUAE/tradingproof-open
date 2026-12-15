// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — shared contracts between the chart, the data routes, the side
// panels and the MCP server. Every lane codes against these types; change them only
// in the integration step.
// ═══════════════════════════════════════════════════════════════════

/** Where a list or a series came from (shown in the UI as the data attribution). */
export type DataSource = 'coingecko-pro' | 'coingecko-demo' | 'geckoterminal-public'

// ─── Asset lists ─────────────────────────────────────────────────────
// GET /api/open/markets?list=trending            → the 100 trending Solana meme tokens (on-chain)
// GET /api/open/markets?list=top                 → CoinGecko Top 100 by market cap
// GET /api/open/markets?list=search&q=<text>     → CoinGecko search (coins + on-chain pools), max 50
// GET /api/open/asset?id=<OpenSymbol id>         → one MarketItem (to open a shared link / restore the last asset)

export type MarketList = 'trending' | 'top' | 'search'

export interface MarketItem {
  /** Chart symbol id (src/open/symbols.ts). */
  id: string
  ticker: string
  name: string
  /** On-chain network id (CoinGecko), null for a coin charted without on-chain data. */
  network: string | null
  /** Token address on `network`, null for a coin charted without on-chain data. */
  address: string | null
  /** CoinGecko coin id when known. */
  coinId: string | null
  image: string | null
  priceUsd: number | null
  change24hPct: number | null
  volume24hUsd: number | null
  marketCapUsd: number | null
  liquidityUsd: number | null
  /** Market-cap rank (top list) or trending rank (trending list). */
  rank: number | null
  /** True when the chart can draw order flow (on-chain trades available). */
  hasOrderFlow: boolean
  /** Pair quote of `id` (on-chain pairs only, src/open/symbols.ts). Absent = every pool. */
  quote?: PairQuote | null
  /** Ticker without the quote ("BTC" of "BTC/USDT"); pairs only. */
  baseTicker?: string
  /** Pools per quote; filled by GET /api/open/asset for on-chain ids. */
  pairs?: PairAvailability
}

// ─── Pairs (on-chain token vs. a US dollar stablecoin) ───────────────
export type PairQuote = 'USDT' | 'USDC'

export interface PairPool {
  address: string
  /** CoinGecko pool name, e.g. "WBTC / USDT 0.05%". */
  name: string
  liquidityUsd: number
  volume24hUsd: number
  /** Address of the stablecoin side; in a 3-token pool only swaps against it count. */
  quoteToken?: string
}

/** The token's pools whose other side is each stablecoin (empty ⇒ that pair does not exist). */
export type PairAvailability = Record<PairQuote, PairPool[]>

export interface MarketsResponse {
  list: MarketList
  items: MarketItem[]
  /** ms since epoch */
  updatedAt: number
  source: DataSource
}

// ─── Estimated liquidation heatmap ───────────────────────────────────
// GET /api/open/liq-heatmap?asset=BTC|ETH|SOL|BNB|XRP&tf=<chart timeframe ms>&from=<ms>&to=<ms>

export type LiqAsset = 'BTC' | 'ETH' | 'SOL' | 'BNB' | 'XRP'
export const LIQ_ASSETS: readonly LiqAsset[] = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP']

export interface LiqHeatmapResponse {
  asset: LiqAsset
  priceUsd: number
  /** Aggregate perpetual open interest used by the model, US$. */
  openInterestUsd: number
  /** Derivatives venues that fed the model (e.g. "Binance (Futures)", "Bybit (Futures)"). */
  exchanges: string[]
  /** Height of one price row, US$. */
  bucketUsd: number
  /** Column start times, ms, ascending. */
  times: number[]
  /** Row lower bounds, US$, ascending. */
  prices: number[]
  /** cells[timeIdx][priceIdx] = estimated liquidations resting at that price, US$. */
  cells: number[][]
  /** Largest estimated long-liquidation levels below the price, US$. */
  longLevels: Array<{ price: number; usd: number }>
  /** Largest estimated short-liquidation levels above the price, US$. */
  shortLevels: Array<{ price: number; usd: number }>
  /** One sentence, shown in the UI: how the estimate is built. */
  model: string
  updatedAt: number
  source: DataSource
}

// ─── Chart view bridge (implemented by the chart, read by overlay layers) ──
// The chart publishes its current transform so an overlay canvas (liquidation heatmap,
// custom formula plots) can draw in the same coordinates without touching chart code.

export interface OpenChartView {
  /** CSS px of the candle area (the overlay canvas size). */
  width: number
  height: number
  /** Offset of the candle area inside the chart container, CSS px. */
  left: number
  top: number
  xOfTime(ms: number): number
  yOfPrice(price: number): number
  timeAtX(x: number): number
  priceAtY(y: number): number
  /** Visible range, ms. */
  visibleFrom: number
  visibleTo: number
  priceMin: number
  priceMax: number
  /** Chart symbol id and timeframe. */
  symbol: string
  timeframeMs: number
}

// ─── Opening an asset from a list, a link or the MCP panel ───────────
// src/open/registry.ts (chart lane) exports:
//   registerOpenAsset(item: MarketItem): void   — makes the chart know the id (name, price step, order flow)
//   openAsset(item: MarketItem): void           — registerOpenAsset + switch the chart to it

// ─── Formula indicators (MCP + code panel) ──────────────────────────
// A user indicator is a TradingProof formula (packages/indicators formulaEngine) plus a
// name and a colour. The MCP tool `create_indicator` validates it and returns a link
// `/?ind=<base64url JSON of OpenIndicator>` that the code panel loads.

export interface OpenIndicator {
  name: string
  formula: string
  /** Hex colour, e.g. #8B79D4. */
  color: string
  /** 'overlay' draws on the price pane, 'pane' in its own pane below. */
  placement: 'overlay' | 'pane'
}
