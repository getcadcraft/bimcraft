/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elev-marks.js (MW.712): marks on doors, windows, walls and services in an ELEVATION or a SECTION, with "Tag like this one" and
 * "Tag all untagged" for the view. No DOM: Node runs it (tools/bimcraft-test/tag-like-test.mjs). The pointer is elev-marks-ui.js.
 *
 * A mark is kept with the view in the project: set CadCraft_ViewMarks on the project, one IfcText per mark ("vmark-<n>", JSON
 * { view, of, el: GlobalId, src, shape, leader, offset: [dx, dy] }). `offset` is view mm from the element's point IN THAT VIEW, which
 * is worked out again each time, so a mark moves with its element. The words are plan-marks.js's (the element's Mark or type name …).
 *
 * MW.601: a mark of a stair step (of 'step', el = the stair, step = the number, going / rise shown or not, num = made by Number risers,
 * at = its point when last saved): it follows the step through changes of the stair; a step or a stair that is gone reads "?" at `at`.
 *   numberPlan({ marks, seen, ctx, key, stair, choice, ratio }) → { specs, remove, n }   applyViewMarks(specs, ids) → op
 *
 * The element's point: a door or window's middle; a wall's face at 80 % of its height; a run's middle of its longest piece; a device's
 * place. Only what is SEEN in the view can be marked: inside a section's depth, and not behind a nearer wall (openings in that wall do
 * not count as a way through; floors and roofs do not hide anything here).
 *
 *   seenElements(F, snap, ctx, { bounds })  → [{ guid, of, el, x, y, w, h }]        F = elev-edit.js frameOf, ctx = markContext(w)
 *   markContext(w)                          → { walls, openings, names, services }
 *   readViewMarks(w, key?) · saveViewMarks([mark]) → op (new ones have no id) · removeViewMarks([id]) → op
 *   placeMarks(marks, seen, ratio)          → [{ …mark, x, y, to, text, size: { w, h } }]   marks whose element is seen and has words
 *   markAll({ seen, marks, kinds, … })      → { specs, counts }                     one new mark per unmarked element, moved apart
 *   markLike({ seen, marks, example, … })   → { specs, items, left, bad }            the example's place, shape, words and leader
 *   viewMarkNotes(placed)                   → notes for the sheets (comforts-views.js noteItems, type 'vmark')
 */
import { viewItemsOf, isEditView } from './elev-edit.js';
import { op } from './model-ops.js';
import { planContext } from './plan-annos.js';
import { readServices } from './service-marks-read.js';
import { readLevels } from './model-levels.js';
import { markText, srcFor, markSrcOf, defaultShape, MARK_OF, MARK_SHAPES, SERVICE_OF, stepText } from './plan-marks.js';
import { tagExample, tagLikePlan, clashes, nudge } from './tag-like.js';
import { markPaper } from './elev-mark-items.js';
import { ids } from './ifc-util.js';
import { tagHead, tagStyle, tagProps, secondText } from './tag-style.js';   // MW.748
import { tagWords } from './anno-symbols.js';
import { getDisplayUnits } from './model-units.js';
import { readStairSteps, stepInView, stepsChosen } from './stair-steps.js';   // MW.601
import { tagUnits } from './object-units.js';   // 0.13 MU.3: an element's own units

export const MARKS_PSET = 'CadCraft_ViewMarks';
export const VIEW_MARK_OF = MARK_OF;
const fin = Number.isFinite;
const pt = (p) => Array.isArray(p) && p.length === 2 && p.every(fin);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const isRun = (of) => of === 'duct' || of === 'pipe';
/** MW.1398: a saved 3D view's key is '3d:' + its name. Its marks keep `offset` in screen pixels (x right, y up) from the middle of the element. */
export const key3d = (name) => '3d:' + name;
export const is3dView = (k) => typeof k === 'string' && k.startsWith('3d:') && k.length > 3 && k.length <= 203;
export const viewKindOf = (key) => (String(key).startsWith('section:') ? 'section' : is3dView(key) ? '3d' : 'elevation');

