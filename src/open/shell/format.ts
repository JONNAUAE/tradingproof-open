// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — number formatting for the shell (market list, cards).
// Pure functions, unit-tested in format.test.ts. Locale only changes the
// decimal / thousands separators; the shape of the string stays the same so
// columns in `font-mono` keep aligned in both languages.
// ═══════════════════════════════════════════════════════════════════

export type ShellLocale = 'en' | 'es'

const DASH = '—'
const MINUS = '−' // U+2212, same width as "+" in monospace fonts
const SUBSCRIPT = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉']

function separators(locale: ShellLocale): { dec: string; group: string } {
  return locale === 'es' ? { dec: ',', group: '.' } : { dec: '.', group: ',' }
}

/**
 * A label cut to `max` code points with a trailing "…" (tickers and names from the API can be
 * any length). Counts code points, so an emoji is never split in half.
 */
export function clampLabel(s: string, max: number): string {
  const cps = Array.from(String(s ?? '').trim())
  return cps.length <= max ? cps.join('') : `${cps.slice(0, Math.max(1, max - 1)).join('')}…`
}

function isNum(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

/** Fixed decimals with locale separators, no rounding surprises from Intl. */
export function formatFixed(value: number, decimals: number, locale: ShellLocale = 'en'): string {
  const { dec, group } = separators(locale)
  const neg = value < 0
  const [int, frac] = Math.abs(value).toFixed(decimals).split('.')
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, group)
  return `${neg ? MINUS : ''}${grouped}${frac ? dec + frac : ''}`
}

function toSubscript(n: number): string {
  return String(n).split('').map((d) => SUBSCRIPT[Number(d)]).join('')
}

/**
 * USD price as shown in the list.
 *   ≥ 10     → 2 decimals with grouping      $64,250.12
 *   ≥ 1      → 4 decimals                    $1.2345
 *   ≥ 0.0001 → 4 significant digits          $0.004213
 *   smaller  → zero-count subscript (DEX)    $0.0₅1234  (= 0.000001234)
 */
export function formatPrice(value: number | null | undefined, locale: ShellLocale = 'en'): string {
  if (!isNum(value) || value < 0) return DASH
  if (value === 0) return `$${formatFixed(0, 2, locale)}`
  const { dec } = separators(locale)
  if (value >= 10) return `$${formatFixed(value, 2, locale)}`
  if (value >= 1) return `$${formatFixed(value, 4, locale)}`
  // < 1: 4 significant digits. toExponential rounds first, so a carry
  // (0.000009999 → 1.000e-5) already lands on the right exponent.
  const [mantissa, expText] = value.toExponential(3).split('e')
  const exp = Number(expText)
  if (exp >= 0) return `$${formatFixed(value, 4, locale)}` // rounded up to 1.000
  const zeros = -exp - 1 // zeros between the decimal point and the first digit
  const sig = mantissa.replace('.', '').replace(/0+$/, '') || '0'
  if (zeros < 4) return `$0${dec}${'0'.repeat(zeros)}${sig}`
  return `$0${dec}0${toSubscript(zeros)}${sig}`
}

const UNITS: Array<[number, string]> = [
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'K'],
]

/** Compact USD amount: $1.23M, $350K, $2.1B. Below 1 000, whole dollars. */
export function formatCompactUsd(value: number | null | undefined, locale: ShellLocale = 'en'): string {
  if (!isNum(value) || value < 0) return DASH
  for (const [size, unit] of UNITS) {
    // 999 600 would print as "1000K" (0 decimals above 100): promote to the next
    // unit once the rounded value would reach 1000 of the smaller one.
    if (value >= size * 0.9995) {
      const scaled = value / size
      const decimals = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2
      return `$${formatFixed(scaled, decimals, locale)}${unit}`
    }
  }
  return `$${formatFixed(Math.round(value), 0, locale)}`
}

export type ChangeDirection = 'up' | 'down' | 'flat'

/** 24 h change with an explicit sign: +12.34% / −3.21% / 0.00%. */
export function formatChangePct(value: number | null | undefined, locale: ShellLocale = 'en'): string {
  if (!isNum(value)) return DASH
  const abs = Math.abs(value)
  const decimals = abs >= 1000 ? 0 : 2
  const body = formatFixed(abs, decimals, locale)
  if (changeDirection(value) === 'flat') return `${formatFixed(0, 2, locale)}%`
  return `${value > 0 ? '+' : MINUS}${body}%`
}

export function changeDirection(value: number | null | undefined): ChangeDirection {
  if (!isNum(value)) return 'flat'
  // Anything that rounds to 0.00% is flat, so the colour never contradicts the text.
  if (Math.abs(value) < 0.005) return 'flat'
  return value > 0 ? 'up' : 'down'
}
