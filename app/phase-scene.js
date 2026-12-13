/* SPDX-License-Identifier: Apache-2.0 */
// phase-scene.js — a plan scene shown through a phase view (0.14 MW.548): a plan placed on a sheet keeps its own phase view and may show
// the other phases pale. DOM-free, no imports: tools/bimcraft-test/phases-test.mjs (node bin/test-bimcraft.mjs --phases) runs it in Node.
//
//   PHASE_VIEWS = ['all', 'result', 'demo', 'existing']     the names phases-ui.js and views-bim.js use
//   cleanPhaseView(m) → one of PHASE_VIEWS (anything else, even '__proto__', is 'all': read data is never trusted)
//   phaseSceneOf(scene, mode, { pale }) → the scene to draw (the same object when nothing changes; else a copy, the model's scene is never edited)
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
export function phaseSceneOf(scene, mode, { pale = false } = {}) {
  const m = cleanPhaseView(mode);
  if (!scene || (m === 'all' && !pale)) return scene;
  const any = (scene.walls || []).some((w) => w.phase) || (scene.symbols || []).some((s) => s.phase);
  if (!any) return scene;   // a model with no phase set: nothing to separate
  const pick = (list) => {
    const out = [];
    for (const e of list || []) {
      const l = phaseLook(m, e.phase, pale);
      if (l === 'hidden') continue;
      out.push(l === 'pale' ? { ...e, pale: true, phase: undefined, pen: undefined } : e);
    }
    return out;
  };
  return { ...scene, walls: pick(scene.walls), symbols: pick(scene.symbols) };
}
