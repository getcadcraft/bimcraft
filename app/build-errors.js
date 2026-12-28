/* SPDX-License-Identifier: Apache-2.0 */
/**
 * build-errors.js — the errors an edit left in the model (0.16 MW.1628): what BimCraft's edit tools put in their answers, what
 * model_errors_check lists and what the batch receipt shows. No DOM, Node-testable. Millimetres. Nothing is changed and nothing is refused.
 *
 *   buildErrors(ed, { only, storeys }) → [{ kind, guids, storey, figures, message, fix: { tool, args } }]
 *       kind 'zero_size'          a wall, floor, roof, beam, column, door or window with a thickness, height, length, width, depth or area under 1 mm
 *       kind 'opening_off_wall'   a door or window that does not fit its wall, has no wall or overlaps another one (modelaudit/interfaces.js openingRules)
 *       kind 'levels_same_height' two levels within 1 mm of each other
 *       kind 'walls_overlap'      two walls of one level that run over each other for more than 50 mm
 *   errorKey(e) → string          the same error read again has the same key
 *   newErrors(before, after)      the errors of `after` that `before` did not have
 *   checkBuild(ed) → errors       buildErrors, kept while the model is unchanged
 *
 * Only elements BimCraft's Draw tools know are read (an imported model's own elements are not).
 */
import { ModelWriter } from './model-write.js';
import { ids, val } from './ifc-util.js';
import { readWalls } from './model-walls.js';
import { readOpenings } from './model-openings.js';
import { readLevels } from './model-levels.js';
import { readBeams, BEAM_PSET } from './model-beams.js';
import { readColumns } from './model-columns.js';
import { FLOOR_PSET, ROOF_PSET } from './model-slabs.js';
import { DRAWN_PSET } from './model-floors.js';
import { readPhase } from './phases.js';
import { wallGeom } from './model-arcs.js';
import { openingRules } from './modelaudit/interfaces.js';
import { lenMark } from './model-units.js';
import { say } from './build-errors-words.js';

export const BUILD_ERROR_KINDS = ['zero_size', 'opening_off_wall', 'levels_same_height', 'walls_overlap'];
const ZERO = 1, SAME_LEVEL = 1, SHARED = 50, ANGLE = Math.sin(Math.PI / 180), SAMPLE = 25;
const r1 = (v) => Math.round(v * 10) / 10;

export const errorKey = (e) => e.kind + '|' + (e.figures?.reason || e.figures?.what || '') + '|' + [...e.guids].sort().join(',');
export function newErrors(before, after) {
  const had = new Set(before.map(errorKey));
  return after.filter((e) => !had.has(errorKey(e)));
}

const memo = new WeakMap();
export function checkBuild(ed) {
  const v = ed.api.file?.(ed.mid)?.version;
  if (v === undefined) return buildErrors(ed);
  const key = ed.mid + '/' + v + '/' + ed.changes.length, m = memo.get(ed);
  if (m && m.key === key) return m.errors;
  const errors = buildErrors(ed);
  memo.set(ed, { key, errors });
  return errors;
}

