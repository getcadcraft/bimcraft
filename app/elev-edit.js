/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elev-edit.js — editing in elevation and section views (0.9 SU.1123, session `bim-views-09`): the plan's edit tools working in the
 * view's plane. No DOM: node bin/test-bimcraft.mjs --views09 --only s.
 *
 * A view's plane: x along the view's right ([dir.y, −dir.x], res-views.js), y = height above the ground level (elevations) or above
 * the section line's level (sections) — the same coordinates projectView draws in, so what is picked is what is drawn.
 *   frameOf(key, { levels, sections }) → { kind, key, dir, right, o, base (the level's elevation the view's y starts at), storey } | null
 *   toView(F, p, z) → [x, y]   fromView(F, x) → plan [x, y] on the view's plane (a section: on the section line; an elevation: x only)
 *   viewItemsOf(F, snap) → { walls: [{ guid, x0, x1, y0, y1, along: ±1 }], openings: [{ guid, wall, kind, x0, x1, y0, y1 }],
 *       levels: [{ guid, name, y }] }   the walls that face the view (within 10° of its plane) and their doors and windows; levels
 * Ops (each one undo step, all through model-ops.js, so walls rejoin and openings follow as in the plan):
 *   moveWallInView(F, guid, dx) · moveOpeningInView(F, snap, guid, dx, dy) (along its wall, and its sill) · moveLevelInView(guid, dz)
 *   wallInView(F, snap, { x0, x1, y }) → a wall drawn in a section's plane on the level at that height (from it to the next level)
 *   openingInView(F, snap, { wall, x, y, typeKey, sizeName }) → a door / window placed on a wall where it was clicked; sizeName({ Width, Height })
 *       names a size the file does not have yet, in the units the person works in (without it: whole mm)
 *   Notes: CadCraft_ViewNotes on the project, one IfcText per note ("note-<n>": JSON { view, x, y, text }) — drawn in the view and on
 *   its sheets (res-ui.js adds them to view.notes, comforts-views.js noteItems kind 'text').
 *   readViewNotes(w, key?) → [{ id, view, x, y, text }]   addViewNote({ view, x, y, text }) → op   changeViewNote(id, ch) → op
 *   removeViewNote(id) → op
 *   levelInView(F, snap, { y, name }) → a new level at the height clicked (y above the view's base), as tall as the gap to the level above
 *   Dimensions: CadCraft_ViewDims on the project, one IfcText per dimension ("dim-<n>": JSON { view, a: [x, y], b: [x, y], off }), `off` =
 *   mm of paper out from what it measures (+ above / left); level and wall edges are snapped to by snapTargets / snapTo. Drawn in the
 *   view and on its sheets (res-ui.js adds them to view.notes as { t: 'dim' }).
 *   readViewDims(w, key?) → [{ id, view, a, b, off, len }]   addViewDim({ view, a, b, off? }) → op   removeViewDim(id) → op
 *   removeViewItems({ dims: [id], notes: [id] }) → op   several at once, one undo step (MW.77)
 *   Errors: model.err.ev.view, model.err.ev.level, model.err.ev.wall, model.err.ev.note, model.err.ev.dim, model.err.ev.levelnear
 */
import { op, changeWall, changeOpening, changeLevel, newLevel, drawWalls, placeOpening, changeDerived, removeElements } from './model-ops.js';
import { ModelWriter } from './model-write.js';
import { readBeams, changeBeam, removeBeams } from './model-beams.js';
import { readColumns, changeColumn, removeColumns } from './model-columns.js';
import { readStairs, stairHeight, stairLayout, changeStair, removeStairs, stairErrorKey } from './res-stair.js';
import { readLevels } from './model-levels.js';
import { calloutRoot } from './views-model.js';   // MW.1486
import { readDerived } from './model-slabs.js';
import { pinGuardProps } from './pin-core.js';
import { ids } from './ifc-util.js';
import { elevationDirs } from './res-views.js';
import { sectionDir } from './res-sheets.js';
import { dot2 as dot } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)
import { clearOffset } from './model-openings.js';
import { openingType } from './opening-types.js';

