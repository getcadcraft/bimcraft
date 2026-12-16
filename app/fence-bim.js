/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fence-bim.js — BimCraft's adapter for the fence generator (0.10 SU.1814b; lib/fence is civil-site-10's, copied to ./fence/ by tools/fence/sync.mjs;
 * the Inbox line of civil-site-10 asked for this, written by bim-part-link-10). DOM-free: tools/fence-test/bim-test.mjs runs it on a real IFC.
 *
 *   fenceRecord(points, opts) → the lib record (metres; points in plan mm): posts every 2.4 m (labelled usual choices, a designer sets the real ones), a 1.8 m panel fence
 *   placeFence({ level, points, closed, style, height, gates }) → op for IfcEditor.modelChange: ONE IfcRailing (ObjectType "Fence", USERDEFINED) on the level
 *        whose body holds the posts (square prisms), the panels (prisms in the vertical plane between two posts), the rails (swept along their segment) and
 *        the gates (leaf prisms); property set CadCraft_Fence (the record, counts, lengths). One undo step.
 *   readFences(w) → [{ id, guid, rec, stats }]
 *
 *   placeFenceParts({ level, points, closed, style, height, gates, item, name }) → op: the same fence as ONE ELEMENT PER PART (SU.1814b, civil-site-11's line): post = IfcMember POST,
 *        panel = IfcRailing (USERDEFINED "Fence panel"), rail = IfcMember, picket = IfcMember, gate = IfcDoor GATE; a panel of a pickets fence is a schedule row only (`virtual`,
 *        lib/fence parts()). Each carries CadCraft_Fence { Fence, Part, PartId }. `item` = a Library item of kind fence-type (typeFromItem, metres). One undo step.
 *
 * Styles: placeFence takes 'panel' and 'rails' and refuses pickets (it draws one solid). placeFenceParts also takes 'pickets'.
 * What it is not: CivilCraft writes each post, panel and gate as its own element in a system (ifc-civil.js). Here a fence is one element, so a schedule
 * reads CadCraft_Fence (posts, panels, rails, gates, length) and a post cannot be picked alone. Ground is the level (no terrain in BimCraft's plan).
 */
import * as FN from './fence/index.js';
import { ModelWriter, round } from './model-write.js';
import { railingItems } from './res-railing.js';
import { ids, val } from './ifc-util.js';
import { t as tr } from './i18n.js';
import { groundLookup } from './res-terrain.js';
import { addGroundFollower } from './ground-followers.js';
import { advise } from './draw-advice.js';   // MW.516: the finished ground under a fence

export const FENCE_PSET = 'CadCraft_Fence';
const op = (fn) => (ed) => new ModelWriter(ed.W, ed.api, ed.mid).run(fn);
const fail = (key) => { throw Object.assign(new Error(key), { key }); };
const MM = 'm';   // lib/fence's defaults() knows metres; every size is passed in mm below, so only the labelled defaults come from it

/** The record for a drawn path (plan mm in, METRES in the record: lib/fence holds sizes to metre-scale limits and its defaults are the usual metre choices). */
export function fenceRecord(points, { id = 'fc1', name = 'Fence', closed = false, style = 'panel', height, gates = [], terrain = 'raked', bulges = null, smooth = false } = {}) {   // MW.377: bulges[i] = tan(theta/4) of segment i (as wall arcs); smooth = a curve through the points
  const d = FN.defaults(MM);
  return {
    ...d, id, name, pts: points.map(([x, y]) => ({ x: x / 1000, y: y / 1000 })), closed, style, terrain, ...(Array.isArray(bulges) && bulges.some((b) => b) && !smooth ? { bulges: bulges.map((b) => Number(b) || 0) } : {}), ...(smooth ? { smooth: true } : {}), gates: gates.map((g) => ({ s: g.s / 1000, width: g.width / 1000, name: g.name || '' })),
    height: height > 0 ? height / 1000 : d.height,
  };
}
/** The lib's layout (metres) in plan millimetres, the writer's unit. */
export function layoutMm(L) {
  const k = 1000, p = (q) => ({ ...q, x: q.x * k, y: q.y * k, z: q.z * k });
  return {
    posts: L.posts.map((q) => ({ ...q, x: q.x * k, y: q.y * k, ground: q.ground * k, base: q.base * k, top: q.top * k, size: q.size * k })),
    panels: L.panels.map((q) => ({ ...q, a: p(q.a), b: p(q.b), height: q.height * k, len: q.len * k })),
    rails: L.rails.map((q) => ({ ...q, a: p(q.a), b: p(q.b), size: q.size * k })),
    gates: L.gates.map((q) => ({ ...q, a: p(q.a), b: p(q.b), width: q.width * k, height: q.height * k })),
    stats: { ...L.stats, length: L.stats.length * k, panelArea: L.stats.panelArea * k * k, railLength: L.stats.railLength * k },
    problems: L.problems,
  };
}
/** MW.516: `ground` = (x, y) in plan mm → ground height mm (the level's frame) | null, from res-terrain's groundLookup; none = the level, as before. ONE conversion (mm ↔ m) lives here. */
export const zAtOf = (ground) => (ground ? (x, y) => { const g = ground(x * 1000, y * 1000); return g === null || g === undefined ? null : g / 1000; } : () => 0);
export const buildFence = (rec, ground = null) => layoutMm(FN.build(rec, { zAt: zAtOf(ground), units: MM }));

/** A prism in the vertical plane through a and b (plan mm): polygon [(0, za), (len, zb), (len, zb + h), (0, za + h)] pushed `thk` across the plane. */
function slab(w, a, b, za, zb, h, thk) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  if (len < 1) return null;
  const x = [dx / len, dy / len, 0], n = [x[1], -x[0], 0];   // n = the extrusion direction; with x it makes the frame's Y point up
  const frame = w.axisFrame([a.x - n[0] * thk / 2, a.y - n[1] * thk / 2, 0], n, x);
  return w.extrudeAt(w.profile([[0, za], [len, zb], [len, zb + h], [0, za + h]]), frame, thk);
}

export function fenceItems(w, layout, rec) {
  const items = [];
  const sq = (s) => [[-s / 2, -s / 2], [s / 2, -s / 2], [s / 2, s / 2], [-s / 2, s / 2]];
  for (const p of layout.posts) items.push(w.extrudeAt(w.profile(sq(p.size)), w.axisFrame([p.x, p.y, p.base], [0, 0, 1], [1, 0, 0]), p.top - p.base));
  if (rec.style === 'panel') for (const p of layout.panels) { const s = slab(w, p.a, p.b, p.a.z, p.b.z, p.height, rec.panelThk * 1000); if (s) items.push(s); }
  for (const r of layout.rails) items.push(...railingItems(w, { posts: [], balusters: [], rails: [[[r.a.x, r.a.y, r.a.z], [r.b.x, r.b.y, r.b.z]]], height: 0, rail: r.size, post: 0, baluster: 0 }));
  for (const g of layout.gates) { const s = slab(w, g.a, g.b, g.a.z, g.b.z, g.height, Math.max(40, rec.panelThk * 1000)); if (s) items.push(s); }
  return items;
}

/** MW.516: the library's ground problems of a layout, as Drawing advice (it reaches the Problems list): a gap under a panel over the limit, ground above a panel's bottom. mm. */
export function fenceAdvice(problems, about = null) {
  const out = [], seen = new Set();
  for (const p of problems || []) {
    if (p.code === 'gap.wide' && !seen.has('wide')) { seen.add('wide'); out.push(['gapwide', { is: Math.round(p.gap * 1000), lo: Math.round(p.limit * 1000) }]); }
    else if (p.code === 'gap.ground' && !seen.has('ground')) { seen.add('ground'); out.push(['gapground', { is: Math.round(p.by * 1000) }]); }
    else if (p.code === 'ground.off' && !seen.has('off')) { seen.add('off'); out.push(['groundoff', { is: p.count }]); }
  }
  return advise('fence', out, about);
}
function writeFence(w, id, rec, layout, onGround = false) {
  const items = fenceItems(w, layout, rec);
  if (!items.length) fail('fence.err.empty');
  if (onGround) fenceAdvice(layout.problems, { id: val(w.api.GetLine(w.mid, id, false).GlobalId), label: rec.name });
  const sty = w.surfaceStyle(tr('fence.style'), [0.42, 0.45, 0.47], 0);
  for (const it of items) w.styleItem(it, sty);
  w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', items)]);
  const s = layout.stats;
  w.upsertPset(id, FENCE_PSET, [
    ['Record', 'IFCTEXT', JSON.stringify(rec)], ['Style', 'IFCLABEL', rec.style], ['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(rec.height * 1000))],
    ['Posts', 'IFCINTEGER', layout.posts.length], ['Panels', 'IFCINTEGER', rec.style === 'panel' ? layout.panels.length : 0], ['Rails', 'IFCINTEGER', layout.rails.length], ['Gates', 'IFCINTEGER', layout.gates.length],
    ['Length', 'IFCLENGTHMEASURE', round(w.u(s.length))], ['PanelArea', 'IFCAREAMEASURE', round(s.panelArea / 1e6, 4)], ['Problems', 'IFCINTEGER', layout.problems.length], ['OnGround', 'IFCBOOLEAN', onGround],
  ]);
}

/** lib/fence parts() of a record (metres) in plan millimetres, the writer's unit; a Library item (`item`) patches the record first. */
export function partsMm(rec, item = null, ground = null) {
  const patch = item ? FN.typeFromItem(item, MM) : null;
  if (item && !patch) fail('fence.err.item');
  const r = { ...rec, ...(patch || {}) };
  const clean = FN.clean({ ...r, units: MM }, MM);
  if (!clean) fail('fence.err.empty');
  const rr = { ...clean, units: MM }, L = FN.build(rr, { zAt: zAtOf(ground), units: MM }), list = FN.parts(L, rr), k = 1000;
  const p = (q) => (q ? { ...q, x: q.x * k, y: q.y * k, z: q.z * k } : q);
  const parts = list.map((q) => ({ ...q, x: q.x * k, y: q.y * k, z: q.z * k, ground: q.ground * k, base: q.base * k, top: q.top * k, size: q.size * k, a: p(q.a), b: p(q.b), height: q.height * k, len: q.len * k, width: q.width * k, w: q.w * k }));
  return { rec: rr, parts, layout: layoutMm(L) };
}

/** MW.377: the whole fence's numbers, on its first part only (a schedule that sums them counts each fence once). Length is along the path, curves included. */
const totals = (w, layout, rec) => [['Length', 'IFCLENGTHMEASURE', round(w.u(layout.stats.length))], ['Posts', 'IFCINTEGER', layout.posts.length], ['Panels', 'IFCINTEGER', rec.style === 'panel' ? layout.panels.length : 0], ['Gates', 'IFCINTEGER', layout.gates.length]];
function partItems(w, q, rec) {
  const sq = (s) => [[-s / 2, -s / 2], [s / 2, -s / 2], [s / 2, s / 2], [-s / 2, s / 2]], thk = Math.max(20, rec.panelThk * 1000);
  if (q.part === 'post') return [w.extrudeAt(w.profile(sq(q.size)), w.axisFrame([q.x, q.y, q.base], [0, 0, 1], [1, 0, 0]), q.top - q.base)];
  if (q.part === 'panel') { const s = slab(w, q.a, q.b, q.a.z, q.b.z, q.height, thk); return s ? [s] : []; }
  if (q.part === 'rail') return railingItems(w, { posts: [], balusters: [], rails: [[[q.a.x, q.a.y, q.a.z], [q.b.x, q.b.y, q.b.z]]], height: 0, rail: q.size, post: 0, baluster: 0 });
  if (q.part === 'picket') { const L = Math.hypot(q.dx, q.dy) || 1; return [w.extrudeAt(w.profile([[-q.w / 2, -thk / 2], [q.w / 2, -thk / 2], [q.w / 2, thk / 2], [-q.w / 2, thk / 2]]), w.axisFrame([q.x, q.y, q.z], [0, 0, 1], [q.dx / L, q.dy / L, 0]), q.height)]; }
  if (q.part === 'gate') { const s = slab(w, q.a, q.b, q.a.z, q.b.z, q.height, Math.max(40, thk)); return s ? [s] : []; }
  return [];
}

export function placeFenceParts(spec) { return op((w) => writeFenceParts(w, spec)); }
/** MW.377: the body of placeFenceParts inside a running writer. spec.rec (metres, a stored record) replaces points/style/...; spec.storeyId = the level's express id (reshape). */
function writeFenceParts(w, spec) {
  {
    const pts = spec.rec ? spec.rec.pts.map((p) => [p.x * 1000, p.y * 1000]) : (spec.points || []).map((p) => [p[0], p[1]]);
    if (pts.length < ((spec.rec ? spec.rec.closed : spec.closed) ? 3 : 2)) fail('fence.err.short');
    if (spec.style && !FN.STYLES.includes(spec.style)) fail('fence.err.style');
    const storey0 = spec.storeyId ?? w.byGuid(spec.level);
    const ground = spec.onGround === false || !storey0 ? null : groundLookup(w, storey0);
    const fid = spec.rec?.id || spec.id || 'fc' + (parseInt(val(w.guid()).replace(/[^0-9a-f]/gi, '').slice(0, 7), 16) % 900000000 + 1);
    const base = spec.rec ? { ...spec.rec, id: fid } : fenceRecord(pts, { id: fid, style: spec.style || 'panel', height: spec.height, closed: !!spec.closed, gates: spec.gates || [], name: spec.name || tr('fence.name'), terrain: spec.terrain === 'stepped' ? 'stepped' : 'raked', bulges: spec.bulges, smooth: !!spec.smooth });
    const { rec, parts, layout } = partsMm(base, spec.item || null, ground);
    if (!spec.strict && layout.problems.some((q) => q.code === 'gate.curve')) fail('fence.err.gatecurve');   // MW.377: a gate stands on a straight run only
    if (!parts.some((q) => q.part === 'post')) fail('fence.err.empty');
    const storey = storey0;
    if (!storey) fail('model.err.nolevel');
    if (spec.strict && layout.problems.some((q) => /^gate\./.test(q.code))) fail('fence.err.gatefit');   // a reshape that leaves a gate without room is refused
    const st = w.api.GetLine(w.mid, storey, false), made = new Map(), idsMade = [];
    const sty = w.surfaceStyle(tr('fence.style'), [0.42, 0.45, 0.47], 0);
    for (const q of parts) {
      if (q.virtual) continue;   // a panel of a pickets fence: its pickets are the elements
      const items = partItems(w, q, rec);
      if (!items.length) continue;
      const guid = val(w.guid()), place = w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), nm = w.L(rec.name + ' ' + q.part), ot = w.L('Fence ' + q.part);   // i18n-ignore: IFC file data
      let id;
      if (q.part === 'gate') id = w.make('IFCDOOR', guid, w.ownerHistory(), nm, null, ot, place, null, null, w.u(q.height), w.u(q.width), ...(w.v4 ? ['GATE', 'NOTDEFINED', null] : []));
      else if (q.part === 'panel') id = w.make('IFCRAILING', guid, w.ownerHistory(), nm, null, ot, place, null, null, ...(w.v4 ? ['USERDEFINED'] : ['NOTDEFINED']));
      else id = w.make('IFCMEMBER', guid, w.ownerHistory(), nm, null, ot, place, null, null, ...(w.v4 ? [q.part === 'post' ? 'POST' : 'USERDEFINED'] : []));
      w.noteGuid(guid, id); w.contain(id, storey);
      for (const it of items) w.styleItem(it, sty);
      w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', items)]);
      w.upsertPset(id, FENCE_PSET, [['Fence', 'IFCLABEL', rec.name], ['FenceId', 'IFCLABEL', rec.id], ['Part', 'IFCLABEL', q.part], ['PartId', 'IFCLABEL', String(q.id)], ['Type', 'IFCLABEL', rec.type || ''], ['OnGround', 'IFCBOOLEAN', !!ground], ['Terrain', 'IFCLABEL', rec.terrain || 'raked'], ['Problems', 'IFCINTEGER', layout.problems.length],
        ...(!idsMade.length ? [['Record', 'IFCTEXT', JSON.stringify(rec)], ...totals(w, layout, rec)] : [])]);   // the first part keeps the record: the fence is rebuilt from it when the ground changes
      made.set(guid, id); idsMade.push(id);
    }
    if (!idsMade.length) fail('fence.err.empty');
    if (ground) fenceAdvice(layout.problems, { id: val(w.api.GetLine(w.mid, idsMade[0], false).GlobalId), label: rec.name });
    return { id: idsMade[0], ids: idsMade, made, parts: parts.filter((q) => !q.virtual).length };
  }
}

/** MW.377: an arc of a typed radius (mm) from a to b, the shorter way round, bulging to the side of `side`: the point in the middle of that arc; null when the radius is under half the distance. */
export function radiusThrough(a, b, r, side) {
  const dx = b[0] - a[0], dy = b[1] - a[1], c = Math.hypot(dx, dy);
  if (!(c > 0) || !(r >= c / 2 - 1e-6)) return null;
  const n = [-dy / c, dx / c], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = r - Math.sqrt(Math.max(0, r * r - c * c / 4));
  const k = (side[0] - m[0]) * n[0] + (side[1] - m[1]) * n[1] >= 0 ? s : -s;
  return [m[0] + n[0] * k, m[1] + n[1] * k];
}

/** MW.377: a fence path as pieces in plan mm: [{ poly: [[x, y]...], mid: [x, y] (the middle of the piece), len (mm along it), curved }]. Drawing previews and grips use it; the pieces are the library's own. null: fewer than two points. */
export function pathPieces(pts, bulges = null, smooth = false, closed = false, n = 24) {
  const rec = FN.clean({ id: 'fc1', pts: pts.map(([x, y]) => ({ x: x / 1000, y: y / 1000 })), closed, smooth: !!smooth, bulges: smooth ? [] : (bulges || []) }, MM);
  if (!rec) return null;
  return FN.pathSegs(rec).map((g) => { const poly = []; const k = g.curved ? n : 1; for (let i = 0; i <= k; i++) { const q = g.pt(i / k); poly.push([q.x * 1000, q.y * 1000]); } const m = g.pt(0.5); return { poly, mid: [m.x * 1000, m.y * 1000], len: g.l * 1000, curved: g.curved, a: [g.a.x * 1000, g.a.y * 1000], b: [g.b.x * 1000, g.b.y * 1000] }; });
}

/** MW.377: the fences placed as parts: [{ fid, rec (metres), ids (express ids of every part), storey (express id), gates, length (mm along the path) }]. Only fences that carry a FenceId (placed from this build on). */
export function readFenceSets(w) {
  const by = new Map();
  for (const cls of ['IFCMEMBER', 'IFCRAILING', 'IFCDOOR']) {
    let l = []; try { l = ids(w.api, w.mid, cls); } catch { l = []; }
    for (const id of l) {
      let ot = ''; try { ot = val(w.api.GetLine(w.mid, id, false).ObjectType) || ''; } catch { continue; }
      if (!/^Fence /.test(ot)) continue;
      const ps = w.readPset(id, FENCE_PSET);
      if (!ps || !ps.FenceId) continue;
      const st = w.storeyOfId(id), key = st + ':' + ps.FenceId;
      let f = by.get(key); if (!f) by.set(key, f = { fid: String(ps.FenceId), storey: st, ids: [], rec: null });
      f.ids.push(id);
      if (ps.Record && !f.rec) { try { f.rec = JSON.parse(ps.Record); } catch { /* unreadable record: no grips */ } }
    }
  }
  return [...by.values()].filter((f) => f.rec && Array.isArray(f.rec.pts));
}
/** MW.377: lay a placed fence out again on a new path: ch = { pts: [[x, y] mm], bulges, smooth }. All its parts are replaced (one undo step by the caller); a gate that no longer fits refuses the change. */
export function reshapeFence(fid, storeyId, ch) {
  return op((w) => {
    const f = readFenceSets(w).find((q) => q.fid === fid && q.storey === storeyId);
    if (!f) fail('model.err.gone');
    const pts = ch.pts || f.rec.pts.map((p) => [p.x * 1000, p.y * 1000]);
    const rec = { ...f.rec, pts: pts.map(([x, y]) => ({ x: x / 1000, y: y / 1000 })), smooth: !!(ch.smooth ?? f.rec.smooth) };
    const nSeg = (rec.closed ? pts.length : pts.length - 1);
    const bl = ch.bulges ?? f.rec.bulges ?? [];
    rec.bulges = rec.smooth ? [] : Array.from({ length: nSeg }, (_, i) => Number(bl[i]) || 0);
    if (!rec.bulges.some((b) => b)) rec.bulges = [];
    rec.gates = FN.carryGates(f.rec, rec, { insert: ch.insert, remove: ch.remove });   // a gate keeps its distance from its segment's start
    const guids = f.ids;
    w.dropProduct(guids);
    return writeFenceParts(w, { rec, storeyId: f.storey, strict: true });
  });
}

export function placeFence(spec) {
  return op((w) => {
    const pts = (spec.points || []).map((p) => [p[0], p[1]]);
    if (pts.length < (spec.closed ? 3 : 2)) fail('fence.err.short');
    if (spec.style && !['panel', 'rails'].includes(spec.style)) fail('fence.err.style');
    const rec = fenceRecord(pts, { style: spec.style || 'panel', height: spec.height, closed: !!spec.closed, gates: spec.gates || [], name: spec.name || tr('fence.name'), terrain: spec.terrain === 'stepped' ? 'stepped' : 'raked', bulges: spec.bulges, smooth: !!spec.smooth });
    const storey = w.byGuid(spec.level);
    if (!storey) fail('model.err.nolevel');
    const ground = spec.onGround === false ? null : groundLookup(w, storey);
    const layout = buildFence(rec, ground);
    if (layout.problems.some((q) => q.code === 'gate.curve')) fail('fence.err.gatecurve');
    if (!layout.posts.length) fail('fence.err.empty');
    const guid = spec.guid || val(w.guid());
    const st = w.api.GetLine(w.mid, storey, false);
    const nm = w.L(rec.name);
    const id = w.make('IFCRAILING', guid, w.ownerHistory(), nm, null, w.L('Fence'), w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, ...(w.v4 ? ['USERDEFINED'] : ['NOTDEFINED']));
    w.noteGuid(guid, id);
    w.contain(id, storey);
    writeFence(w, id, rec, layout, !!ground);
    return { id, ids: [id], made: new Map([[guid, id]]), layout };
  });
}

/** The fences of the open model (their record read back from the property set). */
export function readFences(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCRAILING'); } catch { return out; }
  for (const id of list) {
    const ps = w.readPset(id, FENCE_PSET);
    if (!ps || !ps.Record) continue;
    let rec = null; try { rec = JSON.parse(ps.Record); } catch { continue; }
    out.push({ id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), rec, posts: Number(ps.Posts) || 0, panels: Number(ps.Panels) || 0, rails: Number(ps.Rails) || 0, gates: Number(ps.Gates) || 0, length: Number(ps.Length) || 0 });
  }
  return out;
}

