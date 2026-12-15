export interface AlertToast {
    id: string;
    message: string;
    color: string;
    createdAt: number;
}
const NO_TOASTS: AlertToast[] = [];
const noop = (_id?: string) => { };
export function useAlertNotifications(_symbol: string): {
    toasts: AlertToast[];
    dismissToast: (id: string) => void;
} {
    return { toasts: NO_TOASTS, dismissToast: noop };
}
