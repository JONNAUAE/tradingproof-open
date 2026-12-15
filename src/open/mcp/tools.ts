// ═══════════════════════════════════════════════════════════════════
// TradingProof Open MCP — tools (read-only). Each handler validates its arguments, reads data
// through the injected McpDataSource and returns a COMPACT JSON object for a language model.
// Argument problems and data errors come back as tool errors (isError) with a clear message so
// the model can fix the call; only an unknown tool is a protocol error.
// ═══════════════════════════════════════════════════════════════════
import { TF_MS } from '@tp/types'
import { LIQ_ASSETS, type LiqAsset, type MarketList, type OpenIndicator } from '../contracts'
import { decodeOpenSymbol } from '../symbols'
import { compileOpenFormula } from '../code/formula'
import { buildFormulaReference } from '../code/reference'
import { sampleCheck, type SampleCheck } from '../code/sampleCheck'
import { cleanIndicatorName, encodeIndicator, indicatorLink, normalizeColor, DEFAULT_INDICATOR_COLOR, INDICATOR_NAME_MAX } from '../code/indicatorLink'
import { DataRouteError, type McpDataSource } from './dataSource'
import { sig, summarizeOrderflow } from './orderflow'

export const CANDLES_MAX = 500
export const ORDERFLOW_MAX = 500
/** The order flow route serves at most the last 24 h of tape. */
export const ORDERFLOW_WINDOW_MS = 24 * 3_600_000
export const SEARCH_Q_MAX = 64

/** Chart timeframes the tools accept. */
export const MCP_TIMEFRAMES = ['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '12h', '1D', '1W'] as const
const TF_SET = new Set<string>(MCP_TIMEFRAMES)

export interface ToolContext {
  data: McpDataSource
  /** Public origin of this app (links). */
  origin: string
  now(): number
}

export interface ToolResult {
  content: Array<{ type: 'text'; text: string }>
  structuredContent?: Record<string, unknown>
  isError?: boolean
}

/** A bad argument: message for the model. */
class ArgError extends Error {}

const ok = (obj: Record<string, unknown>): ToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(obj) }],
  structuredContent: obj,
})

export const toolError = (message: string, extra: Record<string, unknown> = {}): ToolResult => {
  const obj = { error: message, ...extra }
  return { content: [{ type: 'text', text: JSON.stringify(obj) }], structuredContent: obj, isError: true }
}

// ── Argument helpers ──────────────────────────────────────────────

function str(args: Record<string, unknown>, key: string, required: true): string
function str(args: Record<string, unknown>, key: string, required?: false): string | undefined
function str(args: Record<string, unknown>, key: string, required = false): string | undefined {
  const v = args[key]
  if (v === undefined || v === null || v === '') {
    if (required) throw new ArgError(`Missing required argument '${key}'.`)
    return undefined
  }
  if (typeof v !== 'string') throw new ArgError(`Argument '${key}' must be a string.`)
  return v
}

function intArg(args: Record<string, unknown>, key: string, def: number, min: number, max: number): number {
  const v = args[key]
  if (v === undefined || v === null) return def
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new ArgError(`Argument '${key}' must be a number between ${min} and ${max}.`)
  return Math.max(min, Math.min(max, Math.floor(n)))
}

function assetId(args: Record<string, unknown>): { id: string; onchain: boolean } {
  const id = str(args, 'id', true).trim()
  const sym = decodeOpenSymbol(id)
  if (!sym) throw new ArgError(`Unknown asset id '${id.slice(0, 80)}'. Use an id from list_markets (OC_… or CG_…).`)
  return { id: id.toUpperCase(), onchain: sym.kind === 'onchain' }
}

