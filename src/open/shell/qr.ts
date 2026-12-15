// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — minimal QR Code encoder (ISO/IEC 18004), client-side,
// no dependencies and no external service. Scope: byte mode, error
// correction level M, versions 1–10 (up to 213 bytes) — enough for a
// `solana:<address>` or `ethereum:<address>` payment link (~51 bytes → v4).
// The layout routines follow the public structure of the standard (function
// patterns, Reed–Solomon over GF(256)/0x11D, zig-zag placement, 8 masks with
// the 4 penalty rules). Unit-tested in qr.test.ts against published vectors.
// ═══════════════════════════════════════════════════════════════════

export interface QrCode {
  version: number
  /** Modules per side (17 + 4·version). */
  size: number
  mask: number
  /** modules[y][x] — true = dark. */
  modules: boolean[][]
}

/** Per version (index = version): EC codewords per block and the block groups [count, dataCodewords]. Level M. */
const EC_M: ReadonlyArray<{ ec: number; groups: ReadonlyArray<readonly [number, number]> }> = [
  { ec: 0, groups: [] },
  { ec: 10, groups: [[1, 16]] },
  { ec: 16, groups: [[1, 28]] },
  { ec: 26, groups: [[1, 44]] },
  { ec: 18, groups: [[2, 32]] },
  { ec: 24, groups: [[2, 43]] },
  { ec: 16, groups: [[4, 27]] },
  { ec: 18, groups: [[4, 31]] },
  { ec: 22, groups: [[2, 38], [2, 39]] },
  { ec: 22, groups: [[3, 36], [2, 37]] },
  { ec: 26, groups: [[4, 43], [1, 44]] },
]

const ALIGNMENT: ReadonlyArray<readonly number[]> = [
  [], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
]

export const QR_MAX_VERSION = 10
const EC_LEVEL_M_BITS = 0b00

export function dataCapacity(version: number): number {
  return EC_M[version].groups.reduce((sum, [count, len]) => sum + count * len, 0)
}

function charCountBits(version: number): number {
  return version <= 9 ? 8 : 16
}

/** Smallest version that holds `byteLength` bytes, or null when it does not fit in v1–10. */
export function pickVersion(byteLength: number): number | null {
  for (let v = 1; v <= QR_MAX_VERSION; v++) {
    if (4 + charCountBits(v) + 8 * byteLength <= dataCapacity(v) * 8) return v
  }
  return null
}

// ─── Reed–Solomon over GF(2^8), primitive polynomial 0x11D ───────────

export function gfMultiply(x: number, y: number): number {
  let z = 0
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z & 0xff
}

function rsDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMultiply(result[j], root)
      if (j + 1 < degree) result[j] ^= result[j + 1]
    }
    root = gfMultiply(root, 0x02)
  }
  return result
}

/** Error-correction codewords of one block. */
export function reedSolomon(data: readonly number[], degree: number): number[] {
  const divisor = rsDivisor(degree)
  const result = new Array<number>(degree).fill(0)
  for (const b of data) {
    const factor = b ^ (result.shift() as number)
    result.push(0)
    for (let i = 0; i < degree; i++) result[i] ^= gfMultiply(divisor[i], factor)
  }
  return result
}

// ─── BCH codes of the format and version information ──────────────────

/** 15-bit format information for level M and a mask (already XOR-ed with 0x5412). */
export function formatBits(mask: number): number {
  const data = (EC_LEVEL_M_BITS << 3) | mask
  let rem = data
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
  return ((data << 10) | rem) ^ 0x5412
}

/** 18-bit version information (versions ≥ 7). */
export function versionBits(version: number): number {
  let rem = version
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
  return (version << 12) | rem
}

// ─── Encoding ─────────────────────────────────────────────────────────

