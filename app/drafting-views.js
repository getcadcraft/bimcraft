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
 *
 * MW.1290: a view brought in from a file remembers where it came from: `src` { file (name only), view (its name there),
 * on (YYYY-MM-DD), print (fingerprint of what was drawn) }, in the view's JSON; a view without it is written as before.
 *   fingerprint(packedView) → 16 hex digits          reusedViews(w) → the views with a src, each with `now` (its own print)
 *   compareWithFile(reused, packs, fileName) → [{ id, name, view, state: 'same' | 'file-changed' | 'here-changed' |
 *       'both-changed' | 'gone', renamed, pack }]
 *   updateFromFile(list: [{ id, pack }], { file, on }) → op (one undo step: content replaced; id, name, places kept)
 *   readChecks(w) → [{ on, file, counts }]           recordCheck({ on, file, results }) → op (at most 50 kept)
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
export const MAX_SRC = 200, MAX_CHECKS = 50;
const oneLine = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, MAX_SRC);
/** A file's name with no folder path. */
export const cleanFile = (s) => oneLine(String(s ?? '').split(/[\\/]/).pop());
const cleanDay = (s) => (/^\d{4}-\d\d-\d\d$/.test(String(s)) ? String(s) : '');
function cleanSrc(x) {
  if (!x || typeof x !== 'object') return null;
  const file = cleanFile(x.file), view = oneLine(x.view);
  return file && view ? { file, view, on: cleanDay(x.on), print: /^[0-9a-f]{16}$/.test(String(x.print)) ? x.print : '' } : null;
}
const num = (id) => Number(/(\d+)$/.exec(id)?.[1] || 0);

