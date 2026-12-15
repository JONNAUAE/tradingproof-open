export type ProofTokensTier = 'free' | 'pro' | 'quant';
export interface ProofTokensMe {
    tier: ProofTokensTier;
    available: number;
    monthly: {
        included: number;
        used: number;
        remaining: number;
        renews_at: string | null;
    };
    gift: {
        remaining: number;
    };
    packs: {
        remaining: number;
    };
    voice: {
        allowed: boolean;
        purchased_tokens: number;
        unlock_tokens: number | null;
    };
    models: {
        selector: boolean;
        included: Array<{
            id: string;
            label: string;
            multiplier: string;
        }>;
    };
    per_minute_voice: number;
}
export type ProofTokensLedgerKind = 'gift' | 'monthly_reset' | 'turn' | 'voice_minute' | 'pack_credit' | 'pack_refund' | 'pack_dispute' | 'pack_dispute_won' | 'admin_adjust' | 'tutor_lesson' | 'proof_ai_strategy';
export interface ProofTokensHistory {
    items: Array<{
        id: number;
        kind: ProofTokensLedgerKind;
        tokens: number;
        direction: 'in' | 'out';
        model: string | null;
        channel: 'chat' | 'voice' | null;
        created_at: string;
    }>;
    next_before: number | null;
}
export type ProofTokensPackKey = '1m' | '2m' | '5m' | '10m';
export interface ProofTokensPacks {
    packs: Array<{
        key: ProofTokensPackKey;
        tokens: number;
        amount_minor: number;
        currency: string;
        discount_pct: number;
    }>;
    available: boolean;
}
