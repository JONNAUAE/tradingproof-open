'use client';
import { useState } from 'react';
import { baseAssetOf, coinMetaFor, hasCoinLogo, coinLogoSrc } from '@/lib/coinMeta';
import { openImageFor } from '@/open/labels';
function lum(hex: string): number {
    const c = hex.replace('#', '');
    if (c.length < 6)
        return 0.5;
    const r = parseInt(c.slice(0, 2), 16) / 255;
    const g = parseInt(c.slice(2, 4), 16) / 255;
    const b = parseInt(c.slice(4, 6), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function OpenCoinImage({ src, size, symbol }: {
    src: string;
    size: number;
    symbol: string;
}) {
    const [failed, setFailed] = useState(false);
    if (failed)
        return <CoinBadge symbol={symbol} size={size}/>;
    return (<span aria-hidden style={{ display: 'inline-flex', width: size, height: size, borderRadius: '50%', overflow: 'hidden', flexShrink: 0 }}>
      <img src={src} alt="" width={size} height={size} style={{ display: 'block', width: size, height: size, objectFit: 'cover' }} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)}/>
    </span>);
}
export function CoinIcon({ symbol, size = 18 }: {
    symbol: string;
    size?: number;
}) {
    const openSrc = openImageFor(symbol);
    if (openSrc)
        return <OpenCoinImage key={openSrc} src={openSrc} size={size} symbol={symbol}/>;
    if (hasCoinLogo(symbol)) {
        return (<span aria-hidden style={{
                display: 'inline-flex', width: size, height: size, borderRadius: '50%',
                overflow: 'hidden', flexShrink: 0,
            }}>
        <img src={coinLogoSrc(symbol)} alt="" width={size} height={size} style={{ display: 'block', width: size, height: size }} loading="lazy" decoding="async"/>
      </span>);
    }
    return <CoinBadge symbol={symbol} size={size}/>;
}
function CoinBadge({ symbol, size }: {
    symbol: string;
    size: number;
}) {
    const base = baseAssetOf(symbol);
    const meta = coinMetaFor(symbol);
    const grad = meta.color === 'grad';
    const bg = grad ? 'linear-gradient(135deg,#9945FF,#14F195)' : meta.color;
    const fg = grad ? '#fff' : lum(meta.color) > 0.6 ? '#181818' : '#fff';
    const label = meta.glyph ?? base.slice(0, 4);
    const isGlyph = !!meta.glyph;
    const fontSize = isGlyph
        ? Math.round(size * 0.6)
        : Math.round(size * (label.length >= 4 ? 0.30 : label.length === 3 ? 0.36 : 0.44));
    return (<span aria-hidden style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: size, height: size, borderRadius: '50%', flexShrink: 0,
            background: bg, color: fg, fontWeight: 800, fontSize,
            letterSpacing: label.length >= 4 ? '-0.03em' : 0, lineHeight: 1,
            userSelect: 'none',
        }}>
      {label}
    </span>);
}
