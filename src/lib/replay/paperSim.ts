import type { OHLCV } from '@tp/types';
export type PaperSide = 'buy' | 'sell';
export type PaperOrderType = 'market' | 'limit' | 'stop_market' | 'take_profit';
export type PaperOrderStatus = 'open' | 'filled' | 'cancelled';
export interface PaperOrderInput {
    side: PaperSide;
    type: PaperOrderType;
    qty: number;
    price?: number;
    trigger?: number;
    reduceOnly?: boolean;
}
export interface PaperOrder {
    id: string;
    side: PaperSide;
    type: PaperOrderType;
    qty: number;
    price: number | null;
    trigger: number | null;
    reduceOnly: boolean;
    status: PaperOrderStatus;
    filledQty: number;
    placedAtCandle: number;
}
export interface PaperFill {
    orderId: string;
    side: PaperSide;
    type: PaperOrderType;
    qty: number;
    price: number;
    fee: number;
    liquidity: 'maker' | 'taker';
    candleTime: number;
}
export interface PaperFeesBps {
    maker: number;
    taker: number;
}
export interface PaperSimConfig {
    slippageBps?: number;
    feesBps?: Partial<PaperFeesBps>;
}
export interface PaperPosition {
    qty: number;
    avgEntry: number;
}
export interface PaperSimState {
    orders: PaperOrder[];
    openOrders: PaperOrder[];
    fills: PaperFill[];
    position: PaperPosition;
    realizedPnl: number;
    unrealizedPnl: number;
    feesPaid: number;
    netPnl: number;
    lastPrice: number | null;
    candlesSeen: number;
}
export interface PaperSim {
    placeOrder(input: PaperOrderInput): PaperOrder;
    cancelOrder(id: string): boolean;
    onCandle(candle: OHLCV): PaperFill[];
    getState(): PaperSimState;
}
export type PaperSimErrorCode = 'qty_invalid' | 'price_required' | 'trigger_required';
export class PaperSimError extends Error {
    readonly code: PaperSimErrorCode;
    constructor(code: PaperSimErrorCode) {
        super(code);
        this.name = 'PaperSimError';
        this.code = code;
    }
}
export const DEFAULT_SLIPPAGE_BPS = 2;
export const DEFAULT_FEES_BPS: PaperFeesBps = { maker: 2, taker: 5 };
const BPS = 10000;
export function createPaperSim(config: PaperSimConfig = {}): PaperSim {
    const slippageBps = config.slippageBps ?? DEFAULT_SLIPPAGE_BPS;
    const fees: PaperFeesBps = {
        maker: config.feesBps?.maker ?? DEFAULT_FEES_BPS.maker,
        taker: config.feesBps?.taker ?? DEFAULT_FEES_BPS.taker,
    };
    const orders: PaperOrder[] = [];
    const fills: PaperFill[] = [];
    const position: PaperPosition = { qty: 0, avgEntry: 0 };
    let realizedPnl = 0;
    let feesPaid = 0;
    let lastPrice: number | null = null;
    let candlesSeen = 0;
    let seq = 0;
    const isPos = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
    const adverse = (price: number, side: PaperSide): number => side === 'buy' ? price * (1 + slippageBps / BPS) : price * (1 - slippageBps / BPS);
    const applyToPosition = (side: PaperSide, qty: number, price: number): void => {
        const delta = side === 'buy' ? qty : -qty;
        const prevSign = Math.sign(position.qty);
        if (position.qty === 0 || prevSign === Math.sign(delta)) {
            const prevAbs = Math.abs(position.qty);
            const newAbs = prevAbs + qty;
            position.avgEntry = (prevAbs * position.avgEntry + qty * price) / newAbs;
            position.qty += delta;
            return;
        }
        const closing = Math.min(Math.abs(position.qty), qty);
        realizedPnl += closing * (price - position.avgEntry) * prevSign;
        position.qty += delta;
        if (position.qty === 0) {
            position.avgEntry = 0;
        }
        else if (Math.sign(position.qty) !== prevSign) {
            position.avgEntry = price;
        }
    };
    const executeFill = (order: PaperOrder, price: number, liquidity: 'maker' | 'taker', candleTime: number): PaperFill | null => {
        let qty = order.qty;
        if (order.reduceOnly) {
            const cap = order.side === 'buy'
                ? Math.max(0, -position.qty)
                : Math.max(0, position.qty);
            qty = Math.min(qty, cap);
            if (qty <= 0) {
                order.status = 'cancelled';
                return null;
            }
        }
        const fee = price * qty * (fees[liquidity] / BPS);
        applyToPosition(order.side, qty, price);
        feesPaid += fee;
        order.status = 'filled';
        order.filledQty = qty;
        const fill: PaperFill = {
            orderId: order.id,
            side: order.side,
            type: order.type,
            qty,
            price,
            fee,
            liquidity,
            candleTime,
        };
        fills.push(fill);
        return fill;
    };
    const placeOrder = (input: PaperOrderInput): PaperOrder => {
        if (!isPos(input.qty))
            throw new PaperSimError('qty_invalid');
        if (input.type === 'limit' && !isPos(input.price)) {
            throw new PaperSimError('price_required');
        }
        if ((input.type === 'stop_market' || input.type === 'take_profit') && !isPos(input.trigger)) {
            throw new PaperSimError('trigger_required');
        }
        seq += 1;
        const order: PaperOrder = {
            id: `o${seq}`,
            side: input.side,
            type: input.type,
            qty: input.qty,
            price: input.type === 'limit' ? (input.price as number) : null,
            trigger: input.type === 'stop_market' || input.type === 'take_profit'
                ? (input.trigger as number)
                : null,
            reduceOnly: input.type === 'take_profit' ? true : (input.reduceOnly ?? false),
            status: 'open',
            filledQty: 0,
            placedAtCandle: candlesSeen,
        };
        orders.push(order);
        return order;
    };
    const cancelOrder = (id: string): boolean => {
        const order = orders.find((o) => o.id === id);
        if (!order || order.status !== 'open')
            return false;
        order.status = 'cancelled';
        return true;
    };
    const onCandle = (candle: OHLCV): PaperFill[] => {
        candlesSeen += 1;
        const produced: PaperFill[] = [];
        const pending = (type: PaperOrderType): PaperOrder[] => orders.filter((o) => o.status === 'open' && o.type === type);
        for (const o of pending('market')) {
            const fill = executeFill(o, adverse(candle.open, o.side), 'taker', candle.time);
            if (fill)
                produced.push(fill);
        }
        for (const o of pending('stop_market')) {
            const stop = o.trigger as number;
            const hit = o.side === 'sell' ? candle.low <= stop : candle.high >= stop;
            if (!hit)
                continue;
            const raw = o.side === 'sell' ? Math.min(stop, candle.open) : Math.max(stop, candle.open);
            const fill = executeFill(o, adverse(raw, o.side), 'taker', candle.time);
            if (fill)
                produced.push(fill);
        }
        for (const o of pending('take_profit')) {
            const tp = o.trigger as number;
            const hit = o.side === 'sell' ? candle.high >= tp : candle.low <= tp;
            if (!hit)
                continue;
            const fill = executeFill(o, adverse(tp, o.side), 'taker', candle.time);
            if (fill)
                produced.push(fill);
        }
        for (const o of pending('limit')) {
            const p = o.price as number;
            const hit = o.side === 'buy' ? candle.low < p : candle.high > p;
            if (!hit)
                continue;
            const fill = executeFill(o, p, 'maker', candle.time);
            if (fill)
                produced.push(fill);
        }
        lastPrice = candle.close;
        return produced;
    };
    const getState = (): PaperSimState => {
        const unrealizedPnl = lastPrice !== null && position.qty !== 0
            ? position.qty * (lastPrice - position.avgEntry)
            : 0;
        return {
            orders: orders.map((o) => ({ ...o })),
            openOrders: orders.filter((o) => o.status === 'open').map((o) => ({ ...o })),
            fills: fills.map((f) => ({ ...f })),
            position: { ...position },
            realizedPnl,
            unrealizedPnl,
            feesPaid,
            netPnl: realizedPnl + unrealizedPnl - feesPaid,
            lastPrice,
            candlesSeen,
        };
    };
    return { placeOrder, cancelOrder, onCandle, getState };
}
