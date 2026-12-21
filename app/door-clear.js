/* SPDX-License-Identifier: Apache-2.0 */
/**
 * door-clear.js — Design checks, Door clearance (0.16 MW.1041): does anything stand in the swing of a door, or on the landing in
 * front of it? DOM-free, imports nothing. design-checks.js calls it; bin/test-bimcraft.mjs --design.
 *
 *   doorAreas(door, limits) → { swing: [[x, y]…] | null, landings: [poly, poly] | [] }
 *   standsIn(area, thing) → mm the thing reaches into the area (0 = not, or a touch under DOOR_TOL)
 *   doorClearFindings(input, limits) → { findings, counted: { doors, things, skipped } }
 *
 * door  = { guid, name, storey, a, b (the two jambs on the wall's center line, plan mm), t (wall thickness), height, swing (the
 *           swing area from the plan symbol, plan mm, or null), sides ('known' | 'both'), link? (a linked model's name) }
 * thing = { guid, kind ('pipe' | 'duct' | 'equipment' | 'element' | 'column'), name, storey, poly (plan mm, convex), z0, z1 (above the level) }
 *
 * The rules (ours; nothing here is a code check):
 *  - The swing is the plan symbol's area, trimmed to the part outside the wall (a pipe inside the wall's thickness is not in the swing).
 *  - A landing is a rectangle as wide as the door and `doorLanding` deep, from each face of the wall: one on each side. Where the
 *    swing side is not known (sides 'both', or a door without a swing) each landing is at least as deep as the door is wide.
 *    doorLanding 0 switches the landing part off.
 *  - "Reaches in": the overlap of the thing's outline and the area is measured by its bounding box in the area's own axes (along
 *    the door's wall, and across it); the reach is the SMALLER of the two sides. Less than DOOR_TOL (10 mm) is a touch, not a finding.
 *  - A thing counts only on the door's level and when it is not wholly above the door's head (z0 < door height) and not wholly
 *    under the floor (z1 > 0).
 *  - One finding per door and thing: the swing wins over the landing.
 */
export const DOOR_TOL = 10;

const area2 = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const ccw = (p) => (area2(p) < 0 ? p.slice().reverse() : p);

/** Sutherland–Hodgman: the part of `subject` inside the CONVEX polygon `clip`. */
function clipConvex(subject, clip) {
  const c = ccw(clip);
  let out = subject.slice();
  for (let i = 0; i < c.length && out.length; i++) {
    const a = c[i], b = c[(i + 1) % c.length];
    const side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const inp = out; out = [];
    for (let j = 0; j < inp.length; j++) {
      const p = inp[j], q = inp[(j + 1) % inp.length], sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const f = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]); }
    }
  }
  return out;
}

/** The part of a convex polygon on the far side of the line at `d` from the wall's center line (toward `s` = +1 or -1 of n). */
function beyond(poly, a, n, d, s) {
  const out = [];
  const f = (p) => s * ((p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]) - d;
  for (let j = 0; j < poly.length; j++) {
    const p = poly[j], q = poly[(j + 1) % poly.length], fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) { const k = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
  }
  return out;
}

export function doorAreas(door, limits = {}) {
  const depth = Number(limits.doorLanding);
  const [ax, ay] = door.a, [bx, by] = door.b, W = Math.hypot(bx - ax, by - ay);
  if (!(W > 0)) return { swing: null, landings: [] };
  const u = [(bx - ax) / W, (by - ay) / W], n = [-u[1], u[0]], half = (door.t || 0) / 2;
  let swing = null;
  if (door.swing && door.swing.length >= 3) {
    const cen = door.swing.reduce((s, q) => [s[0] + q[0] / door.swing.length, s[1] + q[1] / door.swing.length], [0, 0]);
    const s = ((cen[0] - ax) * n[0] + (cen[1] - ay) * n[1]) >= 0 ? 1 : -1;
    const cut = beyond(door.swing, door.a, n, half, s);
    swing = cut.length >= 3 && Math.abs(area2(cut)) > 1 ? cut : null;
  }
  const landings = [];
  if (depth > 0) {
    const D = swing || door.sides !== 'both' ? depth : Math.max(depth, W);
    for (const s of [1, -1]) {
      const o0 = s * half, o1 = s * (half + D);
      landings.push([[ax + n[0] * o0, ay + n[1] * o0], [bx + n[0] * o0, by + n[1] * o0], [bx + n[0] * o1, by + n[1] * o1], [ax + n[0] * o1, ay + n[1] * o1]]);
    }
  }
  return { swing, landings };
}

export function standsIn(area, thing) {
  const poly = thing.poly || thing;
  if (!area || area.length < 3 || !poly || poly.length < 3) return 0;
  const ov = clipConvex(poly, area);
  if (ov.length < 3 || Math.abs(area2(ov)) < 1) return 0;
  const e = [area[1][0] - area[0][0], area[1][1] - area[0][1]], L = Math.hypot(e[0], e[1]) || 1, u = [e[0] / L, e[1] / L], v = [-u[1], u[0]];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const p of ov) {
    const x = p[0] * u[0] + p[1] * u[1], y = p[0] * v[0] + p[1] * v[1];
    u0 = Math.min(u0, x); u1 = Math.max(u1, x); v0 = Math.min(v0, y); v1 = Math.max(v1, y);
  }
  const r = Math.min(u1 - u0, v1 - v0);
  return r < DOOR_TOL ? 0 : r;
}

export function doorClearFindings(input, limits = {}) {
  const doors = input.doors || [], things = input.things || [], findings = [];
  let skipped = 0;
  for (const d of doors) {
    const A = doorAreas(d, limits);
    if (!A.swing && !A.landings.length) { if (!d.swing && d.sides !== 'both') skipped++; continue; }
    for (const th of things) {
      if (th.storey !== d.storey || !(th.z0 < d.height) || !(th.z1 > 0)) continue;
      let kind = null, reach = 0, area = null;
      if (A.swing) { reach = standsIn(A.swing, th); if (reach > 0) { kind = 'door.swing'; area = A.swing; } }
      if (!kind) for (const l of A.landings) { const r = standsIn(l, th); if (r > reach) { reach = r; area = l; } }
      if (!kind && reach > 0) kind = 'door.landing';
      if (!kind) continue;
      findings.push({ id: kind + ':' + d.guid + ':' + th.guid, group: 'doorclear', kind, level: kind === 'door.swing' ? 'act' : 'look',
        vars: { door: d.name, what: th.kind, thing: th.name || '', model: d.link || '' }, figures: [{ id: 'reaches_in', value: Math.round(reach), unit: 'mm' }],
        guids: [d.guid, th.guid], storey: d.storey ?? null, draw: { kind: 'area', points: area.map((q) => [q[0], q[1]]) } });
    }
  }
  return { findings, counted: { doors: doors.length, things: things.length, skipped } };
}
