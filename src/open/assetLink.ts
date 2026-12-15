// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — the open asset in the address (?id=<OC_…|CG_…>), pure helpers.
// The dashboard opens the asset of a shared link first, and keeps the address in step with the
// chart so the address bar is always a link to what is on screen.
// ═══════════════════════════════════════════════════════════════════
import { isOpenSymbol } from './symbols'

const MAX_ID_LENGTH = 700

/** The asset id of a query string (`?id=`), upper-cased; null when absent or not an Open id. */
export function linkedAssetId(search: string): string | null {
  let raw: string | null
  try {
    raw = new URLSearchParams(search).get('id')
  } catch {
    return null
  }
  if (!raw || raw.length > MAX_ID_LENGTH) return null
  const id = raw.trim().toUpperCase()
  return isOpenSymbol(id) ? id : null
}

export type AssetLinkState = { kind: 'none' } | { kind: 'valid'; id: string } | { kind: 'invalid' }

/** What the address asks for: no `?id=`, a valid Open id, or something the app cannot open (reported to the user). */
export function assetLinkState(search: string): AssetLinkState {
  let raw: string | null
  try {
    raw = new URLSearchParams(search).get('id')
  } catch {
    return { kind: 'none' }
  }
  if (raw === null || raw.trim() === '') return { kind: 'none' }
  const id = linkedAssetId(search)
  return id ? { kind: 'valid', id } : { kind: 'invalid' }
}

/** `href` (path + query + hash) with `id` set to the asset, or removed when `id` is null / not an Open id. */
export function withAssetParam(href: string, id: string | null): string {
  const url = new URL(href, 'http://local')
  if (id && isOpenSymbol(id)) url.searchParams.set('id', id.toUpperCase())
  else url.searchParams.delete('id')
  const qs = url.searchParams.toString()
  return `${url.pathname}${qs ? `?${qs}` : ''}${url.hash}`
}
