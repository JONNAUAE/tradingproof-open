'use client';
import { useEffect, useRef } from 'react';
import { attachDragCapture, type DragCaptureHandlers } from '@/lib/dragCapture';
export function useDragCapture(handlers: DragCaptureHandlers<MouseEvent>): void {
    const ref = useRef(handlers);
    ref.current = handlers;
    useEffect(() => {
        if (typeof window === 'undefined')
            return;
        return attachDragCapture<MouseEvent>(window, () => ref.current);
    }, []);
}
