/* SPDX-License-Identifier: Apache-2.0 */
/**
 * roof-window.js: a window lying in a face of the Roof tool's roofs (0.14 MW.221). No DOM: bin/test-bimcraft.mjs --opening-kinds
 * runs it in Node. Millimetres.
 *
 *   roofWindowGeometry(plan, thickness, spec)  → { f, cos, sin, X, Y (up the slope), at, quad (plan, 4 points), o (the lower corner
 *                                          on the roof's top, walls' axes) } | { error: key }   spec = { at, width, height (up the slope) }
 *   readRoofWindows(w) → [{ id, guid, kind: 'window', typeKey: 'win-roof', roofWindow: true, roof (GlobalId), at, width, height,
 *                           sill (its lower edge above its level), storey, mark, name, detail }]
 *   placeRoofWindow({ roof, at, width, height, detail, guid }) · changeRoofWindow(guid, ch) · removeRoofWindows(guids) → ops
 *   syncRoofWindows(w, storey, ctx)    made again when their roof is (res-follow.js); a roof that is gone takes them with it
 *
 * Written as an IfcWindow (.SKYLIGHT.) contained in the roof's storey, its body in the roof's plane; an IfcOpeningElement voids the
 * slab of that face (square to the roof) and the window fills it. CadCraft_RoofWindow (Roof, X, Y, ShapeKey) says where it is,
 * CadCraft_RoofWindowCut (Window) marks the hole. A curved roof is not a roof the Roof tool makes, so none can be placed on one.
 */
import { ModelWriter, round } from './model-write.js';
import { readDerived } from './model-slabs.js';
import { roofPlans, faceAt } from './res-dormer.js';
import { faceZ } from './res-skeleton.js';
import { inPoly } from './model-rooms.js';
import { ids, val, inv4, mul4, apply4 } from './ifc-util.js';
import { STYLES } from './family-model.js';
import { nextMark, readDetail, writeDetail, WINDOW_PSET } from './model-openings.js';
import { ROOF_WINDOW } from './opening-types.js';
import { cleanDetail, barSolids } from './opening-kinds.js';
import { t as tr } from './i18n.js';

export const ROOFWIN_PSET = 'CadCraft_RoofWindow', ROOFCUT_PSET = 'CadCraft_RoofWindowCut';
const D2R = Math.PI / 180, FR = 60, GLASS = 6, LOW = -80, HIGH = 40, MIN = 300;
const fail = (key) => { throw Object.assign(new Error(key), { key }); };
const op = (fn) => (ed) => new ModelWriter(ed.W, ed.api, ed.mid).run(fn);

export function roofWindowGeometry(plan, thickness, { at, width, height }) {
  const f = faceAt(plan, at);
  if (!f) return { error: 'roofwin.err.noface' };
  if (!(width >= MIN && height >= MIN)) return { error: 'model.err.small' };
  const cos = Math.cos(f.pitch * D2R), sin = Math.sin(f.pitch * D2R);
  const a = width / 2, b = height * cos / 2;
  const q = (i, j) => [at[0] + f.u[0] * a * i + f.n[0] * b * j, at[1] + f.u[1] * a * i + f.n[1] * b * j];
  const quad = [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)];
  if (!quad.every((p) => inPoly(p[0], p[1], f.poly) && faceAt(plan, [p[0] + (at[0] - p[0]) * 1e-4, p[1] + (at[1] - p[1]) * 1e-4]) === f)) return { error: 'roofwin.err.edge' };
  const o = [quad[0][0], quad[0][1], faceZ(f, quad[0]) + thickness / cos];
  return { f, cos, sin, at: at.slice(), quad, o, X: [f.u[0], f.u[1], 0], Y: [f.n[0] * cos, f.n[1] * cos, sin] };
}

