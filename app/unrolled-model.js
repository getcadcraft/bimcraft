/* SPDX-License-Identifier: Apache-2.0 */
/**
 * unrolled-model.js — the unrolled elevation (MW.762): a run of walls or a drawn path laid out flat at true length, with station
 * marks. No DOM: node tools/bimcraft-test/unrolled-test.mjs.
 * Kept in the IFC as one property set on the project that other programs ignore (one undo step per change):
 *   CadCraft_UnrolledViews  one IfcText per view ("unrolled-<n>", '' once deleted, so a number is never used again): JSON { name,
 *       walls: [GlobalIds] | pts: [[x, y, bulge]…] (plan mm; bulge = the arc from this point to the next), level (a level's GlobalId,
 *       drawn path only), side ('right' | 'left': where the viewer stands, going along the path), reverse, spacing (mm), depth (mm),
 *       cut? (true: cut along the middle, unrolled-cut.js; absent: the face view), beam? (a beam's GlobalId as the path; then cut,
 *       and pts holds its line as it was, for a reader that does not know the field) }
 * Distances are measured along the wall centre lines (arc length on a curved wall: nothing is cut into chords).
 *   readUnrolled(w) → [view]   saveUnrolled(spec) → op ({ unrolled: id })   deleteUnrolled(id) → op (off every sheet too)
 *   chainRun(walls) → [{ wall, rev }] | null   the walls in order end to end; null when they are not one run (a gap or a branch)
 *   unrolled(view, snap, { columns, units, cut: cutInput(w) }) → { ok, length, walls, openings (with their marks: tagged on screen and sheets), niches, levels, lines, stations, corners, groundY, stationY, bounds }
 *       x = the distance along the path (mirrored when seen from the left), y = height above the view's base level
 *   stationText(mm, units) → "0+012.500" (km + m; imperial: hundreds of feet + feet)
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { wallGeom } from './model-arcs.js';
import { readShape } from './wall-shape.js';
import { profileAt } from './walls/shape.js';
import { cutDrawing } from './unrolled-cut.js';   // MW.870
import { isMetric } from './model-units.js';
import { withAlt } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
import { commonUnits } from './object-units.js';   // 0.13 MU.3: units per object

export const UNROLLED_PSET = 'CadCraft_UnrolledViews';
export const SPACING_METRIC = 1000, SPACING_IMPERIAL = 3048, DEPTH_DEFAULT = 1000, MAX_STATIONS = 4000;
const ID = /^unrolled-\d{1,4}$/, GUID = /^[0-9A-Za-z_$]{22}$/, SHEETS = 'CadCraft_Sheets';
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const fin = (x, d) => (Number.isFinite(Number(x)) ? Number(x) : d);
const json = (s) => { try { const v = JSON.parse(s || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
export const isUnrolledKey = (k) => /^unrolled:unrolled-\d{1,4}$/.test(String(k || ''));

/** A stored or typed view, cleaned; null when it has no path. */
export function cleanUnrolled(o) {
  if (!o || typeof o !== 'object') return null;
  const beam = typeof o.beam === 'string' && GUID.test(o.beam) ? o.beam : '';
  const walls = !beam && Array.isArray(o.walls) ? o.walls.filter((g) => typeof g === 'string' && GUID.test(g)).slice(0, 500) : [];
  const pts = !walls.length && Array.isArray(o.pts) ? o.pts.slice(0, 500).filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p) => [p[0], p[1], fin(p[2], 0)]) : [];
  if (!walls.length && pts.length < 2) return null;
  return {
    name: String(o.name ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 60), ...(walls.length ? { walls: [...new Set(walls)] } : { pts }),
    // MW.870: cut along the middle. A beam as the path keeps its line in pts too: what an older BimCraft draws.
    ...(beam ? { beam, cut: true } : o.cut === true ? { cut: true } : {}),
    level: typeof o.level === 'string' && GUID.test(o.level) ? o.level : '', side: o.side === 'left' ? 'left' : 'right', reverse: o.reverse === true, ...(o.flood === false ? { flood: false } : {}),
    spacing: Math.max(100, Math.min(1e6, fin(o.spacing, SPACING_METRIC))), depth: Math.max(0, Math.min(1e5, fin(o.depth, DEPTH_DEFAULT))),
  };
}
export function readUnrolled(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, UNROLLED_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) {
    const c = ID.test(id) ? cleanUnrolled(json(v)) : null;
    if (c) out.push({ id, ...c });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}
