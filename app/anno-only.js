/* SPDX-License-Identifier: Apache-2.0 */
/**
 * anno-only.js (MW.77): "Annotations only": fade or hide the model in a view to check its tags, dimensions and notes. DOM-free.
 * Session state per open view, kept here and nowhere else: never written to the file, a view copy or a template.
 *
 *   annoState(key) → { mode: 'off' | 'fade' | 'hide', kind: 'all' | 'dims' | 'tags' | 'text' | 'marks', leftOut }  (leftOut: show the annotations the view leaves out, for the check)
 *   setAnnoState(key, patch) → the new state     clearAnnoState(key)
 *   applyAnnoOnly(scene, state) → a NEW scene (the one given is not changed): the model pass faded or taken out, the annotations
 *       of the chosen kind kept. 'off' returns the scene itself, so switching off gives back exactly what was drawn.
 *
 * What counts as an annotation in a plan scene (the one drawing code every renderer reads):
 *   dims   scene.dims (wall, grid and drawn dimensions); scene.annos of kind dim, chain, angle, spot
 *   text   scene.annos of kind text (notes, leaders)
 *   tags   scene.rooms with a polygon (a room's name and area; its fill is the model's and goes)
 *   marks  scene.grids, scene.symbols with `mark` (elevation and section marks) or `callout` (callout marks and bubbles),
 *          scene.rooms without a polygon (their letters and callout names)
 * Left with the model (not told apart cheaply): detail lines and hatches (scene.drafting), a point cloud, pictures and underlays,
 * and the door and window symbols (a door's tag is the room's, not the door's). Hide takes them out; fade greys the lines and
 * drops the hatches.
 */
export const ANNO_MODES = ['off', 'fade', 'hide'];
export const ANNO_KINDS = ['all', 'dims', 'tags', 'text', 'marks'];
export const FADE_GREY = '#c9cdd2';

const states = new Map();
const OFF = Object.freeze({ mode: 'off', kind: 'all', leftOut: false });
export function annoState(key) { return (key && states.get(key)) || OFF; }
export function setAnnoState(key, patch = {}) {
  if (!key) return OFF;
  const cur = annoState(key), next = { mode: cur.mode, kind: cur.kind, leftOut: !!cur.leftOut };
  if (typeof patch.leftOut === 'boolean') next.leftOut = patch.leftOut;
  if (ANNO_MODES.includes(patch.mode)) next.mode = patch.mode;
  if (ANNO_KINDS.includes(patch.kind)) next.kind = patch.kind;
  if (next.mode === 'off') states.delete(key); else states.set(key, next);
  return annoState(key);
}
export const clearAnnoState = (key) => { states.delete(key); };

const want = (kind, of) => kind === 'all' || kind === of;
const annoKindOf = (a) => (a.kind === 'text' ? 'text' : 'dims');

/** The model pass of a scene, taken out (hide) or flattened (fade); what is an annotation of the chosen kind stays. */
export function applyAnnoOnly(scene, state) {
  if (!scene || !state || state.mode === 'off') return scene;
  const { mode, kind } = state, fade = mode === 'fade';
  const out = { ...scene, annoOnly: mode, annoKind: kind };
  const hideModel = !fade;
  out.walls = hideModel ? [] : (scene.walls || []).map((w) => ({ key: w.key, guid: w.guid, poly: w.poly, pieces: w.pieces }));
  out.through = hideModel ? [] : (scene.through || []).map((w) => ({ ...w }));
  out.cut = hideModel ? [] : (scene.cut || []).map((c) => ({ key: c.key, segs: c.segs, loops: c.loops }));
  out.below = hideModel ? [] : (scene.below || []);
  out.above = hideModel ? [] : (scene.above || []);
  out.wallEdges = hideModel ? null : scene.wallEdges;
  out.drafting = hideModel ? [] : (scene.drafting || []).filter((d) => d.kind !== 'hatch');
  out.underlay = null; out.trace = null; out.cloud = null; out.pictures = [];
  // symbols: marks (kept for 'all' and 'marks'), everything else is the model's
  out.symbols = (scene.symbols || []).filter((s) => (s.mark || s.callout) ? want(kind, 'marks') : !hideModel)
    .map((s) => (s.mark || s.callout ? s : { key: s.key, guid: s.guid, lines: s.lines, arcs: s.arcs, thin: s.thin, dashed: s.dashed, poly: s.poly, box: s.box, roof: s.roof, under: s.under, solid: s.solid && [] }));
  out.rooms = (scene.rooms || []).filter((r) => (r.poly && !r.callout ? want(kind, 'tags') : want(kind, 'marks'))).map((r) => (r.poly ? { ...r, poly: null } : r));
  out.grids = want(kind, 'marks') ? scene.grids : [];
  out.dims = want(kind, 'dims') ? scene.dims : [];
  out.annos = (scene.annos || []).filter((a) => want(kind, annoKindOf(a)));
  return out;
}

/** The scene with the model pass out, for picking: what a click or a box may take while Annotations only is on. */
export function pickScene(scene) {
  if (!scene?.annoOnly) return scene;
  return { ...scene, walls: [], through: [], cut: [], below: [], above: [], symbols: (scene.symbols || []).filter((s) => s.mark || s.callout), drafting: [], dims: (scene.dims || []).filter((x) => x.anno), rooms: (scene.rooms || []).filter((r) => !r.poly && r.key) };
}
