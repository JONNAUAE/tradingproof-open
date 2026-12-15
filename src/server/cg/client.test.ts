import { describe, expect, test } from 'bun:test'
import { CgApiError, DEFAULT_BUDGET, budgetPerMinute, createCgClient, parseRetryAfterMs } from './client'

const SECRET = 'test-secret-value-123'

function harness(responses: Array<() => Response | Promise<Response>>, env = { key: SECRET, plan: '' }) {
  const seen: Array<{ url: string; headers: Record<string, string> }> = []
  let t = 1_000_000
  let i = 0
  const client = createCgClient({
    env: () => env,
    now: () => t,
    sleep: async (ms) => { t += ms },
    fetch: (async (url: string, init?: RequestInit) => {
      seen.push({ url, headers: (init?.headers ?? {}) as Record<string, string> })
      const r = responses[Math.min(i++, responses.length - 1)]
      return r()
    }) as unknown as typeof fetch,
  })
  return { client, seen, advance: (ms: number) => { t += ms } }
}

const ok = (body: unknown) => () => new Response(JSON.stringify(body), { status: 200 })

describe('CoinGecko client', () => {
  test('pro plan: pro host, key only in the header', async () => {
    const { client, seen } = harness([ok({ a: 1 })])
    expect(client.plan()).toBe('pro')
    expect(client.source()).toBe('coingecko-pro')
    expect(client.tokenLevel()).toBe(true)
    await client.onchain('/networks/solana/tokens/X/trades')
    expect(seen[0].url).toBe('https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/X/trades')
    expect(seen[0].url.includes(SECRET)).toBe(false)
    expect(seen[0].headers['x-cg-pro-api-key']).toBe(SECRET)
  })

  test('no key: GeckoTerminal for on-chain, public CoinGecko for coins, no key header', async () => {
    const { client, seen } = harness([ok({}), ok({})], { key: '', plan: '' })
    expect(client.source()).toBe('geckoterminal-public')
    expect(client.tokenLevel()).toBe(false)
    await client.onchain('/networks/solana/pools/P/ohlcv/minute')
    await client.coins('/coins/markets?vs_currency=usd')
    expect(seen[0].url).toBe('https://api.geckoterminal.com/api/v2/networks/solana/pools/P/ohlcv/minute')
    expect(seen[1].url).toBe('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd')
    expect(Object.keys(seen[0].headers)).toEqual(['accept'])
  })

  test('demo plan: public host with the demo header', async () => {
    const { client, seen } = harness([ok({})], { key: SECRET, plan: 'demo' })
    expect(client.source()).toBe('coingecko-demo')
    await client.onchain('/networks')
    expect(seen[0].url).toBe('https://api.coingecko.com/api/v3/onchain/networks')
    expect(seen[0].headers['x-cg-demo-api-key']).toBe(SECRET)
  })

  test('cache within TTL and one request in flight per URL', async () => {
    const { client, seen, advance } = harness([ok({ n: 1 }), ok({ n: 2 })])
    const [a, b] = await Promise.all([client.coins('/x', { ttlMs: 1_000 }), client.coins('/x', { ttlMs: 1_000 })])
    expect(a).toEqual({ n: 1 })
    expect(b).toEqual({ n: 1 })
    expect(seen.length).toBe(1)
    advance(500)
    expect(await client.coins('/x', { ttlMs: 1_000 })).toEqual({ n: 1 })
    advance(600)
    expect(await client.coins('/x', { ttlMs: 1_000 })).toEqual({ n: 2 })
    expect(seen.length).toBe(2)
  })

  test('429 with a short Retry-After is retried once', async () => {
    const { client, seen } = harness([() => new Response('', { status: 429, headers: { 'retry-after': '1' } }), ok({ fine: true })])
    expect(await client.coins('/y')).toEqual({ fine: true })
    expect(seen.length).toBe(2)
  })

  test('429 with a long Retry-After fails fast and pauses the host; the error never has the key', async () => {
    const { client, seen } = harness([() => new Response(SECRET, { status: 429, headers: { 'retry-after': '120' } })])
    const err = await client.coins('/z?x=1').catch((e) => e)
    expect(err).toBeInstanceOf(CgApiError)
    expect(err.code).toBe('cg_rate_limited')
    expect(err.retryAfterMs).toBe(120_000)
    expect(String(err.message)).not.toContain(SECRET)
    expect(String(err.message)).not.toContain('x=1')
    // Paused: the next call does not even reach the network.
    const again = await client.coins('/other').catch((e) => e)
    expect(again.code).toBe('cg_rate_limited')
    expect(seen.length).toBe(1)
  })

  test('stale-on-error: an expired copy is served when upstream fails', async () => {
    const { client, advance } = harness([ok({ v: 1 }), () => new Response('', { status: 500 })])
    await client.coins('/s', { ttlMs: 1_000, staleMs: 60_000 })
    advance(5_000)
    expect(await client.coins('/s', { ttlMs: 1_000, staleMs: 60_000 })).toEqual({ v: 1 })
  })

  test('404 is not retried and keeps its status', async () => {
    const { client, seen } = harness([() => new Response('', { status: 404 })])
    const err = await client.onchain('/networks/x/tokens/y').catch((e) => e)
    expect([err.code, err.status, seen.length]).toEqual(['cg_http', 404, 1])
  })
})

