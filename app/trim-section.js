/* SPDX-License-Identifier: Apache-2.0 */
/**
 * trim-section.js — MW.624: swept trims (IfcCovering from sweeps-model.js) and drawn-profile beams and columns, cut by a section view.
 * No DOM, millimetres, read-only. The cut OUTLINE is the mesh cut's own (the profile's true shape where the line crosses the run);
 * this adds the hatch by material, so on screen, on a sheet and in the PDF the cut shows as a hatched shape. Beyond the cut the
 * element stays projected lines, as before.
 *
 *   sectionTrims(w, keyBase) → [{ key, guid, kind: 'trim' | 'beam' | 'column', material }]   the elements that get a hatched cut
 *   trimHatch(material, kind) → { pattern, k }   the pattern for a material word (wood: diagonal, plaster and the like: cross, concrete: dots)
 *   trimSection(view, trims, { scale, box }) → view   the cut rows of those elements given a hatched layer
 */
import { hatchSegments } from './drafting.js';
import { inRing } from './profiles.js';
import { readSweeps } from './sweeps-model.js';
import { readBeams } from './model-beams.js';
import { readColumns } from './model-columns.js';

/** The closed loops [[x, y, z]…] where the level plane at z cuts a closed triangle mesh. */
export function cutLoops(tris, z) {
  const segs = [], key = (p) => Math.round(p[0] * 10) + ',' + Math.round(p[1] * 10);
  for (const t of tris) {
    const out = [];
    for (let i = 0; i < 3; i++) {
      const a = t[i], b = t[(i + 1) % 3];
      if ((a[2] >= z) !== (b[2] >= z)) { const f = (z - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, z]); }
    }
    if (out.length === 2 && key(out[0]) !== key(out[1])) segs.push(out);
  }
  const at = new Map(), used = new Set(), loops = [];
  segs.forEach((s, i) => { for (const p of s) { const k = key(p); if (!at.has(k)) at.set(k, []); at.get(k).push(i); } });
  for (let i = 0; i < segs.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    const loop = [segs[i][0]]; let end = segs[i][1];
    while (key(end) !== key(loop[0])) {
      const j = (at.get(key(end)) || []).find((n) => !used.has(n));
      if (j === undefined) break;
      used.add(j); loop.push(end); end = key(segs[j][0]) === key(end) ? segs[j][1] : segs[j][0];
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

const PLASTER = /plaster|gypsum|render|stucco|mortar|putty|lime|stone|brick|masonry|tile/i;
const CONCRETE = /concrete|cement|screed/i;
export function trimHatch(material, kind = 'trim') {
  const m = String(material || '');
  if (CONCRETE.test(m)) return { pattern: 'concrete', per: kind === 'trim' ? 1200 : 450 };
  if (PLASTER.test(m)) return { pattern: 'cross', per: kind === 'trim' ? 500 : 75 };
  return { pattern: 'diagonal', per: kind === 'trim' ? 500 : 75 };   // wood, metal, paint and the unnamed
}

const SOURCES = [];
/** Another module's elements that take the hatched cut: fn(w, keyBase) → [{ key, guid, kind, material }]. */
export function addTrimSource(fn) { SOURCES.push(fn); }
export function sectionTrims(w, keyBase = 0) {
  const out = [];
  for (const fn of SOURCES) try { out.push(...fn(w, keyBase)); } catch (e) { /* none */ }
  try { for (const s of readSweeps(w)) out.push({ key: keyBase + s.id, guid: s.guid, kind: 'trim', material: s.material || s.profile?.name || '' }); } catch (e) { /* none */ }
  try { for (const b of readBeams(w)) if (b.shape === 'profile') out.push({ key: keyBase + b.id, guid: b.guid, kind: 'beam', material: b.material }); } catch (e) { /* none */ }
  try { for (const c of readColumns(w)) if (c.shape === 'profile') out.push({ key: keyBase + c.id, guid: c.guid, kind: 'column', material: c.material }); } catch (e) { /* none */ }
  return out;
}

/** The hatch of cut loops: a loop inside one other loop is a hole of it (a hollow-core plank's cores stay open), so it is not hatched. MW.1081. */
export function hatchLoops(loops, pattern, k) {
  const inside = (a, b) => a !== b && inRing(a[0], b);
  const depth = loops.map((l) => loops.filter((o) => inside(l, o)).length);
  return loops.flatMap((p, i) => (depth[i] % 2 ? [] : hatchSegments(p, loops.filter((l, j) => depth[j] === depth[i] + 1 && inside(l, p)), pattern, k)));
}

export function trimSection(view, trims, { scale = 50, box = null } = {}) {
  if (!trims?.length || !view?.cuts?.length) return view;
  const by = new Map(trims.map((t) => [t.key, t]));
  let changed = false;
  const cuts = view.cuts.map((c) => {
    const t = by.get(c.key);
    if (!t || !c.loops?.length || c.layers) return c;
    const h = trimHatch(t.material, t.kind);
    const k = t.kind === 'trim' ? 0.1 : (scale || 50) / h.per;
    changed = true;
    return { ...c, trim: t.kind, boundaries: c.boundaries || [], layers: [{ index: 0, fill: 'none', polys: c.loops, color: '#ffffff', fillColor: '#333333', hatchSpec: { pattern: h.pattern, k }, hatch: hatchLoops(c.loops, h.pattern, k) }] };
  });
  void box;
  return changed ? { ...view, cuts } : view;
}
