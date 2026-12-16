/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rail-types.js — 0.15 MW.683: railing types for the Railing tool's guard and handrail (fence types are lib/fence). No DOM.
 *
 * A type ("spec", all lengths mm) = a Barriers Library type of sub-type guard, balustrade or handrail:
 *   { name, uuid?, sub, kind 'guard'|'handrail', height, infill 'balusters'|'panel'|'mesh'|'cable'|'rails', postSize, postSpacing (0 = ends and corners only),
 *     railSize (top rail), topProfile 'rect'|'round', infillSize, infillGap, bottomRail, wallGap, bracketSpacing, wallSide 'left'|'right', frame, fill }
 * What the Library format has no field for (materials, top rail shape, wall side, bottom rail) travels in the item's source_attrs (CC-RAILING-*),
 * so a type stays an ordinary Barriers item. Sizes a type leaves out are labelled usual choices (SPEC_DEFAULTS), not code values.
 *
 *   railingTypeFromItem(item) → spec | null          railingTypeItem(spec, name) → Library item (format 1)
 *   cleanSpec(obj) → spec | null                     (untrusted: a property set of an opened file)
 *   typedRailingParts(path3, spec) → { posts, bars, balusters, panels, brackets, length, counts }
 *   typedRailingItems(w, parts, spec, railProfile) → [{ id, mat: 'frame'|'fill' }]
 *   planSymbol(points, spec) → [[x1, y1, x2, y2]…]   posts, panels, balusters and brackets on the plan
 *   ensureRailingType(w, spec) → { id, guid }        the IfcRailingType of this spec in the file (made once)
 *   readRailingTypes(w) → [{ id, guid, spec }]
 */
import { ids, val } from './ifc-util.js';
import { t as tr } from './i18n.js';

export const TYPE_PSET = 'CadCraft_RailingType';
export const INFILLS = ['balusters', 'panel', 'mesh', 'cable', 'rails'];
export const FRAMES = ['painted', 'steel', 'stainless', 'aluminium', 'timber'];
export const FILLS = ['glass', 'mesh', 'frame'];
export const SUBS = { guard: 'GUARDRAIL', balustrade: 'BALUSTRADE', handrail: 'HANDRAIL' };
const COLOR = { painted: [0.95, 0.95, 0.93], steel: [0.35, 0.37, 0.4], stainless: [0.78, 0.8, 0.82], aluminium: [0.68, 0.7, 0.72], timber: [0.6, 0.42, 0.24], glass: [0.62, 0.82, 0.86], mesh: [0.48, 0.5, 0.53] };
const CLEAR = { glass: 0.65, mesh: 0.45 };
/** Labelled usual choices for what a type leaves out. */
export const SPEC_DEFAULTS = { height: 1070, postSize: 50, postSpacing: 1500, railSize: 50, infillGap: 100, wallGap: 50, bracketSpacing: 1200 };
const INFILL_SIZE = { balusters: 20, panel: 12, mesh: 6, cable: 5, rails: 25 };
/** Bottom rail centre above the walking surface; a panel's clearance under the top rail and above the surface. */
export const BOTTOM_RAIL_Z = 100, PANEL_CLEAR = 80, BRACKET_BAR = 12, BRACKET_DROP = 30;

const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const str = (v, n = 120) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const pick = (v, list, d) => (list.includes(v) ? v : d);
const num = (v, d, lo, hi) => (fin(v) && v >= lo && v <= hi ? v : d);

