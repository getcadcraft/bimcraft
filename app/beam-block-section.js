/* SPDX-License-Identifier: Apache-2.0 */
/**
 * beam-block-section.js — a beam-and-block floor cut by a section view (0.13 MW.108). No DOM, millimetres. Read-only.
 *
 * The body in the file is the topping and one block under it, so a mesh cut shows two layers. This draws what is there instead, from
 * bbLayout's own beams and bays (the numbers the plan lines and the counts use), never from the mesh: the topping, each beam the section
 * line crosses (concrete hatch), the blocks between them (block hatch) and a filled edge strip (concrete). A cut ALONG the beams comes out of
 * the same arithmetic as one long band: concrete where the line runs inside a beam, block where it runs between two.
 *
 * Heights: the tops of beams and blocks are level, under the topping (so the topping is the counted volume). A beam is drawn as a
 * rectangle of its width and depth, not a maker's profile.
 *
 *   bbCut(poly, holes, frame, o, u) → { floor, beams, blocks, fills }   intervals [t0, t1] along the unit direction u from the point o
 *   beamBlockFloors(w, storey, keyBase) → the model's beam-and-block floors, each with its frame to the section's level
 *   beamBlockSection(view, floors, { dir, cut, box, scale }) → view     its cut faces for those floors replaced
 */
import { bbLayout, cleanBB } from './beam-block.js';
import { clipLine } from './floor-frame.js';
import { hatchSegments } from './drafting.js';
import { storeyLoops, readDerived } from './model-slabs.js';
import { readDrawnFloors } from './model-floors.js';
import { loopAt } from './model-rooms.js';
import { ids, mul4, inv4 } from './ifc-util.js';

/** The overlaps of two lists of intervals. */
const both = (A, B) => { const out = []; for (const [a0, a1] of A) for (const [b0, b1] of B) { const t0 = Math.max(a0, b0), t1 = Math.min(a1, b1); if (t1 - t0 > 1) out.push([t0, t1]); } return out; };
const sides = (b, w) => {
  const dx = b.b[0] - b.a[0], dy = b.b[1] - b.a[1], d = Math.hypot(dx, dy) || 1, nx = (-dy / d) * (w / 2), ny = (dx / d) * (w / 2);
  return [[b.a[0] + nx, b.a[1] + ny], [b.b[0] + nx, b.b[1] + ny], [b.b[0] - nx, b.b[1] - ny], [b.a[0] - nx, b.a[1] - ny]];
};

/** The part of a bay its blocks cover. An edge strip wider than a block (too narrow for another beam) holds one block's length against its beam. */
const laid = (bay, f) => {
  if (!bay.beam || bay.clear <= f.blockLength + 1e-6) return bay.poly;
  const [a, b, c, d] = bay.poly, k = f.blockLength / bay.clear, to = (p, q) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  return bay.beam === 'low' ? [a, b, to(b, c), to(a, d)] : [to(d, a), to(c, b), c, d];
};

export function bbCut(poly, holes, frame, o, u) {
  const f = cleanBB(frame), L = f ? bbLayout(poly, holes, f) : null;
  const out = { floor: [], beams: [], blocks: [], fills: [] };
  if (!L || L.error) return out;
  const line = (rings) => clipLine(o, u[0], u[1], rings);
  out.floor = line([poly, ...(holes || [])]);
  if (!out.floor.length) return out;
  for (const b of L.beams) out.beams.push(...both(line([sides(b, f.beamWidth)]), out.floor));
  for (const bay of L.bays) out[bay.kind === 'fill' ? 'fills' : 'blocks'].push(...both(line([laid(bay, f)]), out.floor));
  for (const k of ['beams', 'blocks', 'fills']) out[k].sort((p, q) => p[0] - q[0]);
  return out;
}

