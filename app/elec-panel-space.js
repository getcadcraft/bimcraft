/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elec-panel-space.js — the space kept around an electrical panel: the working space in front of it and the dedicated space above and below it, drawn on
 * the plan (rsu-electrical.js) and checked against what the model holds. An aid, not a code check. No DOM: bin/test-bimcraft.mjs --panelspace runs it.
 *
 *   panelSpaces(w, opts) → [{ guid, id, tag, storey, off, work, dedicated, figures, face }] for every panel on a wall or standing free
 *       work / dedicated = { poly: [[x, y] × 4] (the level's plan mm), z0, z1 (mm above the level's floor) }; off = the typed reason it has none
 *       (then work and dedicated are null). [] when the project has Panel spaces off.
 *       opts = { devices, settings, storey (only this level), slabs (false: no ceiling stop, for the plan's outlines) }
 *   checkPanelSpaces(w, opts) → { findings: [{ panel, tag, space: 'work' | 'dedicated', other, what, storey, select: [guid], text }], skipped: [{ panel, tag, reason, text }], spaces }
 *
 * Figures: the project's CadCraft_ElectricalSettings (elec-circuits.js); a panel may type its own working depth. Working space: out from the panel's face,
 * as wide as the panel or the least width, floor to the working height (or the panel's top). Dedicated space: the panel's own width and depth, floor to
 * the given height above its top, stopped under the first floor or ceiling over the panel.
 * What is looked at: every built element with a shape (walls by their centre line, the rest by their triangles' outline in plan and their height range).
 * Not looked at: floors, ceilings and roofs, doors, windows and openings, ground, the panel's own wall, other panels side by side on the same face
 * (for the working space), and electrical things (in the dedicated space). A crossing of 5 mm or less is not reported.
 */

import { readDevices, isBoard, DEVICES } from './res-elec.js';
import { readElecSettings } from './elec-circuits.js';
import { readWalls } from './model-walls.js';
import { arcPoints } from './model-arcs.js';
import { prismsOf } from './design-read.js';
import { readRuns, carrierOf } from './mep-model.js';
import { ids, val, apply4, inv4, productTriangles } from './ifc-util.js';
import { t as tr } from './i18n.js';

export const TOL = 5;

// ------------------------------------------------------------------------------------------------------------ plane geometry
/** The outline around a set of points (monotone chain), anticlockwise. */
export function hull(pts) {
  const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return P;
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 1e-9) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(P), ...half(P.reverse())];
}
/** How far two convex outlines run into each other (mm): the smallest overlap over every edge's normal; 0 or less = apart. */
export function overlapDepth(A, B) {
  let depth = Infinity;
  for (const poly of [A, B]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < 1e-9) continue;
      const nx = -(q[1] - p[1]) / L, ny = (q[0] - p[0]) / L;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const v of A) { const d = v[0] * nx + v[1] * ny; if (d < a0) a0 = d; if (d > a1) a1 = d; }
      for (const v of B) { const d = v[0] * nx + v[1] * ny; if (d < b0) b0 = d; if (d > b1) b1 = d; }
      depth = Math.min(depth, Math.min(a1, b1) - Math.max(a0, b0));
      if (depth <= 0) return depth;
    }
  }
  return depth;
}
const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const rect = (at, u, n, half, depth) => [[at[0] - u[0] * half, at[1] - u[1] * half], [at[0] + u[0] * half, at[1] + u[1] * half], [at[0] + u[0] * half + n[0] * depth, at[1] + u[1] * half + n[1] * depth], [at[0] - u[0] * half + n[0] * depth, at[1] - u[1] * half + n[1] * depth]];

const worlds = (w) => { const m = new Map(); return (st) => { if (!m.has(st)) m.set(st, st ? w.storeyWorld(st) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); return m.get(st); }; };
const typeCode = (w, n) => { try { return w.api.GetTypeCodeFromName(n); } catch (e) { return 0; } };

