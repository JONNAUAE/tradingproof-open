'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — market list data for the shell.
// · useMarketList: GET /api/open/markets?list=…, refreshed every 60 s while
//   the tab is visible (no polling in the background), retried when the
//   connection comes back. A failed refresh keeps the last good rows.
// · useMarketSearch: debounced server search with an in-memory cache, so
//   retyping a query does not call the API again (fair use).
// The server route owns the CoinGecko key and the CDN cache; nothing here
// talks to CoinGecko directly.
// ═══════════════════════════════════════════════════════════════════
import { useCallback, useEffect, useRef, useState } from 'react'
import type { MarketItem, MarketList } from '../contracts'
import { classifyFailure, readMarketsItems, type MarketsErrorKind } from './errors'
import { isSearchable, marketsUrl, normalizeQuery, SEARCH_DEBOUNCE_MS } from './search'

export const REFRESH_MS = 60_000
const SEARCH_CACHE_MS = 60_000

export interface ListState {
  items: MarketItem[] | null
  /** Time of the last successful load (server `updatedAt` when present). */
  updatedAt: number | null
  error: MarketsErrorKind | null
  loading: boolean
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>

async function load(url: string, signal: AbortSignal, fetcher: Fetcher): Promise<{ items: MarketItem[]; updatedAt: number } | MarketsErrorKind> {
  let res: Response
  try {
    res = await fetcher(url, { signal, headers: { accept: 'application/json' } })
  } catch (err) {
    if (signal.aborted) throw err
    return classifyFailure({ status: null, online: typeof navigator === 'undefined' ? true : navigator.onLine })
  }
  let body: unknown
  try {
    body = await res.json()
  } catch {
    body = null
  }
  if (!res.ok) {
    const code = body && typeof body === 'object' ? (body as { error?: unknown }).error : null
    return classifyFailure({ status: res.status, online: true, code: typeof code === 'string' ? code : null })
  }
  const read = readMarketsItems(body)
  if (!read) return 'badResponse'
  // One odd row from the API must not empty the list: it is dropped and noted for whoever runs the app.
  if (read.dropped > 0) console.warn(`[markets] dropped ${read.dropped} malformed row(s) of ${url.split('?')[0]}`)
  const updatedAt = (body as { updatedAt?: unknown }).updatedAt
  return { items: read.items, updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now() }
}

function isVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden'
}

export function useMarketList(list: Exclude<MarketList, 'search'>, enabled: boolean, fetcher: Fetcher = fetch): ListState & { retry: () => void } {
  const [state, setState] = useState<ListState>({ items: null, updatedAt: null, error: null, loading: false })
  const lastAttempt = useRef(0)
  const ctrl = useRef<AbortController | null>(null)
  const inFlight = useRef(false)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher

  const run = useCallback(async () => {
    ctrl.current?.abort()
    const c = new AbortController()
    ctrl.current = c
    lastAttempt.current = Date.now()
    inFlight.current = true
    setState((s) => ({ ...s, loading: true }))
    try {
      const out = await load(marketsUrl(list), c.signal, fetcherRef.current)
      if (c.signal.aborted) return
      inFlight.current = false
      setState((s) =>
        typeof out === 'string'
          ? { ...s, error: out, loading: false }
          : { items: out.items, updatedAt: out.updatedAt, error: null, loading: false },
      )
    } catch {
      /* aborted: a newer request owns the state */
    }
  }, [list])

  useEffect(() => {
    if (!enabled) return
    // First load, then a fixed cadence while visible.
    if (Date.now() - lastAttempt.current >= REFRESH_MS || lastAttempt.current === 0) void run()
    const id = window.setInterval(() => {
      if (isVisible()) void run()
    }, REFRESH_MS)
    const onVisible = () => {
      if (isVisible() && Date.now() - lastAttempt.current >= REFRESH_MS) void run()
    }
    const onOnline = () => void run()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
      // Abort a request still in flight and forget the attempt, so the next
      // mount (StrictMode's mount→unmount→mount, or re-enabling the tab) loads again.
      if (ctrl.current && !ctrl.current.signal.aborted && inFlight.current) {
        ctrl.current.abort()
        lastAttempt.current = 0
      }
    }
  }, [enabled, run])

  return { ...state, retry: run }
}

export interface SearchState {
  /** Normalized query the results belong to. */
  query: string
  items: MarketItem[] | null
  error: MarketsErrorKind | null
  loading: boolean
}

const searchCache = new Map<string, { at: number; items: MarketItem[] }>()

export function useMarketSearch(rawQuery: string, fetcher: Fetcher = fetch): SearchState & { retry: () => void } {
  const query = normalizeQuery(rawQuery)
  const key = query.toLowerCase()
  const [state, setState] = useState<SearchState>({ query: '', items: null, error: null, loading: false })
  const [attempt, setAttempt] = useState(0)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher

  useEffect(() => {
    if (!isSearchable(query)) {
      setState({ query, items: null, error: null, loading: false })
      return
    }
    const cached = searchCache.get(key)
    if (cached && Date.now() - cached.at < SEARCH_CACHE_MS) {
      setState({ query, items: cached.items, error: null, loading: false })
      return
    }
    setState((s) => ({ query, items: s.query.toLowerCase() === key ? s.items : null, error: null, loading: true }))
    const c = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const out = await load(marketsUrl('search', query), c.signal, fetcherRef.current)
        if (c.signal.aborted) return
        if (typeof out === 'string') {
          setState({ query, items: null, error: out, loading: false })
          return
        }
        searchCache.set(key, { at: Date.now(), items: out.items })
        setState({ query, items: out.items, error: null, loading: false })
      } catch {
        /* aborted by a newer keystroke */
      }
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      c.abort()
    }
  }, [query, key, attempt])

  const retry = useCallback(() => {
    searchCache.delete(key)
    setAttempt((n) => n + 1)
  }, [key])

  return { ...state, retry }
}
