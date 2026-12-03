// A textura quadrata drawn in code: minims with diamond heads and feet, the same rhythm as the viaduct's lancets.
// Units: x-height 10, minim width 2, ascender 15, descender -4. y is up here and flipped on output.
const S = 2; // stem width
const D = 1.9; // diamond half-size

const poly = (pts) => `M${pts.map(([x, y]) => `${+x.toFixed(2)} ${+(-y).toFixed(2)}`).join('L')}Z`;
const dia = (x, y, k = 1) => poly([[x - D * k, y], [x, y + D * k], [x + D * k, y], [x, y - D * k]]);
/** Vertical stroke from y0 to y1 centred on x, cut on the pen angle, with optional diamonds. */
function stem(x, y0, y1, head = true, foot = true) {
  const h = S / 2;
  return poly([[x - h, y0 + 1], [x - h, y1 - 1.6], [x + h, y1 - 0.6], [x + h, y0 + 2]]) + (head ? dia(x - 0.2, y1 - 0.9) : '') + (foot ? dia(x + 0.2, y0 + 0.9) : '');
}
const bar = (x0, y0, x1, y1, w = 0.9) => { const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = (-dy / L) * (w / 2), ny = (dx / L) * (w / 2); return poly([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]]); };
const X = 10, A = 15, Q = -4;
const G = {
  a: [7, () => stem(5.4, 0, X) + bar(1.2, 8.6, 5.4, 9.6, 1.5) + dia(1.5, 8.4, 0.8) + stem(1.8, 0, 5.8, false) + bar(1.6, 5.2, 5.4, 6.4) + bar(1.8, 0.9, 5.2, 2.2)],
  b: [7, () => stem(1.6, 0, A) + stem(5.4, 0, X) + bar(1.6, 8.4, 5.2, 9.6, 1.4) + bar(1.8, 0.9, 5.4, 1.6, 1.2)],
  c: [5.8, () => stem(1.6, 0, X, false) + poly([[0.6, 8], [2.4, 10.4], [4.4, 9.4], [5.4, 8.2], [4.4, 6.8], [3.2, 8], [2, 7.6]]) + bar(1.8, 1, 5.2, 2.6, 1.4)],
  d: [7, () => stem(1.6, 0, X, false, true) + stem(5.4, 0, 10.4, false, false) + bar(5.8, 9.6, 1.6, 14.4, 2) + poly([[0.6, 7.6], [2.4, 9.8], [5, 8.8], [5, 7.4], [2.2, 7.8]]) + poly([[0.6, 2], [2.2, 2.6], [4.8, 1.8], [6.4, 2.4], [5, 0], [1.8, -0.2]])],
  e: [5.9, () => stem(1.6, 0, X, false) + poly([[0.6, 8], [2.4, 10.4], [4.4, 9.4], [5.5, 8], [5.5, 5.8], [1.8, 4], [1.8, 5.2], [3.6, 6.2], [3.6, 7.8], [2.2, 8.2]]) + bar(1.8, 1, 5.3, 2.6, 1.4)],
  f: [5, () => stem(1.8, 0, A, false) + bar(1.8, 14, 4.6, 13.2, 1.8) + bar(0, 9.2, 4.4, 9.2, 1.3)],
  g: [7, () => stem(1.6, 0, X) + stem(5.4, Q + 1, X, true, false) + bar(1.6, 1, 5.4, 1.4, 1.2) + bar(1.6, 9, 5.2, 9.4, 1) + bar(5.6, Q + 1.6, 1.2, Q + 0.4, 1.5) + dia(1.2, Q + 0.7, 0.8)],
  h: [7, () => stem(1.6, 0, A) + stem(5.4, -1, X, true, true) + bar(1.6, 8.4, 5.2, 9.6, 1.2)],
  i: [3.4, () => stem(1.7, 0, X) + dia(2.1, 13, 0.72)],
  j: [3.4, () => stem(1.7, Q + 0.6, X, true, false) + bar(2.2, Q + 1.4, -0.6, Q + 0.4, 1.3) + dia(2.1, 13, 0.72)],
  k: [6.8, () => stem(1.6, 0, A) + bar(1.6, 5.6, 5, 9.2, 1.5) + dia(5, 8.8, 0.8) + bar(2.4, 6, 5.4, 1.4, 1.9) + dia(5.5, 1, 0.9)],
  l: [3.4, () => stem(1.7, 0, A)],
  m: [10.8, () => stem(1.6, 0, X) + stem(5.4, 0, X) + stem(9.2, 0, X) + bar(1.6, 7.6, 5, 9.6) + bar(5.4, 7.6, 8.8, 9.6)],
  n: [7, () => stem(1.6, 0, X) + stem(5.4, 0, X) + bar(1.6, 7.6, 5, 9.6)],
  o: [7, () => stem(1.6, 0, X, false, true) + stem(5.4, 0, X, true, false) + poly([[0.6, 8], [2.4, 10.4], [5.2, 9.6], [6.4, 8], [4.6, 7.4], [2.2, 8.2]]) + poly([[0.6, 2], [2.2, 2.6], [4.8, 1.8], [6.4, 2.4], [5, 0], [1.8, -0.2]])],
  p: [7, () => stem(1.6, Q, X) + stem(5.4, 0, X) + bar(1.6, 8.8, 5.2, 9.5, 1.2) + bar(1.8, 0.9, 5.4, 1.4, 1.2)],
  q: [7, () => stem(1.6, 0, X) + stem(5.4, Q, X) + bar(1.6, 9, 5.2, 9.4, 1.2) + bar(1.8, 0.9, 5.4, 1.4, 1.2)],
  r: [5, () => stem(1.6, 0, X) + bar(1.8, 8, 3.6, 9.4) + dia(4, 8.6, 0.95)],
  s: [6, () => bar(1.7, 9.2, 4.6, 8.8, 1.8) + dia(4.6, 8.6, 0.75) + poly([[0.7, 5.6], [0.7, 8.6], [2.6, 9], [2.6, 6.4]]) + bar(1.4, 6.4, 4.4, 3.8, 1.9) + poly([[3.4, 1.2], [3.4, 4.4], [5.3, 3.8], [5.3, 1.6]]) + bar(1.2, 0.9, 4.5, 1.5, 1.7) + dia(1.2, 1.2, 0.75)],
  t: [5, () => stem(1.8, 0, 12.4, false) + bar(0, 9.2, 4.4, 9.2, 1.3) + bar(1.9, 0.9, 4.4, 2, 1)],
  u: [7, () => stem(1.6, 0, X) + stem(5.4, 0, X) + bar(1.8, 0.8, 5.2, 2.4)],
  v: [7, () => stem(1.6, 0, 11.4) + stem(5.4, 1.2, X, true, false) + bar(1.8, 0.6, 5.4, 2.6, 1.6)],
  w: [10.8, () => stem(1.6, 0, 11.4) + stem(5.4, 0, X) + stem(9.2, 1.2, X, true, false) + bar(1.8, 0.8, 5.2, 2.2) + bar(5.6, 0.6, 9.2, 2.6, 1.5)],
  x: [6.4, () => bar(1.2, 9, 5.2, 1, 1.9) + dia(1.2, 9, 0.8) + dia(5.2, 1, 0.8) + bar(4.9, 8.8, 1.2, 1, 0.9) + dia(5, 8.8, 0.7) + bar(1.4, 5, 5, 5, 0.9)],
  y: [7, () => stem(1.6, 0, X) + stem(5.4, Q + 1.6, X, true, false) + bar(1.8, 0.8, 5.2, 2.4) + bar(5.6, Q + 2, 2.2, Q + 0.4, 1.2)],
  z: [5.8, () => bar(0.9, 9.2, 5, 9.2, 1.6) + bar(4.8, 9, 1.2, 1, 1.3) + bar(1, 0.9, 5.2, 0.9, 1.6) + bar(1.4, 5, 4.6, 5, 0.8)],
  '-': [5, () => dia(2.4, 5, 0.9) + bar(0.7, 5, 4.2, 5, 1)],
  ' ': [4.4, () => ''],
  "'": [2.4, () => dia(1.2, 12.6, 0.7)],
  '.': [3, () => dia(1.5, 0.9, 0.8)],
  ':': [3, () => dia(1.5, 1.4, 0.8) + dia(1.5, 7.4, 0.8)],
};

export function texturaPath(text) {
  let x = 0, d = '';
  for (const ch of text.toLowerCase()) {
    const g = G[ch]; if (!g) continue;
    const raw = g[1]();
    const shift = x;
    d += raw.replace(/([ML])(-?[\d.]+) /g, (_, c, v) => `${c}${+(parseFloat(v) + shift).toFixed(2)} `);
    x += g[0];
  }
  return { d, w: x };
}
const NS = 'http://www.w3.org/2000/svg';
/** SVG node with an accessible name; inherits colour from `currentColor`. */
export function texturaNode(text) {
  const { d, w } = texturaPath(text), svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  svg.setAttribute('class', 'tx'); svg.setAttribute('viewBox', `-1 -16 ${(w + 2).toFixed(1)} 21`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', text);
  svg.style.aspectRatio = String(((w + 2) / 21).toFixed(3)); p.setAttribute('d', d); p.setAttribute('fill', 'currentColor'); svg.append(p); return svg;
}
export function setTextura(el, text) { if (el.dataset.drawn === text) return; el.dataset.drawn = text; el.replaceChildren(texturaNode(text)); }
export function hydrateTextura(root = document) { for (const el of root.querySelectorAll('[data-textura]')) setTextura(el, el.dataset.textura); }
