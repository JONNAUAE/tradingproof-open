import { frame0212Enabled } from '@/lib/frame/frame0212';
export function legacyOrderFlowDoorOn(orderFlow2On: boolean): boolean {
    return orderFlow2On === true && frame0212Enabled();
}
