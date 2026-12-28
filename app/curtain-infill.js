/* SPDX-License-Identifier: Apache-2.0 */
/**
 * curtain-infill.js — a door or a window set into one pane of a curtain system: the entry, which pane holds it, the rules, and the
 * boxes it is drawn with. No DOM, no IFC writing (model-curtain.js writes it): bin/test-bimcraft.mjs --curtain-infill runs it in Node.
 *
 * An entry is { at: [u, v] (mm in the system's own plane), kind 'door' | 'window', typeKey (opening-types.js), hand 'a' | 'b',
 * face 'left' | 'right', frame (mm), guid (the door's or window's GlobalId), mark }. It belongs to the pane whose cell holds `at`,
 * worked out each time the system is made, so grid lines can be added, moved and removed under it.
 *
 *   cleanInfill(value) → entries (untrusted text or list: bounded, unknown things dropped)
 *   placeInfill(c, layout, cut?) → [{ entry, why: '' | 'slope' | 'arc' | 'nopane' | 'taken' | 'shape' | 'roof' | 'base' |
 *                                    'doorsize' | 'winsize', cell, panel (index in the layout made), rect: { u0, u1, v0, v1 } }]
 *   paneAt(layout, at) → the pane of the layout that holds the point, or null
 *   infillSolids(entry, width, height, depth) → [{ box, style: 'outer' | 'leaf' | 'frame' | 'glass' }] in the opening's own axes
 *                                    (x along the pane, y across it toward the left face, z up)
 */
import { openingType } from './opening-types.js';

export const INFILL_MAX = 200;
export const FRAME_DEFAULT = 50, FRAME_MIN = 20, FRAME_MAX = 150;
export const DOOR_MIN = { width: 600, height: 1800 }, WINDOW_MIN = 300;
/** The kinds offered in a pane (the ones that need a wall around them, a pocket, a drum or a well are left out). */
export const INFILL_DOORS = ['door-single', 'door-double', 'door-french', 'door-sliding', 'door-bifold', 'door-pivot'];
export const INFILL_WINDOWS = ['win-fixed', 'win-casement', 'win-awning', 'win-single-hung', 'win-double-hung', 'win-slider', 'win-picture', 'win-transom', 'win-tiltturn'];
const GUID = /^[0-3][0-9A-Za-z_$]{21}$/;

export function cleanInfill(value) {
  let list = value;
  if (typeof value === 'string') { if (value.length > 100000) return []; try { list = JSON.parse(value); } catch (e) { return []; } }
  if (!Array.isArray(list)) return [];
  const out = [], seen = new Set();
  for (const e of list) {
    if (out.length >= INFILL_MAX) break;
    if (!e || typeof e !== 'object' || !Array.isArray(e.at)) continue;
    const at = [e.at[0], e.at[1]];
    if (!at.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e7)) continue;
    const kind = e.kind === 'door' || e.kind === 'window' ? e.kind : null;
    const offered = kind === 'door' ? INFILL_DOORS : INFILL_WINDOWS;
    if (!kind || !offered.includes(e.typeKey)) continue;
    if (typeof e.guid !== 'string' || !GUID.test(e.guid) || seen.has(e.guid)) continue;
    seen.add(e.guid);
    const f = Number(e.frame);
    out.push({ at, kind, typeKey: e.typeKey, hand: e.hand === 'b' ? 'b' : 'a', face: e.face === 'right' ? 'right' : 'left',
      frame: e.frame !== undefined && e.frame !== null && Number.isFinite(f) ? Math.max(FRAME_MIN, Math.min(FRAME_MAX, f)) : FRAME_DEFAULT,
      guid: e.guid, ...(typeof e.mark === 'string' && e.mark ? { mark: e.mark.slice(0, 20) } : {}) });
  }
  return out;
}

const bounds = (p) => { const us = p.map((q) => q[0]), vs = p.map((q) => q[1]); return { u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs) }; };
/** A polygon that is a rectangle square to the grid → its bounds, else null. */
export function rectOf(poly) {
  if (!poly || poly.length < 3) return null;
  const b = bounds(poly);
  let a = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; }
  const box = (b.u1 - b.u0) * (b.v1 - b.v0);
  return box > 0 && Math.abs(Math.abs(a) / 2 - box) <= Math.max(1, box * 1e-9) ? b : null;
}