export const NOTES_PSET = 'CadCraft_ViewNotes';
export const DIMS_PSET = 'CadCraft_ViewDims';
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const KEY_RE = /^elevation:(north|east|south|west)$|^section:[0-9A-Za-z_$]{22}$|^callout:callout-\d+$/;   // MW.1486: a callout of one of these edits as they do
export const isEditView = (k) => KEY_RE.test(String(k || ''));
/** MW.762: views that hold notes and dimensions: the above, and an unrolled elevation (which has no section plane to edit in). */
const holdsNotes = (k) => isEditView(k) || /^unrolled:unrolled-\d{1,4}$/.test(String(k || ''));

/** The frame of a view: `levels` [{ id, guid, elevation }], `sections` the section lines (res-sheets.js readSectionLines). */
export function frameOf(key, { levels, sections = [], callouts = [] }) {
  if (!isEditView(key)) return null;
  if (key.startsWith('callout:')) {   // MW.1486: the frame of the section or elevation it was drawn on, under its own key
    const r = calloutRoot(callouts, key.slice(8), new Set(), new Set(sections.map((s) => s.guid)));
    const F = r && (r.kind === 'section' || r.kind === 'elevation') ? frameOf(r.kind + ':' + r.ref, { levels, sections }) : null;
    return F ? { ...F, key } : null;
  }
  const ground = levels.find((l) => Math.abs(l.elevation) < 1) || levels.slice().sort((a, b) => Math.abs(a.elevation) - Math.abs(b.elevation))[0];
  if (key.startsWith('elevation:')) {
    const dir = elevationDirs[key.slice(10)];
    return { kind: 'elevation', key, dir, right: [dir[1], -dir[0]], o: [0, 0], base: ground?.elevation || 0, storey: ground?.id ?? null };
  }
  const sl = sections.find((s) => 'section:' + s.guid === key);
  if (!sl) return null;
  const { o, dir } = sectionDir(sl);
  const lv = levels.find((l) => l.id === sl.storey);
  return { kind: 'section', key, dir, right: [dir[1], -dir[0]], o, base: lv?.elevation || 0, storey: sl.storey, depth: sl.depth };
}
export const toView = (F, p, z) => [dot(p, F.right), z - F.base];
/** A plan point on the view's plane at view x: a section's line (o + right·(x − o·right)); an elevation has no depth (x only). */
export function fromView(F, x) {
  const k = x - dot(F.o, F.right);
  return [F.o[0] + F.right[0] * k, F.o[1] + F.right[1] * k];
}
const levelOf = (snap, id) => snap.levels.find((l) => l.id === id);

export function viewItemsOf(F, snap) {
  const walls = [], openings = [], seen = new Map();
  const sin10 = Math.sin(10 * Math.PI / 180);
  for (const w of snap.walls || []) {
    const d = [w.b[0] - w.a[0], w.b[1] - w.a[1]], L = Math.hypot(...d);
    if (L < 1) continue;
    const u = [d[0] / L, d[1] / L];
    if (Math.abs(dot(u, F.dir)) > sin10) continue;   // it does not face the view
    if (F.kind === 'section') {   // only what is behind the section line, up to its depth (0 = all)
      const m = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2], ahead = dot([m[0] - F.o[0], m[1] - F.o[1]], F.dir);
      if (ahead < -(w.t || 0) || (F.depth > 0 && ahead > F.depth + (w.t || 0))) continue;
    }
    const lv = levelOf(snap, w.storey), z0 = (lv?.elevation || 0) + (w.baseOffset || 0);
    const xa = toView(F, w.a, 0)[0], xb = toView(F, w.b, 0)[0];
    const it = { guid: w.guid, id: w.id, x0: Math.min(xa, xb), x1: Math.max(xa, xb), y0: z0 - F.base, y1: z0 - F.base + (w.height || lv?.height || 3000), along: Math.sign(dot(u, F.right)) || 1, xa, u };
    walls.push(it); seen.set(w.id, it);
  }
  for (const o of snap.openings || []) {
    const wv = seen.get(o.wall);
    if (!wv) continue;
    const w = snap.walls.find((x) => x.id === o.wall), lv = levelOf(snap, w.storey);
    const xs = wv.xa + wv.along * o.offset, xe = xs + wv.along * o.width;
    const y0 = (lv?.elevation || 0) - F.base + (o.sill || 0);
    openings.push({ guid: o.guid, wall: w.guid, kind: o.kind, x0: Math.min(xs, xe), x1: Math.max(xs, xe), y0, y1: y0 + o.height });
  }
  const levels = (snap.levels || []).map((l) => ({ guid: l.guid, id: l.id, name: l.name, y: l.elevation - F.base }));
  return { walls, openings, levels, ...kindItems(F, snap) };
}