/** Data codewords (mode, length, bytes, terminator, padding) for a version. */
export function encodeData(bytes: Uint8Array, version: number): number[] {
  const bits: number[] = []
  const push = (value: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  const capacityBits = dataCapacity(version) * 8
  push(0b0100, 4) // byte mode
  push(bytes.length, charCountBits(version))
  for (const b of bytes) push(b, 8)
  push(0, Math.min(4, capacityBits - bits.length)) // terminator
  while (bits.length % 8 !== 0) bits.push(0)
  const out: number[] = []
  for (let i = 0; i < bits.length; i += 8) out.push(bits.slice(i, i + 8).reduce((acc, b) => (acc << 1) | b, 0))
  for (let pad = 0xec; out.length < dataCapacity(version); pad ^= 0xec ^ 0x11) out.push(pad)
  return out
}

/** Splits data into blocks, appends RS codewords and interleaves (data first, then EC). */
export function interleave(data: readonly number[], version: number): number[] {
  const { ec, groups } = EC_M[version]
  const blocks: number[][] = []
  let k = 0
  for (const [count, len] of groups) {
    for (let i = 0; i < count; i++) {
      blocks.push(data.slice(k, k + len))
      k += len
    }
  }
  const ecBlocks = blocks.map((b) => reedSolomon(b, ec))
  const out: number[] = []
  const maxLen = Math.max(...blocks.map((b) => b.length))
  for (let i = 0; i < maxLen; i++) for (const b of blocks) if (i < b.length) out.push(b[i])
  for (let i = 0; i < ec; i++) for (const b of ecBlocks) out.push(b[i])
  return out
}

class Matrix {
  readonly size: number
  readonly dark: boolean[][]
  readonly reserved: boolean[][]
  constructor(readonly version: number) {
    this.size = 17 + 4 * version
    this.dark = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false))
    this.reserved = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false))
  }
  setFn(x: number, y: number, isDark: boolean): void {
    this.dark[y][x] = isDark
    this.reserved[y][x] = true
  }
}

function drawFunctionPatterns(m: Matrix): void {
  const { size, version } = m
  for (let i = 0; i < size; i++) {
    m.setFn(6, i, i % 2 === 0)
    m.setFn(i, 6, i % 2 === 0)
  }
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx
        const y = cy + dy
        if (x < 0 || y < 0 || x >= size || y >= size) continue
        const dist = Math.max(Math.abs(dx), Math.abs(dy))
        m.setFn(x, y, dist !== 2 && dist !== 4)
      }
    }
  }
  finder(3, 3)
  finder(size - 4, 3)
  finder(3, size - 4)
  const pos = ALIGNMENT[version]
  const n = pos.length
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      // Skip the three corners taken by finder patterns.
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) m.setFn(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
      }
    }
  }
  drawFormat(m, 0) // reserve the area; redrawn with the chosen mask
  if (version >= 7) {
    const bits = versionBits(version)
    for (let i = 0; i < 18; i++) {
      const bit = ((bits >>> i) & 1) === 1
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      m.setFn(a, b, bit)
      m.setFn(b, a, bit)
    }
  }
}

function drawFormat(m: Matrix, mask: number): void {
  const bits = formatBits(mask)
  const bit = (i: number) => ((bits >>> i) & 1) === 1
  const { size } = m
  // Copy 1, around the top-left finder.
  for (let i = 0; i <= 5; i++) m.setFn(8, i, bit(i))
  m.setFn(8, 7, bit(6))
  m.setFn(8, 8, bit(7))
  m.setFn(7, 8, bit(8))
  for (let i = 9; i < 15; i++) m.setFn(14 - i, 8, bit(i))
  // Copy 2, split between the top-right and bottom-left finders.
  for (let i = 0; i < 8; i++) m.setFn(size - 1 - i, 8, bit(i))
  for (let i = 8; i < 15; i++) m.setFn(8, size - 15 + i, bit(i))
  m.setFn(8, size - 8, true) // the always-dark module
}