/** MW.516: fences flagged OnGround are laid out again on the ground as it is now (one IfcRailing: shape and counts; per-part fences: each part's shape in place, ids kept).
 *  Called by res-terrain after the ground or a pad changed, with the writer, in the same undo step. Returns how many elements were set again. */
export function rebuildFencesOnGround(w) {
  let n = 0;
  const flagged = (id) => { const ps = w.readPset(id, FENCE_PSET); return ps && (ps.OnGround === true || ps.OnGround === 'true' || ps.OnGround === 1) ? ps : null; };
  const lookups = new Map(), groundOf = (st) => { if (!lookups.has(st)) lookups.set(st, groundLookup(w, st)); return lookups.get(st); };
  let list = []; try { list = ids(w.api, w.mid, 'IFCRAILING'); } catch { list = []; }
  for (const id of list) {
    const ps = flagged(id);
    if (!ps || !ps.Record) continue;
    let rec = null; try { rec = JSON.parse(ps.Record); } catch { continue; }
    const st = w.storeyOfId(id), ground = st == null ? null : groundOf(st);
    if (!ground) continue;
    const layout = buildFence(rec, ground);
    if (!layout.posts.length) continue;
    writeFence(w, id, rec, layout, true); n++;
  }
  // per-part fences: the first part holds the record
  const parts = [];
  for (const cls of ['IFCMEMBER', 'IFCRAILING', 'IFCDOOR']) { let l = []; try { l = ids(w.api, w.mid, cls); } catch { l = []; } for (const id of l) { const ps = flagged(id); if (ps && ps.Part && ps.Fence !== undefined) parts.push({ id, ps }); } }
  const recs = parts.filter((q) => q.ps.Record);
  for (const r of recs) {
    let rec = null; try { rec = JSON.parse(r.ps.Record); } catch { continue; }
    const st = w.storeyOfId(r.id), ground = st == null ? null : groundOf(st);
    if (!ground) continue;
    const { rec: rr, parts: list2, layout } = partsMm(rec, null, ground);
    const mine = parts.filter((q) => q.ps.Fence === r.ps.Fence && w.storeyOfId(q.id) === st), byId = new Map(mine.map((q) => [String(q.ps.PartId), q]));
    const sty = w.surfaceStyle(tr('fence.style'), [0.42, 0.45, 0.47], 0);
    for (const q of list2) {
      const t = byId.get(String(q.id));
      if (!t || q.virtual) continue;
      const items = partItems(w, q, rr);
      if (!items.length) continue;
      for (const it of items) w.styleItem(it, sty);
      w.setShape(t.id, [w.rep('body', 'Body', 'SweptSolid', items)]); n++;
    }
    w.upsertPset(r.id, FENCE_PSET, [['Problems', 'IFCINTEGER', layout.problems.length], ...totals(w, layout, rr)]);
  }
  return n;
}
addGroundFollower(rebuildFencesOnGround);
