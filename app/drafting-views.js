/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drafting-views.js — drafting views (MW.236): a view with no model in it, for standard details. It holds drafting lines, hatch and
 * masking regions (drafting.js) and dimensions, text and leaders (plan-annos.js), each keyed 'drafting:<id>', at its own scale.
 * No DOM: node bin/test-bimcraft.mjs --drafting-views.
 *
 * Kept on the project in the property set CadCraft_DraftingViews, one IfcText per view ("drafting-<n>"): JSON { v: 1, name, scale
 * (1:n), level (the GlobalId of the level whose coordinates hold the view's objects: an IfcAnnotation has to sit somewhere) }.
 * A file with no drafting view has no such set and is written as before.
 *
 *   readDraftingViews(w) → [{ id, name, scale, level }]       draftingKey(id) → 'drafting:<id>'      isDraftingId(id)
 *   saveDraftingView({ id?, name, scale, level? }) → op ({ view })      deleteDraftingView(id) → op (with all it holds)
 *   duplicateDraftingView(id, name) → op ({ view })
 *   packViews(w, ids) → plain data (what another project needs)          addPackedViews(packs, { level }) → op ({ views })
 *   copyToDraftingView({ guids, target?, name?, scale?, level }) → op ({ view, copied, skipped })
 *       guids = drafting items and drawn annotations of any view; a name already taken gets a number
 *   Errors: model.err.dv.name, .scale, .gone, .nothing, model.err.nolevel
 */
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';
import { readDrafting, addDraftingIn, removeDraftingInViews } from './drafting.js';
import { readPatterns, writePatterns, patKey, isPatKey } from './hatch-patterns.js';   // MW.658
import { readPlanAnnos, savePlanAnnoIn, planContext, refPoint } from './plan-annos.js';
import { readViewPens, setPensIn } from './pens.js';
import { readFolders, dropViewsIn, placeBesideIn } from './view-folders.js';

export const DV_PSET = 'CadCraft_DraftingViews';
export const MAX_VIEWS = 500, MAX_NAME = 80, DEFAULT_SCALE = 10;
const ID_RE = /^drafting-\d+$/;
export const isDraftingId = (id) => ID_RE.test(String(id || ''));
export const draftingKey = (id) => 'drafting:' + id;
export const idOfKey = (key) => /^drafting:(drafting-\d+)$/.exec(String(key || ''))?.[1] || null;
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const json = (s) => { try { const v = JSON.parse(s || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
export const cleanScale = (x) => { const v = Number(x); return Number.isFinite(v) && v >= 0.1 && v <= 10000 ? v : null; };
const num = (id) => Number(/(\d+)$/.exec(id)?.[1] || 0);

export function readDraftingViews(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, DV_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) {
    const d = isDraftingId(id) ? json(v) : null;
    const name = d ? cleanName(d.name) : '';
    if (!name) continue;
    out.push({ id, name, scale: cleanScale(d.scale) || DEFAULT_SCALE, level: String(d.level || '') });
    if (out.length >= MAX_VIEWS) break;
  }
  return out.sort((a, b) => num(a.id) - num(b.id));
}

/** "Eaves", then "Eaves 2", "Eaves 3"… */
export function freeName(taken, name) {
  const have = new Set([...taken].map((n) => n.toLowerCase()));
  if (!have.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) { const next = name.slice(0, MAX_NAME - String(n).length - 1) + ' ' + n; if (!have.has(next.toLowerCase())) return next; }
}
const write = (w, v) => w.upsertPset(project(w), DV_PSET, [[v.id, 'IFCTEXT', JSON.stringify({ v: 1, name: v.name, scale: v.scale, level: v.level })]]);
/** The next free id: a deleted view's row stays (empty), so its id is not handed to a sheet still pointing at it. */
function nextId(w) {
  const ps = w.readPset(project(w), DV_PSET) || {};
  let n = 1;
  while (Object.prototype.hasOwnProperty.call(ps, 'drafting-' + n)) n++;
  return 'drafting-' + n;
}
function create(w, { name, scale, level }) {
  if (!level || !w.byGuid(level)) refuse('model.err.nolevel');
  const v = { id: nextId(w), name: freeName(readDraftingViews(w).map((x) => x.name), name), scale, level };
  write(w, v);
  return v;
}

export function saveDraftingView(spec) {
  const name = cleanName(spec?.name), scale = cleanScale(spec?.scale), level = spec?.level || '', id = spec?.id || null;
  return op((w) => {
    if (!name) refuse('model.err.dv.name');
    if (!scale) refuse('model.err.dv.scale');
    let v;
    if (id) {
      const all = readDraftingViews(w), have = all.find((x) => x.id === id);
      if (!have) refuse('model.err.dv.gone');
      v = { ...have, name: freeName(all.filter((x) => x.id !== id).map((x) => x.name), name), scale };
      write(w, v);
    } else v = create(w, { name, scale, level });
    return { id: project(w), ids: [], view: v.id, name: v.name };
  });
}

const annosIn = (w, keys) => readPlanAnnos(w).filter((a) => keys.has(a.view));
export function deleteDraftingView(id) {
  return op((w) => {
    if (!readDraftingViews(w).some((x) => x.id === id)) refuse('model.err.dv.gone');
    const keys = new Set([draftingKey(id)]);
    removeDraftingInViews(w, keys);
    const annos = annosIn(w, keys).map((a) => a.id);
    if (annos.length) w.dropProduct(annos);
    if (readViewPens(w).has(draftingKey(id))) setPensIn(w, draftingKey(id), []);
    if (readFolders(w).length) dropViewsIn(w, [draftingKey(id)]);
    w.upsertPset(project(w), DV_PSET, [[id, 'IFCTEXT', '']]);
    return { id: project(w), ids: [], view: id };
  });
}

// ------------------------------------------------------------------------------------------------ taking items with us
const itemSpec = (d) => ({ kind: d.kind, pts: d.pts, closed: d.closed, holes: d.holes, pattern: d.pattern, scale: d.scale, ...(d.center ? { center: d.center, radius: d.radius, a0: d.a0, a1: d.a1 } : {}), ...(d.kind === 'mask' ? { edge: d.edge } : {}), ...(d.kind === 'piece' ? { piece: d.piece, x: d.x, y: d.y, angle: d.angle, mirror: d.mirror, plen: d.plen } : {}), ...(d.path ? { path: d.path, pathClosed: d.pathClosed, width: d.width, ratio: d.ratio, piece: d.piece, spacing: d.spacing, fit: d.fit, angle: d.angle, mirror: d.mirror } : {}), ...(d.ctl ? { ctl: d.ctl, mode: d.mode, ...(d.knots ? { deg: d.deg, knots: d.knots } : {}) } : {}), ...(d.style ? { style: d.style } : {}), ...(d.patternOrigin ? { patternOrigin: d.patternOrigin, patternAngle: d.patternAngle } : {}), order: d.order });   // MW.562: a placed piece goes along inside this project
const xy = (p) => (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [p[0], p[1]] : null);
/**
 * An annotation as it can live in a drafting view: every point it took from the model becomes the plain point it stands at now.
 * → the spec (no view, no level), or null when it only means something over the model (a spot level, an angle between two walls,
 * a point whose element is gone).
 */
export function freeAnno(rec, ctx, storey) {
  if (!rec || rec.issue || rec.kind === 'spot' || rec.kind === 'mark' || (rec.kind === 'angle' && rec.mode === 'walls')) return null;
  const spec = JSON.parse(JSON.stringify({ ...rec, id: undefined, guid: undefined, storey: undefined, geometry: undefined, view: undefined, level: undefined }));
  const free = (R) => {
    if (R.k === 'p') return R;
    const p = xy(ctx && refPoint(R, ctx, storey)?.p) || xy(R.c);
    return p ? { k: 'p', p } : null;
  };
  if (spec.refs) { spec.refs = spec.refs.map(free); if (spec.refs.some((r) => !r)) return null; }
  if (spec.ref) { spec.ref = free(spec.ref); if (!spec.ref) return null; }
  return spec;
}
function gather(w, items, annos) {
  const ctx = new Map();
  const ctxOf = (st) => { if (!ctx.has(st)) { let c = null; try { c = planContext(w, st); } catch (e) { c = null; } ctx.set(st, c); } return ctx.get(st); };
  const out = { items: items.map(itemSpec), annos: [], skipped: 0 };
  for (const a of annos) { const s = freeAnno(a, a.refs?.some((r) => r.k !== 'p') || (a.ref && a.ref.k !== 'p') ? ctxOf(a.storey) : null, a.storey); if (s) out.annos.push(s); else out.skipped++; }
  return out;
}
/** What another project needs of these drafting views: plain data, no ids of this file. */
export function packViews(w, idList) {
  const views = readDraftingViews(w), drafting = readDrafting(w), annos = readPlanAnnos(w), pens = readViewPens(w);
  return idList.map((id) => views.find((v) => v.id === id)).filter(Boolean).map((v) => {
    const key = draftingKey(v.id);
    // a pen for single elements names them by this file's GlobalIds: only pens by category go along
    // MW.562: a placed detail piece names a piece of THIS project: it does not go to another file
    const g = gather(w, drafting.filter((d) => d.view === key), annos.filter((a) => a.view === key)), plain = g.items.filter((s) => s.kind !== 'piece' && s.kind !== 'repeat');
    // MW.658: the project patterns its hatch regions use go along
    const patterns = plain.some((s) => isPatKey(s.pattern)) ? readPatterns(w).filter((p) => plain.some((s) => s.pattern === patKey(p.name))) : [];
    return { name: v.name, scale: v.scale, ...g, items: plain, ...(patterns.length ? { patterns } : {}), skipped: g.skipped + (g.items.length - plain.length), pens: (pens.get(key) || []).filter((o) => o.scope?.by === 'category') };
  });
}
/** Write packed items into a view of this file (inside an op). `keepOrder` = false puts them above what is there. */
function fill(w, view, pack, keepOrder) {
  const key = draftingKey(view.id);
  // MW.658: a pattern this file lacks comes in with the view; one of the same name already here is the one used
  let lib = null;
  if (pack.items.some((s) => isPatKey(s.pattern))) {
    lib = readPatterns(w);
    const more = (pack.patterns || []).filter((p) => !lib.some((o) => o.name === p.name));
    if (more.length) { writePatterns(w, [...lib, ...more]); lib = [...lib, ...more]; }
  }
  const usable = (s) => (isPatKey(s.pattern) && !lib.some((p) => patKey(p.name) === s.pattern) ? { ...s, pattern: 'diagonal' } : s);
  for (const s of pack.items) addDraftingIn(w, { ...usable(s), order: keepOrder ? s.order : undefined, view: key, level: view.level });
  for (const s of pack.annos) savePlanAnnoIn(w, { ...s, view: key, level: view.level });
}
export function addPackedViews(packs, { level } = {}) {
  const list = JSON.parse(JSON.stringify(packs || []));
  return op((w) => {
    if (!list.length) refuse('model.err.dv.nothing');
    const made = [];
    for (const p of list) {
      const v = create(w, { name: cleanName(p.name) || 'Detail', scale: cleanScale(p.scale) || DEFAULT_SCALE, level });   // i18n-ignore: a name for a view another file left unnamed
      fill(w, v, p, true);
      if (p.pens?.length) setPensIn(w, draftingKey(v.id), p.pens);
      made.push({ id: v.id, name: v.name, from: p.name });
    }
    return { id: project(w), ids: [], views: made };
  });
}
export function duplicateDraftingView(id, name) {
  const nm = cleanName(name);
  return op((w) => {
    const have = readDraftingViews(w).find((x) => x.id === id);
    if (!have) refuse('model.err.dv.gone');
    if (!nm) refuse('model.err.dv.name');
    const key = draftingKey(id);
    const pack = gather(w, readDrafting(w).filter((d) => d.view === key), annosIn(w, new Set([key])));
    const v = create(w, { name: nm, scale: have.scale, level: have.level });
    fill(w, v, pack, true);
    const pens = (readViewPens(w).get(key) || []).filter((o) => o.scope?.by === 'category');
    if (pens.length) setPensIn(w, draftingKey(v.id), pens);
    if (readFolders(w).length) placeBesideIn(w, key, draftingKey(v.id));
    return { id: project(w), ids: [], view: v.id, name: v.name };
  });
}
/** "Copy to a drafting view": the picked drafting items and drawn annotations, into a view there is or a new one. */
export function copyToDraftingView({ guids, target = null, name = '', scale = DEFAULT_SCALE, level = '' } = {}) {
  const picked = new Set(guids || []), nm = cleanName(name), sc = cleanScale(scale);
  return op((w) => {
    const items = readDrafting(w).filter((d) => picked.has(d.guid)), annos = readPlanAnnos(w).filter((a) => picked.has(a.guid));
    const pack = gather(w, items, annos);
    if (!pack.items.length && !pack.annos.length) refuse('model.err.dv.nothing');
    let v;
    if (target) { v = readDraftingViews(w).find((x) => x.id === target); if (!v) refuse('model.err.dv.gone'); }
    else { if (!nm) refuse('model.err.dv.name'); if (!sc) refuse('model.err.dv.scale'); v = create(w, { name: nm, scale: sc, level }); }
    fill(w, v, pack, false);
    return { id: project(w), ids: [], view: v.id, name: v.name, copied: pack.items.length + pack.annos.length, skipped: pack.skipped };
  });
}