export function beamBlockFloors(w, storey, keyBase = 0) {
  const isBB = (f) => f.frame?.construction === 'beamblock' && !f.typeKey && !f.fa;
  let list = [];
  try {
    // most models have none: look at the property sets first, and read the floors' shapes only when there is one
    if (!ids(w.api, w.mid, 'IFCSLAB').some((id) => w.readPset(id, 'CadCraft_FloorFrame')?.Construction === 'beamblock')) return [];
    list = readDrawnFloors(w).filter(isBB).map((f) => ({ id: f.id, guid: f.guid, storey: f.storey, poly: f.points, holes: f.openings.map((h) => h.points), f }));
    const loops = new Map();
    for (const f of readDerived(w).floors.filter(isBB)) {
      if (!loops.has(f.storey)) loops.set(f.storey, storeyLoops(w, f.storey));
      const L = loops.get(f.storey), lp = loopAt(f.mode === 'building' ? L.outlines : L.rooms, f.seed);
      if (lp) list.push({ id: f.id, guid: f.guid, storey: f.storey, poly: lp.poly, holes: lp.holes || [], f });
    }
  } catch (e) { console.error(e); return []; }
  const I = inv4(w.storeyWorld(storey));
  return list.map((x) => {
    const T = mul4(I, w.storeyWorld(x.storey));
    return { key: keyBase + x.id, guid: x.guid, poly: x.poly, holes: x.holes, frame: x.f.frame, thickness: x.f.thickness, top: T[14] + x.f.offset, at: [T[12], T[13]], turn: [T[0], T[1]],
      tilted: Math.abs(T[2]) + Math.abs(T[6]) + Math.abs(T[8]) + Math.abs(T[9]) + Math.abs(T[10] - 1) > 1e-8 };
  });
}

const HATCH = { concrete: { pattern: 'concrete', per: 450 }, block: { pattern: 'cross', per: 60 } };   // `per`: view scale / per = the pattern's size, so it reads the same at every scale

export function beamBlockSection(view, floors, { dir, cut, box = null, scale = 50 } = {}) {
  if (!cut || !floors?.length) return view;
  const right = [dir[1], -dir[0]], cuts = [...view.cuts], warnings = [...(view.warnings || [])];
  let changed = false;
  for (const fl of floors) {
    if (!cuts.some((c) => c.key === fl.key)) continue;   // not cut here, or hidden
    if (fl.tilted) { warnings.push({ key: fl.guid, reason: 'unsupported-cut' }); continue; }
    const f = cleanBB(fl.frame);
    // the section line in the floor's own axes (a level may be moved or turned against the section's)
    const [c, s] = fl.turn, back = (v) => [c * v[0] + s * v[1], -s * v[0] + c * v[1]];
    const o = back([cut.o[0] - fl.at[0], cut.o[1] - fl.at[1]]), u = back(right), x0 = cut.o[0] * right[0] + cut.o[1] * right[1];
    const parts = bbCut(fl.poly, fl.holes, f, o, u);
    if (!parts.floor.length) continue;
    const tp = Math.min(f.topping, fl.thickness * 0.9), under = fl.top - tp, depth = fl.thickness - tp;
    const rows = [];
    const add = (part, spans, height, y1, kind) => {
      const loops = [];
      for (const [t0, t1] of spans) {
        const a = Math.max(x0 + t0, box?.x0 ?? -Infinity), b = Math.min(x0 + t1, box?.x1 ?? Infinity);
        const lo = Math.max(y1 - height, box?.y0 ?? -Infinity), hi = Math.min(y1, box?.y1 ?? Infinity);
        if (b - a > 1 && hi - lo > 0.01) loops.push([[a, lo], [b, lo], [b, hi], [a, hi]]);
      }
      if (!loops.length) return;
      const h = HATCH[kind];
      rows.push({ key: fl.key, guid: fl.guid, cls: 'IfcSlab', part, loops, scale, boundaries: [],
        layers: [{ index: 0, fill: 'none', polys: loops, color: '#ffffff', fillColor: '#333333', hatch: loops.flatMap((p) => hatchSegments(p, [], h.pattern, (scale || 50) / h.per)) }] });
    };
    add('topping', parts.floor, tp, fl.top, 'concrete');
    add('beam', parts.beams, Math.min(f.beamDepth, depth), under, 'concrete');
    add('block', parts.blocks, Math.min(f.blockDepth, depth), under, 'block');
    add('fill', parts.fills, Math.min(f.blockDepth, depth), under, 'concrete');
    for (let i = cuts.length - 1; i >= 0; i--) if (cuts[i].key === fl.key) cuts.splice(i, 1);
    cuts.push(...rows);
    changed = true;
  }
  return changed || warnings.length !== (view.warnings || []).length ? { ...view, cuts, warnings } : view;
}
