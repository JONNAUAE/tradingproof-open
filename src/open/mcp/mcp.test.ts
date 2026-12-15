import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import type { OfCandle, OfEvent, OHLCV } from '@tp/types'
import type { LiqHeatmapResponse, MarketsResponse } from '../contracts'
import { encodeOpenSymbol } from '../symbols'
import { decodeIndicator } from '../code/indicatorLink'
import { DataRouteError, parseCandles, type McpDataSource } from './dataSource'
import { aggregateOfCandles, summarizeOrderflow } from './orderflow'
import { handleMessage, handlePost, JSONRPC, MCP_LATEST_VERSION, MCP_MAX_BODY_BYTES } from './protocol'
import { _resetRateLimitForTests, allowRequest, clientKey } from './rateLimit'
import type { ToolContext } from './tools'

// ── Synthetic fixtures (no real market data) ─────────────────────

const NOW = Date.UTC(2026, 5, 1, 12, 0, 30)
const MIN = 60_000
const OC = encodeOpenSymbol({ kind: 'onchain', network: 'solana', address: 'So1aNaTestMint111111111111111111111111111111' })
const CG = encodeOpenSymbol({ kind: 'coin', coinId: 'ripple' })

function minutes(n: number, endT: number): OfCandle[] {
  const out: OfCandle[] = []
  for (let i = 0; i < n; i++) {
    const t = endT - (n - i) * MIN
    out.push({
      t, tfMs: MIN, bin: 1, o: 10, h: 12, l: 9, c: 11,
      levels: [{ p: 9, buy: 1, sell: 2 }, { p: 10, buy: 5, sell: 1 }, { p: 11, buy: 1, sell: 1 }],
      buy: 7, sell: 4, delta: 3, trades: 3, poc: 10, live: i === n - 1,
    })
  }
  return out
}

function fakeData(calls: string[] = []): McpDataSource {
  return {
    async markets(list, q) {
      calls.push(`markets:${list}:${q ?? ''}`)
      const res: MarketsResponse = {
        list, updatedAt: NOW, source: 'coingecko-pro',
        items: [{ id: OC, ticker: 'TEST', name: 'Test Token', network: 'solana', address: 'x', coinId: null, image: null, priceUsd: 0.0123456789, change24hPct: 12.3456, volume24hUsd: 1e6, marketCapUsd: 2e7, liquidityUsd: 3e5, rank: 1, hasOrderFlow: true }],
      }
      return res
    },
    async candles(id, tf, limit) {
      calls.push(`candles:${id}:${tf}:${limit}`)
      const out: OHLCV[] = []
      for (let i = 0; i < 700; i++) out.push({ time: i * 3_600_000, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 })
      return out
    },
    async orderflow(id, from, to) {
      calls.push(`of:${id}:${from}:${to}`)
      const events: OfEvent[] = [
        { kind: 'big_trade', t: NOW - 2 * MIN, price: 10.5, side: 'buy', qty: 100, usd: 5000, basis: 'tape' },
        { kind: 'big_trade', t: NOW - 3 * MIN, price: 10.1, side: 'sell', qty: 50, usd: 2500, basis: 'tape' },
      ]
      return { candles: minutes(30, Math.ceil(NOW / MIN) * MIN), events }
    },
    async liqHeatmap(asset) {
      calls.push(`liq:${asset}`)
      const res: LiqHeatmapResponse = {
        asset, priceUsd: 100, openInterestUsd: 5e9, exchanges: ['Venue A', 'Venue B'], bucketUsd: 1,
        times: [0, 1], prices: [98, 99, 100, 101, 102], cells: [[1, 2, 3, 4, 5], [5, 0, 1, 9, 2]],
        longLevels: [{ price: 98, usd: 1e6 }], shortLevels: [{ price: 102, usd: 2e6 }],
        model: 'Synthetic model sentence.', updatedAt: NOW, source: 'coingecko-pro',
      }
      return res
    },
  }
}

const ctx = (calls: string[] = []): ToolContext => ({ data: fakeData(calls), origin: 'https://open.example.app', now: () => NOW })

async function call(name: string, args: Record<string, unknown>, c: ToolContext = ctx()) {
  const r = await handleMessage({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name, arguments: args } }, c)
  if (!r || !('result' in r)) throw new Error(`no result: ${JSON.stringify(r)}`)
  return r.result as { content: Array<{ type: string; text: string }>; structuredContent: Record<string, any>; isError?: boolean }
}

// ── Protocol ──────────────────────────────────────────────────────

