/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hatch.js — an access hatch in a ceiling or a floor (0.12 DOME.29, lane draw: "How do you create attic access in BimCraft? Can doors be placed on floors for that purpose?").
 * No DOM, millimetres, plan in the level's own axes: bin/test-bimcraft.mjs --dome23draw runs it in Node.
 *
 * One hatch is TWO things that stay together:
 *   - the cut: a vertical opening (slab-openings.js, CadCraft_Shaft Kind vertical, Host = the ceiling or floor, `Owner` = the hatch so the shaft tools leave it alone) — it
 *     cuts the host, takes its area out of the host's net quantities, and follows the host as every vertical opening does;
 *   - the panel: an IfcDoor, PredefinedType TRAPDOOR (IFC4; an IFC2X3 file has no PredefinedType on IfcDoor: the panel is written with ObjectType "TRAPDOOR" and the
 *     CadCraft_Hatch set says so), lying flat in the cut at the host's own thickness, with the property set CadCraft_Hatch: Host (GlobalId), Level, X, Y, Width, Length,
 *     Rotation, Ladder (a pull-down ladder, drawn folded above the panel), ShapeKey.
 * The starting size is 22 x 30 in (559 x 762 mm): OURS, "not from a standard"; the person types any size. syncHatches(w) (spaces-sync.js, inside every change's own undo
 * step) moves the panel when its host moves or changes height, and takes hatch and cut away together when the host is deleted or either half is.
 *
 *   HATCH_START → { width, length }            readHatches(w) → [{ id, guid, storey, x, y, width, length, rot, ladder, host, hostKind, points }]
 *   hostFor(w, { storey, at, kind, points }) → host | null    the ceiling (or floor) of that level the hatch lies wholly on
 *   placeHatch(spec) · changeHatch(guid, ch) · removeHatches(guids)   (ops)   ·   writeHatch / syncHatches(w)   (inside an op)
 *   Refusals (lang keys): model.err.hatch.host (nothing to cut there), model.err.hatch.fit (it would run over the edge or a hole), model.err.hatch.over (another hatch is there),
 *   model.err.hatch.size.
 */
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';
import { round } from './model-write.js';
import { hostsOf, addShaft, changeShaft, readShafts, removeShafts } from './slab-openings.js';
import { overlapArea, absArea } from './spaces-geom.js';
import { t as tr } from './i18n.js';

export const HATCH_PSET = 'CadCraft_Hatch';
const IN = 25.4;
export const HATCH_START = { width: 22 * IN, length: 30 * IN };   // ours, "not from a standard"
const PANEL = 25;   // mm: the panel's thickness
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const safe = (w, cls) => { try { return ids(w.api, w.mid, cls); } catch (e) { return []; } };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length.toString(36); };

/** The four corners of a hatch (counter-clockwise): `width` along its own x, `length` along its y, turned by `rot` degrees. */
export function cornersOf(x, y, width, length, rot = 0) {
  const a = (rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), hw = width / 2, hl = length / 2;
  return [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
}
function inPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; }
  return c;
}
const crosses = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
/** Does the rectangle lie wholly on the host: inside its outline, and clear of its holes? */
export function liesOn(host, pts) {
  const { poly, holes } = host.outline;
  if (!pts.every((q) => inPoly(q, poly))) return false;
  const rings = [poly, ...(holes || [])];
  for (const ring of rings) for (let i = 0; i < ring.length; i++) for (let j = 0; j < 4; j++) if (crosses(ring[i], ring[(i + 1) % ring.length], pts[j], pts[(j + 1) % 4])) return false;
  for (const h of holes || []) if (h.some((q) => inPoly(q, pts)) || pts.some((q) => inPoly(q, h))) return false;
  return true;
}
/** The host a hatch of `kind` ('ceiling' | 'floor') on `storey` (id) lies on: the smallest one that holds all four corners. */
export function hostFor(w, { storey, kind, points }, hosts = null) {
  hosts ||= hostsOf(w);
  const want = kind === 'floor' ? ['floor', 'drawnfloor'] : ['ceiling'];
  return hosts.filter((h) => want.includes(h.kind) && h.storey === storey && liesOn(h, points)).sort((a, b) => absArea(a.outline.poly) - absArea(b.outline.poly))[0] || null;
}

