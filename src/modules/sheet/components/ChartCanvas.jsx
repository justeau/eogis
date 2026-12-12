import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../../i18n/I18nProvider';
import { Chart, chartConfig, dataOf } from '../charts/chartConfig';

function useDark() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(document.documentElement.classList.contains('dark')));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

/** A chart placed on the sheet (Chart.js), redrawn when its data or the theme changes. */
const ChartCanvas = memo(function ChartCanvas({ sheet, version, chart }) {
  const { t } = useT();
  const dark = useDark();
  const canvasRef = useRef(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => dataOf(sheet, chart, t), [sheet, version, chart.range, t]);
  useEffect(() => {
    const config = chartConfig(data, chart, { dark, lang: sheet.lang, t });
    if (!config) return undefined;
    const c = new Chart(canvasRef.current, config);
    return () => c.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, chart.type, chart.title, chart.legend, dark, sheet.lang, t]);
  if (!data) return <p className="p-4 text-sm muted">{t('sheet.chart.empty')}</p>;
  return <canvas ref={canvasRef} role="img" aria-label={t('sheet.chart.alt', { series: data.series.map((s) => s.name).join(', '), count: data.labels.length })} />;
});

export default ChartCanvas;
