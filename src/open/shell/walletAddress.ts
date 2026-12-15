// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — wallet address checks for the donation card (pure,
// no dependencies, unit-tested in walletAddress.test.ts).
//   · Solana: base58 that decodes to a 32-byte public key.
//   · Bitcoin mainnet: SegWit bech32 (v0, `bc1q…`, BIP-173) and bech32m
//     (v1+, `bc1p…`, BIP-350), or legacy base58check P2PKH (`1…`) / P2SH
//     (`3…`) with the double SHA-256 checksum. Testnet and other networks
//     are rejected, so a typo in an env var never becomes a QR code.
// ═══════════════════════════════════════════════════════════════════

// ─── SHA-256 (FIPS 180-4), only for the base58check checksum ─────────

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n))

export function sha256(msg: Uint8Array): Uint8Array {
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19])
  const padded = new Uint8Array(Math.ceil((msg.length + 9) / 64) * 64)
  padded.set(msg)
  padded[msg.length] = 0x80
  const bits = msg.length * 8
  const view = new DataView(padded.buffer)
  view.setUint32(padded.length - 8, Math.floor(bits / 0x1_0000_0000))
  view.setUint32(padded.length - 4, bits >>> 0)
  const w = new Uint32Array(64)
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4)
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0
    }
    let [a, b, c, d, e, f, g, hh] = h
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0
      hh = g; g = f; f = e; e = (d + t1) >>> 0
      d = c; c = b; b = a; a = (t1 + t2) >>> 0
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh
  }
  const out = new Uint8Array(32)
  const ov = new DataView(out.buffer)
  for (let i = 0; i < 8; i++) ov.setUint32(i * 4, h[i])
  return out
}

// ─── base58 ──────────────────────────────────────────────────────────

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const B58_MAP = new Map(Array.from(B58, (c, i) => [c, i] as const))

/** base58 (Bitcoin alphabet) → bytes; null on a character outside the alphabet. */
export function base58Decode(s: string): Uint8Array | null {
  const le: number[] = []
  for (const ch of s) {
    let carry = B58_MAP.get(ch)
    if (carry === undefined) return null
    for (let j = 0; j < le.length; j++) {
      carry += le[j] * 58
      le[j] = carry & 0xff
      carry >>= 8
    }
    while (carry > 0) { le.push(carry & 0xff); carry >>= 8 }
  }
  let zeros = 0
  while (zeros < s.length && s[zeros] === '1') zeros++
  const out = new Uint8Array(zeros + le.length)
  for (let i = 0; i < le.length; i++) out[zeros + i] = le[le.length - 1 - i]
  return out
}

// ─── bech32 / bech32m ────────────────────────────────────────────────

const BECH32_CHARS = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
const BECH32_CONST = 1
const BECH32M_CONST = 0x2bc830a3
const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]

export function bech32Polymod(values: readonly number[]): number {
  let chk = 1
  for (const v of values) {
    const top = chk >>> 25
    chk = (((chk & 0x1ffffff) << 5) ^ v) >>> 0
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk = (chk ^ GEN[i]) >>> 0
  }
  return chk
}

function hrpExpand(hrp: string): number[] {
  const hi = Array.from(hrp, (c) => c.charCodeAt(0) >> 5)
  const lo = Array.from(hrp, (c) => c.charCodeAt(0) & 31)
  return [...hi, 0, ...lo]
}

/** 5-bit groups → bytes without padding; null when the leftover bits are not zero padding. */
function fiveToEight(data: readonly number[]): number[] | null {
  let acc = 0
  let bits = 0
  const out: number[] = []
  for (const v of data) {
    acc = ((acc << 5) | v) & 0xfff
    bits += 5
    while (bits >= 8) { bits -= 8; out.push((acc >> bits) & 0xff) }
  }
  if (bits >= 5 || ((acc << (8 - bits)) & 0xff) !== 0) return null
  return out
}

function isSegwitMainnet(addr: string): boolean {
  if (addr.length < 14 || addr.length > 90) return false
  const lower = addr.toLowerCase()
  if (addr !== lower && addr !== addr.toUpperCase()) return false // mixed case
  if (!lower.startsWith('bc1')) return false
  const data: number[] = []
  for (const ch of lower.slice(3)) {
    const v = BECH32_CHARS.indexOf(ch)
    if (v < 0) return false
    data.push(v)
  }
  if (data.length < 7) return false
  const check = bech32Polymod([...hrpExpand('bc'), ...data])
  const version = data[0]
  if (version > 16) return false
  if (check !== (version === 0 ? BECH32_CONST : BECH32M_CONST)) return false
  const program = fiveToEight(data.slice(1, -6))
  if (!program || program.length < 2 || program.length > 40) return false
  if (version === 0 && program.length !== 20 && program.length !== 32) return false
  return true
}

function isBase58CheckMainnet(addr: string): boolean {
  if (!/^[13]/.test(addr) || addr.length < 26 || addr.length > 35) return false
  const raw = base58Decode(addr)
  if (!raw || raw.length !== 25) return false
  const version = raw[0]
  if (!((addr[0] === '1' && version === 0x00) || (addr[0] === '3' && version === 0x05))) return false
  const sum = sha256(sha256(raw.subarray(0, 21)))
  for (let i = 0; i < 4; i++) if (sum[i] !== raw[21 + i]) return false
  return true
}

/** Bitcoin mainnet address (bech32/bech32m SegWit or base58check P2PKH/P2SH) with a valid checksum. */
export function isBitcoinAddress(v: string): boolean {
  const s = v.trim()
  if (s !== v || !s) return false
  return /^bc1/i.test(s) ? isSegwitMainnet(s) : isBase58CheckMainnet(s)
}

/** Solana public key: base58 that decodes to exactly 32 bytes. */
export function isSolanaAddress(v: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v)) return false
  return base58Decode(v)?.length === 32
}
