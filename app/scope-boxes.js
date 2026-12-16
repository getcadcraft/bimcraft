/* SPDX-License-Identifier: Apache-2.0 */
/**
 * scope-boxes.js — scope boxes (MW.656): a named box on plan with a level range that plans crop to and that grids and levels
 * show inside. No DOM: tools/bimcraft-test/scope-boxes-test.mjs runs it in Node.
 * Kept in the IFC as property sets other programs ignore (one undo step per change):
 *   on the project CadCraft_ScopeBoxes  one IfcText per box ("box-<n>"): JSON { name, at [x, y] (its middle, world mm),
 *                                       w, h (mm, before turning), angle (degrees), bottom, top (level GlobalIds, '' = open) }
 *   on the project CadCraft_ShowIn      one IfcText per thing that follows a box, its value the box's id:
 *                                       'crop:<view key>' (a plan, ceiling plan or duplicated view crops to the box),
 *                                       'grid:<tag>' and 'level:<GlobalId>' (that grid line / level shows only inside it)
 * A box that is deleted takes its rows with it, so what followed it shows everywhere again / uses its own crop.
 */
import { op } from './model-ops.js';
import { ids, apply4, inv4 } from './ifc-util.js';

export const SCOPE_PSET = 'CadCraft_ScopeBoxes', SHOWIN_PSET = 'CadCraft_ShowIn';
export const MIN_SIDE = 100;
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const json = (s) => { try { const v = JSON.parse(s || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : NaN);
const norm = (deg) => { let d = ((Number(deg) % 360) + 360) % 360; if (d > 180) d -= 360; return Math.round(d * 1e6) / 1e6; };
const cosSin = (deg) => { const q = ((deg % 360) + 360) % 360; if (q % 90 === 0) return [[1, 0], [0, 1], [-1, 0], [0, -1]][q / 90]; return [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)]; };
const rot = (p, deg) => { const [c, s] = cosSin(deg); return [c * p[0] - s * p[1], s * p[0] + c * p[1]]; };

// ------------------------------------------------------------------------------------------------------------ reading
export function readScopeBoxes(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, SCOPE_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) {
    const b = json(v);
    if (!b || !/^box-\d+$/.test(id) || !Array.isArray(b.at)) continue;
    const at = [num(b.at[0]), num(b.at[1])], wd = num(b.w), h = num(b.h);
    if (!at.every(Number.isFinite) || !(wd >= MIN_SIDE) || !(h >= MIN_SIDE)) continue;
    out.push({ id, name: cleanName(b.name) || id, at, w: wd, h, angle: norm(num(b.angle) || 0), bottom: String(b.bottom || '').slice(0, 22), top: String(b.top || '').slice(0, 22) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id, undefined, { numeric: true }));
}
export function readShowIn(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, SHOWIN_PSET);
  return new Map(Object.entries(ps || {}).filter(([, v]) => v).map(([k, v]) => [k, String(v)]));
}

// ------------------------------------------------------------------------------------------------------------ geometry
/** A box (world mm) in a level's plan axes: M = the level's world matrix in mm (w.storeyWorld). → { c, w, h, angle } */
export function boxInPlan(box, M) {
  const Mi = inv4(M), p = apply4(Mi, box.at[0], box.at[1], 0);
  return { c: [p[0], p[1]], w: box.w, h: box.h, angle: norm(box.angle - Math.atan2(M[1], M[0]) * 180 / Math.PI) };
}
/** A plan point or direction of a level → world mm, and the plan angle → world angle. */
export function planBoxToWorld(plan, M) {
  const p = apply4(M, plan.c[0], plan.c[1], 0);
  return { at: [p[0], p[1]], w: plan.w, h: plan.h, angle: norm(plan.angle + Math.atan2(M[1], M[0]) * 180 / Math.PI) };
}
/** The corners, anticlockwise from the box's own lower left. */
export function boxCorners(b) {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const r = rot([i * b.w / 2, j * b.h / 2], b.angle); return [b.c[0] + r[0], b.c[1] + r[1]]; });
}
/**
 * The crop a plan turned `turn` degrees takes from a box, in the form views keep a crop (middle in plan axes, size along the
 * page): the box itself when it is square to the page, else the page rectangle around it.
 */
export function boxCrop(b, turn = 0) {
  const [c, s] = cosSin(b.angle + (turn || 0));
  const W = Math.abs(b.w * c) + Math.abs(b.h * s), H = Math.abs(b.w * s) + Math.abs(b.h * c);
  return [b.c[0] - W / 2, b.c[1] - H / 2, b.c[0] + W / 2, b.c[1] + H / 2];
}
/** The part of the line a → b inside the box, or null. */
export function clipToBox(a, b, box) {
  const L = (p) => rot([p[0] - box.c[0], p[1] - box.c[1]], -box.angle);
  const p = L(a), q = L(b), d = [q[0] - p[0], q[1] - p[1]];
  let t0 = 0, t1 = 1;
  for (const [i, half] of [[0, box.w / 2], [1, box.h / 2]]) {
    if (Math.abs(d[i]) < 1e-9) { if (Math.abs(p[i]) > half + 1e-6) return null; continue; }
    let u = (-half - p[i]) / d[i], v = (half - p[i]) / d[i];
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v);
  }
  if (!(t1 - t0 > 1e-9)) return null;
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return [at(t0), at(t1)];
}
/** Whether a level (an entry of the levels list, lowest first) lies in the box's level range. */
export function levelInRange(box, levels, guid) {
  const z = (g) => levels.find((l) => l.guid === g)?.elevation;
  const me = z(guid);
  if (me === undefined) return true;
  const lo = box.bottom ? z(box.bottom) : undefined, hi = box.top ? z(box.top) : undefined;
  return (lo === undefined || me >= lo - 0.5) && (hi === undefined || me <= hi + 0.5);
}
/** Where a box lies along an elevation's or section's horizontal axis `right` (world = plan of its level): [min, max]. */
export function boxSpan(box, right) {
  const xs = boxCorners(box).map((p) => p[0] * right[0] + p[1] * right[1]);
  return [Math.min(...xs), Math.max(...xs)];
}
/** A rectangle [x0, y0, x1, y1] cut into `across` × `down` parts, row by row from the top left. */
export function gridCells(rect, across, down) {
  const n = Math.max(1, Math.min(12, Math.round(across) || 1)), m = Math.max(1, Math.min(12, Math.round(down) || 1));
  const [x0, y0, x1, y1] = rect, w = (x1 - x0) / n, h = (y1 - y0) / m, out = [];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) out.push([x0 + i * w, y1 - (j + 1) * h, x0 + (i + 1) * w, y1 - j * h]);
  return out;
}
/**
 * Where neighbouring parts meet: rects [{ id, rect }] in page axes → [{ a, b, p0, p1 }]. Two parts meet when they touch or
 * overlap a little along one axis (less than a quarter of the smaller side) and share a stretch along the other; the match
 * line runs down the middle of the overlap. `a` is the part on the left (or below).
 */
