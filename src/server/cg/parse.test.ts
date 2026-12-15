import { describe, expect, test } from 'bun:test'
import { parseOhlcv, parseTokenPools, parseTrades, sameAddress } from './parse'
import { ohlcvBody, tradesPage } from './testkit'

describe('parseOhlcv', () => {
  test('returns ASC, drops broken rows and duplicates, widens extremes to the body', () => {
    const body = {
      data: {
        attributes: {
          ohlcv_list: [
            [180, 3, 3.5, 2.5, 3.2, 10],
            [120, 2, 2.1, 1.9, 2.4, 5], // high below close ⇒ widened to 2.4
            [120, 9, 9, 9, 9, 9], // duplicate time ⇒ first one wins
            [60, 0, 1, 1, 1, 1], // zero open ⇒ dropped
            ['x', 1, 1, 1, 1, 1], // bad time ⇒ dropped
          ],
        },
      },
    }
    const bars = parseOhlcv(body)
    expect(bars.map((b) => b.time)).toEqual([120_000, 180_000])
    expect(bars[0].high).toBe(2.4)
  })

  test('missing list ⇒ []', () => {
    expect(parseOhlcv({})).toEqual([])
    expect(parseOhlcv(null)).toEqual([])
  })

  test('round-trips the testkit body', () => {
    const src = [{ time: 60_000, open: 1, high: 2, low: 0.5, close: 1.5, volume: 3 }]
    expect(parseOhlcv(ohlcvBody(src))).toEqual(src)
  })
})

describe('parseTrades', () => {
  const TOKEN = 'TokenMint111'

  test('reads both sides from the token, price = US$ / qty, ASC', () => {
    const page = tradesPage(TOKEN, [
      { id: 'a', t: 2_000, side: 'sell', qty: 4, usd: 8 },
      { id: 'b', t: 1_000, side: 'buy', qty: 10, usd: 25 },
    ], 'CURSOR')
    const { trades, nextCursor } = parseTrades(page, TOKEN)
    expect(nextCursor).toBe('CURSOR')
    expect(trades.map((t) => [t.id, t.side, t.price, t.qty, t.usd])).toEqual([
      ['b', 'buy', 2.5, 10, 25],
      ['a', 'sell', 2, 4, 8],
    ])
  })

  test('skips anomalous trades and swaps that do not touch the token', () => {
    const page = tradesPage(TOKEN, [{ id: 'a', t: 1_000, side: 'buy', qty: 1, usd: 1 }]) as { data: Array<{ attributes: Record<string, unknown> }> }
    page.data.push({ attributes: { ...page.data[0].attributes, is_anomalous: true } })
    page.data.push({ attributes: { ...page.data[0].attributes, to_token_address: 'OTHER', from_token_address: 'QUOTE' } })
    expect(parseTrades(page, TOKEN).trades.length).toBe(1)
  })

  test('EVM addresses compare case-insensitively, Solana ones do not', () => {
    expect(sameAddress('0xAbC', '0xabc')).toBe(true)
    expect(sameAddress('AbC', 'abc')).toBe(false)
  })

  test('uses the pool argument when the row has no pool address', () => {
    const page = tradesPage(TOKEN, [{ id: 'a', t: 1_000, side: 'buy', qty: 1, usd: 1, pool: '' }])
    expect(parseTrades(page, TOKEN, 'POOLX').trades[0].pool).toBe('POOLX')
  })
})

describe('parseTokenPools', () => {
  test('most liquid first', () => {
    const body = {
      data: [
        { attributes: { address: 'p1', name: 'A', reserve_in_usd: '10', volume_usd: { h24: '1' } } },
        { attributes: { address: 'p2', name: 'B', reserve_in_usd: '500', volume_usd: { h24: '2' } } },
        { attributes: { name: 'no address' } },
      ],
    }
    expect(parseTokenPools(body).map((p) => p.address)).toEqual(['p2', 'p1'])
  })
})
