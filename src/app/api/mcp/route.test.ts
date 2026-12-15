import { describe, expect, test } from 'bun:test'
import { MCP_MAX_BODY_BYTES } from '@/open/mcp/protocol'
import { POST } from './route'

const CHUNK = 16 * 1024
const HEADERS = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }

/** A chunked body (no Content-Length) that counts how many chunks the server pulled. */
function dripRequest(totalBytes: number, ip: string): { req: Request; pulled: () => number } {
  let pulled = 0
  const chunk = new TextEncoder().encode('x'.repeat(CHUNK))
  const body = new ReadableStream<Uint8Array>({
    pull(ctrl) {
      if (pulled * CHUNK >= totalBytes) { ctrl.close(); return }
      pulled++
      ctrl.enqueue(chunk)
    },
  })
  const req = new Request('http://localhost/api/mcp', { method: 'POST', body, duplex: 'half', headers: { ...HEADERS, 'x-forwarded-for': ip } } as RequestInit)
  return { req, pulled: () => pulled }
}

describe('POST /api/mcp — body cap', () => {
  test('a chunked body with no Content-Length stops being read right after the cap (413), not at its end', async () => {
    const { req, pulled } = dripRequest(8 * 1024 * 1024, '203.0.113.71')
    const res = await POST(req)
    expect(res.status).toBe(413)
    // 64 KB in 16 KB chunks: the reader may pull a couple past the cap, never the 512 chunks of the 8 MB.
    expect(pulled()).toBeLessThanOrEqual(MCP_MAX_BODY_BYTES / CHUNK + 2)
  })

  test('a small chunked body split mid-character still reaches the protocol intact', async () => {
    const bytes = new TextEncoder().encode(JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'ping', params: { note: 'año ✓' } }))
    const cut = bytes.indexOf(0xc3) + 1 // inside the two-byte «ñ»
    const body = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(bytes.slice(0, cut)); c.enqueue(bytes.slice(cut)); c.close() } })
    const res = await POST(new Request('http://localhost/api/mcp', { method: 'POST', body, duplex: 'half', headers: { ...HEADERS, 'x-forwarded-for': '203.0.113.72' } } as RequestInit))
    expect(res.status).toBe(200)
    const reply = (await res.json()) as { id: number; result?: unknown }
    expect(reply.id).toBe(7)
    expect(reply.result).toEqual({})
  })
})