export function matchLines(parts, gap = 10) {
  const out = [];
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const A = parts[i].rect, B = parts[j].rect;
    const over = [0, 1].map((k) => Math.min(A[k + 2], B[k + 2]) - Math.max(A[k], B[k]));
    const small = [0, 1].map((k) => Math.min(A[k + 2] - A[k], B[k + 2] - B[k]));
    for (const k of [0, 1]) {
      const o = 1 - k;
      if (over[k] < -gap || over[k] > small[k] / 4 || over[o] <= gap) continue;
      const at = (Math.max(A[k], B[k]) + Math.min(A[k + 2], B[k + 2])) / 2;
      const lo = Math.max(A[o], B[o]), hi = Math.min(A[o + 2], B[o + 2]);
      const first = A[k] + A[k + 2] <= B[k] + B[k + 2];
      const P = (t) => (k === 0 ? [at, t] : [t, at]);
      out.push({ a: parts[first ? i : j].id, b: parts[first ? j : i].id, axis: k, p0: P(lo), p1: P(hi) });
      break;
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------------ writing
/** Make or change a box: { id?, name, at, w, h, angle, bottom, top } (missing parts of a change stay). → op, result.box = id */
export function saveScopeBox(spec) {
  const S = JSON.parse(JSON.stringify(spec));
  let fixed = S.id || null;
  return op((w) => {
    const pj = project(w);
    const was = fixed ? readScopeBoxes(w).find((b) => b.id === fixed) : null;
    if (S.id && !was) refuse('model.err.sb.gone');
    if (!fixed) {
      const used = new Set(Object.entries(w.readPset(pj, SCOPE_PSET) || {}).filter(([, v]) => v).map(([k]) => k));
      let n = 1; while (used.has('box-' + n)) n++; fixed = 'box-' + n;
    }
    const nv = { ...was, ...S };
    const name = cleanName(nv.name);
    if (!name || readScopeBoxes(w).some((b) => b.id !== fixed && b.name === name)) refuse('model.err.sb.name');
    const at = [num(nv.at?.[0]), num(nv.at?.[1])];
    if (!at.every(Number.isFinite) || !(num(nv.w) >= MIN_SIDE) || !(num(nv.h) >= MIN_SIDE)) refuse('model.err.sb.small');
    const round = (x) => Math.round(x * 100) / 100;
    w.upsertPset(pj, SCOPE_PSET, [[fixed, 'IFCTEXT', JSON.stringify({ name, at: at.map(round), w: round(num(nv.w)), h: round(num(nv.h)), angle: norm(num(nv.angle) || 0), bottom: String(nv.bottom || ''), top: String(nv.top || '') })]]);
    return { id: pj, ids: [], box: fixed };
  });
}
export function deleteScopeBox(id) {
  return op((w) => {
    if (!readScopeBoxes(w).some((b) => b.id === id)) refuse('model.err.sb.gone');
    const pj = project(w);
    w.upsertPset(pj, SCOPE_PSET, [[id, 'IFCTEXT', '']]);
    const rows = [...readShowIn(w)].filter(([, v]) => v === id).map(([k]) => [k, 'IFCTEXT', '']);
    if (rows.length) w.upsertPset(pj, SHOWIN_PSET, rows);
    return { id: null, ids: [] };
  });
}
/** Inside a writer: rows [[key, boxId | '']]. */
export function setShowInIn(w, rows) {
  const have = readScopeBoxes(w), now = readShowIn(w);
  const out = [];
  for (const [key, box] of rows) {
    if (box && !have.some((b) => b.id === box)) refuse('model.err.sb.gone');
    if ((now.get(key) || '') !== (box || '')) out.push([key, 'IFCTEXT', box || '']);
  }
  if (out.length) w.upsertPset(project(w), SHOWIN_PSET, out);
}
export function setShowIn(rows) {
  const R = JSON.parse(JSON.stringify(rows));
  return op((w) => { setShowInIn(w, R); return { id: project(w), ids: [] }; });
}
/** A grid line renamed keeps what it follows (model-grids.js, inside its op). */
export function renameShowInGrid(w, from, to) {
  const v = readShowIn(w).get('grid:' + from);
  if (v && from !== to) w.upsertPset(project(w), SHOWIN_PSET, [['grid:' + from, 'IFCTEXT', ''], ['grid:' + to, 'IFCTEXT', v]]);
}
