import { CRYPTO_SYMBOL_IDS, TIMEFRAME_IDS, BROKER_SECONDS_TIMEFRAME_IDS, TF_MS } from '@tp/types';
import { INITIAL_CANDLE_LIMIT } from '@/lib/candleLimits';
import { BINANCE_SPOT_REST_ORIGIN, BINANCE_SPOT_WS_ORIGIN } from '@/lib/binanceEndpoints';
export const CHART_BOOT_GLOBAL = '__tradingproofChartBoot';
export const START_MARK_KEY_FOR_BOOT = 'tradingproof_start_v1';
export const PRELOAD_MAX_AGE_MS = 20000;
const PRELOAD_TIMEOUT_MS = 10000;
export interface ChartBoot {
    v: 1;
    key: string;
    limit: number;
    t0: number;
    t1?: number;
    url: string | null;
    done: boolean;
    json: unknown;
    promise: Promise<unknown | null> | null;
    abort: () => void;
    cached: Promise<unknown | null> | null;
    cacheDone: boolean;
    cache: unknown;
}
export interface ChartBootScriptOptions {
    preload: boolean;
    cache: boolean;
    startScreen?: boolean;
}
export function chartBootScript(o: ChartBootScriptOptions): string {
    if (!o.preload && !o.cache)
        return '';
    const limits: Record<string, number> = {};
    for (const tf of TIMEFRAME_IDS)
        limits[tf] = INITIAL_CANDLE_LIMIT[tf];
    const C = JSON.stringify(CRYPTO_SYMBOL_IDS);
    const T = JSON.stringify(TIMEFRAME_IDS);
    const S = JSON.stringify(BROKER_SECONDS_TIMEFRAME_IDS);
    const L = JSON.stringify(limits);
    const ss = o.startScreen === true;
    return [
        '(function(w){try{',
        `if(w.${CHART_BOOT_GLOBAL})return;`,
        `var C=${C},T=${T},S=${S},L=${L},sym='btcusdt',tf='1h',st,q,a,b,i,lo,m${ss ? ',k=0' : ''};`,
        "try{st=JSON.parse(w.localStorage.getItem('tpopen_chart_store')||'null');st=st&&st.state;",
        `if(st){if(typeof st.symbol==='string'&&st.symbol)${ss ? '{sym=st.symbol;k=1}' : 'sym=st.symbol'};if(typeof st.timeframe==='string'&&st.timeframe)tf=st.timeframe}}catch(e){${ss ? 'k=1' : ''}}`,
        ss
            ? `try{if(w.localStorage.getItem('${START_MARK_KEY_FOR_BOOT}'))k=1}catch(e){k=1}try{if(String(w.name||'').indexOf('tpopen_sync_')===0)k=1}catch(e){}`
            : '',
        "if(S.indexOf(tf)>=0)tf='1m';",
        "try{q=new w.URLSearchParams(w.location.search);a=q.get('symbol');b=q.get('tf');",
        ss ? "if(q.get('start')==='1')return;if(q.get('syncRole')==='secondary')k=1;" : '',
        ss
            ? 'if(a){a=a.trim().toUpperCase();if(C.indexOf(a)>=0){sym=a.toLowerCase();k=1}else if(a)return}'
            : 'if(a){a=a.trim().toUpperCase();if(C.indexOf(a)>=0)sym=a.toLowerCase();else if(a)return}',
        "if(b){b=b.trim();if(T.indexOf(b)<0){lo=b.toLowerCase();m=null;for(i=0;i<T.length;i++){if(T[i]!=='1M'&&T[i].toLowerCase()===lo){m=T[i];break}}",
        "if(!m&&(lo==='1mo'||lo==='mo'||lo==='1month'||lo==='month'||lo==='mn'))m='1M';b=m}if(b)tf=b}}catch(e){}",
        ss ? 'if(!k)return;' : '',
        'if(C.indexOf(sym.toUpperCase())<0||!L[tf])return;',
        "var key=sym.toLowerCase()+':'+tf,now=function(){try{return w.performance.now()}catch(e){return 0}},",
        `B=w.${CHART_BOOT_GLOBAL}={v:1,key:key,limit:L[tf],t0:now(),url:null,done:false,json:null,promise:null,abort:function(){},cached:null,cacheDone:false,cache:null};`,
        o.preload
            ? [
                "if(w.fetch){var ac=w.AbortController?new w.AbortController():null,u='/api/candles?symbol='+sym+'&timeframe='+tf+'&limit='+L[tf];",
                'B.url=u;B.abort=function(){try{ac&&ac.abort()}catch(e){}};',
                'B.promise=w.fetch(u,ac?{signal:ac.signal}:void 0).then(function(r){if(!r.ok)throw 0;return r.json()})',
                '.then(function(j){B.json=j;B.done=true;B.t1=now();return j},function(){B.done=true;B.t1=now();return null});',
                `w.setTimeout(function(){if(!B.done)B.abort()},${PRELOAD_TIMEOUT_MS})}`,
            ].join('')
            : '',
        o.cache
            ? [
                'if(w.indexedDB&&w.Promise){B.cached=new w.Promise(function(res){var fin=function(v){B.cache=v||null;B.cacheDone=true;res(B.cache)};try{',
                "var o=w.indexedDB.open('tradingproof_chart_cache');",
                'o.onupgradeneeded=function(){try{o.transaction.abort()}catch(e){}};',
                'o.onerror=function(ev){try{ev.preventDefault()}catch(e){}fin(null)};o.onblocked=function(){fin(null)};',
                "o.onsuccess=function(){var d=o.result;try{var g=d.transaction('series').objectStore('series').get(key);",
                'g.onsuccess=function(){fin(g.result);try{d.close()}catch(e){}};g.onerror=function(ev){try{ev.preventDefault()}catch(e){}fin(null);try{d.close()}catch(e){}}',
                '}catch(e){fin(null);try{d.close()}catch(x){}}}',
                '}catch(e){fin(null)}})}',
            ].join('')
            : '',
        '}catch(e){}})(window);',
    ].join('');
}
export type ChartBootHeadItem = {
    tag: 'link';
    key: string;
    rel: 'preconnect' | 'dns-prefetch';
    href: string;
    crossOrigin?: 'anonymous';
} | {
    tag: 'script';
    key: string;
    html: string;
};
export interface ChartBootHeadOptions extends ChartBootScriptOptions {
    backendOrigin: string | null;
}
export function chartBootHead(o: ChartBootHeadOptions): ChartBootHeadItem[] {
    const items: ChartBootHeadItem[] = [];
    if (o.preload) {
        if (o.backendOrigin)
            items.push({ tag: 'link', key: 'pc-backend', rel: 'preconnect', href: o.backendOrigin });
        items.push({ tag: 'link', key: 'pc-binance', rel: 'preconnect', href: BINANCE_SPOT_REST_ORIGIN, crossOrigin: 'anonymous' });
        items.push({ tag: 'link', key: 'dns-binance', rel: 'dns-prefetch', href: BINANCE_SPOT_WS_ORIGIN });
    }
    const html = chartBootScript(o.startScreen === true
        ? { preload: o.preload, cache: o.cache, startScreen: true }
        : { preload: o.preload, cache: o.cache });
    if (html)
        items.push({ tag: 'script', key: 'boot', html });
    return items;
}
function readBoot(): (ChartBoot & {
    taken?: boolean;
}) | null {
    try {
        const b = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>)[CHART_BOOT_GLOBAL] : null;
        return b && typeof b === 'object' ? (b as ChartBoot & {
            taken?: boolean;
        }) : null;
    }
    catch {
        return null;
    }
}
const nowMs = (): number => {
    try {
        return performance.now();
    }
    catch {
        return 0;
    }
};
function drop(boot: ChartBoot & {
    taken?: boolean;
}, abort: boolean): void {
    boot.taken = true;
    if (abort && !boot.done) {
        try {
            boot.abort();
        }
        catch { }
    }
    boot.promise = null;
    boot.json = null;
}
const DAY_MS = 86400000;
export function preloadCrossedClose(timeframe: string, startedAt: number, now: number, wallNow: number): boolean {
    const tfMs = (TF_MS as Record<string, number>)[timeframe];
    if (!(tfMs > 0))
        return false;
    const step = Math.min(tfMs, DAY_MS);
    const startedWall = wallNow - Math.max(0, now - startedAt);
    return Math.floor(startedWall / step) !== Math.floor(wallNow / step);
}
export function takeCandlesPreload(symbol: string, timeframe: string, limit: number, now: number = nowMs(), wallNow: number = Date.now()): {
    json: Promise<unknown | null>;
    startedAt: number;
} | null {
    const boot = readBoot();
    if (!boot || boot.taken || !boot.promise)
        return null;
    if (boot.key !== `${String(symbol).toLowerCase()}:${timeframe}` || boot.limit !== limit)
        return null;
    if (boot.done && typeof boot.t1 === 'number' && now - boot.t1 > PRELOAD_MAX_AGE_MS) {
        drop(boot, false);
        return null;
    }
    const startedAt = typeof boot.t0 === 'number' ? boot.t0 : now;
    if (preloadCrossedClose(timeframe, startedAt, now, wallNow)) {
        drop(boot, true);
        return null;
    }
    const json = boot.promise;
    drop(boot, false);
    return { json, startedAt };
}
export function releaseCandlesPreload(series: string): void {
    const boot = readBoot();
    if (!boot || boot.taken || !boot.promise)
        return;
    if (boot.key !== series)
        drop(boot, true);
}
export function candlesPreloadReady(series: string, now: number = nowMs(), wallNow: number = Date.now()): boolean {
    const boot = readBoot();
    if (!boot || boot.taken || !boot.promise || boot.key !== series)
        return false;
    if (!boot.done || boot.json == null)
        return false;
    if (typeof boot.t1 === 'number' && now - boot.t1 > PRELOAD_MAX_AGE_MS)
        return false;
    const timeframe = series.slice(series.indexOf(':') + 1);
    return !preloadCrossedClose(timeframe, typeof boot.t0 === 'number' ? boot.t0 : now, now, wallNow);
}