function timeframeArg(args: Record<string, unknown>, def: string): { tf: string; tfMs: number } {
  const raw = str(args, 'timeframe') ?? def
  const tf = raw === '1d' ? '1D' : raw === '1w' ? '1W' : raw
  if (!TF_SET.has(tf)) throw new ArgError(`Unsupported timeframe '${raw.slice(0, 10)}'. Use one of: ${MCP_TIMEFRAMES.join(', ')}.`)
  return { tf, tfMs: (TF_MS as Record<string, number>)[tf]! }
}

// ── Tool definitions (tools/list) ─────────────────────────────────

const ID_PROP = { type: 'string', description: 'Asset id from list_markets: OC_… (on-chain token, has order flow) or CG_… (CoinGecko coin, candles only).' }
const TF_PROP = { type: 'string', enum: [...MCP_TIMEFRAMES], description: 'Candle timeframe.' }
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }

export const TOOL_DEFINITIONS = [
  {
    name: 'list_markets',
    title: 'List markets',
    description: 'List assets the TradingProof Open chart can show. list=trending: the 100 trending Solana meme tokens (on-chain, with order flow). list=top: CoinGecko Top 100 by market cap. list=search with q: CoinGecko search (coins + on-chain pools, max 50). Each item has an `id` to pass to the other tools and `hasOrderFlow` (true only for OC_ ids).',
    inputSchema: {
      type: 'object',
      properties: {
        list: { type: 'string', enum: ['trending', 'top', 'search'], description: 'Which list.' },
        q: { type: 'string', maxLength: SEARCH_Q_MAX, description: 'Search text (required when list=search): name, ticker or token address.' },
      },
      required: ['list'],
      additionalProperties: false,
    },
    annotations: { title: 'List markets', ...READ_ONLY },
  },
  {
    name: 'get_candles',
    title: 'Get candles',
    description: `OHLCV candles of an asset, oldest first. Compact rows [time_ms, open, high, low, close, volume]. limit ≤ ${CANDLES_MAX}. The last candle may still be forming.`,
    inputSchema: {
      type: 'object',
      properties: { id: ID_PROP, timeframe: TF_PROP, limit: { type: 'integer', minimum: 1, maximum: CANDLES_MAX, default: 100 } },
      required: ['id', 'timeframe'],
      additionalProperties: false,
    },
    annotations: { title: 'Get candles', ...READ_ONLY },
  },
  {
    name: 'get_orderflow',
    title: 'Get order flow',
    description: `Real order flow per candle for an on-chain token (OC_ ids only), built from the trades of ALL its pools with off-market prints filtered: buy, sell and delta (token units, aggressive side), running CVD over the returned window, POC / VAH / VAL (70% value area) of each candle, trade count and large trades (US$). Also the profile of the whole window and the largest trades. Covers at most the last 24 h; limit ≤ ${ORDERFLOW_MAX}.`,
    inputSchema: {
      type: 'object',
      properties: { id: ID_PROP, timeframe: TF_PROP, limit: { type: 'integer', minimum: 1, maximum: ORDERFLOW_MAX, default: 60 } },
      required: ['id', 'timeframe'],
      additionalProperties: false,
    },
    annotations: { title: 'Get order flow', ...READ_ONLY },
  },
  {
    name: 'get_liquidation_heatmap',
    title: 'Get estimated liquidation heatmap',
    description: 'ESTIMATED liquidation levels for BTC, ETH, SOL, BNB or XRP, modelled from CoinGecko derivatives data (open interest across perpetual venues and typical leverage). Not actual liquidations. Returns the current price, open interest, the largest estimated long-liquidation levels below the price and short-liquidation levels above it, and the densest price rows of the latest column.',
    inputSchema: {
      type: 'object',
      properties: { asset: { type: 'string', enum: [...LIQ_ASSETS] } },
      required: ['asset'],
      additionalProperties: false,
    },
    annotations: { title: 'Get estimated liquidation heatmap', ...READ_ONLY },
  },
  {
    name: 'formula_reference',
    title: 'Formula language reference',
    description: 'Reference of the TradingProof formula language used by create_indicator: sources, operators, functions, order flow series (of_delta, of_cvd, of_volume, of_ratio, of_poc, of_value_area, of_stacked_imbalance, of_trades, of_big), limits, working examples and the catalog of built-in indicators with their outputs and params. Call it before writing a formula.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { title: 'Formula language reference', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'create_indicator',
    title: 'Create indicator',
    description: 'Validate a formula with the TradingProof formula engine and package it as a chart indicator. Nothing is saved on the server: it returns the indicator, a link that opens the chart with it applied, and a token the user can paste in the Code panel. On an invalid formula it returns the error with its position (line, column) and suggestions — fix and call again. Use formula_reference first.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', maxLength: INDICATOR_NAME_MAX, description: 'Short display name.' },
        formula: { type: 'string', maxLength: 2000, description: 'Formula in the TradingProof formula language.' },
        color: { type: 'string', pattern: '^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$', description: 'Hex colour, default #8B79D4.' },
        placement: { type: 'string', enum: ['overlay', 'pane'], description: "'overlay' = on the price pane (price-scale series only), 'pane' = own pane below. Default: inferred from the formula." },
      },
      required: ['name', 'formula'],
      additionalProperties: false,
    },
    annotations: { title: 'Create indicator', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
] as const

