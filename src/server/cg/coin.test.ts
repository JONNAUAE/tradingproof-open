// Synthetic data only: no real CoinGecko response is stored in the repo.
import { afterEach, describe, expect, test } from 'bun:test'
import { CgApiError, __setCgClientForTests } from './client'
import { coinData, isCoinId, readFundamentals, readNews, safeHttpUrl, toMs } from './coin'
import { fakeClient } from './testkit'
import { GET } from '@/app/api/open/coin/route'

const COIN = {
  id: 'alpha-coin',
  symbol: 'alp',
  name: 'Alpha Coin',
  market_cap_rank: 7,
  image: { thumb: 'https://img.example/t.png', small: 'https://img.example/s.png' },
  categories: ['Layer 1 (L1)', 'Smart Contract Platform', 'Layer 1 (L1)', null, ''],
  market_data: {
    current_price: { usd: 150.5, eur: 140 },
    price_change_percentage_24h: -2.5,
    market_cap: { usd: 70_000_000_000 },
    fully_diluted_valuation: { usd: 90_000_000_000 },
    total_volume: { usd: 3_200_000_000 },
    circulating_supply: 465_000_000,
    total_supply: 590_000_000,
    max_supply: null,
    ath: { usd: 300 },
    ath_date: { usd: '2025-01-19T10:00:00.000Z' },
    ath_change_percentage: { usd: -49.8 },
    atl: { usd: 0.5 },
    atl_date: { usd: '2020-05-11T19:35:23.449Z' },
    atl_change_percentage: { usd: 30000 },
    last_updated: '2026-12-15T06:00:00.000Z',
  },
}

const newsRow = (i: number, over: Record<string, unknown> = {}) => ({
  title: `Headline ${i}`,
  url: `https://news.example/a${i}`,
  image: `https://news.example/a${i}.jpg`,
  author: `Writer ${i}`,
  posted_at: 1_765_000_000 + i * 60,
  related_coin_ids: ['alpha-coin'],
  source_name: 'Example Wire',
  type: 'news',
  ...over,
})

describe('readFundamentals', () => {
  test('reads the USD fields, ATH/ATL and unique categories', () => {
    const f = readFundamentals(COIN)!
    expect(f.coinId).toBe('alpha-coin')
    expect(f.symbol).toBe('ALP')
    expect(f.rank).toBe(7)
    expect(f.priceUsd).toBe(150.5)
    expect(f.fdvUsd).toBe(90_000_000_000)
    expect(f.maxSupply).toBeNull()
    expect(f.athChangePct).toBe(-49.8)
    expect(f.athAt).toBe(Date.parse('2025-01-19T10:00:00.000Z'))
    expect(f.atlUsd).toBe(0.5)
    expect(f.categories).toEqual(['Layer 1 (L1)', 'Smart Contract Platform'])
    expect(f.image).toBe('https://img.example/s.png')
  })
  test('missing market data ⇒ nulls, not zeros; not a coin ⇒ null', () => {
    const f = readFundamentals({ id: 'bare', name: 'Bare' })!
    expect(f.priceUsd).toBeNull()
    expect(f.marketCapUsd).toBeNull()
    expect(f.categories).toEqual([])
    expect(readFundamentals({ error: 'coin not found' })).toBeNull()
    expect(readFundamentals(null)).toBeNull()
  })
})

describe('readNews', () => {
  test('array or { data } bodies, newest first, deduplicated by URL, capped', () => {
    const rows = [newsRow(1), newsRow(3), newsRow(2), newsRow(3)]
    for (const body of [rows, { data: rows }]) {
      const items = readNews(body)
      expect(items.map((n) => n.title)).toEqual(['Headline 3', 'Headline 2', 'Headline 1'])
      expect(items[0].postedAt).toBe((1_765_000_000 + 180) * 1000)
      expect(items[0].source).toBe('Example Wire')
    }
    expect(readNews(Array.from({ length: 15 }, (_, i) => newsRow(i))).length).toBe(10)
  })
  test('drops items without a title or a safe http(s) link', () => {
    const items = readNews([
      newsRow(1, { url: 'javascript:alert(1)' }),
      newsRow(2, { title: '  ' }),
      newsRow(3, { image: 'data:image/png;base64,AAAA' }),
    ])
    expect(items.length).toBe(1)
    expect(items[0].title).toBe('Headline 3')
    expect(items[0].image).toBeNull()
    expect(readNews({ status: 'nope' })).toEqual([])
  })
})

