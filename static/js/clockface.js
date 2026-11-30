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

const HANDS = [['.xo-clock-hand-h', 120], ['.xo-clock-hand-m', 10], ['.xo-clock-hand-s', 1 / 6]];

/**
 * Turn the hands to a time. Each hand keeps a running angle that only increases, so a CSS transition never spins
 * a hand backwards over 59 to 0 or midnight. The angle is set with the CSS transform property so it can transition.
 * @param {SVGElement} svg A face from buildClockFace.
 * @param {Date} date The time to show.
 * @param {{smooth?:boolean, from?:number}} opts smooth adds milliseconds so the second hand sweeps; from 0 starts every hand at 12.
 */
export function setClockHands(svg, date, { smooth = false } = {}) {
  const s = date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds() + (smooth ? date.getMilliseconds() / 1000 : 0);
  const run = svg._xoAngles ||= {};
  for (const [sel, per] of HANDS) {
    const hand = svg.querySelector(sel);
    if (!hand) continue;
    const target = per === 1 / 6 ? s * 6 : s / per;
    const cur = run[sel] ?? 0;
    const next = run[sel] === undefined ? target % 360 : cur + ((((target - cur) % 360) + 360) % 360);
    run[sel] = next;
    hand.style.transform = `rotate(${next.toFixed(2)}deg)`;
  }
}

/**
 * Keep a face running: moves the hands on their own timer, so the svg can stay in the page while the widget around
 * it redraws. Safe to call again with new options. Stops by itself once the svg has been out of the page for a while.
 * @param {SVGElement} svg A face from buildClockFace.
 * @param {{sweep?:boolean, animate?:boolean}} opts sweep runs the second hand continuously; animate adds the eased
 *   steps and the first sweep from 12. Reduced motion turns both off.
 */
export function runClock(svg, { sweep = false, animate = true } = {}) {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const smooth = !!sweep && !reduce;
  const anim = !!animate && !reduce;
  let st = svg._xoRun;
  const fresh = !st;
  if (fresh) st = svg._xoRun = { running: false, away: 0, hidden: false, intro: false };
  st.smooth = smooth;
  svg.classList.toggle('is-anim', anim);
  svg.classList.toggle('is-sweep', smooth);
  const draw = () => setClockHands(svg, new Date(), { smooth: st.smooth });
  const next = () => {
    if (st.smooth) st.raf = requestAnimationFrame(step);
    else st.timer = setTimeout(step, 1005 - (Date.now() % 1000));
  };
  const step = () => {
    if (!svg.isConnected) {
      st.away = st.away || Date.now();
      if (Date.now() - st.away > 3000) { st.running = false; return; }
    } else st.away = 0;
    if (document.hidden) { st.hidden = true; next(); return; }
    if (st.hidden) {
      // Back from a hidden tab: jump to the time without a spin.
      st.hidden = false;
      svg.classList.add('is-jump');
      draw();
      svg.getBoundingClientRect();
      svg.classList.remove('is-jump');
    } else draw();
    next();
  };
  if (st.running) {
    // Options changed while running: restart the timer in the right mode.
    cancelAnimationFrame(st.raf);
    clearTimeout(st.timer);
    if (!st.intro) step();
    return;
  }
  st.running = true;
  if (anim && fresh) {
    // First draw: hands start at 12 and sweep to the time once, then the timer takes over.
    st.intro = true;
    svg._xoAngles = {};
    for (const [sel] of HANDS) { svg._xoAngles[sel] = 0; const hand = svg.querySelector(sel); if (hand) hand.style.transform = 'rotate(0deg)'; }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      svg.classList.add('is-intro');
      setClockHands(svg, new Date(), { smooth: false });
      setTimeout(() => { svg.classList.remove('is-intro'); st.intro = false; if (st.running) step(); }, 650);
    }));
  } else {
    draw();
    next();
  }
}