export function markContext(w) {
  const levels = readLevels(w);
  const c = planContext(w, levels[0]?.id ?? null);
  const services = [];
  for (const l of levels) {
    try { const s = readServices(w, l.id); services.push(...s.runs, ...s.devices); } catch (e) { console.error(e); }
  }
  let stairs = [];
  try { stairs = readStairSteps(w, levels); } catch (e) { console.error(e); }
  tagUnits(c.ownUnits, stairs);
  return { walls: c.walls, openings: c.openings, names: c.materialNames, services, stairs };
}
/** What tells two marked things apart: the element, and for a stair the step too. */
export const keyOfMarked = (o) => (o.of === 'step' ? (o.guid || o.el) + '#' + o.step : o.guid || o.el);

// ---------------------------------------------------------------------------------------------------------------- what is seen
/** Every wall as a box in the view's plane with the depth of its nearest face: what can hide something behind it. */
export function occluders(F, snap) {
  const out = [];
  for (const w of snap.walls || []) {
    const d = [w.b[0] - w.a[0], w.b[1] - w.a[1]], L = Math.hypot(...d);
    if (L < 1) continue;
    const n = [-d[1] / L * (w.t || 0) / 2, d[0] / L * (w.t || 0) / 2];
    const ring = [[w.a[0] + n[0], w.a[1] + n[1]], [w.a[0] - n[0], w.a[1] - n[1]], [w.b[0] + n[0], w.b[1] + n[1]], [w.b[0] - n[0], w.b[1] - n[1]]];
    const xs = ring.map((p) => dot(p, F.right)), ds = ring.map((p) => dot([p[0] - F.o[0], p[1] - F.o[1]], F.dir));
    let near = Math.min(...ds);
    if (F.kind === 'section') { if (Math.max(...ds) <= 0) continue; near = Math.max(0, near); }
    const lv = (snap.levels || []).find((l) => l.id === w.storey), z0 = (lv?.elevation || 0) + (w.baseOffset || 0) - F.base;
    out.push({ guid: w.guid, x0: Math.min(...xs), x1: Math.max(...xs), y0: z0, y1: z0 + (w.height || lv?.height || 3000), near });
  }
  return out;
}
export const hidden = (occ, x, y, near, own) => occ.some((o) => o.guid !== own && o.near < near - 1 && x > o.x0 + 1 && x < o.x1 - 1 && y > o.y0 + 1 && y < o.y1 - 1);
/** The first of the sample points that no nearer wall covers. */
const firstSeen = (occ, samples, near, own, bounds) => samples.find(([x, y]) => (!bounds || (x >= bounds.x0 && x <= bounds.x1 && y >= bounds.y0 && y <= bounds.y1)) && !hidden(occ, x, y, near, own)) || null;