export function paneAt(layout, at) {
  const [u, v] = at, T = layout.totals;
  return layout.panels.find((p) => {
    const b = bounds(p.cell);
    if (!(u >= b.u0 && (u < b.u1 || (b.u1 >= T.uMax - 1e-6 && u <= b.u1)) && v >= b.v0 && (v < b.v1 || (b.v1 >= T.vMax - 1e-6 && v <= b.v1)))) return false;
    // a cut cell (a gable): inside its outline, not only its bounds
    let inside = false;
    for (let i = 0, j = p.cell.length - 1; i < p.cell.length; j = i++) {
      const a = p.cell[i], c = p.cell[j];
      if ((a[1] > v) !== (c[1] > v) && u < (c[0] - a[0]) * (v - a[1]) / (c[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside || !!rectOf(p.cell);   // a rectangle's own edges count
  }) || null;
}

/** An upright, straight system: the only kind that takes a door or a window. */
export function standing(c) {
  if (Math.abs(Number(c.bulge) || 0) > 1e-9) return 'arc';
  return c.frame.y[2] > 0.999 && Math.abs(c.frame.x[2]) < 0.01 ? '' : 'slope';
}

export function placeInfill(c, L, cut = null) {
  const list = c.infill || [], bad = standing(c), used = new Set(), claimed = new Set();
  return list.map((entry) => {
    const out = { entry, why: '', cell: null, panel: -1, rect: null };
    const no = (why) => { out.why = why; return out; };
    if (bad) return no(bad);
    const p = paneAt(L, entry.at);
    if (!p) return no('nopane');
    out.cell = p.cell;
    if (used.has(p)) return no('taken');
    const cell = rectOf(p.cell), glass = rectOf(p.glass);
    if (!cell || !glass) return no('shape');
    let index;
    if (cut) {   // the layout a roof left: the pane must be there whole
      index = cut.panels.findIndex((q, k) => { const r = !claimed.has(k) && rectOf(q.glass); return r && ['u0', 'u1', 'v0', 'v1'].every((key) => Math.abs(r[key] - glass[key]) <= 1); });
      if (index < 0) return no('roof');
    } else index = L.panels.indexOf(p);
    const w = glass.u1 - glass.u0, h = glass.v1 - glass.v0;
    if (entry.kind === 'door') {
      if (cell.v0 > L.totals.vMin + 1) return no('base');
      if (w < DOOR_MIN.width - 1e-6 || h < DOOR_MIN.height - 1e-6) return no('doorsize');
    } else if (w < WINDOW_MIN - 1e-6 || h < WINDOW_MIN - 1e-6) return no('winsize');
    used.add(p); claimed.add(index);
    out.panel = index; out.rect = glass;
    return out;
  });
}

const LEAF = 44.45, STILE = 90, BOTTOM = 200, SASH = 45, GLASS = 6;
export function infillSolids(entry, width, height, depth) {
  const type = openingType(entry.typeKey), door = entry.kind === 'door', out = [];
  const box = (x0, y0, z0, x1, y1, z1, style) => { if (x1 - x0 > 0.01 && y1 - y0 > 0.01 && z1 - z0 > 0.01) out.push({ box: [x0, y0, z0, x1, y1, z1], style }); };
  const f = Math.min(entry.frame, width / 4, height / 4), y0 = -depth / 2, y1 = depth / 2;
  box(0, y0, 0, f, y1, height, 'outer'); box(width - f, y0, 0, width, y1, height, 'outer'); box(f, y0, height - f, width - f, y1, height, 'outer');
  if (!door) box(f, y0, 0, width - f, y1, f, 'outer');
  const x0 = f, x1 = width - f, z0 = door ? 0 : f, z1 = height - f, s = entry.face === 'right' ? -1 : 1, lt = Math.min(LEAF, depth);
  /** A glazed leaf (or sash) from a to b at y = ya … yb: two stiles, a top and a bottom rail, the glass between. */
  const leaf = (a, b, ya, yb, member, bottom, style, mid = null) => {
    const m = Math.min(member, (b - a) / 4, (z1 - z0) / 4), bt = Math.min(bottom, (z1 - z0) / 4), gy = (ya + yb) / 2;
    box(a, ya, z0, a + m, yb, z1, style); box(b - m, ya, z0, b, yb, z1, style);
    box(a + m, ya, z1 - m, b - m, yb, z1, style); box(a + m, ya, z0, b - m, yb, z0 + bt, style);
    if (mid !== null) box(a + m, ya, mid - m / 2, b - m, yb, mid + m / 2, style);
    box(a + m, gy - GLASS / 2, z0 + bt, b - m, gy + GLASS / 2, z1 - m, 'glass');
  };
  if (door) {
    const ya = type.pivot || type.bifold ? -lt / 2 : s > 0 ? y1 - lt : y0, yb = ya + lt, half = (x0 + x1) / 2;
    if (type.slide) { const t = Math.min(LEAF, depth / 2); leaf(x0, half + 25, -t, 0, STILE, BOTTOM, 'leaf'); leaf(half - 25, x1, 0, t, STILE, BOTTOM, 'leaf'); }
    else if (type.leaves === 2 || type.bifold) { const mid = type.glazed ? z0 + (z1 - z0) * 0.45 : null; leaf(x0, half - 1.5, ya, yb, STILE, BOTTOM, 'leaf', mid); leaf(half + 1.5, x1, ya, yb, STILE, BOTTOM, 'leaf', mid); }
    else leaf(x0, x1, ya, yb, STILE, BOTTOM, 'leaf');
  } else {
    const d = Math.min(LEAF, depth), ya = s > 0 ? y1 - d : y0, yb = ya + d;
    if (type.stile) { const half = (x0 + x1) / 2; leaf(x0, half, ya, yb, SASH, SASH, 'frame'); leaf(half, x1, ya, yb, SASH, SASH, 'frame'); }
    else if (type.casement || type.awning) leaf(x0, x1, ya, yb, SASH, SASH, 'frame');
    else if (type.rail) leaf(x0, x1, ya, yb, SASH, SASH, 'frame', (z0 + z1) / 2);
    else box(x0, (ya + yb) / 2 - GLASS / 2, z0, x1, (ya + yb) / 2 + GLASS / 2, z1, 'glass');   // fixed, picture, transom: the glass in the frame
  }
  return out;
}