describe('protocol', () => {
  test('initialize negotiates the version and declares tools', async () => {
    const r = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } } }, ctx())
    expect(r && 'result' in r).toBe(true)
    const res = (r as any).result
    expect(res.protocolVersion).toBe('2025-03-26')
    expect(res.capabilities.tools).toEqual({ listChanged: false })
    expect(res.serverInfo.name).toBe('tradingproof-open')
    const r2 = await handleMessage({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '1999-01-01' } }, ctx())
    expect((r2 as any).result.protocolVersion).toBe(MCP_LATEST_VERSION)
  })

  test('notifications get no reply (HTTP 202)', async () => {
    const reply = await handlePost(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }), {}, ctx())
    expect(reply.status).toBe(202)
    expect(reply.body).toBeUndefined()
  })

  test('ping', async () => {
    const r = await handleMessage({ jsonrpc: '2.0', id: 'p', method: 'ping' }, ctx())
    expect(r).toEqual({ jsonrpc: '2.0', id: 'p', result: {} })
  })

  test('tools/list exposes the six read-only tools with schemas', async () => {
    const r = (await handleMessage({ jsonrpc: '2.0', id: 3, method: 'tools/list' }, ctx())) as any
    const names = r.result.tools.map((t: any) => t.name)
    expect(names).toEqual(['list_markets', 'get_candles', 'get_orderflow', 'get_liquidation_heatmap', 'formula_reference', 'create_indicator'])
    for (const t of r.result.tools) {
      expect(t.inputSchema.type).toBe('object')
      expect(t.annotations.readOnlyHint).toBe(true)
      expect(t.description.length).toBeGreaterThan(40)
    }
  })

  test('errors: parse, invalid request, unknown method, unknown tool, bad arguments', async () => {
    const parse = await handlePost('{nope', {}, ctx())
    expect(parse.status).toBe(400)
    expect((parse.body as any).error.code).toBe(JSONRPC.PARSE_ERROR)
    const inv = await handlePost(JSON.stringify({ id: 1, method: 'ping' }), {}, ctx())
    expect((inv.body as any).error.code).toBe(JSONRPC.INVALID_REQUEST)
    const nf = (await handleMessage({ jsonrpc: '2.0', id: 4, method: 'resources/list' }, ctx())) as any
    expect(nf.error.code).toBe(JSONRPC.METHOD_NOT_FOUND)
    const ut = (await handleMessage({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'drop_tables' } }, ctx())) as any
    expect(ut.error.code).toBe(JSONRPC.INVALID_PARAMS)
    const ba = (await handleMessage({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'ping', arguments: [1] } }, ctx())) as any
    expect(ba.error.code).toBe(JSONRPC.INVALID_PARAMS)
  })

  test('protocol version header, content type and body size', async () => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' })
    expect((await handlePost(body, { protocolVersion: '2099-01-01' }, ctx())).status).toBe(400)
    expect((await handlePost(body, { protocolVersion: '2025-06-18', contentType: 'application/json' }, ctx())).status).toBe(200)
    expect((await handlePost(body, { contentType: 'text/plain' }, ctx())).status).toBe(415)
    const big = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { pad: 'x'.repeat(MCP_MAX_BODY_BYTES) } })
    expect((await handlePost(big, {}, ctx())).status).toBe(413)
  })

  test('legacy batch', async () => {
    const reply = await handlePost(JSON.stringify([
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 1, method: 'ping' },
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    ]), {}, ctx())
    expect(reply.status).toBe(200)
    expect((reply.body as any[]).map((r) => r.id)).toEqual([1, 2])
    expect((await handlePost('[]', {}, ctx())).status).toBe(400)
  })
})

// ── Tools ─────────────────────────────────────────────────────────