export type ToolName = (typeof TOOL_DEFINITIONS)[number]['name']
export const TOOL_NAMES: ReadonlySet<string> = new Set(TOOL_DEFINITIONS.map((t) => t.name))

// ── Handlers ──────────────────────────────────────────────────────

async function listMarkets(args: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult> {
  const list = str(args, 'list', true) as MarketList
  if (list !== 'trending' && list !== 'top' && list !== 'search') throw new ArgError("Argument 'list' must be 'trending', 'top' or 'search'.")
  const q = str(args, 'q')?.trim()
  if (list === 'search' && !q) throw new ArgError("list=search needs a non-empty 'q'.")
  if (q && q.length > SEARCH_Q_MAX) throw new ArgError(`'q' is limited to ${SEARCH_Q_MAX} characters.`)
  const res = await ctx.data.markets(list, q)
  const items = (Array.isArray(res?.items) ? res.items : []).slice(0, 100).map((m) => ({
    id: m.id, ticker: m.ticker, name: m.name, network: m.network, address: m.address, coinId: m.coinId,
    priceUsd: sig(m.priceUsd), change24hPct: sig(m.change24hPct, 4), volume24hUsd: sig(m.volume24hUsd, 6),
    marketCapUsd: sig(m.marketCapUsd, 6), liquidityUsd: sig(m.liquidityUsd, 6), rank: m.rank, hasOrderFlow: m.hasOrderFlow === true,
    image: m.image,
  }))
  return ok({ list, items, updatedAt: res?.updatedAt ?? ctx.now(), source: res?.source ?? null })
}

async function getCandles(args: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult> {
  const { id } = assetId(args)
  const { tf } = timeframeArg(args, '1h')
  const limit = intArg(args, 'limit', 100, 1, CANDLES_MAX)
  const candles = (await ctx.data.candles(id, tf, limit)).slice(-limit)
  return ok({
    id, timeframe: tf, count: candles.length,
    columns: ['time', 'open', 'high', 'low', 'close', 'volume'],
    candles: candles.map((c) => [c.time, sig(c.open), sig(c.high), sig(c.low), sig(c.close), sig(c.volume, 6)]),
  })
}

async function getOrderflow(args: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult> {
  const { id, onchain } = assetId(args)
  if (!onchain) return toolError('This asset is a CoinGecko coin without on-chain trades (CG_ id): it has candles but no order flow. Pick an OC_ id (hasOrderFlow: true) from list_markets.')
  const { tf, tfMs } = timeframeArg(args, '5m')
  const limit = intArg(args, 'limit', 60, 1, ORDERFLOW_MAX)
  // Minute-aligned window keeps the URL stable for a minute (cache friendly).
  const to = Math.ceil(ctx.now() / 60_000) * 60_000
  const span = Math.min(ORDERFLOW_WINDOW_MS, limit * tfMs)
  const from = Math.floor((to - span) / tfMs) * tfMs
  const { candles, events } = await ctx.data.orderflow(id, Math.max(from, to - ORDERFLOW_WINDOW_MS), to)
  const s = summarizeOrderflow(candles, events, tfMs, limit)
  const truncated = limit * tfMs > ORDERFLOW_WINDOW_MS
  return ok({
    id, timeframe: tf, count: s.rows.length,
    units: { buy: 'token', sell: 'token', delta: 'token', cvd: 'token', big: 'US$' },
    ...(truncated ? { note: 'Order flow covers at most the last 24 h; fewer candles than requested.' } : {}),
    ...(s.rows.length === 0 ? { note: 'No trades recorded for this window yet (new or illiquid pool, or the tape is still loading).' } : {}),
    window: s.window,
    columns: ['time', 'buy', 'sell', 'delta', 'cvd', 'poc', 'vah', 'val', 'trades', 'bigBuyUsd', 'bigSellUsd', 'bigCount'],
    rows: s.rows.map((r) => [r.time, r.buy, r.sell, r.delta, r.cvd, r.poc, r.vah, r.val, r.trades, r.bigBuyUsd, r.bigSellUsd, r.bigCount]),
    liveCandleTime: s.rows.find((r) => r.live)?.time ?? null,
    largestTrades: s.largestTrades,
  })
}

async function getLiqHeatmap(args: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult> {
  const asset = str(args, 'asset', true).toUpperCase() as LiqAsset
  if (!LIQ_ASSETS.includes(asset)) throw new ArgError(`Unsupported asset. Use one of: ${LIQ_ASSETS.join(', ')}.`)
  const tfMs = 3_600_000
  const to = Math.ceil(ctx.now() / tfMs) * tfMs
  const h = await ctx.data.liqHeatmap(asset, tfMs, to - 48 * tfMs, to)
  const lastCol = Array.isArray(h?.cells) && h.cells.length > 0 ? h.cells[h.cells.length - 1]! : []
  const densest = lastCol
    .map((usd, i) => ({ price: sig(h.prices?.[i]), usd: sig(usd, 4) }))
    .filter((r) => r.price !== null && typeof r.usd === 'number' && r.usd > 0)
    .sort((a, b) => (b.usd as number) - (a.usd as number))
    .slice(0, 15)
    .sort((a, b) => (b.price as number) - (a.price as number))
  const lv = (l: Array<{ price: number; usd: number }> | undefined) =>
    (Array.isArray(l) ? l : []).slice(0, 10).map((x) => ({ price: sig(x.price), usd: sig(x.usd, 4) }))
  return ok({
    asset, estimated: true,
    priceUsd: sig(h?.priceUsd), openInterestUsd: sig(h?.openInterestUsd, 6),
    exchanges: Array.isArray(h?.exchanges) ? h.exchanges.slice(0, 12) : [],
    bucketUsd: sig(h?.bucketUsd),
    longLiquidationLevels: lv(h?.longLevels),
    shortLiquidationLevels: lv(h?.shortLevels),
    densestRowsNow: densest,
    model: typeof h?.model === 'string' ? h.model : '',
    updatedAt: h?.updatedAt ?? null, source: h?.source ?? null,
  })
}

function formulaReference(): ToolResult {
  return ok(buildFormulaReference() as unknown as Record<string, unknown>)
}

function createIndicator(args: Record<string, unknown>, ctx: ToolContext): ToolResult {
  const name = cleanIndicatorName(str(args, 'name', true))
  if (!name) throw new ArgError("Argument 'name' must contain visible characters.")
  const formula = str(args, 'formula', true).replace(/\r\n?/g, '\n')
  const rawColor = str(args, 'color')
  const color = rawColor === undefined ? DEFAULT_INDICATOR_COLOR : normalizeColor(rawColor)
  if (!color) throw new ArgError("Argument 'color' must be a hex colour like #8B79D4.")
  const rawPlacement = str(args, 'placement')
  if (rawPlacement !== undefined && rawPlacement !== 'overlay' && rawPlacement !== 'pane') throw new ArgError("Argument 'placement' must be 'overlay' or 'pane'.")
  const r = compileOpenFormula(formula)
  if (!r.ok) {
    const e = r.error
    return toolError(e.message, {
      code: e.code, position: e.position, line: e.line, column: e.column,
      ...(e.token !== undefined ? { token: e.token } : {}),
      ...(e.expected !== undefined ? { expected: e.expected } : {}),
      ...(e.suggestions && e.suggestions.length > 0 ? { suggestions: e.suggestions } : {}),
      tip: 'Call formula_reference for the language and the catalog.',
    })
  }
  // Dry run on synthetic sample data: a formula that compiles but draws nothing is not a silent "valid".
  let check: SampleCheck
  try {
    check = sampleCheck(r.formula, ctx.now())
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'runtime error'
    return toolError(`The formula compiles but cannot run: ${msg}`, { code: 'E_RUNTIME', tip: 'Call formula_reference for valid parameter ranges.' })
  }
  const indicator: OpenIndicator = { name, formula, color, placement: (rawPlacement as 'overlay' | 'pane' | undefined) ?? r.placement }
  const token = encodeIndicator(indicator)
  return ok({
    valid: true,
    indicator,
    outputs: r.formula.outputNames,
    params: r.formula.params,
    usesOrderflow: r.orderflow,
    ...(r.orderflow ? { note: 'Uses order flow: it draws on assets with the OF badge (OC_ ids) and is empty elsewhere.' } : {}),
    sampleCheck: { candles: check.candles, timeframe: '1m', valuesPerOutput: check.valuesPerOutput },
    ...(check.empty
      ? { warning: `On sample data (${check.candles} one-minute candles with order flow) every output came out empty. Check for a period longer than the history, a division by zero or a condition that never holds. It may still draw on a longer history.` }
      : {}),
    link: indicatorLink(ctx.origin, indicator),
    pasteCode: token,
    howToUse: 'Open the link to see the chart with this indicator applied, or paste pasteCode in the Code panel (Import).',
  })
}

/** Runs a tool. Unknown tool ⇒ null (the protocol layer answers -32602). */
export async function callTool(name: string, rawArgs: unknown, ctx: ToolContext): Promise<ToolResult | null> {
  if (!TOOL_NAMES.has(name)) return null
  const args = rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) ? (rawArgs as Record<string, unknown>) : {}
  try {
    switch (name as ToolName) {
      case 'list_markets': return await listMarkets(args, ctx)
      case 'get_candles': return await getCandles(args, ctx)
      case 'get_orderflow': return await getOrderflow(args, ctx)
      case 'get_liquidation_heatmap': return await getLiqHeatmap(args, ctx)
      case 'formula_reference': return formulaReference()
      case 'create_indicator': return createIndicator(args, ctx)
    }
  } catch (e) {
    if (e instanceof ArgError) return toolError(e.message)
    if (e instanceof DataRouteError) {
      const hint = e.status === 404 ? 'Not found: check the id with list_markets.'
        : e.status === 429 ? 'Data provider is rate limiting; wait a few seconds.'
        : e.status === 400 ? 'Invalid arguments.'
        : e.status === 422 && e.message === 'timeframe_unavailable' ? 'This timeframe is not available for this asset (CG_ coins have no 1m/3m candles); try 5m or longer.'
        : e.status === 422 ? 'Not available for this asset.'
        : 'Data temporarily unavailable; try again shortly.'
      return toolError(`${hint} (${e.message})`)
    }
    return toolError('Internal error while running the tool.')
  }
  return null
}