// ------------------------------------------------------------------------------------------ floors, roofs, beams, columns, stairs (MW.515)
const SIN10 = Math.sin(10 * Math.PI / 180);
/** What else a view offers to pick: { slabs: [{ guid, kind: 'floor'|'roof', x0, x1, y0, y1 }], beams, columns, stairs }, each with its box in the view's
 *  plane (x along the view, y above its base). snap.beams / columns / stairs come from readKinds(w); snap.spans { guid: [x0, x1] } is how far a floor or roof
 *  reaches along the view (the UI works it out from the room loops). A beam carries `inPlane` (it lies in the view's plane within 10°: only then does it
 *  move or stretch along the view) and the x of its two ends. A section offers what is behind its line, up to its depth. */
export function kindItems(F, snap) {
  const out = { slabs: [], beams: [], columns: [], stairs: [] };
  const lv = (id) => levelOf(snap, id);
  const seen = (m, half) => {   // m: a plan point; is it in the part of the model this view shows?
    if (F.kind !== 'section') return true;
    const ahead = dot([m[0] - F.o[0], m[1] - F.o[1]], F.dir);
    return !(ahead < -half || (F.depth > 0 && ahead > F.depth + half));
  };
  const spans = snap.spans || {};
  for (const f of snap.derived?.floors || []) {
    const sp = spans[f.guid], l = lv(f.storey);
    if (!sp || !l) continue;
    const top = l.elevation + (f.offset || 0) - F.base;
    out.slabs.push({ guid: f.guid, kind: 'floor', storey: f.storey, x0: sp[0], x1: sp[1], y0: top - (f.thickness || 0), y1: top, offset: f.offset || 0 });
  }
  for (const r of snap.derived?.roofs || []) {
    const sp = spans[r.guid], wl = (snap.levels || []).find((x) => x.guid === r.walls);
    if (!sp || !wl) continue;
    const tall = (snap.walls || []).filter((x) => x.storey === wl.id).reduce((m, x) => Math.max(m, (x.baseOffset || 0) + (x.height || 0)), 0) || wl.height || 3000;
    const eave = wl.elevation + (r.plate > 0 ? r.plate : tall) - F.base;
    // MW.367: a barrel's crown is its rise; a mansard's top is the break plus its upper run (a pick box, like the gable guess)
    const half = (sp[1] - sp[0]) / 2, sh = r.shape;
    const rise = sh && (sh.kind === 'barrel' || sh.kind === 'profile') ? sh.rise + (r.thickness || 0) : sh && sh.kind === 'mansard' ? sh.brk + Math.max(0, half - sh.brk / Math.tan(sh.lower * Math.PI / 180)) * Math.tan(sh.upper * Math.PI / 180) : Math.tan(Math.min(80, Math.max(1, r.pitch || 20)) * Math.PI / 180) * half;   // to the ridge, taking the roof as a gable across the view (a pick box)
    out.slabs.push({ guid: r.guid, kind: 'roof', storey: wl.id, x0: sp[0], x1: sp[1], y0: eave, y1: eave + Math.max(rise, r.thickness || 100), eave: eave + F.base, level: wl.guid });
  }
  for (const b of snap.beams || []) {
    const l = lv(b.storey);
    if (!l) continue;
    const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]);
    if (L < 1 || !seen([(b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2], b.width || 0)) continue;
    const u = [(b.b[0] - b.a[0]) / L, (b.b[1] - b.a[1]) / L], xa = dot(b.a, F.right), xb = dot(b.b, F.right), pad = (b.width || 0) / 2 * Math.abs(dot(u, F.dir));
    const top = l.elevation + b.top - F.base, depth = b.depth > 0 ? b.depth : 300;
    const rise = b.endRise || 0;   // MW.1083: a sloped beam's box spans both ends
    out.beams.push({ guid: b.guid, x0: Math.min(xa, xb) - pad, x1: Math.max(xa, xb) + pad, y0: top - depth + Math.min(0, rise), y1: top + Math.max(0, rise), xa, xb, inPlane: !b.bulge && Math.abs(dot(u, F.dir)) <= SIN10 });
  }
  for (const c of snap.columns || []) {
    const l = lv(c.storey);
    if (!l || !seen(c.at, Math.max(c.width, c.depth || 0) / 2)) continue;
    const th = (c.angle || 0) * Math.PI / 180 - Math.atan2(F.right[1], F.right[0]), hw = (c.width || 0) / 2, hd = (c.shape === 'round' ? c.width : c.depth || c.width) / 2;
    const half = c.shape === 'round' ? hw : hw * Math.abs(Math.cos(th)) + hd * Math.abs(Math.sin(th)), x = dot(c.at, F.right);
    out.columns.push({ guid: c.guid, x0: x - half, x1: x + half, y0: l.elevation + (c.baseOffset || 0) - F.base, y1: l.elevation + c.h - F.base, base: l.elevation + (c.baseOffset || 0), top: l.elevation + c.h });
  }
  for (const st of snap.stairs || []) {
    const l = lv(st.storey);
    if (!l || !st.outline?.length) continue;
    const ps = st.outline.flat(), xs = ps.map((p) => dot(p, F.right));
    if (!ps.some((p) => seen(p, 0))) continue;
    out.stairs.push({ guid: st.guid, x0: Math.min(...xs), x1: Math.max(...xs), y0: l.elevation - F.base, y1: l.elevation + st.height - F.base, height: st.height, top: l.elevation + st.height });
  }
  return out;
}
/** What a view needs beyond the snapshot's walls: beams, columns and stairs (with the plan outline of each stair). */
export function readKinds(w) {
  const levels = readLevels(w), out = { beams: [], columns: [], stairs: [] };
  try { out.beams = readBeams(w); } catch (e) { out.beams = []; }
  try { out.columns = readColumns(w); } catch (e) { out.columns = []; }
  try {
    out.stairs = readStairs(w).map((st) => {
      const height = stairHeight(w, st, levels).height;
      let outline = [];
      try { outline = stairLayout({ ...st, height }).outline || []; } catch (e) { outline = []; }
      return { guid: st.guid, storey: st.storey, outline, height: height + (st.baseOffset || 0) };   // MW.1182: the top from the level
    });
  } catch (e) { out.stairs = []; }
  return out;
}
/** An op that reads the model first, then sends the edit the plan or Properties makes: `plan(w)` → the op to run. */
const planned = (plan) => (ed) => plan(new ModelWriter(ed.W, ed.api, ed.mid))(ed);
const byLevel = (levels, z) => levels.find((l) => Math.abs(l.elevation - z) < 1);

