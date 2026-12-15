import { afterEach, describe, expect, test } from 'bun:test'
import { _pollNowForTests, _setLatestFetcherForTests, io, liveStalled, POLL_MS, subscribeLiveStalled } from './socketShim'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const candle = (time: number, close: number) => ({ time, open: 1, high: 2, low: 0.5, close, volume: 10 })

afterEach(() => _setLatestFetcherForTests(null))

describe('socket.io shim (REST polling)', () => {
  test('connects asynchronously and emits the live candle of a subscribed series', async () => {
    const calls: string[] = []
    _setLatestFetcherForTests(async (s, t) => { calls.push(`${s}:${t}`); return candle(60_000, 1.5) })
    const sock = io('ignored')
    const events: Array<[string, unknown]> = []
    sock.on('connect', () => events.push(['connect', null]))
    sock.on('candle:live:oc_ab:1m', (c) => events.push(['live', c]))
    sock.emit('subscribe', { symbol: 'OC_AB', timeframe: '1m' })
    await wait(30)
    expect(events[0][0]).toBe('connect')
    expect(events[1]).toEqual(['live', { ...candle(60_000, 1.5), confirmed: false }])
    expect(calls).toEqual(['oc_ab:1m'])
    sock.disconnect()
  })

  test('two sockets on the same series share one poll; unsubscribe stops polling', async () => {
    let n = 0
    _setLatestFetcherForTests(async () => { n++; return candle(60_000, 1) })
    const a = io()
    const b = io()
    a.emit('subscribe', { symbol: 'oc_x', timeframe: '5m' })
    b.emit('subscribe', { symbol: 'OC_X', timeframe: '5m' })
    await wait(30)
    expect(n).toBe(1)
    a.emit('unsubscribe', { symbol: 'oc_x', timeframe: '5m' })
    b.disconnect()
    await wait(POLL_MS + 200)
    expect(n).toBe(1)
  })

  test('when the latest time moves forward, the previous candle is confirmed first', async () => {
    let next = candle(60_000, 1)
    _setLatestFetcherForTests(async () => next)
    const sock = io()
    const seen: string[] = []
    sock.on('candle:confirmed:oc_y:1m', (c: { time: number; confirmed: boolean }) => seen.push(`confirmed ${c.time} ${c.confirmed}`))
    sock.on('candle:live:oc_y:1m', (c: { time: number; confirmed: boolean }) => seen.push(`live ${c.time} ${c.confirmed}`))
    sock.emit('subscribe', { symbol: 'oc_y', timeframe: '1m' })
    await wait(30)
    next = candle(120_000, 2)
    await wait(POLL_MS + 200)
    expect(seen).toEqual(['live 60000 false', 'confirmed 60000 true', 'live 120000 false'])
    sock.disconnect()
  })

  test('two failed polls in a row mark the series paused (no «live» over a stale price); a good poll clears it', async () => {
    let down = true
    _setLatestFetcherForTests(async () => { if (down) throw new Error('latest 500'); return candle(60_000, 1) })
    const flips: boolean[] = []
    const off = subscribeLiveStalled(() => flips.push(liveStalled('OC_Z', '1m')))
    const sock = io()
    sock.emit('subscribe', { symbol: 'OC_Z', timeframe: '1m' })
    await wait(30) // first poll fails: one miss is noise
    expect(liveStalled('OC_Z', '1m')).toBe(false)
    await _pollNowForTests('OC_Z', '1m') // second miss in a row
    expect(liveStalled('oc_z', '1m')).toBe(true)
    down = false
    await _pollNowForTests('OC_Z', '1m')
    expect(liveStalled('OC_Z', '1m')).toBe(false)
    expect(flips).toEqual([true, false])
    off()
    sock.disconnect()
  })

  test('acknowledgement callbacks get a reply', async () => {
    _setLatestFetcherForTests(async () => null)
    const sock = io()
    let acked = false
    sock.emit('identify', { any: 1 }, () => { acked = true })
    await wait(10)
    expect(acked).toBe(true)
    sock.disconnect()
  })
})
