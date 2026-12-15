'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — TradingProof Pro teaser (dock tab «Pro»).
// Six Pro features, each over a stylized preview of what it looks like
// (drawn with the theme tokens, then really blurred), a lock and a CTA to
// tradingproof.ai. Previews are decorative SVG: no data, no screenshots.
// Copy rules: charting / analysis software, no profit promises.
// ═══════════════════════════════════════════════════════════════════
import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { ArrowUpRight, Lock } from 'lucide-react'
import { BASE_CSS, INK, TRADINGPROOF_APP_URL } from './ui'

const CSS = `${BASE_CSS}
.tpo-pt{display:flex;flex-direction:column;gap:12px;color:var(--nx-text-primary);font-size:13px}
.tpo-pt-top{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}
.tpo-pt-top h3{margin:0 0 2px;font-size:14px;font-weight:650}
.tpo-pt-top p{margin:0;font-size:12.5px;color:var(--nx-text-secondary)}
.tpo-pt-main{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border-radius:9px;font-size:12.5px;font-weight:650;color:#fff;
  background:var(--nx-accent-fill);white-space:nowrap}
.tpo-pt-main:hover{background:var(--nx-accent-fill-hover)}
.tpo-pt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
.tpo-pt-card{display:flex;flex-direction:column;border-radius:12px;overflow:hidden;background:var(--nx-glass-bg);border:1px solid var(--nx-glass-border);
  transition:border-color var(--nx-dur-fast) var(--nx-ease-out),translate var(--nx-dur-fast) var(--nx-ease-out)}
.tpo-pt-card:hover{border-color:color-mix(in srgb,var(--nx-accent-blue) 55%,transparent);translate:0 -1px}
.tpo-pt-prev{position:relative;height:92px;overflow:hidden;background:color-mix(in srgb,var(--nx-bg-primary) 60%,transparent);border-bottom:1px solid var(--nx-glass-border)}
.tpo-pt-prev > svg.tpo-pt-svg{position:absolute;inset:0;width:100%;height:100%;filter:blur(3.5px) saturate(115%);transform:scale(1.08)}
.tpo-pt-lock{position:absolute;left:50%;top:50%;translate:-50% -50%;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;
  color:var(--nx-text-primary);background:color-mix(in srgb,var(--nx-bg-primary) 70%,transparent);border:1px solid var(--nx-glass-border);box-shadow:var(--nx-glass-shadow)}
.tpo-pt-txt{display:flex;flex-direction:column;gap:4px;padding:10px 12px 12px;flex:1}
.tpo-pt-txt strong{font-size:13px;font-weight:650}
.tpo-pt-txt span{font-size:12px;line-height:1.45;color:var(--nx-text-secondary)}
.tpo-pt-txt .tpo-pt-cta{display:inline-flex;align-items:center;gap:4px;margin-top:auto;padding-top:6px;font-size:12px;font-weight:650;color:${INK.violet}}
.tpo-pt-legal{font-size:11px;color:var(--nx-text-muted)}
.tpo-pt-svg .bull{fill:var(--nx-accent-green)}.tpo-pt-svg .bear{fill:var(--nx-accent-red)}
.tpo-pt-svg .wick{stroke:var(--nx-text-muted);stroke-width:1}
.tpo-pt-svg .vio{fill:var(--nx-accent-blue)}.tpo-pt-svg .vio-s{stroke:var(--nx-accent-blue);fill:none;stroke-width:2.2}
.tpo-pt-svg .grid{stroke:var(--nx-glass-border);stroke-width:1}
.tpo-pt-svg .glass{fill:var(--nx-glass-bg-strong);stroke:var(--nx-glass-border)}
.tpo-pt-svg .line{fill:var(--nx-text-secondary);opacity:.55}
.tpo-pt-svg .amber-s{stroke:var(--nx-accent-yellow);stroke-width:1.6;stroke-dasharray:5 4;fill:none}
.tpo-pt-svg .amber{fill:var(--nx-accent-yellow)}
.tpo-pt-svg .green-s{stroke:var(--nx-accent-green);stroke-width:1.6;stroke-dasharray:5 4;fill:none}
.tpo-pt-svg .red-s{stroke:var(--nx-accent-red);stroke-width:1.6;stroke-dasharray:5 4;fill:none}
.tpo-pt-svg .txt{fill:var(--nx-text-primary);font:700 10px var(--font-mono)}
.tpo-pt-svg .heat{fill:var(--nx-accent-blue)}
@media (max-width:600px){
  .tpo-pt-grid{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:78%;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:4px;
    overscroll-behavior-x:contain;scrollbar-width:none}
  .tpo-pt-grid::-webkit-scrollbar{display:none}
  .tpo-pt-card{scroll-snap-align:start}
  .tpo-pt-main{width:100%;justify-content:center}
}
@media (prefers-reduced-motion:reduce){.tpo-pt-card{transition:none}.tpo-pt-card:hover{translate:none}}
`