/** A floor up or down by dz (its Offset from its level, as Properties has it). `level` (a level's GlobalId): the floor ends level with that level's line. */
export function moveSlabInView(guid, dz, { level = null } = {}) {
  return planned((w) => {
    const f = readDerived(w).floors.find((x) => x.guid === guid);
    if (!f) refuse('model.err.gone');
    if (!Number.isFinite(dz)) refuse('model.err.length');
    const levels = readLevels(w), own = levels.find((l) => l.id === f.storey), to = level ? levels.find((l) => l.guid === level) : null;
    if (!own) refuse('model.err.nolevel');
    return changeDerived([guid], { offset: to ? to.elevation - own.elevation : (f.offset || 0) + dz });
  });
}
/** A roof's eave moved: `eave` is its height on the levels' scale (mm); it is kept as the roof's plate height above its walls' level. */
export function roofInView(guid, { eave }) {
  return planned((w) => {
    const r = readDerived(w).roofs.find((x) => x.guid === guid);
    if (!r) refuse('model.err.gone');
    const wl = readLevels(w).find((l) => l.guid === r.walls);
    if (!wl) refuse('model.err.nolevel');
    if (!Number.isFinite(eave) || eave - wl.elevation < 100) refuse('model.err.ev.eave');
    pinGuardProps(w, r.id, ['heightOffset']);
    return changeDerived([guid], { plate: Math.round(eave - wl.elevation) });
  });
}
/** A beam: dz up or down (its top offset), dx along the view (both ends, or only `end` 'a' | 'b': the beam gets longer or shorter). Along the view only
 *  while the beam lies in the view's plane within 10°; the columns it stands on and the joints follow as they do from the plan (changeBeam). */