export function saveUnrolled(spec) {
  const S = cleanUnrolled(spec), given = spec?.id;
  let fixed = given || null;
  return op((w) => {
    if (!S) refuse('model.err.un.path');
    const pj = project(w), ps = w.readPset(pj, UNROLLED_PSET) || {};
    if (fixed && !(ID.test(fixed) && ps[fixed])) { if (given) refuse('model.err.un.gone'); }
    if (!fixed) fixed = 'unrolled-' + (1 + Math.max(0, ...Object.keys(ps).filter((k) => ID.test(k)).map((k) => Number(k.slice(9)))));
    w.upsertPset(pj, UNROLLED_PSET, [[fixed, 'IFCTEXT', JSON.stringify(S)]]);
    return { id: pj, ids: [], unrolled: fixed };
  });
}
export function deleteUnrolled(id) {
  return op((w) => {
    if (!readUnrolled(w).some((v) => v.id === id)) refuse('model.err.un.gone');
    const pj = project(w), sheets = w.readPset(pj, SHEETS) || {}, rows = [];
    for (const [sid, v] of Object.entries(sheets)) {
      const s = /^sheet-\d+$/.test(sid) ? json(v) : null;
      if (!s?.views?.some((x) => x.kind === 'unrolled' && x.ref === id)) continue;
      s.views = s.views.filter((x) => !(x.kind === 'unrolled' && x.ref === id));
      rows.push([sid, 'IFCTEXT', JSON.stringify(s)]);
    }
    if (rows.length) w.upsertPset(pj, SHEETS, rows);
    w.upsertPset(pj, UNROLLED_PSET, [[id, 'IFCTEXT', '']]);
    return { id: pj, ids: [] };
  });
}

const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
/** The walls in order end to end (rev: run from b to a). The run starts at a free end of the first wall given when it has one. */
export function chainRun(walls) {
  if (!walls.length) return null;
  const tol = Math.max(...walls.map((w) => w.t || 0)) / 2 + 20;
  const ends = walls.flatMap((w, i) => [{ i, at: 0, p: w.a }, { i, at: 1, p: w.b }]);
  const near = (e) => ends.filter((f) => f.i !== e.i && dist(e.p, f.p) <= tol);
  if (ends.some((e) => near(e).length > 1)) return null;   // three walls meet: no single run
  let start = ends.find((e) => !near(e).length) || ends[0];
  const used = new Set(), out = [];
  while (start && !used.has(start.i)) {
    used.add(start.i);
    out.push({ wall: walls[start.i], rev: start.at === 1 });
    const far = ends.find((e) => e.i === start.i && e.at !== start.at);
    start = near(far).find((e) => !used.has(e.i)) || null;
  }
  return out.length === walls.length ? out : null;
}

