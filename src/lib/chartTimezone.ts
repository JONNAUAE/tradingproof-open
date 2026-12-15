import { TIMEFRAMES, isBrokerSecondsTimeframe, nyTradingPeriodLabel } from '@tp/types';
export const CHART_TZ_LOCAL = 'local';
export const CHART_TZ_UTC = 'UTC';
export type ChartTimezoneRegion = 'americas' | 'europe' | 'middleEastAfrica' | 'asia' | 'pacific';
export const CHART_TIMEZONE_REGIONS: readonly ChartTimezoneRegion[] = [
    'americas', 'europe', 'middleEastAfrica', 'asia', 'pacific',
];
export interface ChartTimezoneCity {
    id: string;
    region: ChartTimezoneRegion;
    city: string;
    aliases?: string;
}
export const CHART_TIMEZONE_CITIES: readonly ChartTimezoneCity[] = [
    { id: 'America/Anchorage', region: 'americas', city: 'anchorage', aliases: 'alaska' },
    { id: 'America/Los_Angeles', region: 'americas', city: 'losAngeles', aliases: 'san francisco pacifico pacific pt pst pdt' },
    { id: 'America/Vancouver', region: 'americas', city: 'vancouver' },
    { id: 'America/Phoenix', region: 'americas', city: 'phoenix', aliases: 'arizona' },
    { id: 'America/Denver', region: 'americas', city: 'denver', aliases: 'mountain mt mst mdt' },
    { id: 'America/Chicago', region: 'americas', city: 'chicago', aliases: 'cme cbot central ct cst cdt' },
    { id: 'America/Mexico_City', region: 'americas', city: 'mexicoCity', aliases: 'ciudad de mexico cdmx' },
    { id: 'America/Guatemala', region: 'americas', city: 'guatemala', aliases: 'ciudad de guatemala guatemala city' },
    { id: 'America/Costa_Rica', region: 'americas', city: 'sanJose', aliases: 'san jose' },
    { id: 'America/Panama', region: 'americas', city: 'panama', aliases: 'ciudad de panama panama city' },
    { id: 'America/Bogota', region: 'americas', city: 'bogota', aliases: 'colombia' },
    { id: 'America/Lima', region: 'americas', city: 'lima', aliases: 'peru' },
    { id: 'America/Guayaquil', region: 'americas', city: 'quito', aliases: 'quito ecuador' },
    { id: 'America/New_York', region: 'americas', city: 'newYork', aliases: 'nueva york nyse nasdaq wall street eastern este et est edt' },
    { id: 'America/Toronto', region: 'americas', city: 'toronto', aliases: 'tsx canada' },
    { id: 'America/Caracas', region: 'americas', city: 'caracas', aliases: 'venezuela' },
    { id: 'America/La_Paz', region: 'americas', city: 'laPaz', aliases: 'bolivia' },
    { id: 'America/Santo_Domingo', region: 'americas', city: 'santoDomingo', aliases: 'republica dominicana dominican republic' },
    { id: 'America/Puerto_Rico', region: 'americas', city: 'sanJuan', aliases: 'san juan' },
    { id: 'America/Santiago', region: 'americas', city: 'santiago', aliases: 'chile' },
    { id: 'America/Asuncion', region: 'americas', city: 'asuncion', aliases: 'paraguay' },
    { id: 'America/Argentina/Buenos_Aires', region: 'americas', city: 'buenosAires', aliases: 'byma' },
    { id: 'America/Montevideo', region: 'americas', city: 'montevideo', aliases: 'uruguay' },
    { id: 'America/Sao_Paulo', region: 'americas', city: 'saoPaulo', aliases: 'san pablo b3 bovespa brasil brazil' },
    { id: 'Europe/Lisbon', region: 'europe', city: 'lisbon', aliases: 'lisboa portugal' },
    { id: 'Europe/London', region: 'europe', city: 'london', aliases: 'londres lse gmt bst' },
    { id: 'Europe/Dublin', region: 'europe', city: 'dublin', aliases: 'irlanda ireland' },
    { id: 'Europe/Madrid', region: 'europe', city: 'madrid', aliases: 'bme espana spain' },
    { id: 'Europe/Paris', region: 'europe', city: 'paris', aliases: 'euronext francia france' },
    { id: 'Europe/Amsterdam', region: 'europe', city: 'amsterdam' },
    { id: 'Europe/Brussels', region: 'europe', city: 'brussels', aliases: 'bruselas' },
    { id: 'Europe/Berlin', region: 'europe', city: 'frankfurt', aliases: 'frankfurt francfort berlin xetra alemania germany cet cest' },
    { id: 'Europe/Zurich', region: 'europe', city: 'zurich', aliases: 'six suiza switzerland ginebra geneva' },
    { id: 'Europe/Rome', region: 'europe', city: 'rome', aliases: 'milan roma rome italia italy' },
    { id: 'Europe/Stockholm', region: 'europe', city: 'stockholm', aliases: 'estocolmo' },
    { id: 'Europe/Warsaw', region: 'europe', city: 'warsaw', aliases: 'varsovia' },
    { id: 'Europe/Athens', region: 'europe', city: 'athens', aliases: 'atenas' },
    { id: 'Europe/Helsinki', region: 'europe', city: 'helsinki' },
    { id: 'Europe/Istanbul', region: 'europe', city: 'istanbul', aliases: 'estambul turquia turkey' },
    { id: 'Europe/Moscow', region: 'europe', city: 'moscow', aliases: 'moscu moex' },
    { id: 'Africa/Casablanca', region: 'middleEastAfrica', city: 'casablanca', aliases: 'marruecos morocco' },
    { id: 'Africa/Lagos', region: 'middleEastAfrica', city: 'lagos', aliases: 'nigeria' },
    { id: 'Africa/Johannesburg', region: 'middleEastAfrica', city: 'johannesburg', aliases: 'johannesburgo jse sudafrica south africa' },
    { id: 'Africa/Cairo', region: 'middleEastAfrica', city: 'cairo', aliases: 'el cairo egipto egypt' },
    { id: 'Africa/Nairobi', region: 'middleEastAfrica', city: 'nairobi', aliases: 'kenia kenya' },
    { id: 'Asia/Jerusalem', region: 'middleEastAfrica', city: 'telAviv', aliases: 'tel aviv jerusalen israel tase' },
    { id: 'Asia/Riyadh', region: 'middleEastAfrica', city: 'riyadh', aliases: 'riad arabia saudi tadawul' },
    { id: 'Asia/Qatar', region: 'middleEastAfrica', city: 'doha', aliases: 'doha' },
    { id: 'Asia/Dubai', region: 'middleEastAfrica', city: 'dubai', aliases: 'abu dhabi emiratos uae eau gst' },
    { id: 'Asia/Tehran', region: 'middleEastAfrica', city: 'tehran', aliases: 'teheran iran' },
    { id: 'Asia/Karachi', region: 'asia', city: 'karachi', aliases: 'pakistan' },
    { id: 'Asia/Kolkata', region: 'asia', city: 'mumbai', aliases: 'mumbai bombay calcuta calcutta delhi india nse bse ist' },
    { id: 'Asia/Dhaka', region: 'asia', city: 'dhaka', aliases: 'daca banglades bangladesh' },
    { id: 'Asia/Bangkok', region: 'asia', city: 'bangkok', aliases: 'tailandia thailand' },
    { id: 'Asia/Jakarta', region: 'asia', city: 'jakarta', aliases: 'yakarta indonesia' },
    { id: 'Asia/Ho_Chi_Minh', region: 'asia', city: 'hoChiMinh', aliases: 'saigon vietnam' },
    { id: 'Asia/Singapore', region: 'asia', city: 'singapore', aliases: 'singapur sgx' },
    { id: 'Asia/Hong_Kong', region: 'asia', city: 'hongKong', aliases: 'hkex' },
    { id: 'Asia/Shanghai', region: 'asia', city: 'shanghai', aliases: 'pekin beijing shenzhen china sse' },
    { id: 'Asia/Taipei', region: 'asia', city: 'taipei', aliases: 'taiwan' },
    { id: 'Asia/Manila', region: 'asia', city: 'manila', aliases: 'filipinas philippines' },
    { id: 'Asia/Seoul', region: 'asia', city: 'seoul', aliases: 'seul corea korea krx' },
    { id: 'Asia/Tokyo', region: 'asia', city: 'tokyo', aliases: 'tokio japon japan tse jst' },
    { id: 'Pacific/Honolulu', region: 'pacific', city: 'honolulu', aliases: 'hawai hawaii' },
    { id: 'Australia/Perth', region: 'pacific', city: 'perth' },
    { id: 'Australia/Adelaide', region: 'pacific', city: 'adelaide', aliases: 'adelaida' },
    { id: 'Australia/Brisbane', region: 'pacific', city: 'brisbane' },
    { id: 'Australia/Sydney', region: 'pacific', city: 'sydney', aliases: 'sidney melbourne asx' },
    { id: 'Pacific/Auckland', region: 'pacific', city: 'auckland', aliases: 'nueva zelanda new zealand nzx' },
];
const CITY_IDS: ReadonlySet<string> = new Set(CHART_TIMEZONE_CITIES.map((c) => c.id));
export function sanitizeChartTimezone(value: unknown): string {
    if (value === CHART_TZ_UTC)
        return CHART_TZ_UTC;
    return typeof value === 'string' && CITY_IDS.has(value) ? value : CHART_TZ_LOCAL;
}
const DAY_MS = 86400000;
const MAX_DAYS_CACHED = 50000;
interface ZoneState {
    fmt: Intl.DateTimeFormat;
    edges: Map<number, number>;
    splits: Map<number, number>;
    hitFrom: number;
    hitTo: number;
    hitOffset: number;
}
const zoneStates = new Map<string, ZoneState | null>();
const stats = { formatters: 0, measures: 0 };
function stateOf(zone: string): ZoneState | null {
    const known = zoneStates.get(zone);
    if (known !== undefined)
        return known;
    let st: ZoneState | null = null;
    try {
        const fmt = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', {
            timeZone: zone, hourCycle: 'h23',
            year: 'numeric', month: 'numeric', day: 'numeric',
            hour: 'numeric', minute: 'numeric', second: 'numeric',
        });
        stats.formatters++;
        st = { fmt, edges: new Map(), splits: new Map(), hitFrom: 0, hitTo: 0, hitOffset: 0 };
    }
    catch {
        st = null;
    }
    zoneStates.set(zone, st);
    return st;
}
function measureOffset(st: ZoneState, ts: number): number {
    stats.measures++;
    let y = 0, mo = 1, d = 1, h = 0, mi = 0, s = 0;
    for (const p of st.fmt.formatToParts(ts)) {
        switch (p.type) {
            case 'year':
                y = Number(p.value);
                break;
            case 'month':
                mo = Number(p.value);
                break;
            case 'day':
                d = Number(p.value);
                break;
            case 'hour':
                h = Number(p.value) % 24;
                break;
            case 'minute':
                mi = Number(p.value);
                break;
            case 'second':
                s = Number(p.value);
                break;
        }
    }
    return Date.UTC(y, mo - 1, d, h, mi, s) - Math.floor(ts / 1000) * 1000;
}
function edgeOffset(st: ZoneState, day: number): number {
    let off = st.edges.get(day);
    if (off === undefined) {
        if (st.edges.size >= MAX_DAYS_CACHED) {
            st.edges.clear();
            st.splits.clear();
        }
        off = measureOffset(st, day * DAY_MS);
        st.edges.set(day, off);
    }
    return off;
}
function findSplit(st: ZoneState, from: number, to: number, before: number): number {
    let lo = from;
    let hi = to;
    while (hi - lo > 1000) {
        const mid = Math.floor((lo + hi) / 2000) * 1000;
        if (measureOffset(st, mid) === before)
            lo = mid;
        else
            hi = mid;
    }
    return hi;
}
function lookupOffset(st: ZoneState, ts: number): number {
    const day = Math.floor(ts / DAY_MS);
    const from = day * DAY_MS;
    const to = from + DAY_MS;
    const a = edgeOffset(st, day);
    const b = edgeOffset(st, day + 1);
    if (a === b) {
        st.hitFrom = from;
        st.hitTo = to;
        st.hitOffset = a;
        return a;
    }
    let at = st.splits.get(day);
    if (at === undefined) {
        at = findSplit(st, from, to, a);
        st.splits.set(day, at);
    }
    if (ts < at) {
        st.hitFrom = from;
        st.hitTo = at;
        st.hitOffset = a;
        return a;
    }
    st.hitFrom = at;
    st.hitTo = to;
    st.hitOffset = b;
    return b;
}
function explicitOffsetMs(zone: string, ts: number): number | null {
    if (zone === CHART_TZ_LOCAL)
        return null;
    if (zone === CHART_TZ_UTC)
        return 0;
    const st = stateOf(zone);
    if (st === null)
        return null;
    if (ts >= st.hitFrom && ts < st.hitTo)
        return st.hitOffset;
    if (!Number.isFinite(ts) || Math.abs(ts) > 8.64e15 - 2 * DAY_MS)
        return null;
    return lookupOffset(st, ts);
}
export function isChartTimezoneSupported(zone: string): boolean {
    return zone === CHART_TZ_LOCAL || zone === CHART_TZ_UTC || stateOf(zone) !== null;
}
export function chartTimezoneOffsetMinutes(zone: string, ts: number): number {
    const off = explicitOffsetMs(zone, ts);
    if (off !== null)
        return Math.round(off / 60000);
    const local = 0 - new Date(ts).getTimezoneOffset();
    return Number.isFinite(local) ? local : 0;
}
export function formatUtcOffset(offsetMinutes: number): string {
    if (!Number.isFinite(offsetMinutes) || offsetMinutes === 0)
        return 'UTC';
    const abs = Math.abs(Math.round(offsetMinutes));
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return `UTC${offsetMinutes < 0 ? '-' : '+'}${h}${m === 0 ? '' : `:${pad2(m)}`}`;
}
const DATE_TIMEFRAMES: ReadonlySet<string> = new Set(TIMEFRAMES.filter((m) => !m.intraday).map((m) => m.id));
export function isChartDateTimeframe(tf: string | null | undefined): boolean {
    return typeof tf === 'string' && DATE_TIMEFRAMES.has(tf);
}
export function chartLabelZone(zone: string, tf: string | null | undefined): string {
    return isChartDateTimeframe(tf) ? CHART_TZ_LOCAL : zone;
}
export function selectChartLabelZone(state: {
    chartTimezone: string;
    timeframe: string;
}): string {
    return chartLabelZone(state.chartTimezone, state.timeframe);
}
export function intlTimeZoneOf(zone: string, tf?: string | null): string | undefined {
    const z = tf === undefined ? zone : chartLabelZone(zone, tf);
    if (z === CHART_TZ_LOCAL)
        return undefined;
    if (z === CHART_TZ_UTC)
        return CHART_TZ_UTC;
    return stateOf(z) === null ? undefined : z;
}
let chartDayGrid: 'ny17' | null = null;
export function setChartDayGrid(grid: string | null | undefined): void {
    chartDayGrid = grid === 'ny17' ? 'ny17' : null;
}
export function getChartDayGrid(): 'ny17' | null {
    return chartDayGrid;
}
export function tradingDayWall(ts: number, tf: string | null | undefined, grid: string | null | undefined): ChartWallClock | null {
    if (grid !== 'ny17' || !isChartDateTimeframe(tf))
        return null;
    const label = nyTradingPeriodLabel(ts, tf as string);
    if (!Number.isFinite(label))
        return null;
    const d = new Date(label);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate(), hour: 0, minute: 0, second: 0 };
}
export function tradingDayUtcMs(ts: number, tf: string | null | undefined, grid: string | null | undefined): number | null {
    const w = tradingDayWall(ts, tf, grid);
    return w ? Date.UTC(w.year, w.month, w.day) : null;
}
export function formatChartDate(ts: number, tf: string | null | undefined, locale: string, opts: Intl.DateTimeFormatOptions, timeZone: string | undefined, dayGrid: string | null = chartDayGrid): string {
    const day = tradingDayUtcMs(ts, tf, dayGrid);
    if (day !== null)
        return new Date(day).toLocaleDateString(locale, { ...opts, timeZone: CHART_TZ_UTC });
    return new Date(ts).toLocaleDateString(locale, { ...opts, timeZone });
}
export function chartTimezoneIntlStats(): {
    formatters: number;
    measures: number;
} {
    return { ...stats };
}
export function resetChartTimezoneCache(): void {
    zoneStates.clear();
    stats.formatters = 0;
    stats.measures = 0;
}
export interface ChartWallClock {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
}
export function chartWallClock(ts: number, zone: string = CHART_TZ_LOCAL): ChartWallClock {
    const off = explicitOffsetMs(zone, ts);
    if (off === null) {
        const d = new Date(ts);
        return { year: d.getFullYear(), month: d.getMonth(), day: d.getDate(), hour: d.getHours(), minute: d.getMinutes(), second: d.getSeconds() };
    }
    const d = new Date(ts + off);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds() };
}
const MO_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
function pad2(n: number): string {
    return n < 10 && n >= 0 ? `0${n}` : String(n);
}
export function formatChartAxisTime(ts: number, tf: string, zone: string = CHART_TZ_LOCAL, dayGrid: string | null = chartDayGrid): string {
    const w = tradingDayWall(ts, tf, dayGrid) ?? chartWallClock(ts, chartLabelZone(zone, tf));
    const mo = MO_NAMES[w.month];
    if (tf === '1M')
        return `${mo} ${w.year}`;
    const dd = pad2(w.day);
    if (tf === '1W' || tf === '1D')
        return `${mo} ${dd} ${w.year}`;
    const hm = `${pad2(w.hour)}:${pad2(w.minute)}`;
    if (isBrokerSecondsTimeframe(tf))
        return `${mo} ${dd} ${w.year} ${hm}:${pad2(w.second)}`;
    return `${mo} ${dd} ${w.year} ${hm}`;
}
export function chartYearOf(ts: number, zone: string = CHART_TZ_LOCAL, tf?: string | null, dayGrid: string | null = chartDayGrid): number {
    const td = tradingDayWall(ts, tf, dayGrid);
    if (td)
        return td.year;
    const off = explicitOffsetMs(tf === undefined ? zone : chartLabelZone(zone, tf), ts);
    return off === null ? new Date(ts).getFullYear() : new Date(ts + off).getUTCFullYear();
}
export function formatDataWindowTime(ts: number, zone: string = CHART_TZ_LOCAL, tf?: string | null, dayGrid: string | null = chartDayGrid): string {
    if (!ts)
        return '';
    const td = tradingDayWall(ts, tf, dayGrid);
    if (td)
        return tf === '1M' ? `${MO_NAMES[td.month]} ${td.year}` : `${MO_NAMES[td.month]} ${pad2(td.day)} ${td.year}`;
    const w = chartWallClock(ts, zone);
    return `${MO_NAMES[w.month]} ${pad2(w.day)} ${w.year} ${pad2(w.hour)}:${pad2(w.minute)}`;
}
export function formatDrawingTimeBadge(ts: number, zone: string = CHART_TZ_LOCAL): string {
    const w = chartWallClock(ts, zone);
    return `${w.month + 1}/${w.day} ${pad2(w.hour)}:${pad2(w.minute)}`;
}
export function formatChartHourMinute(ts: number, zone: string = CHART_TZ_LOCAL): string {
    const w = chartWallClock(ts, zone);
    return `${pad2(w.hour)}:${pad2(w.minute)}`;
}
export function formatChartClock(ts: number, zone: string = CHART_TZ_LOCAL): string {
    const w = chartWallClock(ts, zone);
    return `${pad2(w.hour)}:${pad2(w.minute)}:${pad2(w.second)}`;
}
export function toZonedDatetimeLocal(ms: number, zone: string = CHART_TZ_LOCAL): string {
    const w = chartWallClock(ms, zone);
    return `${w.year}-${pad2(w.month + 1)}-${pad2(w.day)}T${pad2(w.hour)}:${pad2(w.minute)}`;
}
const DATETIME_LOCAL_RE = /^(\d{4,6})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/;
export function parseZonedDatetimeLocal(value: string, zone: string = CHART_TZ_LOCAL): number | null {
    if (!value)
        return null;
    if (explicitOffsetMs(zone, 0) === null) {
        const t = new Date(value).getTime();
        return Number.isFinite(t) ? t : null;
    }
    const m = DATETIME_LOCAL_RE.exec(value);
    if (!m)
        return null;
    const sec = m[6] ? Number(m[6]) : 0;
    const wall = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), sec);
    const back = new Date(wall);
    if (!Number.isFinite(wall) || Number(m[1]) < 100 ||
        back.getUTCFullYear() !== Number(m[1]) || back.getUTCMonth() !== Number(m[2]) - 1 || back.getUTCDate() !== Number(m[3]) ||
        back.getUTCHours() !== Number(m[4]) || back.getUTCMinutes() !== Number(m[5]) || back.getUTCSeconds() !== sec)
        return null;
    const before = explicitOffsetMs(zone, wall - DAY_MS);
    const after = explicitOffsetMs(zone, wall + DAY_MS);
    if (before === null || after === null)
        return null;
    const early = wall - before;
    const late = wall - after;
    const earlyOk = explicitOffsetMs(zone, early) === before;
    const lateOk = explicitOffsetMs(zone, late) === after;
    if (earlyOk && lateOk)
        return Math.min(early, late);
    if (lateOk)
        return late;
    return early;
}
export interface ChartTimezoneRow {
    id: string;
    kind: 'local' | 'utc' | 'city';
    region: ChartTimezoneRegion | null;
    city: string | null;
    offsetMinutes: number;
    offsetLabel: string;
    search: string;
}
export function normalizeTimezoneSearch(text: string): string {
    return text
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[_/·().,]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}
function offsetSearch(label: string): string {
    const tail = label.slice(3);
    return tail === '' ? 'utc gmt +0 -0 utc+0 gmt+0' : `${label} gmt${tail} ${tail}`;
}
export function buildChartTimezoneRows(nowMs: number): ChartTimezoneRow[] {
    const row = (id: string, kind: ChartTimezoneRow['kind'], region: ChartTimezoneRegion | null, city: string | null, extra: string): ChartTimezoneRow => {
        const offsetMinutes = chartTimezoneOffsetMinutes(id, nowMs);
        const offsetLabel = formatUtcOffset(offsetMinutes);
        return { id, kind, region, city, offsetMinutes, offsetLabel, search: normalizeTimezoneSearch(`${extra} ${offsetSearch(offsetLabel)}`) };
    };
    const out: ChartTimezoneRow[] = [
        row(CHART_TZ_LOCAL, 'local', null, null, 'local auto automatica automatic'),
        row(CHART_TZ_UTC, 'utc', null, null, 'utc gmt zulu'),
    ];
    for (const region of CHART_TIMEZONE_REGIONS) {
        const rows = CHART_TIMEZONE_CITIES
            .filter((c) => c.region === region && isChartTimezoneSupported(c.id))
            .map((c, i) => ({ i, r: row(c.id, 'city', region, c.city, `${c.id} ${c.aliases ?? ''}`) }));
        rows.sort((x, y) => x.r.offsetMinutes - y.r.offsetMinutes || x.i - y.i);
        for (const { r } of rows)
            out.push(r);
    }
    return out;
}
export function filterChartTimezoneRows(rows: readonly ChartTimezoneRow[], labelOf: (row: ChartTimezoneRow) => string, query: string): ChartTimezoneRow[] {
    const words = normalizeTimezoneSearch(query).split(' ').filter(Boolean);
    if (words.length === 0)
        return rows.slice();
    return rows.filter((r) => {
        const hay = `${normalizeTimezoneSearch(labelOf(r))} ${r.search}`;
        return words.every((w) => hay.includes(w));
    });
}
export const CHART_CLOCK_FULL_MIN_WIDTH = 600;
export type ChartClockMode = 'full' | 'compact';
export const CHART_CLOCK_ALWAYS_COMPACT = process.env.NEXT_PUBLIC_CHART_CLOCK_COMPACT === 'true';
export function chartClockMode(chartWidth: number, alwaysCompact: boolean = CHART_CLOCK_ALWAYS_COMPACT): ChartClockMode {
    if (alwaysCompact)
        return 'compact';
    return chartWidth >= CHART_CLOCK_FULL_MIN_WIDTH ? 'full' : 'compact';
}
export const CHART_TZ_MENU_WIDTH = 320;
export const CHART_TZ_MENU_MAX_HEIGHT = 460;
const MENU_GAP = 6;
const MENU_EDGE = 8;
export interface ChartTimezoneMenuPlacement {
    right: number;
    bottom?: number;
    top?: number;
    maxHeight: number;
}
export function chartTimezoneMenuPlacement(button: {
    top: number;
    bottom: number;
    right: number;
}, viewport: {
    width: number;
    height: number;
}): ChartTimezoneMenuPlacement {
    const right = Math.max(MENU_EDGE, viewport.width - button.right);
    const above = button.top - MENU_GAP - MENU_EDGE;
    const below = viewport.height - button.bottom - MENU_GAP - MENU_EDGE;
    if (above >= 220 || above >= below) {
        return { right, bottom: viewport.height - button.top + MENU_GAP, maxHeight: Math.max(120, Math.min(CHART_TZ_MENU_MAX_HEIGHT, above)) };
    }
    return { right, top: button.bottom + MENU_GAP, maxHeight: Math.max(120, Math.min(CHART_TZ_MENU_MAX_HEIGHT, below)) };
}