export function moveBeamInView(F, guid, dx, dz, end = null) {
  return planned((w) => {
    const b = readBeams(w).find((x) => x.guid === guid);
    if (!b) refuse('model.err.gone');
    if (!Number.isFinite(dx || 0) || !Number.isFinite(dz || 0)) refuse('model.err.length');
    const ch = {};
    if (dx) {
      const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) || 1;
      if (b.bulge || Math.abs(((b.b[0] - b.a[0]) * F.dir[0] + (b.b[1] - b.a[1]) * F.dir[1]) / L) > SIN10) refuse('model.err.ev.beamplane');
      const m = (p) => [p[0] + F.right[0] * dx, p[1] + F.right[1] * dx];
      ch.a = end === 'b' ? b.a : m(b.a); ch.b = end === 'a' ? b.b : m(b.b);
    }
    if (dz) ch.topOffset = (b.topOffset || 0) + dz;
    if (!Object.keys(ch).length) refuse('model.err.length');
    return changeBeam(guid, ch);
  });
}
/** A column's base and top, as heights on the levels' scale (mm): the base is its Base offset; the top goes to the level it lands on (top level, offset 0),
 *  else the offset from its top level, else its height. */
export function columnEndsInView(guid, { base, top }) {
  return planned((w) => {
    const c = readColumns(w).find((x) => x.guid === guid);
    if (!c) refuse('model.err.gone');
    const levels = readLevels(w), me = levels.find((l) => l.id === c.storey);
    if (!me) refuse('model.err.nolevel');
    const ch = {};
    if (Number.isFinite(base)) ch.baseOffset = base - me.elevation;
    if (Number.isFinite(top)) {
      const hit = byLevel(levels, top), cur = c.topLevel ? levels.find((l) => l.guid === c.topLevel) : null;
      if (hit && hit.elevation > me.elevation) Object.assign(ch, { topLevel: hit.guid, topOffset: 0 });
      else if (cur && cur.elevation > me.elevation) ch.topOffset = top - cur.elevation;
      else Object.assign(ch, { topLevel: '', topOffset: 0, height: top - me.elevation });
    }
    return changeColumn(guid, ch);
  });
}
/** A stair's top: dz up or down (it then goes up a typed rise), or `level` (a level's GlobalId it runs to). The stair's rules are checked again: risers are
 *  recounted, and a height they refuse is refused with the rule's own message (the stair model's). */
