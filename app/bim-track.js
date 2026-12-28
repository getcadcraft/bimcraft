/* SPDX-License-Identifier: Apache-2.0 */
import { activeTurn } from './plan-turn.js';   // MW.246
/**
 * bim-track.js — object snap tracking on the plan (0.12, suggestion #1976): rest the pointer on a snap point (a wall end or face
 * corner, a middle, a grid crossing, a scanned point) and it is acquired; then dotted lines run through it square to the plan
 * (0 / 90 / 180 / 270°) and the pointer is pulled onto them, or onto where two of them cross (also a line from the last point
 * drawn). A number typed while the pointer is on one tracking line is a distance along it from the acquired point. Rest on an
 * acquired point again to drop it. Up to 7 points; they last until the tool changes. Plan mm throughout.
 * The DOM-free logic (bin/test-bimcraft.mjs --model runs it in Node); model-ui.js wires it to the Wall tool, the drafting tools
 * and every extension tool that snaps through snapFrom(), and draws it with the plan overlay.
 *
 *   TRACK_FROM                       snap kinds that can be acquired
 *   trackAt(acquired, p, opt)        → { p, rays: [{ from, ang }], kind: 'one' | 'two', from, ang, d } | null
 *                                      opt: { tol (mm), base ([x, y]: the last point drawn; its rays only count where they cross
 *                                      a ray of an acquired point), start (radians: the angle the rays count from, 0 = plan X) }
 *   makeTracker({ on, delay, max, redraw, timer })
 *     .on / .set(on)                 the switch (the model bar's Tracking button, F11 over the plan; kept in localStorage)
 *     .snap(p, res, { from, tol, shift })  → res, or { p, kind: 'track', track } when the pointer sits on a tracking line;
 *                                      a res of a TRACK_FROM kind starts the rest timer for that point
 *     .along(len)                    → [x, y] at len from the acquired point along the line the pointer is on, else null
 *     .acquired, .hit, .clear()
 *     .overlay(o, pxToMm, fmt)       adds the dotted lines, a small cross on each acquired point and a line to the hud
 */

export const TRACK_FROM = Object.freeze(['end', 'mid', 'grid', 'cloud', 'scanface', 'int', 'centre', 'edge']);   // 0.12.2 FX.718: the new kinds can be tracked from too
const QUARTER = Math.PI / 2;
const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;

/** The point on the ray from p at angle a nearest q, its distance along the ray and q's distance from it; only ahead of p. */
function onRay(p, a, q) {
  const ux = Math.cos(a), uy = Math.sin(a);
  const t = (q[0] - p[0]) * ux + (q[1] - p[1]) * uy;
  if (t <= 0) return null;
  const x = p[0] + ux * t, y = p[1] + uy * t;
  return { p: [x, y], t, off: Math.hypot(q[0] - x, q[1] - y) };
}

export function trackAt(acquired, p, { tol = 150, base = null, start = 0 } = {}) {
  if (!p || !acquired?.length) return null;
  const angles = [0, 1, 2, 3].map((i) => start + i * QUARTER);
  const rays = [];
  for (const a of acquired) for (const ang of angles) rays.push({ from: a, ang });
  const useBase = base && !acquired.some((a) => same(a, base));
  if (useBase) for (const ang of angles) rays.push({ from: base, ang, base: true });
  // where two rays from different points cross near the pointer wins
  let best = null;
  for (let i = 0; i < rays.length; i++) for (let j = i + 1; j < rays.length; j++) {
    const A = rays[i], B = rays[j];
    if (A.from === B.from) continue;
    const ax = Math.cos(A.ang), ay = Math.sin(A.ang), bx = Math.cos(B.ang), by = Math.sin(B.ang);
    const den = ax * by - ay * bx;
    if (Math.abs(den) < 1e-9) continue;
    const dx = B.from[0] - A.from[0], dy = B.from[1] - A.from[1];
    const t = (dx * by - dy * bx) / den, s = (dx * ay - dy * ax) / den;
    if (t <= 0 || s <= 0) continue;
    const q = [A.from[0] + ax * t, A.from[1] + ay * t], off = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (off <= tol && (!best || off < best.off)) best = { p: q, off, rays: [A, B], kind: 'two' };
  }
  if (best) { const r = best.rays.find((x) => !x.base) || best.rays[0]; return { p: best.p, rays: best.rays, kind: 'two', from: r.from, ang: r.ang, d: Math.hypot(best.p[0] - r.from[0], best.p[1] - r.from[1]) }; }
  for (const R of rays) {
    if (R.base) continue;   // a line from the last point alone is the angle step's job (model-tools.js)
    const r = onRay(R.from, R.ang, p);
    if (r && r.off <= tol && (!best || r.off < best.off)) best = { p: r.p, off: r.off, rays: [R], kind: 'one', from: R.from, ang: R.ang, d: r.t };
  }
  return best;
}

