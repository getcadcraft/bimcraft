/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-railing.js — railings and balusters (0.5 part 4, RC.3): along a stair's open sides (res-stair.js) and along a path
 * drawn on a level — a deck, a balcony, the edge of an opening in a floor. No DOM: bin/test-bimcraft.mjs --res.
 *
 *   railingParts(path3, { height, baluster, gap, post, rail }) → { rails: [[a, b]…], posts: [p…], balusters: [p…], length }
 *        path3 = the walking surface under the rail, [[x, y, z]…] in plan mm; the top rail runs `height` above it; posts at
 *        the ends and corners; balusters between, no gap wider than `gap` (the 4" sphere rule — a labelled default)
 *   writeRailingBody(w, frame, parts, opts) → representation items (rails swept along their 3D segment, posts and
 *        balusters as square prisms), for an IfcRailing
 *   readRailings(w) · placeRailing({ level, points, height, base, kind }) → op · changeRailing(guid, ch) → op ·
 *   removeRailings([guid]) → op
 *
 * 0.15 MW.683: a railing may carry a type (rail-types.js): CadCraft_Railing.Spec = its own settings, IfcRelDefinesByType to
 * the IfcRailingType of the type in the file; changeRailing(guid, { type, spec, saveAs }) and placeRailing({ type }).
 *
 * A drawn railing is IfcRailing (IFC4 .GUARDRAIL. or .HANDRAIL.) contained in its level, CadCraft_Railing (Level, Points,
 * Height, Base, Kind), Qto: CadCraft_RailingQuantities (Length, Balusters, Posts). Defaults (labelled, not engineering):
 * guards 36" high (42" is common where a drop is higher or the code asks for it), handrails 36" over the stair nosings,
 * balusters 1½" square with gaps under 4", posts 3½" square, a 2" × 2" top rail.
 */
import { ModelWriter, round } from './model-write.js';
import { readLevels } from './model-levels.js';
import { ids, val } from './ifc-util.js';
import { pinGuardGuid } from './pin-core.js';
import { memberSpec, profileDef, memberProfiles, profileKey } from './struct-types.js';   // MW.624: a drawn profile as the rail's section
import { t as tr } from './i18n.js';
import { cleanSpec, typedRailingParts, typedRailingItems, styleTyped, ensureRailingType, readRailingTypes } from './rail-types.js';   // 0.15 MW.683: railing types
import { releaseType } from './element-types.js';
import { ringArea as area2 } from './geom2d.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)

const IN = 25.4;
export const RAIL_PSET = 'CadCraft_Railing';
export const RAIL_DEFAULTS = { height: 36 * IN, baluster: 1.5 * IN, gap: 4 * IN - 0.5, post: 3.5 * IN, rail: 2 * IN };

