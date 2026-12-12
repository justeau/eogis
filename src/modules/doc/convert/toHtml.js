/** Text module → a standalone web page (one .html file, images inside). */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `
:root { color-scheme: light dark; --fg: #1f2328; --muted: #5b6470; --bg: #fff; --rule: #d8dde3; --code: #f2f4f7; --accent: #1d64c8; }
@media (prefers-color-scheme: dark) { :root { --fg: #e9ebee; --muted: #a3abb6; --bg: #121417; --rule: #343a44; --code: #23272f; --accent: #5aa2f5; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 17px/1.65 system-ui, -apple-system, 'Segoe UI', Roboto, Ubuntu, 'Noto Sans', sans-serif; }
main { max-width: 46rem; margin: 0 auto; padding: 3rem 1.5rem 5rem; }
h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.6em 0 0.5em; }
h1 { font-size: 2em; margin-top: 0; } h2 { font-size: 1.5em; } h3 { font-size: 1.25em; }
a { color: var(--accent); }
img { max-width: 100%; height: auto; border-radius: 6px; }
figure { margin: 1em 0; }
blockquote { margin: 1em 0; padding-left: 1em; border-left: 4px solid var(--rule); color: var(--muted); }
code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.9em; background: var(--code); padding: 0.1em 0.3em; border-radius: 4px; }
pre { background: var(--code); padding: 0.8em 1em; border-radius: 8px; overflow-x: auto; }
pre code { background: none; padding: 0; }
hr { border: 0; border-top: 1px solid var(--rule); margin: 2em 0; }
table { border-collapse: collapse; width: 100%; margin: 1em 0; }
th, td { border: 1px solid var(--rule); padding: 0.4em 0.6em; text-align: left; vertical-align: top; }
th { background: var(--code); }
th p, td p { margin: 0; }
ul[data-type="taskList"] { list-style: none; padding-left: 0.2em; }
ul[data-type="taskList"] li { display: flex; gap: 0.5em; }
ul[data-type="taskList"] li > label { flex: none; }
ul[data-type="taskList"] li > div > p { margin: 0; }
@media print { main { max-width: none; padding: 0; } }
`;

/** Editor HTML → clean standalone page. */
export function toHtmlPage(bodyHtml, { title = '', lang = 'fr' } = {}) {
  const doc = new DOMParser().parseFromString(`<main>${bodyHtml}</main>`, 'text/html');
  // Map blocks: the image is enough outside EoGIS.
  doc.querySelectorAll('[data-eogis-map]').forEach((el) => el.removeAttribute('data-eogis-map'));
  doc.querySelectorAll('input[type="checkbox"]').forEach((el) => el.setAttribute('disabled', ''));
  return `<!DOCTYPE html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="EoGIS">
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body>
${doc.body.innerHTML}
</body>
</html>
`;
}