/** A checked spec from any object, or null. */
export function cleanSpec(o) {
  if (!o || typeof o !== 'object' || !Object.prototype.hasOwnProperty.call(SUBS, o.sub)) return null;
  const hand = o.sub === 'handrail';
  const infill = pick(o.infill, INFILLS, 'balusters');
  const s = {
    name: str(o.name), sub: o.sub, kind: o.kind === 'handrail' || hand ? 'handrail' : 'guard',
    height: num(o.height, hand ? 900 : SPEC_DEFAULTS.height, 300, 10000),
    railSize: num(o.railSize, hand ? 40 : SPEC_DEFAULTS.railSize, 5, 500),
    topProfile: pick(o.topProfile, ['rect', 'round'], 'rect'),
    frame: pick(o.frame, FRAMES, 'painted'),
  };
  if (/^[0-9a-f-]{8,40}$/i.test(String(o.uuid ?? ''))) s.uuid = String(o.uuid);
  if (hand) Object.assign(s, { wallGap: num(o.wallGap, SPEC_DEFAULTS.wallGap, 0, 1000), bracketSpacing: num(o.bracketSpacing, SPEC_DEFAULTS.bracketSpacing, 100, 10000), wallSide: pick(o.wallSide, ['left', 'right'], 'left') });
  else {
    const sp = num(o.postSpacing, SPEC_DEFAULTS.postSpacing, 0, 10000);
    Object.assign(s, {
      infill, postSize: num(o.postSize, SPEC_DEFAULTS.postSize, 10, 500), postSpacing: sp > 0 ? Math.max(sp, 200) : 0,
      infillSize: num(o.infillSize, INFILL_SIZE[infill], 1, 500), infillGap: num(o.infillGap, SPEC_DEFAULTS.infillGap, 5, 2000),
      bottomRail: o.bottomRail === undefined ? infill === 'balusters' : !!o.bottomRail,
      fill: pick(o.fill, FILLS, infill === 'panel' ? 'glass' : infill === 'mesh' ? 'mesh' : 'frame'),
    });
  }
  return s;
}

/** The spec of a Library item: a Barriers type of sub-type guard, balustrade or handrail; anything else is null. */
export function railingTypeFromItem(it) {
  const b = it && typeof it === 'object' && it.kind === 'type' && it.type?.element === 'barrier' ? it.type.barrier : null;
  if (!b || !Object.prototype.hasOwnProperty.call(SUBS, b.subtype) || !fin(b.height)) return null;
  const a = it.source_attrs && typeof it.source_attrs === 'object' ? it.source_attrs : {};
  const o = { name: it.name, uuid: it.uuid, sub: b.subtype, height: b.height, railSize: b.railSize, topProfile: a['CC-RAILING-TOP-PROFILE'] || b.profile, frame: a['CC-RAILING-FRAME'] };
  if (b.subtype === 'handrail') Object.assign(o, { wallGap: b.wallGap, bracketSpacing: b.bracketSpacing, wallSide: a['CC-RAILING-WALL-SIDE'] });
  else Object.assign(o, { kind: a['CC-RAILING-KIND'], infill: b.infill, postSize: b.postSize, postSpacing: b.postSpacing, infillSize: b.infillSize, infillGap: b.infillGap, fill: a['CC-RAILING-FILL'],
    ...(a['CC-RAILING-BOTTOM-RAIL'] ? { bottomRail: a['CC-RAILING-BOTTOM-RAIL'] === 'yes' } : {}) });
  return cleanSpec(o);
}

/** The spec as a Barriers Library item (Save as type); the Library adds the uuid, version, licence and provenance. */
export function railingTypeItem(spec, name) {
  const s = cleanSpec({ ...spec, name });
  if (!s) return null;
  const hand = s.sub === 'handrail', r = (v) => Math.round(v * 1000) / 1000;
  const barrier = hand
    ? { subtype: 'handrail', height: r(s.height), profile: s.topProfile, railSize: r(s.railSize), wallGap: r(s.wallGap), bracketSpacing: r(s.bracketSpacing) }
    : { subtype: s.sub, height: r(s.height), infill: s.infill, postSize: r(s.postSize), postSpacing: r(s.postSpacing), railSize: r(s.railSize), infillSize: r(s.infillSize), infillGap: r(s.infillGap) };
  const attrs = { 'CC-RAILING-FRAME': s.frame, ...(hand ? { 'CC-RAILING-WALL-SIDE': s.wallSide } : { 'CC-RAILING-TOP-PROFILE': s.topProfile, 'CC-RAILING-FILL': s.fill, 'CC-RAILING-BOTTOM-RAIL': s.bottomRail ? 'yes' : 'no', 'CC-RAILING-KIND': s.kind }) };
  return {
    format: 'cadcraft-library-item', format_version: 1, name: s.name || 'Railing', kind: 'type', category: 'types/barriers', description: '',
    ifc: { class: 'IfcRailingType', predefined: SUBS[s.sub] }, type: { element: 'barrier', lod: 200, barrier },
    plan: { layers: [], entities: [] }, body: null, params: {}, source_attrs: attrs,
  };
}