// Fixed OHLC path shared by the previews (stylized, not market data).
const CANDLES: ReadonlyArray<readonly [number, number, number, number]> = [
  [60, 52, 64, 49], [52, 55, 58, 47], [55, 46, 57, 43], [46, 49, 52, 42], [49, 41, 50, 37], [41, 44, 47, 38],
  [44, 38, 46, 34], [38, 42, 44, 35], [42, 35, 43, 31], [35, 39, 41, 33], [39, 33, 40, 29], [33, 36, 38, 30],
]

function Candles({ x0, step, w, dy = 0, scale = 1 }: { x0: number; step: number; w: number; dy?: number; scale?: number }) {
  return (
    <g>
      {CANDLES.map(([o, c, h, l], i) => {
        const x = x0 + i * step
        const y = (v: number) => dy + v * scale
        const bull = c < o // y grows downwards: a lower y is a higher price
        return (
          <g key={i}>
            <line className="wick" x1={x + w / 2} x2={x + w / 2} y1={y(l)} y2={y(h)} />
            <rect className={bull ? 'bull' : 'bear'} x={x} y={y(Math.min(o, c))} width={w} height={Math.max(2, Math.abs(c - o) * scale)} rx={1} />
          </g>
        )
      })}
    </g>
  )
}

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg className="tpo-pt-svg" viewBox="0 0 220 92" preserveAspectRatio="xMidYMid slice" aria-hidden focusable="false">
      {children}
    </svg>
  )
}