/** One piece of the path: its length, and the point and unit tangent at a distance along it (in the path's direction). */
function piece(w, rev) {
  const g = wallGeom(w), L = g.L, ws = (s) => (rev ? L - s : s), sg = rev ? -1 : 1;
  return { L, rev, g, at: (s) => g.at(ws(s), 0), tan: (s) => { const t = g.tan(ws(s)); return [t[0] * sg, t[1] * sg]; }, local: (p) => { const q = g.param(p); return rev ? L - q.s : q.s; } };
}
/** The path of a view → { pieces: [{ L, s0, at, tan, wall?, rev }], L } | null (a wall gone, or the walls no longer one run). */
export function pathOf(view, snap) {
  let pieces;
  if (view.walls) {
    const walls = view.walls.map((g) => (snap.walls || []).find((w) => w.guid === g));
    if (walls.some((w) => !w)) return null;
    const run = chainRun(walls);
    if (!run) return null;
    pieces = run.map(({ wall, rev }) => ({ ...piece(wall, rev), wall }));
  } else {
    pieces = [];
    for (let i = 0; i + 1 < view.pts.length; i++) {
      const a = view.pts[i], b = view.pts[i + 1];
      if (dist(a, b) > 0.5) pieces.push(piece({ a: [a[0], a[1]], b: [b[0], b[1]], bulge: a[2] || 0 }, false));
    }
    if (!pieces.length) return null;
  }
  if (view.reverse) pieces = pieces.reverse().map((p) => (p.wall ? { ...piece(p.wall, !p.rev), wall: p.wall } : reversed(p)));
  let s0 = 0;
  for (const p of pieces) { p.s0 = s0; s0 += p.L; }
  return { pieces, L: s0 };
}
const reversed = (p) => ({ L: p.L, at: (s) => p.at(p.L - s), tan: (s) => { const t = p.tan(p.L - s); return [-t[0], -t[1]]; }, local: (q) => p.L - p.local(q) });

/** A plan point against the path → { s, off (+ = left of the way it runs), over (how far past the end of the piece), tan }. */
export function project2path(path, p) {
  let best = null;
  for (const pc of path.pieces) {
    const raw = pc.local(p), s = Math.max(0, Math.min(pc.L, raw)), q = pc.at(s), t = pc.tan(s);
    const d = dist(p, q);
    if (!best || d < best.d - 1e-9) best = { d, s: pc.s0 + s, off: (p[1] - q[1]) * t[0] - (p[0] - q[0]) * t[1], over: Math.abs((p[0] - q[0]) * t[0] + (p[1] - q[1]) * t[1]), tan: t };
  }
  return best;
}

const pad = (n, k) => String(n).padStart(k, '0');
export function stationText(mm, units) {
  const metric = isMetric(units), major = metric ? 1000 : 100, width = metric ? 3 : 2, places = metric ? 3 : 2;
  const k = 10 ** places, v = Math.round((mm / (metric ? 1000 : 304.8)) * k) / k;
  const hi = Math.floor(v / major), lo = Math.round((v - hi * major) * k) / k, whole = Math.floor(lo);
  const frac = lo - whole > 0.5 / k ? (lo - whole).toFixed(places).slice(1) : '';
  return hi + '+' + pad(whole, width) + frac;
}

/** A drawn path: the stretches of a wall that run along it, within `depth` beyond it. → { x: [[s0, s1]], keep(p) } */
function alongPath(path, view, wall) {
  const g = wallGeom(wall), far = view.side === 'right' ? 1 : -1, half = (wall.t || 0) / 2;
  const at = (ws) => {
    const q = project2path(path, g.at(ws, 0)), t = g.tan(ws), f = q.off * far;
    return { s: q.s, ok: q.over < 1 && Math.abs(t[0] * q.tan[0] + t[1] * q.tan[1]) > 0.9 && f >= -half - 50 && f <= view.depth + half };
  };
  const n = Math.max(8, Math.min(400, Math.ceil(g.L / 250))), runs = [];
  const edge = (good, bad) => { for (let i = 0; i < 40; i++) { const m = (good + bad) / 2; if (at(m).ok) good = m; else bad = m; } return good; };
  let from = null, prev = 0;
  for (let i = 0; i <= n; i++) {
    const ws = g.L * i / n, ok = at(ws).ok;
    if (ok && from === null) from = i ? edge(ws, prev) : ws;
    else if (!ok && from !== null) { runs.push([from, edge(prev, ws)]); from = null; }
    prev = ws;
  }
  if (from !== null) runs.push([from, g.L]);
  return { g, at, runs: runs.filter(([a, b]) => b - a > 10) };
}

