import { describe, expect, test } from 'bun:test'
import { CgApiError } from './cg/client'
import { freshnessOf, resolveWindow } from './cg/orderflow'
import { cacheControl, jsonError, parseIntParam, parseMs, parsePositive, parseSymbol, parseTimeframe, upstreamFailure } from './http'

const NOW = 1_765_000_000_000

describe('query validation', () => {
  test('symbol: Open ids only, any case', () => {
    const ok = parseSymbol('cg_726970706c65') // "ripple"
    expect(ok.ok && ok.value.sym).toEqual({ kind: 'coin', coinId: 'ripple' })
    expect(parseSymbol('BTCUSDT').ok).toBe(false)
    expect(parseSymbol(null).ok).toBe(false)
  })

  test('timeframe: case-sensitive catalog', () => {
    expect(parseTimeframe('1D').ok).toBe(true)
    expect(parseTimeframe('1d').ok).toBe(false)
  })

  test('integers and epoch ms', async () => {
    expect(parseIntParam('20', 'limit', 1, 100, 5)).toEqual({ ok: true, value: 20 })
    expect(parseIntParam(null, 'limit', 1, 100, 5)).toEqual({ ok: true, value: 5 })
    expect(parseIntParam('0', 'limit', 1, 100, 5).ok).toBe(false)
    expect(parseIntParam('1e3', 'limit', 1, 100, 5).ok).toBe(false)
    expect(parseMs(String(NOW), 'before', NOW)).toEqual({ ok: true, value: NOW })
    expect(parseMs('1765000000', 'before', NOW).ok).toBe(false) // seconds, not ms
    expect(parseMs(String(NOW + 5 * 86_400_000), 'before', NOW).ok).toBe(false)
    const bad = parseMs('abc', 'from', NOW)
    expect(bad.ok).toBe(false)
    if (!bad.ok) {
      expect(bad.response.status).toBe(400)
      expect(await bad.response.json()).toEqual({ error: 'invalid_params', message: 'from must be epoch milliseconds', param: 'from' })
    }
  })

  test('positive decimals', () => {
    expect(parsePositive('0.05', 'bin')).toEqual({ ok: true, value: 0.05 })
    expect(parsePositive('1e-8', 'bin')).toEqual({ ok: true, value: 1e-8 })
    expect(parsePositive('-1', 'bin').ok).toBe(false)
    expect(parsePositive('0', 'bin').ok).toBe(false)
  })
})

describe('cache headers and failures', () => {
  test('cache-control', () => {
    expect(cacheControl({ sMaxAge: 2, swr: 5 })).toBe('public, s-maxage=2, stale-while-revalidate=5')
    expect(cacheControl({ sMaxAge: 0, swr: 0 })).toBe('no-store')
  })

  test('upstream failures map to status and retry hints', () => {
    expect(upstreamFailure(new CgApiError('cg_rate_limited', 429, '/x', 30_000))).toEqual({ status: 429, error: 'rate_limited', retryAfterMs: 30_000 })
    expect(upstreamFailure(new CgApiError('cg_http', 404, '/x')).status).toBe(404)
    expect(upstreamFailure(new CgApiError('cg_timeout', null, '/x')).status).toBe(502)
    expect(upstreamFailure(new Error('boom')).status).toBe(500)
  })

  test('a rate-limited error carries Retry-After (seconds, rounded up) so every client reads the same 429', async () => {
    const r = jsonError(429, 'rate_limited', 'x', { retryAfterMs: 12_300 })
    expect(r.status).toBe(429)
    expect(r.headers.get('retry-after')).toBe('13')
    expect(await r.json()).toMatchObject({ error: 'rate_limited', retryAfterMs: 12_300 })
    expect(jsonError(404, 'not_found', 'x', { retryAfterMs: 60_000 }).headers.get('retry-after')).toBeNull()
  })
})

describe('order flow window', () => {
  test('defaults to 3 h, rejects > 24 h and inverted ranges', () => {
    expect(resolveWindow(undefined, undefined, NOW)).toEqual({ from: NOW - 3 * 3_600_000, to: NOW })
    expect(resolveWindow(NOW - 25 * 3_600_000, NOW, NOW)).toEqual({ error: 'range_too_long' })
    expect(resolveWindow(NOW, NOW - 1, NOW)).toEqual({ error: 'invalid_range' })
  })

  test('freshness', () => {
    expect(freshnessOf(NOW - 1_000, NOW, 300_000)).toEqual({ lastTradeAt: NOW - 1_000, lagMs: 1_000, staleAfterMs: 300_000, stale: false })
    expect(freshnessOf(null, NOW, 300_000).stale).toBe(true)
  })
})