// ------------------------------------------------------------------------------------------------------------ floors and ceilings over a panel
function covers(w) {
  const out = [];
  const list = (cls) => { try { return ids(w.api, w.mid, cls); } catch (e) { return []; } };
  const take = (id) => { try { out.push(...prismsOf(w, id)); } catch (e) { /* a shape that is not read */ } };
  for (const id of list('IFCSLAB')) take(id);
  for (const id of list('IFCCOVERING')) {
    let ceiling = false;
    try { ceiling = !!w.readPset(id, 'CadCraft_Ceiling') || String(w.api.GetLine(w.mid, id, false).PredefinedType?.value || '') === 'CEILING'; } catch (e) { /* not a ceiling */ }
    if (ceiling) take(id);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------------ the spaces
export function panelSpaces(w, opts = {}) {
  const S = opts.settings || readElecSettings(w);
  if (!S.panelSpaces) return [];
  const boards = (opts.devices || readDevices(w)).filter((d) => isBoard(d.kind) && (opts.storey === undefined || d.storey === opts.storey));
  if (!boards.length) return [];
  const world = worlds(w);
  const slabs = opts.slabs === false ? [] : covers(w);
  return boards.map((d) => {
    const body = DEVICES[d.kind].body;
    const n = [Math.cos(d.angle), Math.sin(d.angle)], u = [n[1], -n[0]];
    const top = d.height + body.h / 2;
    const depth = d.workDepth > 0 ? d.workDepth : S.workDepth, width = Math.max(S.workWidthMin, body.w);
    const figures = { workDepth: depth, ownDepth: d.workDepth > 0, workWidth: width, workHeight: Math.max(S.workHeight, top), dedicatedAbove: S.dedicatedAbove, capped: false };
    const base = { guid: d.guid, id: d.id, tag: d.tag, storey: d.storey, off: d.spaceOff, figures, face: { at: d.at, n, u }, work: null, dedicated: null };
    if (d.spaceOff) return base;
    base.work = { poly: rect(d.at, u, n, width / 2, depth), z0: 0, z1: figures.workHeight };
    const own = rect(d.at, u, n, body.w / 2, body.d);
    let z1 = top + S.dedicatedAbove;
    if (slabs.length) {
      const M = world(d.storey), floor = M[14];
      const flat = own.map((p) => { const q = apply4(M, p[0], p[1], 0); return [q[0], q[1]]; });
      for (const s of slabs) {
        const under = s.z0 - floor;
        if (under < top - TOL || under >= z1) continue;
        if (overlapDepth(flat, hull(s.poly)) <= TOL || !flat.some((p) => inside(p, s.poly))) continue;
        if ((s.holes || []).some((h) => flat.every((p) => inside(p, h)))) continue;
        z1 = under; figures.capped = true;
      }
    }
    base.dedicated = { poly: own, z0: 0, z1 };
    return base;
  });
}

// ------------------------------------------------------------------------------------------------------------ what stands in them
const SKIP = ['IFCSLAB', 'IFCSLABSTANDARDCASE', 'IFCSLABELEMENTEDCASE', 'IFCCOVERING', 'IFCROOF', 'IFCOPENINGELEMENT', 'IFCOPENINGSTANDARDCASE', 'IFCVOIDINGFEATURE', 'IFCDOOR', 'IFCDOORSTANDARDCASE', 'IFCWINDOW', 'IFCWINDOWSTANDARDCASE', 'IFCVIRTUALELEMENT', 'IFCGEOGRAPHICELEMENT', 'IFCCIVILELEMENT', 'IFCSPACE'];
const ELECTRICAL = ['IFCELECTRICDISTRIBUTIONBOARD', 'IFCOUTLET', 'IFCSWITCHINGDEVICE', 'IFCSENSOR', 'IFCLIGHTFIXTURE', 'IFCJUNCTIONBOX', 'IFCPROTECTIVEDEVICE', 'IFCCABLESEGMENT', 'IFCCABLEFITTING', 'IFCCABLECARRIERSEGMENT', 'IFCCABLECARRIERFITTING', 'IFCELECTRICAPPLIANCE', 'IFCELECTRICDISTRIBUTIONPOINT', 'IFCTRANSFORMER', 'IFCELECTRICTIMECONTROL'];

/** Every built element as an outline in the model's plan and a height range: { guid, id, kind, what, electrical, poly, z0, z1 }. */
function obstacles(w, devs, t) {
  const api = w.api, out = [];
  let Ci = null;
  try { Ci = inv4([...api.GetCoordinationMatrix(w.mid)]); } catch (e) { Ci = null; }
  const world = worlds(w);
  const walls = readWalls(w), wallIds = new Set(walls.map((x) => x.id));
  for (const x of walls) {
    const M = world(x.storey), z0 = apply4(M, x.a[0], x.a[1], x.baseOffset)[2];
    const line = x.bulge ? [x.a, ...arcPoints(x.a, x.b, x.bulge), x.b] : [x.a, x.b];
    for (let i = 0; i + 1 < line.length; i++) {
      const p = line[i], q = line[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < 1e-6) continue;
      const nx = -(q[1] - p[1]) / L * x.t / 2, ny = (q[0] - p[0]) / L * x.t / 2;
      const poly = [[p[0] + nx, p[1] + ny], [q[0] + nx, q[1] + ny], [q[0] - nx, q[1] - ny], [p[0] - nx, p[1] - ny]].map((v) => { const r = apply4(M, v[0], v[1], 0); return [r[0], r[1]]; });
      out.push({ guid: x.guid, id: x.id, wall: true, what: t('eps.what.wall'), electrical: false, poly: hull(poly), z0, z1: z0 + x.height });
    }
  }
  // pipes, ducts and trays are reported as the run a person drew, not part by part
  const runOf = new Map();
  try {
    for (const r of readRuns(w)) {
      const carrier = carrierOf(r);
      for (const part of r.parts) runOf.set(part, { guid: r.guid, carrier, what: t('eps.what.' + (carrier || r.kind)) });
    }
  } catch (e) { console.error(e); }
  const byGuid = new Map(devs.map((d) => [d.guid, d]));
  const codes = (list) => new Set(list.map((n) => typeCode(w, n)).filter(Boolean));
  const skip = codes(SKIP), electric = codes(ELECTRICAL);
  const names = ['IFCCOLUMN'].map((n) => [typeCode(w, n), 'eps.what.column']).concat([['IFCWALL', 'eps.what.wall'], ['IFCWALLSTANDARDCASE', 'eps.what.wall']].map(([n, k]) => [typeCode(w, n), k]));
  const word = new Map(names);
  let all;
  try { all = api.GetLineIDsWithType(w.mid, api.GetTypeCodeFromName('IFCELEMENT'), true); } catch (e) { console.error(e); return out; }
  for (let i = 0; i < all.size(); i++) {
    const id = all.get(i);
    if (wallIds.has(id)) continue;
    const code = api.GetLineType(w.mid, id);
    if (skip.has(code)) continue;
    let pos;
    try { pos = productTriangles(api, w.mid, id, w.unitMm, Ci).positions; } catch (e) { continue; }
    if (!pos.length) continue;
    const pts = [];
    let z0 = Infinity, z1 = -Infinity;
    for (let k = 0; k < pos.length; k += 3) {
      pts.push([pos[k] * w.unitMm, pos[k + 1] * w.unitMm]);
      const z = pos[k + 2] * w.unitMm;
      if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    const line = api.GetLine(w.mid, id, false), guid = String(val(line?.GlobalId) || ''), run = runOf.get(id), dev = byGuid.get(guid);
    const what = run ? run.what
      : dev ? t('eps.what.device', { kind: t('res.el.kind.' + dev.kind), tag: dev.tag })
        : word.has(code) ? t(word.get(code)) : String(val(line?.Name) || t('eps.what.element')).slice(0, 80);
    out.push({ guid, id, run: run?.guid || '', what, electrical: !!dev || electric.has(code) || !!run?.carrier, poly: hull(pts), z0, z1 });
  }
  return out;
}

export function checkPanelSpaces(w, opts = {}) {
  const t = opts.t || tr;
  const devs = opts.devices || readDevices(w);
  const spaces = panelSpaces(w, { ...opts, devices: devs, slabs: true });
  const findings = [], skipped = spaces.filter((s) => s.off).map((s) => ({ panel: s.guid, tag: s.tag, reason: s.off, text: t('eps.skipped', { tag: s.tag, reason: s.off }) }));
  const live = spaces.filter((s) => !s.off);
  if (!live.length) return { findings, skipped, spaces };
  const all = obstacles(w, devs, t), world = worlds(w);
  const dev = new Map(devs.map((d) => [d.guid, d]));
  const worldPoly = (st, poly) => poly.map((p) => { const q = apply4(world(st), p[0], p[1], 0); return [q[0], q[1]]; });
  const made = new Map(live.map((s) => [s.guid, { work: worldPoly(s.storey, s.work.poly), dedicated: worldPoly(s.storey, s.dedicated.poly), floor: world(s.storey)[14] }]));
  for (const s of live) {
    const me = dev.get(s.guid), mine = made.get(s.guid);
    /** Another panel on the same face, beside this one, whose working space overlaps: they share it. */
    const beside = (o) => {
      const d = dev.get(o.guid), m = made.get(o.guid);
      if (!d || !isBoard(d.kind) || d.storey !== s.storey || !m) return false;
      const n = [Math.cos(d.angle), Math.sin(d.angle)];
      return n[0] * s.face.n[0] + n[1] * s.face.n[1] > 0.999 && Math.abs((d.at[0] - s.face.at[0]) * s.face.n[0] + (d.at[1] - s.face.at[1]) * s.face.n[1]) < 50 && overlapDepth(m.work, mine.work) > TOL;
    };
    for (const space of ['work', 'dedicated']) {
      const z0 = mine.floor + s[space].z0, z1 = mine.floor + s[space].z1;
      const seen = new Map();
      for (const o of all) {
        if (o.guid === s.guid || o.guid === me?.wall) continue;
        if (Math.min(z1, o.z1) - Math.max(z0, o.z0) <= TOL) continue;
        if (space === 'dedicated' && o.electrical) continue;
        if (space === 'work' && dev.has(o.guid) && beside(o)) continue;
        if (overlapDepth(mine[space], o.poly) <= TOL) continue;
        const key = o.run || o.guid;
        let f = seen.get(key);
        if (!f) seen.set(key, f = { panel: s.guid, tag: s.tag, space, other: key, what: o.what, storey: s.storey, select: [], text: t('eps.p.' + space, { tag: s.tag, what: o.what }) });
        if (!f.select.includes(o.guid)) f.select.push(o.guid);
      }
      findings.push(...seen.values());
    }
  }
  return { findings, skipped, spaces };
}

/** The findings as entries of the Problems list and the electrical check list. */
export function spaceProblems(result) {
  return [
    ...result.findings.map((f) => ({ id: 'elec.space.' + f.space + ':' + f.panel + ':' + f.other, code: 'elec.space.' + f.space, severity: 'warning', text: f.text,
      about: [f.panel, ...f.select].slice(0, 20).map((g) => ({ kind: 'element', id: g })) })),
    ...result.skipped.map((s) => ({ id: 'elec.space.off:' + s.panel, code: 'elec.space.off', severity: 'note', text: s.text, about: [{ kind: 'element', id: s.panel, label: s.tag }] })),
  ];
}
