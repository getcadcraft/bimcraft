/* SPDX-License-Identifier: Apache-2.0 */
/**
 * likely-facts.js — the open model as the audit's "Likely mistakes" set reads it (0.16 MW.1781; the rules are
 * modelaudit/audit.js likelyMistakes, the limits modelaudit/likely-limits.js). No DOM. Nothing is changed by reading.
 *
 * Sizes are the model's own for walls, doors, windows, columns, beams and stairs made with BimCraft; for parts of other programs they
 * come from the solid: the smallest box over the directions its faces look in (so a wall turned 30 degrees does not read as thick), and
 * for floors and roofs the volume over the area of its upper faces (so a sloped slab reads its own thickness).
 *
 *   likelyInput(w, { ed, model, snap, floors, t, nameOf }) → likely (likelyMistakes' input); floors = audit-bim.js floorLevels()
 *   measure(tris) → { volume (m³ | null), box: { along, across, height }, fill, slabThickness, shell (2V/S), rise } (metres)
 *   limitsOf(w) · setLikelyLimits(own) → op      the project's own limits (IfcProject, property set CadCraft_Likely)
 *   setLikelyMeant(guid, rule, on) → op          the mark "Meant" on an element (CadCraft_Likely.Meant)
 *   clearLikelyMeant() → op                      every "Meant" of this set taken off
 */
import { ids, val } from './ifc-util.js';
import { op } from './model-ops.js';
import { elementsOf } from './clash.js';
import { materialsOf } from './find-table.js';
import { readColumns } from './model-columns.js';
import { readBeams } from './model-beams.js';
import { memberSpec } from './struct-types.js';
import { readStairs, stairHeight, stairLayout } from './res-stair.js';
import { readDesignInput } from './design-read.js';
import { outsideShell } from './outside-shell.js';
import { cleanLikelyLimits, isGlassMaterial, ownLikelyLimits } from './modelaudit/likely-limits.js';
import { say } from './outside-words.js';

export const LIKELY_PSET = 'CadCraft_Likely';
const safe = (fn, dflt) => { try { return fn(); } catch (e) { console.error(e); return dflt; } };

// ---------------------------------------------------------------- the project's limits and the marks
const projectId = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0] ?? null;
export function limitsOf(w) {
  return safe(() => { const p = projectId(w), s = p === null ? null : w.readPset(p, LIKELY_PSET)?.Limits; return s ? JSON.parse(String(s)) : null; }, null);
}
export function setLikelyLimits(own) {
  const json = JSON.stringify(ownLikelyLimits(own));
  return op((w) => { const p = projectId(w); if (p !== null) w.upsertPset(p, LIKELY_PSET, [['Limits', 'IFCTEXT', json]]); return { id: null, ids: [] }; });
}
const meantList = (w, id) => String(w.readPset(id, LIKELY_PSET)?.Meant || '').split(',').filter(Boolean);
export function setLikelyMeant(guid, rule, on = true) {
  return op((w) => {
    const id = w.productByGuid(guid);
    if (id === null || id === undefined) return { id: null, ids: [] };
    const set = new Set(meantList(w, id));
    if (on) set.add(rule); else set.delete(rule);
    w.upsertPset(id, LIKELY_PSET, [['Meant', 'IFCLABEL', [...set].join(',')]]);
    return { id, ids: [id] };
  });
}
export function clearLikelyMeant() {
  return op((w) => {
    const done = [];
    for (const id of ids(w.api, w.mid, 'IFCELEMENT', true).concat(safe(() => ids(w.api, w.mid, 'IFCSPACE'), []))) {
      if (!meantList(w, id).length) continue;
      w.upsertPset(id, LIKELY_PSET, [['Meant', 'IFCLABEL', '']]);
      done.push(id);
    }
    return { id: done[0] ?? null, ids: done };
  });
}

