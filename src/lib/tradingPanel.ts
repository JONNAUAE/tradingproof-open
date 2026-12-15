export function parseTicketNumber(raw: string): number | null {
    const s = raw.trim();
    if (!s)
        return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
}
export function ticketPriceValue(price: number | null, autoPrecision: number | null): string {
    if (price === null || !Number.isFinite(price) || price <= 0)
        return '';
    if (autoPrecision != null)
        return price.toFixed(autoPrecision);
    return price >= 1000 ? price.toFixed(2) : price >= 1 ? price.toFixed(4) : price.toPrecision(5);
}
