'use client';
export interface LayoutsOpenDetail {
    segment?: string;
    anchor?: {
        top: number;
        left: number;
    };
}
export function openLayoutsMenu(_detail: LayoutsOpenDetail = {}): void { }
export function LayoutsMenu(_props: {
    inline?: boolean;
} = {}): null {
    return null;
}
