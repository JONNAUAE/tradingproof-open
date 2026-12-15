// Writes the QR codes of the donation addresses to docs/donate/*.png with the
// app's own encoder (src/open/shell/qr.ts). Run: bun scripts/donate-qr.ts
// (reads NEXT_PUBLIC_DONATION_SOL_ADDRESS / NEXT_PUBLIC_DONATION_BTC_ADDRESS).
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { join } from 'node:path'
import { encodeQr } from '../src/open/shell/qr'
import { donationTargets } from '../src/open/shell/donate'

const SCALE = 8
const QUIET = 4

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Uint8Array): Buffer {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(type, 4, 'ascii')
  const body = Buffer.concat([head.subarray(4), Buffer.from(data)])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([head.subarray(0, 4), body, crc])
}

/** 8-bit grayscale PNG of a QR code (black on white, quiet zone included). */
function qrPng(text: string): Buffer {
  const qr = encodeQr(text)
  const side = (qr.size + QUIET * 2) * SCALE
  const raw = Buffer.alloc(side * (side + 1), 255)
  for (let y = 0; y < side; y++) {
    raw[y * (side + 1)] = 0 // filter: none
    const my = Math.floor(y / SCALE) - QUIET
    for (let x = 0; x < side; x++) {
      const mx = Math.floor(x / SCALE) - QUIET
      const dark = my >= 0 && my < qr.size && mx >= 0 && mx < qr.size && qr.modules[my][mx]
      raw[y * (side + 1) + 1 + x] = dark ? 0 : 255
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(side, 0)
  ihdr.writeUInt32BE(side, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 0 // grayscale
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ])
}

const outDir = join(import.meta.dir, '..', 'docs', 'donate')
mkdirSync(outDir, { recursive: true })
// Same rule as the app: the env overrides, or the project addresses when they are empty.
for (const t of donationTargets(process.env.NEXT_PUBLIC_DONATION_SOL_ADDRESS, process.env.NEXT_PUBLIC_DONATION_BTC_ADDRESS)) {
  const file = join(outDir, t.chain === 'sol' ? 'solana.png' : 'bitcoin.png')
  writeFileSync(file, qrPng(t.uri))
  console.log(`${file}  ${t.uri}`)
}
