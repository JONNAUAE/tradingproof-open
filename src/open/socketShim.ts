// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — `socket.io-client` stand-in (aliased in next.config.js and tsconfig.json).
//
// The TradingProof chart receives live candles over Socket.IO: it emits `subscribe { symbol, timeframe }`
// and listens to `candle:live:<symbol>:<tf>` and `candle:confirmed:<symbol>:<tf>` (symbol lower-case).
// Open has no socket server (it deploys as serverless routes), so this shim keeps that exact contract and
// feeds it by polling the app's own REST route every POLL_MS:
//
//   GET /api/candles/latest?symbol=<symbol>&timeframe=<tf>  →  { candle: OHLCV | null, ... }
//
// · The open candle is emitted as `candle:live:<s>:<t>` ({ ...candle, confirmed: false }).
// · When the latest candle's time moves forward, the previous one is emitted first as
//   `candle:confirmed:<s>:<t>` ({ ...last seen state, confirmed: true }); the chart then refetches its tail.
// · Polling pauses while the tab is hidden and resumes (with an immediate poll) when it is visible again.
// · Rooms are shared: two sockets subscribed to the same series cause one poll, not two.
// · Every other event (identify, broker, alerts, user rooms) is accepted and ignored.
// ═══════════════════════════════════════════════════════════════════

type Listener = (...args: any[]) => void

/** How often a subscribed series asks for its latest candle. */
export const POLL_MS = 3_000
/** A failing poll backs off up to this. */
const MAX_BACKOFF_MS = 30_000
/** Failed polls in a row after which a series is «paused»: the legend stops calling a stale price live. */
export const STALL_AFTER_FAILURES = 2

interface WireCandle {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface LatestFetcher {
  (symbol: string, timeframe: string): Promise<WireCandle | null>
}

function isCandle(c: unknown): c is WireCandle {
  if (!c || typeof c !== 'object') return false
  const o = c as Record<string, unknown>
  return ['time', 'open', 'high', 'low', 'close'].every(k => typeof o[k] === 'number' && Number.isFinite(o[k] as number))
}

const defaultFetchLatest: LatestFetcher = async (symbol, timeframe) => {
  const url = `/api/candles/latest?symbol=${encodeURIComponent(symbol)}&timeframe=${encodeURIComponent(timeframe)}`
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error(`latest ${res.status}`)
  const body = (await res.json()) as { candle?: unknown }
  if (!isCandle(body?.candle)) return null
  const c = body.candle
  return { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: Number.isFinite(c.volume) ? c.volume : 0 }
}

// ─── Rooms (one poller per series, shared by every socket) ─────────

interface Room {
  key: string
  symbol: string
  timeframe: string
  sockets: Set<ShimSocket>
  last: WireCandle | null
  timer: ReturnType<typeof setTimeout> | null
  inFlight: boolean
  failures: number
}

const rooms = new Map<string, Room>()
let fetchLatest: LatestFetcher = defaultFetchLatest

/** Tests only: swap the REST reader (null = the real one) and drop every room. */
export function _setLatestFetcherForTests(fn: LatestFetcher | null): void {
  fetchLatest = fn ?? defaultFetchLatest
  for (const r of rooms.values()) if (r.timer) clearTimeout(r.timer)
  rooms.clear()
}

// ─── Paused series (read by the chart legend) ─────────────────────
const stallListeners = new Set<() => void>()

/** True while the series' latest-candle polls keep failing (STALL_AFTER_FAILURES in a row). */
export function liveStalled(symbol: string, timeframe: string): boolean {
  const room = rooms.get(`${String(symbol ?? '').toLowerCase()}:${String(timeframe ?? '')}`)
  return !!room && room.failures >= STALL_AFTER_FAILURES
}

/** Called whenever a series becomes paused or live again. */
export function subscribeLiveStalled(cb: () => void): () => void {
  stallListeners.add(cb)
  return () => { stallListeners.delete(cb) }
}

function notifyStall(): void {
  for (const cb of [...stallListeners]) {
    try { cb() } catch (err) { console.error('[TradingProof Open] live status listener error:', err) }
  }
}

/** Tests only: poll a subscribed series now (instead of waiting for its timer). */
export async function _pollNowForTests(symbol: string, timeframe: string): Promise<void> {
  const room = rooms.get(`${symbol.toLowerCase()}:${timeframe}`)
  if (!room) return
  if (room.timer) { clearTimeout(room.timer); room.timer = null }
  await poll(room)
}

function pageVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden'
}

function schedule(room: Room, ms: number): void {
  if (room.timer) clearTimeout(room.timer)
  room.timer = setTimeout(() => { room.timer = null; void poll(room) }, ms)
}

function broadcast(room: Room, event: string, payload: unknown): void {
  for (const s of [...room.sockets]) s._dispatch(event, payload)
}

async function poll(room: Room): Promise<void> {
  if (rooms.get(room.key) !== room || room.inFlight) return
  if (!pageVisible()) return // resumed by the visibilitychange listener
  room.inFlight = true
  const wasStalled = room.failures >= STALL_AFTER_FAILURES
  try {
    const latest = await fetchLatest(room.symbol, room.timeframe)
    room.failures = 0
    if (rooms.get(room.key) !== room) return
    if (latest) {
      const prev = room.last
      if (prev && latest.time > prev.time) {
        broadcast(room, `candle:confirmed:${room.key}`, { ...prev, confirmed: true })
      }
      if (!prev || latest.time >= prev.time) {
        room.last = latest
        broadcast(room, `candle:live:${room.key}`, { ...latest, confirmed: false })
      }
    }
  } catch {
    room.failures++
  } finally {
    room.inFlight = false
    if ((room.failures >= STALL_AFTER_FAILURES) !== wasStalled) notifyStall()
  }
  if (rooms.get(room.key) === room) {
    const delay = room.failures === 0 ? POLL_MS : Math.min(MAX_BACKOFF_MS, POLL_MS * 2 ** room.failures)
    schedule(room, delay)
  }
}

