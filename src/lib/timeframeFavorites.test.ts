import { describe, expect, test } from 'bun:test';
import { DEFAULT_FAVORITES, MOBILE_VISIBLE_COUNT, mobileTimeframes } from './timeframeFavorites';
describe('mobileTimeframes chip cap', () => {
    test('default: four chips, the active one included', () => {
        const chips = mobileTimeframes(DEFAULT_FAVORITES, '1m');
        expect(chips.length).toBe(MOBILE_VISIBLE_COUNT);
        expect(chips).toContain('1m');
    });
    test('a cap of three or two shows that many chips and still keeps the active one', () => {
        for (const cap of [MOBILE_VISIBLE_COUNT - 1, MOBILE_VISIBLE_COUNT - 2]) {
            for (const active of ['1m', '5m', '15m', '1h', '4h', '1D']) {
                const chips = mobileTimeframes(DEFAULT_FAVORITES, active, cap);
                expect(chips.length).toBe(cap);
                expect(chips).toContain(active);
            }
        }
    });
    test('the cap never drops the active chip, even when absurdly small', () => {
        expect(mobileTimeframes(DEFAULT_FAVORITES, '4h', 0)).toEqual(['4h']);
    });
});