export function buildErrors(ed, { only = null, storeys = null } = {}) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid);
  const want = (k) => !only || !only.length || only.includes(k);
  const levels = readLevels(w), walls = readWalls(w);
  const byStorey = new Map(levels.map((l) => [l.id, l]));
  const levelName = (id) => byStorey.get(id)?.name || null;
  const inScope = (id) => !storeys || storeys.has(id);
  const out = [];
  // message(len) is the sentence with lengths formatted by `len`; the answer carries it in mm, and e.text(units) says it in the person's units
  const add = (kind, guids, storey, figures, message, fix) => {
    const e = { kind, guids, storey: levelName(storey), figures, message: message((mm) => lenMark(mm, 'mm')), fix };
    Object.defineProperty(e, 'text', { value: (units) => message((mm) => lenMark(mm, units)) });
    out.push(e);
  };
  const del = (g) => ({ tool: 'elements_delete', args: { guids: [g] } });
  const openings = want('zero_size') || want('opening_off_wall') ? readOpenings(w, null, walls) : [];
  const openingName = (o) => o.mark || o.name || say('builderr.name.' + o.kind);
  const wallName = (x) => x.mark || x.name || say('builderr.name.wall');

  if (want('zero_size')) {
    const zero = (guid, storey, name, sizes) => {
      if (!inScope(storey)) return;
      for (const [what, v] of sizes) {
        if (!Number.isFinite(v) || v >= ZERO) continue;
        add('zero_size', [guid], storey, { what, value: r1(v) }, (len) => say('builderr.zero_size', { name, what: say('builderr.what.' + what), value: len(v) }), del(guid));
        break;   // one line for an element
      }
    };
    for (const x of walls) zero(x.guid, x.storey, wallName(x), [['thickness', x.t], ['length', x.len], ['height', x.height]]);
    for (const o of openings) zero(o.guid, o.storey, openingName(o), [['width', o.width], ['height', o.height]]);
    let beams = [], columns = [];
    try { beams = readBeams(w); } catch (e) { beams = []; }
    try { columns = readColumns(w); } catch (e) { columns = []; }
    for (const b of beams) zero(b.guid, b.storey, b.typeName || say('builderr.name.beam'), [['length', b.len], ...(b.shape === 'rect' ? [['width', b.width], ['depth', b.depth]] : [])]);
    for (const c of columns) zero(c.guid, c.storey, c.typeName || say('builderr.name.column'), [['height', c.h], ...(c.shape === 'rect' ? [['width', c.width], ['depth', c.depth]] : [])]);
    let so = null;
    for (const [cls, psets, nameKey] of [['IFCSLAB', [DRAWN_PSET, FLOOR_PSET], 'floor'], ['IFCROOF', [ROOF_PSET], 'roof']]) {
      let list = [];
      try { list = ids(w.api, w.mid, cls); } catch (e) { continue; }
      for (const id of list) {
        let ps = null;
        for (const n of psets) if ((ps = w.readPset(id, n))) break;
        if (!ps) continue;
        const l = w.api.GetLine(w.mid, id, false), name = val(l.Name) || say('builderr.name.' + nameKey);
        so ||= w.storeyOf();
        const sizes = [];
        if (ps.Thickness !== undefined && ps.Thickness !== null) sizes.push(['thickness', Number(ps.Thickness) * w.unitMm]);
        if (typeof ps.Points === 'string') sizes.push(['area', outlineArea(ps.Points, w.unitMm)]);
        zero(val(l.GlobalId), so.get(id) ?? null, name, sizes);
      }
    }
  }

  if (want('opening_off_wall')) {
    const hostOf = new Map(walls.map((x) => [x.guid, x])), byGuid = new Map(openings.map((o) => [o.guid, o]));
    const found = openingRules(
      walls.map((x) => ({ id: x.guid, label: wallName(x), length: x.len, height: x.shape ? NaN : x.height })),   // a wall with a profile or an attached top has no one height
      openings.filter((o) => inScope(o.storey)).map((o) => ({ id: o.guid, label: openingName(o), kind: o.kind, host: o.wallGuid, hasVoid: !!o.openingId, offset: o.offset, width: o.width, height: o.height, sill: o.sill - (hostOf.get(o.wallGuid)?.baseOffset || 0) })));
    for (const f of found) {
      if (f.code === 'iface.lintel.missing') continue;
      const o = byGuid.get(f.about[0].id), h = hostOf.get(o.wallGuid), reason = f.code === 'iface.opening.fit' ? f.part : f.code.slice('iface.opening.'.length);
      if (reason === 'size' && want('zero_size')) continue;   // said as zero_size
      const other = reason === 'overlap' ? byGuid.get(f.about[1].id) : null;
      const sill = o.sill - (h?.baseOffset || 0);
      const by = f.vars.by || 0;
      let fix = del(o.guid);
      if (h && (reason === 'start' || reason === 'end') && o.width <= h.len) fix = { tool: 'opening_change', args: { guid: o.guid, offset: r1(Math.max(0, Math.min(h.len - o.width, o.offset))) } };
      else if (h && reason === 'top' && h.height - sill >= 100) fix = { tool: 'opening_change', args: { guid: o.guid, height: Math.floor((h.height - sill) * 10) / 10 } };
      else if (h && reason === 'base' && o.kind === 'window') fix = { tool: 'opening_change', args: { guid: o.guid, sill: 0 } };
      else if (h && other) {
        const after = o.offset + o.width, before = o.offset - other.width;
        if (after + other.width <= h.len) fix = { tool: 'opening_change', args: { guid: other.guid, offset: r1(after) } };
        else if (before >= 0) fix = { tool: 'opening_change', args: { guid: other.guid, offset: r1(before) } };
        else fix = del(other.guid);
      }
      add('opening_off_wall', other ? [o.guid, other.guid, o.wallGuid] : [o.guid, o.wallGuid], o.storey, { reason, ...(f.vars.by !== undefined ? { by: r1(by) } : {}), offset: r1(o.offset), width: r1(o.width), ...(h ? { wall_length: r1(h.len) } : {}) },
        (len) => say('builderr.opening.' + reason, { name: openingName(o), other: other ? openingName(other) : '', by: len(by) }), fix);
    }
  }

  if (want('levels_same_height')) {
    for (let i = 0; i < levels.length; i++) for (let j = i + 1; j < levels.length && levels[j].elevation - levels[i].elevation <= SAME_LEVEL; j++) {
      const [a, b] = levels[i].id < levels[j].id ? [levels[i], levels[j]] : [levels[j], levels[i]];
      if (!inScope(a.id) && !inScope(b.id)) continue;
      let to = b.elevation;
      do to += 3000; while (levels.some((l) => Math.abs(l.elevation - to) <= SAME_LEVEL));
      add('levels_same_height', [a.guid, b.guid], b.id, { elevation: r1(a.elevation), difference: r1(Math.abs(b.elevation - a.elevation)) },
        (len) => say('builderr.levels_same_height', { a: a.name, b: b.name, at: len(a.elevation) }), { tool: 'level_set', args: { level: b.guid, elevation: r1(to), shift_above: false } });
    }
  }

  if (want('walls_overlap')) {
    const by = new Map();
    for (const x of walls) if (inScope(x.storey)) { if (!by.has(x.storey)) by.set(x.storey, []); by.get(x.storey).push(x); }
    for (const [storey, list] of by) {
      list.sort((a, b) => a.id - b.id);
      const boxes = list.map(boxOf), phase = new Map();
      const phaseOfWall = (x) => { if (!phase.has(x.id)) phase.set(x.id, readPhase(w, x.id) || 'new'); return phase.get(x.id); };
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const A = list[i], B = list[j], p = boxes[i], q = boxes[j];
        if (p[0] > q[2] || q[0] > p[2] || p[1] > q[3] || q[1] > p[3]) continue;
        if (Math.min(A.baseOffset + A.height, B.baseOffset + B.height) - Math.max(A.baseOffset, B.baseOffset) <= ZERO) continue;   // stacked
        if ((A.opt || B.opt) && String(A.opt || '') !== String(B.opt || '')) continue;   // another design option
        const s = sharedRun(A, B);
        if (!s || s.len <= SHARED) continue;
        if (phaseOfWall(A) !== phaseOfWall(B)) continue;
        add('walls_overlap', [A.guid, B.guid], storey, { length: r1(s.len), from: r1(s.from), to: r1(s.to) },
          (len) => say('builderr.walls_overlap', { len: len(s.len), a: wallName(A), b: wallName(B) }), overlapFix(A, B, s));
      }
    }
  }
  return out;
}

