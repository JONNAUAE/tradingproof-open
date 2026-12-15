'use client';
import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import type { MarketRow } from '@/lib/marketCatalog';
import { commodityBase, futuresExampleBase } from '@/lib/marketNames';
export function useMarketRowName(): (row: MarketRow) => string | null {
    const tc = useTranslations('common');
    const ts = useTranslations('start');
    return useCallback((row: MarketRow) => {
        if (row.nameKey) {
            try {
                return tc.has(row.nameKey as never) ? tc(row.nameKey as never) : row.name;
            }
            catch {
                return row.name;
            }
        }
        const base = commodityBase(row.id);
        if (base) {
            const key = `names.${base}` as never;
            try {
                if (ts.has(key))
                    return ts(key);
            }
            catch { }
        }
        return row.name;
    }, [tc, ts]);
}
export function useMarketExampleName(): (id: string) => string | null {
    const ts = useTranslations('start');
    return useCallback((id: string) => {
        const base = commodityBase(id) ?? futuresExampleBase(id);
        if (!base)
            return null;
        const key = `examples.${base}` as never;
        try {
            return ts.has(key) ? ts(key) : null;
        }
        catch {
            return null;
        }
    }, [ts]);
}
