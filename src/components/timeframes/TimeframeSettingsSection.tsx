'use client';
import { useTranslations } from 'next-intl';
import { Star } from 'lucide-react';
import { TIMEFRAMES, type TimeframeGroup } from '@tp/types';
import { useChartStore } from '@/stores/chartStore';
import { isFavorite, DEFAULT_FAVORITES } from '@/lib/timeframeFavorites';
import { cssVars, fonts } from '@/lib/designTokens';
import { frame0212Enabled } from '@/lib/frame/frame0212';
const GROUP_ORDER: readonly TimeframeGroup[] = ['minutes', 'hours', 'days'];
export function TimeframeSettingsSection() {
    const t = useTranslations('common');
    const tfFavorites = useChartStore(s => s.tfFavorites);
    const toggleTfFav = useChartStore(s => s.toggleTfFavorite);
    const setTfFav = useChartStore(s => s.setTfFavorites);
    const isDefault = tfFavorites.length === DEFAULT_FAVORITES.length &&
        DEFAULT_FAVORITES.every(tf => tfFavorites.includes(tf));
    return (<div style={{ fontFamily: fonts.monoVar }}>
      <div style={{ fontSize: 11, color: cssVars.textMuted, marginBottom: 8, lineHeight: 1.4 }}>
        
        {t(frame0212Enabled() ? 'chart.tf.settingsHintPicker' : 'chart.tf.settingsHint')}
      </div>
      {GROUP_ORDER.map(group => (<div key={group} style={{ marginBottom: 6 }}>
          <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.04em', color: cssVars.textMuted, margin: '4px 0' }}>
            {t(`chart.tf.groups.${group}`)}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {TIMEFRAMES.filter(m => m.group === group).map(m => {
                const fav = isFavorite(tfFavorites, m.id);
                return (<button key={m.id} onClick={() => toggleTfFav(m.id)} aria-pressed={fav} title={fav ? t('chart.tf.unfavorite') : t('chart.tf.favorite')} style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '4px 8px',
                        borderRadius: 6,
                        border: `1px solid ${fav ? cssVars.amber : cssVars.border}`,
                        background: 'transparent',
                        color: fav ? cssVars.text : cssVars.textSec,
                        fontSize: 12,
                        cursor: 'pointer',
                        fontFamily: fonts.monoVar,
                    }}>
                  <Star size={12} style={{ color: fav ? cssVars.amber : cssVars.textMuted, fill: fav ? cssVars.amber : 'none' }}/>
                  {m.label}
                </button>);
            })}
          </div>
        </div>))}
      <button onClick={() => setTfFav([...DEFAULT_FAVORITES])} disabled={isDefault} style={{
            marginTop: 6,
            padding: '4px 10px',
            borderRadius: 6,
            border: `1px solid ${cssVars.border}`,
            background: 'transparent',
            color: isDefault ? cssVars.textMuted : cssVars.textSec,
            fontSize: 11,
            cursor: isDefault ? 'not-allowed' : 'pointer',
            opacity: isDefault ? 0.5 : 1,
        }}>
        {t('chart.tf.reset')}
      </button>
    </div>);
}
export default TimeframeSettingsSection;