export function readHatches(w) {
  const out = [], so = w.storeyOf();
  for (const id of safe(w, 'IFCDOOR')) {
    const ps = w.readPset(id, HATCH_PSET);
    if (!ps) continue;
    const l = w.api.GetLine(w.mid, id, false), mm = (k) => (Number(ps[k]) || 0) * w.unitMm;
    const x = mm('X'), y = mm('Y'), width = mm('Width'), length = mm('Length'), rot = Number(ps.Rotation) || 0;
    out.push({ id, guid: val(l.GlobalId), name: val(l.Name) || '', storey: so.get(id) ?? null, x, y, width, length, rot, ladder: ps.Ladder === true || /^(\.?T\.?|true)$/i.test(String(ps.Ladder ?? '')),
      host: String(ps.Host || ''), hostKind: String(ps.HostKind || ''), key: String(ps.ShapeKey || ''), points: cornersOf(x, y, width, length, rot) });
  }
  return out;
}
/** The GlobalIds of the hatches (syncFloorAreas leaves a vertical opening whose Owner is one of them alone). */
export function hatchOwners(w) { return new Set(readHatches(w).map((h) => h.guid)); }

/** The panel's solids in the level's own axes: a flat leaf at the host's underside, and for a ladder two rails folded above it. */
function writePanel(w, h, z0) {
  const items = [w.extrude(w.profile(cornersOf(h.x, h.y, h.width, h.length, h.rot)), z0, PANEL)];
  if (h.ladder) {
    const rail = 40, up = 140;
    for (const s of [-1, 1]) items.push(w.extrude(w.profile(cornersOf(h.x + s * (h.width / 2 - rail * 1.5 - 20), h.y, rail, h.length - 100, h.rot).map((q) => q)), z0 + PANEL, up));
  }
  w.setShape(h.id, [w.rep('body', 'Body', 'SweptSolid', items)]);
}
function psetRows(w, h) {
  const L = (k, v) => [k, 'IFCLENGTHMEASURE', round(w.u(v))];
  return [['Host', 'IFCIDENTIFIER', h.host], ['HostKind', 'IFCLABEL', h.hostKind], L('X', h.x), L('Y', h.y), ['Width', 'IFCPOSITIVELENGTHMEASURE', round(w.u(h.width))], ['Length', 'IFCPOSITIVELENGTHMEASURE', round(w.u(h.length))],
    ['Rotation', 'IFCREAL', round(h.rot || 0, 4)], ['Ladder', 'IFCBOOLEAN', !!h.ladder], ['TrapDoor', 'IFCBOOLEAN', true]];
}
/** Make the panel again from the host as it is now (position of its underside), only when something it depends on changed. → true when written. */
function writeHatch(w, h, host) {
  const z0 = host.zRel[0], key = hash(JSON.stringify([h.x, h.y, h.width, h.length, h.rot, h.ladder, Math.round(z0 * 100) / 100, host.guid]));
  if (h.key === key) return false;
  writePanel(w, h, z0);
  w.upsertPset(h.id, HATCH_PSET, [...psetRows(w, h), ['ShapeKey', 'IFCIDENTIFIER', key]]);
  w.upsertPset(h.id, 'Pset_DoorCommon', [['IsExternal', 'IFCBOOLEAN', false]]);
  return true;
}
function checkSize(width, length) { if (!(width >= 150 && width <= 3000 && length >= 150 && length <= 3000)) refuse('model.err.hatch.size'); }

