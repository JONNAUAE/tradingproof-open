export interface DescriptionTranslator {
    (key: string): string;
    has(key: string): boolean;
}
export function indicatorDescriptionKey(id: string): string | null {
    return /^[a-z0-9_]+$/.test(id) ? `indicators.descriptions.${id}` : null;
}
export function indicatorDescription(t: DescriptionTranslator, meta: {
    id: string;
    description: string;
} | undefined | null): string {
    if (!meta)
        return '';
    const key = indicatorDescriptionKey(meta.id);
    return key && t.has(key) ? t(key) : meta.description;
}
