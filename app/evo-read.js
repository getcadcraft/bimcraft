/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and solid names (data); words a person reads come from lang/en.json (industry.*). */
/**
 * evo-read.js — a DIALux evo project (.evo: a zip whose Project/ProjectData/ProjectData.dat is a STEP-style text "#n = Type (args);" file) read into solids for
 * BimCraft (0.14 CVT.3 wave 2). Written from the five sample files (meters, one storey each):
 *   StoreyRepresentationData ($, height)                          the storey height
 *   StoreyContourRepresentationData ($, outline, ..., .Outer.|.Inner., ...)   the outer outline of the walls, and one .Inner. outline per room
 *   Space / CommonInformationPropertySet                           room names, in the order of the inner outlines
 *   LuminaireElement / FurnitureElement / BuildingOpeningElement (id, CoordSys3D, ...) placed copies of a prototype (RelDefinesByPrototype)
 *   TruncatedPyramidRepresentationDataPart (bottom quad, top quad) and ExtrudedPolygonRepresentationDataPart (CoordSys3D, outline, height, .Bottom.|.Top.)  prototype geometry
 *   SimpleDoorPart / SimpleWindowPart (width, height, depth ...)   an opening, drawn as a thin leaf at its element's origin
 *   CoordSys3D (origin, x axis, y axis, z axis)                    a placement
 * Walls: every room outline gets walls outward (the full outer-wall thickness on the building's edge, half of it between rooms), storey height tall; floors are slabs under the rooms.
 * Not carried over: photometry (light distribution, lamp, flux), materials, calculation objects, roofs, anything not in the list above.
 *   evoToSolids(file) → { solids, facts: { rooms, luminaires, furniture, openings }, issues: [{ key, n }] }
 */
import { ZipIndex } from './bundle/read.js';
import { prism, mesh, earclip } from './industry-geom.js';

const M = 1000;
const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };

/** One STEP-style argument list → nested arrays: #n → { r: n }, $ → null, 'x' → string, .X. → enum string, numbers, True / False. */
function parseArgs(s) {
  let i = 0;
  const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  const val = () => {
    ws();
    const c = s[i];
    if (c === '(') { i++; const out = []; for (;;) { ws(); if (s[i] === ')') { i++; return out; } out.push(val()); ws(); if (s[i] === ',') i++; else if (s[i] !== ')') fail('evo.err.syntax'); } }
    if (c === '#') { let j = i + 1; while (/[0-9]/.test(s[j])) j++; const r = +s.slice(i + 1, j); i = j; return { r }; }
    if (c === '$' || c === '*') { i++; return null; }
    if (c === "'") { let j = i + 1, t = ''; while (j < s.length) { if (s[j] === "'") { if (s[j + 1] === "'") { t += "'"; j += 2; continue; } break; } t += s[j++]; } i = j + 1; return t; }
    if (c === '.') { const j = s.indexOf('.', i + 1); const t = s.slice(i + 1, j); i = j + 1; return t; }
    let j = i; while (j < s.length && !/[,)\s]/.test(s[j])) j++;
    const t = s.slice(i, j); i = j;
    if (t === 'True') return true; if (t === 'False') return false;
    const n = Number(t); return Number.isFinite(n) ? n : t;
  };
  ws(); if (s[i] === '(') return val();
  return [];
}