export function readRoofWindows(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCWINDOW'); } catch (e) { return out; }
  const so = w.storeyOf();
  for (const id of list) {
    const ps = w.readPset(id, ROOFWIN_PSET);
    if (!ps) continue;
    const l = w.api.GetLine(w.mid, id, false), own = w.readPset(id, WINDOW_PSET) || {};
    const num = (v) => Number(v || 0) * w.unitMm;
    out.push({
      id, guid: val(l.GlobalId), kind: 'window', typeKey: ROOF_WINDOW.key, roofWindow: true, roof: ps.Roof || '', at: [num(ps.X), num(ps.Y)], key: ps.ShapeKey || '',
      width: num(own.Width), height: num(own.Height), sill: num(own.Sill), hand: 'a', face: 'left', storey: so.get(id) ?? null, wall: null, offset: 0,
      mark: val(l.Tag) || '', name: val(l.Name) || '', detail: readDetail(w, id),
    });
  }
  return out;
}

const cutsOf = (w, guid) => {
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCOPENINGELEMENT'); } catch (e) { return []; }
  return list.filter((id) => w.readPset(id, ROOFCUT_PSET)?.Window === guid);
};
/** The slab of a roof face (CadCraft_RoofFace Edge), or null. */
const faceSlab = (w, roof, face) => roof.parts.find((p) => { const ps = w.readPset(p, 'CadCraft_RoofFace'); return ps && Number(ps.Edge) === face.edge; }) || null;

function shapeKey(...parts) {
  const s = JSON.stringify(parts, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36) + s.length.toString(36);
}

