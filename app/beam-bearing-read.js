/* SPDX-License-Identifier: Apache-2.0 */
/**
 * beam-bearing-read.js — the open model as the plain data beam-bearing.js measures, and the project's typed seat figures. No DOM.
 * The figures are kept in the file, on the project (CadCraft_BeamBearing: ConcreteSpanDiv, ConcreteMin, SteelMin, TimberMin, Check),
 * so they travel with it; 0 or absent = the starting figure.
 *
 *   readBearingInput(w, walls?) → { beams, supports, raw (the typed figures, mm) }     beams drawn in BimCraft; walls, columns, beams
 *   readBearingFigures(w) → { concreteDiv?, concreteMin?, steelMin?, timberMin?, off? }
 *   setBearingFigures({ …any of those }) → op (one undo step); 0 for a figure = back to the starting one
 */
import { op } from './model-ops.js';
import { ids, val, apply4 } from './ifc-util.js';
import { round } from './model-write.js';
import { readLevels } from './model-levels.js';
import { readWalls } from './model-walls.js';
import { readColumns } from './model-columns.js';
import { readBeams, beamArcPoints } from './model-beams.js';
import { memberSpec, sectionRecord } from './struct-types.js';
import { arcPoints } from './model-arcs.js';

export const BEARING_PSET = 'CadCraft_BeamBearing';
const PROPS = { concreteDiv: ['ConcreteSpanDiv', false], concreteMin: ['ConcreteMin', true], steelMin: ['SteelMin', true], timberMin: ['TimberMin', true] };
const projectId = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];

export function readBearingFigures(w) {
  const p = projectId(w), ps = p ? w.readPset(p, BEARING_PSET) : null, out = {};
  if (!ps) return out;
  for (const [k, [name, isLen]] of Object.entries(PROPS)) {
    const n = Number(ps[name]);
    if (ps[name] !== undefined && n !== 0) out[k] = isLen ? n * w.unitMm : n;
  }
  if (ps.Check === false || /^\.?F\.?$|^false$/i.test(String(ps.Check))) out.off = true;
  return out;
}
export function setBearingFigures(changes) {
  const c = { ...changes };
  return op((w) => {
    const rows = [];
    for (const [k, [name, isLen]] of Object.entries(PROPS)) {
      if (c[k] === undefined) continue;
      const v = Number(c[k]) || 0;
      rows.push([name, isLen ? 'IFCLENGTHMEASURE' : 'IFCREAL', isLen ? round(w.u(v), 9) : v]);
    }
    if (c.off !== undefined) rows.push(['Check', 'IFCBOOLEAN', !c.off]);
    if (rows.length) w.upsertPset(projectId(w), BEARING_PSET, rows);
    return { id: null, ids: [] };
  });
}

/** An outline round a center line, half = half its width: one rectangle for a straight line, a band for a curved one. */
function band(line, half) {
  const left = [], right = [];
  line.forEach((p, i) => {
    const q = line[Math.min(i + 1, line.length - 1)], o = line[Math.max(i - 1, 0)], dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1;
    left.push([p[0] - (dy / l) * half, p[1] + (dx / l) * half]); right.push([p[0] + (dy / l) * half, p[1] - (dx / l) * half]);
  });
  return [...left, ...right.reverse()];
}

export function readBearingInput(w, walls = null) {
  const beams = [], supports = [];
  const list = readBeams(w);
  if (!list.length) return { beams, supports, raw: readBearingFigures(w) };
  const levels = readLevels(w), worlds = new Map();
  const at = (st, p, z = 0) => { if (!worlds.has(st)) worlds.set(st, w.storeyWorld(st)); return apply4(worlds.get(st), p[0], p[1], z); };
  const flat = (st, p) => { const q = at(st, p); return [q[0], q[1]]; };
  const levelName = (st) => levels.find((l) => l.id === st)?.name || '';
  for (const b of list) {
    if (b.storey === undefined || b.storey === null) continue;
    let width = b.width, depth = b.depth;
    try { const s = memberSpec(b, w); width = s.width; depth = s.depth; } catch (e) { /* the stored sizes */ }
    const top = at(b.storey, b.a, b.top)[2];
    const path = (b.bulge ? beamArcPoints(b.a, b.b, b.bulge) : [b.a, b.b]).map((p) => flat(b.storey, p));
    let name = '';
    try { name = String(val(w.api.GetLine(w.mid, b.id, false).Name) || ''); } catch (e) { /* no name */ }
    if (!name || name === 'Beam') name = b.typeName;
    const last = b.pieces[b.pieces.length - 1];
    beams.push({ guid: b.guid, name: name + ' (' + levelName(b.storey) + ')', levelName: levelName(b.storey), storey: b.storey, material: b.material, path, z0: top - depth + Math.min(0, b.endRise || 0), z1: top + Math.max(0, b.endRise || 0),
      ...(b.endRise ? { endZ: { a: { z0: top - depth, z1: top }, b: { z0: top + b.endRise - depth, z1: top + b.endRise } } } : {}),   // MW.1083: the two end heights
      ...(b.bulge ? {} : { cutFrom: b.pieces[0][0], cutTo: last[0] + last[1] }) });
    for (let i = 0; i + 1 < path.length; i++) supports.push({ guid: b.guid, kind: 'beam', storey: b.storey, poly: band([path[i], path[i + 1]], width / 2), a: path[i], b: path[i + 1], z0: top - depth, z1: top });
  }
  for (const x of walls || readWalls(w)) {
    if (x.storey === null) continue;
    const line = (x.bulge ? [x.a, ...arcPoints(x.a, x.b, x.bulge), x.b] : [x.a, x.b]).filter((p, i, all) => !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 0.5);
    if (line.length < 2) continue;
    const z0 = at(x.storey, x.a, x.baseOffset)[2];
    supports.push({ guid: x.guid, kind: 'wall', storey: x.storey, poly: band(line.map((p) => flat(x.storey, p)), x.t / 2), z0, z1: z0 + x.height });
  }
  for (const c of readColumns(w)) {
    const sec = c.shape === 'steel' ? sectionRecord(c.section) : null;
    const cw = sec?.b || sec?.bf || sec?.D || c.width, cd = sec?.h || sec?.d || sec?.D || c.depth;
    const ang = (c.angle || 0) * Math.PI / 180, cos = Math.cos(ang), sin = Math.sin(ang);
    const local = c.shape === 'round'
      ? Array.from({ length: 128 }, (_, i) => [(cw / 2) * Math.cos(i * Math.PI / 64), (cw / 2) * Math.sin(i * Math.PI / 64)])
      : [[-cw / 2, -cd / 2], [cw / 2, -cd / 2], [cw / 2, cd / 2], [-cw / 2, cd / 2]];
    const poly = local.map(([x, y]) => flat(c.storey, [c.at[0] + x * cos - y * sin, c.at[1] + x * sin + y * cos]));
    const z0 = at(c.storey, c.at, c.baseOffset || 0)[2];
    supports.push({ guid: c.guid, kind: 'column', storey: c.storey, poly, z0, z1: z0 + c.h });
  }
  return { beams, supports, raw: readBearingFigures(w) };
}
