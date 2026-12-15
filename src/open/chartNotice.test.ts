import { describe, expect, test } from 'bun:test'
import { BackendHttpError, OPEN_SERVER_ERROR_RETRY_MS, emptyOpenHistory, openChartNotice, openServerFailure } from './chartNotice'
import { encodeOpenSymbol } from './symbols'

const BONK = encodeOpenSymbol({ kind: 'onchain', network: 'solana', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' })

describe('openChartNotice (what to say over a chart that cannot draw)', () => {
  test('history unavailable and nothing drawn ⇒ say so (never an endless «loading»)', () => {
    expect(openChartNotice({ candles: 0, history: 'unavailable' })).toBe('unavailable')
  })
  test('one candle only ⇒ the chart draws from the second one', () => {
    expect(openChartNotice({ candles: 1, history: null })).toBe('oneCandle')
  })
  test('still loading ⇒ no notice (the skeleton is right)', () => {
    expect(openChartNotice({ candles: 0, history: null })).toBeNull()
    expect(openChartNotice({ candles: 0, history: 'loading' })).toBeNull()
  })
  test('a drawn chart never gets a notice', () => {
    expect(openChartNotice({ candles: 300, history: 'unavailable' })).toBeNull()
    expect(openChartNotice({ candles: 2, history: null })).toBeNull()
  })
})

describe('emptyOpenHistory (an Open id whose history came back empty)', () => {
  test('an Open id ⇒ «unavailable / no history», retried later instead of thrown', () => {
    const r = emptyOpenHistory(BONK)
    expect(r).not.toBeNull()
    expect(r!.historyStatus).toBe('unavailable')
    expect(r!.reason).toBe('no_history')
    expect(r!.candles).toEqual([])
    expect(r!.retryAfterMs).toBeGreaterThan(0)
  })
  test('any other symbol ⇒ null (the old path)', () => {
    expect(emptyOpenHistory('BTCUSDT')).toBeNull()
  })
})

describe('server errors of this app (a raw 5xx of /api/candles, or no answer at all)', () => {
  test('notice: «server error» with a retry, not the CoinGecko text', () => {
    expect(openChartNotice({ candles: 0, history: 'unavailable', reason: 'server_error' })).toBe('serverError')
    expect(openChartNotice({ candles: 0, history: 'unavailable', reason: 'rate_limited' })).toBe('unavailable')
    expect(openChartNotice({ candles: 300, history: 'unavailable', reason: 'server_error' })).toBeNull()
  })
  test('a 5xx or a network failure of an Open id ⇒ «unavailable / server_error», retried', () => {
    for (const err of [new BackendHttpError(500), new BackendHttpError(503), new TypeError('Failed to fetch')]) {
      const r = openServerFailure(BONK, err)
      expect(r).not.toBeNull()
      expect(r!.historyStatus).toBe('unavailable')
      expect(r!.reason).toBe('server_error')
      expect(r!.retryAfterMs).toBe(OPEN_SERVER_ERROR_RETRY_MS)
    }
  })
  test('a timeout (cold asset), a 4xx or a non-Open symbol keep the old path', () => {
    expect(openServerFailure(BONK, new DOMException('timed out', 'TimeoutError'))).toBeNull()
    expect(openServerFailure(BONK, new DOMException('aborted', 'AbortError'))).toBeNull()
    expect(openServerFailure(BONK, new BackendHttpError(404))).toBeNull()
    expect(openServerFailure('BTCUSDT', new BackendHttpError(500))).toBeNull()
  })
})