/** The flat drawing of one view. */
export function unrolled(view, snap, { columns = [], units = 'mm', cut = null } = {}) {
  // MW.870: a beam picked as the path is followed where it is now; `cut` = unrolled-cut.js cutInput(w)
  if (view.beam) {
    const b = (cut?.beams || []).find((x) => x.guid === view.beam), lv = b && (snap.levels || []).find((l) => l.id === b.storey);
    view = { ...view, walls: undefined, pts: b ? [[b.a[0], b.a[1], b.bulge || 0], [b.b[0], b.b[1], 0]] : [], level: lv?.guid || '' };
  }
  const path = pathOf(view, snap);
  const levelsById = new Map((snap.levels || []).map((l) => [l.id, l]));
  if (!path) return { ok: false, length: 0, walls: [], openings: [], niches: [], levels: [], lines: [], stations: [], corners: [], groundY: 0, stationY: -500, bounds: { x0: -1000, x1: 1000, y0: -1000, y1: 1000 } };
  const L = path.L, flip = view.side === 'left', X = (s) => (flip ? L - s : s);
  const own = view.walls ? path.pieces.map((p) => levelsById.get(p.wall.storey)?.elevation || 0) : [];
  const chosen = (snap.levels || []).find((l) => l.guid === view.level);
  const base = own.length ? Math.min(...own) : chosen?.elevation || 0;
  const walls = [], openings = [], niches = [], lines = [], corners = [], shown = [];
  // the niches cut into the face the viewer looks at; `onward` = the wall runs the way the path does there, so the viewer's side is the same
  const addNiches = (wall, onward, from, to, xOf) => {
    const face = (view.side === 'right') === onward ? 'right' : 'left';
    for (const n of snap.niches || []) {
      const mid = n.offset + n.width / 2;
      if (n.wall !== wall.id || n.face !== face || mid < from || mid > to) continue;
      const y0 = (levelsById.get(wall.storey)?.elevation || 0) - base + (n.sill || 0), a = xOf(Math.max(from, n.offset)), b = xOf(Math.min(to, n.offset + n.width));
      const x0 = Math.min(a, b), x1 = Math.max(a, b), y1 = y0 + n.height, k = Math.min(40, (x1 - x0) / 4, (y1 - y0) / 4);
      niches.push({ x0, x1, y0, y1 });
      for (const d of [0, k]) lines.push([x0 + d, y0 + d, x1 - d, y0 + d], [x1 - d, y0 + d, x1 - d, y1 - d], [x1 - d, y1 - d, x0 + d, y1 - d], [x0 + d, y1 - d, x0 + d, y0 + d]);
    }
  };
  const addWall = (wall, xa, xb, rev) => {
    const y0 = (levelsById.get(wall.storey)?.elevation || 0) + (wall.baseOffset || 0) - base;
    walls.push({ guid: wall.guid, id: wall.id, x0: Math.min(xa, xb), x1: Math.max(xa, xb), y0, y1: y0 + wall.height, along: xb >= xa ? 1 : -1, xa, u: wallGeom(wall).tan(0), rev });
    return y0;
  };
  const addOpening = (wall, o, xa, xb) => {
    const y0 = (levelsById.get(wall.storey)?.elevation || 0) - base + (o.sill || 0), x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), y1 = y0 + o.height;
    openings.push({ guid: o.guid, wall: wall.guid, kind: o.kind, x0, x1, y0, y1, mark: o.mark || '', width: o.width, height: o.height, sill: o.sill || 0, typeName: o.typeName || '', ...(o.ownUnits ? { ownUnits: o.ownUnits } : {}) });
    lines.push([x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]);
    const k = Math.min(50, (x1 - x0) / 6, (y1 - y0) / 6), sill = o.kind === 'door' ? y0 : y0 + k;   // the frame's inner line
    lines.push([x0 + k, sill, x0 + k, y1 - k], [x0 + k, y1 - k, x1 - k, y1 - k], [x1 - k, y1 - k, x1 - k, sill]);
    if (o.kind !== 'door') lines.push([x0 + k, sill, x1 - k, sill]);
  };
  // a wall's top or bottom line between two places along it (ws), x from xOf(ws) → the heights at the two ends
  const edgeLine = (wall, y0, which, from, to, xOf) => {
    const sh = readShape(wall), line = sh.profile?.[which] || null, flat = which === 'top' ? wall.height : 0;
    const z = (s) => (line ? profileAt(line, s) : flat);
    const at = [from, ...(line || []).map((q) => q[0]).filter((s) => s > from && s < to), to];
    for (let i = 0; i + 1 < at.length; i++) lines.push([xOf(at[i]), y0 + z(at[i]), xOf(at[i + 1]), y0 + z(at[i + 1])]);
    return [y0 + z(from), y0 + z(to)];
  };
  const section = view.cut && cut ? cutDrawing(path, snap, cut, { base, baseLevel: (snap.levels || []).find((l) => l.elevation === base)?.id, X }) : null;
  if (section) {   // MW.870: the walls, openings and everything else come from the cut, not from the face looked at
    walls.push(...section.walls);
    openings.push(...section.openings);
    for (let i = 1; i < path.pieces.length; i++) {
      const u = path.pieces[i - 1].tan(path.pieces[i - 1].L), v = path.pieces[i].tan(0);
      if (Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) > 2 * Math.PI / 180) corners.push(path.pieces[i].s0);
    }
  } else if (view.walls) {
    let last = null;
    path.pieces.forEach((pc, i) => {
      const wall = pc.wall, W = pc.L, sOf = (ws) => pc.s0 + (pc.rev ? W - ws : ws), xOf = (ws) => X(sOf(ws));
      const y0 = addWall(wall, X(pc.s0), X(pc.s0 + W), pc.rev);
      const b = edgeLine(wall, y0, 'bottom', 0, W, xOf), t = edgeLine(wall, y0, 'top', 0, W, xOf);
      const ends = pc.rev ? { from: [b[1], t[1]], to: [b[0], t[0]] } : { from: [b[0], t[0]], to: [b[1], t[1]] };
      shown.push(wall);
      for (const o of snap.openings || []) if (o.wall === wall.id) addOpening(wall, o, xOf(o.offset), xOf(o.offset + o.width));
      addNiches(wall, !pc.rev, 0, W, xOf);
      const x = X(pc.s0);
      if (!last) lines.push([x, ends.from[0], x, ends.from[1]]);
      else {
        const u = path.pieces[i - 1].tan(path.pieces[i - 1].L), v = pc.tan(0), turn = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
        if (turn > 2 * Math.PI / 180) { corners.push(pc.s0); lines.push([x, Math.min(last[0], ends.from[0]), x, Math.max(last[1], ends.from[1])]); }
        else for (const k of [0, 1]) if (Math.abs(last[k] - ends.from[k]) > 0.5) lines.push([x, last[k], x, ends.from[k]]);   // walls that run on: no joint line, a step only
      }
      last = ends.to;
      if (i === path.pieces.length - 1) { const xe = X(L); lines.push([xe, ends.to[0], xe, ends.to[1]]); }
    });
  } else {
    for (let i = 1; i < path.pieces.length; i++) {
      const u = path.pieces[i - 1].tan(path.pieces[i - 1].L), v = path.pieces[i].tan(0);
      if (Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) > 2 * Math.PI / 180) corners.push(path.pieces[i].s0);
    }
    for (const wall of snap.walls || []) {
      const lv = levelsById.get(wall.storey);
      if (chosen && lv && Math.abs(lv.elevation - chosen.elevation) > 1) continue;
      const a = alongPath(path, view, wall);
      for (const [from, to] of a.runs) {
        const xOf = (ws) => X(a.at(ws).s), y0 = addWall(wall, xOf(from), xOf(to), false);
        const b = edgeLine(wall, y0, 'bottom', from, to, xOf), t = edgeLine(wall, y0, 'top', from, to, xOf);
        lines.push([xOf(from), b[0], xOf(from), t[0]], [xOf(to), b[1], xOf(to), t[1]]);
        shown.push(wall);
        addNiches(wall, a.at(to).s >= a.at(from).s, from, to, xOf);
        for (const o of snap.openings || []) {
          const mid = o.offset + o.width / 2;
          if (o.wall === wall.id && mid >= from && mid <= to) addOpening(wall, o, xOf(Math.max(from, o.offset)), xOf(Math.min(to, o.offset + o.width)));
        }
      }
    }
    for (const x of corners.map(X)) lines.push([x, 0, x, Math.max(0, ...walls.map((w) => w.y1))]);
  }
  // columns standing against the path, out to the depth beyond it
  const storeys = new Set(view.walls ? shown.map((w) => w.storey) : (snap.levels || []).filter((l) => !chosen || Math.abs(l.elevation - chosen.elevation) < 1).map((l) => l.id));
  for (const c of section ? [] : columns) {
    if (!storeys.has(c.storey) || !c.at) continue;
    const q = project2path(path, c.at), f = q.off * (flip ? -1 : 1), wide = c.width || 0;
    if (q.over > wide / 2 || f < -Math.max(wide, c.depth || 0) || f > view.depth) continue;
    const y0 = (levelsById.get(c.storey)?.elevation || 0) + (c.baseOffset || 0) - base, y1 = y0 + (c.h || 0), x0 = X(q.s) - wide / 2, x1 = x0 + wide;
    if (y1 > y0) lines.push([x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]);
  }
  const levels = (snap.levels || []).map((l) => ({ guid: l.guid, id: l.id, name: l.name, y: l.elevation - base }));
  const ground = (snap.levels || []).slice().sort((a, b) => Math.abs(a.elevation) - Math.abs(b.elevation))[0];
  const groundY = ground ? ground.elevation - base : 0;
  const low = Math.min(0, groundY, section ? section.low : 0, ...walls.map((w) => w.y0)), high = Math.max(2000, section ? section.high : 0, ...walls.map((w) => w.y1));
  const stationY = low - 400;
  // station marks: every `spacing`, the two ends and each corner; a regular label gives way to a near one of those
  const step = Math.max(view.spacing, L / MAX_STATIONS), marks = [0, ...corners, L];
  const stations = marks.map((s) => ({ s, x: X(s), text: stationText(s, units), main: true }));
  for (let k = 1; k * step < L - 0.5; k++) {
    const s = k * step, near = marks.some((m) => Math.abs(m - s) < Math.min(step * 0.45, 500));
    if (!marks.some((m) => Math.abs(m - s) < 0.5)) stations.push({ s, x: X(s), text: near ? '' : stationText(s, units), main: false });
  }
  stations.sort((a, b) => a.s - b.s);
  lines.push([0, stationY, L, stationY], ...stations.map((m) => [m.x, stationY, m.x, stationY - (m.main ? 200 : 120)]));
  return { ok: true, ...(section ? { cuts: section.cuts } : {}), length: L, walls, openings, niches, levels, lines, stations, corners, groundY, stationY, bounds: { x0: 0, x1: L, y0: stationY - 1100, y1: high } };
}

