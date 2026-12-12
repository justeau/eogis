import { Suspense, lazy } from 'react';
import { useT } from '../../../i18n/I18nProvider';
import { useSheetStore } from '../sheetStore';
import { isPicture } from '../model/placed';

// Chart.js loads only for a sheet with charts (not for one with images only).
const ChartCanvas = lazy(() => import('./ChartCanvas'));

/** Index of the line containing position p (pos: prefix sums). */
function lineAt(pos, p) {
  let lo = 0;
  let hi = pos.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (pos[mid] <= p) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Charts, images and maps placed on the sheet: drag to move, corner to resize, double-click to edit a chart or a map. */
export default function ChartLayer({ sheet, version, lefts, tops, originRow, originCol, selected, zoom = 1 }) {
  const { t } = useT();
  const ox = lefts[originCol];
  const oy = tops[originRow];

  const drag = (e, chart, kind) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const st = useSheetStore.getState();
    st.selectChart(chart.id);
    document.querySelector('.sheet-grid')?.focus();
    const before = st.layoutSnapshot();
    const x0 = e.clientX;
    const y0 = e.clientY;
    const ax = lefts[chart.anchor.c] + chart.anchor.dx;
    const ay = tops[chart.anchor.r] + chart.anchor.dy;
    let moved = false;
    const move = (ev) => {
      moved = true;
      const dx = (ev.clientX - x0) / zoom;
      const dy = (ev.clientY - y0) / zoom;
      if (kind === 'move') {
        const x = Math.max(0, ax + dx);
        const y = Math.max(0, ay + dy);
        const c = lineAt(lefts, x);
        const r = lineAt(tops, y);
        st.updateChart(chart.id, { anchor: { r, c, dx: Math.round(x - lefts[c]), dy: Math.round(y - tops[r]) } }, true);
      } else if (isPicture(chart)) {
        // Images and maps keep their proportions.
        const k = Math.max(16 / Math.min(chart.w, chart.h), (chart.w + dx) / chart.w, (chart.h + dy) / chart.h);
        st.updateChart(chart.id, { w: Math.round(chart.w * k), h: Math.round(chart.h * k) }, true);
      } else st.updateChart(chart.id, { w: Math.max(160, Math.round(chart.w + dx)), h: Math.max(120, Math.round(chart.h + dy)) }, true);
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      if (moved) useSheetStore.getState().commitResize(before);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  return sheet.charts.map((chart) => {
    const a = chart.anchor;
    if (a.r >= tops.length - 1 || a.c >= lefts.length - 1) return null;
    const isSel = selected === chart.id;
    return (
      <div
        key={chart.id}
        className={`sheet-chart ${isPicture(chart) ? 'is-image' : ''} ${isSel ? 'is-selected' : ''}`}
        style={{ left: lefts[a.c] + a.dx - ox, top: tops[a.r] + a.dy - oy, width: chart.w, height: chart.h }}
        onMouseDown={(e) => drag(e, chart, 'move')}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (chart.type === 'map') useSheetStore.getState().editMap(chart);
          else if (chart.type !== 'image') useSheetStore.getState().openDialog('chart');
        }}
        title={chart.type === 'image' ? chart.alt : chart.type === 'map' ? [chart.alt, t('sheet.map.edit-hint')].filter(Boolean).join(' — ') : t('sheet.chart.edit-hint')}
      >
        {isPicture(chart) ? (
          <img src={chart.src} alt={chart.alt} draggable={false} className="h-full w-full" />
        ) : (
          <Suspense fallback={null}>
            <ChartCanvas sheet={sheet} version={version} chart={chart} />
          </Suspense>
        )}
        {isSel && <span className="sheet-chart-resize" onMouseDown={(e) => drag(e, chart, 'resize')} />}
      </div>
    );
  });
}
