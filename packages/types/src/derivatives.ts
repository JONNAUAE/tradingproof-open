export interface DerivFunding {
    symbol: string;
    fundingRate: number;
    fundingTime: number;
    nextFundingTime: number;
    markPrice?: number;
    indexPrice?: number;
}
export interface DerivOI {
    symbol: string;
    time: number;
    openInterest: number;
    openInterestValue?: number;
}
export interface DerivLiqBucket {
    time: number;
    buyNotional: number;
    sellNotional: number;
    buyQty: number;
    sellQty: number;
    buyPxLo?: number;
    buyPxHi?: number;
    sellPxLo?: number;
    sellPxHi?: number;
    count?: number;
}
export interface DerivativesResponse {
    symbol: string;
    funding: DerivFunding | null;
    openInterest: DerivOI[];
    liquidations: DerivLiqBucket[];
    source?: 'binance' | 'backend' | 'db';
}
export interface DerivLiqEvent extends DerivLiqBucket {
    symbol: string;
}
