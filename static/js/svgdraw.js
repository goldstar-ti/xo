// Loads SVG.js and its draw plugin on demand from /vendor/svgjs/ (no off-site request).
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