export function stairTopInView(guid, dz, { level = null } = {}) {
  return planned((w) => {
    const st = readStairs(w).find((x) => x.guid === guid);
    if (!st) refuse('model.err.gone');
    if (!Number.isFinite(dz)) refuse('model.err.length');
    const levels = readLevels(w), me = levels.find((l) => l.id === st.storey), to = level ? levels.find((l) => l.guid === level) : null;
    if (!me) refuse('model.err.nolevel');
    if (to) {
      if (!(to.elevation > me.elevation + 100)) refuse('model.err.ev.stairtop');
      return changeStair(guid, { top: 'level', topLevel: to.guid });
    }
    return changeStair(guid, { top: 'rise', rise: stairHeight(w, st, levels).height + (st.baseOffset || 0) + dz });
  });
}
/** The picked floor, roof, beam, column or stair removed (one undo step). kind: 'floor' | 'roof' | 'beam' | 'column' | 'stair'. */
export function removeKindInView(kind, guid) {
  if (kind === 'beam') return removeBeams([guid]);
  if (kind === 'column') return removeColumns([guid]);
  if (kind === 'stair') return removeStairs([guid]);
  return removeElements({ derived: [guid] });
}
/** Where a dragged height catches: a level's line first, then the edges of what the view shows, within `tol` mm. → { y, what: 'level' | 'edge', name?, of? } | null */
export function catchHeight(items, y, tol, skip = null) {
  let best = null;
  for (const l of items.levels || []) if (Math.abs(l.y - y) <= tol && (!best || Math.abs(l.y - y) < Math.abs(best.y - y))) best = { y: l.y, what: 'level', name: l.name, guid: l.guid };
  if (best) return best;
  const edge = (it, of) => { if (it.guid === skip) return; for (const v of [it.y0, it.y1]) if (Math.abs(v - y) <= tol && (!best || Math.abs(v - y) < Math.abs(best.y - y))) best = { y: v, what: 'edge', of }; };
  for (const w of items.walls || []) edge(w, 'wall');
  for (const o of items.openings || []) edge(o, o.kind);
  for (const c of items.ceilings || []) edge(c, 'ceiling');   // MW.1720
  for (const k of ['slabs', 'beams', 'columns', 'stairs', 'curtains', 'ramps', 'footings']) for (const it of items[k] || []) edge(it, k === 'slabs' ? it.kind : k.slice(0, -1));
  return best;
}

export function moveWallInView(F, snap, guid, dx) {
  const w = snap.walls.find((x) => x.guid === guid);
  if (!w) refuse('model.err.gone');
  if (!Number.isFinite(dx)) refuse('model.err.length');
  const m = (p) => [p[0] + F.right[0] * dx, p[1] + F.right[1] * dx];
  return changeWall(guid, { a: m(w.a), b: m(w.b) });
}
export function moveOpeningInView(F, snap, guid, dx, dy) {
  const o = snap.openings.find((x) => x.guid === guid);
  if (!o) refuse('model.err.gone');
  const w = snap.walls.find((x) => x.id === o.wall);
  const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  const along = Math.sign(((w.b[0] - w.a[0]) * F.right[0] + (w.b[1] - w.a[1]) * F.right[1]) / (L || 1)) || 1;
  const to = Math.max(0, Math.min(L - o.width, o.offset + along * (dx || 0)));
  const ch = { offset: clearOffset(snap.walls, w, { ...o, offset: to }, { was: o, slide: true }) ?? to };   // a drag stops at a joining wall
  if (o.kind === 'window' && dy) ch.sill = Math.max(0, (o.sill || 0) + dy);
  return changeOpening(guid, ch);
}
export function moveLevelInView(snap, guid, dz) {
  const l = snap.levels.find((x) => x.guid === guid);
  if (!l) refuse('model.err.nolevel');
  if (!Number.isFinite(dz)) refuse('model.err.length');
  return changeLevel(guid, { elevation: l.elevation + dz });
}
/** A new level at height `y` in the view (snapped to 10 mm). Its height is the gap to the level above, else 3000. */
export function levelInView(F, snap, { y, name }) {
  if (!Number.isFinite(y)) refuse('model.err.length');
  const elevation = Math.round((y + F.base) / 10) * 10;
  if (snap.levels.some((l) => Math.abs(l.elevation - elevation) < 50)) refuse('model.err.ev.levelnear');
  const above = snap.levels.map((l) => l.elevation).filter((e) => e > elevation).sort((a, b) => a - b)[0];
  const height = above !== undefined ? above - elevation : 3000;
  const nm = String(name ?? '').trim() || ('Level ' + (snap.levels.length + 1));
  return newLevel({ name: nm, elevation, height });
}
/** The level a height in the view stands on (the highest at or below it). */
export function levelAt(F, snap, y) {
  const z = y + F.base;
  return snap.levels.slice().sort((a, b) => b.elevation - a.elevation).find((l) => l.elevation <= z + 1) || null;
}
export function wallInView(F, snap, { x0, x1, y, typeKey }) {
  if (F.kind !== 'section') refuse('model.err.ev.wall');   // an elevation has no depth to draw at
  if (!(Math.abs(x1 - x0) >= 100)) refuse('model.err.length');
  const lv = levelAt(F, snap, y);
  if (!lv) refuse('model.err.ev.level');
  return drawWalls({ storey: lv.guid, segs: [{ a: fromView(F, x0), b: fromView(F, x1) }], ...(typeKey ? { typeKey } : {}) });
}
export function openingInView(F, snap, { wall, x, y, typeKey, width = 900, sizeName = null }) {
  const it = viewItemsOf(F, snap).walls.find((w) => w.guid === wall);
  if (!it) refuse('model.err.ev.wall');
  const w = snap.walls.find((q) => q.guid === wall), L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  const at = Math.max(0, Math.min(L - width, (x - it.xa) * it.along - width / 2));
  const lv = levelOf(snap, w.storey);
  const sill = Math.max(0, y + F.base - (lv?.elevation || 0));
  const type = openingType(typeKey), win = /^win/.test(typeKey);
  const offset = clearOffset(snap.walls, w, { offset: at, width: type?.width || width, height: type?.height, sill: win ? sill : 0 }, { slide: true }) ?? at;   // clicked at a corner: beside the joining wall
  return placeOpening({ wall, typeKey, offset, face: 'left', ...(win ? { sill } : {}), sizeName: sizeName?.({ Width: type?.width, Height: type?.height }) });
}

