// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — pairs and sorting in the market list (pure, unit-tested).
//   · applyQuote: the Top 100 pairs shown in the user's stablecoin (USDT ⇄ USDC);
//   · sortByVolume: «most traded» / «least traded» by 24 h volume;
//   · pairState: which quote buttons work for the asset on the chart.
// ═══════════════════════════════════════════════════════════════════
import type { MarketItem, PairAvailability, PairQuote } from '../contracts'
import { pairLabel, pairQuoteOf, quoteFor, withPairQuote } from '../symbols'

export const QUOTES: readonly PairQuote[] = ['USDT', 'USDC']
export const DEFAULT_QUOTE: PairQuote = 'USDT'

export type VolumeSort = 'rank' | 'desc' | 'asc'
export const VOLUME_SORTS: readonly VolumeSort[] = ['rank', 'desc', 'asc']

/** rank → most traded → least traded → rank. */
export function nextVolumeSort(s: VolumeSort): VolumeSort {
  return s === 'rank' ? 'desc' : s === 'desc' ? 'asc' : 'rank'
}

/** The item as its pair against `quote` (only items that already are pairs change). */
export function itemWithQuote(item: MarketItem, wanted: PairQuote): MarketItem {
  const current = pairQuoteOf(item.id)
  if (!current) return item
  const base = item.baseTicker ?? item.ticker.replace(/\/(USDT|USDC)$/i, '')
  const quote = quoteFor(base, wanted)
  if (current === quote) return item
  return { ...item, id: withPairQuote(item.id, quote), ticker: pairLabel(base, quote), baseTicker: base, quote }
}

export function applyQuote(items: readonly MarketItem[], quote: PairQuote): MarketItem[] {
  return items.map((it) => itemWithQuote(it, quote))
}

/**
 * Sorted copy by 24 h volume. Rows without a volume go last in both directions; ties keep
 * the list order (stable). 'rank' returns the list as it came.
 */
export function sortByVolume(items: readonly MarketItem[], mode: VolumeSort): MarketItem[] {
  if (mode === 'rank') return items.slice()
  const dir = mode === 'desc' ? -1 : 1
  return items
    .map((item, i) => ({ item, i, v: typeof item.volume24hUsd === 'number' && Number.isFinite(item.volume24hUsd) ? item.volume24hUsd : null }))
    .sort((a, b) => {
      if (a.v === null || b.v === null) return a.v === b.v ? a.i - b.i : a.v === null ? 1 : -1
      return a.v === b.v ? a.i - b.i : (a.v - b.v) * dir
    })
    .map((x) => x.item)
}

export interface PairState {
  quote: PairQuote
  /** Per quote: true = has pools, false = none, null = not known yet. */
  available: Record<PairQuote, boolean | null>
  /** The quote to switch to when the current one has no pool and the other has (else null). */
  fallback: PairQuote | null
}

/** Quote buttons of the pair on the chart. `pairs` null = still loading (everything enabled). */
export function pairState(id: string, pairs: PairAvailability | null | undefined): PairState | null {
  const quote = pairQuoteOf(id)
  if (!quote) return null
  const available = {
    USDT: pairs ? pairs.USDT.length > 0 : null,
    USDC: pairs ? pairs.USDC.length > 0 : null,
  } as Record<PairQuote, boolean | null>
  const other: PairQuote = quote === 'USDT' ? 'USDC' : 'USDT'
  return { quote, available, fallback: available[quote] === false && available[other] === true ? other : null }
}
