import { describe, expect, test } from 'bun:test';
import en from '@/i18n/messages/en/orderflow2.json';
import es from '@/i18n/messages/es/orderflow2.json';
import { of2ReasonKeys } from './reasonKeys';
const at = (msgs: unknown, key: string): unknown => key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), msgs);
describe('order flow "no reading" notice', () => {
    test('a tape pair (CoinGecko on-chain) with candles the tape covers only in part: a coverage notice, never Binance Futures', () => {
        const k = of2ReasonKeys('mismatch', true);
        expect(k).toEqual({ long: 'tape.coverageGap', short: 'tape.coverageGapShort' });
        for (const msgs of [en, es]) {
            for (const key of [k.long, k.short]) {
                const text = at(msgs, key);
                expect(typeof text).toBe('string');
                expect(String(text)).not.toMatch(/Binance|futur/i);
            }
        }
    });
    test('a futures pair keeps the source-mismatch notice', () => {
        expect(of2ReasonKeys('mismatch', false)).toEqual({ long: 'header.sourceMismatch', short: 'legend.sourceMismatch' });
    });
    test('the other reasons read the same on every pair', () => {
        for (const tape of [true, false]) {
            expect(of2ReasonKeys('empty', tape)).toEqual({ long: 'header.emptySession', short: 'legend.emptySession' });
            expect(of2ReasonKeys('unsupported', tape)).toEqual({ long: 'header.unsupportedType', short: 'legend.unsupportedType' });
            expect(of2ReasonKeys('none', tape)).toEqual({ long: 'header.noData', short: 'legend.noData' });
        }
    });
});
