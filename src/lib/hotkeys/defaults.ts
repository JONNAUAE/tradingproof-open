import type { Timeframe } from '@/stores/chartStore';
import type { ComboString, HotkeyAction, HotkeyGateEnv } from './types';
import { HOTKEY_ACTIONS, isActionGateOpen, readHotkeyGateEnv } from './registry';
import { TIMEFRAME_IDS, DIGIT_MINUTES_TO_TF } from '@tp/types';
export function computeDefaultBindings(actions: ReadonlyArray<HotkeyAction>, env: HotkeyGateEnv): Readonly<Record<string, ComboString | null>> {
    return Object.freeze(Object.fromEntries(actions.map(a => [a.id, isActionGateOpen(a, env) ? a.defaultCombo : null])));
}
const LOAD_ENV: HotkeyGateEnv = readHotkeyGateEnv();
export const DEFAULT_BINDINGS: Readonly<Record<string, ComboString | null>> = computeDefaultBindings(HOTKEY_ACTIONS, LOAD_ENV);
const envKey = (env: HotkeyGateEnv): string => `${env.NEXT_PUBLIC_AGENT_ENABLED === 'true' ? 1 : 0}|${env.DRAWING_TV_RAIL === true ? 1 : 0}`;
const DEFAULTS_BY_ENV = new Map<string, Readonly<Record<string, ComboString | null>>>([[envKey(LOAD_ENV), DEFAULT_BINDINGS]]);
export function currentDefaultBindings(env: HotkeyGateEnv = readHotkeyGateEnv()): Readonly<Record<string, ComboString | null>> {
    const k = envKey(env);
    let d = DEFAULTS_BY_ENV.get(k);
    if (!d) {
        d = computeDefaultBindings(HOTKEY_ACTIONS, env);
        DEFAULTS_BY_ENV.set(k, d);
    }
    return d;
}
export const TF_CYCLE: ReadonlyArray<Timeframe> = TIMEFRAME_IDS;
export const DIGIT_TO_TF: Readonly<Record<string, Timeframe>> = DIGIT_MINUTES_TO_TF;
export const DIGIT_BUFFER_MS = 500;
