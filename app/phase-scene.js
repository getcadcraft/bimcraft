/* SPDX-License-Identifier: Apache-2.0 */
// phase-scene.js — a plan scene shown through a phase view (0.14 MW.548): a plan placed on a sheet keeps its own phase view and may show
// the other phases pale. DOM-free, no imports: tools/bimcraft-test/phases-test.mjs (node bin/test-bimcraft.mjs --phases) runs it in Node.
//
//   PHASE_VIEWS = ['all', 'result', 'demo', 'existing']     the names phases-ui.js and views-bim.js use
//   cleanPhaseView(m) → one of PHASE_VIEWS (anything else, even '__proto__', is 'all': read data is never trusted)
//   phaseProjection(view, phaseOfKey, mode, { pale }) → the same for a section or elevation (res-views.js projectView): pale lines go to
//       fadedLines / fadedCuts (thin grey), demolished ones to demoLines (dashed) and demoCuts
//   phaseSceneOf(scene, mode, { pale, edges }) → the scene to draw (the same object when nothing changes; else a copy, the model's scene is never edited)
//       walls[] and symbols[] carry `phase` ('existing' | 'demolish' | 'new'; none = unassigned, which counts as new)
//       result: demolition out · existing: the new work pale · demo: only the demolition solid, the existing pale, the new out
//       pale on: what the view would hide is drawn pale (`pale: true`: thin grey outline, no fill) instead of left out
const VIEWS = ['all', 'result', 'demo', 'existing'];
export const PHASE_VIEWS = VIEWS;
export const cleanPhaseView = (m) => (typeof m === 'string' && VIEWS.includes(m) ? m : 'all');
/** 'solid' | 'pale' | 'hidden' for an element of phase `ph` in view `mode`. */
export function phaseLook(mode, ph, pale = false) {
  const p = ph === 'existing' || ph === 'demolish' ? ph : 'new';
  let look = 'solid';
  switch (cleanPhaseView(mode)) {
    case 'result': look = p === 'demolish' ? 'hidden' : 'solid'; break;
    case 'existing': look = p === 'new' ? 'pale' : 'solid'; break;
    case 'demo': look = p === 'demolish' ? 'solid' : p === 'existing' ? 'pale' : 'hidden'; break;
    default: look = 'solid';
  }
  return look === 'hidden' && pale ? 'pale' : look;
}
export function phaseSceneOf(scene, mode, { pale = false, edges = null } = {}) {
  const m = cleanPhaseView(mode);
  if (!scene || (m === 'all' && !pale)) return scene;
  const any = (scene.walls || []).some((w) => w.phase) || (scene.symbols || []).some((s) => s.phase);
  if (!any) return scene;   // a model with no phase set: nothing to separate
  let cut = false;   // a wall left out or drawn pale: the joined outline has to be made again
  const pick = (list, walls) => {
    const out = [];
    for (const e of list || []) {
      if (!walls && !e.guid) { out.push(e); continue; }   // a symbol that is no element (an elevation or section mark) is in every phase view
      const l = phaseLook(m, e.phase, pale);
      if (l !== 'solid' && walls) cut = true;
      if (l === 'hidden') continue;
      if (l === 'pale') out.push({ ...e, pale: true, phase: undefined, pen: undefined, layers: undefined });
      else out.push(!walls && m !== 'all' && e.phase === 'demolish' ? { ...e, demo: true } : e);   // a door or window to come out: dashed, as its wall
    }
    return out;
  };
  const out = { ...scene, walls: pick(scene.walls, true), symbols: pick(scene.symbols, false), phaseApplied: true };   // phaseApplied: the DWG writer (plan-cad.js) does not apply it twice
  if (cut && scene.wallEdges) {
    const solid = out.walls.filter((w) => !w.pale);
    out.wallEdges = !solid.length ? [] : edges ? edges(solid) : solid.flatMap((w) => w.pieces || [w.poly]).filter((p) => p?.length);
  }
  return out;
}
export function phaseProjection(view, phaseOfKey, mode, { pale = false } = {}) {
  const m = cleanPhaseView(mode);
  if (!view || m === 'all' || !(view.lines || view.cuts) || typeof phaseOfKey !== 'function') return view;
  const lookOf = (key) => (key === undefined || key === null ? 'solid' : phaseLook(m, phaseOfKey(key), pale));
  const lines = [], fadedLines = [...(view.fadedLines || [])], demoLines = [], cuts = [], fadedCuts = [...(view.fadedCuts || [])], demoCuts = [];
  for (const l of view.lines || []) {
    const k = lookOf(l[4]);
    if (k === 'hidden') continue;
    if (k === 'pale') fadedLines.push(l); else if (l[4] !== undefined && l[4] !== null && phaseOfKey(l[4]) === 'demolish') demoLines.push(l); else lines.push(l);
  }
  for (const c of view.cuts || []) {
    const k = lookOf(c.key);
    if (k === 'hidden') continue;
    if (k === 'pale') { fadedCuts.push({ key: c.key, loops: c.loops, faded: true }); continue; }
    cuts.push(c);
    if (phaseOfKey(c.key) === 'demolish') demoCuts.push({ key: c.key, loops: c.loops });
  }
  const out = { ...view, lines, cuts, fadedLines, demoLines, fadedCuts, demoCuts };
  if (view.faces) out.faces = view.faces.filter((f) => lookOf(f.key) === 'solid');
  return out;
}
