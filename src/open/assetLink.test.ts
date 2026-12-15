import { describe, expect, test } from 'bun:test'
import { assetLinkState, linkedAssetId, withAssetParam } from './assetLink'
import { encodeOpenSymbol } from './symbols'

const OC = encodeOpenSymbol({ kind: 'onchain', network: 'solana', address: 'LinkMint11111111111111111111111111111111111' })
const CG = encodeOpenSymbol({ kind: 'coin', coinId: 'ripple' })

describe('asset links (?id=)', () => {
  test('reads a valid Open id in any letter case, ignores anything else', () => {
    expect(linkedAssetId(`?id=${OC}`)).toBe(OC)
    expect(linkedAssetId(`?id=${CG.toLowerCase()}&ind=abc`)).toBe(CG)
    expect(linkedAssetId('')).toBeNull()
    expect(linkedAssetId('?id=')).toBeNull()
    expect(linkedAssetId('?id=BTCUSDT')).toBeNull()
    expect(linkedAssetId('?id=OC_ZZ')).toBeNull()
    expect(linkedAssetId(`?id=${'A'.repeat(5000)}`)).toBeNull()
  })

  test('writes the open asset into the address, keeping the other parameters', () => {
    expect(withAssetParam('/', OC)).toBe(`/?id=${OC}`)
    expect(withAssetParam(`/?ind=xyz&id=${CG}#a`, OC)).toBe(`/?ind=xyz&id=${OC}#a`)
    expect(withAssetParam(`/?id=${OC}&x=1`, null)).toBe('/?x=1')
    expect(withAssetParam('/?x=1', 'not-an-open-id')).toBe('/?x=1')
  })
})

describe('asset link state', () => {
  test('none, valid or invalid: a junk ?id= is reported, not ignored', () => {
    expect(assetLinkState('')).toEqual({ kind: 'none' })
    expect(assetLinkState('?ind=abc')).toEqual({ kind: 'none' })
    expect(assetLinkState('?id=')).toEqual({ kind: 'none' })
    expect(assetLinkState(`?id=${OC}`)).toEqual({ kind: 'valid', id: OC })
    expect(assetLinkState('?id=BTCUSDT')).toEqual({ kind: 'invalid' })
    expect(assetLinkState('?id=OC_zz')).toEqual({ kind: 'invalid' })
    expect(assetLinkState(`?id=${'A'.repeat(900)}`)).toEqual({ kind: 'invalid' })
  })
})
