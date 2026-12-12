// Applied before first paint to avoid a light/dark flash. External file: CSP forbids inline scripts.
(function () {
  try {
    var t = localStorage.getItem('eogis.theme');
    if (t !== 'light' && t !== 'dark') {
      t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    if (t === 'dark') document.documentElement.classList.add('dark');
  } catch (e) {}
  // Editor pages: index.html draws a skeleton of the editor until the app replaces it.
  var m = /^\/(doc|sheet|slides|map)\/?$/.exec(location.pathname);
  if (m) document.documentElement.setAttribute('data-route', m[1]);
})();