describe('COINGECKO_BUDGET_PER_MIN', () => {
  test('defaults per plan when unset or malformed', () => {
    for (const raw of [undefined, '', 'abc', '0', '-5', '12.5', '1e3']) {
      expect(budgetPerMinute('pro', raw)).toBe(DEFAULT_BUDGET.pro)
      expect(budgetPerMinute('gt-public', raw)).toBe(DEFAULT_BUDGET['gt-public'])
    }
  })

  test('replaces the budget of a keyed plan (up or down)', () => {
    expect(budgetPerMinute('pro', '60')).toBe(60)
    expect(budgetPerMinute('pro', ' 900 ')).toBe(900)
    expect(budgetPerMinute('demo', '10')).toBe(10)
  })

  test('can only lower the keyless public budgets (their limit is not ours to raise)', () => {
    expect(budgetPerMinute('gt-public', '5')).toBe(5)
    expect(budgetPerMinute('gt-public', '500')).toBe(DEFAULT_BUDGET['gt-public'])
    expect(budgetPerMinute('cg-public', '500')).toBe(DEFAULT_BUDGET['cg-public'])
  })

  test('the client stops at the configured budget and fails fast after the queue wait', async () => {
    let t = 9_000_000
    let calls = 0
    const client = createCgClient({
      env: () => ({ key: SECRET, plan: '', budgetPerMin: '3' }),
      now: () => t,
      sleep: async (ms) => { t += ms },
      fetch: (async () => { calls++; return new Response('{}', { status: 200 }) }) as unknown as typeof fetch,
    })
    for (let i = 0; i < 3; i++) await client.onchain(`/p${i}`)
    expect(client.usage().pro).toBe(3)
    const err = await client.onchain('/p3').catch((e) => e)
    expect(err).toBeInstanceOf(CgApiError)
    expect(err.code).toBe('cg_rate_limited')
    expect(calls).toBe(3)
  })
})

describe('parseRetryAfterMs', () => {
  test('seconds, HTTP date, junk', () => {
    expect(parseRetryAfterMs('2', 9, 0)).toBe(2_000)
    expect(parseRetryAfterMs(new Date(10_000).toUTCString(), 9, 4_000)).toBe(6_000)
    expect(parseRetryAfterMs('soon', 9, 0)).toBe(9)
    expect(parseRetryAfterMs(null, 9, 0)).toBe(9)
  })
})

describe('call log (OPEN_CG_LOG=1)', () => {
  test('one line per request that leaves the process, never the key; cache hits are silent', async () => {
    const lines: string[] = []
    let t = 5_000_000
    const client = createCgClient({
      env: () => ({ key: SECRET, plan: '' }),
      now: () => t,
      sleep: async (ms) => { t += ms },
      log: (line) => lines.push(line),
      fetch: (async () => new Response('{"a":1}', { status: 200 })) as unknown as typeof fetch,
    })
    await client.coins('/coins/markets?vs_currency=usd', { ttlMs: 60_000 })
    await client.coins('/coins/markets?vs_currency=usd', { ttlMs: 60_000 })
    await client.onchain('/networks/solana/trending_pools?page=1')
    expect(lines.length).toBe(2)
    expect(lines[0]).toContain('[cg]')
    expect(lines[0]).toContain('/coins/markets')
    expect(lines[0]).toContain('200')
    for (const l of lines) expect(l.includes(SECRET)).toBe(false)
  })
})
