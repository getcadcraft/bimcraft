/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — reasons are read by the assistant program (AGENTS-SPEC §5), not shown to the person. */
/**
 * elements-size.js — 0.15 MW.619 (resume): the `size` change of elements_set. One size (in mm) on MANY elements, each written by the model
 * op Properties uses for that field, as ONE undo step. No DOM: node bin/test-bimcraft.mjs --elementsset runs it.
 *
 *   size = { width, height, depth, thickness, sill, diameter }  (any of them)
 *   wall: height (a thickness comes from its type: skipped) · door, window: width, height, sill (a door keeps its floor: sill is a window's)
 *   niche: width, height · column: width and depth (a round one: width or diameter; a steel section or drawn profile: from its section)
 *   beam: width, depth (a steel section or profile: from its section) · drawn floor: thickness (a typed one: from its type)
 *   Any other element, or a field the kind has not got, is skipped with the reason; nothing is written by hand: the same ops as Properties.
 *
 *   planSize(w, { guids, size }) → { would: [{guid, kind, before, after}], same: n, skipped: [{guid, reason}] }   (no write; the dry run)
 *   setSizes({ guids, size }) → op → { changed: [{guid, kind}], skipped, ids, id }; throws sizes.err.nothing (with `report`) when nothing changes
 */
import { op, afterOpeningsFor, afterWallMoveFor, settleFor } from './model-ops.js';
import { readWalls, updateWall } from './model-walls.js';
import { readOpenings, readNiches, updateOpening, updateNiche } from './model-openings.js';
import { readColumns, remakeColumn } from './model-columns.js';
import { readBeams, remakeBeam } from './model-beams.js';
import { readDrawnFloors, changeDrawnFloorIn } from './model-floors.js';
import { isPinned } from './pin-core.js';

export const SIZE_FIELDS = ['width', 'height', 'depth', 'thickness', 'sill', 'diameter'];
const MIN = { width: 10, height: 10, depth: 10, thickness: 10, sill: 0, diameter: 10 }, MAX = 100000;
const near = (a, b) => Math.abs(a - b) < 0.05;

/** Which of `size` an element of this kind takes: { fields: {name: value}, why } — why is the reason when it takes none. */
function kindPlan(kind, x, size) {
  const got = Object.keys(size);
  const need = (allowed) => got.filter((k) => !allowed.includes(k));
  const refuse = (names) => 'not a size of this kind: ' + names.join(', ') + ' (' + kind + ')';
  if (kind === 'wall') {
    if (got.includes('thickness') && !need(['height', 'thickness']).length) return { why: 'its thickness comes from its type: change the type' };
    const bad = need(['height']); return bad.length ? { why: refuse(bad) } : { fields: { height: size.height }, cur: { height: x.height } };
  }
  if (kind === 'door' || kind === 'window') {
    const lib = x.library && x.library.frame && x.library.frame.stretch || [];
    const bad = need(kind === 'door' ? ['width', 'height'] : ['width', 'height', 'sill']);
    if (bad.length) return { why: refuse(bad) };
    if (x.library && ((got.includes('width') && !lib.includes('x')) || (got.includes('height') && !lib.includes('z')))) return { why: 'its size comes from its library type: change the type' };
    return { fields: { ...size }, cur: { width: x.width, height: x.height, sill: x.sill } };
  }
  if (kind === 'niche') { const bad = need(['width', 'height']); return bad.length ? { why: refuse(bad) } : { fields: { ...size }, cur: { width: x.width, height: x.height } }; }
  if (kind === 'column' || kind === 'beam') {
    if (x.shape === 'steel' || x.shape === 'profile') return { why: 'its size comes from its ' + (x.shape === 'steel' ? 'steel section' : 'drawn profile') + ': change the section' };
    const round = kind === 'column' && x.shape === 'round';
    const bad = need(round ? ['width', 'diameter'] : ['width', 'depth']);
    if (bad.length) return { why: refuse(bad) };
    if (got.includes('diameter') && got.includes('width') && size.diameter !== size.width) return { why: 'width and diameter are the same size here: give one' };
    const f = {}; if (round) { f.width = size.diameter ?? size.width; } else { if ('width' in size) f.width = size.width; if ('depth' in size) f.depth = size.depth; }
    return { fields: f, cur: { width: x.width, depth: x.depth } };
  }
  if (kind === 'floor') {
    const bad = need(['thickness']);
    if (bad.length) return { why: refuse(bad) };
    return x.typeKey ? { why: 'its thickness comes from its type: change the type' } : { fields: { thickness: size.thickness }, cur: { thickness: x.thickness } };
  }
  return { why: 'not an element whose size this changes' };
}

