// TradingProof Open — chart labels of an Open id (pure): the ticker instead of the hex id, and the
// network the token's candles and trades come from (Top 100 coins are charted on Ethereum, Base,
// BNB Chain… not only on Solana). Non-Open symbols return null: the chart keeps its own label.
import { getSymbolMeta } from '@tp/types'
import { decodeOpenSymbol } from './symbols'
import { fallbackTicker, registeredOpenAsset } from './registry'

/** The logo of a registered Open asset (CoinGecko image, https only); null otherwise. */
export function openImageFor(id: string): string | null {
  if (!decodeOpenSymbol(id)) return null
  const src = registeredOpenAsset(id)?.image
  return typeof src === 'string' && /^https:\/\//i.test(src) ? src : null
}

const NETWORK_NAMES: Readonly<Record<string, string>> = Object.freeze({
  solana: 'Solana', eth: 'Ethereum', base: 'Base', bsc: 'BNB Chain', arbitrum: 'Arbitrum', polygon_pos: 'Polygon',
  avax: 'Avalanche', optimism: 'Optimism', tron: 'Tron', 'sui-network': 'Sui', ton: 'TON',
})

/** The chart label of an Open id (its ticker); null when the id is not an Open id. Never the hex id. */
export function openSymbolLabel(id: string): string | null {
  if (!decodeOpenSymbol(id)) return null
  const display = getSymbolMeta(String(id).trim().toUpperCase())?.display
  return display && !/^(OC|CG)_/i.test(display) ? display : fallbackTicker(id)
}

/** Display name of the network of an on-chain Open id; null for a coin (CG_) or a non-Open id. */
export function openNetworkName(id: string): string | null {
  const s = decodeOpenSymbol(id)
  if (!s || s.kind !== 'onchain') return null
  return NETWORK_NAMES[s.network] ?? s.network
}
