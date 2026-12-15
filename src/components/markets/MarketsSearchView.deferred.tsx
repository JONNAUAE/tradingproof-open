'use client';
import { deferredPanel } from '@/lib/perf/deferredPanel';
import type { SymbolSearchViewProps } from '@/components/ui/SymbolSearchModal';
export const MarketsSearchViewDeferred = deferredPanel<SymbolSearchViewProps>({
    name: 'MarketsSearchView',
    load: () => import('./MarketsSearchView').then((m) => m.MarketsSearchView),
    useWanted: () => true,
    idle: 'preload',
});
