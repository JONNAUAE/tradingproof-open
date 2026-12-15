import type { ToolbarLabelTier } from '@/lib/frame/toolbarFit';
export const TB_LABEL: Record<ToolbarLabelTier, string> = {
    a: '[[data-tb-hide~=a]_&]:hidden',
    b: '[[data-tb-hide~=b]_&]:hidden',
    c: '[[data-tb-hide~=c]_&]:hidden',
    d: '[[data-tb-hide~=d]_&]:hidden',
    e: '[[data-tb-hide~=e]_&]:hidden',
    f: '[[data-tb-hide~=f]_&]:hidden',
    g: '[[data-tb-hide~=g]_&]:hidden',
    h: '[[data-tb-hide~=h]_&]:hidden',
    i: '[[data-tb-hide~=i]_&]:hidden',
};
export const TB_PAD: Record<ToolbarLabelTier, string> = {
    a: 'px-3 [[data-tb-hide~=a]_&]:px-2',
    b: 'px-3 [[data-tb-hide~=b]_&]:px-2',
    c: 'px-3 [[data-tb-hide~=c]_&]:px-2',
    d: 'px-3 [[data-tb-hide~=d]_&]:px-2',
    e: 'px-3 [[data-tb-hide~=e]_&]:px-2',
    f: 'px-3 [[data-tb-hide~=f]_&]:px-2',
    g: 'px-3 [[data-tb-hide~=g]_&]:px-2',
    h: 'px-3 [[data-tb-hide~=h]_&]:px-2',
    i: 'px-3 [[data-tb-hide~=i]_&]:px-2',
};
export const TB_BAR_GAP = 'gap-x-1 [&[data-tb-tight]]:gap-x-0.5';
export const TB_FLUID = 'min-w-[200px] [[data-tb-nofluid]_&]:min-w-0 [[data-tb-nofluid]_&]:invisible';
export const TB_RIGHT_GROUP = 'flex items-center flex-shrink-0 ml-auto gap-x-1 [[data-tb-tight]_&]:gap-x-0.5';
export const TB_MORE = {
    set: [
        'flex items-center gap-x-1 [[data-tb-tight]_&]:gap-x-0.5',
        '[[data-tb-more]_&:not([data-open])]:hidden',
        '[[data-tb-more]_&[data-open]]:absolute [[data-tb-more]_&[data-open]]:top-full [[data-tb-more]_&[data-open]]:right-2',
        '[[data-tb-more]_&[data-open]]:mt-1 [[data-tb-more]_&[data-open]]:z-50 [[data-tb-more]_&[data-open]]:p-1.5',
        '[[data-tb-more]_&[data-open]]:rounded-xl [[data-tb-more]_&[data-open]]:border',
        '[[data-tb-more]_&[data-open]]:border-[var(--nx-glass-border)] [[data-tb-more]_&[data-open]]:bg-[var(--nx-glass-bg-strong)]',
        '[[data-tb-more]_&[data-open]]:shadow-[shadow:var(--nx-glass-shadow)] [[data-tb-more]_&[data-open]]:backdrop-blur-[var(--nx-glass-blur)]',
    ].join(' '),
    btn: 'hidden [[data-tb-more]_&]:flex',
} as const;
export const TB_SEP = 'w-px h-6 bg-[var(--nx-border)] [[data-tb-compact]_&]:-mx-px';
export const TB_BRAND_PAD = 'px-1.5 [[data-tb-compact]_&]:px-1';
export const TB_VIEW_PAD = 'px-2 [[data-tb-compact]_&]:px-1.5';
export const TB_TF_FIT = {
    row: 'gap-0.5 [[data-tb-compact]_&]:gap-0',
    chip: 'px-2 [[data-tb-compact]_&]:px-1 [[data-tb-compact]_&]:min-w-7',
    sep: 'mx-0.5 [[data-tb-compact]_&]:mx-0',
} as const;
