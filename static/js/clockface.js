// An analogue clock face, ported from NOBBIE's clock.ts. buildClockFace(svg, opts) draws the dial and hands into an
// empty svg; setClockHands(svg, date, opts) turns them. Colours come from the XO tokens in canvas.css.
//
// opts: dial 'ticks' | 'minutes' | 'numerals' | 'roman' | 'plain'; hands 'classic' | 'slim' | 'block'.
const NS = 'http://www.w3.org/2000/svg';
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

function el(tag, attrs, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}

/**
 * Draw the face: dial, marks, three hands and the hub.
 * @param {SVGElement} svg An empty svg element; it gets a viewBox and role.
 * @param {{dial?:string, hands?:string, label?:string}} opts
 */
export function buildClockFace(svg, { dial = 'ticks', hands = 'classic', label = 'Clock' } = {}) {
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  svg.classList.add('xo-clock', `hands-${hands}`);
  svg.append(el('circle', { class: 'xo-clock-face', cx: 50, cy: 50, r: 46 }));
  if (dial === 'ticks' || dial === 'minutes') {
    const n = dial === 'minutes' ? 60 : 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const hour = dial === 'minutes' ? i % 5 === 0 : true;
      const major = dial === 'minutes' ? i % 15 === 0 : i % 3 === 0;
      const r1 = major ? 37 : hour ? 40 : 42;
      svg.append(el('line', {
        class: major ? 'xo-clock-tick is-quarter' : hour ? 'xo-clock-tick' : 'xo-clock-tick is-minute',
        x1: 50 + Math.sin(a) * r1, y1: 50 - Math.cos(a) * r1, x2: 50 + Math.sin(a) * 43, y2: 50 - Math.cos(a) * 43,
      }));
    }
  } else if (dial === 'numerals' || dial === 'roman') {
    for (let i = 1; i <= 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      svg.append(el('text', {
        class: 'xo-clock-num', x: 50 + Math.sin(a) * 36, y: 50 - Math.cos(a) * 36, 'text-anchor': 'middle', 'dominant-baseline': 'central',
      }, dial === 'roman' ? ROMAN[i - 1] : String(i)));
    }
  }
  svg.append(el('line', { class: 'xo-clock-hand xo-clock-hand-h', x1: 50, y1: 50, x2: 50, y2: 28 }));
  svg.append(el('line', { class: 'xo-clock-hand xo-clock-hand-m', x1: 50, y1: 50, x2: 50, y2: 17 }));
  svg.append(el('line', { class: 'xo-clock-hand xo-clock-hand-s', x1: 50, y1: 56, x2: 50, y2: 13 }));
  svg.append(el('circle', { class: 'xo-clock-hub', cx: 50, cy: 50, r: 3 }));
}

/**
 * Turn the hands to a time. Angles come from the seconds since midnight, so they only move forwards.
 * @param {SVGElement} svg A face from buildClockFace.
 * @param {Date} date The time to show.
 * @param {{smooth?:boolean}} opts smooth adds milliseconds so the second hand sweeps.
 */
export function setClockHands(svg, date, { smooth = false } = {}) {
  const s = date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds() + (smooth ? date.getMilliseconds() / 1000 : 0);
  const turn = (sel, deg) => {
    const hand = svg.querySelector(sel);
    if (hand) hand.setAttribute('transform', `rotate(${deg.toFixed(2)} 50 50)`);
  };
  turn('.xo-clock-hand-h', s / 120);
  turn('.xo-clock-hand-m', s / 10);
  turn('.xo-clock-hand-s', s * 6);
}
