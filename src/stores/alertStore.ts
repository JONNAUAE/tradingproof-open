import { create } from 'zustand';
import { devtools, subscribeWithSelector, persist, createJSONStorage } from 'zustand/middleware';
import type { ObjectAlertAnchor } from '@/lib/objectAlertGeometry';
import type { OscAlertSpec } from '@/lib/oscAlerts';
export type AlertCondition = 'above' | 'below';
export type AlertStatus = 'active' | 'triggered' | 'disabled';
export interface PriceAlert {
    id: string;
    symbol: string;
    price: number;
    condition: AlertCondition;
    label: string;
    status: AlertStatus;
    createdAt: number;
    triggeredAt?: number;
    sound: boolean;
    notify: boolean;
    anchor?: ObjectAlertAnchor;
    osc?: OscAlertSpec;
}
export interface AlertFireInfo {
    triggeredAt?: number;
    price?: number;
    osc?: OscAlertSpec;
    status?: AlertStatus;
}
export interface AlertApi {
    create: (a: PriceAlert) => Promise<void>;
    remove: (id: string) => Promise<void>;
    patch: (id: string, updates: Partial<PriceAlert>) => Promise<void>;
}
let _api: AlertApi | null = null;
export function setAlertApi(api: AlertApi | null) { _api = api; }
export interface AlertState {
    alerts: PriceAlert[];
    addAlert: (alert: Omit<PriceAlert, 'id' | 'createdAt' | 'status'>) => string;
    updateAlert: (id: string, updates: Partial<PriceAlert>) => void;
    removeAlert: (id: string) => void;
    triggerAlert: (id: string, fired?: AlertFireInfo) => void;
    clearTriggered: () => void;
    toggleAlert: (id: string) => void;
    hydrate: (serverAlerts: PriceAlert[]) => void;
}
function mkAlertId(): string {
    return `alert_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}
export const useAlertStore = create<AlertState>()(devtools(persist(subscribeWithSelector((set) => ({
    alerts: [],
    addAlert: (alert) => {
        const id = mkAlertId();
        const full: PriceAlert = { ...alert, id, status: 'active', createdAt: Date.now() };
        set((state) => ({ alerts: [...state.alerts, full] }));
        _api?.create(full).catch(() => { });
        return id;
    },
    updateAlert: (id, updates) => {
        set((state) => ({
            alerts: state.alerts.map((a) => (a.id === id ? { ...a, ...updates } : a)),
        }));
        _api?.patch(id, updates).catch(() => { });
    },
    removeAlert: (id) => {
        set((state) => ({ alerts: state.alerts.filter((a) => a.id !== id) }));
        _api?.remove(id).catch(() => { });
    },
    triggerAlert: (id, fired) => set((state) => ({
        alerts: state.alerts.map((a) => {
            if (a.id !== id)
                return a;
            const at = typeof fired?.triggeredAt === 'number' && Number.isFinite(fired.triggeredAt) ? fired.triggeredAt : Date.now();
            const next: PriceAlert = { ...a, status: fired?.status === 'active' ? 'active' : 'triggered', triggeredAt: at };
            if (typeof fired?.price === 'number' && Number.isFinite(fired.price))
                next.price = fired.price;
            if (fired?.osc && a.osc)
                next.osc = fired.osc;
            return next;
        }),
    })),
    clearTriggered: () => {
        set((state) => {
            const toRemove = state.alerts.filter((a) => a.status === 'triggered');
            toRemove.forEach((a) => _api?.remove(a.id).catch(() => { }));
            return { alerts: state.alerts.filter((a) => a.status !== 'triggered') };
        });
    },
    toggleAlert: (id) => {
        let next: AlertStatus | undefined;
        set((state) => ({
            alerts: state.alerts.map((a) => {
                if (a.id !== id)
                    return a;
                next = a.status === 'active' ? 'disabled' : 'active';
                return { ...a, status: next };
            }),
        }));
        if (next)
            _api?.patch(id, { status: next }).catch(() => { });
    },
    hydrate: (serverAlerts) => set(() => ({
        alerts: (Array.isArray(serverAlerts) ? serverAlerts : []).map((a) => ({
            ...a,
            sound: a.sound ?? true,
            notify: a.notify ?? true,
        })),
    })),
})), {
    name: 'tpopen_alert_store',
    version: 1,
    storage: createJSONStorage(() => localStorage),
    partialize: (state) => ({ alerts: state.alerts }),
}), { name: 'TradingProofAlertStore' }));
