// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — asset symbol ids (shared contract: chart, data routes, lists, MCP)
//
// The TradingProof chart upper-cases symbol ids and uses them inside storage keys and
// event names, so an id must survive `toUpperCase()`, be reversible, and use only
// [A-Z0-9_]. Two kinds of asset:
//
//   · On-chain token — candles + order flow from CoinGecko on-chain trades (all pools):
//       OC_<HEX>   HEX = upper-case hex of the UTF-8 bytes of `${network}|${address}`
//       network = CoinGecko on-chain network id (solana, eth, base, bsc, arbitrum, ...)
//
//   · On-chain pair — the token's pools whose other side is one US dollar stablecoin:
//       OC_<HEX>   HEX = upper-case hex of `${network}|${address}|${quote}`, quote = USDT | USDC
//       (an OC_ id without a quote keeps meaning every pool of the token)
//
//   · CoinGecko coin with no usable on-chain pool — candles only, no order flow:
//       CG_<HEX>   HEX = upper-case hex of the UTF-8 bytes of the CoinGecko coin id
//
// Hex is case-insensitive, so `decodeOpenSymbol(id.toUpperCase())` always round-trips,
// even for case-sensitive Solana (base58) addresses.
// ═══════════════════════════════════════════════════════════════════

/** US dollar stablecoins an on-chain pair can be quoted in. */
export const PAIR_QUOTES = ['USDT', 'USDC'] as const
export type PairQuote = (typeof PAIR_QUOTES)[number]

export function isPairQuote(v: unknown): v is PairQuote {
  return v === 'USDT' || v === 'USDC'
}

export type OpenSymbol =
  | { kind: 'onchain'; network: string; address: string; quote?: PairQuote }
  | { kind: 'coin'; coinId: string }

const NETWORK_RE = /^[a-z0-9_-]{1,40}$/
const ADDRESS_RE = /^[A-Za-z0-9_.:-]{1,160}$/
const COIN_RE = /^[a-z0-9._-]{1,100}$/

function toHex(text: string): string {
  let out = ''
  for (const b of new TextEncoder().encode(text)) out += b.toString(16).padStart(2, '0')
  return out.toUpperCase()
}

function fromHex(hex: string): string | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9A-Fa-f]+$/.test(hex)) return null
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/** Builds the chart symbol id of an asset. Throws on a malformed network, address or coin id. */
export function encodeOpenSymbol(s: OpenSymbol): string {
  if (s.kind === 'onchain') {
    if (!NETWORK_RE.test(s.network)) throw new Error(`bad network: ${s.network}`)
    if (!ADDRESS_RE.test(s.address)) throw new Error(`bad address: ${s.address}`)
    if (s.quote !== undefined && !isPairQuote(s.quote)) throw new Error(`bad quote: ${String(s.quote)}`)
    return `OC_${toHex(s.quote ? `${s.network}|${s.address}|${s.quote}` : `${s.network}|${s.address}`)}`
  }
  if (!COIN_RE.test(s.coinId)) throw new Error(`bad coin id: ${s.coinId}`)
  return `CG_${toHex(s.coinId)}`
}

/** Reads a chart symbol id back (any letter case). Null when it is not a TradingProof Open id. */
export function decodeOpenSymbol(id: unknown): OpenSymbol | null {
  if (typeof id !== 'string') return null
  const up = id.trim().toUpperCase()
  if (up.startsWith('OC_')) {
    const text = fromHex(up.slice(3))
    if (text === null) return null
    const parts = text.split('|')
    if (parts.length !== 2 && parts.length !== 3) return null
    const [network, address, quote] = parts
    if (!NETWORK_RE.test(network) || !ADDRESS_RE.test(address)) return null
    if (quote === undefined) return { kind: 'onchain', network, address }
    return isPairQuote(quote) ? { kind: 'onchain', network, address, quote } : null
  }
  if (up.startsWith('CG_')) {
    const coinId = fromHex(up.slice(3))
    if (coinId === null || !COIN_RE.test(coinId)) return null
    return { kind: 'coin', coinId }
  }
  return null
}

/** True for any id built by `encodeOpenSymbol`. */
export function isOpenSymbol(id: unknown): id is string {
  return decodeOpenSymbol(id) !== null
}

/** True when the id is an on-chain token (the only kind with order flow). */
export function isOnchainSymbol(id: unknown): boolean {
  return decodeOpenSymbol(id)?.kind === 'onchain'
}

/** Quote of a pair id (USDT / USDC), null for any other id. */
export function pairQuoteOf(id: unknown): PairQuote | null {
  const s = decodeOpenSymbol(id)
  return s?.kind === 'onchain' && s.quote ? s.quote : null
}

/**
 * The same token with another quote: USDT / USDC gives that pair, null gives the all-pools
 * id. Ids that are not on-chain come back unchanged.
 */
export function withPairQuote(id: string, quote: PairQuote | null): string {
  const s = decodeOpenSymbol(id)
  if (!s || s.kind !== 'onchain') return id
  const base = { kind: 'onchain' as const, network: s.network, address: s.address }
  return encodeOpenSymbol(quote ? { ...base, quote } : base)
}

/** The quote a coin can really be paired with: USDT itself is shown as USDT/USDC, never USDT/USDT. */
export function quoteFor(baseTicker: string, wanted: PairQuote): PairQuote {
  if (baseTicker.trim().toUpperCase() !== wanted) return wanted
  return wanted === 'USDT' ? 'USDC' : 'USDT'
}

/** "BTC/USDT" — the label of a pair; the bare ticker when there is no quote. */
export function pairLabel(ticker: string, quote: PairQuote | null): string {
  const base = ticker.replace(/\/(USDT|USDC)$/i, '')
  return quote ? `${base}/${quote}` : base
}
