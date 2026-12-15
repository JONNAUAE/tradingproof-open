import { expect, test } from 'bun:test'
import { useChartStore } from '@/stores/chartStore'

// The on-chain trade tape behind the order flow covers the latest minutes (a cold seed reads a few hundred
// trades), so a first visit opens where it shows: on 1h the X-ray, bubbles and profile have no candle to fill.
test('a first visit opens on 5m, where the order flow has candles to fill', () => {
  expect(useChartStore.getState().timeframe).toBe('5m')
})
