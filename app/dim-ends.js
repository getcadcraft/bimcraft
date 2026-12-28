/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dim-ends.js (MW.1687): the end of a dimension line and the dash lengths of the drawing's line kinds, one place for both.
 * DOM-free and without imports, so every renderer (screen, sheets, PDF, DWG and DXF, angle dimensions) can use it.
 *
 *   endShape(kind, size, q, u, n, into, unit) → { lines: [[p, p]…], fills: [[p…]…] }
 *     kind 'tick' | 'arrow' (filled) | 'open' | 'dot'; size in mm on paper (tick: the offset each way; arrow: its length;
 *     dot: its diameter); q the end point, u the unit vector along the dimension line, n the unit normal, into +1 for the
 *     first end and -1 for the second (an arrow's tip sits on q and its body lies toward the other end); unit = drawing units
 *     per paper mm. The tick is the 45° stroke BimCraft has always drawn.
 *
 * The project's choice is read from the file by drawing-standard.js and set here with setActiveDrawing(); a project with no
 * choice keeps the tick of 1 mm and the dashes of line-kinds.js.
 */
export const END_KINDS = ['tick', 'arrow', 'open', 'dot'];
export const END_SIZE = { tick: 1, arrow: 2.5, open: 2.5, dot: 1.2 };
export const DEFAULT_ENDS = Object.freeze({ kind: 'tick', size: 1 });
export const cleanEnds = (e) => {
  const kind = END_KINDS.includes(e?.kind) ? e.kind : 'tick', v = Number(e?.size);
  return { kind, size: v > 0 ? Math.max(0.3, Math.min(10, Math.round(v * 100) / 100)) : END_SIZE[kind] };
};
let active = { ends: DEFAULT_ENDS, dashes: {} };
export const setActiveDrawing = (d) => { active = { ends: d?.ends ? cleanEnds(d.ends) : DEFAULT_ENDS, dashes: d?.dashes || {} }; };
export const activeEnds = () => active.ends;
/** The project's dash (mm on paper) of a line kind, else `fallback` (today's). */
export const dashFor = (kind, fallback) => active.dashes[kind] || fallback;
export const hasDash = (kind) => !!active.dashes[kind];
/** Sheet items: the dashed lines of a kind the project's line types name take its dash (a pen that made a line solid keeps it). */
export function applyDashes(items) {
  for (const it of items) if (it.t === 'line' && it.lk && it.dash && !it.ownDash && active.dashes[it.lk]) it.dash = active.dashes[it.lk];
  return items;
}

/** The arrow's half width as a part of its length. */
const HALF = 1 / 6;
const DOT_SIDES = 20;
export function endShape(kind, size, q, u, n, into = 1, unit = 1) {
  const s = size * unit, out = { lines: [], fills: [] };
  if (kind === 'arrow' || kind === 'open') {
    const back = [q[0] + u[0] * s * into, q[1] + u[1] * s * into], h = s * HALF;
    const a = [back[0] + n[0] * h, back[1] + n[1] * h], b = [back[0] - n[0] * h, back[1] - n[1] * h];
    if (kind === 'arrow') out.fills.push([[q[0], q[1]], a, b]);
    else out.lines.push([a, [q[0], q[1]]], [[q[0], q[1]], b]);
  } else if (kind === 'dot') {
    out.fills.push(Array.from({ length: DOT_SIDES }, (_, i) => { const t = (i / DOT_SIDES) * Math.PI * 2; return [q[0] + Math.cos(t) * s / 2, q[1] + Math.sin(t) * s / 2]; }));
  } else {
    const t = [(u[0] - n[0]) * s, (u[1] - n[1]) * s];
    out.lines.push([[q[0] - t[0], q[1] - t[1]], [q[0] + t[0], q[1] + t[1]]]);
  }
  return out;
}
