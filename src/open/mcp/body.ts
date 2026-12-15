// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — MCP request body with a hard cap
// A chunked body has no Content-Length to check first: read it as a stream and stop (cancel) as soon as it passes
// the cap, instead of buffering whatever an unauthenticated caller sends and measuring it afterwards.
// ═══════════════════════════════════════════════════════════════════

/** The body as UTF-8 text (as Request.text() decodes it), or null once it passes `maxBytes`. */
export async function readTextCapped(req: Request, maxBytes: number): Promise<string | null> {
  if (!req.body) return ''
  const reader = req.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel().catch(() => {})
      return null
    }
    text += decoder.decode(value, { stream: true })
  }
  return text + decoder.decode()
}