export function placeHatch(spec) {
  const s = { kind: 'ceiling', rot: 0, ladder: false, width: HATCH_START.width, length: HATCH_START.length, ...spec }, fixed = {};
  return op((w) => {
    checkSize(s.width, s.length);
    const st = w.byGuid(s.storey);
    if (!st) refuse('model.err.nolevel');
    const pts = cornersOf(s.at[0], s.at[1], s.width, s.length, s.rot), hosts = hostsOf(w), host = hostFor(w, { storey: st, kind: s.kind, points: pts }, hosts);
    if (!host) {
      // a host is there but the hatch does not fit it: say that, not "nothing there"
      const near = hosts.some((h) => (s.kind === 'floor' ? ['floor', 'drawnfloor'] : ['ceiling']).includes(h.kind) && h.storey === st && inPoly(s.at, h.outline.poly));
      refuse(near ? 'model.err.hatch.fit' : 'model.err.hatch.host');
    }
    if (readHatches(w).some((o) => o.host === host.guid && overlapArea(o.points, pts) > 1000)) refuse('model.err.hatch.over');
    const lp = w.api.GetLine(w.mid, st, false).ObjectPlacement.value;
    const g = fixed.guid ||= val(w.guid()), cutG = fixed.cut ||= val(w.guid());
    const id = (() => {
      const name = w.L(tr(s.ladder ? 'model.hatch.ladder' : 'model.hatch'));
      const tail = w.v4 ? [round(w.u(s.length)), round(w.u(s.width)), 'TRAPDOOR', 'NOTDEFINED', null] : [round(w.u(s.length)), round(w.u(s.width))];
      const i = w.make('IFCDOOR', g, w.ownerHistory(), name, null, w.v4 ? name : w.L('TRAPDOOR'), w.H(w.placeAt(lp, 0, 0, 0, 0)), null, null, ...tail);
      w.noteGuid(g, i);
      w.contain(i, st);
      return i;
    })();
    const h = { id, x: s.at[0], y: s.at[1], width: s.width, length: s.length, rot: s.rot, ladder: !!s.ladder, host: host.guid, hostKind: host.kind === 'ceiling' ? 'ceiling' : 'floor', key: '' };
    writeHatch(w, h, host);
    addShaft(w, { kind: 'vertical', storey: s.storey, points: pts, host: host.guid, owner: g, name: tr('model.hatch.cut'), guid: cutG });
    return { id, ids: [id], made: new Map([[g, id]]) };
  });
}

export function changeHatch(guid, ch) {
  const c = { ...ch };
  return op((w) => {
    const h0 = readHatches(w).find((x) => x.guid === guid);
    if (!h0) refuse('model.err.gone');
    const h = { ...h0 };
    for (const k of ['width', 'length', 'rot']) if (c[k] !== undefined) h[k] = Number(c[k]);
    if (c.at) { h.x = c.at[0]; h.y = c.at[1]; }
    if (c.ladder !== undefined) h.ladder = !!c.ladder;
    checkSize(h.width, h.length);
    const pts = cornersOf(h.x, h.y, h.width, h.length, h.rot), hosts = hostsOf(w);
    const host = hosts.find((x) => x.guid === h.host);
    if (!host) refuse('model.err.hatch.host');
    if (!liesOn(host, pts)) refuse('model.err.hatch.fit');
    if (readHatches(w).some((o) => o.guid !== guid && o.host === host.guid && overlapArea(o.points, pts) > 1000)) refuse('model.err.hatch.over');
    writeHatch(w, { ...h, key: '' }, host);
    const l = w.touch(h.id); const nm = w.L(tr(h.ladder ? 'model.hatch.ladder' : 'model.hatch')); l.Name = nm; if (w.v4) l.ObjectType = nm; l.OverallHeight = round(w.u(h.length)); l.OverallWidth = round(w.u(h.width)); w.write(l);
    const cut = readShafts(w).find((x) => x.owner === guid);
    if (cut) changeShaft(w, cut.guid, { points: pts });
    return { id: h.id, ids: [h.id] };
  });
}

export function removeHatches(guids) {
  return op((w) => {
    const list = readHatches(w).filter((h) => guids.includes(h.guid));
    dropHatches(w, list);
    return { id: null, ids: [] };
  });
}
function dropHatches(w, list) {
  if (!list.length) return;
  const cuts = readShafts(w).filter((s) => list.some((h) => h.guid === s.owner)).map((s) => s.guid);
  if (cuts.length) removeShafts(w, cuts);
  w.dropProduct(list.map((h) => h.id));
}

/** After every change (inside the change's own undo step): a panel follows its host; hatch and cut go together. → the number of things put right. */
export function syncHatches(w) {
  const list = readHatches(w);
  if (!list.length) return 0;   // (a cut whose panel was deleted has an owner nobody holds: syncFloorAreas takes it away as it does any stray cut)
  let n = 0;
  const hosts = hostsOf(w), shafts = readShafts(w), gone = [];
  for (const h of list) {
    const host = hosts.find((x) => x.guid === h.host);
    const cut = shafts.find((s) => s.owner === h.guid);
    if (!host || !cut) { gone.push(h); continue; }   // the host is gone, or the cut was deleted: the hatch goes with it
    if (writeHatch(w, h, host)) n++;
  }
  if (gone.length) { dropHatches(w, gone); n += gone.length; }
  return n;
}
