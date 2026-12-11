/* SPDX-License-Identifier: Apache-2.0 */
/**
 * anno-only.js (MW.77): "Annotations only": fade or hide the model in a view to check its tags, dimensions and notes. DOM-free.
 * Session state per open view, kept here and nowhere else: never written to the file, a view copy or a template.
 *
 *   annoState(key) → { mode: 'off' | 'fade' | 'hide', kind: 'all' | 'dims' | 'tags' | 'text' | 'marks', leftOut }  (leftOut: show the annotations the view leaves out, for the check)
 *   setAnnoState(key, patch) → the new state     clearAnnoState(key)
 *   applyAnnoOnly(scene, state) → a NEW scene (the one given is not changed): the model pass faded or taken out, the annotations
 *       of the chosen kind kept. 'off' returns the scene itself, so switching off gives back exactly what was drawn.
 *   applyAnnoOnlyView(parts, state) → the same for a section or elevation: parts { lines, cuts, walls, openings, levels, notes, dims }
 *       (walls and openings are what a click can take). Levels are marks, notes are text, dimensions are dims.
 *   viewBoxPick(parts, [x0, y0, x1, y1]) → { dims: [id], notes: [id], levels: [guid] }: what a box takes in such a view (view mm);
 *       a dimension may carry `line` [[x, y], [x, y]], where its line is drawn.
 *
 * What counts as an annotation in a plan scene (the one drawing code every renderer reads):
 *   dims   scene.dims (wall, grid and drawn dimensions); scene.annos of kind dim, chain, angle, spot
 *   text   scene.annos of kind text (notes, leaders)
 *   tags   scene.rooms with a polygon (a room's name and area; its fill is the model's and goes)
 *   marks  scene.grids, scene.symbols with `mark` (elevation and section marks) or `callout` (callout marks and bubbles),
 *          scene.rooms without a polygon (their letters and callout names)
 * In a section or elevation view: level lines are marks, notes are text, dimensions are dims; the view draws no grid heads or tags.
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

/** A section or elevation: the model's lines and cut faces stay (fade) or go (hide) and are never picked; annotations by kind. */
export function applyAnnoOnlyView(parts, state) {
  if (!parts || !state || state.mode === 'off') return parts;
  const { mode, kind } = state, hide = mode === 'hide';
  return {
    ...parts, annoOnly: mode, annoKind: kind,
    lines: hide ? [] : parts.lines, cuts: hide ? [] : parts.cuts,
    walls: [], openings: [],
    levels: want(kind, 'marks') ? parts.levels : [],
    notes: want(kind, 'text') ? parts.notes : [],
    dims: want(kind, 'dims') ? parts.dims : [],
  };
}

/** What a box takes in a section or elevation: dimensions and notes with a point inside, level lines the box lies across. */
export function viewBoxPick(parts, [x0, y0, x1, y1]) {
  const inside = (p) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return {
    dims: (parts.dims || []).filter((d) => [d.a, d.b, ...(d.line ? [...d.line, mid(d.line[0], d.line[1])] : [mid(d.a, d.b)])].some(inside)).map((d) => d.id),
    notes: (parts.notes || []).filter((n) => inside([n.x, n.y])).map((n) => n.id),
    levels: (parts.levels || []).filter((l) => l.y >= y0 && l.y <= y1).map((l) => l.guid),
  };
}