/** A floor's outline from its Points text (the file's unit): pairs of numbers in order, whatever separates them. */
function outlineArea(text, unitMm) {
  const n = (text.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi) || []).map(Number);
  if (n.length < 6) return NaN;
  let s = 0;
  for (let i = 0; i + 1 < n.length; i += 2) { const j = (i + 2) % (n.length - (n.length % 2)); s += n[i] * n[j + 1] - n[j] * n[i + 1]; }
  return Math.abs(s / 2) * unitMm * unitMm;
}

function boxOf(x) {
  const g = wallGeom(x), pts = [], n = g.arc ? 16 : 1;
  for (let i = 0; i <= n; i++) pts.push(g.at(g.L * i / n));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), m = x.t;
  return [Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m];
}

/** Where B's center line lies over A's: { len, from, to } along B (mm), or null. Near parallel and closer than half the two thicknesses. */
export function sharedRun(A, B) {
  const ga = wallGeom(A), gb = wallGeom(B), reach = (A.t + B.t) / 2 - 0.5;
  if (!(gb.L > 0) || !(ga.L > 0)) return null;
  const over = (s) => {
    const p = gb.at(s), q = ga.param(p);
    if (q.s < 0 || q.s > ga.L || Math.abs(q.off) >= reach) return false;
    const u = gb.tan(s), v = ga.tan(q.s);
    return Math.abs(u[0] * v[1] - u[1] * v[0]) < ANGLE;
  };
  const n = Math.min(4000, Math.max(2, Math.ceil(gb.L / SAMPLE))), step = gb.L / n;
  let from = null, to = null, count = 0;
  for (let i = 0; i < n; i++) if (over((i + 0.5) * step)) { if (from === null) from = i; to = i; count++; }
  if (from === null) return null;
  // the two ends of the run, to 0.1 mm
  const edge = (inside, outside) => { for (let k = 0; k < 20 && Math.abs(outside - inside) > 0.05; k++) { const m = (inside + outside) / 2; if (over(m)) inside = m; else outside = m; } return inside; };
  const first = (from + 0.5) * step, last = (to + 0.5) * step;
  const s0 = from === 0 && over(0) ? 0 : edge(first, Math.max(0, first - step)), s1 = to === n - 1 && over(gb.L) ? gb.L : edge(last, Math.min(gb.L, last + step));
  return { len: Math.max(0, s1 - s0 - (to - from + 1 - count) * step), from: s0, to: s1 };
}

/** The wall inside the other goes; else the later wall gives up the shared end. */
function overlapFix(A, B, s) {
  const del = (x) => ({ tool: 'elements_delete', args: { guids: [x.guid] } });
  const gb = wallGeom(B), tol = SHARED;
  const atStart = s.from <= tol, atEnd = s.to >= gb.L - tol;
  if (atStart && atEnd) return del(B);
  if (s.len >= wallGeom(A).L - tol) return del(A);
  if (gb.arc || (!atStart && !atEnd)) return del(B.len <= A.len ? B : A);
  const p = gb.at(atStart ? s.to : s.from).map(r1);
  return { tool: 'wall_change', args: { guid: B.guid, [atStart ? 'a' : 'b']: p, joined: false } };
}
