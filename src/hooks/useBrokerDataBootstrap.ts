export function brokerSourceAwaited(input: {
    covered: boolean;
    hadSource: boolean;
    known: boolean;
    waitOver: boolean;
}): boolean {
    return input.covered && input.hadSource && !input.known && !input.waitOver;
}
export function useBrokerDataSourceKnown(): boolean {
    return true;
}
export function useBrokerDataBootstrap(): boolean {
    return false;
}
