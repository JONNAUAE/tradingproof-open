import { describe, expect, test } from 'bun:test'
import { changeDirection, formatChangePct, formatCompactUsd, formatFixed, formatPrice } from './format'

describe('formatFixed', () => {
  test('groups thousands per locale', () => {
    expect(formatFixed(1234567.891, 2, 'en')).toBe('1,234,567.89')
    expect(formatFixed(1234567.891, 2, 'es')).toBe('1.234.567,89')
    expect(formatFixed(-12.5, 1)).toBe('−12.5')
  })
})

describe('formatPrice', () => {
  test('large and mid prices', () => {
    expect(formatPrice(64250.123)).toBe('$64,250.12')
    expect(formatPrice(64250.123, 'es')).toBe('$64.250,12')
    expect(formatPrice(12.3456)).toBe('$12.35')
    expect(formatPrice(1.23456)).toBe('$1.2346')
  })
  test('sub-dollar prices keep 4 significant digits', () => {
    expect(formatPrice(0.5)).toBe('$0.5')
    expect(formatPrice(0.123456)).toBe('$0.1235')
    expect(formatPrice(0.004213)).toBe('$0.004213')
    expect(formatPrice(0.00012346)).toBe('$0.0001235')
    expect(formatPrice(0.004213, 'es')).toBe('$0,004213')
  })
  test('tiny meme prices use the zero-count subscript', () => {
    expect(formatPrice(0.000001234)).toBe('$0.0₅1234')
    expect(formatPrice(0.0000000000456)).toBe('$0.0₁₀456')
    expect(formatPrice(0.000001234, 'es')).toBe('$0,0₅1234')
  })
  test('rounding carry moves to the next magnitude', () => {
    expect(formatPrice(0.0000099999)).toBe('$0.0₄1') // = 0.00001, four zeros
    expect(formatPrice(0.00099999)).toBe('$0.001')
    expect(formatPrice(0.99999)).toBe('$1.0000')
  })
  test('missing or invalid values', () => {
    expect(formatPrice(null)).toBe('—')
    expect(formatPrice(undefined)).toBe('—')
    expect(formatPrice(Number.NaN)).toBe('—')
    expect(formatPrice(-1)).toBe('—')
    expect(formatPrice(0)).toBe('$0.00')
  })
})

describe('formatCompactUsd', () => {
  test('units and decimals', () => {
    expect(formatCompactUsd(950)).toBe('$950')
    expect(formatCompactUsd(1234)).toBe('$1.23K')
    expect(formatCompactUsd(35_400)).toBe('$35.4K')
    expect(formatCompactUsd(350_000)).toBe('$350K')
    expect(formatCompactUsd(1_234_567)).toBe('$1.23M')
    expect(formatCompactUsd(2_100_000_000)).toBe('$2.10B')
    expect(formatCompactUsd(3.2e12)).toBe('$3.20T')
    expect(formatCompactUsd(1_234_567, 'es')).toBe('$1,23M')
  })
  test('promotes instead of printing 1000K', () => {
    expect(formatCompactUsd(999_999)).toBe('$1.00M')
    expect(formatCompactUsd(999.6)).toBe('$1.00K')
  })
  test('missing values', () => {
    expect(formatCompactUsd(null)).toBe('—')
    expect(formatCompactUsd(Number.POSITIVE_INFINITY)).toBe('—')
  })
})

describe('formatChangePct / changeDirection', () => {
  test('explicit sign', () => {
    expect(formatChangePct(12.345)).toBe('+12.35%')
    expect(formatChangePct(-3.2)).toBe('−3.20%')
    expect(formatChangePct(-3.2, 'es')).toBe('−3,20%')
    expect(formatChangePct(2500)).toBe('+2,500%')
  })
  test('near zero is flat in text and colour', () => {
    expect(formatChangePct(0.004)).toBe('0.00%')
    expect(formatChangePct(-0.004)).toBe('0.00%')
    expect(changeDirection(0.004)).toBe('flat')
    expect(changeDirection(0.006)).toBe('up')
    expect(changeDirection(-1)).toBe('down')
    expect(changeDirection(null)).toBe('flat')
  })
  test('missing', () => {
    expect(formatChangePct(null)).toBe('—')
  })
})