// ------------------------------------------------------------------------------------------------ notes in the view
const cleanText = (s) => String(s ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, 400);
export function readViewNotes(w, key = null) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, NOTES_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) {
    if (!/^note-\d+$/.test(id) || !v) continue;
    let o = null;
    try { o = JSON.parse(v); } catch (e) { o = null; }
    if (!o || !holdsNotes(o.view) || !Number.isFinite(o.x) || !Number.isFinite(o.y) || !cleanText(o.text)) continue;
    if (key && o.view !== key) continue;
    out.push({ id, view: o.view, x: o.x, y: o.y, text: cleanText(o.text) });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}
export function addViewNote(spec) {
  const S = { ...spec };
  let fixed = spec.id || null;
  return op((w) => {
    if (!holdsNotes(S.view)) refuse('model.err.ev.view');
    if (!cleanText(S.text) || !Number.isFinite(S.x) || !Number.isFinite(S.y)) refuse('model.err.ev.note');
    const pj = project(w), ps = w.readPset(pj, NOTES_PSET) || {};
    if (!fixed) { let n = 1; while (ps['note-' + n]) n++; fixed = 'note-' + n; }
    w.upsertPset(pj, NOTES_PSET, [[fixed, 'IFCTEXT', JSON.stringify({ view: S.view, x: Math.round(S.x), y: Math.round(S.y), text: cleanText(S.text) })]]);
    return { id: pj, ids: [], note: fixed };
  });
}
export function changeViewNote(id, ch) {
  const C = { ...ch };
  return op((w) => {
    const n = readViewNotes(w).find((x) => x.id === id);
    if (!n) refuse('model.err.gone');
    const nv = { view: n.view, x: Number.isFinite(C.x) ? C.x : n.x, y: Number.isFinite(C.y) ? C.y : n.y, text: C.text !== undefined ? cleanText(C.text) : n.text };
    if (!nv.text) refuse('model.err.ev.note');
    w.upsertPset(project(w), NOTES_PSET, [[id, 'IFCTEXT', JSON.stringify({ ...nv, x: Math.round(nv.x), y: Math.round(nv.y) })]]);
    return { id: project(w), ids: [] };
  });
}
export function removeViewNote(id) {
  return op((w) => {
    if (!readViewNotes(w).some((x) => x.id === id)) refuse('model.err.gone');
    w.upsertPset(project(w), NOTES_PSET, [[id, 'IFCTEXT', '']]);
    return { id: null, ids: [] };
  });
}

