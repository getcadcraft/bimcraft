/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: text written into the code_aster mesh, command and README files (solver-file text; the app words the report itself) */
/**
 * frame-aster.js — the frame model (frame-model.js) written as a Code_Aster case: mesh (.mail), command file (.comm), launch file
 * (.export) and README.txt. DOM-free. Code_Aster is a separate program the person installs and runs themselves; nothing of it is in
 * here: the files follow what its public manuals document, written for code_aster 17. No case from here has been run in the solver.
 *
 *   asterFrameCase(model, { name, readerLeftOut, alsoLeft }) → { name, files: [{ name, text }], report: { counts, leftOut: [{ what, n, why }] } }
 *     readerLeftOut = what the IFC analytical reader left out ([{ kind }]); alsoLeft = [{ what, why, n }] the model builder left out
 *   asterAngle(pi, pj, roll) → ANGL_VRIL (deg) that puts the solver's local y and z where ours are
 *
 * Units: mm, N, s, so MPa and tonne. Density is kg/m³ × 1e-12 = t/mm³.
 * Beams are POU_D_E (Euler-Bernoulli), the bending theory of our own frame solver, so the two can be compared. Plates are DKT on
 * their own four corner nodes (the model's plates are already a mesh). Springs are DIS_TR points. End releases split the node and
 * tie the unreleased directions with LIAISON_DDL. Loads inside a member split it; a varying line load is stepped (STEPS pieces).
 */
import { axesOf, expandTotals, G_ACC } from './frame-model.js';
import { prepare } from './frame-solve.js';
import { plateStiffness } from './plate.js';

