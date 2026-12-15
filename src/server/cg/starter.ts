// TradingProof Open — a small fixed set of assets that always exists (no upstream call):
// the chart's default symbol list and a safe first asset.

import { encodeOpenSymbol } from '@/open/symbols'

export const STARTER_ASSETS = Object.freeze([
  { ticker: 'SOL', symbol: { kind: 'onchain', network: 'solana', address: 'So11111111111111111111111111111111111111112' } },
  { ticker: 'BTC', symbol: { kind: 'onchain', network: 'base', address: '0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf' } },
  { ticker: 'ETH', symbol: { kind: 'onchain', network: 'eth', address: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2' } },
  { ticker: 'BNB', symbol: { kind: 'onchain', network: 'bsc', address: '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c' } },
  { ticker: 'BONK', symbol: { kind: 'onchain', network: 'solana', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' } },
  { ticker: 'XRP', symbol: { kind: 'coin', coinId: 'ripple' } },
] as const)

export const STARTER_SYMBOLS: string[] = STARTER_ASSETS.map((a) => encodeOpenSymbol(a.symbol))