/** MU.3: the units the length of a view of picked walls is written in: theirs when they all have the same, else '' (the drawing's). */
export const unrolledUnits = (view, byGuid) => commonUnits((view.walls || []).map((g) => byGuid?.get(g) || ''));

/** The view as a sheet draws it (res-sheets.js viewItems): lines, the station words, level lines (`alt`: with a second unit, MU.2) and what was written in the view. */
export function unrolledSheetView(U, { fmt = (mm) => String(mm), alt = '', own = [], tag = null, floods = [] } = {}) {
  if (!U.ok) return { bounds: null, lines: [], notes: [], warnings: [] };
  const notes = [
    ...U.levels.filter((l) => l.y >= U.bounds.y0 && l.y <= U.bounds.y1 + 500).map((l) => ({ t: 'level', x0: 0, x1: U.length, y: l.y, name: l.name, text: withAlt(fmt, alt)(l.y), ...(alt ? { alt } : {}) })),
    ...U.stations.filter((m) => m.text).map((m) => ({ t: 'station', x: m.x, y: U.stationY - 200, text: m.text })),
    ...(tag ? U.openings.filter((o) => o.mark).map((o) => tag(o, (o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2)) : []),
    ...own,
    ...floods,   // MW.577
  ];
  return { bounds: { ...U.bounds }, lines: U.lines, ...(U.cuts ? { cuts: U.cuts, scale: 50 } : {}), notes, groundY: U.groundY, warnings: [] };
}
