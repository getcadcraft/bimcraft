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

const PLASTER = /plaster|gypsum|render|stucco|mortar|putty|lime|stone|brick|masonry|tile/i;
const CONCRETE = /concrete|cement|screed/i;
export function trimHatch(material, kind = 'trim') {
  const m = String(material || '');
  if (CONCRETE.test(m)) return { pattern: 'concrete', per: kind === 'trim' ? 1200 : 450 };
  if (PLASTER.test(m)) return { pattern: 'cross', per: kind === 'trim' ? 500 : 75 };
  return { pattern: 'diagonal', per: kind === 'trim' ? 500 : 75 };   // wood, metal, paint and the unnamed
}

export function sectionTrims(w, keyBase = 0) {
  const out = [];
  try { for (const s of readSweeps(w)) out.push({ key: keyBase + s.id, guid: s.guid, kind: 'trim', material: s.material || s.profile?.name || '' }); } catch (e) { /* none */ }
  try { for (const b of readBeams(w)) if (b.shape === 'profile') out.push({ key: keyBase + b.id, guid: b.guid, kind: 'beam', material: b.material }); } catch (e) { /* none */ }
  try { for (const c of readColumns(w)) if (c.shape === 'profile') out.push({ key: keyBase + c.id, guid: c.guid, kind: 'column', material: c.material }); } catch (e) { /* none */ }
  return out;
}

/** The hatch of cut loops: a loop inside one other loop is a hole of it (a hollow-core plank's cores stay open), so it is not hatched. MW.1081. */
function hatchLoops(loops, pattern, k) {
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