describe('tools', () => {
  test('list_markets: trending and search validation', async () => {
    const calls: string[] = []
    const r = await call('list_markets', { list: 'trending' }, ctx(calls))
    expect(r.isError).toBeUndefined()
    expect(r.structuredContent.items[0].id).toBe(OC)
    expect(r.structuredContent.items[0].priceUsd).toBe(0.012345679)
    expect(JSON.parse(r.content[0]!.text).list).toBe('trending')
    const e = await call('list_markets', { list: 'search' })
    expect(e.isError).toBe(true)
    await call('list_markets', { list: 'search', q: ' bonk ' }, ctx(calls))
    expect(calls).toContain('markets:search:bonk')
  })

  test('get_candles: compact rows, limit cap, id and timeframe validation', async () => {
    const calls: string[] = []
    const r = await call('get_candles', { id: OC.toLowerCase(), timeframe: '1h', limit: 9999 }, ctx(calls))
    expect(r.structuredContent.count).toBe(500)
    expect(r.structuredContent.candles[0]).toEqual([200 * 3_600_000, 1, 2, 0.5, 1.5, 10])
    expect(calls[0]).toBe(`candles:${OC}:1h:500`)
    expect((await call('get_candles', { id: 'BTCUSDT', timeframe: '1h' })).isError).toBe(true)
    expect((await call('get_candles', { id: OC, timeframe: '7m' })).isError).toBe(true)
    expect((await call('get_candles', { id: OC, timeframe: '1d' })).structuredContent.timeframe).toBe('1D')
  })

  test('get_orderflow: per-candle rows, window profile, large trades; CG ids refused', async () => {
    const calls: string[] = []
    const r = await call('get_orderflow', { id: OC, timeframe: '5m', limit: 3 }, ctx(calls))
    expect(r.isError).toBeUndefined()
    const s = r.structuredContent
    expect(s.count).toBe(3)
    expect(s.columns[3]).toBe('delta')
    const last = s.rows[2]
    expect(last[3]).toBe(last[1] - last[2])
    expect(s.rows[2][4]).toBe(s.rows[0][3] + s.rows[1][3] + s.rows[2][3]) // running CVD
    expect(s.largestTrades[0].usd).toBe(5000)
    expect(s.window.poc).toBe(10)
    // window: minute-aligned, ≤ 24 h
    const [, , from, to] = calls[0]!.split(':')
    expect(Number(to) % MIN).toBe(0)
    expect(Number(to) - Number(from)).toBeLessThanOrEqual(24 * 3_600_000)
    const cg = await call('get_orderflow', { id: CG, timeframe: '5m' })
    expect(cg.isError).toBe(true)
    expect(cg.structuredContent.error).toContain('CG_')
  })

  test('get_liquidation_heatmap: compact, estimated', async () => {
    const r = await call('get_liquidation_heatmap', { asset: 'sol' })
    const s = r.structuredContent
    expect(s.asset).toBe('SOL')
    expect(s.estimated).toBe(true)
    expect(s.longLiquidationLevels[0]).toEqual({ price: 98, usd: 1e6 })
    expect(s.densestRowsNow.map((x: any) => x.price)).toEqual([102, 101, 100, 98])
    expect('cells' in s).toBe(false)
    expect((await call('get_liquidation_heatmap', { asset: 'DOGE' })).isError).toBe(true)
  })

  test('formula_reference', async () => {
    const r = await call('formula_reference', {})
    expect(r.structuredContent.examples.length).toBeGreaterThan(5)
    expect(r.structuredContent.orderflow.series.map((x: any) => x.id)).toContain('of_cvd')
  })

  test('create_indicator: valid → indicator, link and paste code that decode back', async () => {
    const r = await call('create_indicator', { name: 'Flow share', formula: 'of_delta() / max(of_volume().buy + of_volume().sell, 1)', color: '#3fb950' })
    expect(r.isError).toBeUndefined()
    const s = r.structuredContent
    expect(s.indicator).toEqual({ name: 'Flow share', formula: 'of_delta() / max(of_volume().buy + of_volume().sell, 1)', color: '#3FB950', placement: 'pane' })
    expect(s.usesOrderflow).toBe(true)
    expect(s.link.startsWith('https://open.example.app/?ind=')).toBe(true)
    expect(decodeIndicator(s.pasteCode)).toEqual(s.indicator)
    const ov = await call('create_indicator', { name: 'EMA', formula: 'ema(21)' })
    expect(ov.structuredContent.indicator.placement).toBe('overlay')
    const forced = await call('create_indicator', { name: 'EMA', formula: 'ema(21)', placement: 'pane' })
    expect(forced.structuredContent.indicator.placement).toBe('pane')
  })

  test('create_indicator: a formula that draws on sample data has no warning', async () => {
    for (const formula of ['ema(21)', 'of_delta() / max(of_volume().buy + of_volume().sell, 1)', 'of_cvd()']) {
      const r = await call('create_indicator', { name: 'ok', formula })
      expect(r.isError).toBeUndefined()
      expect(r.structuredContent.valid).toBe(true)
      expect(r.structuredContent.warning).toBeUndefined()
      expect(r.structuredContent.sampleCheck.candles).toBeGreaterThan(100)
    }
  })

  test('create_indicator: every output empty on sample data → valid:true plus a warning (never a silent valid)', async () => {
    for (const formula of ['sma(close, 5000)', '0 / 0']) {
      const r = await call('create_indicator', { name: 'empty', formula })
      expect(r.isError).toBeUndefined()
      expect(r.structuredContent.valid).toBe(true)
      expect(r.structuredContent.warning).toContain('empty')
      expect(Object.values(r.structuredContent.sampleCheck.valuesPerOutput as Record<string, number>).every((n) => n === 0)).toBe(true)
    }
  })

  test('create_indicator: invalid formula → isError with position and suggestions', async () => {
    const r = await call('create_indicator', { name: 'x', formula: 'ema(21) +\n rsx(14)' })
    expect(r.isError).toBe(true)
    const s = r.structuredContent
    expect(s.code).toBe('E_UNKNOWN_INDICATOR')
    expect(s.line).toBe(2)
    expect(s.column).toBe(2)
    expect(s.error).toContain('Line 2, col 2')
    expect((await call('create_indicator', { name: 'x', formula: 'close', color: 'blue' })).isError).toBe(true)
    expect((await call('create_indicator', { name: '   ', formula: 'close' })).isError).toBe(true)
  })

  test('data route errors become tool errors without internals', async () => {
    const failing: McpDataSource = { ...fakeData(), async candles() { throw new DataRouteError(404, 'unknown symbol') } }
    const r = await call('get_candles', { id: OC, timeframe: '1h' }, { data: failing, origin: 'https://x', now: () => NOW })
    expect(r.isError).toBe(true)
    expect(r.structuredContent.error).toContain('list_markets')
    const boom: McpDataSource = { ...fakeData(), async candles() { throw new Error('secret stack') } }
    const r2 = await call('get_candles', { id: OC, timeframe: '1h' }, { data: boom, origin: 'https://x', now: () => NOW })
    expect(r2.structuredContent.error).toBe('Internal error while running the tool.')
  })
})

