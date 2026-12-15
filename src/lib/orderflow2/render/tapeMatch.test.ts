import { describe, expect, test } from 'bun:test';
import { tapeCandleOpens } from './tapeMatch';
const BIN = 0.000001;
describe('tapeCandleOpens (tape-only market: chart OHLCV and on-chain tape of the same token)', () => {
    test('opens when the tape reaches above the chart high (other pools, per-trade price)', () => {
        expect(tapeCandleOpens({ high: 0.00087268, low: 0.00085362 }, { h: 0.00090392, l: 0.00085362 }, BIN)).toBe(true);
    });
    test('opens when both extremes agree, like the strict check', () => {
        expect(tapeCandleOpens({ high: 0.00094569, low: 0.00090177 }, { h: 0.00094569, l: 0.00090177 }, BIN)).toBe(true);
    });
    test('stays shut when the ranges have nothing in common (another market, wrong scale)', () => {
        expect(tapeCandleOpens({ high: 0.00087, low: 0.00085 }, { h: 0.0012, l: 0.0011 }, BIN)).toBe(false);
        expect(tapeCandleOpens({ high: 0.00087, low: 0.00085 }, { h: 0.0008, l: 0.00079 }, BIN)).toBe(false);
    });
    test('touching within one bin counts as overlap', () => {
        expect(tapeCandleOpens({ high: 1.0, low: 0.9 }, { h: 1.2, l: 1.0 + BIN / 2 }, BIN)).toBe(true);
    });
    test('broken numbers stay shut', () => {
        expect(tapeCandleOpens({ high: Number.NaN, low: 0.9 }, { h: 1, l: 0.9 }, BIN)).toBe(false);
        expect(tapeCandleOpens({ high: 1, low: 0.9 }, { h: Number.POSITIVE_INFINITY, l: 0.9 }, BIN)).toBe(false);
    });
});