// ---------------------------------------------------------------- sizes from a solid
/** The smallest plan box over the directions the upright faces look in, the volume, and the two other ways to read a thickness. */
export function measure(tris) {
  const n = Math.floor(tris.length / 9);
  if (!n) return null;
  const o = [tris[0], tris[1], tris[2]];
  let six = 0, area = 0, flat = 0, y0 = Infinity, y1 = -Infinity;
  const dirs = new Map();
  for (let i = 0; i < n; i++) {
    const k = i * 9;
    const a = [tris[k] - o[0], tris[k + 1] - o[1], tris[k + 2] - o[2]], b = [tris[k + 3] - o[0], tris[k + 4] - o[1], tris[k + 5] - o[2]], c = [tris[k + 6] - o[0], tris[k + 7] - o[1], tris[k + 8] - o[2]];
    six += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0], len = Math.hypot(nx, ny, nz);
    if (!(len > 1e-12)) continue;
    area += len / 2;
    if (Math.abs(ny) / len > 0.5) flat += len / 2;   // up to 60 degrees of pitch
    else {   // an upright face: the plan direction it looks in, to a tenth of a degree, weighted by its area
      let deg = Math.round(Math.atan2(nz, nx) * 1800 / Math.PI) % 900;
      if (deg < 0) deg += 900;
      const d = dirs.get(deg);
      if (d) d.w += len / 2; else dirs.set(deg, { w: len / 2, a: Math.atan2(nz, nx) });
    }
  }
  const cand = [...dirs.values()].sort((p, q) => q.w - p.w).slice(0, 48).map((d) => d.a);
  cand.push(0);
  let best = null;
  for (const ang of cand) {
    const cx = Math.cos(ang), cz = Math.sin(ang);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < n * 3; i++) {
      const x = tris[i * 3] - o[0], z = tris[i * 3 + 2] - o[2], u = x * cx + z * cz, v = z * cx - x * cz;
      if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    }
    const size = (u1 - u0) * (v1 - v0);
    if (!best || size < best.size - 1e-9) best = { size, cx, cz, u: u1 - u0, v: v1 - v0, u0, u1, v0, v1 };
  }
  for (let i = 0; i < n * 3; i++) { const y = tris[i * 3 + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const height = y1 - y0, along = Math.max(best.u, best.v), across = Math.min(best.u, best.v);
  const boxVolume = best.u * best.v * height, V = Math.abs(six) / 6;
  const volume = V > 0 && boxVolume > 0 && V <= boxVolume * 1.02 ? V : null;   // an open shell gives no volume
  // how far the part climbs along its length (a sloped beam): the middle heights of its two ends
  const alongU = best.u >= best.v, end = [[Infinity, -Infinity], [Infinity, -Infinity]];
  const lo = alongU ? best.u0 : best.v0, hi = alongU ? best.u1 : best.v1, slack = (hi - lo) * 0.05;
  for (let i = 0; i < n * 3; i++) {
    const x = tris[i * 3] - o[0], z = tris[i * 3 + 2] - o[2], y = tris[i * 3 + 1];
    const s = alongU ? x * best.cx + z * best.cz : z * best.cx - x * best.cz;
    const e = s <= lo + slack ? end[0] : s >= hi - slack ? end[1] : null;
    if (e) { if (y < e[0]) e[0] = y; if (y > e[1]) e[1] = y; }
  }
  const rise = Number.isFinite(end[0][0]) && Number.isFinite(end[1][0]) ? Math.abs((end[1][0] + end[1][1]) / 2 - (end[0][0] + end[0][1]) / 2) : 0;
  return { volume, box: { along, across, height }, fill: volume !== null ? volume / boxVolume : 0,
    slabThickness: volume !== null && flat > 0 ? volume / (flat / 2) : null, shell: volume !== null && area > 0 ? 2 * volume / area : null, rise };
}

// ---------------------------------------------------------------- the parts
const SKIP = /^Ifc(Space|OpeningElement|OpeningStandardCase|Annotation|Grid|Site|Building|BuildingStorey|Project|VirtualElement|Zone|SpatialZone|Port|DistributionPort)$/;
const NO_VOLUME = /^Ifc(Site|GeographicElement|CivilElement|Footing|Pile|Earthworks\w*|Door\w*|Window\w*|CurtainWall|Stair|Roof)$/;
const LAND = /terrain|topograph|earthwork|site\b/i;
function groupOf(cls) {
  if (/^IfcWall/.test(cls)) return 'wall';
  if (/^IfcSlab/.test(cls)) return 'slab';
  if (cls === 'IfcRoof') return 'roof';
  if (/^IfcDoor(StandardCase)?$/.test(cls)) return 'door';
  if (/^IfcWindow(StandardCase)?$/.test(cls)) return 'window';
  if (/^IfcColumn/.test(cls)) return 'column';
  if (/^IfcBeam/.test(cls)) return 'beam';
  if (/^IfcStair(Flight)?$/.test(cls)) return 'stair';
  if (cls === 'IfcBuildingElementProxy') return 'proxy';
  return 'other';
}

/** The share of a room (percent of its volume) that a box in the view's frame takes. */
function roomShare(box, room) {
  const h = Math.min(box[4], room.y1) - Math.max(box[1], room.y0);
  if (!(h > 0) || !(room.y1 > room.y0)) return 0;
  const P = room.pts, xs = P.map((p) => p[0]), zs = P.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  if (box[3] < x0 || box[0] > x1 || box[5] < z0 || box[2] > z1) return 0;
  const ring = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  if ((box[3] - box[0]) * (box[5] - box[2]) < 0.5 * (ring(P) - room.holes.reduce((s, r) => s + ring(r), 0))) return 0;   // too small to fill half of it
  const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  let all = 0, hit = 0;
  for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) {
    const x = x0 + (x1 - x0) * (i + 0.5) / 40, z = z0 + (z1 - z0) * (j + 0.5) / 40;
    if (!inside(x, z, P) || room.holes.some((hole) => inside(x, z, hole))) continue;
    all++;
    if (x >= box[0] && x <= box[3] && z >= box[2] && z <= box[5]) hit++;
  }
  return all ? 100 * (hit / all) * (h / (room.y1 - room.y0)) : 0;
}

