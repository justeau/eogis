/**
 * Presentation → a standalone web page: every slide in one .html file (images inside),
 * presented with the keyboard (←/→, space, Home/End), a click, or F for full screen, with the
 * slides' transitions. Printing it gives one slide per page.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import slidesCss from '../slides.css?inline';
import { sizeOf } from '../model/deck';
import { SlideContent } from '../components/SlideView';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const VIEWER_CSS = `
html, body { margin: 0; height: 100%; background: #111; overflow: hidden; }
.deck { position: fixed; inset: 0; }
.frame { position: absolute; left: 50%; top: 50%; transform-origin: 0 0; display: none; overflow: hidden; }
.frame.current, .frame.leaving { display: block; }
.frame.leaving { z-index: 0; }
.frame.current { z-index: 1; }
.frame > .tr-layer { position: absolute; inset: 0; }
.counter { position: fixed; right: 12px; bottom: 8px; font: 12px system-ui, sans-serif; color: #999; opacity: 0; transition: opacity .3s; }
body:hover .counter { opacity: 1; }
@media print {
  html, body { overflow: visible; height: auto; background: #fff; }
  .deck { position: static; }
  .frame { display: block !important; position: relative; left: 0; top: 0; transform: none !important; break-after: page; }
  .counter { display: none; }
}
`;

const SCRIPT = `
(function () {
  var frames = [].slice.call(document.querySelectorAll('.frame'));
  var counter = document.querySelector('.counter');
  var i = Math.max(0, Math.min(frames.length - 1, (parseInt(location.hash.slice(1), 10) || 1) - 1));
  var W = SLIDE_W, H = SLIDE_H;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function fit() {
    var s = Math.min(innerWidth / W, innerHeight / H);
    frames.forEach(function (f) { f.style.transform = 'scale(' + s + ') translate(-50%, -50%)'; });
  }
  function show(n, animate) {
    n = Math.max(0, Math.min(frames.length - 1, n));
    var from = i;
    i = n;
    var back = n < from;
    var tr = frames[back ? from : n].getAttribute('data-tr');
    frames.forEach(function (f, k) {
      var layer = f.firstElementChild;
      layer.className = 'tr-layer';
      f.classList.toggle('current', k === i);
      f.classList.toggle('leaving', animate && tr && !still && k === from && from !== n);
      if (animate && tr && !still && from !== n && (k === i || k === from)) {
        f.style.setProperty('--tr-duration', frames[back ? from : n].getAttribute('data-dur') + 's');
        void layer.offsetWidth;
        layer.className = 'tr-layer ' + (k === i ? 'tr-in' : 'tr-out') + ' tr-' + tr + ' tr-' + (back ? 'back' : 'forward');
      }
    });
    counter.textContent = (i + 1) + ' / ' + frames.length;
    history.replaceState(null, '', '#' + (i + 1));
  }
  addEventListener('keydown', function (e) {
    var k = e.key;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].indexOf(k) >= 0) show(i + 1, true);
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].indexOf(k) >= 0) show(i - 1, true);
    else if (k === 'Home') show(0, true);
    else if (k === 'End') show(frames.length - 1, true);
    else if (k === 'f' || k === 'F') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); }
    else return;
    e.preventDefault();
  });
  addEventListener('click', function (e) { if (!e.target.closest('a')) show(i + (e.clientX < innerWidth / 4 ? -1 : 1), true); });
  addEventListener('resize', fit);
  fit();
  show(i);
})();
`;

export function toHtmlDeck(deck, { title = '', lang = 'fr' } = {}) {
  const total = deck.slides.length;
  const { w, h } = sizeOf(deck);
  const frames = deck.slides
    .map((s, i) => {
      const body = renderToStaticMarkup(createElement(SlideContent, { deck, slide: s, index: i }));
      const notes = s.notes ? `\n<!-- ${esc(s.notes).replace(/--/g, '- -')} -->` : '';
      const tr = s.transition ? ` data-tr="${esc(s.transition.type)}" data-dur="${Number(s.transition.duration) || 0.6}"` : '';
      return `<section class="frame" style="width:${w}px;height:${h}px" aria-label="${i + 1} / ${total}"${tr}><div class="tr-layer">${body}</div>${notes}</section>`;
    })
    .join('\n');
  return `<!DOCTYPE html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="EoGIS">
<title>${esc(title)}</title>
<style>
${slidesCss}
${VIEWER_CSS}
@page { size: ${w / 96}in ${h / 96}in; margin: 0; }
</style>
</head>
<body>
<main class="deck">
${frames}
</main>
<div class="counter" aria-live="polite"></div>
<script>${SCRIPT.replace('SLIDE_W', w).replace('SLIDE_H', h)}</script>
</body>
</html>
`;
}
