import { describe, expect, test } from 'bun:test'
import { encodeData, encodeQr, formatBits, gfMultiply, interleave, pickVersion, qrSvgPath, reedSolomon, versionBits } from './qr'

describe('Reed–Solomon', () => {
  test('GF(256) multiply', () => {
    expect(gfMultiply(0, 123)).toBe(0)
    expect(gfMultiply(1, 123)).toBe(123)
    expect(gfMultiply(2, 0x80)).toBe(0x1d) // x·x^7 = x^8 ≡ 0x1D
  })
  test('published 1-M vector ("HELLO WORLD", thonky.com QR tutorial)', () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17]
    expect(reedSolomon(data, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23])
  })
})

describe('BCH information', () => {
  test('format bits for level M (ISO 18004 table C.1)', () => {
    expect(formatBits(0)).toBe(0b101010000010010)
    expect(formatBits(1)).toBe(0b101000100100101)
    expect(formatBits(5)).toBe(0b100000011001110)
  })
  test('version 7 information', () => {
    expect(versionBits(7)).toBe(0x07c94)
  })
})

describe('data encoding', () => {
  test('byte mode header and padding', () => {
    const cw = encodeData(new TextEncoder().encode('hello'), 1)
    expect(cw.slice(0, 3)).toEqual([0x40, 0x56, 0x86])
    expect(cw.length).toBe(16)
    // 'hello' fills 7 codewords (52 data bits + 4-bit terminator); padding alternates from there
    expect(cw.slice(7)).toEqual([0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec])
  })
  test('version choice', () => {
    expect(pickVersion(14)).toBe(1)
    expect(pickVersion(15)).toBe(2)
    expect(pickVersion(51)).toBe(4) // solana:<44 chars>
    expect(pickVersion(213)).toBe(10)
    expect(pickVersion(214)).toBeNull()
  })
  test('interleaving keeps every codeword (v8 has two block sizes)', () => {
    const data = Array.from({ length: 154 }, (_, i) => i & 0xff)
    const out = interleave(data, 8)
    expect(out.length).toBe(242)
    // first data codewords come from block 0,1,2,3 in turn
    expect(out.slice(0, 4)).toEqual([0, 38, 76, 115])
    // the 39th codeword of the long blocks comes last among the data
    expect(out.slice(152, 154)).toEqual([114, 153])
  })
})

function finderAt(m: boolean[][], x0: number, y0: number): boolean {
  for (let dy = 0; dy < 7; dy++) {
    for (let dx = 0; dx < 7; dx++) {
      const d = Math.max(Math.abs(dx - 3), Math.abs(dy - 3))
      if (m[y0 + dy][x0 + dx] !== (d !== 2)) return false
    }
  }
  return true
}

describe('matrix', () => {
  const SOL = 'solana:7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU'
  const qr = encodeQr(SOL)
  test('size and version', () => {
    expect(qr.version).toBe(4)
    expect(qr.size).toBe(33)
    expect(qr.modules.length).toBe(33)
  })
  test('finder patterns, timing and dark module', () => {
    const m = qr.modules
    expect(finderAt(m, 0, 0)).toBe(true)
    expect(finderAt(m, qr.size - 7, 0)).toBe(true)
    expect(finderAt(m, 0, qr.size - 7)).toBe(true)
    for (let i = 8; i < qr.size - 8; i++) {
      expect(m[6][i]).toBe(i % 2 === 0)
      expect(m[i][6]).toBe(i % 2 === 0)
    }
    expect(m[qr.size - 8][8]).toBe(true)
  })
  test('both format copies carry the chosen mask', () => {
    const m = qr.modules
    const bits = formatBits(qr.mask)
    const bit = (i: number) => ((bits >>> i) & 1) === 1
    for (let i = 0; i <= 5; i++) expect(m[i][8]).toBe(bit(i))
    for (let i = 0; i < 8; i++) expect(m[8][qr.size - 1 - i]).toBe(bit(i))
    for (let i = 8; i < 15; i++) expect(m[qr.size - 15 + i][8]).toBe(bit(i))
  })
  test('version ≥ 7 draws version information', () => {
    const big = encodeQr('x'.repeat(120))
    expect(big.version).toBe(7)
    const vb = versionBits(7)
    for (let i = 0; i < 18; i++) {
      const b = ((vb >>> i) & 1) === 1
      expect(big.modules[Math.floor(i / 3)][big.size - 11 + (i % 3)]).toBe(b)
      expect(big.modules[big.size - 11 + (i % 3)][Math.floor(i / 3)]).toBe(b)
    }
  })
  test('deterministic and too-long payloads throw', () => {
    expect(encodeQr(SOL).modules).toEqual(qr.modules)
    expect(() => encodeQr('x'.repeat(300))).toThrow()
  })
  test('svg path has one square per dark module', () => {
    const dark = qr.modules.flat().filter(Boolean).length
    expect(qrSvgPath(qr).split('M').length - 1).toBe(dark)
    expect(qrSvgPath(qr, 4).startsWith('M4 4h1v1h-1z')).toBe(true)
  })
})
