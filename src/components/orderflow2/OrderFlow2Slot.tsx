'use client';
import dynamic from 'next/dynamic';
import { useOrderFlow2Store } from '@/stores/orderFlow2Store';
import { useChartStore } from '@/stores/chartStore';
import { of2MountsFor, useCgPairsOn } from '@/lib/orderflow2/cgTape';
const Places = dynamic(() => import('./OrderFlow2Places'), { ssr: false });
export type OrderFlow2SlotPlace = 'layers' | 'toolbar' | 'menu' | 'header' | 'footer' | 'legend' | 'legendPhone' | 'footerFloat';
export function OrderFlow2Slot({ where, onDone }: {
    where: OrderFlow2SlotPlace;
    onDone?: () => void;
}) {
    const of2On = useOrderFlow2Store((s) => s.on);
    const cgOn = useCgPairsOn();
    const symbol = useChartStore((s) => String(s.symbol ?? '').toUpperCase());
    const on = of2MountsFor(of2On, symbol, cgOn);
    return on ? <Places where={where} onDone={onDone}/> : null;
}
export default OrderFlow2Slot;
