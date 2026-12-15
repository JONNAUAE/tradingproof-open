import { describe, expect, test } from 'bun:test';
import { DATA_SOURCE_KINDS, DATA_SOURCE_TAG, dataSourceKind, dataSourceTone } from './chartToolbarLabels';
describe('data source badge', () => {
    test('precedence: live socket, then history source, then demo', () => {
        expect(dataSourceKind('sio', 'backend')).toBe('sio');
        expect(dataSourceKind(null, 'backend')).toBe('backend');
        expect(dataSourceKind(null, 'mock')).toBe('demo');
    });
    test('one text, one colour: every kind with the same tag has the same tone', () => {
        const toneOfTag = new Map<string, string>();
        for (const k of DATA_SOURCE_KINDS) {
            const tag = DATA_SOURCE_TAG[k];
            const tone = dataSourceTone(k);
            if (toneOfTag.has(tag))
                expect(tone).toBe(toneOfTag.get(tag)!);
            toneOfTag.set(tag, tone);
        }
    });
    test('«paused» (history only, no live candle) is amber, live is green', () => {
        expect(dataSourceTone('backend')).toBe('amber');
        expect(dataSourceTone('demo')).toBe('amber');
        expect(dataSourceTone('sio')).toBe('green');
        expect(dataSourceTone('binanceRest')).toBe('green');
    });
});
