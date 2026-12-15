export type PnEarningOrigin = 'community' | 'referral';
export type PnEarningEntryKind = 'accrual' | 'refund_reversal' | 'dispute_reversal' | 'dispute_recredit' | 'payout' | 'payout_void' | 'admin_adjust';
export interface PnCheckoutResponse {
    url: string;
}
export type PnCheckoutError = 'not_found' | 'not_approved' | 'already_subscribed' | 'community_not_active' | 'no_price' | 'price_out_of_range' | 'billing_not_configured' | 'checkout_failed' | 'rate_limited';
export interface PnEarningsTotals {
    generated_cents: number;
    adjustments_cents: number;
    paid_cents: number;
    pending_cents: number;
    held_cents: number;
    available_cents: number;
}
export interface PnEarningsMonth {
    month: string;
    community_cents: number;
    referral_cents: number;
    paid_cents: number;
}
export interface PnEarningsMe {
    currency: 'usd';
    totals: PnEarningsTotals;
    by_origin: Record<PnEarningOrigin, {
        generated_cents: number;
        held_cents: number;
    }>;
    months: PnEarningsMonth[];
    hold_days: number;
    referral_hold_days: number;
    payout_min_cents: number;
}
export interface PnEarningsEntry {
    id: string;
    kind: PnEarningEntryKind;
    origin: PnEarningOrigin | null;
    amount_cents: number;
    currency: 'usd';
    month: string | null;
    created_at: string;
}
export interface PnEarningsEntriesPage {
    entries: PnEarningsEntry[];
    next_cursor: string | null;
}
export type PnStatementStatus = 'payable' | 'paid';
export type PnStatementItemType = 'commission' | 'reversal' | 'recredit' | 'adjustment' | 'payment';
export type PnStatementItemStatus = 'pending' | 'payable' | 'paid' | 'void';
export interface PnStatementItem {
    type: PnStatementItemType;
    origin: PnEarningOrigin | null;
    month: string | null;
    payable_at: string | null;
    amount_cents: number;
    reversed_cents: number;
    reason: 'refund' | 'dispute' | null;
    status: PnStatementItemStatus;
}
export interface PnPayoutStatement {
    id: string;
    period: string;
    status: PnStatementStatus;
    amount_cents: number;
    closed_at: string;
    paid_at: string | null;
    items: PnStatementItem[];
}
export interface PnStatementsMe {
    currency: 'usd';
    referral_hold_days: number;
    hold_days: number;
    payout_min_cents: number;
    upcoming: {
        payable_cents: number;
        pending_cents: number;
        items: PnStatementItem[];
    };
    statements: PnPayoutStatement[];
}
export interface PnReferralMe {
    code: string;
    link: string;
    link_name: string | null;
    communities: Array<{
        id: string;
        name: string;
        link: string;
    }>;
    rate_bps: number;
    referred_count: number;
    paying_count: number;
    window_days: number;
}
export interface PnReferralClaimRequest {
    code: string;
    first_touch_at: string;
}
export interface PnReferralClaimResult {
    attributed: boolean;
    reason?: 'not_eligible' | 'already_attributed';
}
