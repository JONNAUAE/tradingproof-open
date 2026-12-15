'use client';
import { OrderFlow2Layers } from './OrderFlow2Layers';
import { OrderFlow2Button } from './settings/OrderFlow2Button';
import { OrderFlow2MenuItem } from './settings/OrderFlow2MenuItem';
import { OrderFlow2Footer, OrderFlow2FooterFloat, OrderFlow2Header, OrderFlow2Legend, OrderFlow2LegendPhone } from './header/OrderFlow2Reading';
import type { OrderFlow2SlotPlace } from './OrderFlow2Slot';
export function OrderFlow2Places({ where, onDone }: {
    where: OrderFlow2SlotPlace;
    onDone?: () => void;
}) {
    switch (where) {
        case 'layers': return <OrderFlow2Layers />;
        case 'toolbar': return <OrderFlow2Button />;
        case 'menu': return <OrderFlow2MenuItem onDone={onDone}/>;
        case 'header': return <OrderFlow2Header />;
        case 'footer': return <OrderFlow2Footer />;
        case 'legend': return <OrderFlow2Legend />;
        case 'legendPhone': return <OrderFlow2LegendPhone />;
        case 'footerFloat': return <OrderFlow2FooterFloat />;
        default: return null;
    }
}
export default OrderFlow2Places;
