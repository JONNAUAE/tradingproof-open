// Test helpers (synthetic data only): a fake CgClient and trade / page builders.
import type { CgClient, CgPlan } from './client'
import type { CgTrade } from './parse'

export interface FakeClient extends CgClient {
  calls: string[]
}

/** A CgClient that answers from a route table (first matching prefix wins). */
export function fakeClient(routes: Array<[string | RegExp, unknown | ((path: string) => unknown)]>, plan: CgPlan = 'pro'): FakeClient {
  const calls: string[] = []
  const answer = (path: string): Promise<unknown> => {
    calls.push(path)
    for (const [m, v] of routes) {
      const hit = typeof m === 'string' ? path.startsWith(m) : m.test(path)
      if (hit) {
        const out = typeof v === 'function' ? (v as (p: string) => unknown)(path) : v
        return out instanceof Error ? Promise.reject(out) : Promise.resolve(out)
      }
    }
    return Promise.reject(new Error(`no fake route for ${path}`))
  }
  return {
    calls,
    plan: () => plan,
    source: () => (plan === 'pro' ? 'coingecko-pro' : plan === 'demo' ? 'coingecko-demo' : 'geckoterminal-public'),
    hasKey: () => plan !== 'public',
    tokenLevel: () => plan === 'pro',
    onchain: <T>(path: string) => answer(path) as Promise<T>,
    coins: <T>(path: string) => answer(path) as Promise<T>,
    usage: () => ({}),
  }
}

let seq = 0
export function trade(timeMs: number, price: number, over: Partial<CgTrade> = {}): CgTrade {
  seq++
  const qty = over.qty ?? 10
  return { id: `t${seq}`, pool: 'POOL1', txHash: `tx${seq}`, timeMs, side: 'buy', price, qty, usd: price * qty, ...over }
}

/** A trades API page (newest first, like CoinGecko) for token `token`. */
export function tradesPage(token: string, rows: Array<{ id: string; t: number; side: 'buy' | 'sell'; qty: number; usd: number; pool?: string }>, nextCursor: string | null = null): unknown {
  return {
    data: rows.slice().sort((a, b) => b.t - a.t).map((r) => ({
      id: r.id,
      type: 'trade',
      attributes: {
        pool_address: r.pool ?? 'POOL1',
        block_timestamp: new Date(r.t).toISOString(),
        tx_hash: `tx_${r.id}`,
        kind: r.side,
        from_token_address: r.side === 'buy' ? 'QUOTE' : token,
        to_token_address: r.side === 'buy' ? token : 'QUOTE',
        from_token_amount: String(r.side === 'buy' ? r.usd : r.qty),
        to_token_amount: String(r.side === 'buy' ? r.qty : r.usd),
        price_from_in_usd: '1',
        price_to_in_usd: String(r.usd / r.qty),
        volume_in_usd: String(r.usd),
        is_anomalous: false,
      },
    })),
    meta: nextCursor ? { next_cursor: nextCursor } : {},
  }
}

/** An OHLCV API body from ASC bars. */
export function ohlcvBody(bars: Array<{ time: number; open: number; high: number; low: number; close: number; volume: number }>): unknown {
  return { data: { attributes: { ohlcv_list: bars.slice().reverse().map((b) => [b.time / 1000, b.open, b.high, b.low, b.close, b.volume]) } } }
}
