// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — donation addresses (pure, unit-tested).
// By default the card shows the project's own addresses. Whoever deploys a
// fork can replace them with public env vars:
//   NEXT_PUBLIC_DONATION_SOL_ADDRESS  (Solana, base58)
//   NEXT_PUBLIC_DONATION_BTC_ADDRESS  (Bitcoin mainnet: bc1q…, bc1p…, 1…, 3…)
// Empty ⇒ the project address. Set but malformed ⇒ that network is hidden
// (never a wrong address, never a silent swap to someone else's wallet).
// Both hidden ⇒ "coming soon".
// ═══════════════════════════════════════════════════════════════════

import { isBitcoinAddress, isSolanaAddress } from './walletAddress'

export { isBitcoinAddress, isSolanaAddress }

export type DonationChain = 'sol' | 'btc'

export interface DonationTarget {
  chain: DonationChain
  address: string
  /** Wallet deep link (Solana Pay / BIP-21) — also the QR payload. */
  uri: string
}

/** The project's donation addresses (public, published in the README). */
export const PROJECT_DONATION = {
  sol: 'EKgBJDakHiBUY6G21Dfm3xKKG28Ng1A6v6tRmLT1j74s',
  btc: 'bc1q3ylwppllzqyz6q9fp8wnsjpmfxwflz3xyh845c',
} as const

/** Valid donation targets, Solana first. Empty array → "coming soon". */
export function donationTargets(sol: string | undefined | null, btc: string | undefined | null): DonationTarget[] {
  const out: DonationTarget[] = []
  const s = (sol ?? '').trim() || PROJECT_DONATION.sol
  const b = (btc ?? '').trim() || PROJECT_DONATION.btc
  if (isSolanaAddress(s)) out.push({ chain: 'sol', address: s, uri: `solana:${s}` })
  if (isBitcoinAddress(b)) out.push({ chain: 'btc', address: b, uri: `bitcoin:${b}` })
  return out
}

/** "7xKX…9fQm" — for labels; the full address is always one tap away (copy). */
export function shortAddress(address: string, head = 4, tail = 4): string {
  if (address.length <= head + tail + 1) return address
  return `${address.slice(0, head)}…${address.slice(-tail)}`
}