function roomPrisms(floors, snap) {
  const out = [];
  for (const L of floors || []) {
    if (!L.where) continue;
    const i = snap.levels.findIndex((l) => l.id === L.level), lv = snap.levels[i], next = snap.levels[i + 1];
    const h = (next ? next.elevation - lv.elevation : lv?.height || 2700) / 1000;
    for (const r of L.rooms) {
      const pts = [], holes = [];
      let y0 = null;
      for (const p of r.poly) { const q = L.where(p); if (!q) break; y0 ??= q[1]; pts.push([q[0], q[2]]); }
      for (const hole of r.holes || []) holes.push(hole.map((p) => { const q = L.where(p); return [q[0], q[2]]; }));
      if (pts.length > 2) out.push({ label: r.label, pts, holes, y0, y1: y0 + h });
    }
  }
  return out;
}

/** The findings of Design checks' Outside the shell, with how many the "Meant to stick out" mark hides. */
function outsideFindings(ed, w, t) {
  return safe(() => {
    const shell = readDesignInput(ed, { t }).shell;
    if (!shell) return { outside: [], meant: 0 };
    const words = { wall: () => say('dc.shell.word.wall'), atWall: (name) => say('dc.f.shell.wall', { wall: name }) };
    const real = (list) => list.filter((f) => f.kind !== 'shellnone');
    const found = real(outsideShell(shell, 20, words).findings);
    const marked = (shell.items || []).some((i) => i.meant);
    const all = marked ? real(outsideShell({ ...shell, items: shell.items.map((i) => ({ ...i, meant: false })) }, 20, words).findings).length : found.length;
    return { meant: Math.max(0, all - found.length), outside: found.map((f) => ({ id: f.guids[0], guids: f.guids, part: f.kind, label: f.vars.name, title: say('dc.f.' + f.kind + '.title', f.vars) })) };
  }, { outside: [], meant: 0 });
}

