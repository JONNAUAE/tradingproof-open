import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { encodeOpenSymbol } from '../symbols'
import { __setCgClientForTests } from '@/server/cg/client'
import { __clearTapes } from '@/server/cg/tape'
import { fakeClient, ohlcvBody, tradesPage } from '@/server/cg/testkit'
import { _clearServerDataCacheForTests } from './serverData'
import { _resetRateLimitForTests, MCP_REQUESTS_PER_MIN } from './rateLimit'
import { GET, OPTIONS, POST } from '../../app/api/mcp/route'

const MINT = 'RouteTestMint11111111111111111111111111111'
const OC = encodeOpenSymbol({ kind: 'onchain', network: 'solana', address: MINT })
const H = 3_600_000
const realFetch = globalThis.fetch
const fetched: string[] = []
// Synthetic CoinGecko behind the server functions: the MCP must reach it in-process, never over HTTP.
const cg = fakeClient([
  [/\/ohlcv\/hour/, ohlcvBody([{ time: Math.floor(Date.now() / H) * H - H, open: 1, high: 2, low: 0.5, close: 1.5, volume: 3 }])],
  [/\/trades/, tradesPage(MINT, [])],
])

beforeAll(() => {
  __clearTapes()
  _clearServerDataCacheForTests()
  __setCgClientForTests(cg)
  globalThis.fetch = (async (url: string | URL) => {
    fetched.push(String(url))
    return new Response('{}', { status: 500 })
  }) as typeof fetch
})
afterAll(() => {
  globalThis.fetch = realFetch
  __setCgClientForTests(null)
})

const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request('https://open.example.app/api/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'x-forwarded-for': '9.9.9.9', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }))

describe('POST /api/mcp', () => {
  test('initialize → initialized → tools/call over HTTP', async () => {
    _resetRateLimitForTests()
    const init = await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } } })
    expect(init.status).toBe(200)
    expect(init.headers.get('content-type')).toContain('application/json')
    expect(init.headers.get('mcp-session-id')).toBeNull()
    expect((await init.json()).result.protocolVersion).toBe('2025-06-18')

    const note = await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, { 'mcp-protocol-version': '2025-06-18' })
    expect(note.status).toBe(202)
    expect(await note.text()).toBe('')

    const res = await post({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_candles', arguments: { id: OC, timeframe: '1h', limit: 5 } } }, { 'mcp-protocol-version': '2025-06-18' })
    const body = await res.json()
    const rows = body.result.structuredContent.candles as number[][]
    expect(rows.length).toBeGreaterThan(0)
    expect(rows[0].slice(1, 5)).toEqual([1, 2, 0.5, 1.5])
    // Data came from the server functions in-process: the shared client was asked, nothing was fetched.
    expect(cg.calls.some((p) => p.includes(`/tokens/${MINT}/ohlcv/hour`))).toBe(true)
    expect(fetched).toEqual([])
  })

  test('links use the request origin', async () => {
    _resetRateLimitForTests()
    const res = await post({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'create_indicator', arguments: { name: 'RSI', formula: 'rsi(14)' } } })
    const body = await res.json()
    expect(body.result.structuredContent.link.startsWith('https://open.example.app/?ind=')).toBe(true)
  })

  test('fair-use limit answers 429 with Retry-After', async () => {
    _resetRateLimitForTests()
    let last: Response | null = null
    for (let i = 0; i <= MCP_REQUESTS_PER_MIN; i++) last = await post({ jsonrpc: '2.0', id: i, method: 'ping' }, { 'x-forwarded-for': '7.7.7.7' })
    expect(last!.status).toBe(429)
    expect(Number(last!.headers.get('retry-after'))).toBeGreaterThan(0)
  })

  test('oversized declared body → 413', async () => {
    _resetRateLimitForTests()
    const res = await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { 'content-length': String(10 * 1024 * 1024) })
    expect(res.status).toBe(413)
  })

  test('GET → 405, OPTIONS → CORS preflight', async () => {
    const g = await GET()
    expect(g.status).toBe(405)
    expect(g.headers.get('allow')).toContain('POST')
    const o = await OPTIONS()
    expect(o.status).toBe(204)
    expect(o.headers.get('access-control-allow-headers')).toContain('mcp-protocol-version')
  })
})
