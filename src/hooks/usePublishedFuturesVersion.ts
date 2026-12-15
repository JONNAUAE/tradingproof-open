import { useSyncExternalStore } from 'react';
import { publishedFuturesVersion, subscribePublishedFutures } from '@/lib/binanceEndpoints';
export function usePublishedFuturesVersion(): number {
    return useSyncExternalStore(subscribePublishedFutures, publishedFuturesVersion, publishedFuturesVersion);
}