// ── Order flow aggregation ────────────────────────────────────────

describe('order flow aggregation', () => {
  test('1-min interiors → 5-min candles aligned to the epoch', () => {
    const end = Date.UTC(2026, 0, 1, 0, 10)
    const agg = aggregateOfCandles(minutes(10, end), 5 * MIN)
    expect(agg.length).toBe(2)
    expect(agg[0]!.t % (5 * MIN)).toBe(0)
    expect(agg[0]!.buy).toBe(35)
    expect(agg[0]!.sell).toBe(20)
    expect(agg[0]!.delta).toBe(15)
    expect(agg[0]!.levels.find((l) => l.p === 10)!.buy).toBe(25)
    expect(agg[0]!.poc).toBe(10)
    expect(agg[1]!.live).toBe(true)
  })

  test('summary keeps the most recent rows', () => {
    const end = Date.UTC(2026, 0, 1, 1, 0)
    const s = summarizeOrderflow(minutes(60, end), [], 5 * MIN, 4)
    expect(s.rows.length).toBe(4)
    expect(s.rows[3]!.time).toBe(end - 5 * MIN)
    expect(s.rows[0]!.cvd).toBe(15)
  })
})

// ── Candle parsing (the server data source is covered in serverData.test.ts) ──

describe('candle parsing', () => {
  test('parseCandles accepts both shapes and drops junk', () => {
    expect(parseCandles([{ time: 2, open: 1, high: 1, low: 1, close: 1, volume: 1 }, { time: 1, open: 1, high: 1, low: 1, close: 1 }]).map((c) => c.time)).toEqual([1, 2])
    expect(parseCandles({ candles: [{ time: 'x' }, null] })).toEqual([])
  })

  test('refusals of the data layer read as a clear tool error', async () => {
    const refused: McpDataSource = { ...fakeData(), async candles() { throw new DataRouteError(422, 'timeframe_unavailable') } }
    const r = await call('get_candles', { id: CG, timeframe: '1m' }, { data: refused, origin: 'https://x', now: () => NOW })
    expect(r.isError).toBe(true)
    expect(r.structuredContent.error).toContain('timeframe_unavailable')
    expect(r.structuredContent.error).toContain('1m/3m')
    expect(r.structuredContent.error).not.toContain('try again shortly')
  })

  test('a bad argument reads as such, without the candle-timeframe hint', async () => {
    const bad: McpDataSource = { ...fakeData(), async markets() { throw new DataRouteError(400, 'q must be 1-64 letters, digits, spaces or . _ - $') } }
    const r = await call('list_markets', { list: 'search', q: 'x' }, { data: bad, origin: 'https://x', now: () => NOW })
    expect(r.isError).toBe(true)
    expect(r.structuredContent.error).toContain('q must be 1-64')
    expect(r.structuredContent.error).not.toContain('1m/3m')
  })
})

// ── Rate limit ────────────────────────────────────────────────────

describe('rate limit', () => {
  afterEach(() => _resetRateLimitForTests())
  test('fixed window per client', () => {
    for (let i = 0; i < 3; i++) expect(allowRequest('a', 1000, 3).ok).toBe(true)
    const blocked = allowRequest('a', 2000, 3)
    expect(blocked.ok).toBe(false)
    if (!blocked.ok) expect(blocked.retryAfterS).toBe(59)
    expect(allowRequest('b', 2000, 3).ok).toBe(true)
    expect(allowRequest('a', 61_000, 3).ok).toBe(true)
  })
  test('client key', () => {
    const h = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null })
    expect(clientKey(h({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }))).toBe('1.2.3.4')
    expect(clientKey(h({ 'x-real-ip': '5.6.7.8' }))).toBe('5.6.7.8')
    expect(clientKey(h({}))).toBe('anonymous')
  })
})
