// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — share link of a formula indicator: `<origin>/?ind=<token>`
// token = base64url (no padding) of the UTF-8 JSON of an OpenIndicator (src/open/contracts.ts).
// Produced by the MCP tool `create_indicator`, read by the code panel. Every decode is
// sanitized: a link is untrusted input. Pure: works in the browser, Node and Bun.
// ═══════════════════════════════════════════════════════════════════
import type { OpenIndicator } from '../contracts'
import { FORMULA_MAX_LENGTH } from '@tp/indicators'

export const INDICATOR_NAME_MAX = 48
export const DEFAULT_INDICATOR_COLOR = '#8B79D4'
/** A token can never be longer than this (formula cap + JSON + base64 overhead). */
export const INDICATOR_TOKEN_MAX = 4096

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/
const TOKEN_RE = /^[A-Za-z0-9_-]+$/

/** Normalizes a colour to #RRGGBB (accepts #RGB); anything else ⇒ null. */
export function normalizeColor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const s = raw.trim()
  if (HEX_COLOR_RE.test(s)) return s.toUpperCase()
  if (/^#[0-9a-fA-F]{3}$/.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toUpperCase()
  return null
}

/**
 * Trims and collapses whitespace; control characters become spaces; invisible format characters
 * (zero-width spaces and joiners, bidi overrides and isolates, BOM, soft hyphen — Unicode Cf) are
 * removed, so a name cannot hide text or flip its direction. Caps the length by code point (an emoji
 * is never split).
 */
export function cleanIndicatorName(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const s = raw.replace(/\p{Cc}/gu, ' ').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').trim()
  return Array.from(s).slice(0, INDICATOR_NAME_MAX).join('').trim()
}

/** A valid OpenIndicator from untrusted input, or null. Does NOT compile the formula. */
export function sanitizeIndicator(raw: unknown): OpenIndicator | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const name = cleanIndicatorName(r.name)
  const formula = typeof r.formula === 'string' ? r.formula.replace(/\r\n?/g, '\n') : ''
  if (!name || !formula.trim() || formula.length > FORMULA_MAX_LENGTH) return null
  const color = normalizeColor(r.color) ?? DEFAULT_INDICATOR_COLOR
  const placement = r.placement === 'overlay' ? 'overlay' : 'pane'
  return { name, formula, color, placement }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlToBytes(token: string): Uint8Array | null {
  if (!TOKEN_RE.test(token)) return null
  const b64 = token.replace(/-/g, '+').replace(/_/g, '/')
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
  try {
    const bin = atob(padded)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

/** OpenIndicator → token. Throws if the indicator is not valid. */
export function encodeIndicator(ind: OpenIndicator): string {
  const clean = sanitizeIndicator(ind)
  if (!clean) throw new Error('invalid indicator')
  const json = JSON.stringify({ name: clean.name, formula: clean.formula, color: clean.color, placement: clean.placement })
  return bytesToBase64Url(new TextEncoder().encode(json))
}

/** Token → OpenIndicator (sanitized), or null when it is not a valid token. */
export function decodeIndicator(token: unknown): OpenIndicator | null {
  if (typeof token !== 'string' || token.length === 0 || token.length > INDICATOR_TOKEN_MAX) return null
  const bytes = base64UrlToBytes(token.trim())
  if (!bytes) return null
  try {
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return sanitizeIndicator(JSON.parse(json))
  } catch {
    return null
  }
}

/** `<origin>/?ind=<token>` (origin without trailing slash). */
export function indicatorLink(origin: string, ind: OpenIndicator): string {
  return `${origin.replace(/\/+$/, '')}/?ind=${encodeIndicator(ind)}`
}

/**
 * The token inside whatever the user pasted: a full link, a query string (`?ind=…`, `ind=…`)
 * or the bare token. Null when nothing usable is there.
 */
export function extractIndicatorToken(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const s = input.trim()
  if (!s || s.length > INDICATOR_TOKEN_MAX + 2048) return null
  const m = /(?:^|[?&#])ind=([A-Za-z0-9_-]+)/.exec(s)
  if (m) return m[1]!
  return TOKEN_RE.test(s) ? s : null
}
