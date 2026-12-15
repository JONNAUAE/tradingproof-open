'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useUser } from '@clerk/nextjs';
import { useTranslations } from 'next-intl';
import { useChartStore } from '@/stores/chartStore';
import { cssVars, radius } from '@/lib/designTokens';
import { TimeframeSettingsSection } from '@/components/timeframes/TimeframeSettingsSection';
import { priceScaleModeOf, scaleFlagsFor } from '@/lib/percentPriceScale';
type Tab = 'symbol' | 'status' | 'scales' | 'canvas';
const TABS: readonly Tab[] = ['symbol', 'status', 'scales', 'canvas'];
export function ChartSettingsPanel() {
    const { chartSettingsOpen, setChartSettingsOpen, bullColor, setBullColor, bearColor, setBearColor, pricePrecision, setPricePrecision, showGrid, setShowGrid, showVolume, setShowVolume, showCountdown, setShowCountdown, showLastPriceLine, setShowLastPriceLine, showBidAsk, setShowBidAsk, showStatusOHLCV, setShowStatusOHLCV, showIndicatorValues, setShowIndicatorValues, showAlertMarkers, setShowAlertMarkers, wheelMode, setWheelMode, logScale, setLogScale, percentScale, setPercentScale, } = useChartStore();
    const [tab, setTab] = useState<Tab>('symbol');
    const { user } = useUser();
    const t = useTranslations('common');
    const agentGate = false;
    useEffect(() => {
        if (!chartSettingsOpen)
            return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape')
            setChartSettingsOpen(false); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [chartSettingsOpen, setChartSettingsOpen]);
    if (!chartSettingsOpen)
        return null;
    return (<div onClick={() => setChartSettingsOpen(false)} style={{
            position: 'fixed', inset: 0, zIndex: 9000,
            background: 'rgba(0,0,0,0.55)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: 'inherit',
        }}>
      <div onClick={(e) => e.stopPropagation()} className="nx-glass-panel" style={{
            width: 480,
            maxWidth: '94vw',
            borderRadius: 12,
            color: cssVars.text,
            overflow: 'hidden',
        }}>
        
        <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: `1px solid ${cssVars.border}`,
        }}>
          <strong style={{ fontSize: 13 }}>{t('chart.settingsPanel.title')}</strong>
          <button onClick={() => setChartSettingsOpen(false)} aria-label={t('chart.settingsPanel.close')} style={{ background: 'transparent', border: 'none', color: cssVars.textSec, cursor: 'pointer', fontSize: 18, lineHeight: 1 }}>×</button>
        </div>

        
        <div style={{ display: 'flex', borderBottom: `1px solid ${cssVars.border}` }}>
          {TABS.map(id => {
            const active = tab === id;
            return (<button key={id} onClick={() => setTab(id)} style={{
                    flex: 1,
                    padding: '10px 0',
                    background: active ? cssVars.bg : 'transparent',
                    border: 'none',
                    borderBottom: active ? `2px solid ${cssVars.blue}` : '2px solid transparent',
                    color: active ? cssVars.blue : cssVars.textSec,
                    cursor: 'pointer',
                    fontSize: 12,
                    fontFamily: 'inherit',
                    fontWeight: 600,
                }}>
                {t(`chart.settingsPanel.tabs.${id}`)}
              </button>);
        })}
        </div>

        
        <div style={{ padding: 18, minHeight: 220 }}>
          {tab === 'symbol' && (<>
              <Section title={t('chart.settingsPanel.body')}>
                <Row label={t('chart.settingsPanel.bullColor')}>
                  <ColorPicker value={bullColor} onChange={setBullColor}/>
                </Row>
                <Row label={t('chart.settingsPanel.bearColor')}>
                  <ColorPicker value={bearColor} onChange={setBearColor}/>
                </Row>
              </Section>

              <Section title={t('chart.settingsPanel.precision')}>
                <Row label={t('chart.settingsPanel.priceDecimals')}>
                  <select value={pricePrecision} onChange={(e) => setPricePrecision(parseInt(e.target.value))} style={selectStyle}>
                    <option value={-1}>{t('chart.settingsPanel.auto')}</option>
                    <option value={0}>0</option>
                    <option value={1}>1</option>
                    <option value={2}>2</option>
                    <option value={3}>3</option>
                    <option value={4}>4</option>
                    <option value={5}>5</option>
                  </select>
                </Row>
              </Section>

              
              <Section title={t('chart.tf.title')}>
                <TimeframeSettingsSection />
              </Section>
            </>)}

          {tab === 'status' && (<>
              <Section title={t('chart.settingsPanel.header')}>
                <Row label={t('chart.settingsPanel.showOhlcv')}>
                  <Toggle checked={showStatusOHLCV} onChange={setShowStatusOHLCV}/>
                </Row>
                <Row label={t('chart.settingsPanel.showIndicatorValues')}>
                  <Toggle checked={showIndicatorValues} onChange={setShowIndicatorValues}/>
                </Row>
              </Section>
              <p style={{ color: cssVars.textMuted, fontSize: 10, marginTop: -4 }}>
                {t('chart.settingsPanel.headerHint')}
              </p>
            </>)}

          
          {tab === 'scales' && (<Section title={t('chart.priceScale.title')}>
              <div role="radiogroup" aria-label={t('chart.priceScale.title')} data-nx-price-scale-mode style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                {(['linear', 'log', 'percent'] as const).map((mode) => {
                const current = priceScaleModeOf({ logScale, percentScale });
                return (<label key={mode} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: cssVars.textSec, cursor: 'pointer' }}>
                      <input type="radio" name="nx-price-scale-mode" value={mode} checked={current === mode} onChange={() => {
                        const f = scaleFlagsFor(mode);
                        if (f.percentScale)
                            setPercentScale(true);
                        else {
                            setPercentScale(false);
                            setLogScale(f.logScale);
                        }
                    }}/>
                      {t(`chart.priceScale.${mode}`)}
                    </label>);
            })}
              </div>
              <p style={{ color: cssVars.textMuted, fontSize: 10, margin: 0 }}>{t('chart.priceScale.hint')}</p>
            </Section>)}

          {tab === 'scales' && (<Section title={t('chart.settingsPanel.panes')}>
              <Row label={t('chart.settingsPanel.volume')}>
                <Toggle checked={showVolume} onChange={setShowVolume}/>
              </Row>
            </Section>)}

          {tab === 'scales' && (<Section title={t('chart.settingsPanel.priceLabels')}>
              <Row label={t('chart.settingsPanel.countdown')}>
                <Toggle checked={showCountdown} onChange={setShowCountdown}/>
              </Row>
              <Row label={t('chart.settingsPanel.lastPriceLine')}>
                <Toggle checked={showLastPriceLine} onChange={setShowLastPriceLine}/>
              </Row>
              <Row label={t('chart.settingsPanel.bidAsk')}>
                <Toggle checked={showBidAsk} onChange={setShowBidAsk}/>
              </Row>
            </Section>)}

          {tab === 'scales' && (<Section title={t('chart.settingsPanel.mouseWheel')}>
              
              <Row label={t('chart.settingsPanel.wheelAction')}>
                <div style={{ display: 'flex', gap: 14 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: cssVars.textSec, cursor: 'pointer' }}>
                    <input type="radio" name="nx-wheel-mode" checked={wheelMode !== 'scroll'} onChange={() => setWheelMode('zoom')}/>
                    {t('chart.settingsPanel.zoom')}
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: cssVars.textSec, cursor: 'pointer' }}>
                    <input type="radio" name="nx-wheel-mode" checked={wheelMode === 'scroll'} onChange={() => setWheelMode('scroll')}/>
                    {t('chart.settingsPanel.scroll')}
                  </label>
                </div>
              </Row>
            </Section>)}

          {tab === 'canvas' && (<Section title={t('chart.settingsPanel.grid')}>
              <Row label={t('chart.settingsPanel.showGrid')}>
                <Toggle checked={showGrid} onChange={setShowGrid}/>
              </Row>
            </Section>)}

          
          {tab === 'canvas' && (<Section title={t('chart.alertMarkers.section')}>
              <Row label={t('chart.alertMarkers.toggle')}>
                <Toggle checked={showAlertMarkers !== false} onChange={setShowAlertMarkers}/>
              </Row>
            </Section>)}

          
          {agentGate && (<div style={{ borderTop: `1px solid ${cssVars.border}`, paddingTop: 14, marginTop: 4 }}>
              <Section title={t('agent.tab')}>
                <Row label={t('agent.gatewayRow')}>
                  <Link href="/settings?tab=agent" onClick={() => setChartSettingsOpen(false)} style={{
                display: 'inline-flex', alignItems: 'center',
                padding: '5px 12px', borderRadius: 5,
                border: `1px solid ${cssVars.border}`,
                color: cssVars.textSec, background: 'transparent',
                fontSize: 12, textDecoration: 'none', fontFamily: 'inherit',
            }}>
                    {t('agent.openSettings')}
                  </Link>
                </Row>
              </Section>
            </div>)}
        </div>

        
        <div style={{
            display: 'flex', justifyContent: 'flex-end', gap: 8,
            padding: '12px 16px',
            borderTop: `1px solid ${cssVars.border}`,
        }}>
          <button onClick={() => {
            setBullColor('#3FB950');
            setBearColor('#F85149');
            setPricePrecision(-1);
            setShowGrid(true);
            setShowVolume(true);
            setShowCountdown(true);
            setShowLastPriceLine(true);
            setShowBidAsk(false);
            setShowStatusOHLCV(true);
            setShowIndicatorValues(true);
            setShowAlertMarkers(true);
        }} style={ghostBtn}>
            {t('chart.settingsPanel.reset')}
          </button>
          <button onClick={() => setChartSettingsOpen(false)} style={primaryBtn}>
            {t('chart.settingsPanel.done')}
          </button>
        </div>
      </div>
    </div>);
}
function Section({ title, children }: {
    title: string;
    children: React.ReactNode;
}) {
    return (<div style={{ marginBottom: 18 }}>
      <div style={{
            fontSize: 10,
            color: cssVars.textMuted,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            marginBottom: 8,
        }}>{title}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {children}
      </div>
    </div>);
}
function Row({ label, children }: {
    label: string;
    children: React.ReactNode;
}) {
    return (<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <span style={{ fontSize: 12, color: cssVars.textSec }}>{label}</span>
      {children}
    </div>);
}
function Toggle({ checked, onChange }: {
    checked: boolean;
    onChange: (v: boolean) => void;
}) {
    return (<button type="button" onClick={() => onChange(!checked)} role="switch" aria-checked={checked} style={{
            width: 32,
            height: 18,
            padding: 0,
            border: 'none',
            borderRadius: 9,
            background: checked ? cssVars.blue : 'var(--nx-bg-hover)',
            position: 'relative',
            cursor: 'pointer',
            transition: 'background 0.15s',
        }}>
      <span style={{
            position: 'absolute',
            top: 2,
            left: checked ? 16 : 2,
            width: 14,
            height: 14,
            borderRadius: '50%',
            background: '#fff',
            transition: 'left 0.15s',
        }}/>
    </button>);
}
function ColorPicker({ value, onChange }: {
    value: string;
    onChange: (c: string) => void;
}) {
    return (<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} style={{ width: 36, height: 26, border: `1px solid ${cssVars.border}`, borderRadius: 4, padding: 0, background: 'transparent', cursor: 'pointer' }}/>
      <code style={{ fontSize: 11, color: cssVars.text, fontFamily: 'monospace' }}>{value.toUpperCase()}</code>
    </div>);
}
const selectStyle: React.CSSProperties = {
    padding: '5px 8px',
    background: cssVars.bg,
    border: `1px solid ${cssVars.border}`,
    borderRadius: radius.sm,
    color: cssVars.text,
    fontSize: 12,
    fontFamily: 'inherit',
    cursor: 'pointer',
};
const primaryBtn: React.CSSProperties = {
    padding: '7px 16px',
    background: cssVars.blue,
    border: 'none',
    borderRadius: 5,
    color: '#fff',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'inherit',
};
const ghostBtn: React.CSSProperties = {
    padding: '7px 14px',
    background: 'transparent',
    border: `1px solid ${cssVars.border}`,
    borderRadius: 5,
    color: cssVars.textSec,
    fontSize: 12,
    cursor: 'pointer',
    fontFamily: 'inherit',
};
