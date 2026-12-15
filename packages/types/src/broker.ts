export type BrokerId = 'paper' | 'oanda' | 'ctrader' | 'metaapi' | 'hyperliquid' | 'bybit' | 'phoenix';
export type RemoteBrokerId = Exclude<BrokerId, 'paper'>;
export type BrokerSide = 'buy' | 'sell';
export type BrokerOrderType = 'market' | 'limit' | 'stop' | 'stop_limit';
export type BrokerTimeInForce = 'gtc' | 'gtd' | 'ioc' | 'fok';
export type BrokerOrderStatus = 'pending' | 'open' | 'filled' | 'cancelled' | 'rejected';
export type BrokerPositionSide = 'long' | 'short';
export interface BrokerAccountInfo {
    accountId: string;
    currency: string;
    balance: number;
    equity: number;
    marginUsed: number;
    marginAvailable: number;
    unrealizedPnl: number;
    leverage?: number;
    tradeAllowed?: boolean;
    hedging?: boolean;
}
export interface BrokerTradingWindow {
    openDay: number;
    openTime: string;
    closeDay: number;
    closeTime: string;
}
export interface BrokerSymbol {
    canonical: string;
    brokerSymbol: string;
    pricePrecision: number;
    pipLocation: number;
    minQty: number;
    qtyStep: number;
    lotSize?: number;
    tickSize?: number;
    tickValue?: number;
    stopsDistance?: number;
    tradingHours: readonly BrokerTradingWindow[];
    tradeable: boolean;
}
export interface BrokerOrderInput {
    symbol: string;
    side: BrokerSide;
    type: BrokerOrderType;
    qty: number;
    price?: number;
    trigger?: number;
    stopLoss?: number;
    takeProfit?: number;
    timeInForce?: BrokerTimeInForce;
    maxDeviationPoints?: number;
    limitAtClick?: boolean;
}
export interface BrokerOrder {
    id: string;
    symbol: string;
    side: BrokerSide;
    type: BrokerOrderType;
    qty: number;
    filledQty: number;
    price: number | null;
    trigger: number | null;
    stopLoss: number | null;
    takeProfit: number | null;
    timeInForce: BrokerTimeInForce;
    status: BrokerOrderStatus;
    createdAt: number;
    updatedAt: number | null;
}
export interface BrokerPosition {
    id: string;
    symbol: string;
    side: BrokerPositionSide;
    qty: number;
    avgEntry: number;
    unrealizedPnl: number;
    stopLoss: number | null;
    takeProfit: number | null;
    openedAt: number | null;
    currentPrice?: number;
    tickValue?: number;
    currentSpread?: number;
    swap?: number;
    commission?: number;
}
export interface BrokerTrade {
    id: string;
    orderId: string | null;
    symbol: string;
    side: BrokerSide;
    qty: number;
    price: number;
    fee: number | null;
    realizedPnl: number | null;
    entry?: 'open' | 'close' | 'reverse';
    time: number;
}
export type BrokerDealType = 'buy' | 'sell' | 'buy_canceled' | 'sell_canceled' | 'balance' | 'credit' | 'charge' | 'correction' | 'bonus' | 'commission' | 'commission_daily' | 'commission_monthly' | 'commission_agent_daily' | 'commission_agent_monthly' | 'interest' | 'dividend' | 'dividend_franked' | 'tax' | 'unknown';
export type BrokerDealEntry = 'in' | 'out' | 'inout' | 'out_by';
export type BrokerDealReason = 'client' | 'mobile' | 'web' | 'expert' | 'sl' | 'tp' | 'so' | 'rollover' | 'vmargin' | 'split' | 'unknown';
export interface BrokerDeal {
    id: string;
    positionId: string | null;
    orderId: string | null;
    type: BrokerDealType;
    entry: BrokerDealEntry | null;
    reason: BrokerDealReason | null;
    symbol: string | null;
    canonical: string | null;
    lots: number | null;
    price: number | null;
    commission: number | null;
    swap: number | null;
    profit: number | null;
    stopLoss: number | null;
    takeProfit: number | null;
    magic: number | null;
    comment: string | null;
    brokerComment: string | null;
    clientId: string | null;
    time: number;
    brokerTime: string | null;
    platform: 'mt4' | 'mt5' | null;
    accountCurrencyExchangeRate: number | null;
    raw: {
        type: string | null;
        entryType: string | null;
        reason: string | null;
    };
}
export interface BrokerTick {
    symbol: string;
    bid: number;
    ask: number;
    mid?: number;
    time: number;
    tradeable?: boolean;
}
export interface BrokerBidTick {
    symbol: string;
    bid: number;
    ask?: undefined;
    mid?: undefined;
    time: number;
    tradeable?: boolean;
}
export type BrokerPriceTick = BrokerTick | BrokerBidTick;
export type BrokerErrorCode = 'auth_failed' | 'token_expired' | 'api_not_enabled' | 'symbol_unknown' | 'insufficient_margin' | 'market_closed' | 'execution_disabled' | 'broker_rejected' | 'rate_limited' | 'connection_lost' | 'no_accounts' | 'network_error' | 'stream_unavailable';
export class BrokerError extends Error {
    readonly code: BrokerErrorCode;
    readonly detail?: string;
    constructor(code: BrokerErrorCode, detail?: string) {
        super(detail ? `${code}: ${detail}` : code);
        this.name = 'BrokerError';
        this.code = code;
        this.detail = detail;
    }
}