const PREVIEWS: Record<FeatureId, () => ReactNode> = {
  proof: () => (
    <Svg>
      <Candles x0={8} step={9} w={5} dy={-6} />
      <rect className="vio" x={116} y={10} width={96} height={20} rx={9} opacity={0.85} />
      <rect className="glass" x={104} y={36} width={108} height={44} rx={10} />
      <rect className="line" x={114} y={46} width={82} height={5} rx={2.5} />
      <rect className="line" x={114} y={56} width={64} height={5} rx={2.5} />
      <rect className="line" x={114} y={66} width={74} height={5} rx={2.5} />
    </Svg>
  ),
  backtest: () => (
    <Svg>
      {[22, 44, 66].map((y) => <line key={y} className="grid" x1={0} x2={220} y1={y} y2={y} />)}
      <polyline className="vio-s" points="8,70 30,64 48,68 70,52 92,58 112,44 134,50 156,36 178,42 200,30 214,34" />
      <rect className="glass" x={10} y={8} width={30} height={14} rx={4} />
      <rect className="glass" x={44} y={8} width={30} height={14} rx={4} />
      <rect className="vio" x={78} y={8} width={30} height={14} rx={4} />
      <rect className="bull" x={68} y={48} width={5} height={5} rx={2.5} />
      <rect className="bear" x={130} y={46} width={5} height={5} rx={2.5} />
      <rect className="bull" x={176} y={38} width={5} height={5} rx={2.5} />
    </Svg>
  ),
  alerts: () => (
    <Svg>
      <Candles x0={10} step={14} w={7} dy={0} />
      <line className="amber-s" x1={0} x2={220} y1={30} y2={30} />
      <circle className="amber" cx={196} cy={30} r={9} />
      <rect className="glass" x={118} y={50} width={92} height={30} rx={8} />
      <rect className="line" x={128} y={58} width={60} height={5} rx={2.5} />
      <rect className="line" x={128} y={68} width={40} height={5} rx={2.5} />
    </Svg>
  ),
  bookmap: () => (
    <Svg>
      {Array.from({ length: 22 * 9 }, (_, k) => {
        const col = k % 22
        const row = Math.floor(k / 22)
        const v = (Math.sin(col * 1.7 + row * 2.3) + Math.cos(row * 3.1 - col * 0.6) + 2) / 4
        const band = row === 2 || row === 6 ? 0.35 : 0
        return <rect key={k} className="heat" x={col * 10} y={row * 10.2} width={10} height={10.2} opacity={Math.min(0.85, v * 0.45 + band)} />
      })}
      <Candles x0={20} step={15} w={6} dy={-4} />
    </Svg>
  ),
  journal: () => (
    <Svg>
      {[10, 30, 50, 70].map((y, i) => (
        <g key={y}>
          <circle className={i === 2 ? 'bear' : 'bull'} cx={14} cy={y + 6} r={4} />
          <rect className="line" x={26} y={y + 1} width={70} height={5} rx={2.5} />
          <rect className="line" x={26} y={y + 9} width={44} height={4} rx={2} opacity={0.4} />
        </g>
      ))}
      <rect className="glass" x={118} y={10} width={94} height={70} rx={8} />
      <Candles x0={126} step={7} w={4} dy={6} scale={0.95} />
    </Svg>
  ),
  mt5: () => (
    <Svg>
      <rect className="glass" x={8} y={26} width={46} height={40} rx={8} />
      <text className="txt" x={31} y={50} textAnchor="middle">MT5</text>
      <line className="grid" x1={56} x2={86} y1={46} y2={46} strokeWidth={2} />
      <circle className="vio" cx={71} cy={46} r={3.5} />
      <Candles x0={96} step={10} w={5} dy={-4} />
      <line className="vio-s" x1={90} x2={220} y1={44} y2={44} />
      <line className="green-s" x1={90} x2={220} y1={24} y2={24} />
      <line className="red-s" x1={90} x2={220} y1={64} y2={64} />
    </Svg>
  ),
}

type FeatureId = 'proof' | 'backtest' | 'alerts' | 'bookmap' | 'journal' | 'mt5'
const FEATURES: readonly FeatureId[] = ['proof', 'backtest', 'alerts', 'bookmap', 'journal', 'mt5']

export interface ProTeaserProps {
  /** Override the CTA link (defaults to tradingproof.ai with the app UTM). */
  href?: string
}

export function ProTeaser({ href = TRADINGPROOF_APP_URL }: ProTeaserProps) {
  const t = useTranslations('openShell.pro')
  return (
    <div className="tpo-pt">
      <style>{CSS}</style>
      <div className="tpo-pt-top">
        <div>
          <h3>{t('title')}</h3>
          <p>{t('subtitle')}</p>
        </div>
        <a className="tpo-pt-main tpo-link" href={href} target="_blank" rel="noopener">
          {t('cta')}
          <ArrowUpRight size={15} aria-hidden />
        </a>
      </div>
      <ul className="tpo-pt-grid" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {FEATURES.map((id) => {
          const title = t(`${id}Title`)
          return (
            <li key={id} style={{ display: 'flex' }}>
              <a className="tpo-pt-card tpo-link" style={{ flex: 1 }} href={href} target="_blank" rel="noopener" aria-label={t('ctaLabel', { feature: title })}>
                <span className="tpo-pt-prev">
                  {PREVIEWS[id]()}
                  <span className="tpo-pt-lock" title={t('locked')}>
                    <Lock size={15} aria-hidden />
                  </span>
                </span>
                <span className="tpo-pt-txt">
                  <strong>{title}</strong>
                  <span>{t(`${id}Body`)}</span>
                  <span className="tpo-pt-cta">
                    {t('cta')}
                    <ArrowUpRight size={13} aria-hidden />
                  </span>
                </span>
              </a>
            </li>
          )
        })}
      </ul>
      <p className="tpo-pt-legal">{t('disclaimer')}</p>
    </div>
  )
}

export default ProTeaser
