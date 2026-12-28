/* SPDX-License-Identifier: Apache-2.0 */
/**
 * solids-sketch.js — the clicks that draw a free Solid's outline, the same in a plan, a work plane view, a section or an
 * elevation (MW.1658). No DOM. Points are in the drawing plane's own axes (mm).
 *   newSketch(tool) → { tool: 'line' | 'polyline' | 'rect' | 'circle' | 'arc', chain: [[u, v, bulge?]…], pend: [] }
 *   sketchClick(sk, q, tol) → the closed outline, or null while it is still open
 *   sketchClose(sk) → the outline closed by Enter, or null   · sketchBack(sk)   · sketchPreview(sk, hover) → [[u, v]…]
 */
import { arcPoints } from './family-model.js';
import { circleOutline } from './solids-shape.js';

export const TOOLS = ['line', 'polyline', 'rect', 'circle', 'arc'];
export const newSketch = (tool = 'polyline') => ({ tool, chain: [], pend: [] });
const near = (a, b, tol) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;
/** The bulge of the arc from a to b that passes through m (0 when the three are in line). */
export function bulgeThrough(a, b, m) {
  const u = [a[0] - m[0], a[1] - m[1]], v = [b[0] - m[0], b[1] - m[1]];
  const phi = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1))));
  const side = (b[0] - a[0]) * (m[1] - a[1]) - (b[1] - a[1]) * (m[0] - a[0]);
  if (Math.abs(side) < 1e-6) return 0;
  return (side < 0 ? 1 : -1) * Math.tan((Math.PI - phi) / 2);
}
const done = (sk, outline) => { sk.chain = []; sk.pend = []; return outline; };
export function sketchClick(sk, q, tol = 1) {
  const p = [q[0], q[1]];
  if (sk.tool === 'rect') {
    if (!sk.pend.length) { sk.pend = [p]; return null; }
    const a = sk.pend[0];
    if (Math.abs(a[0] - p[0]) < 1 || Math.abs(a[1] - p[1]) < 1) return null;
    return done(sk, [[a[0], a[1]], [p[0], a[1]], [p[0], p[1]], [a[0], p[1]]]);
  }
  if (sk.tool === 'circle') {
    if (!sk.pend.length) { sk.pend = [p]; return null; }
    const c = sk.pend[0], r = Math.hypot(p[0] - c[0], p[1] - c[1]);
    return r < 1 ? null : done(sk, circleOutline(c, r));
  }
  const ch = sk.chain;
  if (sk.tool === 'arc' && ch.length) {
    if (!sk.pend.length) { if (!near(p, ch[ch.length - 1], 0.5)) sk.pend = [ch.length >= 2 && near(p, ch[0], tol) ? [ch[0][0], ch[0][1]] : p]; return null; }
    const a = ch[ch.length - 1], b = sk.pend[0];
    a[2] = bulgeThrough(a, b, p);
    sk.pend = [];
    if (near(b, ch[0], 0.5) && ch.length >= 2) return done(sk, ch.slice());
    ch.push([b[0], b[1]]);
    return null;
  }
  if (ch.length >= 3 && near(p, ch[0], tol)) return done(sk, ch.slice());
  if (ch.length === 2 && ch.some((c) => c[2]) && near(p, ch[0], tol)) return done(sk, ch.slice());
  if (!ch.length || !near(p, ch[ch.length - 1], 0.5)) ch.push(p);
  return null;
}
export function sketchClose(sk) {
  return sk.chain.length >= 3 || (sk.chain.length === 2 && sk.chain.some((c) => c[2])) ? done(sk, sk.chain.slice()) : null;
}
export function sketchBack(sk) { if (sk.pend.length) sk.pend = []; else sk.chain.pop(); }
export function sketchPreview(sk, hover) {
  if (sk.tool === 'rect') { const a = sk.pend[0]; return a && hover ? [a, [hover[0], a[1]], hover, [a[0], hover[1]], a] : []; }
  if (sk.tool === 'circle') {
    const c = sk.pend[0];
    if (!c || !hover) return [];
    const r = Math.hypot(hover[0] - c[0], hover[1] - c[1]);
    return Array.from({ length: 49 }, (_, i) => [c[0] + r * Math.cos(i * Math.PI / 24), c[1] + r * Math.sin(i * Math.PI / 24)]);
  }
  const out = [];
  sk.chain.forEach((a, i) => {
    out.push([a[0], a[1]]);
    const b = sk.chain[i + 1];
    if (a[2] && b) out.push(...arcPoints(a, b, a[2]));
  });
  if (hover && sk.chain.length) {
    const a = sk.chain[sk.chain.length - 1];
    if (sk.pend.length) out.push(...arcPoints(a, sk.pend[0], bulgeThrough(a, sk.pend[0], hover)), sk.pend[0]);
    else out.push(hover);
  }
  return out;
}
