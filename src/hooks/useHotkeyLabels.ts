'use client';
import { useMemo } from 'react';
import { useHotkeyStore } from '@/stores/hotkeyStore';
import { detectPlatform, formatCombo } from '@/lib/hotkeys/resolve';
export function useHotkeyLabels<T extends string>(ids: readonly T[]): Partial<Record<T, string>> {
    const overrides = useHotkeyStore((s) => s.overrides);
    const effectiveBindings = useHotkeyStore((s) => s.effectiveBindings);
    return useMemo(() => {
        void overrides;
        const bindings = effectiveBindings();
        const platform = detectPlatform();
        const out: Partial<Record<T, string>> = {};
        for (const id of ids) {
            const combo = bindings[id];
            if (combo)
                out[id] = formatCombo(combo, platform);
        }
        return out;
    }, [overrides, effectiveBindings, ids]);
}
export default useHotkeyLabels;