describe('helpers', () => {
  test('toMs: seconds, ms, ISO, junk', () => {
    expect(toMs(1_700_000_000)).toBe(1_700_000_000_000)
    expect(toMs(1_700_000_000_000)).toBe(1_700_000_000_000)
    expect(toMs('2024-01-01T00:00:00Z')).toBe(Date.parse('2024-01-01T00:00:00Z'))
    expect(toMs('soon')).toBeNull()
    expect(toMs(0)).toBeNull()
  })
  test('safeHttpUrl and isCoinId', () => {
    expect(safeHttpUrl('ftp://x.example/a')).toBeNull()
    expect(safeHttpUrl('/relative')).toBeNull()
    expect(safeHttpUrl('https://x.example/a')).toBe('https://x.example/a')
    expect(isCoinId('bitcoin')).toBe(true)
    expect(isCoinId('usd-coin')).toBe(true)
    expect(isCoinId('Bitcoin')).toBe(false)
    expect(isCoinId('../x')).toBe(false)
    expect(isCoinId('a b')).toBe(false)
    expect(isCoinId('')).toBe(false)
  })
})

describe('coinData', () => {
  test('asks for fundamentals without tickers and news filtered by coin', async () => {
    const c = fakeClient([['/coins/alpha-coin', COIN], ['/news', [newsRow(1)]]])
    const out = (await coinData(c, 'alpha-coin', 42))!
    expect(out.fundamentals.name).toBe('Alpha Coin')
    expect(out.news.length).toBe(1)
    expect(out.newsError).toBeNull()
    expect(out.updatedAt).toBe(42)
    const fund = c.calls.find((p) => p.startsWith('/coins/'))!
    expect(fund).toContain('tickers=false')
    expect(fund).toContain('community_data=false')
    expect(fund).toContain('developer_data=false')
    expect(fund).toContain('sparkline=false')
    expect(c.calls).toContain('/news?coin_id=alpha-coin&per_page=10')
  })
  test('news failure keeps the fundamentals', async () => {
    const c = fakeClient([['/coins/', COIN], ['/news', new CgApiError('cg_rate_limited', 429, '/news', 20_000)]])
    const out = (await coinData(c, 'alpha-coin'))!
    expect(out.news).toEqual([])
    expect(out.newsError).toBe('rate_limited')
  })
  test('unknown coin ⇒ null; other fundamentals failures throw', async () => {
    const c404 = fakeClient([['/coins/', new CgApiError('cg_http', 404, '/coins/x')], ['/news', []]])
    expect(await coinData(c404, 'x')).toBeNull()
    const c500 = fakeClient([['/coins/', new CgApiError('cg_http', 500, '/coins/x')], ['/news', []]])
    await expect(coinData(c500, 'x')).rejects.toBeInstanceOf(CgApiError)
  })
})

describe('GET /api/open/coin', () => {
  afterEach(() => __setCgClientForTests(null))
  const call = (q: string) => GET(new Request(`http://localhost/api/open/coin${q}`))

  test('400 without or with a malformed coinId', async () => {
    expect((await call('')).status).toBe(400)
    expect((await call('?coinId=..%2Fsecret')).status).toBe(400)
  })
  test('200 with CDN cache headers', async () => {
    __setCgClientForTests(fakeClient([['/coins/', COIN], ['/news', [newsRow(1)]]]))
    const res = await call('?coinId=alpha-coin')
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('public, s-maxage=300, stale-while-revalidate=600')
    const body = await res.json()
    expect(body.fundamentals.coinId).toBe('alpha-coin')
    expect(body.news[0].url).toBe('https://news.example/a1')
  })
  test('429 + Retry-After when the budget is spent; 404 for an unknown coin', async () => {
    __setCgClientForTests(fakeClient([['/coins/', new CgApiError('cg_rate_limited', 429, '/coins/a', 20_000)], ['/news', []]]))
    const res = await call('?coinId=alpha-coin')
    expect(res.status).toBe(429)
    expect(res.headers.get('retry-after')).toBe('20')
    __setCgClientForTests(fakeClient([['/coins/', new CgApiError('cg_http', 404, '/coins/a')], ['/news', []]]))
    expect((await call('?coinId=nope')).status).toBe(404)
  })
})
