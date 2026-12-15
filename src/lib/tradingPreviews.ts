import { create } from 'zustand';
export type TradingPreviewStatus = 'idle' | 'loading' | 'ready' | 'off';
interface TradingPreviewState {
    quickOrders: boolean;
    sltpInstant: boolean;
    orderPanelV2: boolean;
    status: TradingPreviewStatus;
}
export const useTradingPreviewStore = create<TradingPreviewState>(() => ({
    quickOrders: false,
    sltpInstant: false,
    orderPanelV2: false,
    status: 'idle',
}));
export function parseQuickOrdersPreview(body: unknown): boolean {
    return !!body && typeof body === 'object' && (body as {
        quickOrders?: unknown;
    }).quickOrders === true;
}
export function parseSltpInstantPreview(body: unknown): boolean {
    return !!body && typeof body === 'object' && (body as {
        sltpInstant?: unknown;
    }).sltpInstant === true;
}
export function parseOrderPanelV2Preview(body: unknown): boolean {
    return !!body && typeof body === 'object' && (body as {
        orderPanelV2?: unknown;
    }).orderPanelV2 === true;
}
export function noteTradingPreviewsLoading(): void {
    if (useTradingPreviewStore.getState().status === 'idle')
        useTradingPreviewStore.setState({ status: 'loading' });
}
export function applyTradingPreviews(body: unknown | null): void {
    if (body === null) {
        useTradingPreviewStore.setState({ quickOrders: false, sltpInstant: false, orderPanelV2: false, status: 'off' });
        return;
    }
    useTradingPreviewStore.setState({
        quickOrders: parseQuickOrdersPreview(body),
        sltpInstant: parseSltpInstantPreview(body),
        orderPanelV2: parseOrderPanelV2Preview(body),
        status: 'ready',
    });
}
export function quickOrdersBuildOn(): boolean {
    return process.env.NEXT_PUBLIC_QUICK_ORDERS_ENABLED === 'true';
}
export function quickOrdersActive(): boolean {
    return quickOrdersBuildOn() || useTradingPreviewStore.getState().quickOrders || orderPanelV2Active();
}
export function sltpInstantActive(): boolean {
    return useTradingPreviewStore.getState().sltpInstant;
}
export function orderPanelV2Active(): boolean {
    return useTradingPreviewStore.getState().orderPanelV2;
}
export const selectQuickOrdersPreview = (s: TradingPreviewState): boolean => s.quickOrders;
export const selectSltpInstantPreview = (s: TradingPreviewState): boolean => s.sltpInstant;
export const selectOrderPanelV2Preview = (s: TradingPreviewState): boolean => s.orderPanelV2;
let lightInflight: Promise<void> | null = null;
export function ensureTradingPreviewsLight(deps: {
    getToken: () => Promise<string | null>;
    fetchImpl?: typeof fetch;
    baseUrl?: string;
}): Promise<void> {
    if (lightInflight)
        return lightInflight;
    if (useTradingPreviewStore.getState().status !== 'idle')
        return Promise.resolve();
    noteTradingPreviewsLoading();
    lightInflight = (async () => {
        try {
            const token = await deps.getToken();
            if (!token) {
                applyTradingPreviews(null);
                return;
            }
            const res = await (deps.fetchImpl ?? fetch)(`${deps.baseUrl ?? ''}/api/me/previews`, {
                headers: { Authorization: `Bearer ${token}` },
                cache: 'no-store',
            });
            if (!res.ok) {
                applyTradingPreviews(null);
                return;
            }
            applyTradingPreviews(await res.json().catch(() => null));
        }
        catch {
            applyTradingPreviews(null);
        }
        finally {
            lightInflight = null;
        }
    })();
    return lightInflight;
}
export function _resetTradingPreviewsForTests(): void {
    lightInflight = null;
    useTradingPreviewStore.setState({ quickOrders: false, sltpInstant: false, orderPanelV2: false, status: 'idle' });
}