export function seenElements(F, snap, ctx, { bounds = null } = {}) {
  if (!F || !snap) return [];
  const items = viewItemsOf(F, snap), occ = occluders(F, snap), out = [];
  const nearOf = (guid) => occ.find((o) => o.guid === guid)?.near ?? 0;
  const wallEl = new Map((ctx.walls || []).map((w) => [w.guid, w])), openEl = new Map((ctx.openings || []).map((o) => [o.guid, o]));
  for (const o of items.openings) {
    const el = openEl.get(o.guid), own = o.wall;
    if (!el) continue;
    const mx = (o.x0 + o.x1) / 2, my = (o.y0 + o.y1) / 2, qx = (o.x1 - o.x0) / 4, qy = (o.y1 - o.y0) / 4;
    const p = firstSeen(occ, [[mx, my], [mx - qx, my], [mx + qx, my], [mx, my + qy], [mx, my - qy]], nearOf(own), own, bounds);
    if (p) out.push({ guid: o.guid, of: o.kind, el, x: p[0], y: p[1], w: o.x1 - o.x0, h: o.y1 - o.y0 });
  }
  for (const it of items.walls) {
    const el = wallEl.get(it.guid);
    if (!el || el.referenceIssue) continue;
    const at = (fx, fy) => [it.x0 + (it.x1 - it.x0) * fx, it.y0 + (it.y1 - it.y0) * fy];
    const samples = [];
    for (const fy of [0.8, 0.5, 0.92, 0.2]) for (const fx of [0.5, 0.3, 0.7, 0.12, 0.88]) samples.push(at(fx, fy));
    const p = firstSeen(occ, samples, nearOf(it.guid), it.guid, bounds);
    if (p) out.push({ guid: it.guid, of: 'wall', el, x: p[0], y: p[1], w: it.x1 - it.x0, h: it.y1 - it.y0 });
  }
  for (const s of ctx.services || []) {
    const lv = (snap.levels || []).find((l) => l.id === s.storey);
    if (!lv) continue;
    let plan = s.p, z = s.z || 0, length = 2 * (s.half || 300);
    if (isRun(s.of)) {
      let best = -1;
      for (let i = 0; i + 1 < s.pts.length; i++) {
        const a = s.pts[i], b = s.pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L > best) { best = L; plan = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; z = ((s.zs?.[i] || 0) + (s.zs?.[i + 1] || 0)) / 2; length = L; }
      }
    }
    if (!pt(plan)) continue;
    const depth = dot([plan[0] - F.o[0], plan[1] - F.o[1]], F.dir), half = s.half || 100;
    if (F.kind === 'section' && (depth < -half || (F.depth > 0 && depth > F.depth + half))) continue;
    const x = dot(plan, F.right), y = lv.elevation + z - F.base;
    const p = firstSeen(occ, [[x, y]], depth - half, null, bounds);
    if (p) out.push({ guid: s.guid, of: s.of, el: s, x, y, w: 2 * half, h: 2 * half, length });
  }
  for (const S of ctx.stairs || []) {   // MW.601: the steps of each stair, where their risers stand in this view
    const lv = (snap.levels || []).find((l) => l.id === S.storey);
    if (!lv) continue;
    for (const s of S.steps) {
      const v = stepInView(s, F, lv.elevation);
      if (F.kind === 'section' && (v.far < -1 || (F.depth > 0 && v.depth > F.depth + 1))) continue;
      const near = F.kind === 'section' ? Math.max(0, v.depth) : v.depth;
      if (!firstSeen(occ, [[v.x, v.y], [v.mid, v.y]], near, null, bounds)) continue;
      out.push({ guid: S.guid, step: s.k, of: 'step', el: { k: s.k, n: S.n, going: S.going, rise: S.rise, tread: s.tread, ...(S.ownUnits ? { ownUnits: S.ownUnits } : {}) }, x: v.x, y: v.y, side: v.side, w: v.box[2] - v.box[0], h: v.box[3] - v.box[1], box: v.box });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------- kept in the file
const clean = (o) => (o.of === 'step' ? {
  view: o.view, of: 'step', el: String(o.el), step: o.step, going: !!o.going, rise: !!o.rise, num: !!o.num, shape: MARK_SHAPES.includes(o.shape) ? o.shape : 'none', leader: !!o.leader,
  offset: [Math.round(o.offset[0]), Math.round(o.offset[1])], at: [Math.round(o.at[0]), Math.round(o.at[1])],
} : {
  view: o.view, of: o.of, el: String(o.el), src: srcFor(o.of, markSrcOf(o.src)), shape: MARK_SHAPES.includes(o.shape) ? o.shape : defaultShape(o.of), leader: !!o.leader,
  offset: [Math.round(o.offset[0]), Math.round(o.offset[1])],
});
const good = (o) => o && (isEditView(o.view) || (is3dView(o.view) && o.of !== 'step')) && (o.of === 'step' ? Number.isInteger(o.step) && o.step >= 1 && pt(o.at) : MARK_OF.includes(o.of)) && typeof o.el === 'string' && o.el && pt(o.offset);

export function readViewMarks(w, key = null) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, MARKS_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) {
    if (!/^vmark-\d+$/.test(id) || !v) continue;
    let o = null;
    try { o = JSON.parse(v); } catch (e) { o = null; }
    if (!good(o) || (key && o.view !== key)) continue;
    out.push({ id, ...clean(o) });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}
/** New marks (no id) and changed ones (with their id), in one step. */
export const saveViewMarks = (list) => applyViewMarks(list, []);
/** MW.1706: marks moved by their own [dx, dy] view mm ([{ id, by }]), in one step; `by` adds to where each stands when the op runs. */
export function moveViewMarks(moves) {
  const M = moves.map((m) => ({ id: m.id, by: [m.by[0], m.by[1]] }));
  return op((w) => {
    const have = new Map(readViewMarks(w).map((m) => [m.id, m]));
    if (!M.length || !M.every((m) => have.has(m.id))) refuse('model.err.gone');
    const pj = project(w);
    w.upsertPset(pj, MARKS_PSET, M.map(({ id, by }) => { const { id: _, ...m } = have.get(id); return [id, 'IFCTEXT', JSON.stringify(clean({ ...m, offset: [m.offset[0] + by[0], m.offset[1] + by[1]] }))]; }));
    return { id: pj, ids: [] };
  });
}
/** The same, taking the marks `gone` (their ids) away in the same step (MW.601: Number risers). */
export function applyViewMarks(list, gone = []) {
  const L = list.map((m) => ({ ...m })), G = [...gone];
  return op((w) => {
    if (!(L.length || G.length) || !L.every(good)) refuse('model.err.ev.mark');
    const pj = project(w), ps = w.readPset(pj, MARKS_PSET) || {};
    let n = 1;
    const rows = L.map((m) => {
      if (!m.id) { while (ps['vmark-' + n]) n++; m.id = 'vmark-' + n; n++; }   // the id stays with this op, so Redo makes the same one
      return [m.id, 'IFCTEXT', JSON.stringify(clean(m))];
    });
    for (const id of G) rows.push([id, 'IFCTEXT', '']);
    w.upsertPset(pj, MARKS_PSET, rows);
    return { id: pj, ids: [] };
  });
}
/** MW.1398: inside a writer run, the marks of the 3D view `from` follow it to the name `to`; no `to` (the view is deleted) takes them away. */
export function carry3dMarks(w, from, to = null) {
  const mine = readViewMarks(w, key3d(from));
  if (!mine.length) return 0;
  w.upsertPset(project(w), MARKS_PSET, mine.map(({ id, ...m }) => [id, 'IFCTEXT', to ? JSON.stringify(clean({ ...m, view: key3d(to) })) : '']));
  return mine.length;
}
export function removeViewMarks(list) {
  const L = [...list];
  return op((w) => {
    const have = new Set(readViewMarks(w).map((m) => m.id));
    if (!L.length || !L.every((id) => have.has(id))) refuse('model.err.gone');
    w.upsertPset(project(w), MARKS_PSET, L.map((id) => [id, 'IFCTEXT', '']));
    return { id: null, ids: [] };
  });
}

// ---------------------------------------------------------------------------------------------------------------- where they stand
export const textOf = (mark, e, ctx) => (!e ? '' : e.of === 'step' ? stepText(e.el, mark, e.el?.ownUnits || getDisplayUnits()) : markText(mark, { el: e.el, of: e.of, svc: SERVICE_OF.includes(e.of) ? e.el : null, names: ctx?.names || {} }));
/** The box of a mark in view mm: paper size × the view's ratio. */
export function sizeOf(text, shape, ratio) {
  const m = markPaper(text, shape);
  return { w: m.w * ratio, h: m.h * ratio };
}
/** A door's, window's or wall's mark stands on its point; a service's just above it. */
export function defaultViewOffset(e, size) {
  if (e.of === 'step') return [Math.round((e.side || -1) * (size.w / 2 + size.h / 4)), 0];   // beside the riser, on the clear side
  return SERVICE_OF.includes(e.of) ? [0, Math.round(e.h / 2 + size.h)] : [0, 0];
}
export const ratioOf = (view) => (view?.scale > 0 ? view.scale : 100);   // no scale of its own: sized for 1:100, so they stay apart there and on anything larger

function headWords(e) {
  const o = e.el, unit = getDisplayUnits();
  return tagWords(o, secondText({ width: o.width, height: o.height, sill: o.sill, mark: o.mark, typeName: o.typeName, ownUnits: o.ownUnits, props: o.guid ? tagProps(o.guid) : null }, tagStyle()[e.of], unit), unit);
}
export function placeMarks(marks, seen, ctx, ratio = 100) {
  const by = new Map(seen.map((e) => [keyOfMarked(e), e])), out = [];
  for (const m of marks) {
    const e = by.get(keyOfMarked(m));
    if (!e && m.of === 'step') {   // MW.601: a step (or its stair) that is gone says so where it stood; one only out of sight draws nothing
      const S = (ctx?.stairs || []).find((x) => x.guid === m.el);
      if (S && m.step <= S.n) continue;
      out.push({ ...m, leader: false, gone: true, x: m.at[0] + m.offset[0], y: m.at[1] + m.offset[1], to: m.at.slice(), text: '?', size: sizeOf('?', m.shape, ratio) });
      continue;
    }
    if (!e || e.of !== m.of) continue;
    const text = textOf(m, e, ctx);
    if (!text) continue;
    const fields = (e.of === 'door' || e.of === 'window') && tagHead(e.of) ? headWords(e) : null;   // MW.748: a tag head of your own reads them
    out.push({ ...m, x: e.x + m.offset[0], y: e.y + m.offset[1], to: [e.x, e.y], text, size: sizeOf(text, m.shape, ratio), ...(fields ? { fields } : {}) });
  }
  return out;
}
/**
 * MW.601 Number risers: the plain numbers of one stair in one view made to match the choice ('all' | 'fifth' | 'ends'). Numbers
 * already there and still wanted keep their place; a step with a tread tag of its own is left to it. → { specs (new), remove (ids), n }
 */
export function numberPlan({ marks, seen, key, stair, choice = 'all', ratio = 100 }) {
  const steps = seen.filter((e) => e.of === 'step' && e.guid === stair).sort((a, b) => a.step - b.step);
  if (!steps.length) return { specs: [], remove: [], n: 0 };
  const want = new Set(stepsChosen(steps[0].el.n, choice)), mine = marks.filter((m) => m.of === 'step' && m.el === stair);
  const have = new Set(mine.map((m) => m.step));
  const remove = mine.filter((m) => m.num && !want.has(m.step)).map((m) => m.id);
  const specs = steps.filter((e) => want.has(e.step) && !have.has(e.step)).map((e) => stepSpec(e, { key, num: true, ratio }));
  return { specs, remove, n: want.size };
}
/** A new mark of a seen step: its number alone (Number risers), or a tread tag with a leader and what is ticked. */
export function stepSpec(e, { key, going = false, rise = false, num = false, leader = false, shape = 'none', ratio = 100 }) {
  const spec = { view: key, of: 'step', el: e.guid, step: e.step, going, rise, num, shape, leader, offset: [0, 0], at: [e.x, e.y] };
  const size = sizeOf(textOf(spec, e, null), shape, ratio);
  spec.offset = num ? defaultViewOffset(e, size) : [Math.round((e.side || -1) * (size.w / 2 + 6 * ratio)), Math.round(5 * ratio)];   // a tag stands clear, up and out, on its leader
  return spec;
}
export const viewMarkNotes = (placed) => placed.map((m) => ({ t: 'vmark', x: m.x, y: m.y, to: m.to, s: m.text, shape: m.shape, leader: m.leader, of: m.of, el: m.el, ...(m.fields ? { fields: m.fields } : {}) }));
export const boxOfMark = (m) => [m.x - m.size.w / 2, m.y - m.size.h / 2, m.x + m.size.w / 2, m.y + m.size.h / 2];

// the items tag-like.js moves apart: the element's point is the seed, the box is the mark's own
const itemOf = (spec, e, ctx, ratio) => {
  const s = sizeOf(textOf(spec, e, ctx), spec.shape, ratio);
  return { target: e.guid, seed: [e.x, e.y], offset: spec.offset.slice(), size: { w: s.w, h: s.h, gap: s.h * 1.15 }, lines: [textOf(spec, e, ctx)] };
};

/**
 * "Tag all untagged" for the view: a new mark for every seen element of the ticked kinds that has none here. `taken` = boxes of what
 * else must not be covered (the elevation's own door and window tags). A run shorter than minRun is skipped and counted.
 */
export function markAll({ seen, marks, ctx, key, kinds = ['door', 'window', 'wall'], shape = 'auto', wallSrc = 'mark', leader = true, ratio = 100, taken = [], minRun = 600 } = {}) {
  const have = new Set(marks.map((m) => m.el)), counts = {}, list = [], specs = [];
  let skipped = 0, noKeynote = 0;   // MW.1093: wallSrc 'keynote' = every kind shows its keynote; one with none is left out and counted
  for (const of of MARK_OF) {
    if (!kinds.includes(of)) continue;
    counts[of] = 0;
    for (const e of seen.filter((x) => x.of === of).sort((a, b) => a.x - b.x || a.y - b.y)) {
      if (have.has(e.guid)) continue;
      if (isRun(of) && e.length < minRun) { skipped++; continue; }
      const spec = { view: key, of, el: e.guid, src: srcFor(of, wallSrc === 'keynote' ? 'keynote' : of === 'wall' ? markSrcOf(wallSrc) : 'mark'), shape: shape === 'auto' || !MARK_SHAPES.includes(shape) ? defaultShape(of) : shape, leader: !!leader, offset: [0, 0] };
      const text = textOf(spec, e, ctx);
      if (!text) { if (wallSrc === 'keynote') noKeynote++; continue; }
      spec.offset = defaultViewOffset(e, sizeOf(text, spec.shape, ratio));
      specs.push(spec); list.push(itemOf(spec, e, ctx, ratio)); counts[of]++;
    }
  }
  const others = [...placeMarks(marks, seen, ctx, ratio).map(boxOfMark), ...taken];
  const r = nudge(list, others);
  r.items.forEach((it, i) => { specs[i].offset = [Math.round(it.offset[0]), Math.round(it.offset[1])]; });
  return { specs, counts, skipped, noKeynote, stuck: r.stuck };
}

/**
 * "Tag like this one" in the view: the example mark's place (its offset from the element's point), shape, words and leader on the
 * other seen elements of its kind; `replace` moves the marked ones too. Parts left out take the tool's own default.
 */
export function markLike({ seen, marks, ctx, example, parts = {}, scope = 'view', replace = false, ratio = 100, key } = {}) {
  const view = viewKindOf(key);
  const ex = example && tagExample(example, view);
  if (!ex) return { specs: [], items: [], left: 0, bad: new Set() };
  if (example.of === 'step') return { specs: [], items: [], left: 0, bad: new Set() };   // MW.601: a step's mark is not copied
  const exEl = seen.find((e) => e.guid === example.el), typeOf = (e) => String(e?.el.typeKey || e?.el.typeName || e?.el.name || '');
  const candidates = seen.filter((e) => e.of !== 'step' && e.guid !== example.el && (scope !== 'type' || typeOf(e) === typeOf(exEl)) && (!isRun(e.of) || e.length >= 600))
    .map((e) => ({ guid: e.guid, kind: e.of, seed: [e.x, e.y] }));
  const tags = marks.map((m) => ({ guid: m.id, target: m.el, kind: m.of }));
  const plan = tagLikePlan({ view, example: ex, exampleGuid: example.id, parts: { place: parts.place !== false, size: false }, candidates, tags, replace });
  const specs = [], items = [];
  for (const it of plan.items) {
    const e = seen.find((x) => x.guid === it.target), old = it.existing ? marks.find((m) => m.id === it.existing) : null;
    const spec = {
      ...(old ? { id: old.id } : {}), view: key, of: e.of, el: e.guid,
      shape: parts.shape === false ? defaultShape(e.of) : example.shape, src: srcFor(e.of, parts.text === false ? 'mark' : example.src),
      leader: parts.leader === false ? false : example.leader, offset: it.offset,
    };
    const text = textOf(spec, e, ctx);
    if (!text) continue;
    if (parts.place === false) spec.offset = defaultViewOffset(e, sizeOf(text, spec.shape, ratio));
    specs.push(spec); items.push(itemOf(spec, e, ctx, ratio));
  }
  const changing = new Set(specs.map((s) => s.el));
  const fixed = placeMarks(marks.filter((m) => !changing.has(m.el)), seen, ctx, ratio).map(boxOfMark);
  return { specs, items, fixed, left: plan.left, bad: clashes(items, fixed) };
}
/** The clashing ones of a markLike plan moved to the nearest free place: → { specs, moved, stuck }. */
export function nudgeLike(plan) {
  const r = nudge(plan.items, plan.fixed);
  return { specs: plan.specs.map((s, i) => ({ ...s, offset: [Math.round(r.items[i].offset[0]), Math.round(r.items[i].offset[1])] })), moved: r.moved, stuck: r.stuck };
}