export function parseEvoData(text) {
  const ents = new Map(), body = text.slice(text.indexOf('DATA;') + 5);
  for (const stmt of body.split(/;\s*\n/)) {
    const m = /^\s*#(\d+)\s*=\s*([A-Za-z0-9_]+)\s*(\(.*)$/s.exec(stmt);
    if (!m) continue;
    try { ents.set(+m[1], { type: m[2], a: parseArgs(m[3]) }); } catch (e) { /* skip one bad entity */ }
  }
  return ents;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mat = (cs) => cs ? { o: cs.a[0], x: cs.a[1], y: cs.a[2], z: cs.a[3] } : { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const apply = (m, p) => [m.o[0] + m.x[0] * p[0] + m.y[0] * p[1] + m.z[0] * p[2], m.o[1] + m.x[1] * p[0] + m.y[1] * p[1] + m.z[1] * p[2], m.o[2] + m.x[2] * p[0] + m.y[2] * p[1] + m.z[2] * p[2]];
const compose = (outer, inner) => ({ o: apply(outer, inner.o), x: apply({ ...outer, o: [0, 0, 0] }, inner.x), y: apply({ ...outer, o: [0, 0, 0] }, inner.y), z: apply({ ...outer, o: [0, 0, 0] }, inner.z) });

/** Truncated pyramid / cone: n bottom points and n top points (any n >= 3) → side quads and two ear-clipped caps, placed by m. */
function frustum(m, bot, top, out) {
  const n = bot.length, base = out.positions.length / 3;
  for (const p of bot.concat(top)) out.positions.push(...apply(m, p).map((v) => v * M));
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; out.indices.push(base + i, base + j, base + n + j, base + i, base + n + j, base + n + i); }
  for (const [a, b, c] of earclip(bot.map((p) => [p[0], p[1]]))) { out.indices.push(base + a, base + c, base + b); }
  for (const [a, b, c] of earclip(top.map((p) => [p[0], p[1]]))) { out.indices.push(base + n + a, base + n + b, base + n + c); }
}

export async function evoToSolids(file) {
  let zip;
  try { zip = await ZipIndex.open(file); } catch (e) { fail('evo.err.zip'); }
  const dat = zip.names().find((n) => /ProjectData\.dat$/i.test(n));
  if (!dat) fail('evo.err.nodata');
  const E = parseEvoData((await zip.text(dat, { max: 128 * 1024 * 1024 })).replace(/^﻿/, ''));
  if (![...E.values()].some((e) => e.type === 'Storey' || e.type === 'StoreyElement')) fail('evo.err.nostorey');
  const issues = new Map(), issue = (k) => issues.set(k, (issues.get(k) || 0) + 1);
  const get = (r) => (r && r.r !== undefined ? E.get(r.r) : null);
  const all = (type) => [...E.entries()].filter(([, e]) => e.type === type);
  const solids = [], facts = { rooms: 0, luminaires: 0, furniture: 0, openings: 0 };

  const srd = all('StoreyRepresentationData')[0];
  let height = srd && Number.isFinite(srd[1].a[1]) ? srd[1].a[1] : 2.8;
  const contours = all('StoreyContourRepresentationData').map(([, e]) => ({ pts: (e.a[1] || []).map((p) => [p[0], p[1]]), outer: e.a[4] === 'Outer' }));
  const outer = contours.find((c) => c.outer), inner = contours.filter((c) => !c.outer);
  const names = all('CommonInformationPropertySet').filter(([, e]) => get(e.a[1]) && get(e.a[1]).type === 'Space').map(([, e]) => e.a[2]);
  if (!inner.length && outer) inner.push(outer);
  // outer wall thickness from the building's edge to the rooms' bounding box
  const ib = [Infinity, Infinity, -Infinity, -Infinity];
  for (const c of inner) for (const p of c.pts) { ib[0] = Math.min(ib[0], p[0]); ib[1] = Math.min(ib[1], p[1]); ib[2] = Math.max(ib[2], p[0]); ib[3] = Math.max(ib[3], p[1]); }
  const t = outer ? Math.max(0.05, Math.min(...outer.pts.map((p) => Math.abs(p[0] - ib[0])).filter((v) => v > 1e-6), ...outer.pts.map((p) => Math.abs(p[1] - ib[1])).filter((v) => v > 1e-6), 0.5)) : 0.2;
  const walls = mesh();
  inner.forEach((c, k) => {
    const P = c.pts.map(([x, y]) => [x * M, y * M]);
    if (P.length < 3) { issue('missing'); return; }
    const fl = prism(P, -100, 0);
    solids.push({ name: 'Room: ' + (names[k] || 'Room ' + (k + 1)), positions: fl.positions, indices: fl.indices });
    facts.rooms++;
    const area = P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0), sgn = area >= 0 ? 1 : -1;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!(L > 0)) continue;
      const onEdge = [0, 1].some((ax) => Math.abs(c.pts[i][ax] - (ax ? ib[1] : ib[0])) < 1e-6 && Math.abs(c.pts[(i + 1) % P.length][ax] - (ax ? ib[1] : ib[0])) < 1e-6) || [0, 1].some((ax) => Math.abs(c.pts[i][ax] - (ax ? ib[3] : ib[2])) < 1e-6 && Math.abs(c.pts[(i + 1) % P.length][ax] - (ax ? ib[3] : ib[2])) < 1e-6);
      const th = (onEdge ? t : t / 2) * M, nx = sgn * (b[1] - a[1]) / L * th, ny = -sgn * (b[0] - a[0]) / L * th;
      const q = prism([a, b, [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]], 0, height * M);
      walls.add(q.positions, q.indices);
    }
  });
  if (!walls.empty) solids.push(walls.solid('Walls'));

  // prototypes: element → prototype → parts
  const protoOf = new Map();
  for (const [, e] of all('RelDefinesByPrototype')) for (const pair of e.a[1] || []) if (pair && pair[0]) protoOf.set(pair[0].r, e.a[2].r);
  const partsOfProto = (pr) => { const p = get({ r: pr }); if (!p) return []; const g = get(p.a[p.a.length - 1]); const rep = g && get(g.a[1]); return rep ? (rep.a[1] || []).map(get).filter(Boolean) : []; };   // prototype → PrototypeGeometricRepresentation → *RepresentationData → parts
  const nameOfProto = (pr) => {
    const p = get({ r: pr }); if (!p) return null;
    for (const [, e] of all('ProductDataPropertySet')) if (e.a[1] && e.a[1].r === pr) { const pd = get(e.a[2]), tc = pd && get(pd.a[1]); const tx = tc && JSON.stringify(tc.a); const m = tx && /ArticleName',\s*'([^']*)'/.exec(tx.replace(/","/g, "', '").replace(/\["|"\]/g, "'")); if (m) return m[1]; }
    return null;
  };
  const draw = (el, kind, label) => {
    const pr = protoOf.get(el); if (pr === undefined) { issue('missing'); return false; }
    const placement = mat(get(E.get(el).a[1])), out = { positions: [], indices: [] };
    for (const part of partsOfProto(pr)) {
      if (part.type === 'TruncatedPyramidRepresentationDataPart') {
        const bot = (part.a[4] || []).map((r) => { const pp = get(r); return pp ? pp.a[1] : null; }), top = part.a[5] || [];
        if (bot.length >= 3 && bot.length === top.length && bot.every(Boolean)) frustum(compose(placement, mat(get(part.a[1]))), bot, top, out);
      } else if (part.type === 'ExtrudedPolygonRepresentationDataPart') {
        const pts = (part.a[2] || []).map((r) => { const pp = get(r); return pp ? pp.a[1] : null; }).filter(Boolean);
        if (pts.length < 3) continue;
        const h = Number(part.a[3]) || 0, dir = part.a[4] === 'Top' ? -1 : 1, m = compose(placement, mat(get(part.a[1])));
        const pr2 = prism(pts, 0, dir * h);
        const base = out.positions.length / 3;
        for (let i = 0; i < pr2.positions.length; i += 3) out.positions.push(...apply(m, [pr2.positions[i], pr2.positions[i + 1], pr2.positions[i + 2]]).map((v) => v * M));
        for (const ix of pr2.indices) out.indices.push(ix + base);
      }
    }
    if (!out.indices.length) { issue('empty'); return false; }
    solids.push({ name: label + ': ' + (nameOfProto(pr) || kind), positions: out.positions, indices: out.indices });
    return true;
  };
  for (const [id] of all('LuminaireElement')) if (draw(id, 'Luminaire', 'Luminaire')) facts.luminaires++;
  for (const [id] of all('FurnitureElement')) if (draw(id, 'Furniture', 'Furniture')) facts.furniture++;
  // openings: a thin leaf of the part's width x height at the element's origin, along the element's x axis
  for (const [id, e] of all('BuildingOpeningElement')) {
    const pr = protoOf.get(id), part = pr !== undefined ? partsOfProto(pr)[0] : null, pl = mat(get(e.a[1]));
    const p = part && /^Simple(Door|Window)Part$/.test(part.type) ? part : null;
    if (!p) { issue('missing'); continue; }
    const w = Number(p.a[2]), h = Number(p.a[3]), th = Number(p.a[5]) || 0.06;
    if (!(w > 0 && h > 0)) { issue('missing'); continue; }
    const out = { positions: [], indices: [] };
    frustum(pl, [[-w / 2, -th / 2, -h / 2], [w / 2, -th / 2, -h / 2], [w / 2, th / 2, -h / 2], [-w / 2, th / 2, -h / 2]], [[-w / 2, -th / 2, h / 2], [w / 2, -th / 2, h / 2], [w / 2, th / 2, h / 2], [-w / 2, th / 2, h / 2]], out);
    solids.push({ name: (p.type === 'SimpleDoorPart' ? 'Door' : 'Window') + ': ' + w.toFixed(2) + ' x ' + h.toFixed(2), positions: out.positions, indices: out.indices });
    facts.openings++;
  }
  if (!solids.length) fail('evo.err.empty');
  return { solids, facts, issues: [...issues].map(([key, n]) => ({ key, n })) };
}
