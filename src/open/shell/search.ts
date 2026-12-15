// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — market list search helpers (pure, unit-tested).
// The server does the real search (GET /api/open/markets?list=search&q=…);
// these helpers clean the query, decide when to call it, and rank the rows
// already loaded so the list reacts on the first keystroke.
// ═══════════════════════════════════════════════════════════════════
import type { MarketItem, MarketList } from '../contracts'

export const SEARCH_MIN_CHARS = 2
export const SEARCH_MAX_CHARS = 64
export const SEARCH_DEBOUNCE_MS = 300
export const SEARCH_MAX_RESULTS = 50

/** Trims, collapses spaces, drops a leading "$" (people type "$WIF") and caps the length. */
export function normalizeQuery(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().replace(/^\$+/, '').trim().slice(0, SEARCH_MAX_CHARS)
}

/** True when the query is long enough to send to the server. */
export function isSearchable(raw: string): boolean {
  return normalizeQuery(raw).length >= SEARCH_MIN_CHARS
}

/** URL of the markets route for a list (and a query for `search`). */
export function marketsUrl(list: MarketList, query?: string): string {
  if (list !== 'search') return `/api/open/markets?list=${list}`
  return `/api/open/markets?list=search&q=${encodeURIComponent(normalizeQuery(query ?? ''))}`
}

/**
 * Ranks loaded rows against a query. Lower score = better:
 *   0 exact ticker or exact address · 1 ticker prefix · 2 name prefix
 *   3 ticker contains · 4 name contains (or a word of the name starts with it)
 * Ties keep the input order (the list's own rank). Duplicated ids are dropped.
 */
export function rankLocalMatches(items: readonly MarketItem[], raw: string, limit = SEARCH_MAX_RESULTS): MarketItem[] {
  const q = normalizeQuery(raw).toLowerCase()
  if (!q) return []
  const seen = new Set<string>()
  const scored: Array<{ item: MarketItem; score: number; order: number }> = []
  items.forEach((item, order) => {
    if (seen.has(item.id)) return
    const score = matchScore(item, q)
    if (score === null) return
    seen.add(item.id)
    scored.push({ item, score, order })
  })
  scored.sort((a, b) => a.score - b.score || a.order - b.order)
  return scored.slice(0, limit).map((s) => s.item)
}

function matchScore(item: MarketItem, q: string): number | null {
  const ticker = item.ticker.toLowerCase()
  const name = item.name.toLowerCase()
  if (ticker === q) return 0
  if (item.address && item.address.toLowerCase() === q) return 0
  if (ticker.startsWith(q)) return 1
  if (name.startsWith(q)) return 2
  if (ticker.includes(q)) return 3
  if (name.includes(q)) return 4
  return null
}

/** Merges row lists by id, first occurrence wins (used to search across loaded tabs). */
export function uniqueById(...lists: ReadonlyArray<readonly MarketItem[]>): MarketItem[] {
  const seen = new Set<string>()
  const out: MarketItem[] = []
  for (const list of lists) {
    for (const item of list) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      out.push(item)
    }
  }
  return out
}