function join(sock: ShimSocket, symbol: string, timeframe: string): void {
  const sym = String(symbol ?? '').toLowerCase()
  const tf = String(timeframe ?? '')
  if (!sym || !tf) return
  const key = `${sym}:${tf}`
  let room = rooms.get(key)
  if (!room) {
    room = { key, symbol: sym, timeframe: tf, sockets: new Set(), last: null, timer: null, inFlight: false, failures: 0 }
    rooms.set(key, room)
    schedule(room, 0)
  }
  room.sockets.add(sock)
  sock._rooms.add(key)
}

function leave(sock: ShimSocket, symbol: string, timeframe: string): void {
  const key = `${String(symbol ?? '').toLowerCase()}:${String(timeframe ?? '')}`
  const room = rooms.get(key)
  sock._rooms.delete(key)
  if (!room) return
  room.sockets.delete(sock)
  if (room.sockets.size === 0) {
    if (room.timer) clearTimeout(room.timer)
    rooms.delete(key)
    if (room.failures >= STALL_AFTER_FAILURES) notifyStall()
  }
}

let visibilityBound = false
function bindVisibility(): void {
  if (visibilityBound || typeof document === 'undefined') return
  visibilityBound = true
  document.addEventListener('visibilitychange', () => {
    if (!pageVisible()) return
    for (const r of rooms.values()) schedule(r, 0)
  })
}

// ─── Socket ─────────────────────────────────────────────────────────

let nextId = 1

export class ShimSocket {
  id: string
  connected = false
  disconnected = true
  active = true
  /** Mirrors `socket.io` (the Manager) for code that listens to reconnect events. */
  readonly io = { on: (_e: string, _fn: Listener) => this.io, off: (_e?: string, _fn?: Listener) => this.io, opts: {} as Record<string, unknown> }
  readonly _rooms = new Set<string>()
  private listeners = new Map<string, Set<Listener>>()

  constructor() {
    this.id = `open-${nextId++}`
    bindVisibility()
    // Connect asynchronously, like the real client: listeners attached right after io() see 'connect'.
    setTimeout(() => this.connect(), 0)
  }

  connect(): this {
    if (!this.active) this.active = true
    if (this.connected) return this
    this.connected = true
    this.disconnected = false
    this._dispatch('connect')
    return this
  }

  open(): this {
    return this.connect()
  }

  disconnect(): this {
    for (const key of [...this._rooms]) {
      const [s, t] = key.split(':')
      leave(this, s, t)
    }
    const was = this.connected
    this.connected = false
    this.disconnected = true
    this.active = false
    if (was) this._dispatch('disconnect', 'io client disconnect')
    return this
  }

  close(): this {
    return this.disconnect()
  }

  on(event: string, fn: Listener): this {
    let set = this.listeners.get(event)
    if (!set) this.listeners.set(event, (set = new Set()))
    set.add(fn)
    return this
  }

  once(event: string, fn: Listener): this {
    const wrapped: Listener = (...args) => {
      this.off(event, wrapped)
      fn(...args)
    }
    return this.on(event, wrapped)
  }

  off(event?: string, fn?: Listener): this {
    if (event === undefined) this.listeners.clear()
    else if (!fn) this.listeners.delete(event)
    else this.listeners.get(event)?.delete(fn)
    return this
  }

  removeListener(event: string, fn?: Listener): this {
    return this.off(event, fn)
  }

  removeAllListeners(event?: string): this {
    return this.off(event)
  }

  listenersAny(): Listener[] {
    return []
  }

  hasListeners(event: string): boolean {
    return (this.listeners.get(event)?.size ?? 0) > 0
  }

  emit(event: string, ...args: any[]): this {
    const payload = args[0] as { symbol?: string; timeframe?: string } | undefined
    if (event === 'subscribe' && payload) join(this, payload.symbol ?? '', payload.timeframe ?? '')
    else if (event === 'unsubscribe' && payload) leave(this, payload.symbol ?? '', payload.timeframe ?? '')
    // Acknowledgement callbacks (last argument) get an empty reply so callers never hang.
    const ack = args[args.length - 1]
    if (typeof ack === 'function') setTimeout(() => ack(null), 0)
    return this
  }

  timeout(_ms: number): this {
    return this
  }

  /** Internal: delivers an event to this socket's listeners (errors are contained). */
  _dispatch(event: string, ...args: unknown[]): void {
    const set = this.listeners.get(event)
    if (!set) return
    for (const fn of [...set]) {
      try { fn(...args) } catch (err) { console.error('[TradingProof Open] socket listener error:', err) }
    }
  }
}

export type Socket = ShimSocket
export type ManagerOptions = Record<string, unknown>
export type SocketOptions = Record<string, unknown>

/** `io(url, opts)` — the URL and options are ignored: data always comes from this app's REST routes. */
export function io(_url?: unknown, _opts?: Partial<ManagerOptions & SocketOptions>): ShimSocket {
  return new ShimSocket()
}

export default io
