export type Of2Reason = 'ok' | 'none' | 'mismatch' | 'empty' | 'unsupported';
export function of2ReasonKeys(reason: Of2Reason, tapeOnly: boolean): {
    long: string;
    short: string;
} {
    if (reason === 'mismatch' && tapeOnly)
        return { long: 'tape.coverageGap', short: 'tape.coverageGapShort' };
    const k = reason === 'mismatch' ? 'sourceMismatch' : reason === 'empty' ? 'emptySession' : reason === 'unsupported' ? 'unsupportedType' : 'noData';
    return { long: `header.${k}`, short: `legend.${k}` };
}