export function makeTracker({ on = false, delay = 400, max = 7, redraw = () => {}, timer = null } = {}) {
  const T = timer || { set: (f, ms) => setTimeout(f, ms), clear: (h) => clearTimeout(h) };
  let pending = null;   // { p, h }
  const tr = {
    on: !!on, acquired: [], hit: null,
    set(v) { tr.on = !!v; if (!tr.on) tr.clear(); },
    clear() { tr.acquired.length = 0; tr.hit = null; cancel(); },
    snap(p, res, { from = null, tol = 150, shift = false } = {}) {
      if (!tr.on) { tr.hit = null; cancel(); return res; }
      if (res && TRACK_FROM.includes(res.kind)) { watch(res.p); tr.hit = null; return res; }
      watch(null);
      if (shift || !tr.acquired.length) { tr.hit = null; return res; }
      const h = trackAt(tr.acquired, p, { tol, base: from, start: -activeTurn() * Math.PI / 180 });   // MW.246: tracking lines run with the page
      tr.hit = h;
      return h ? { p: h.p, kind: 'track', track: h } : res;
    },
    along(len) {
      const h = tr.hit;
      if (!tr.on || !h || h.kind !== 'one' || !(len > 0)) return null;
      return [h.from[0] + Math.cos(h.ang) * len, h.from[1] + Math.sin(h.ang) * len];
    },
    overlay(o, pxToMm, fmt = (v) => String(Math.round(v)), label = (d, a) => d + ' < ' + a + '°') {
      if (!tr.on) return;
      const r = pxToMm ? pxToMm(5) : 50;
      for (const a of tr.acquired) {
        (o.symbols = o.symbols || []).push({ lines: [[a[0] - r, a[1], a[0] + r, a[1]], [a[0], a[1] - r, a[0], a[1] + r]] });
      }
      const h = tr.hit;
      if (!h) return;
      const more = pxToMm ? pxToMm(400) : 4000;
      for (const R of h.rays) {
        const d = Math.hypot(h.p[0] - R.from[0], h.p[1] - R.from[1]) + more;
        (o.dashed = o.dashed || []).push([R.from[0], R.from[1], R.from[0] + Math.cos(R.ang) * d, R.from[1] + Math.sin(R.ang) * d]);
      }
      if (h.kind === 'one') {
        let deg = Math.round(h.ang * 180 / Math.PI + activeTurn()) % 360; if (deg < 0) deg += 360;
        const text = label(fmt(h.d), deg);
        o.hud = o.hud ? { ...o.hud, text: o.hud.text + '\n' + text } : { p: h.p, text };
      }
    },
  };
  function cancel() { if (pending) { T.clear(pending.h); pending = null; } }
  function watch(p) {
    if (pending && p && same(pending.p, p)) return;
    cancel();
    if (!p) return;
    const q = [p[0], p[1]];
    pending = { p: q, h: T.set(() => {
      pending = null;
      const i = tr.acquired.findIndex((a) => same(a, q));
      if (i >= 0) tr.acquired.splice(i, 1); else { tr.acquired.push(q); if (tr.acquired.length > max) tr.acquired.shift(); }
      redraw();
    }, delay) };
  }
  return tr;
}
