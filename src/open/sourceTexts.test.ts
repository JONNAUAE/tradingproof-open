import { describe, expect, test } from 'bun:test'
import es from '@/i18n/messages/es/common.json'
import en from '@/i18n/messages/en/common.json'

// The chart's data-source badge and its tooltip are what Open shows next to the price. Open reads CoinGecko only:
// no private backend, no exchange feed, no synthetic demo data.
const WRONG = /Binance|\bBD\b|\bDB\b|sint[eé]tic|synthetic|DEMO/i

describe('chart source badge texts (Open)', () => {
  for (const [lang, msgs] of [['es', es], ['en', en]] as const) {
    test(`${lang}: no infrastructure Open does not have`, () => {
      const src = (msgs as { chart: { toolbar: { source: { tag: Record<string, string>; tooltip: Record<string, string> } } } }).chart.toolbar.source
      const all = [...Object.values(src.tag), ...Object.values(src.tooltip)]
      expect(all.filter((s) => WRONG.test(s))).toEqual([])
    })
  }
})