function lookup(w) {
  const m = new Map(), walls = readWalls(w);
  for (const x of walls) m.set(x.guid, { kind: 'wall', x });
  for (const x of readOpenings(w, null, walls)) m.set(x.guid, { kind: x.kind === 'window' ? 'window' : 'door', x });
  for (const x of readNiches(w, null, walls)) m.set(x.guid, { kind: 'niche', x });
  for (const x of readColumns(w)) m.set(x.guid, { kind: 'column', x });
  for (const x of readBeams(w)) m.set(x.guid, { kind: 'beam', x });
  for (const x of readDrawnFloors(w)) m.set(x.guid, { kind: 'floor', x });
  return { m, walls };
}
function checkSize(size) {
  if (!size || typeof size !== 'object') throw Object.assign(new Error('sizes.err.size'), { key: 'sizes.err.size' });
  const out = {};
  for (const k of Object.keys(size)) {
    if (size[k] === undefined || size[k] === null) continue;
    if (!SIZE_FIELDS.includes(k)) throw Object.assign(new Error('sizes.err.field'), { key: 'sizes.err.field', field: k });
    const v = Number(size[k]);
    if (!Number.isFinite(v) || v < MIN[k] || v > MAX) throw Object.assign(new Error('sizes.err.range'), { key: 'sizes.err.range', field: k, min: MIN[k], max: MAX });
    out[k] = v;
  }
  if (!Object.keys(out).length) throw Object.assign(new Error('sizes.err.size'), { key: 'sizes.err.size' });
  return out;
}
const minFor = (kind, k) => (kind === 'door' || kind === 'window' || kind === 'niche') && (k === 'width' || k === 'height') ? 100 : (kind === 'wall' && k === 'height' ? 100 : MIN[k]);

function plan(w, guids, size0) {
  const size = checkSize(size0), { m, walls } = lookup(w), out = { would: [], same: 0, skipped: [], size, walls };
  for (const guid of new Set(guids)) {
    const hit = m.get(guid);
    if (!hit) { out.skipped.push({ guid, reason: w.productByGuid(guid) ? 'not an element whose size this changes' : 'No element with GlobalId ' + guid + '.' }); continue; }
    const p = kindPlan(hit.kind, hit.x, size);
    if (p.why) { out.skipped.push({ guid, reason: p.why }); continue; }
    if (isPinned(w, hit.x.id)) { out.skipped.push({ guid, reason: 'pinned' }); continue; }
    const small = Object.entries(p.fields).find(([k, v]) => v < minFor(hit.kind, k));
    if (small) { out.skipped.push({ guid, reason: 'under the least Properties takes: ' + small[0] + ' at least ' + minFor(hit.kind, small[0]) + ' mm' }); continue; }
    const diff = Object.entries(p.fields).filter(([k, v]) => !near(v, p.cur[k] ?? NaN));
    if (!diff.length) { out.same++; continue; }
    out.would.push({ guid, kind: hit.kind, before: Object.fromEntries(diff.map(([k]) => [k, Math.round(p.cur[k] * 100) / 100])), after: Object.fromEntries(diff), fields: Object.fromEntries(diff), x: hit.x });
  }
  return out;
}
export function planSize(w, { guids = [], size } = {}) {
  const p = plan(w, guids, size);
  return { would: p.would.map(({ guid, kind, before, after }) => ({ guid, kind, before, after })), same: p.same, skipped: p.skipped };
}

export function setSizes({ guids = [], size } = {}) {
  return op((w) => {
    const p = plan(w, guids, size), out = { changed: [], skipped: [...p.skipped], same: p.same, ids: [], id: null };
    const opens0 = readOpenings(w, null, p.walls), storeys = new Set(), hosts = new Set(), wallGuids = [];
    for (const c of p.would) {
      const x = c.x;
      try {
        if (c.kind === 'wall') { updateWall(w, c.guid, { height: c.fields.height }, { carryJoined: false }); storeys.add(x.storey); wallGuids.push(c.guid); }
        else if (c.kind === 'door' || c.kind === 'window') { for (const h of updateOpening(w, c.guid, c.fields, { clear: true }).walls) hosts.add(h); }
        else if (c.kind === 'niche') { for (const h of updateNiche(w, c.guid, c.fields).walls) hosts.add(h); }
        else if (c.kind === 'column') remakeColumn(w, { ...x, ...c.fields });
        else if (c.kind === 'beam') remakeBeam(w, { ...x, ...c.fields });
        else changeDrawnFloorIn(w, c.guid, c.fields);
      } catch (e) {
        if (e && e.key && /pin|err/.test(e.key)) { out.skipped.push({ guid: c.guid, reason: e.key }); continue; }
        throw e;
      }
      out.changed.push({ guid: c.guid, kind: c.kind }); out.ids.push(x.id); out.id ??= x.id;
    }
    if (!out.changed.length) throw Object.assign(new Error('sizes.err.nothing'), { key: 'sizes.err.nothing', report: out });
    if (wallGuids.length) { afterWallMoveFor(w, p.walls, opens0, wallGuids); settleFor(w, [...storeys], wallGuids); }
    if (hosts.size) afterOpeningsFor(w, [...hosts]);
    return out;
  });
}
