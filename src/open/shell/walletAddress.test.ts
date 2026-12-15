import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { base58Decode, bech32Polymod, isBitcoinAddress, isSolanaAddress, sha256 } from './walletAddress'

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')

describe('sha256', () => {
  test('published vectors', () => {
    expect(hex(sha256(new Uint8Array()))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
    expect(hex(sha256(new TextEncoder().encode('abc')))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
  test('matches node:crypto across block boundaries', () => {
    let seed = 7
    for (let len = 0; len < 200; len += 1) {
      const buf = new Uint8Array(len)
      for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) >>> 0; buf[i] = seed >>> 24 }
      expect(hex(sha256(buf))).toBe(createHash('sha256').update(buf).digest('hex'))
    }
  })
})

describe('base58', () => {
  test('leading 1s are zero bytes; bad alphabet is null', () => {
    expect(Array.from(base58Decode('1112') ?? [])).toEqual([0, 0, 0, 1])
    expect(base58Decode('0OIl')).toBeNull()
    expect(base58Decode('11111111111111111111111111111111')?.length).toBe(32)
  })
})

describe('Solana addresses', () => {
  test('a 32-byte base58 key', () => {
    expect(isSolanaAddress('EKgBJDakHiBUY6G21Dfm3xKKG28Ng1A6v6tRmLT1j74s')).toBe(true)
    expect(isSolanaAddress('7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU')).toBe(true)
    expect(isSolanaAddress('11111111111111111111111111111111')).toBe(true)
  })
  test('rejects wrong alphabet, wrong length and other chains', () => {
    expect(isSolanaAddress('0OIl' + 'EKgBJDakHiBUY6G21Dfm3xKKG28Ng1A6v6tRmLT1j74s'.slice(4))).toBe(false)
    expect(isSolanaAddress('short')).toBe(false)
    expect(isSolanaAddress('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa')).toBe(false) // 25 bytes, a Bitcoin address
    expect(isSolanaAddress('0x52908400098527886E0F7030069857D2E4169EE7')).toBe(false)
  })
})

describe('Bitcoin mainnet addresses', () => {
  const VALID = [
    'bc1q3ylwppllzqyz6q9fp8wnsjpmfxwflz3xyh845c', // project address, P2WPKH
    'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', // BIP-173
    'BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4', // all upper case is allowed
    'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0', // BIP-350 taproot (bech32m)
    '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', // P2PKH
    '3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy', // P2SH
  ]
  for (const a of VALID) test(`valid: ${a.slice(0, 14)}…`, () => expect(isBitcoinAddress(a)).toBe(true))

  test('checksum: any single changed character fails', () => {
    for (const a of VALID) {
      const lower = a === a.toUpperCase() && a.startsWith('BC1') ? a.toLowerCase() : a
      const i = lower.length - 3
      const alphabet = lower.startsWith('bc1') ? 'qpzry9x8gf2tvdw0s3jn54khce6mua7l' : '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
      const swapped = alphabet[(alphabet.indexOf(lower[i]) + 1) % alphabet.length]
      expect(isBitcoinAddress(lower.slice(0, i) + swapped + lower.slice(i + 1))).toBe(false)
    }
  })

  test('rejects mixed case, testnet, other chains and junk', () => {
    expect(isBitcoinAddress('bc1Q3ylwppllzqyz6q9fp8wnsjpmfxwflz3xyh845c')).toBe(false)
    expect(isBitcoinAddress('tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx')).toBe(false)
    expect(isBitcoinAddress('mipcBbFg9gMiCh81Kj8tqqdgoZub1ZJRfn')).toBe(false)
    expect(isBitcoinAddress('EKgBJDakHiBUY6G21Dfm3xKKG28Ng1A6v6tRmLT1j74s')).toBe(false)
    expect(isBitcoinAddress('0x52908400098527886E0F7030069857D2E4169EE7')).toBe(false)
    expect(isBitcoinAddress('')).toBe(false)
    expect(isBitcoinAddress('bc1')).toBe(false)
  })

  test('the checksum variant must match the witness version', () => {
    // Re-encode the v0 program of the project address with the bech32m constant: must fail.
    const CHARS = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
    const body = 'bc1q3ylwppllzqyz6q9fp8wnsjpmfxwflz3xyh845c'.slice(3, -6)
    const data = Array.from(body, (c) => CHARS.indexOf(c))
    const hrp = [3, 3, 0, 2, 3] // expanded 'bc'
    const pm = bech32Polymod([...hrp, ...data, 0, 0, 0, 0, 0, 0]) ^ 0x2bc830a3
    const sum = Array.from({ length: 6 }, (_, i) => CHARS[(pm >> (5 * (5 - i))) & 31]).join('')
    expect(isBitcoinAddress(`bc1${body}${sum}`)).toBe(false)
  })
})