// ------------------------------------------------------------------------------------------------------ dimensions in the view
/** Where a dimension's ends catch: the x of every wall and opening edge, the y of every level, wall top and bottom, sill and head. */
export function snapTargets(items) {
  const xs = new Set(), ys = new Set();
  for (const w of items.walls) { xs.add(w.x0); xs.add(w.x1); ys.add(w.y0); ys.add(w.y1); }
  for (const o of items.openings) { xs.add(o.x0); xs.add(o.x1); ys.add(o.y0); ys.add(o.y1); }
  for (const l of items.levels) ys.add(l.y);
  return { xs: [...xs], ys: [...ys] };
}
/** `v` moved onto the nearest target within `tol` mm, else to the nearest 10 mm. */
export function snapTo(v, list, tol = 150) {
  let best = null;
  for (const q of list) if (Math.abs(q - v) <= tol && (best === null || Math.abs(q - v) < Math.abs(best - v))) best = q;
  return best !== null ? best : Math.round(v / 10) * 10;
}
const pt = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
export function readViewDims(w, key = null) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, DIMS_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) {
    if (!/^dim-\d+$/.test(id) || !v) continue;
    let o = null;
    try { o = JSON.parse(v); } catch (e) { o = null; }
    if (!o || !holdsNotes(o.view) || !pt(o.a) || !pt(o.b) || !Number.isFinite(o.off)) continue;
    if (key && o.view !== key) continue;
    out.push({ id, view: o.view, a: o.a, b: o.b, off: o.off, len: Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]) });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}
/** A horizontal or vertical dimension: the axis the two ends differ along most is kept, the other end made level with the first. */
export function addViewDim(spec) {
  const S = { ...spec };
  return op((w) => {
    if (!holdsNotes(S.view)) refuse('model.err.ev.view');
    if (!pt(S.a) || !pt(S.b)) refuse('model.err.ev.dim');
    const horiz = Math.abs(S.b[0] - S.a[0]) >= Math.abs(S.b[1] - S.a[1]);
    const a = [Math.round(S.a[0]), Math.round(S.a[1])], b = horiz ? [Math.round(S.b[0]), a[1]] : [a[0], Math.round(S.b[1])];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 10) refuse('model.err.ev.dim');
    const off = Number.isFinite(S.off) ? S.off : 8;
    const pj = project(w), ps = w.readPset(pj, DIMS_PSET) || {};
    let n = 1; while (ps['dim-' + n]) n++;
    const id = 'dim-' + n;
    w.upsertPset(pj, DIMS_PSET, [[id, 'IFCTEXT', JSON.stringify({ view: S.view, a, b, off })]]);
    return { id: pj, ids: [], dim: id };
  });
}
export function removeViewDim(id) {
  return op((w) => {
    if (!readViewDims(w).some((x) => x.id === id)) refuse('model.err.gone');
    w.upsertPset(project(w), DIMS_PSET, [[id, 'IFCTEXT', '']]);
    return { id: null, ids: [] };
  });
}
/** MW.77: several of a view's dimensions and notes removed in one step (what a box took). */
export function removeViewItems({ dims = [], notes = [] } = {}) {
  const D = [...dims], N = [...notes];
  return op((w) => {
    const haveD = new Set(readViewDims(w).map((x) => x.id)), haveN = new Set(readViewNotes(w).map((x) => x.id));
    if (!D.every((id) => haveD.has(id)) || !N.every((id) => haveN.has(id)) || !(D.length + N.length)) refuse('model.err.gone');
    if (D.length) w.upsertPset(project(w), DIMS_PSET, D.map((id) => [id, 'IFCTEXT', '']));
    if (N.length) w.upsertPset(project(w), NOTES_PSET, N.map((id) => [id, 'IFCTEXT', '']));
    return { id: null, ids: [] };
  });
}
