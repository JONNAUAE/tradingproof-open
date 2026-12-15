const enabled = (v: string | undefined): boolean => v === 'true' || v === '1' || v === 'on';
const symbolList = (v: string | undefined): readonly string[] => Object.freeze((v ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
const COMPILED = {
    tdCandleCorrected: enabled(process.env.NEXT_PUBLIC_TD_CANDLE_CORRECTED_ENABLED),
    chartConverge: enabled(process.env.NEXT_PUBLIC_CHART_CONVERGE_ENABLED),
    cryptoRoomSilenceWs: enabled(process.env.NEXT_PUBLIC_CRYPTO_ROOM_SILENCE_WS_ENABLED),
    paneTdCloseRefresh: enabled(process.env.NEXT_PUBLIC_PANE_TD_CLOSE_REFRESH_ENABLED),
    paneCryptoReconnectTail: enabled(process.env.NEXT_PUBLIC_PANE_CRYPTO_RECONNECT_TAIL_ENABLED),
    paneTdLive: enabled(process.env.NEXT_PUBLIC_PANE_TD_LIVE_ENABLED),
    paneTdLiveSymbols: symbolList(process.env.NEXT_PUBLIC_PANE_TD_LIVE_SYMBOLS),
};
export type CandleSyncFlags = typeof COMPILED;
export let TD_CANDLE_CORRECTED_ENABLED = COMPILED.tdCandleCorrected;
export let CHART_CONVERGE_ENABLED = COMPILED.chartConverge;
export let CRYPTO_ROOM_SILENCE_WS_ENABLED = COMPILED.cryptoRoomSilenceWs;
export let PANE_TD_CLOSE_REFRESH_ENABLED = COMPILED.paneTdCloseRefresh;
export let PANE_CRYPTO_RECONNECT_TAIL_ENABLED = COMPILED.paneCryptoReconnectTail;
export let PANE_TD_LIVE_ENABLED = COMPILED.paneTdLive;
export let PANE_TD_LIVE_SYMBOLS: readonly string[] = COMPILED.paneTdLiveSymbols;
export function paneTdLiveOn(symbol: string | null | undefined): boolean {
    if (!PANE_TD_LIVE_ENABLED || !TD_CANDLE_CORRECTED_ENABLED)
        return false;
    return PANE_TD_LIVE_SYMBOLS.length === 0 || PANE_TD_LIVE_SYMBOLS.includes(String(symbol ?? '').trim().toLowerCase());
}
export const _compiledCandleSyncFlags: Readonly<CandleSyncFlags> = COMPILED;
export function _setCandleSyncFlagsForTests(next: Partial<CandleSyncFlags> | null): void {
    const f = { ...COMPILED, ...(next ?? {}) };
    TD_CANDLE_CORRECTED_ENABLED = f.tdCandleCorrected;
    CHART_CONVERGE_ENABLED = f.chartConverge;
    CRYPTO_ROOM_SILENCE_WS_ENABLED = f.cryptoRoomSilenceWs;
    PANE_TD_CLOSE_REFRESH_ENABLED = f.paneTdCloseRefresh;
    PANE_CRYPTO_RECONNECT_TAIL_ENABLED = f.paneCryptoReconnectTail;
    PANE_TD_LIVE_ENABLED = f.paneTdLive;
    PANE_TD_LIVE_SYMBOLS = f.paneTdLiveSymbols;
}
export const _flagParsers = { enabled, symbolList };