function drawCodewords(m: Matrix, codewords: readonly number[]): void {
  const { size } = m
  const totalBits = codewords.length * 8
  let i = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5 // skip the vertical timing column
    const upward = ((right + 1) & 2) === 0
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j
        const y = upward ? size - 1 - vert : vert
        if (m.reserved[y][x] || i >= totalBits) continue
        m.dark[y][x] = ((codewords[i >>> 3] >>> (7 - (i & 7))) & 1) === 1
        i++
      }
    }
  }
}

function maskApplies(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0: return (x + y) % 2 === 0
    case 1: return y % 2 === 0
    case 2: return x % 3 === 0
    case 3: return (x + y) % 3 === 0
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0
    default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
  }
}

function applyMask(m: Matrix, mask: number): void {
  for (let y = 0; y < m.size; y++) {
    for (let x = 0; x < m.size; x++) {
      if (!m.reserved[y][x] && maskApplies(mask, x, y)) m.dark[y][x] = !m.dark[y][x]
    }
  }
}

/** Standard penalty score (rules N1–N4). Lower = easier to scan. */
export function penalty(dark: readonly (readonly boolean[])[]): number {
  const size = dark.length
  let score = 0
  const line = (get: (i: number) => boolean) => {
    let run = 1
    for (let i = 1; i <= size; i++) {
      if (i < size && get(i) === get(i - 1)) {
        run++
        continue
      }
      if (run >= 5) score += 3 + (run - 5)
      run = 1
    }
    // N3: 1:1:3:1:1 finder-like pattern with 4 light modules on either side.
    const pattern = [true, false, true, true, true, false, true]
    for (let i = 0; i + 7 <= size; i++) {
      if (!pattern.every((p, k) => get(i + k) === p)) continue
      const lightBefore = i >= 4 && [1, 2, 3, 4].every((k) => !get(i - k))
      const lightAfter = i + 11 <= size && [7, 8, 9, 10].every((k) => !get(i + k))
      if (lightBefore || lightAfter) score += 40
    }
  }
  for (let y = 0; y < size; y++) line((x) => dark[y][x])
  for (let x = 0; x < size; x++) line((y) => dark[y][x])
  // N2: 2×2 blocks of one colour.
  for (let y = 0; y + 1 < size; y++) {
    for (let x = 0; x + 1 < size; x++) {
      const c = dark[y][x]
      if (c === dark[y][x + 1] && c === dark[y + 1][x] && c === dark[y + 1][x + 1]) score += 3
    }
  }
  // N4: balance of dark modules.
  let darkCount = 0
  for (const row of dark) for (const c of row) if (c) darkCount++
  const pct = (darkCount * 100) / (size * size)
  score += Math.floor(Math.abs(pct - 50) / 5) * 10
  return score
}

/** Encodes UTF-8 text. Throws when it does not fit in version 10-M (213 bytes). */
export function encodeQr(text: string): QrCode {
  const bytes = new TextEncoder().encode(text)
  const version = pickVersion(bytes.length)
  if (version === null) throw new Error(`QR payload too long: ${bytes.length} bytes`)
  const codewords = interleave(encodeData(bytes, version), version)
  let best: { mask: number; dark: boolean[][]; score: number } | null = null
  for (let mask = 0; mask < 8; mask++) {
    const m = new Matrix(version)
    drawFunctionPatterns(m)
    drawCodewords(m, codewords)
    applyMask(m, mask)
    drawFormat(m, mask)
    const score = penalty(m.dark)
    if (!best || score < best.score) best = { mask, dark: m.dark, score }
  }
  const chosen = best as { mask: number; dark: boolean[][] }
  return { version, size: 17 + 4 * version, mask: chosen.mask, modules: chosen.dark }
}

/** SVG path data (one unit per module) for the dark modules, offset by a quiet zone. */
export function qrSvgPath(qr: QrCode, quietZone = 4): string {
  let d = ''
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.modules[y][x]) d += `M${x + quietZone} ${y + quietZone}h1v1h-1z`
    }
  }
  return d
}