export function railingParts(path3, o = {}) {
  const { height, baluster, gap, post, rail } = { ...RAIL_DEFAULTS, ...o };
  const rails = [], posts = [], balusters = [];
  let length = 0;
  const pts = path3.filter((p, i) => i === 0 || Math.hypot(p[0] - path3[i - 1][0], p[1] - path3[i - 1][1]) > 1);
  if (pts.length < 2) return { rails, posts, balusters, length, height, baluster, post, rail };
  for (let i = 0; i < pts.length; i++) posts.push(pts[i]);
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    length += Math.hypot(L, b[2] - a[2]);
    rails.push([[a[0], a[1], a[2] + height], [b[0], b[1], b[2] + height]]);
    // balusters between the posts: the clear span (post faces) split so no gap is wider than `gap`
    const clear = L - post, n = Math.max(0, Math.ceil((clear - gap) / (gap + baluster)));
    for (let k = 1; k <= n; k++) {
      const s = post / 2 + (clear - n * baluster) / (n + 1) * k + baluster * (k - 0.5);
      const t = s / L;
      balusters.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  return { rails, posts, balusters, length, height, baluster, post, rail };
}

/** Representation items of a railing: P maps plan mm (x, y, z) into the element's storey axes (the writer's frame). */
export function railingItems(w, parts, P = (x, y, z) => [x, y, z], railProfile = null) {
  const items = [];
  const sq = (s) => [[-s / 2, -s / 2], [s / 2, -s / 2], [s / 2, s / 2], [-s / 2, s / 2]];
  const up = (p, s, h) => w.extrudeAt(w.profile(sq(s)), w.axisFrame(P(p[0], p[1], p[2]), [0, 0, 1], [1, 0, 0]), h);
  const railTop = parts.height;
  for (const p of parts.posts) items.push(up(p, parts.post, railTop + parts.rail / 2));
  for (const p of parts.balusters) items.push(up(p, parts.baluster, railTop - parts.rail / 2));
  for (const [a, b] of parts.rails) {
    // a square bar from a to b: a square standing across the rail (frame X across in plan, Y up, Z along in plan), swept
    // along the 3D segment (IfcExtrudedAreaSolid takes a direction that need not be square to the profile)
    const A = P(...a), B = P(...b), d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(...d);
    if (L < 1) continue;
    const hz = Math.hypot(d[0], d[1]) || 1, x = [d[0] / hz, d[1] / hz, 0], z = [-x[1], x[0], 0];
    // MW.624: a drawn profile stands centred on the rail line (its X across the rail, its Y up)
    const frame = railProfile ? w.axisFrame(A, x, z) : w.axisFrame([A[0] - z[0] * parts.rail / 2, A[1] - z[1] * parts.rail / 2, A[2] - parts.rail / 2], x, z);
    const dl = [d[0] / L, d[1] / L, d[2] / L];
    const ex = [dl[0] * z[0] + dl[1] * z[1], dl[2], dl[0] * x[0] + dl[1] * x[1]];   // the direction in the frame's axes
    items.push(w.extrudeAt(railProfile ?? w.profile([[0, 0], [parts.rail, 0], [parts.rail, parts.rail], [0, parts.rail]]), frame, L, ex));
  }
  return items;
}

// ---------------------------------------------------------------------------------------------------- drawn railings
export function readRailings(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCRAILING'); } catch (e) { return out; }
  const so = w.storeyOf(), typeOf = new Map();
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYTYPE')) { const rel = w.api.GetLine(w.mid, rid, false); for (const h of rel.RelatedObjects || []) typeOf.set(h.value, rel.RelatingType?.value); }
  for (const id of list) {
    const ps = w.readPset(id, RAIL_PSET);
    if (!ps) continue;
    const l = w.api.GetLine(w.mid, id, false);
    const points = String(ps.Points || '').split(';').map((q) => q.split(',').map(Number)).filter((q) => q.length === 2 && q.every(Number.isFinite)).map(([x, y]) => [x * w.unitMm, y * w.unitMm]);
    out.push({ id, guid: val(l.GlobalId), storey: so.get(id) ?? null, level: ps.Level || '', points, height: Number(ps.Height) * w.unitMm, base: Number(ps.Base || 0) * w.unitMm, kind: ps.Kind === 'handrail' ? 'handrail' : 'guard', profileId: String(ps.ProfileId || ''), spec: specFrom(ps.Spec), typeId: typeOf.get(id) ?? null, ...(Number(ps.Gap) > 0 ? { gap: Number(ps.Gap) * w.unitMm } : {}) });
  }
  return out;
}
function specFrom(text) {
  if (!text) return null;
  try { return cleanSpec(JSON.parse(String(text))); } catch (e) { return null; }
}
/** The settings Save as type keeps: the railing's own type settings, or those of the square railing it is. */
export function specOfRailing(r, name = '') {
  const base = r.spec || { sub: r.kind === 'handrail' ? 'balustrade' : 'guard', kind: r.kind, infill: 'balusters', postSize: RAIL_DEFAULTS.post, postSpacing: 0, railSize: RAIL_DEFAULTS.rail, infillSize: RAIL_DEFAULTS.baluster, infillGap: RAIL_DEFAULTS.gap, bottomRail: false, frame: 'painted' };
  return cleanSpec({ ...base, height: r.height, ...(name ? { name, uuid: undefined } : {}) });
}
/** The railing is defined by this type (the file's IfcRailingType), or by none. */
function defineBy(w, id, typeId) {
  releaseType(w, id);
  if (typeId) w.relateType(id, typeId);
}
function writeRailing(w, r) {
  // MW.624: the rail's section can be a drawn profile; a profile that is gone leaves the square rail
  let spec = null;
  if (r.profileId) { try { spec = memberSpec({ shape: 'profile', profileId: r.profileId, material: 'steel' }, w); } catch (e) { spec = null; } }
  const path = r.points.map(([x, y]) => [x, y, r.base]);
  let parts, items, counts = null;
  if (r.spec) {   // 0.15 MW.683: built from the railing's type settings
    const typed = cleanSpec({ ...r.spec, height: r.height, ...(spec ? { railSize: spec.depth } : {}) });
    const tp = typedRailingParts(path, typed), list = typedRailingItems(w, tp, typed, spec ? profileDef(w, spec) : null);
    styleTyped(w, list, typed);
    items = list.map((x) => x.id);
    counts = tp.counts;
    parts = { ...tp, rails: tp.bars.filter((b) => b.top).map((b) => [b.a, b.b]) };
  } else {
    parts = railingParts(path, { height: r.height, ...(r.gap > 0 ? { gap: r.gap } : {}), ...(spec ? { rail: spec.depth } : {}) });
    items = railingItems(w, parts, undefined, spec ? profileDef(w, spec) : null);
    const sty = w.surfaceStyle(tr('res.style.rail'), [0.95, 0.95, 0.93], 0);
    for (const it of items) w.styleItem(it, sty);
  }
  w.setShape(r.id, [w.rep('body', 'Body', 'SweptSolid', items)]);
  w.upsertPset(r.id, RAIL_PSET, [['Points', 'IFCTEXT', r.points.map((p) => round(w.u(p[0]), 3) + ',' + round(w.u(p[1]), 3)).join(';')], ['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(r.height))], ['Base', 'IFCLENGTHMEASURE', round(w.u(r.base))], ['Kind', 'IFCLABEL', r.kind], ['ProfileId', 'IFCLABEL', spec ? r.profileId : ''], ['ProfileKey', 'IFCTEXT', spec ? profileKey(spec.profile) : ''], ['Spec', 'IFCTEXT', r.spec ? JSON.stringify(cleanSpec({ ...r.spec, height: r.height })) : ''], ...(r.gap > 0 && !r.spec ? [['Gap', 'IFCPOSITIVELENGTHMEASURE', round(w.u(r.gap))]] : [])]);
  w.upsertPset(r.id, 'CadCraft_RailingQuantities', [['Length', 'IFCLENGTHMEASURE', round(w.u(parts.length))], ['Balusters', 'IFCINTEGER', parts.balusters.length], ['Posts', 'IFCINTEGER', parts.posts.length],
    ['Panels', 'IFCINTEGER', counts?.panels || 0], ['PanelArea', 'IFCAREAMEASURE', round((counts?.panelArea || 0) / 1e6, 4)], ['InfillRails', 'IFCINTEGER', counts?.infillRails || 0], ['Brackets', 'IFCINTEGER', counts?.brackets || 0]]);
  if (spec) {   // MW.624: the rail's own length, section area and volume (the schedule keeps them)
    const rl = parts.rails.reduce((n, [a, b]) => n + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), 0);
    w.upsertQto(r.id, 'Qto_RailBaseQuantities', [['Length', 'length', rl], ['CrossSectionArea', 'area', spec.area], ['NetVolume', 'volume', spec.area * rl]]);
  }
  return parts;
}
const op = (fn) => (ed) => new ModelWriter(ed.W, ed.api, ed.mid).run(fn);
const fail = (key) => { throw Object.assign(new Error(key), { key }); };
export function placeRailing(spec) {
  const type = spec.type ? cleanSpec(spec.type) : null;
  const s = { height: type ? type.height : RAIL_DEFAULTS.height, base: 0, ...spec, kind: type ? type.kind : spec.kind || 'guard', ...(type ? { spec: type } : {}), points: spec.points.map((p) => [p[0], p[1]]) };
  return op((w) => placeRailingIn(w, s));
}
/** The writer-level body of placeRailing (0.12.2 FX.716: Copy, Rotate-copy, Mirror-copy and Array make railings inside their own op). */
export function placeRailingIn(w, s) {
  {
    if (s.points.length < 2) fail('res.err.rail');
    if (!(s.height >= 300)) fail('model.err.length');
    if (!s.guid) s.guid = val(w.guid());
    const storey = w.byGuid(s.level);
    if (!storey) fail('model.err.nolevel');
    const st = w.api.GetLine(w.mid, storey, false);
    const nm = w.L(tr(s.kind === 'handrail' ? 'res.rail.handrail' : 'res.rail.guard'));
    const id = w.make('IFCRAILING', s.guid, w.ownerHistory(), nm, null, nm, w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, ...(w.v4 ? [s.kind === 'handrail' ? 'HANDRAIL' : 'GUARDRAIL'] : ['NOTDEFINED']));
    w.noteGuid(s.guid, id);
    w.contain(id, storey);
    w.upsertPset(id, RAIL_PSET, [['Level', 'IFCIDENTIFIER', s.level]]);
    if (s.spec) w.relateType(id, s.typeId || ensureRailingType(w, s.spec).id);   // a copy keeps its original's type
    writeRailing(w, { id, ...s });
    return { id, ids: [id], made: new Map([[s.guid, id]]) };
  }
}
export function changeRailing(guid, ch) {
  return op((w) => {
    pinGuardGuid(w, guid);
    const r = readRailings(w).find((x) => x.guid === guid);
    if (!r) fail('model.err.gone');
    const nx = { ...r };
    if (ch.type !== undefined) {   // 0.15 MW.683: another type (null = the square railing again); its height and kind come with it
      const s = ch.type ? cleanSpec(ch.type) : null;
      if (ch.type && !s) fail('res.rt.err.type');
      nx.spec = s;
      if (s) { nx.height = s.height; nx.kind = s.kind; }
      defineBy(w, r.id, s ? ensureRailingType(w, s).id : null);
      if (w.v4) { const l = w.touch(r.id); l.PredefinedType = nx.kind === 'handrail' ? 'HANDRAIL' : 'GUARDRAIL'; l.Name = w.L(tr(nx.kind === 'handrail' ? 'res.rail.handrail' : 'res.rail.guard')); w.write(l); }
    }
    if (ch.spec && nx.spec) nx.spec = cleanSpec({ ...nx.spec, ...ch.spec });   // this railing's own change; its type stays
    if (ch.height >= 300) nx.height = ch.height; else if (ch.height !== undefined) fail('model.err.length');
    if (Number.isFinite(ch.base)) nx.base = ch.base;
    if (Array.isArray(ch.points) && ch.points.length >= 2) nx.points = ch.points;
    if (typeof ch.profileId === 'string') nx.profileId = ch.profileId;   // MW.624: '' = the square rail again
    if (nx.profileId && !memberProfiles(w).some((x) => x.id === nx.profileId)) fail('struct.err.profile');
    if (ch.kind === 'guard' || ch.kind === 'handrail') { nx.kind = ch.kind; if (w.v4) { const l = w.touch(r.id); l.PredefinedType = ch.kind === 'handrail' ? 'HANDRAIL' : 'GUARDRAIL'; l.Name = w.L(tr(ch.kind === 'handrail' ? 'res.rail.handrail' : 'res.rail.guard')); w.write(l); } }
    if (ch.saveAs) {   // 0.15 MW.683 Save as type: these settings under a name, as the file's type of this railing
      const s = specOfRailing(nx, ch.saveAs);
      nx.spec = s;
      defineBy(w, r.id, ensureRailingType(w, s).id);
    }
    writeRailing(w, nx);
    return { id: r.id, ids: [r.id] };
  });
}
/** MW.271: a railing's new path or settings inside a running writer (line-elements.js). r = a readRailings entry, changed. */
export function setRailingIn(w, r) { writeRailing(w, r); return r.id; }
/** Turn or mirror a railing (f = xform.js), or make a turned / mirrored copy under newGuid (model-xform.js). → { id, guid } */
export function xformRailingIn(w, guid, f, newGuid = null) {
  const r = readRailings(w).find((x) => x.guid === guid);
  if (!r) fail('model.err.gone');
  const points = r.points.map((p) => f.pt(p));
  if (!newGuid) { writeRailing(w, { ...r, points }); return { id: r.id, guid }; }
  const x = placeRailingIn(w, { height: r.height, ...(r.gap > 0 ? { gap: r.gap } : {}), base: r.base, kind: r.kind, profileId: r.profileId, spec: r.spec, typeId: r.typeId, points, level: r.level, guid: newGuid });
  return { id: x.id, guid: newGuid };
}
/** Move a railing by (dx, dy) inside a running writer (model-modify.js). */
export function moveRailingIn(w, guid, dx, dy) {
  const r = readRailings(w).find((x) => x.guid === guid);
  if (!r) fail('model.err.gone');
  writeRailing(w, { ...r, points: r.points.map(([x, y]) => [x + dx, y + dy]) });
  return r.id;
}
/** MW.624: railings whose rail section is a drawn profile: made again when that profile changed (or was taken away: they keep the old shape). → n */
export function syncRailings(w) {
  let list = [], n = 0, profiles = null;
  try { list = readRailings(w).filter((r) => r.profileId); } catch (e) { return 0; }
  for (const r of list) {
    profiles = profiles || memberProfiles(w);
    const p = profiles.find((x) => x.id === r.profileId);
    if (p && profileKey(p) !== String(w.readPset(r.id, RAIL_PSET)?.ProfileKey || '')) { writeRailing(w, r); n++; }
  }
  return n;
}
export function removeRailings(guids) {
  return op((w) => {
    const list = readRailings(w).filter((x) => guids.includes(x.guid));
    if (list.length) w.dropProduct(list.map((x) => x.id));
    return { id: null, ids: [] };
  });
}
export { area2, readLevels, readRailingTypes };
