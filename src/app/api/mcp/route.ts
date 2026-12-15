// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — MCP server endpoint: POST /api/mcp (Streamable HTTP, stateless, no account)
// Protocol and tools live in src/open/mcp/** (pure, unit-tested); this file only adapts
// Next.js Request/Response and applies a per-IP fair-use limit. The tools read the server's data
// services in-process (src/open/mcp/serverData.ts): no HTTP call back to this deployment.
// ═══════════════════════════════════════════════════════════════════
import { createServerDataSource } from '@/open/mcp/serverData'
import { handlePost, JSONRPC, MCP_MAX_BODY_BYTES } from '@/open/mcp/protocol'
import { allowRequest, clientKey } from '@/open/mcp/rateLimit'
import { readTextCapped } from '@/open/mcp/body'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const CORS: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
  'access-control-allow-headers': 'content-type, accept, mcp-protocol-version, mcp-session-id',
  'access-control-max-age': '86400',
}

const data = createServerDataSource()

/** Public origin used in the links returned to the model. */
function publicOrigin(req: Request): string {
  return process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { ...CORS, ...(body === undefined ? {} : { 'content-type': 'application/json; charset=utf-8' }), 'cache-control': 'no-store', ...headers },
  })
}

export async function POST(req: Request): Promise<Response> {
  const key = clientKey(req.headers)
  const gate = allowRequest(key, Date.now())
  if (!gate.ok) {
    return json(429, { jsonrpc: '2.0', id: null, error: { code: -32000, message: `Rate limit: retry in ${gate.retryAfterS} s` } }, { 'retry-after': String(gate.retryAfterS) })
  }
  const tooBig = () => json(413, { jsonrpc: '2.0', id: null, error: { code: JSONRPC.INVALID_REQUEST, message: `Request body over ${MCP_MAX_BODY_BYTES} bytes` } })
  const declared = Number(req.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MCP_MAX_BODY_BYTES) return tooBig()
  // A chunked body declares no length: it is read with the same cap and dropped the moment it passes it.
  const text = await readTextCapped(req, MCP_MAX_BODY_BYTES)
  if (text === null) return tooBig()
  const reply = await handlePost(
    text,
    { protocolVersion: req.headers.get('mcp-protocol-version'), contentType: req.headers.get('content-type') },
    { data, origin: publicOrigin(req), now: () => Date.now() },
  )
  return json(reply.status, reply.body, reply.headers)
}

/** No server-initiated stream in this stateless server (spec: 405 when SSE is not offered). */
export async function GET(): Promise<Response> {
  return json(405, { jsonrpc: '2.0', id: null, error: { code: JSONRPC.METHOD_NOT_FOUND, message: 'Use POST: this MCP server is stateless and does not open an SSE stream.' } }, { allow: 'POST, OPTIONS' })
}

export async function DELETE(): Promise<Response> {
  return json(405, undefined, { allow: 'POST, OPTIONS' })
}

export async function OPTIONS(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS })
}
