// ═══════════════════════════════════════════════════════════════════
// TradingProof Open MCP — protocol layer (Streamable HTTP, stateless, JSON responses)
//
// MCP 2025-06-18 over JSON-RPC 2.0, by hand (no SDK: the route stays a plain Web
// Request → Response handler and every path is unit-tested):
//   initialize · notifications/initialized · ping · tools/list · tools/call
// · No session (no Mcp-Session-Id), no server→client stream: GET answers 405.
// · A POST holding only notifications/responses ⇒ 202 with no body.
// · Requests ⇒ 200 application/json with the response (an array for a legacy batch).
// · An unsupported MCP-Protocol-Version header ⇒ 400.
// · Body size capped on input; tool output capped on the way out.
// Pure: no Next.js, no network (data comes through ToolContext).
// ═══════════════════════════════════════════════════════════════════
import { callTool, TOOL_DEFINITIONS, toolError, type ToolContext } from './tools'

export const MCP_LATEST_VERSION = '2025-06-18'
export const MCP_SUPPORTED_VERSIONS: readonly string[] = ['2025-06-18', '2025-03-26', '2024-11-05']
export const MCP_MAX_BODY_BYTES = 64 * 1024
export const MCP_MAX_RESULT_BYTES = 256 * 1024
const MAX_BATCH = 16

export const SERVER_INFO = { name: 'tradingproof-open', title: 'TradingProof Open', version: '0.1.0' } as const

export const SERVER_INSTRUCTIONS =
  'TradingProof Open: charting software data for any CoinGecko token. Use list_markets to find an asset id, ' +
  'get_candles / get_orderflow to read price and real on-chain order flow (OC_ ids only), get_liquidation_heatmap ' +
  'for ESTIMATED liquidation levels of BTC/ETH/SOL/BNB/XRP, and formula_reference + create_indicator to build an ' +
  'indicator the user can open on the chart. Read-only; nothing here is financial advice.'

export const JSONRPC = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
} as const

type Id = string | number | null

interface RpcError { code: number; message: string; data?: unknown }
export type RpcResponse =
  | { jsonrpc: '2.0'; id: Id; result: unknown }
  | { jsonrpc: '2.0'; id: Id; error: RpcError }

export interface HttpReply {
  status: number
  headers: Record<string, string>
  /** JSON body (undefined ⇒ empty body). */
  body?: unknown
}

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }

const rpcError = (id: Id, code: number, message: string, data?: unknown): RpcResponse =>
  ({ jsonrpc: '2.0', id, error: data === undefined ? { code, message } : { code, message, data } })

const isId = (v: unknown): v is string | number => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v))

/** Byte length of a string in UTF-8. */
export function utf8Bytes(s: string): number {
  return new TextEncoder().encode(s).length
}

/** Version negotiation: echo a supported version, else answer with the latest. */
export function negotiateVersion(requested: unknown): string {
  return typeof requested === 'string' && MCP_SUPPORTED_VERSIONS.includes(requested) ? requested : MCP_LATEST_VERSION
}