/** The parts of a typed railing along path3 (the walking surface, [[x, y, z]…] in plan mm). */
export function typedRailingParts(path3, spec) {
  const out = { posts: [], bars: [], balusters: [], panels: [], brackets: [], length: 0, counts: { posts: 0, balusters: 0, panels: 0, panelArea: 0, infillRails: 0, brackets: 0 } };
  const pts = path3.filter((p, i) => i === 0 || Math.hypot(p[0] - path3[i - 1][0], p[1] - path3[i - 1][1]) > 1);
  if (pts.length < 2) return out;
  const H = spec.height, rail = spec.railSize, hand = spec.sub === 'handrail';
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const at = (s, z = 0) => [a[0] + u[0] * s, a[1] + u[1] * s, a[2] + (b[2] - a[2]) * s / L + z];
    out.length += Math.hypot(L, b[2] - a[2]);
    out.bars.push({ a: at(0, H), b: at(L, H), size: rail, round: spec.topProfile === 'round', top: true, mat: 'frame' });
    if (hand) {
      const inset = Math.min(150, L / 4), n = Math.max(2, Math.ceil((L - 2 * inset) / spec.bracketSpacing - 1e-9) + 1), side = spec.wallSide === 'right' ? -1 : 1;
      for (let k = 0; k < n; k++) out.brackets.push({ p: at(inset + (L - 2 * inset) * k / (n - 1)), n: [-u[1] * side, u[0] * side], reach: spec.wallGap + rail / 2, z: H - rail / 2 });
      continue;
    }
    const post = spec.postSize, bays = spec.postSpacing > 0 ? Math.max(1, Math.ceil(L / spec.postSpacing - 1e-9)) : 1;
    for (let k = i ? 1 : 0; k <= bays; k++) out.posts.push({ p: at(L * k / bays), u, size: post });
    const under = H - rail / 2;
    for (let k = 0; k < bays; k++) {
      const s0 = L * k / bays + post / 2, s1 = L * (k + 1) / bays - post / 2, clear = s1 - s0;
      if (clear < 1) continue;
      const bottom = Math.max(10, rail * 0.6);
      if (spec.bottomRail) out.bars.push({ a: at(s0, BOTTOM_RAIL_Z), b: at(s1, BOTTOM_RAIL_Z), size: bottom, round: false, mat: 'frame' });
      if (spec.infill === 'balusters') {
        const size = spec.infillSize, gap = spec.infillGap, n = Math.max(0, Math.ceil((clear - gap) / (gap + size) - 1e-9)), z0 = spec.bottomRail ? BOTTOM_RAIL_Z : 0;
        for (let j = 1; j <= n; j++) out.balusters.push({ p: at(s0 + (clear - n * size) / (n + 1) * j + size * (j - 0.5), z0), size, h: under - z0, u });
      } else if (spec.infill === 'panel' || spec.infill === 'mesh') {
        const z0 = spec.bottomRail ? BOTTOM_RAIL_Z + bottom / 2 + 20 : PANEL_CLEAR, h = under - PANEL_CLEAR - z0;
        if (h > 1 && clear > 21) {
          const pa = at(s0 + 10), pb = at(s1 - 10);
          out.panels.push({ a: pa, b: pb, z0, h, thk: spec.infillSize });
          out.counts.panelArea += (clear - 20) * h;
        }
      } else {   // horizontal rails or cables, equally spaced under the top rail, no gap wider than the type's
        const size = spec.infillSize, gap = spec.infillGap, floor = spec.bottomRail ? BOTTOM_RAIL_Z + bottom / 2 : 0, room = under - floor, n = Math.max(0, Math.ceil((room - gap) / (gap + size) - 1e-9));
        for (let j = 1; j <= n; j++) {
          const z = floor + (room - n * size) / (n + 1) * j + size * (j - 0.5);
          out.bars.push({ a: at(s0, z), b: at(s1, z), size, round: spec.infill === 'cable', mat: 'frame' });
          out.counts.infillRails++;
        }
      }
    }
  }
  Object.assign(out.counts, { posts: out.posts.length, balusters: out.balusters.length, panels: out.panels.length, brackets: out.brackets.length });
  return out;
}

