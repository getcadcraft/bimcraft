/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-snap.js — what the wall tools add to the plan (MW.1711): the lines of existing walls the pointer can catch, and the location line
 * drawn with the preview strip. No model access, no DOM.
 *
 *   wallSnapLines(wall, reference) → [{ off, pref, what, mid, anchor }]   for snapPoint()'s ctx.wallLines (model-tools.js)
 *       off    from the wall's centre line, to its left (mm)
 *       pref   0 the same kind of line as the one being drawn with · 1 the wall's own location line · 2 the rest
 *       what   the name of a line for the snap mark ('location' | 'coreFace' | 'coreCenter' | 'layer' | null)
 *       mid    the name of its middle ('faceMid' for a finish face, else `what`)
 *   pathLines(points, bulges, closed) → [[x0, y0, x1, y1]]   a path as straight pieces (arcs flattened)
 *   locationStrip(o, lines)           adds them to a plan overlay as dash-dot lines
 *   locationLegend(tool, el, text)    the sentence in the tool's hint, the first time a location line is shown
 */
import { locationOffset, CORELESS_LINE } from './model-walls.js';
import { flatPoly } from './model-arcs.js';

export const lineKind = (reference) => (reference === 'outside' ? 'exterior' : reference === 'inside' ? 'interior' : reference);
const FACE = ['exterior', 'interior'];

export function wallSnapLines(wall, reference) {
  if (!(wall.t > 0)) return [{ off: 0, pref: 0 }];
  const assembly = wall.ts ? null : wall.assembly, side = wall.extSide || 'left', lines = [];
  const add = (tag, off) => {
    if (!Number.isFinite(off)) return;
    let l = lines.find((x) => Math.abs(x.off - off) < 0.01);
    if (!l) { l = { off, tags: [] }; lines.push(l); }
    l.tags.push(tag);
  };
  add('center', 0);
  for (const r of FACE) add(r, locationOffset(r, wall.t, side));
  const hasCore = !!assembly?.layers?.some((l) => l.core);
  if (hasCore) for (const r of ['coreExterior', 'coreInterior', 'coreCenter']) add(r, locationOffset(r, wall.t, side, assembly));
  for (let k = 1; k < (assembly?.layers?.length || 0); k++) add('layer', locationOffset('layer' + k, wall.t, side, assembly));
  // the location lines: the one drawn with (a wall with no core stands in its finish line, as placement does) and the wall's own
  let drawn = lineKind(reference || 'center');
  if (!hasCore && CORELESS_LINE[drawn]) drawn = CORELESS_LINE[drawn];
  const own = wall.justification || 'center';
  const ownOff = locationOffset(own, wall.t, side, assembly) ?? locationOffset(CORELESS_LINE[own] || 'center', wall.t, side);
  const same = (l) => (FACE.includes(drawn) ? l.tags.some((x) => FACE.includes(x)) : l.tags.includes(drawn));
  return lines.map((l) => {
    const isOwn = Math.abs(l.off - ownOff) < 0.01;
    const what = l.tags.includes('coreExterior') || l.tags.includes('coreInterior') ? 'coreFace' : l.tags.includes('coreCenter') ? 'coreCenter'
      : isOwn && own !== 'center' ? 'location' : l.tags.includes('layer') && !l.tags.some((x) => FACE.includes(x) || x === 'center') ? 'layer' : null;
    const face = l.tags.some((x) => FACE.includes(x));
    return { off: l.off, pref: same(l) ? 0 : isOwn ? 1 : 2, what, mid: face && !what?.startsWith('core') ? 'faceMid' : what, anchor: face || l.tags.includes('center') };
  });
}

export function pathLines(points, bulges = [], closed = false) {
  const n = points.length, out = [];
  if (n < 2) return out;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = points[i], b = points[(i + 1) % n], bg = bulges[i] || 0;
    // flatPoly walks a, along the arc, b (its own closing edge is not listed)
    const P = bg ? flatPoly([[a[0], a[1], bg], [b[0], b[1]]]) : [a, b];
    for (let k = 0; k + 1 < P.length; k++) out.push([P[k][0], P[k][1], P[k + 1][0], P[k + 1][1]]);
  }
  return out;
}

export const LOCATION_DASH = [12, 3, 2, 3];
export function locationStrip(o, lines) {
  const segs = (o.guideSegs ||= []);
  for (const s of lines) segs.push({ s, dash: LOCATION_DASH, w: 1, location: true });
}

const SEEN = 'bimcraft.walls.locline';
let showing = null;
export function locationLegend(tool, el, text) {
  if (!el) return;
  let seen = false;
  try { seen = !!globalThis.localStorage?.getItem(SEEN); globalThis.localStorage?.setItem(SEEN, '1'); } catch { seen = false; }
  if (!seen) showing = tool; else if (showing !== tool) showing = null;
  if (showing === tool && !el.textContent.includes(text)) el.textContent = (el.textContent ? el.textContent + ' ' : '') + text;
}