export function likelyInput(w, { ed, model = null, snap, floors = [], t = (k) => k } = {}) {
  const unit = w.unitMm, kb = model?.keyBase || 0;
  const cls = model?.classOf ? [...model.classOf].filter(([, c]) => !SKIP.test(c)) : [];
  const spaces = model?.classOf ? [...model.classOf].filter(([, c]) => c === 'IfcSpace').map(([id]) => id) : [];
  const meshes = new Map(model?.batches ? elementsOf(model.batches, cls.map(([id]) => kb + id).concat(spaces.map((id) => kb + id))).map((e) => [e.key - kb, e]) : []);
  const lineOf = (id) => w.api.GetLine(w.mid, id, false);
  const guid = new Map();
  for (const [id] of cls) { const g = safe(() => w.guidOf(id), null); if (g) guid.set(id, g); }
  const mats = materialsOf(ed, [...guid.values()]);
  const walls = new Map(snap.walls.map((x) => [x.id, x])), openings = new Map(snap.openings.map((o) => [o.id, o]));
  const columns = new Map(safe(() => readColumns(w), []).map((c) => [c.id, c]));
  const beams = new Map(safe(() => readBeams(w), []).map((b) => [b.id, b]));
  const stairs = new Map(safe(() => readStairs(w), []).map((s) => [s.id, s]));
  const flightOf = new Set([...stairs.values()].flatMap((s) => [s.id, ...(s.parts || [])]));
  const rooms = roomPrisms(floors, snap);
  const levelName = (st) => snap.levels.find((l) => l.id === st)?.name || '';
  const storeys = safe(() => w.storeyOf(), new Map());
  const nameFor = (id, c) => (safe(() => String(val(lineOf(id)?.Name) || ''), '') || c.replace(/^Ifc/, '')) + (levelName(storeys.get(id)) ? ' (' + levelName(storeys.get(id)) + ')' : '');
  const num = (v) => { const n = Number(val(v)); return Number.isFinite(n) && n > 0 ? n * unit : null; };

  const limits = limitsOf(w), volumeLimit = cleanLikelyLimits(limits)['mass.volume'].high;
  const parts = [];
  for (const [id, c] of cls) safe(() => {
    const gid = guid.get(id);
    if (!gid || flightOf.has(id)) return;   // a stair made here is read as the whole stair
    const line = lineOf(id), group = groupOf(c), mesh = meshes.get(id);
    const pre = String(val(line?.PredefinedType) || '');
    const names = String(mats.get(gid) || '').split(', ').filter(Boolean);
    const glassy = !['door', 'window', 'stair'].includes(group) && c !== 'IfcCurtainWall' && isGlassMaterial(names);
    // a part that is neither glass nor large enough for any limit needs no measuring (most of a large model)
    const b = mesh?.box, small = (group === 'other' || group === 'proxy') && !glassy && b && (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]) <= volumeLimit;
    const M = mesh && !small ? measure(mesh.tris) : null;
    const x = { id: gid, label: nameFor(id, c), group: group === 'slab' && pre === 'ROOF' ? 'roof' : group, glass: false, thickness: null, sizes: {}, volume: null, fill: null };
    const sm = (v) => v * 1000;
    let sure = true;
    if (group === 'wall') {
      const own = walls.get(id);
      if (own) { x.thickness = own.t; x.sizes.height = own.height; }
      else if (M) {
        sure = M.fill > 0.5;
        x.thickness = sm(sure ? M.box.across : M.shell ?? M.box.across * 0);
        x.sizes.height = sm(M.box.height);
      }
      if (x.thickness > 0) x.sizes.thickness = x.thickness;
    } else if (x.group === 'slab' || x.group === 'roof') {
      if (M?.slabThickness) {
        x.thickness = sm(M.slabThickness);
        if (!(c === 'IfcSlab' && pre === 'BASESLAB')) x.sizes.thickness = x.thickness;
      }
    } else if (group === 'door' || group === 'window') {
      const own = openings.get(id);
      x.sizes.width = own ? own.width : num(line?.OverallWidth) ?? (M ? sm(M.box.along) : null);
      x.sizes.height = own ? own.height : num(line?.OverallHeight) ?? (M ? sm(M.box.height) : null);
    } else {
      sure = !M || M.fill > 0.5;
      if (M) x.thickness = sm(sure ? Math.min(M.box.across, M.box.height) : M.shell ?? 0);
      if (group === 'column') {
        const own = columns.get(id);
        const a = own?.width > 0 ? own.width : M ? sm(M.box.across) : null, b = own?.width > 0 ? (own.shape === 'round' ? own.width : own.depth || own.width) : M ? sm(M.box.along) : null;
        if (a && b) { x.sizes.side = Math.min(a, b); x.sizes.sideMax = Math.max(a, b); }
      } else if (group === 'beam') {
        const own = beams.get(id);
        const depth = own ? safe(() => memberSpec(own, w).depth, own.depth) || own.depth : null;
        x.sizes.depth = depth > 0 ? depth : M ? sm(Math.max(0, M.box.height - M.rise)) : null;
      } else if (group === 'stair') {
        const ps = w.readPset(id, 'Pset_StairFlightCommon') || w.readPset(id, 'Pset_StairCommon') || {};
        x.sizes.riser = num(line?.RiserHeight) ?? num(ps.RiserHeight);
        x.sizes.going = num(line?.TreadLength) ?? num(ps.TreadLength);
        // another program's figures are checked against its own flight: some write them in another unit than the file's
        const count = Number(val(line?.NumberOfRisers ?? line?.NumberOfRiser ?? ps.NumberOfRiser ?? ps.NumberOfRisers));
        const climb = M ? sm(M.box.height) : null, run = x.sizes.riser && count > 0 ? x.sizes.riser * count : x.sizes.riser;
        if (climb && run && (count > 0 ? run > climb * 1.5 || run < climb * 0.5 : run > climb)) x.sizes = {};
        x.thickness = null;
      }
    }
    x.glass = glassy;
    if (M?.volume && !NO_VOLUME.test(c) && !(c === 'IfcSlab' && pre === 'BASESLAB') && !LAND.test(x.label)) x.volume = M.volume;
    if (group === 'proxy' && mesh && !LAND.test(x.label)) {
      let best = null;
      for (const r of rooms) { const pct = roomShare(mesh.box, r); if (pct > (best?.pct || 0)) best = { pct, room: r.label }; }
      x.fill = best;
    }
    parts.push(x);
  }, null);
  // stairs made here, from their own figures (their treads are not all of one shape, and the whole has no solid)
  for (const st of stairs.values()) safe(() => {
    if (st.kind === 'spiral') return;
    const L = stairLayout({ ...st, height: stairHeight(w, st, snap.levels).height });
    if (!L.error && st.guid) parts.push({ id: st.guid, label: (safe(() => String(val(lineOf(st.id)?.Name) || ''), '') || 'Stair') + (levelName(st.storey) ? ' (' + levelName(st.storey) + ')' : ''), group: 'stair', also: (st.parts || []).map((i) => safe(() => w.guidOf(i), null)).filter(Boolean), sizes: { riser: L.riser, going: L.tread }, thickness: null, volume: null, fill: null, glass: false });
  }, null);
  for (const s of snap.derived?.spaces || []) {
    const mesh = meshes.get(w.productByGuid(s.guid));
    if (mesh) { const M = measure(mesh.tris); if (M) parts.push({ id: s.guid, label: [s.number, s.name].filter(Boolean).join(' ') || levelName(s.storey), group: 'room', sizes: { height: M.box.height * 1000 } }); }
  }
  // rooms of other programs' files (they are not BimCraft's own spaces)
  const ownSpaces = new Set((snap.derived?.spaces || []).map((s) => s.guid));
  for (const id of spaces) safe(() => {
    const gid = w.guidOf(id), mesh = meshes.get(id);
    if (!gid || ownSpaces.has(gid) || !mesh) return;
    const M = measure(mesh.tris);
    if (M) parts.push({ id: gid, label: nameFor(id, 'IfcSpace'), group: 'room', sizes: { height: M.box.height * 1000 } });
  }, null);

  const marks = new Map();
  const isMeant = (gid, rule) => {
    if (!marks.has(gid)) marks.set(gid, safe(() => { const id = w.productByGuid(gid); return new Set(id === null || id === undefined ? [] : meantList(w, id)); }, new Set()));
    return marks.get(gid).has(rule);
  };
  const out = outsideFindings(ed, w, t);
  return { limits, isMeant, parts, outside: out.outside, outsideMeant: out.meant };
}