const square = (s) => [[-s / 2, -s / 2], [s / 2, -s / 2], [s / 2, s / 2], [-s / 2, s / 2]];
const circle = (w, d) => w.make('IFCCIRCLEPROFILEDEF', 'AREA', null, w.H(w.make('IFCAXIS2PLACEMENT2D', w.H(w.make('IFCCARTESIANPOINT', [0, 0].map((v) => w.T('IFCLENGTHMEASURE', v)))), null)), w.T('IFCPOSITIVELENGTHMEASURE', w.u(d / 2)));
/** A bar from a to b (3D): its section stands across the run, swept along the segment. */
function bar(w, a, b, profile) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
  if (L < 1) return null;
  const hz = Math.hypot(d[0], d[1]) || 1, x = [d[0] / hz, d[1] / hz, 0], z = [-x[1], x[0], 0], dl = [d[0] / L, d[1] / L, d[2] / L];
  return w.extrudeAt(profile, w.axisFrame(a, x, z), L, [dl[0] * z[0] + dl[1] * z[1], dl[2], dl[0] * x[0] + dl[1] * x[1]]);
}

/** Representation items of typed parts, each with the material it takes. railProfile (MW.624) = a drawn section for the top rail. */
export function typedRailingItems(w, parts, spec, railProfile = null) {
  const items = [];
  const put = (id, mat = 'frame') => { if (id) items.push({ id, mat }); };
  const up = (p, s, h, u = [1, 0]) => w.extrudeAt(w.profile(square(s)), w.axisFrame(p, [0, 0, 1], [u[0], u[1], 0]), h);
  for (const q of parts.posts) put(up(q.p, q.size, spec.height - spec.railSize / 2, q.u));
  for (const q of parts.balusters) put(up(q.p, q.size, q.h, q.u));
  for (const q of parts.bars) put(bar(w, q.a, q.b, q.top && railProfile ? railProfile : q.round ? circle(w, q.size) : w.profile(square(q.size))), q.mat);
  for (const q of parts.panels) {
    const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], len = Math.hypot(dx, dy);
    if (len < 1) continue;
    const x = [dx / len, dy / len, 0], n = [x[1], -x[0], 0], rise = q.b[2] - q.a[2];
    const frame = w.axisFrame([q.a[0] - n[0] * q.thk / 2, q.a[1] - n[1] * q.thk / 2, q.a[2]], n, x);
    put(w.extrudeAt(w.profile([[0, q.z0], [len, rise + q.z0], [len, rise + q.z0 + q.h], [0, q.z0 + q.h]]), frame, q.thk), spec.fill === 'frame' ? 'frame' : 'fill');
  }
  for (const q of parts.brackets) {
    const z = q.z - BRACKET_DROP, end = [q.p[0] + q.n[0] * q.reach, q.p[1] + q.n[1] * q.reach, q.p[2] + z];
    put(bar(w, [q.p[0], q.p[1], q.p[2] + z], end, w.profile(square(BRACKET_BAR))));
    put(up([q.p[0], q.p[1], q.p[2] + z - BRACKET_BAR / 2], BRACKET_BAR, BRACKET_DROP + BRACKET_BAR / 2));
  }
  return items;
}

/** The surface styles and the material names of a spec. */
export const materialName = (m) => tr('res.rt.mat.' + m);
export function styleTyped(w, items, spec) {
  const made = new Map();
  for (const it of items) {
    const m = it.mat === 'fill' ? spec.fill : spec.frame;
    if (!made.has(m)) made.set(m, w.surfaceStyle(materialName(m), COLOR[m], CLEAR[m] || 0));
    w.styleItem(it.id, made.get(m));
  }
}