export const ASTER_VERSION = 'code_aster 17';
export const STEPS = 10;
const DDL = ['DX', 'DY', 'DZ', 'DRX', 'DRY', 'DRZ'];
const FORCES = ['FX', 'FY', 'FZ', 'MX', 'MY', 'MZ'];
const snap = (v) => Math.round(v * 1e6) / 1e6 + 0;
const py = (v) => { if (!Number.isFinite(v)) return '0.0'; const s = String(+v.toPrecision(12) + 0); return /[.e]/.test(s) ? s : s + '.0'; };
const e14 = (v) => { const [m, x] = v.toExponential(14).split('e'); return (v < 0 ? '' : ' ') + m + 'E' + x[0] + x.slice(1).padStart(2, '0'); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const q = (s) => "'" + s + "'";
const tup = (list) => '(' + list.join(', ') + (list.length === 1 ? ',' : '') + ')';
const unitName = (s) => String(s || '').normalize('NFKD').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'frame';

/**
 * ANGL_VRIL for a member from pi to pj (mm) with our `roll`. The solver builds its local frame by turning the global axes about Z
 * (the plan direction of the member; zero for a member straight up or down, so its y is global Y), then tilting, then ANGL_VRIL about
 * x. Ours (frame-model.js axesOf) is the same for a sloping member, and for a vertical one has z = +X, so its y is -Y when the member
 * goes up: 180 degrees more. This is the one place the two conventions meet.
 */
export function asterAngle(pi, pj, roll = 0) {
  const { L, ex, ey } = axesOf(pi, pj, roll);
  const dx = pj[0] - pi[0], dy = pj[1] - pi[1];
  const a = Math.hypot(dx, dy) > 1e-9 * L ? Math.atan2(dy, dx) : 0;
  const y0 = [-Math.sin(a), Math.cos(a), 0];
  const z0 = [ex[1] * y0[2] - ex[2] * y0[1], ex[2] * y0[0] - ex[0] * y0[2], ex[0] * y0[1] - ex[1] * y0[0]];
  let deg = Math.atan2(dot(ey, z0), dot(ey, y0)) * 180 / Math.PI;
  deg = Math.round(deg * 1e9) / 1e9 + 0;
  return deg === -180 ? 180 : deg;
}

/** Break a comma-separated line so no line is longer than 79 characters (Python accepts it inside brackets). */
function wrap(line) {
  if (line.length < 80) return [line];
  if (line.startsWith('#')) return [line.slice(0, 79)];
  const indent = ' '.repeat(line.length - line.trimStart().length + 4);
  const out = [];
  let rest = line;
  while (rest.length >= 80) {
    let cut = rest.lastIndexOf(', ', 77);
    if (cut <= indent.length) break;
    out.push(rest.slice(0, cut + 1));
    rest = indent + rest.slice(cut + 2);
  }
  out.push(rest);
  return out;
}

export function asterFrameCase(model, { name: rawName, readerLeftOut = [], alsoLeft = [] } = {}) {
  const name = unitName(rawName || model.name);
  const left = new Map();
  const leave = (what, why, n = 1) => { const k = what + '|' + why; const o = left.get(k) || { what, why, n: 0 }; o.n += n; left.set(k, o); };
  const at = new Map(model.nodes.map((n) => [n.id, [snap(n.x), snap(n.y), snap(n.z)]]));
  const secs = new Map(model.sections.map((s) => [s.id, s])), mats = new Map(model.materials.map((m) => [m.id, m]));

  // ---- what can be written ----
  const members = [];
  for (const m of model.members) {
    const a = at.get(m.i), b = at.get(m.j), s = secs.get(m.section), mt = mats.get(m.material);
    if (!a || !b || !s || !mt) { leave('member', 'no node, section or material'); continue; }
    if (![s.A, s.Iy, s.Iz, s.J].every((v) => v > 0)) { leave('section', 'member with a section property of zero'); continue; }
    if (!(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 1e-3)) { leave('zero-length', 'member of zero length'); continue; }
    members.push(m);
  }
  const plates = [];
  for (const p of model.plates || []) {
    const mt = mats.get(p.material), pts = p.nodes.map((id) => at.get(id));
    const nu = mt ? mt.E / (2 * mt.G) - 1 : NaN;
    if (pts.some((x) => !x) || !(nu > -0.999 && nu < 0.4999) || !(p.t > 0)) { leave('plate', 'plate with a node, material or thickness that cannot be used'); continue; }
    const el = plateStiffness(pts, mt.E, nu, p.t);
    if (el.ax.warp > 0.01 * Math.sqrt(el.ax.area)) leave('warped-plate', 'written, but not flat: the flat plate element assumes a flat one');
    plates.push({ ...p, nodes: el.ax.order.map((k) => p.nodes[k]), normal: el.ax.ez });
  }
  const memberIds = new Set(members.map((m) => m.id)), plateById = new Map(plates.map((p) => [p.id, p]));
  const used = new Set();
  for (const m of members) { used.add(m.i); used.add(m.j); }
  for (const p of plates) for (const id of p.nodes) used.add(id);
  const unused = model.nodes.filter((n) => !used.has(n.id)).length;
  if (unused) leave('unused-node', 'node that no member or plate uses', unused);

  // line loads of the total loads worked out over the members that are written
  const src = expandTotals({ ...model, members, cases: model.cases.map((c) => ({ ...c, loads: c.loads.map((l) => (l.type === 'total' ? { ...l, members: l.members.filter((x) => memberIds.has(x)) } : l)) })) });

  // ---- mesh nodes ----
  const nodes = [];                                 // { name, p, from }
  const addNode = (p, from) => { nodes.push({ name: 'N' + (nodes.length + 1), p, from }); return nodes.length - 1; };
  const nodeOf = new Map();
  for (const n of model.nodes) if (used.has(n.id)) nodeOf.set(n.id, addNode(at.get(n.id), n.id));

  // ---- members: cut where a load starts, ends or acts; split the node at a released end ----
  const cuts = new Map(members.map((m) => [m.id, []]));
  const len = new Map(members.map((m) => [m.id, axesOf(at.get(m.i), at.get(m.j), m.roll || 0).L]));
  const span = (l, L) => {
    const a0 = l.a ?? 0, b0 = l.b ?? L;
    return { a: Math.max(0, Math.min(L, a0)), b: Math.max(0, Math.min(L, b0)), at: (x) => (b0 - a0 > 0 ? l.w + ((l.w2 ?? l.w) - l.w) * (x - a0) / (b0 - a0) : l.w) };
  };
  for (const c of src.cases) for (const l of c.loads) {
    if (!memberIds.has(l.member)) continue;
    const L = len.get(l.member), list = cuts.get(l.member);
    if (l.type === 'point') { if (l.a <= L + 1e-9) list.push(Math.min(l.a, L)); }
    else if (l.type === 'udl') {
      const s = span(l, L);
      if (s.b - s.a < 1e-9) continue;
      const n = l.w2 !== undefined && l.w2 !== l.w ? STEPS : 1;
      for (let k = 0; k <= n; k++) list.push(s.a + (s.b - s.a) * k / n);
    }
  }
  const beams = [];                                 // { name, nodes: [a, b], member, x0, x1, sec, mat }
  const ties = [];                                  // { terms: [[node, ddl, coef]] }
  const info = new Map();                           // member id → { axes, stations: [[x, node]], pieces: [beam] }
  let released = 0;
  for (const m of members) {
    const a = at.get(m.i), b = at.get(m.j), L = len.get(m.id), axes = axesOf(a, b, m.roll || 0);
    const xs = [];
    for (const x of cuts.get(m.id).sort((p, r) => p - r)) if (x > 1e-2 && x < L - 1e-2 && !(xs.length && x - xs[xs.length - 1] < 1e-2)) xs.push(x);
    const end = (id, rel) => {
      const joint = nodeOf.get(id);
      if (!rel.some(Boolean)) return joint;
      released++;
      const own = addNode(at.get(id), id);
      // translations (0..2) and rotations (3..5): the directions of the member that are not released are tied to the joint
      for (const base of [0, 3]) {
        const kept = [0, 1, 2].filter((k) => !rel[base + k]);
        if (kept.length === 3) { for (let d = 0; d < 3; d++) ties.push({ terms: [[own, base + d, 1], [joint, base + d, -1]] }); continue; }
        for (const k of kept) {
          const e = [axes.ex, axes.ey, axes.ez][k];
          const comps = [0, 1, 2].filter((d) => Math.abs(e[d]) > 1e-9);
          const c = comps.length === 1 ? () => 1 : (d) => e[d];
          ties.push({ terms: [...comps.map((d) => [own, base + d, c(d)]), ...comps.map((d) => [joint, base + d, -c(d)])] });
        }
      }
      return own;
    };
    const stations = [[0, end(m.i, m.rel.i)]];
    for (const x of xs) stations.push([x, addNode([0, 1, 2].map((d) => snap(a[d] + (b[d] - a[d]) * x / L)), null)]);
    stations.push([L, end(m.j, m.rel.j)]);
    const pieces = [];
    for (let k = 0; k + 1 < stations.length; k++) {
      const piece = { nodes: [stations[k][1], stations[k + 1][1]], member: m, x0: stations[k][0], x1: stations[k + 1][0] };
      beams.push(piece); pieces.push(piece);
    }
    info.set(m.id, { axes, stations, pieces });
  }

  // ---- supports, springs, and directions nothing holds ----
  const supports = new Map();                       // 'DX,DY' → { dofs, nodes: [] }
  const holdAt = (node, dofs) => { const k = dofs.join(); const g = supports.get(k) || { dofs, nodes: [] }; g.nodes.push(node); supports.set(k, g); };
  const springs = new Map();                        // 'k1,…,k6' → { k, nodes: [] }
  const held = new Map();                           // model node id → Set of held or sprung dofs
  for (const s of model.supports) {
    if (!nodeOf.has(s.node)) { leave('support', 'support on a node that is not in the mesh'); continue; }
    const n = nodeOf.get(s.node), dofs = [0, 1, 2, 3, 4, 5].filter((d) => s.fix[d]);
    if (dofs.length) holdAt(n, dofs);
    const k = [0, 1, 2, 3, 4, 5].map((d) => (!s.fix[d] && s.k && s.k[d] > 0 ? s.k[d] : 0));
    if (k.some((v) => v > 0)) { const key = k.map(py).join(); const g = springs.get(key) || { k, nodes: [] }; g.nodes.push(n); springs.set(key, g); }
    held.set(s.node, new Set([0, 1, 2, 3, 4, 5].filter((d) => s.fix[d] || k[d] > 0)));
  }
  // ---- rigid floors: in plan the nodes move as one with the first of them ----
  const floorTies = [];
  const written = [];                               // the floors the case holds: what our solver is asked about
  const tied = new Set();
  for (const d of model.diaphragms || []) {
    const ids = (d.nodes || []).filter((id) => nodeOf.has(id) && !tied.has(id));
    const free = ids.filter((id) => ![0, 1, 5].some((k) => held.get(id)?.has(k)));
    if (ids.length > free.length) leave('floor-support', 'floor node held or on a spring in plan: not tied to its floor', ids.length - free.length);
    if (free.length < 2) { leave('floor', 'rigid floor with fewer than two free nodes in the mesh'); continue; }
    written.push({ ...d, nodes: free });
    const master = nodeOf.get(free[0]), pm = nodes[master].p;
    for (const id of free) {
      tied.add(id);
      const n = nodeOf.get(id);
      if (n === master) continue;
      const dx = nodes[n].p[0] - pm[0], dy = nodes[n].p[1] - pm[1];
      floorTies.push({ terms: [[n, 0, 1], [master, 0, -1], ...(Math.abs(dy) > 1e-9 ? [[master, 5, dy]] : [])] });
      floorTies.push({ terms: [[n, 1, 1], [master, 1, -1], ...(Math.abs(dx) > 1e-9 ? [[master, 5, -dx]] : [])] });
      floorTies.push({ terms: [[n, 5, 1], [master, 5, -1]] });
    }
  }
  // where our own solver finds a direction no member resists (a joint where every end is pinned), the joint is held there
  let prep = null;
  const clean = { ...model, members, plates, supports: model.supports.filter((s) => nodeOf.has(s.node)), diaphragms: written, nodes: model.nodes.filter((n) => used.has(n.id)) };
  if (!clean.plates.length) delete clean.plates;
  if (!written.length) delete clean.diaphragms;
  if (members.length || plates.length) { try { prep = prepare(clean); } catch { prep = null; } }
  const idleTies = [];
  if (prep && !prep.error) {
    for (const r of prep.rotSprings) {
      const id = clean.nodes[r.n].id, v = r.v.map((x) => (Math.abs(x) > 1e-9 ? x : 0));
      const comps = [0, 1, 2].filter((d) => v[d]);
      if (comps.length === 1) holdAt(nodeOf.get(id), [3 + comps[0]]);
      else idleTies.push({ terms: comps.map((d) => [nodeOf.get(id), 3 + d, v[d]]) });
    }
    for (let n = 0; n < clean.nodes.length; n++) for (let d = 0; d < 3; d++) if (prep.idle[6 * n + d]) holdAt(nodeOf.get(clean.nodes[n].id), [d]);
  } else if (members.length || plates.length) leave('not-checked', 'our own solver does not solve this model (' + (prep?.error?.code || 'error') + '): expect the same from the case');

  const allTies = [...ties, ...idleTies, ...floorTies];

  // ---- elements and groups ----
  let ne = 0;
  const elName = () => 'M' + (++ne);
  for (const b of beams) b.name = elName();
  const quads = plates.map((p) => ({ p, name: elName(), nodes: p.nodes.map((id) => nodeOf.get(id)) }));
  const points = [];
  const springGroups = [...springs.values()].map((g, i) => ({ ...g, group: 'D' + (i + 1), els: g.nodes.map((n) => { const e = { name: elName(), node: n }; points.push(e); return e.name; }) }));

  const eGroups = [];                               // [name, element names]
  const bySec = new Map(), matNames = new Map();
  const matOf = (id) => { if (!matNames.has(id)) matNames.set(id, 'MA' + (matNames.size + 1)); return matNames.get(id); };
  for (const b of beams) { const k = JSON.stringify([b.member.section, b.member.material]); (bySec.get(k) || bySec.set(k, { section: b.member.section, material: b.member.material, els: [] }).get(k)).els.push(b.name); }
  const secGroups = [...bySec.values()].map((g, i) => ({ ...g, group: 'S' + (i + 1), mater: matOf(g.material) }));
  const byPlate = new Map();
  for (const e of quads) { const k = JSON.stringify([e.p.t, e.p.material]); (byPlate.get(k) || byPlate.set(k, { t: e.p.t, material: e.p.material, els: [] }).get(k)).els.push(e.name); }
  const plateGroups = [...byPlate.values()].map((g, i) => ({ ...g, group: 'P' + (i + 1), mater: matOf(g.material) }));
  for (const g of [...secGroups, ...plateGroups]) eGroups.push([g.group, g.els]);
  for (const g of springGroups) eGroups.push([g.group, g.els]);
  const rolls = [];
  members.forEach((m, i) => {
    const deg = asterAngle(at.get(m.i), at.get(m.j), m.roll || 0);
    if (Math.abs(deg) < 1e-7) return;
    const group = 'R' + (i + 1);
    eGroups.push([group, info.get(m.id).pieces.map((p) => p.name)]);
    rolls.push({ group, deg });
  });

  const nGroups = [];                               // [name, node indices]
  const supGroups = [...supports.values()].map((g, i) => ({ ...g, group: 'A' + (i + 1) }));
  for (const g of supGroups) nGroups.push([g.group, g.nodes]);
  const single = new Map();                         // node index → one-node group
  const one = (n) => { if (!single.has(n)) single.set(n, 'Q' + (n + 1)); return single.get(n); };
  for (const t of allTies) for (const term of t.terms) one(term[0]);

  // ---- loads, one charge a case ----
  const usedPlateGroups = new Map(), usedPieces = new Map(), usedPointGroups = new Map();
  const lineGroup = (b) => { if (!usedPieces.has(b.name)) { usedPieces.set(b.name, 'L' + b.name.slice(1)); eGroups.push([usedPieces.get(b.name), [b.name]]); } return usedPieces.get(b.name); };
  const plateGroup = (id) => {
    if (!usedPlateGroups.has(id)) { const e = quads.find((x) => x.p.id === id); usedPlateGroups.set(id, 'E' + e.name.slice(1)); eGroups.push([usedPlateGroups.get(id), [e.name]]); }
    return usedPlateGroups.get(id);
  };
  const dirVec = (dir, axes) => (dir === 'X' ? [1, 0, 0] : dir === 'Y' ? [0, 1, 0] : dir === 'Z' ? [0, 0, 1] : dir === 'x' ? axes.ex : dir === 'y' ? axes.ey : axes.ez);
  const cases = src.cases.map((c, ci) => {
    const nodal = new Map(), line = new Map(), area = new Map();
    const addNodal = (n, F) => { const v = nodal.get(n) || [0, 0, 0, 0, 0, 0]; F.forEach((x, d) => { v[d] += x; }); nodal.set(n, v); };
    const addTo = (map, k, vec) => { const v = map.get(k) || [0, 0, 0]; vec.forEach((x, d) => { v[d] += x; }); map.set(k, v); };
    for (const l of c.loads) {
      if (l.type === 'node') {
        if (!nodeOf.has(l.node)) { leave('load', 'load on a node that is not in the mesh'); continue; }
        addNodal(nodeOf.get(l.node), l.F);
      } else if (l.type === 'udl' || l.type === 'point') {
        const m = info.get(l.member);
        if (!m) { leave('load', 'load on a member that is not in the mesh'); continue; }
        const L = len.get(l.member), g = dirVec(l.dir, m.axes);
        if (l.type === 'point') {
          if (l.a > L + 1e-9) { leave('load-past-end', 'point load past the end of its member'); continue; }
          const x = Math.max(0, Math.min(L, l.a));
          const s = m.stations.reduce((best, st) => (Math.abs(st[0] - x) < Math.abs(best[0] - x) ? st : best));
          addNodal(s[1], [...g.map((v) => v * l.P), 0, 0, 0]);
        } else {
          const s = span(l, L);
          if (s.b - s.a < 1e-9) { leave('load', 'line load of no length on its member'); continue; }
          for (const p of m.pieces) {
            const mid = (p.x0 + p.x1) / 2;
            if (mid < s.a || mid > s.b) continue;
            const w = s.at(mid);
            addTo(line, lineGroup(p), g.map((v) => v * w));
          }
        }
      } else if (l.type === 'area') {
        const p = plateById.get(l.plate);
        if (!p) { leave('load', 'area load on a plate that is not in the mesh'); continue; }
        const g = l.dir === 'n' ? p.normal : dirVec(l.dir, null);
        addTo(area, plateGroup(p.id), g.map((v) => v * l.p));
      } else leave('load-kind', 'load of a kind with no line in the case (' + String(l.type).slice(0, 20) + ')');
    }
    for (const n of nodal.keys()) if (!usedPointGroups.has(n)) { usedPointGroups.set(n, 'W' + (n + 1)); nGroups.push([usedPointGroups.get(n), [n]]); }
    return { concept: 'C' + (ci + 1), id: c.id, title: c.name, nodal, line, area, self: c.selfWeight || 0 };
  });
  for (const [n, g] of single) nGroups.push([g, [n]]);

  // ---- mesh file ----
  const M = [' TITRE', ' ' + name + ' - frame analysis, mm (' + ASTER_VERSION + ')', ' FINSF', ' %', ' COOR_3D'];
  for (const n of nodes) M.push(' ' + n.name.padEnd(8) + ' ' + n.p.map(e14).join(' '));
  M.push(' FINSF', ' %');
  const nm = (k) => nodes[k].name.padEnd(9);
  const block = (type, list, of) => { if (!list.length) return; M.push(' ' + type); for (const e of list) M.push((' ' + e.name.padEnd(9) + of(e).map(nm).join('')).trimEnd()); M.push(' FINSF', ' %'); };
  block('SEG2', beams, (b) => b.nodes);
  block('QUAD4', quads, (e) => e.nodes);
  block('POI1', points, (e) => [e.node]);
  const group = (kind, gname, names) => { M.push(' ' + kind, ' ' + gname); for (let i = 0; i < names.length; i += 7) M.push(' ' + names.slice(i, i + 7).join(' ')); M.push(' FINSF', ' %'); };
  for (const [g, els] of eGroups) group('GROUP_MA', g, els);
  for (const [g, ns] of nGroups) group('GROUP_NO', g, ns.map((k) => nodes[k].name));
  M.push(' FIN');

  // ---- command file ----
  const C = [
    '# ' + name + '.comm - a linear static frame case for ' + ASTER_VERSION + '.',
    '# Code_Aster is a separate program. This case has not been run in it.',
    '# Units: mm, N, s -> MPa, tonne; density t/mm3; gravity mm/s2.',
    '', 'DEBUT()', '',
    "MAIL = LIRE_MAILLAGE(FORMAT='ASTER', UNITE=20)", '',
  ];
  const list = (names) => tup(names.map(q));
  const affe = [];
  if (secGroups.length) affe.push("    _F(GROUP_MA=" + list(secGroups.map((g) => g.group)) + ", PHENOMENE='MECANIQUE', MODELISATION='POU_D_E'),");
  if (plateGroups.length) affe.push("    _F(GROUP_MA=" + list(plateGroups.map((g) => g.group)) + ", PHENOMENE='MECANIQUE', MODELISATION='DKT'),");
  if (springGroups.length) affe.push("    _F(GROUP_MA=" + list(springGroups.map((g) => g.group)) + ", PHENOMENE='MECANIQUE', MODELISATION='DIS_TR'),");
  C.push('MODELE = AFFE_MODELE(MAILLAGE=MAIL, AFFE=(', ...affe, '))', '');
  for (const [id, concept] of matNames) {
    const mt = mats.get(id);
    let nu = mt.E / (2 * mt.G) - 1;
    if (!(nu > -0.999 && nu < 0.4999)) { nu = Math.min(0.4999, Math.max(-0.999, nu)); leave('material', "E and G give a Poisson's ratio the solver refuses: it was limited"); }
    C.push('# ' + concept + ': ' + String(mt.name).replace(/[^\x20-\x7e]/g, '?').slice(0, 40) + ', ' + py(mt.rho) + ' kg/m3', concept + ' = DEFI_MATERIAU(ELAS=_F(E=' + py(mt.E) + ', NU=' + py(nu) + ', RHO=' + py(mt.rho * 1e-12) + '))', '');
  }
  C.push('CHMAT = AFFE_MATERIAU(MAILLAGE=MAIL, AFFE=(', ...[...secGroups, ...plateGroups].map((g) => '    _F(GROUP_MA=' + q(g.group) + ', MATER=' + g.mater + '),'), '))', '');
  C.push('CARA = AFFE_CARA_ELEM(', '    MODELE=MODELE,');
  if (secGroups.length) C.push('    POUTRE=(', ...secGroups.map((g) => { const s = secs.get(g.section); return '        _F(GROUP_MA=' + q(g.group) + ", SECTION='GENERALE', CARA=('A', 'IY', 'IZ', 'JX'), VALE=(" + [s.A, s.Iy, s.Iz, s.J].map(py).join(', ') + ')),'; }), '    ),');
  if (rolls.length) C.push('    ORIENTATION=(', ...rolls.map((r) => '        _F(GROUP_MA=' + q(r.group) + ", CARA='ANGL_VRIL', VALE=(" + py(r.deg) + ',)),'), '    ),');
  if (plateGroups.length) C.push('    COQUE=(', ...plateGroups.map((g) => '        _F(GROUP_MA=' + q(g.group) + ', EPAIS=' + py(g.t) + '),'), '    ),');
  if (springGroups.length) C.push('    DISCRET=(', ...springGroups.flatMap((g) => [
    '        _F(GROUP_MA=' + q(g.group) + ", CARA='K_TR_D_N', REPERE='GLOBAL', VALE=(" + g.k.map(py).join(', ') + ')),',
    '        _F(GROUP_MA=' + q(g.group) + ", CARA='M_TR_D_N', VALE=(" + Array(10).fill('0.0').join(', ') + ')),',
  ]), '    ),');
  C.push(')', '');

  C.push('# supports, end releases, rigid floors', 'APPUI = AFFE_CHAR_MECA(', '    MODELE=MODELE,');
  if (supGroups.length) C.push('    DDL_IMPO=(', ...supGroups.map((g) => '        _F(GROUP_NO=' + q(g.group) + ', ' + g.dofs.map((d) => DDL[d] + '=0.0').join(', ') + '),'), '    ),');
  if (allTies.length) C.push('    LIAISON_DDL=(', ...allTies.map((t) => '        _F(GROUP_NO=' + list(t.terms.map((x) => single.get(x[0]))) + ', DDL=' + tup(t.terms.map((x) => q(DDL[x[1]]))) + ', COEF_MULT=' + tup(t.terms.map((x) => py(x[2]))) + ', COEF_IMPO=0.0),'), '    ),');
  C.push(')', '');
  if (!supGroups.length && !springGroups.length) leave('no-supports', 'the model has no support: the solver will stop on it');

  for (const c of cases) {
    const title = String(c.title).replace(/[^\x20-\x7e]/g, '?').slice(0, 60);
    C.push('# ' + c.concept + ': ' + title, c.concept + ' = AFFE_CHAR_MECA(', '    MODELE=MODELE,');
    const nodal = [...c.nodal];
    let wrote = false;
    if (nodal.length) { wrote = true; C.push('    FORCE_NODALE=(', ...nodal.map(([n, F]) => '        _F(GROUP_NO=' + q(usedPointGroups.get(n)) + ', ' + FORCES.map((f, d) => (F[d] ? f + '=' + py(F[d]) : null)).filter(Boolean).concat(F.some(Boolean) ? [] : ['FZ=0.0']).join(', ') + '),'), '    ),'); }
    if (c.line.size) { wrote = true; C.push('    FORCE_POUTRE=(', ...[...c.line].map(([g, w]) => '        _F(GROUP_MA=' + q(g) + ', FX=' + py(w[0]) + ', FY=' + py(w[1]) + ', FZ=' + py(w[2]) + '),'), '    ),'); }
    if (c.area.size) { wrote = true; C.push('    FORCE_COQUE=(', ...[...c.area].map(([g, w]) => '        _F(GROUP_MA=' + q(g) + ', FX=' + py(w[0]) + ', FY=' + py(w[1]) + ', FZ=' + py(w[2]) + '),'), '    ),'); }
    if (c.self) { wrote = true; C.push('    PESANTEUR=_F(GRAVITE=' + py(Math.abs(c.self) * G_ACC * 1000) + ', DIRECTION=(0.0, 0.0, ' + (c.self > 0 ? '-1.0' : '1.0') + ')),'); }
    if (!wrote) {
      const b = beams.length ? "FORCE_POUTRE=_F(GROUP_MA=" + q(secGroups[0].group) + ', FZ=0.0)' : 'FORCE_COQUE=_F(GROUP_MA=' + q(plateGroups[0]?.group) + ', FZ=0.0)';
      C.push('    ' + b + ',  # a case with no load');
    }
    C.push(')', '');
  }

  // factors of the combinations, one constant per value
  const factors = new Map();
  const factor = (f) => { const k = py(f); if (!factors.has(k)) factors.set(k, 'K' + (factors.size + 1)); return factors.get(k); };
  const caseOf = new Map(cases.map((c) => [c.id, c.concept]));
  const combos = src.combos.map((c, i) => ({ concept: 'RK' + (i + 1), title: c.name, parts: c.factors.filter((f) => caseOf.has(f.case)).map((f) => [caseOf.get(f.case), factor(f.f)]) })).filter((c) => { if (c.parts.length) return true; leave('combo', 'combination with no case in it'); return false; });
  for (const [v, k] of factors) C.push(k + ' = DEFI_CONSTANTE(VALE=' + v + ')');
  if (factors.size) C.push('');
  const results = [];
  const solve = (concept, title, excit) => {
    C.push('# ' + String(title).replace(/[^\x20-\x7e]/g, '?').slice(0, 60), concept + ' = MECA_STATIQUE(', '    MODELE=MODELE,', '    CHAM_MATER=CHMAT,', '    CARA_ELEM=CARA,', '    EXCIT=(', '        _F(CHARGE=APPUI),', ...excit, '    ),', ')',
      concept + " = CALC_CHAMP(reuse=" + concept + ', RESULTAT=' + concept + ", CONTRAINTE=('EFGE_ELNO',), FORCE=('REAC_NODA',))", '');
    results.push(concept);
  };
  for (const c of cases) solve('R' + c.concept, 'case ' + c.title, ['        _F(CHARGE=' + c.concept + '),']);
  for (const c of combos) solve(c.concept, 'combination ' + c.title, c.parts.map(([cc, k]) => '        _F(CHARGE=' + cc + ', FONC_MULT=' + k + '),'));
  if (results.length) {
    C.push("IMPR_RESU(FORMAT='MED', UNITE=80, RESU=(", ...results.map((r) => '    _F(RESULTAT=' + r + '),'), '))', '',
      "IMPR_RESU(FORMAT='RESULTAT', UNITE=8, RESU=(", ...results.map((r) => '    _F(RESULTAT=' + r + ", NOM_CHAM=('DEPL', 'REAC_NODA', 'EFGE_ELNO')),"), '))', '');
  }
  C.push('FIN()', '');

  const exp = ['P actions make_etude', 'P version stable', 'P memory_limit 4096', 'P time_limit 3600', 'P ncpus 1', 'P mpi_nbcpu 1', '',
    'F comm ' + name + '.comm D 1', 'F mail ' + name + '.mail D 20', 'F rmed ' + name + '.rmed R 80', 'F resu ' + name + '.resu R 8', 'F mess ' + name + '.mess R 6', ''];

  for (const x of readerLeftOut) leave('ifc-reader', 'not read from the IFC analytical records: ' + String(x.what ?? x.why ?? x.kind ?? x).replace(/[^\x20-\x7e]/g, '?').slice(0, 80), x.n || 1);
  for (const x of alsoLeft) leave(x.what, x.why, x.n || 1);
  const leftOut = [...left.values()];
  const counts = { nodes: nodes.length, beams: beams.length, members: members.length, plates: quads.length, springs: points.length, releases: released, floors: written.length, cases: cases.length, combos: combos.length };
  const clip = (s) => String(s ?? '').replace(/[^\x20-\x7e]/g, '?').slice(0, 60);
  const table = (rows) => rows.map(([a, b]) => '  ' + String(a).padEnd(9) + b);
  const readme = [
    name + ' - a frame analysis as a Code_Aster case',
    '',
    'Written for ' + ASTER_VERSION + '. Code_Aster is a separate program that you install yourself.',
    'This case has NOT been run in the solver. Read the .mess file after a run and check the results before you rely on them.',
    'Linear static analysis only. Results are not read back into the program that wrote the case.',
    '',
    'UNITS',
    '  mm, N, s: stresses in MPa, mass in tonne. Density is written as kg/m3 x 1e-12 (t/mm3). Gravity ' + py(G_ACC * 1000) + ' mm/s2.',
    '',
    'FILES',
    '  ' + name + '.mail    the mesh: ' + counts.nodes + ' nodes, ' + counts.beams + ' SEG2, ' + counts.plates + ' QUAD4, ' + counts.springs + ' POI1',
    '  ' + name + '.comm    the commands: ' + counts.cases + ' load cases and ' + counts.combos + ' combinations',
    '  ' + name + '.export  the launch file',
    '',
    'RUN IT (in a terminal, inside this folder)',
    '  run_aster ' + name + '.export',
    '  The run writes ' + name + '.rmed (MED, for ParaView or Salome), ' + name + '.resu (text) and ' + name + '.mess.',
    '',
    'THE MODEL',
    '  Beams are POU_D_E (no shear deformation), with A, IY, IZ, JX from the model. Plates are DKT (thin plate theory) on their',
    '  four corner nodes, so thick slabs can differ from a thick-plate element.',
    '  A line load on part of a member splits the member at the ends of the load. A load that varies along the member is',
    '  written as ' + STEPS + ' equal steps, each with the value at its middle. A point load inside a member splits it there.',
    '  A released member end has its own node, tied to the joint (LIAISON_DDL) in every direction that is not released.',
    '  A rigid floor ties DX, DY and DRZ of its nodes to the first of them.',
    '  Where no member holds a rotation or movement of a joint (every end pinned) that direction is held at the joint.',
    '',
    'LOCAL AXES',
    '  Member x runs from the first node to the second. The model has y and z turned by `roll` about x; ANGL_VRIL is that turn',
    '  in the solver\'s own frame (groups R<n>, the n-th member):',
    '    member                  our local z            solver local y at ANGL_VRIL 0     ANGL_VRIL written',
    '    sloping or level        up, square to x        level, to the left of x           roll',
    '    vertical, going up      global +X              global +Y                         roll + 180',
    '    vertical, going down    global +X              global +Y                         roll',
    '  IY is the second moment about local y (bending in the x-z plane), IZ about local z, in both.',
    '',
    'NAMES (mesh name = name in the model)',
    'Nodes (a released end node and a cut point are listed with no model name)',
    ...table(nodes.filter((n) => n.from !== null).map((n) => [n.name, clip(n.from)])),
    'Members (first piece .. last piece)',
    ...table(members.map((m, i) => { const p = info.get(m.id).pieces; return [p[0].name + (p.length > 1 ? '..' + p[p.length - 1].name : ''), clip(m.id) + (rolls.some((r) => r.group === 'R' + (i + 1)) ? ' (R' + (i + 1) + ')' : '')]; })),
    ...(quads.length ? ['Plates', ...table(quads.map((e) => [e.name, clip(e.p.id)]))] : []),
    'Load cases',
    ...table(cases.map((c) => [c.concept, clip(c.title) + ' (result R' + c.concept + ')'])),
    ...(combos.length ? ['Combinations', ...table(combos.map((c) => [c.concept, clip(c.title)]))] : []),
    '',
    'LEFT OUT OR CHANGED',
    ...(leftOut.length ? leftOut.map((l) => '  ' + l.n + ' x ' + l.what + ': ' + l.why) : ['  Nothing.']),
    '',
  ];
  return {
    name,
    files: [
      { name: name + '.comm', text: C.flatMap(wrap).join('\n') },
      { name: name + '.mail', text: M.join('\n') + '\n' },
      { name: name + '.export', text: exp.join('\n') },
      { name: 'README.txt', text: readme.join('\n') },
    ],
    report: { counts, leftOut },
  };
}
