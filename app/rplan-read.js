/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and solid names (data); words a person reads come from lang/en.json (industry.*). */
/**
 * rplan-read.js — a RemPlanner home plan (.plan: JSON, or a zip that holds the JSON as its entry "plan") read into solids for BimCraft
 * (0.14 CVT.3 lane D). Written from the files themselves (centimeters, plan y down, angle in degrees). Walls are the file's own outline
 * strips cut around their door and window holes (a sill piece under a window and a head piece over every opening), rooms are floor slabs
 * with their names, items are boxes of their width x depth x height at their center and elevation. Several floors stand on each other.
 * Not read: the visual styling (colors, materials), the furniture models (items are boxes), roofs and ceilings.
 *   rplanToSolids(bytes) → { solids, facts: { floors, walls, openings, rooms, items }, issues: [{ key, n }] }
 */
import { prism, mesh } from './industry-geom.js';
import { ZipIndex } from './bundle/read.js';

const MM = 10;
const num = (v, d = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };

async function jsonOf(bytes) {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const z = await ZipIndex.open(bytes);
    const name = z.has('plan') ? 'plan' : z.names().find((n) => !/\//.test(n));
    if (!name) fail('rplan.err.empty');
    return JSON.parse(await z.text(name, { max: 64 * 1024 * 1024 }));
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export async function rplanToSolids(bytes) {
  let j;
  try { j = await jsonOf(bytes); } catch (e) { if (e && e.code && String(e.code).startsWith('rplan')) throw e; fail('rplan.err.read'); }
  const floors = [];
  if (j && j.plan && j.plan.walls) floors.push({ data: j, name: '' });
  else if (j && j.floors) {
    for (const [fid, f] of Object.entries(j.floors)) {
      const p = f.plans && (f.plans[f.plan_id] || Object.values(f.plans)[0]);
      if (p && p.data && p.data.plan) floors.push({ data: p.data, name: p.label || fid });
    }
  }
  if (!floors.length) fail('rplan.err.notplan');
  const solids = [];
  const facts = { floors: floors.length, walls: 0, openings: 0, rooms: 0, items: 0 };
  const issues = new Map();
  const issue = (k) => issues.set(k, (issues.get(k) || 0) + 1);
  let elev = 0;
  const X = (x) => x * MM, Y = (y) => -y * MM;
  for (const fl of floors) {
    const plan = fl.data.plan, H = num(plan.total_height, 270);
    const tag = fl.name ? fl.name + ': ' : '';
    const walls = mesh();
    for (const w of Object.values(plan.walls || {})) {
      const p1 = w.p1, p2 = w.p2;
      if (!p1 || !p2 || !w.l1 || !w.l2 || !w.r1 || !w.r2) continue;
      const L = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      if (!(L > 0)) continue;
      const dx = (p2.x - p1.x) / L, dy = (p2.y - p1.y) / L;
      const sOf = (q) => (q.x - p1.x) * dx + (q.y - p1.y) * dy;
      const edge = (a, b) => { const s0 = sOf(a), s1 = sOf(b), lo = Math.min(s0, s1), hi = Math.max(s0, s1); return (s) => { const c = Math.min(hi, Math.max(lo, s)); return [a.x + dx * (c - s0), a.y + dy * (c - s0)]; }; };
      const left = edge(w.l1, w.l2), right = edge(w.r1, w.r2);
      const wh = num(w.height, H);
      const piece = (a, b, z0, z1) => {
        if (!(b > a) || !(z1 > z0)) return;
        const q = [left(a), left(b), right(b), right(a)].map(([x, y]) => [X(x), Y(y)]);
        const p = prism(q, (elev + z0) * MM, (elev + z1) * MM);
        walls.add(p.positions, p.indices);
      };
      const holes = Object.values(w.holes || {}).map((h) => {
        const a = sOf(h.p1), b = sOf(h.p2), s0 = Math.min(a, b), s1 = Math.max(a, b);
        const win = h.type === 'window' || h.group === 'windows';
        const sill = win ? num(h.floor_height, 85) : 0;
        const top = win ? sill + num(h.height, 120) : h.type === 'windoor' ? num(h.door_height, 210) : num(h.height, 210);
        return { s0, s1, sill, top: Math.min(top, wh) };
      }).sort((p, q) => p.s0 - q.s0);
      let at = -1e9;
      for (const h of holes) {
        piece(at, h.s0, 0, wh);
        piece(h.s0, h.s1, 0, h.sill);
        piece(h.s0, h.s1, h.top, wh);
        at = h.s1; facts.openings++;
      }
      piece(at, 1e9, 0, wh);
      facts.walls++;
    }
    if (!walls.empty) solids.push(walls.solid(tag + 'Walls'));
    for (const r of Object.values(plan.rooms2 || {})) {
      const poly = (r.polygon || []).map((p) => [X(p.x), Y(p.y)]);
      if (poly.length < 3) continue;
      const p = prism(poly, (elev - 10) * MM, elev * MM);
      solids.push({ name: tag + 'Room: ' + (r.name || 'Room'), positions: p.positions, indices: p.indices });
      facts.rooms++;
    }
    for (const it of Object.values(plan.items || {})) {
      const c = it.center3d || it.pc;
      if (!c) continue;
      const w = num(it.width, 50), d = num(it.height, 50), h = num(it.self_height, 50), a = num(it.angle) * Math.PI / 180, z = num(it.over_floor && it.over_floor.value);
      const co = Math.cos(a), si = Math.sin(a);
      const q = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, y]) => [X(c.x + x * co - y * si), Y(c.y + x * si + y * co)]);
      const p = prism(q, (elev + z) * MM, (elev + z + h) * MM);
      solids.push({ name: tag + String(it.name || 'item').replace(/_/g, ' '), positions: p.positions, indices: p.indices });
      facts.items++;
    }
    elev += H;
  }
  if (!solids.length) fail('rplan.err.empty');
  if (facts.items) issue('boxes');
  return { solids, facts, issues: [...issues].map(([key, n]) => ({ key, n })) };
}
