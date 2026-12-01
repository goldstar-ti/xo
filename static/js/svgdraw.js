// Loads SVG.js, its draw plugin and (loadSvgEdit) the select and resize plugins on demand from /vendor/svgjs/ (no off-site request).
let pending = null;

function addScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => { s.remove(); reject(new Error('could not load ' + src)); };
    document.head.append(s);
  });
}

// Returns a cached promise of window.SVG with .draw() available. A failed load clears the cache so a retry works.
export function loadSvgDraw() {
  if (!pending) {
    pending = addScript('/vendor/svgjs/svg.min.js')
      .then(() => addScript('/vendor/svgjs/svg.draw.js'))
      .then(() => window.SVG)
      .catch((err) => { pending = null; throw err; });
  }
  return pending;
}

let pendingEdit = null;

function addStyle(href) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = href;
  document.head.append(l);
}

// Returns a cached promise of window.SVG with .select() and .resize() (point and size handles) available.
export function loadSvgEdit() {
  if (!pendingEdit) {
    pendingEdit = loadSvgDraw()
      .then(() => { addStyle('/vendor/svgjs/svg.select.css'); return addScript('/vendor/svgjs/svg.select.js'); })
      .then(() => addScript('/vendor/svgjs/svg.resize.js'))
      .then(() => window.SVG)
      .catch((err) => { pendingEdit = null; throw err; });
  }
  return pendingEdit;
}