/** Handles ONE JSON-RPC message. Returns null for notifications and responses (no reply). */
export async function handleMessage(msg: unknown, ctx: ToolContext): Promise<RpcResponse | null> {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return rpcError(null, JSONRPC.INVALID_REQUEST, 'Invalid Request')
  const m = msg as Record<string, unknown>
  if (m.jsonrpc !== '2.0') return rpcError(isId(m.id) ? m.id : null, JSONRPC.INVALID_REQUEST, "Invalid Request: jsonrpc must be '2.0'")
  const hasId = 'id' in m
  // A response from the client (we never send requests, so nothing to match): ignore.
  if (!('method' in m) && ('result' in m || 'error' in m)) return null
  if (typeof m.method !== 'string') return rpcError(hasId && isId(m.id) ? m.id : null, JSONRPC.INVALID_REQUEST, 'Invalid Request: missing method')
  if (!hasId) return null // notification (notifications/initialized, notifications/cancelled, …): accepted, no reply
  if (!isId(m.id)) return rpcError(null, JSONRPC.INVALID_REQUEST, 'Invalid Request: id must be a string or a number')
  const id = m.id
  const params = m.params === undefined ? {} : m.params
  if (params === null || typeof params !== 'object') return rpcError(id, JSONRPC.INVALID_PARAMS, 'Invalid params: must be an object')
  const p = params as Record<string, unknown>

  switch (m.method) {
    case 'initialize':
      return {
        jsonrpc: '2.0', id,
        result: {
          protocolVersion: negotiateVersion(p.protocolVersion),
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions: SERVER_INSTRUCTIONS,
        },
      }
    case 'ping':
      return { jsonrpc: '2.0', id, result: {} }
    case 'tools/list':
      return { jsonrpc: '2.0', id, result: { tools: TOOL_DEFINITIONS } }
    case 'tools/call': {
      const name = p.name
      if (typeof name !== 'string' || !name) return rpcError(id, JSONRPC.INVALID_PARAMS, 'Invalid params: name is required')
      if (p.arguments !== undefined && (p.arguments === null || typeof p.arguments !== 'object' || Array.isArray(p.arguments))) {
        return rpcError(id, JSONRPC.INVALID_PARAMS, 'Invalid params: arguments must be an object')
      }
      let result
      try {
        result = await callTool(name, p.arguments ?? {}, ctx)
      } catch {
        return rpcError(id, JSONRPC.INTERNAL_ERROR, 'Internal error')
      }
      if (!result) return rpcError(id, JSONRPC.INVALID_PARAMS, `Unknown tool: ${name.slice(0, 64)}`)
      if (utf8Bytes(JSON.stringify(result)) > MCP_MAX_RESULT_BYTES) {
        result = toolError('The result is too large. Ask for fewer candles (lower limit) or a narrower search.')
      }
      return { jsonrpc: '2.0', id, result }
    }
    default:
      return rpcError(id, JSONRPC.METHOD_NOT_FOUND, `Method not found: ${m.method.slice(0, 64)}`)
  }
}

/** Handles the body of a POST /api/mcp. */
export async function handlePost(
  bodyText: string,
  headers: { protocolVersion?: string | null; contentType?: string | null },
  ctx: ToolContext,
): Promise<HttpReply> {
  const pv = headers.protocolVersion
  if (pv && !MCP_SUPPORTED_VERSIONS.includes(pv)) {
    return { status: 400, headers: JSON_HEADERS, body: rpcError(null, JSONRPC.INVALID_REQUEST, `Unsupported MCP-Protocol-Version: ${pv.slice(0, 32)}. Supported: ${MCP_SUPPORTED_VERSIONS.join(', ')}`) }
  }
  if (headers.contentType && !/application\/json/i.test(headers.contentType)) {
    return { status: 415, headers: JSON_HEADERS, body: rpcError(null, JSONRPC.INVALID_REQUEST, 'Content-Type must be application/json') }
  }
  if (utf8Bytes(bodyText) > MCP_MAX_BODY_BYTES) {
    return { status: 413, headers: JSON_HEADERS, body: rpcError(null, JSONRPC.INVALID_REQUEST, `Request body over ${MCP_MAX_BODY_BYTES} bytes`) }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(bodyText)
  } catch {
    return { status: 400, headers: JSON_HEADERS, body: rpcError(null, JSONRPC.PARSE_ERROR, 'Parse error') }
  }
  if (Array.isArray(parsed)) {
    // Legacy batch (2025-03-26 clients). Bounded.
    if (parsed.length === 0 || parsed.length > MAX_BATCH) {
      return { status: 400, headers: JSON_HEADERS, body: rpcError(null, JSONRPC.INVALID_REQUEST, `Batch must hold 1 to ${MAX_BATCH} messages`) }
    }
    const replies: RpcResponse[] = []
    for (const msg of parsed) {
      const r = await handleMessage(msg, ctx)
      if (r) replies.push(r)
    }
    return replies.length === 0 ? { status: 202, headers: {} } : { status: 200, headers: JSON_HEADERS, body: replies }
  }
  const reply = await handleMessage(parsed, ctx)
  if (!reply) return { status: 202, headers: {} }
  // An invalid request still gets a JSON-RPC error body; HTTP 400 when it was not even a request.
  const status = 'error' in reply && reply.error.code === JSONRPC.INVALID_REQUEST ? 400 : 200
  return { status, headers: JSON_HEADERS, body: reply }
}