/** Its body and its hole, from where it is on its roof now. → { made } | { same } | { error } | { gone } */
function writeRoofWindow(w, rw, plans) {
  const rp = plans.find((x) => x.roof.guid === rw.roof);
  if (!rp) return { gone: true };
  const G = roofWindowGeometry(rp.plan, rp.roof.thickness, rw);
  const slab = G.error ? null : faceSlab(w, rp.roof, G.f);
  const key = shapeKey(rw.at, rw.width, rw.height, rw.detail, rp.roof.key, rp.roof.parts, rp.roof.thickness, G.error ? null : [G.f.edge, G.o, G.Y]);
  const old = cutsOf(w, rw.guid);
  if (rw.key === key && old.length) return { same: true };
  if (old.length) w.dropProduct(old);
  if (G.error || !slab) { w.upsertPset(rw.id, ROOFWIN_PSET, [['ShapeKey', 'IFCIDENTIFIER', '']]); w.setShape(rw.id, []); return { error: G.error || 'roofwin.err.noface' }; }
  const M = mul4(inv4(w.storeyWorld(rp.roof.storey)), w.storeyWorld(rp.wallsLv.id));   // walls' axes → the roof's storey
  const P = (q) => apply4(M, q[0], q[1], q[2]);
  const D = (v) => { const a = apply4(M, v[0], v[1], v[2]), o = apply4(M, 0, 0, 0); return [a[0] - o[0], a[1] - o[1], a[2] - o[2]]; };
  const o = P(G.o), X = D(G.X), Y = D(G.Y), N = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
  const at = (z) => [o[0] + N[0] * z, o[1] + N[1] * z, o[2] + N[2] * z];
  const W = rw.width, H = rw.height;
  // a box in the window's own axes: x along the eave, y up the slope, z square to the roof (0 = the roof's top)
  const item = (x0, y0, z0, x1, y1, z1) => w.extrudeAt(w.profile([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]), w.axisFrame(at(z0), N, X), z1 - z0);
  const style = (k) => w.surfaceStyle(tr(STYLES[k].name), STYLES[k].rgb, STYLES[k].tr);
  const frame = style('frame'), glass = style('glass');
  const parts = [
    { box: [0, 0, LOW, FR, H, HIGH], style: 'frame' }, { box: [W - FR, 0, LOW, W, H, HIGH], style: 'frame' },
    { box: [FR, 0, LOW, W - FR, FR, HIGH], style: 'frame' }, { box: [FR, H - FR, LOW, W - FR, H, HIGH], style: 'frame' },
    { box: [FR, FR, 10, W - FR, H - FR, 10 + GLASS], style: 'glass' },
  ];
  // glazing bars: barSolids reads a pane as x across, y thin, z up, so the pane goes to it that way and comes back
  const bars = barSolids([{ box: [FR, 10, FR, W - FR, 10 + GLASS, H - FR], style: 'glass' }], ROOF_WINDOW, rw.detail)
    .map((q) => ({ box: [q.box[0], q.box[2], q.box[1], q.box[3], q.box[5], q.box[4]], style: 'frame' }));
  const items = [...parts, ...bars].map((q) => { const [x0, y0, z0, x1, y1, z1] = q.box, it = item(x0, y0, z0, x1, y1, z1); w.styleItem(it, q.style === 'glass' ? glass : frame); return it; });
  w.setShape(rw.id, [w.rep('body', 'Body', 'SweptSolid', items)]);
  // the hole: square to the roof, through the slab
  const sl = w.api.GetLine(w.mid, slab, false), host = w.api.GetLine(w.mid, rp.roof.storey, false);
  const opl = w.make('IFCLOCALPLACEMENT', w.H(sl.ObjectPlacement.value), w.H(w.axis3(0, 0, 0, 0)));
  const Ms = inv4(w.relMatrix(host.ObjectPlacement.value, sl.ObjectPlacement.value));   // the storey → the slab's own axes (the same, as the roof writes them)
  const so = apply4(Ms, ...at(-(rp.roof.thickness + 100)));
  const g = w.guid(), nm = w.L(tr('model.opening'));
  const oid = w.make('IFCOPENINGELEMENT', g, w.ownerHistory(), nm, null, null, w.H(opl), null, null, ...(w.v4 ? ['OPENING'] : []));
  w.setShape(oid, [w.rep('body', 'Body', 'SweptSolid', [w.extrudeAt(w.profile([[0, 0], [W, 0], [W, H], [0, H]]), w.axisFrame(so, N, X), rp.roof.thickness + 200)])]);
  w.make('IFCRELVOIDSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(slab), w.H(oid));
  w.make('IFCRELFILLSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(oid), w.H(rw.id));
  w.upsertPset(oid, ROOFCUT_PSET, [['Window', 'IFCIDENTIFIER', rw.guid]]);
  const sill = o[2];
  w.upsertPset(rw.id, ROOFWIN_PSET, [['ShapeKey', 'IFCIDENTIFIER', key]]);
  w.upsertPset(rw.id, WINDOW_PSET, [['Sill', 'IFCLENGTHMEASURE', round(w.u(sill))]]);
  return { made: true };
}

function rowsOf(w, rw) {
  const L = (k, v) => [k, 'IFCLENGTHMEASURE', round(w.u(v))];
  return { own: [['TypeKey', 'IFCIDENTIFIER', ROOF_WINDOW.key], ['Width', 'IFCPOSITIVELENGTHMEASURE', round(w.u(rw.width))], ['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(rw.height))]],
    roof: [['Roof', 'IFCIDENTIFIER', rw.roof], L('X', rw.at[0]), L('Y', rw.at[1])] };
}
function writeRows(w, id, rw) {
  const r = rowsOf(w, rw);
  w.upsertPset(id, WINDOW_PSET, r.own);
  w.upsertPset(id, ROOFWIN_PSET, r.roof);
  writeDetail(w, id, rw.detail);
  w.upsertQto(id, 'Qto_WindowBaseQuantities', [['Width', 'length', rw.width], ['Height', 'length', rw.height], ['Area', 'area', rw.width * rw.height]]);
  const l = w.touch(id);
  l.OverallWidth = round(w.u(rw.width)); l.OverallHeight = round(w.u(rw.height));
  w.write(l);
}
/** Another roof window on the same face may not share any of the space. */
function clash(w, rp, G, rw, except) {
  const box = (quad) => { const xs = quad.map((p) => p[0] * G.f.u[0] + p[1] * G.f.u[1]), ys = quad.map((p) => p[0] * G.f.n[0] + p[1] * G.f.n[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  const mine = box(G.quad);
  return readRoofWindows(w).some((x) => {
    if (x.guid === except || x.roof !== rw.roof) return false;
    const H = roofWindowGeometry(rp.plan, rp.roof.thickness, x);
    if (H.error || H.f !== G.f) return false;
    const b = box(H.quad);
    return b[0] < mine[2] - 1 && b[2] > mine[0] + 1 && b[1] < mine[3] - 1 && b[3] > mine[1] + 1;
  });
}
function check(w, plans, rw, except = null) {
  const rp = plans.find((x) => x.roof.guid === rw.roof);
  if (!rp) fail('roofwin.err.noface');
  const G = roofWindowGeometry(rp.plan, rp.roof.thickness, rw);
  if (G.error) fail(G.error);
  if (clash(w, rp, G, rw, except)) fail('roofwin.err.overlap');
  return rp;
}

export function placeRoofWindow(spec) {
  const s = { width: ROOF_WINDOW.width, height: ROOF_WINDOW.height, ...spec };
  return op((w) => {
    if (!s.guid) s.guid = val(w.guid());
    s.detail = cleanDetail(ROOF_WINDOW, s.detail);
    const plans = roofPlans(w), rp = check(w, plans, s);
    const st = w.api.GetLine(w.mid, rp.roof.storey, false), nm = w.L(tr('model.ot.win-roof')), mark = nextMark(w, false);
    const id = w.make('IFCWINDOW', s.guid, w.ownerHistory(), nm, null, nm, w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, w.T('IFCIDENTIFIER', mark),
      ...(w.v4 ? [round(w.u(s.height)), round(w.u(s.width)), 'SKYLIGHT', 'SINGLE_PANEL', null] : [round(w.u(s.height)), round(w.u(s.width))]));
    w.noteGuid(s.guid, id);
    w.contain(id, rp.roof.storey);
    writeRows(w, id, s);
    w.upsertPset(id, 'Pset_WindowCommon', [['Reference', 'IFCIDENTIFIER', tr('model.ot.win-roof')], ['IsExternal', 'IFCBOOLEAN', true]]);
    const r = writeRoofWindow(w, { ...s, id, key: '' }, plans);
    if (r.error) fail(r.error);
    return { id, ids: [id], made: new Map([[s.guid, id]]) };
  });
}
export function changeRoofWindow(guid, ch) {
  return op((w) => {
    const cur = readRoofWindows(w).find((x) => x.guid === guid);
    if (!cur) fail('model.err.gone');
    const nx = { ...cur };
    for (const k of ['width', 'height']) if (Number.isFinite(ch[k])) nx[k] = ch[k];
    if (Array.isArray(ch.at)) nx.at = ch.at.slice();
    if (ch.detail !== undefined) nx.detail = cleanDetail(ROOF_WINDOW, { ...(cur.detail || {}), ...ch.detail });
    const plans = roofPlans(w);
    check(w, plans, nx, guid);
    writeRows(w, cur.id, nx);
    writeRoofWindow(w, { ...nx, key: '' }, plans);
    return { id: cur.id, ids: [cur.id] };
  });
}
export function removeRoofWindowsIn(w, guids) {
  const list = readRoofWindows(w).filter((x) => guids.includes(x.guid));
  const gone = [...list.map((x) => x.id), ...list.flatMap((x) => cutsOf(w, x.guid))];
  if (gone.length) w.dropProduct(gone);
  return list.length;
}
export const removeRoofWindows = (guids) => op((w) => { removeRoofWindowsIn(w, guids); return { id: null, ids: [] }; });

export function syncRoofWindows(w, storey, ctx = {}) {
  let all;
  try { all = readRoofWindows(w); } catch (e) { return 0; }
  if (!all.length) return 0;
  const lv = (ctx.levels || []).find((l) => l.id === storey);
  const plans = roofPlans(w, null, ctx.levels ? { levels: ctx.levels } : {}), roofs = readDerived(w).roofs;
  let n = 0;
  for (const rw of all) {
    const r = roofs.find((x) => x.guid === rw.roof);
    if (!r) { removeRoofWindowsIn(w, [rw.guid]); n++; continue; }   // its roof is gone
    if (lv && r.walls !== lv.guid && r.storey !== storey) continue;
    const res = writeRoofWindow(w, rw, plans);
    if (res.made || res.error) n++;
  }
  return n;
}