/** Plan lines of a typed railing: the run, posts as squares, panels as two faces, balusters as small squares, brackets as ticks. */
export function planSymbol(points, spec) {
  const parts = typedRailingParts(points.map(([x, y]) => [x, y, 0]), spec), lines = [];
  const box = (p, u, s) => {
    const h = s / 2, n = [-u[1], u[0]], c = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([i, j]) => [p[0] + u[0] * i + n[0] * j, p[1] + u[1] * i + n[1] * j]);
    for (let k = 0; k < 4; k++) lines.push([c[k][0], c[k][1], c[(k + 1) % 4][0], c[(k + 1) % 4][1]]);
  };
  for (const q of parts.posts) box(q.p, q.u, q.size);
  for (const q of parts.balusters) box(q.p, q.u, q.size);
  for (const q of parts.panels) {
    const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], len = Math.hypot(dx, dy) || 1, n = [-dy / len * q.thk / 2, dx / len * q.thk / 2];
    for (const s of [1, -1]) lines.push([q.a[0] + n[0] * s, q.a[1] + n[1] * s, q.b[0] + n[0] * s, q.b[1] + n[1] * s]);
  }
  for (const q of parts.brackets) lines.push([q.p[0], q.p[1], q.p[0] + q.n[0] * q.reach, q.p[1] + q.n[1] * q.reach]);
  if (!parts.panels.length) for (let i = 0; i + 1 < points.length; i++) lines.push([points[i][0], points[i][1], points[i + 1][0], points[i + 1][1]]);
  return lines;
}

// ---------------------------------------------------------------------------------------------------- the type in the file
const record = (s) => JSON.stringify(s);
function specOfType(w, line) {
  for (const h of line.HasPropertySets || []) {
    const ps = w.api.GetLine(w.mid, h.value, false);
    if (!ps || val(ps.Name) !== TYPE_PSET) continue;
    for (const ph of ps.HasProperties || []) {
      const p = w.api.GetLine(w.mid, ph.value, false);
      if (p && val(p.Name) === 'Record') { try { const s = cleanSpec(JSON.parse(val(p.NominalValue))); if (s) s.name = String(val(line.Name) || s.name); return s; } catch { return null; } }
    }
  }
  return null;
}
export function readRailingTypes(w) {
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCRAILINGTYPE'); } catch { return []; }
  const out = [];
  for (const id of list) {
    const l = w.api.GetLine(w.mid, id, false), spec = specOfType(w, l);
    if (spec) out.push({ id, guid: val(l.GlobalId), spec });
  }
  return out;
}
/** One IfcRailingType per name and settings: found again, else made (with its property set and material). */
export function ensureRailingType(w, spec) {
  const s = cleanSpec(spec);
  const same = readRailingTypes(w).find((x) => x.spec.name === s.name && record(x.spec) === record(s));
  if (same) return same;
  const ps = w.pset(TYPE_PSET, [['Record', 'IFCTEXT', record(s)], ['Infill', 'IFCLABEL', s.infill || ''], ['Height', 'IFCPOSITIVELENGTHMEASURE', w.u(s.height)], ['TopRailSize', 'IFCPOSITIVELENGTHMEASURE', w.u(s.railSize)],
    ...(s.sub === 'handrail' ? [['BracketSpacing', 'IFCPOSITIVELENGTHMEASURE', w.u(s.bracketSpacing)]] : [['PostSize', 'IFCPOSITIVELENGTHMEASURE', w.u(s.postSize)], ['PostSpacing', 'IFCLENGTHMEASURE', w.u(s.postSpacing)], ['InfillMaterial', 'IFCLABEL', materialName(s.fill)]]),
    ['FrameMaterial', 'IFCLABEL', materialName(s.frame)]]);
  const guid = val(w.guid());
  const id = w.make('IFCRAILINGTYPE', guid, w.ownerHistory(), w.L(s.name || tr('res.rt.unnamed')), null, null, [w.H(ps)], null, null, null, SUBS[s.sub]);
  w.associateMaterial(id, w.material(materialName(s.frame)));
  return { id, guid, spec: s };
}
