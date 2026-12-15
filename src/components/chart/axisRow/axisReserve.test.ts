import { describe, expect, test } from 'bun:test';
import { axisLabelFits, axisReserveFrom, NO_AXIS_RESERVE } from './axisReserve';
describe('axis row reserve', () => {
    test('no reserve: every label fits', () => {
        expect(axisLabelFits(30, 40, 800, NO_AXIS_RESERVE)).toBe(true);
        expect(axisLabelFits(790, 40, 800, NO_AXIS_RESERVE)).toBe(true);
    });
    test('a label under the left group is skipped, one past it is drawn', () => {
        const r = { left: 300, right: 0 };
        expect(axisLabelFits(310, 60, 800, r)).toBe(false);
        expect(axisLabelFits(340, 60, 800, r)).toBe(true);
    });
    test('a label under the right group is skipped', () => {
        const r = { left: 0, right: 100 };
        expect(axisLabelFits(690, 40, 800, r)).toBe(false);
        expect(axisLabelFits(600, 40, 800, r)).toBe(true);
    });
    test('reserve from boxes: right group inside the price axis gives 0', () => {
        expect(axisReserveFrom(302.4, 820, 800)).toEqual({ left: 303, right: 0 });
        expect(axisReserveFrom(null, 700, 800)).toEqual({ left: 0, right: 100 });
    });
});
