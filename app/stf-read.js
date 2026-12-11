/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and solid names (data); words a person reads come from lang/en.json (industry.*). */
/**
 * stf-read.js — a lighting project in STF (the "Standard Transfer Format" lighting programs exchange: a plain INI-style text file with
 * [PROJECT], [ROOM.Rn], [LUMINAIRE.Ln] and [FURNITURE.Fn] sections) read into solids for BimCraft (0.14 CVT.3 lane D). Written from the file
 * itself; meters, degrees. A room is its floor outline + height; the file gives rooms no place in a building, so they are laid in a row, 1 m
 * apart. Luminaires and furniture are boxes (or cylinders: round luminaires and furniture of Type CYLINDER) at the file's positions: a
 * luminaire Pos is its center, a furniture Pos its corner (so a bench "at 0.00 0.05" lies along the wall).
 * Not carried over: photometric data, flux, power, reflectances, working plane, maintenance factor, structures, luminaire aiming.
 *   stfToSolids(text) → { solids, facts: { rooms, luminaires, furniture }, issues: [{ key, n }] }
 */
import { prism } from './industry-geom.js';

const M = 1000;
const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };
const nums = (s, n = 3) => String(s || '').trim().split(/\s+/).slice(0, n).map((v) => parseFloat(v.replace(',', '.')));

export function parseStf(text) {
  const sec = new Map();
  let cur = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || l[0] === ';' || l[0] === '#') continue;
    const h = /^\[([^\]]+)\]$/.exec(l);
    if (h) { cur = new Map(); sec.set(h[1].toUpperCase(), cur); continue; }
    const eq = l.indexOf('=');
    if (cur && eq > 0) cur.set(l.slice(0, eq).trim(), l.slice(eq + 1).trim());
  }
  return sec;
}

function cylinder(cx, cy, z0, d, h, sides = 24) {
  const poly = []; for (let i = 0; i < sides; i++) { const a = 2 * Math.PI * i / sides; poly.push([cx + d / 2 * Math.cos(a), cy + d / 2 * Math.sin(a)]); }
  return prism(poly, z0, z0 + h);
}
function box(cx, cy, cz, w, d, h, rotDeg, corner) {
  const r = (rotDeg || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  const loc = corner ? [[0, 0], [w, 0], [w, d], [0, d]] : [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  const pts = loc.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
  return prism(pts, corner ? cz : cz - h / 2, corner ? cz + h : cz + h / 2);
}

export function stfToSolids(text) {
  const S = parseStf(text);
  const proj = S.get('PROJECT');
  if (!S.has('VERSION') || !proj) fail('stf.err.notstf');
  const issues = new Map();
  const issue = (k) => issues.set(k, (issues.get(k) || 0) + 1);
  const solids = [];
  const facts = { rooms: 0, luminaires: 0, furniture: 0 };
  const n = parseInt(proj.get('NrRooms'), 10) || 0;
  let ox = 0;
  for (let i = 1; i <= n; i++) {
    const ref = proj.get('Room' + i);
    const R = ref && S.get(String(ref).toUpperCase());
    if (!R) { issue('missing'); continue; }
    const name = R.get('Name') || 'Room ' + i, height = parseFloat(R.get('Height')) || 2.8;
    const np = parseInt(R.get('NrPoints'), 10) || 0;
    const pts = [];
    for (let k = 1; k <= np; k++) { const p = nums(R.get('Point' + k), 2); if (p.every(Number.isFinite)) pts.push(p); }
    if (pts.length < 3) { issue('missing'); continue; }
    const minx = Math.min(...pts.map((p) => p[0])), maxx = Math.max(...pts.map((p) => p[0])), miny = Math.min(...pts.map((p) => p[1]));
    const P = pts.map(([x, y]) => [(x - minx + ox) * M, (y - miny) * M]);
    const dx = (ox - minx) * M, dy = -miny * M;
    const fl = prism(P, -100, 0);
    solids.push({ name: 'Room: ' + name, positions: fl.positions, indices: fl.indices });
    // walls: each edge a 100 mm thick box on the outside of the outline
    const wallsP = [], wallsI = [];
    const cc = P.slice(); const area = cc.reduce((a, p, k) => { const q = cc[(k + 1) % cc.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
    const sgn = area >= 0 ? 1 : -1;
    for (let k = 0; k < P.length; k++) {
      const a = P[k], b = P[(k + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!(L > 0)) continue;
      const nx = sgn * (b[1] - a[1]) / L * 100, ny = -sgn * (b[0] - a[0]) / L * 100;   // outward, 100 mm
      const q = prism([a, b, [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]], 0, height * M);
      const base = wallsP.length / 3; wallsP.push(...q.positions); for (const t of q.indices) wallsI.push(t + base);
    }
    solids.push({ name: 'Walls: ' + name, positions: wallsP, indices: wallsI });
    const fx = (x) => x * M + dx, fy = (y) => y * M + dy;
    const nl = parseInt(R.get('NrLums'), 10) || 0;
    for (let k = 1; k <= nl; k++) {
      const L = S.get(String(R.get('Lum' + k) || '').toUpperCase()), pos = nums(R.get('Lum' + k + '.Pos')), rot = nums(R.get('Lum' + k + '.Rot'));
      if (!L || !pos.every(Number.isFinite)) { issue('missing'); continue; }
      const b = nums(L.get('Box')).map((v) => (Number.isFinite(v) ? v * M : 100));
      const round = L.get('Shape') === '1';
      const g = round ? cylinder(fx(pos[0]), fy(pos[1]), pos[2] * M - b[2] / 2, b[0], b[2]) : box(fx(pos[0]), fy(pos[1]), pos[2] * M, b[0], b[1], b[2], rot[2], false);
      solids.push({ name: 'Luminaire: ' + (L.get('Name') || 'Luminaire'), positions: g.positions, indices: g.indices });
      facts.luminaires++;
    }
    const nf = parseInt(R.get('NrFurns'), 10) || 0;
    for (let k = 1; k <= nf; k++) {
      const F = S.get(String(R.get('Furn' + k) || '').toUpperCase()), pos = nums(R.get('Furn' + k + '.Pos')), sz = nums(R.get('Furn' + k + '.Size')), rot = nums(R.get('Furn' + k + '.Rot'));
      if (!F || !pos.every(Number.isFinite) || !sz.every(Number.isFinite)) { issue('missing'); continue; }
      const cyl = /CYL/i.test(F.get('Type') || '');
      const g = cyl ? cylinder(fx(pos[0] + sz[0] / 2), fy(pos[1] + sz[1] / 2), pos[2] * M, sz[0] * M, sz[2] * M) : box(fx(pos[0]), fy(pos[1]), pos[2] * M, sz[0] * M, sz[1] * M, sz[2] * M, rot[2], true);
      solids.push({ name: 'Furniture: ' + (F.get('Name') || 'Furniture'), positions: g.positions, indices: g.indices });
      facts.furniture++;
    }
    facts.rooms++;
    ox += maxx - minx + 1;
  }
  if (!facts.rooms) fail('stf.err.empty');
  return { solids, facts, issues: [...issues].map(([key, c]) => ({ key, n: c })) };
}
