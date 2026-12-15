// ═══════════════════════════════════════════════════════════════════
// TradingProof Open MCP — fair-use limit per client (in-process, best effort)
// Fixed one-minute window per IP. Serverless instances do not share it, so it is a brake on a
// runaway agent loop, not a security boundary; the data routes keep their own cache + CDN.
// ═══════════════════════════════════════════════════════════════════

export const MCP_REQUESTS_PER_MIN = 60
const WINDOW_MS = 60_000
const MAX_KEYS = 5000

const windows = new Map<string, { start: number; count: number }>()

/** Client key from proxy headers (first X-Forwarded-For hop, then X-Real-IP). */
export function clientKey(headers: { get(name: string): string | null }): string {
  const xff = headers.get('x-forwarded-for')
  const first = xff ? xff.split(',')[0]!.trim() : ''
  return (first || headers.get('x-real-ip') || 'anonymous').slice(0, 64)
}

export function allowRequest(key: string, now: number, limit = MCP_REQUESTS_PER_MIN): { ok: true } | { ok: false; retryAfterS: number } {
  let w = windows.get(key)
  if (!w || now - w.start >= WINDOW_MS) {
    if (!w && windows.size >= MAX_KEYS) {
      for (const [k, v] of windows) if (now - v.start >= WINDOW_MS) windows.delete(k)
      if (windows.size >= MAX_KEYS) windows.delete(windows.keys().next().value as string)
    }
    w = { start: now, count: 0 }
    windows.set(key, w)
  }
  w.count++
  if (w.count > limit) return { ok: false, retryAfterS: Math.max(1, Math.ceil((w.start + WINDOW_MS - now) / 1000)) }
  return { ok: true }
}

/** SOLO tests. */
export function _resetRateLimitForTests(): void { windows.clear() }