export function readDraftingViews(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, DV_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) {
    const d = isDraftingId(id) ? json(v) : null;
    const name = d ? cleanName(d.name) : '';
    if (!name) continue;
    const src = cleanSrc(d.src);
    out.push({ id, name, scale: cleanScale(d.scale) || DEFAULT_SCALE, level: String(d.level || ''), ...(src ? { src } : {}) });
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
const write = (w, v) => w.upsertPset(project(w), DV_PSET, [[v.id, 'IFCTEXT', JSON.stringify({ v: 1, name: v.name, scale: v.scale, level: v.level, ...(v.src ? { src: v.src } : {}) })]]);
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
  if (spec.along) { spec.along = spec.along.map(free); if (spec.along.some((r) => !r)) delete spec.along; }   // MW.1698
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
export function addPackedViews(packs, { level, file = '', on = '' } = {}) {
  const list = JSON.parse(JSON.stringify(packs || []));
  return op((w) => {
    if (!list.length) refuse('model.err.dv.nothing');
    const made = [];
    for (const p of list) {
      const v = create(w, { name: cleanName(p.name) || 'Detail', scale: cleanScale(p.scale) || DEFAULT_SCALE, level });   // i18n-ignore: a name for a view another file left unnamed
      fill(w, v, p, true);
      if (p.pens?.length) setPensIn(w, draftingKey(v.id), p.pens);
      const src = cleanSrc({ file, view: p.name, on, print: fingerprint(p) });
      if (src) write(w, { ...v, src });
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

// ------------------------------------------------------------------------------------------------ MW.1290: the source
const PRINT_SKIP = new Set(['id', 'guid', 'storey', 'level', 'view', 'order']);
/** A value in a settled form: keys sorted, numbers to 0.001, no ids, nothing empty. */
function settled(v) {
  if (typeof v === 'number') return Math.round(v * 1000) / 1000 + 0;
  if (Array.isArray(v)) return v.map(settled);
  if (!v || typeof v !== 'object') return v;
  const out = {};
  for (const k of Object.keys(v).sort()) if (!PRINT_SKIP.has(k) && v[k] !== undefined && v[k] !== null && v[k] !== '') out[k] = settled(v[k]);
  return out;
}
/**
 * What is drawn in a packed view (packViews), as a short hash: FNV-1a, 64 bits. The items count in their drawing order; the
 * notes and pens (always on top, or one per category) in a settled order. The view's name and what insert leaves out do not count.
 */
export function fingerprint(pack) {
  const sorted = (list) => (list || []).map((x) => JSON.stringify(settled(x))).sort();
  const text = JSON.stringify([settled(pack?.scale || DEFAULT_SCALE), (pack?.items || []).map((x) => settled(x)), sorted(pack?.annos), sorted(pack?.pens)]);
  let h = 0xcbf29ce484222325n;
  for (const b of new TextEncoder().encode(text)) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n);
  return h.toString(16).padStart(16, '0');
}
/** The views that came from a file, each with the fingerprint of what it holds now. */
export function reusedViews(w) {
  const views = readDraftingViews(w).filter((v) => v.src);
  const packs = packViews(w, views.map((v) => v.id));
  return views.map((v, i) => ({ ...v, now: fingerprint(packs[i]) }));
}
/**
 * Each reused view against the views of one file (their packs). Views from a file of this name are compared; when none has
 * this name (the file was renamed), all are. A view is found by its name there, then by what it draws (renamed in the file).
 */
export function compareWithFile(reused, packs, fileName = '') {
  const file = cleanFile(fileName), named = reused.filter((v) => v.src.file === file);
  const list = named.length ? named : reused;
  const there = (packs || []).map((p) => ({ pack: p, name: oneLine(p.name), print: fingerprint(p) }));
  const taken = new Set(list.map((v) => v.src.view.toLowerCase()));
  return list.map((v) => {
    const want = v.src.view.toLowerCase();
    let hit = there.find((x) => x.name === v.src.view) || there.find((x) => x.name.toLowerCase() === want), renamed = '';
    if (!hit) {   // not a view another entry knows by name
      hit = there.find((x) => !taken.has(x.name.toLowerCase()) && (x.print === v.src.print || x.print === v.now));
      if (hit) renamed = hit.name;
    }
    const base = { id: v.id, name: v.name, view: v.src.view, renamed, pack: hit?.pack || null };
    if (!hit) return { ...base, state: 'gone' };
    const fileChanged = hit.print !== v.src.print, hereChanged = v.now !== v.src.print;
    const state = v.now === hit.print ? 'same' : fileChanged && hereChanged ? 'both-changed' : fileChanged ? 'file-changed' : hereChanged ? 'here-changed' : 'same';
    return { ...base, state };
  });
}
/** Replace what reused views hold with the file's (list of { id, pack }): one undo step; id, name and places on sheets stay. */
export function updateFromFile(list, { file = '', on = '' } = {}) {
  const todo = (list || []).map((x) => ({ id: x.id, pack: JSON.parse(JSON.stringify(x.pack || null)) }));
  return op((w) => {
    if (!todo.length) refuse('model.err.dv.nothing');
    const views = readDraftingViews(w), done = [];
    for (const { id, pack } of todo) {
      const have = views.find((x) => x.id === id);
      if (!have || !have.src || !pack) refuse('model.err.dv.gone');
      const key = draftingKey(id), pens = readViewPens(w).get(key) || [];
      removeDraftingInViews(w, new Set([key]));
      const annos = annosIn(w, new Set([key])).map((a) => a.id);
      if (annos.length) w.dropProduct(annos);
      const v = { ...have, scale: cleanScale(pack.scale) || have.scale };
      fill(w, v, pack, true);
      // pens for single elements are this view's own; the ones by category come from the file
      if (pens.length || pack.pens?.length) setPensIn(w, key, [...pens.filter((o) => o.scope?.by !== 'category'), ...(pack.pens || [])]);
      write(w, { ...v, src: cleanSrc({ file: file || have.src.file, view: pack.name, on, print: fingerprint(pack) }) || have.src });
      done.push({ id, name: v.name });
    }
    return { id: project(w), ids: [], views: done };
  });
}

// ------------------------------------------------------------------------------------------------ MW.1290: the checks
const STATES = ['same', 'file-changed', 'here-changed', 'both-changed', 'gone'];
export function readChecks(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, DV_PSET), list = json(ps?.checks);
  return (Array.isArray(list) ? list : []).filter((c) => c && c.file).map((c) => ({ on: cleanDay(c.on), file: cleanFile(c.file), counts: Object.fromEntries(STATES.map((s) => [s, Number(c.counts?.[s]) || 0])) })).slice(-MAX_CHECKS);
}
/** Note a check on the project; a view found under a new name in the file is looked for under that name from now on. */
export function recordCheck({ on = '', file = '', results = [] } = {}) {
  const renamed = results.filter((r) => r.renamed).map((r) => [r.id, r.renamed]);
  const entry = { on: cleanDay(on), file: cleanFile(file), counts: Object.fromEntries(STATES.map((s) => [s, results.filter((r) => r.state === s).length])) };
  return op((w) => {
    const views = readDraftingViews(w);
    for (const [id, name] of renamed) { const v = views.find((x) => x.id === id); if (v?.src) write(w, { ...v, src: { ...v.src, view: oneLine(name) } }); }
    w.upsertPset(project(w), DV_PSET, [['checks', 'IFCTEXT', JSON.stringify([...readChecks(w), entry].slice(-MAX_CHECKS))]]);
    return { id: project(w), ids: [] };
  });
}
