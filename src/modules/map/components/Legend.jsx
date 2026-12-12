import { useT } from '../../../i18n/I18nProvider';
import { NO_DATA } from '../model/thematic';
import { SYMBOL_COLOR } from '../olStyles';
import { rgba } from '../model/simplestyle';

export const formatValue = (v, lang) =>
  v == null || !Number.isFinite(v) ? '' : v.toLocaleString(lang, { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 1 ? 1 : 3 });

/** Legend of the thematic layer, drawn over the map (also drawn into PNG exports). */
export function Legend({ legend }) {
  const { t, language } = useT();
  if (!legend) return null;
  const f = (v) => formatValue(v, language);
  return (
    <div className="map-legend surface absolute bottom-8 start-3 z-10 max-w-60 px-3 py-2 text-xs shadow-md">
      <p className="mb-1.5 font-semibold">{legend.attribute}</p>
      {legend.mode === 'proportional' ? (
        <svg width={legend.items[0]?.radius * 2 + 80 || 100} height={(legend.items[0]?.radius || 10) * 2 + 4} aria-hidden className="overflow-visible">
          {legend.items.map((it) => {
            const R = legend.items[0].radius;
            const cy = 2 + 2 * R - it.radius;
            return (
              <g key={it.value}>
                <circle cx={R + 1} cy={cy} r={it.radius} fill={rgba(SYMBOL_COLOR, 0.25)} stroke={SYMBOL_COLOR} strokeWidth="1" />
                <line x1={R + 1} x2={2 * R + 10} y1={cy - it.radius} y2={cy - it.radius} stroke="currentColor" strokeOpacity="0.4" strokeDasharray="2 2" />
                <text x={2 * R + 14} y={cy - it.radius + 4} fill="currentColor">
                  {f(it.value)}
                </text>
              </g>
            );
          })}
        </svg>
      ) : (
        <ul className="space-y-0.5">
          {legend.items.map((it, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className="h-3 w-5 shrink-0 rounded-xs" style={{ background: it.color }} />
              <span>
                {f(it.from)} – {f(it.to)}
              </span>
            </li>
          ))}
          {legend.noData > 0 && (
            <li className="flex items-center gap-2">
              <span className="h-3 w-5 shrink-0 rounded-xs" style={{ background: NO_DATA }} />
              <span>{t('map.legend.no-data', { n: legend.noData })}</span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
