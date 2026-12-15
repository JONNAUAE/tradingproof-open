import { beforeEach, describe, expect, test } from 'bun:test'
import { OffMarketDetector } from './offMarket'
import { __clearTapes, mergePage, readTape } from './tape'
import { fakeClient, trade, tradesPage } from './testkit'

const TOKEN = 'MemeMint111'
const T0 = 1_765_000_000_000

function rows(from: number, n: number, price = 1, prefix = 'r') {
  return Array.from({ length: n }, (_, i) => ({ id: `${prefix}${from + i}`, t: T0 + (from + i) * 1_000, side: (i % 2 ? 'sell' : 'buy') as 'buy' | 'sell', qty: 100, usd: 100 * price * (1 + (i % 3) * 0.0002) }))
}

beforeEach(() => __clearTapes())

describe('mergePage', () => {
  test('overlapping pages keep the tape continuous; a jump opens a gap', () => {
    const tape = { detector: new OffMarketDetector(), coverageFrom: null as number | null, newest: null as number | null, poolHits: new Map<string, number>() }
    const a = [trade(T0, 1), trade(T0 + 1_000, 1)]
    expect(mergePage(tape, a, T0)).toBe(true)
    expect(tape.coverageFrom).toBe(T0)
    expect(mergePage(tape, [trade(T0 + 1_000, 1), trade(T0 + 2_000, 1)], T0)).toBe(true)
    expect(tape.coverageFrom).toBe(T0)
    expect(mergePage(tape, [trade(T0 + 60_000, 1)], T0)).toBe(false)
    expect(tape.coverageFrom).toBe(T0 + 60_000)
  })
})

describe('readTape', () => {
  test('pro: seeds with older pages, then merges the live page without duplicates', async () => {
    let head = tradesPage(TOKEN, rows(200, 100), 'C1')
    const client = fakeClient([
      [/trades\?cursor=C1/, tradesPage(TOKEN, rows(100, 100), 'C2')],
      [/trades\?cursor=C2/, tradesPage(TOKEN, rows(0, 100), null)],
      [/\/tokens\/MemeMint111\/trades$/, () => head],
    ])
    const v1 = await readTape(client, 'solana', TOKEN, T0 + 400_000)
    expect(v1.scope).toBe('token')
    expect(v1.coverageFrom).toBe(T0)
    expect(client.calls.length).toBe(3)
    const n1 = v1.trades.length
    expect(n1).toBeGreaterThan(280) // a few at the tip wait for confirmation
    head = tradesPage(TOKEN, rows(250, 100), 'C1')
    const v2 = await readTape(client, 'solana', TOKEN, T0 + 410_000)
    expect(client.calls.length).toBe(4)
    expect(v2.lastTradeAt).toBe(T0 + 349_000)
    expect(new Set(v2.trades.map((t) => t.id)).size).toBe(v2.trades.length)
    expect(v2.trades.length).toBeGreaterThan(n1)
  })

  test('within the live TTL the tape is not refetched', async () => {
    const client = fakeClient([[/trades/, tradesPage(TOKEN, rows(0, 20))]])
    await readTape(client, 'solana', TOKEN, T0)
    await readTape(client, 'solana', TOKEN, T0 + 500)
    expect(client.calls.length).toBe(1)
  })

  test('no key: most liquid pool trades only', async () => {
    const client = fakeClient([
      [/\/tokens\/MemeMint111\/pools/, { data: [{ attributes: { address: 'SMALL', reserve_in_usd: '5' } }, { attributes: { address: 'BIG', reserve_in_usd: '900' } }] }],
      [/\/pools\/BIG\/trades/, tradesPage(TOKEN, rows(0, 20).map((r) => ({ ...r, pool: '' })))],
    ], 'public')
    const v = await readTape(client, 'solana', TOKEN, T0 + 30_000)
    expect(v.scope).toBe('pool')
    expect(v.pools).toEqual(['BIG'])
    expect(client.calls.some((c) => c.includes('/pools/BIG/trades'))).toBe(true)
  })

  test('a failing first fetch is an error', async () => {
    const client = fakeClient([[/trades/, new Error('down')]])
    await expect(readTape(client, 'solana', TOKEN, T0)).rejects.toThrow('down')
  })
})
