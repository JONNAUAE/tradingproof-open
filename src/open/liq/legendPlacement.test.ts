import { describe, expect, test } from 'bun:test'
import { BADGE_ZONE, LEGEND_INSET, legendLiftPx } from './legendPlacement'

describe('liquidation legend keeps clear of the attribution badge', () => {
  test('a desktop candle area leaves the legend at the bottom', () => {
    expect(legendLiftPx(975, 190)).toBe(0)
  })

  test('a phone candle area lifts the legend above the badge row', () => {
    expect(legendLiftPx(266, 185)).toBe(BADGE_ZONE.height)
  })

  test('the edge: the legend may start exactly where the badge zone ends', () => {
    const w = 190
    expect(legendLiftPx(BADGE_ZONE.width + LEGEND_INSET + w, w)).toBe(0)
    expect(legendLiftPx(BADGE_ZONE.width + LEGEND_INSET + w - 1, w)).toBe(BADGE_ZONE.height)
  })

  test('no area or no legend yet: nothing moves', () => {
    expect(legendLiftPx(0, 190)).toBe(0)
    expect(legendLiftPx(300, 0)).toBe(0)
    expect(legendLiftPx(Number.NaN, 190)).toBe(0)
  })
})
