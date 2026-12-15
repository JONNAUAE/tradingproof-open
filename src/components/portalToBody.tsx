'use client';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
export const portalToBody = (node: ReactNode): ReactNode => typeof document === 'undefined'
    ? null
    : (createPortal(node, document.body) as unknown as ReactNode);
