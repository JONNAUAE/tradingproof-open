// Synthetic CoinGecko-shaped bodies for the liquidation heatmap tests. No real data.

export const H = 3_600_000

/** A derivatives exchange body with USDT perps for the given assets. */
export function venueBody(name: string, assets: Array<{ base: string; oi: number; funding: number; index: number }>) {
  return {
    name,
    open_interest_btc: 1,
    tickers: [
      ...assets.map((a) => ({
        symbol: `${a.base}USDT`,
        base: a.base,
        target: 'USDT',
        contract_type: 'perpetual',
        index: a.index,
        funding_rate: a.funding,
        open_interest_usd: a.oi,
        expired_at: null,
      })),
      // Noise the parser must skip: coin-margined, dated futures, zero OI.
      { symbol: 'BTCUSD', base: 'BTC', target: 'USD', contract_type: 'perpetual', index: 1, funding_rate: 1, open_interest_usd: 9e12, expired_at: null },
      { symbol: 'BTCUSDT_0327', base: 'BTC', target: 'USDT', contract_type: 'futures', index: 1, funding_rate: 1, open_interest_usd: 9e12, expired_at: 1 },
      { symbol: 'XRPUSDT', base: 'XRP', target: 'USDT', contract_type: 'perpetual', index: 1, funding_rate: 1, open_interest_usd: 0, expired_at: null },
    ],
  }
}

/** /ohlc rows [closeTime, o, h, l, c], hourly, a gentle sine around `price`. */
export function ohlcRows(endMs: number, hours: number, price: number): number[][] {
  const rows: number[][] = []
  for (let i = hours - 1; i >= 0; i--) {
    const close = endMs - i * H
    const mid = price * (1 + 0.02 * Math.sin((hours - i) / 9))
    rows.push([close, mid, mid * 1.003, mid * 0.997, mid])
  }
  return rows
}

/** /market_chart body with rolling 24 h volume points and prices. */
export function marketChartBody(endMs: number, hours: number, price: number, vol24: number) {
  const total_volumes: number[][] = []
  const prices: number[][] = []
  for (let i = hours; i >= 0; i--) {
    total_volumes.push([endMs - i * H, vol24])
    prices.push([endMs - i * H, price])
  }
  return { prices, market_caps: [], total_volumes }
}
