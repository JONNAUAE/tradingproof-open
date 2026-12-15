export type PnTierName = 'free' | 'pro' | 'quant';
export type PnVisibility = 'listed' | 'hidden';
export type PnCommunityStatus = 'active' | 'archived' | 'suspended';
export type PnPostPolicy = 'staff' | 'members';
export type PnCommentPolicy = 'members' | 'approved';
export type PnMemberRole = 'owner' | 'admin' | 'member';
export type PnMemberStatus = 'pending' | 'approved' | 'active' | 'rejected' | 'removed' | 'left' | 'lapsed';
export interface PnProfile {
    handle: string | null;
    display_name: string | null;
    avatar_url: string | null;
}
export interface PnConfig {
    private: true;
    paid: boolean;
    canCreate: boolean;
    createByGrant?: boolean;
    createGranted?: boolean;
    minTier: PnTierName;
    allowFree: boolean;
    postImages: boolean;
    priceRange: {
        min_cents: number;
        max_cents: number;
        currency: 'usd';
    };
    limits: {
        communities_per_owner: number;
        members: number;
        pending: number;
        journals_per_user: number;
        pinned_posts: number;
        rejoin_cooldown_days: number;
        name_max: number;
        description_max: number;
        note_max: number;
        post_title_max: number;
        post_content_max: number;
        comment_max: number;
        report_details_max: number;
    };
}
export interface PnCommunityCard {
    id: string;
    name: string;
    description: string | null;
    price_cents: number | null;
    currency: 'usd';
    member_count: number;
    owner: PnProfile;
    visibility: PnVisibility;
    my_status: PnMemberStatus | null;
    my_role: PnMemberRole | null;
    retry_at?: string;
    my_profile?: PnJoinProfileView;
}
export interface PnJoinProfileView {
    handle: string | null;
    display_name: string | null;
    locked: boolean;
    min: number;
    max: number;
}
export interface PnCommunityDetail extends PnCommunityCard {
    status: PnCommunityStatus;
    post_policy: PnPostPolicy;
    comment_policy: PnCommentPolicy;
    created_at: string;
    can_post: boolean;
    can_comment: boolean;
    has_invite?: boolean;
    pending_count?: number;
}
export type PnCommunityResponse = {
    access: 'card';
    community: PnCommunityCard;
} | {
    access: 'member';
    community: PnCommunityDetail;
};
export interface PnCommunityListResponse {
    communities: PnCommunityCard[];
    next_cursor: string | null;
}
export interface PnCreateCommunityBody {
    name: string;
    description?: string | null;
    visibility?: PnVisibility;
    price_cents?: number | null;
    post_policy?: PnPostPolicy;
    comment_policy?: PnCommentPolicy;
}
export type PnUpdateCommunityBody = Partial<PnCreateCommunityBody>;
export interface PnInviteRotateResponse {
    invite_token: string;
}
export interface PnMember {
    id: string;
    user_id: string;
    role: PnMemberRole;
    status: PnMemberStatus;
    can_comment: boolean | null;
    can_comment_effective: boolean;
    request_note?: string | null;
    joined_at: string | null;
    created_at: string;
    profile: PnProfile;
}
export interface PnMemberListResponse {
    members: PnMember[];
    member_count: number;
    next_cursor: string | null;
}
export interface PnPostAuthor extends PnProfile {
    user_id: string;
}
export interface PnPost {
    id: string;
    community_id: string;
    author_id: string;
    type: 'text';
    title: string | null;
    content: string;
    image_url: string | null;
    pinned: boolean;
    created_at: string;
    updated_at: string;
    author: PnPostAuthor;
    comment_count: number;
    can_delete: boolean;
}
export interface PnPostListResponse {
    pinned: PnPost[];
    posts: PnPost[];
    next_before: string | null;
}
export interface PnComment {
    id: string;
    post_id: string;
    author_id: string;
    content: string;
    created_at: string;
    author: PnPostAuthor;
    can_delete: boolean;
}
export interface PnCommentListResponse {
    comments: PnComment[];
    next_cursor: string | null;
}
export type PnReportTarget = 'post' | 'comment' | 'community';
export const PN_REPORT_REASONS = ['spam', 'abuse', 'scam', 'misleading', 'illegal', 'other'] as const;
export type PnReportReason = (typeof PN_REPORT_REASONS)[number];
export type PnJournalKind = 'private' | 'shared';
export interface PnJournal {
    id: string;
    name: string;
    kind: PnJournalKind;
    is_default: boolean;
    show_amounts: boolean;
    show_notes: boolean;
    trade_count: number;
    shared_community_ids: string[];
    created_at: string;
    updated_at: string;
}
export interface PnJournalListResponse {
    journals: PnJournal[];
    limit: number;
}
export interface PnSharedJournal {
    id: string;
    name: string;
    owner: PnProfile;
    show_amounts: boolean;
    show_notes: boolean;
    trade_count: number;
}
export interface PnSharedTrade {
    symbol: string;
    direction: 'long' | 'short';
    entry_price: number | null;
    exit_price: number | null;
    stop_price: number | null;
    opened_at: string | null;
    closed_at: string | null;
    result_pct: number | null;
    r_multiple: number | null;
    plan_followed: boolean | null;
    size?: number | null;
    pnl?: number | null;
    notes?: string | null;
    platform?: string | null;
    size_lots?: number | null;
}
export interface PnSharedTradeListResponse {
    journal: PnSharedJournal;
    trades: PnSharedTrade[];
    count: number;
    limit: number;
    offset: number;
}
export interface PnSharedJournalStats {
    trades: number;
    win_rate_pct: number | null;
    avg_result_pct: number | null;
    total_r: number | null;
    plan_followed_pct: number | null;
    total_pnl?: number | null;
    truncated: boolean;
}
