export type HotkeyCategory = 'global' | 'chart' | 'drawing' | 'trading' | 'view';
export type ComboString = string;
export interface HotkeyCombo {
    code: string;
    mod: boolean;
    shift: boolean;
    alt: boolean;
}
export type HotkeyKind = 'combo' | 'digits' | 'letter';
export interface HotkeyAction {
    id: string;
    category: HotkeyCategory;
    labelKey: string;
    defaultCombo: ComboString | null;
    risk?: 'simulated' | 'none';
    reserved?: boolean;
    locked?: boolean;
    matchByKey?: boolean;
    ownerNote?: string;
    kind?: HotkeyKind;
    displayKeys?: ReadonlyArray<string>;
    altCombos?: ReadonlyArray<ComboString>;
    gate?: HotkeyGate;
    yieldsToUser?: boolean;
}
export type HotkeyGate = 'agent' | 'drawingTvRail';
export interface HotkeyGateEnv {
    NEXT_PUBLIC_AGENT_ENABLED?: string;
    DRAWING_TV_RAIL?: boolean;
}
export type HotkeyBindings = Readonly<Record<string, ComboString | null>>;
export type ValidateFailReason = 'reserved' | 'bare_modifier' | 'browser' | 'conflict';
export type ValidateResult = {
    ok: true;
} | {
    ok: false;
    reason: ValidateFailReason;
    conflictWith?: string;
};
export type HotkeyPlatform = 'mac' | 'other';
export interface HotkeyFlags {
    enabled: boolean;
    freeLetterSearch: boolean;
    digitTimeframes: boolean;
}
export interface KeyLike {
    code: string;
    key?: string;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    getModifierState?: (name: string) => boolean;
}
