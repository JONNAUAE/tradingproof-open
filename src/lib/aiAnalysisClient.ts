export interface AIAnalysisRequest {
    symbol: string;
    timeframe: string;
    candles: unknown[];
    marketRegime: string;
}
export interface AIAnalysisClientDeps {
    fetchImpl: (input: string, init: RequestInit) => Promise<Response>;
    getToken: () => Promise<string | null>;
    baseUrl?: string;
    now?: () => number;
    retry?: unknown;
    timeoutMs?: number;
    log?: (msg: string) => void;
}
export type AIAnalysisFn = (req: AIAnalysisRequest) => Promise<any | null>;
export function createAIAnalysisClient(_deps: AIAnalysisClientDeps): AIAnalysisFn {
    return async () => null;
}
