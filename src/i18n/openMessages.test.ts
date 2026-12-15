import { describe, expect, test } from 'bun:test';
import { Glob } from 'bun';
import { loadOpenMessages, OPEN_ALL_NAMESPACES } from './openMessages';
type Tree = Record<string, unknown>;
function leaves(tree: unknown, prefix = ''): string[] {
    if (!tree || typeof tree !== 'object' || Array.isArray(tree))
        return [prefix];
    return Object.entries(tree as Tree).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
}
function has(tree: unknown, path: string): boolean {
    let cur: unknown = tree;
    for (const part of path.split('.')) {
        if (!cur || typeof cur !== 'object' || !(part in (cur as Tree)))
            return false;
        cur = (cur as Tree)[part];
    }
    return true;
}
describe('Open messages (next-intl)', () => {
    test('both languages load every namespace the app reads', async () => {
        for (const locale of ['en', 'es'] as const) {
            const m = await loadOpenMessages(locale);
            for (const ns of OPEN_ALL_NAMESPACES)
                expect(m[ns]).toBeTruthy();
            for (const ns of ['openShell', 'openCode', 'openLiq', 'open'])
                expect(Object.keys(m[ns] as Tree).length).toBeGreaterThan(0);
        }
    });
    test('Spanish and English have the same keys in the Open namespaces', async () => {
        const en = await loadOpenMessages('en');
        const es = await loadOpenMessages('es');
        for (const ns of ['open', 'openShell', 'openCode', 'openLiq', 'statusbar']) {
            expect(leaves(es[ns]).sort()).toEqual(leaves(en[ns]).sort());
        }
    });
    test('every useTranslations(...) namespace under src/open exists', async () => {
        const en = await loadOpenMessages('en');
        const used = new Set<string>();
        for await (const file of new Glob('src/open/**/*.tsx').scan('.')) {
            const text = await Bun.file(file).text();
            for (const m of text.matchAll(/useTranslations\(\s*'([^']+)'\s*\)/g))
                used.add(m[1]);
        }
        expect(used.size).toBeGreaterThan(3);
        for (const ns of used)
            expect([ns, has(en, ns)]).toEqual([ns, true]);
    });
    test('the live badge says LIVE / EN VIVO (data is polled from CoinGecko, not a socket)', async () => {
        for (const locale of ['en', 'es'] as const) {
            const m = await loadOpenMessages(locale);
            const text = JSON.stringify([m.statusbar, (m.common as Tree).chart]);
            expect(text).not.toContain('WS (TradingProof)');
            expect(text).not.toContain('LIVE WS');
            expect(text).not.toContain('EN VIVO WS');
        }
    });
});
