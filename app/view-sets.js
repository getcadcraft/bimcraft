/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-sets.js — named tile arrangements ("view sets") of Tile Views (MW.643). No DOM: tools/bimcraft-test/view-sets-test.mjs runs it in Node.
 *
 * A set is { id, name, n (2 to 4), active, openWith: ''|'sheet'|'3d'|'plan'|'section', tiles: [tile] }. A tile is { kind, ref, cam? }:
 *   kind '3d' (no ref) · 'plan' / 'rcp' (ref = the level's GlobalId) · 'elevation' / 'section' (ref = the view key) · 'sheet' (ref = the sheet id)
 *   · 'empty'. cam: the zoom kept with it (3D: pos, target; plan: cx, cy, scale).
 * Kept on the project in the property set CadCraft_ViewSets, one IfcText per set ("set-<n>": JSON), beside the saved views.
 * Other programs and older BimCraft ignore the set; a file with no sets opens with none. At most 50 sets, a name of 1 to 60 characters.
 *
 *   readViewSets(w) → [set]   cleanSets(raw) → [set] (untrusted input)   resolveSet(set, has(kind, ref)) → { set, skipped }
 *   saveViewSet({ name, n, active, tiles }) (a set of the same name is replaced) · renameViewSet(id, name) · deleteViewSet(id) ·
 *   setOpenWith(id, ''|'sheet'|'3d'|'plan'|'section') (one set for each) → op (one undo step)     Errors: model.err.vset.name, .max, .gone
 *
 * MW.1100, the ready-made sets that follow the view: READY_SETS (four, never written to the file; their tiles name roles: ref '@opened' = the view just
 * opened, '@level' = the plan of the level it belongs to) · fillReady(set, opened, ctx) → a set with real refs · followFor(kind, sets, on) → the set to bring up
 * when a view of that kind is opened · readFollow(w) → bool · setFollow(on) → op. The switch is one more entry, 'follow', in CadCraft_ViewSets (not a set).
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';

export const SETS_PSET = 'CadCraft_ViewSets';
export const MAX_SETS = 50, MAX_NAME = 60;
export const KINDS = ['3d', 'plan', 'rcp', 'elevation', 'section', 'sheet', 'empty'];
export const OPEN_WITH = ['', 'sheet', '3d', 'plan', 'section'];   // 'plan': a plan or ceiling plan; 'section': a section or an elevation
export const FOLLOW_KEY = 'follow';
/** The four ready-made sets, by the kind of view opened. Tiles name roles; fillReady gives them real views. At most one 3D tile each. */
export const READY_SETS = [
  { id: 'ready-plan', nameKey: 'tiles.vs.ready.plan', n: 2, active: 0, openWith: 'plan', tiles: [{ kind: 'plan', ref: '@opened' }, { kind: '3d', ref: '' }] },
  { id: 'ready-section', nameKey: 'tiles.vs.ready.section', n: 3, active: 0, openWith: 'section', tiles: [{ kind: 'section', ref: '@opened' }, { kind: 'plan', ref: '@level' }, { kind: '3d', ref: '' }] },
  { id: 'ready-sheet', nameKey: 'tiles.vs.ready.sheet', n: 2, active: 0, openWith: 'sheet', tiles: [{ kind: 'sheet', ref: '@opened' }, { kind: '3d', ref: '' }] },
  { id: 'ready-3d', nameKey: 'tiles.vs.ready.3d', n: 2, active: 0, openWith: '3d', tiles: [{ kind: '3d', ref: '' }, { kind: 'plan', ref: '@level' }] },
];
/** Which openWith value a view of this kind brings up. */
export const openWithOf = (kind) => (kind === 'plan' || kind === 'rcp' ? 'plan' : kind === 'section' || kind === 'elevation' ? 'section' : kind === 'sheet' ? 'sheet' : kind === '3d' ? '3d' : '');
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const json = (s) => { try { const v = JSON.parse(s || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
export const cleanSetName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
const num = (id) => Number(/(\d+)$/.exec(id)?.[1] || 0);
const fin = (v) => Number.isFinite(v);
const vec = (v) => Array.isArray(v) && v.length === 3 && v.every(fin);

function cleanCam(kind, c) {
  if (!c || typeof c !== 'object') return null;
  if (kind === '3d') return vec(c.pos) && vec(c.target) ? { pos: c.pos.slice(), target: c.target.slice() } : null;
  return (kind === 'plan' || kind === 'rcp') && fin(c.cx) && fin(c.cy) && c.scale > 0 && fin(c.scale) ? { cx: c.cx, cy: c.cy, scale: c.scale } : null;
}

export function cleanTile(t) {
  let kind = KINDS.includes(t?.kind) ? t.kind : 'empty';
  const ref = typeof t?.ref === 'string' ? t.ref.slice(0, 80) : '';
  if (kind !== '3d' && kind !== 'empty' && !ref) kind = 'empty';
  const out = { kind, ref: kind === '3d' || kind === 'empty' ? '' : ref };
  const cam = cleanCam(kind, t?.cam);
  if (cam) out.cam = cam;
  return out;
}

/** The tiles of one set: exactly n of them, at most one 3D tile (a second one is emptied). */
export function cleanTiles(list, n) {
  let three = false;
  return Array.from({ length: n }, (_, i) => {
    const t = cleanTile(Array.isArray(list) ? list[i] : null);
    if (t.kind === '3d') { if (three) return { kind: 'empty', ref: '' }; three = true; }
    return t;
  });
}

export function cleanSets(raw) {
  const out = [], seen = new Set(), used = new Set();
  for (const s of Array.isArray(raw) ? raw : []) {
    const id = String(s?.id ?? ''), name = cleanSetName(s?.name);
    if (!/^set-\d+$/.test(id) || seen.has(id) || !name) continue;
    seen.add(id);
    const n = [2, 3, 4].includes(s.n) ? s.n : 2;
    let openWith = OPEN_WITH.includes(s.openWith) ? s.openWith : '';
    if (openWith && used.has(openWith)) openWith = '';
    used.add(openWith);
    out.push({ id, name, n, active: Number.isInteger(s.active) && s.active >= 0 && s.active < n ? s.active : 0, openWith, tiles: cleanTiles(s.tiles, n) });
    if (out.length >= MAX_SETS) break;
  }
  return out.sort((a, b) => num(a.id) - num(b.id));
}

/**
 * A ready set with real views. opened = { kind, ref } (the view just opened, or null); ctx = { level (GlobalId of the level in use), levelOf(opened) → GlobalId | null
 * (the level a section's line was drawn on, when the record says so), name(key) → words }. A role with nothing to fill becomes an empty tile.
 */
export function fillReady(set, opened, ctx = {}) {
  const level = ctx.level || '';
  const tiles = set.tiles.map((t) => {
    if (t.ref === '@opened') return opened?.ref ? { kind: opened.kind, ref: opened.ref } : { kind: 'empty', ref: '' };
    if (t.ref === '@level') {
      const g = (opened && ctx.levelOf?.(opened)) || level;
      return g ? { kind: 'plan', ref: g } : { kind: 'empty', ref: '' };
    }
    return { ...t };
  });
  const at = set.tiles.findIndex((t) => t.ref === '@opened');
  const name = set.nameKey ? (ctx.name ? ctx.name(set.nameKey) : set.nameKey) : set.name;
  return { id: set.id, name, n: set.n, active: at >= 0 ? at : 0, openWith: set.openWith, ready: true, tiles: cleanTiles(tiles, set.n) };
}
/**
 * The set to bring up when a view of `kind` ('plan' | 'rcp' | 'section' | 'elevation' | 'sheet' | '3d') is opened: a set of the person's own marked for it,
 * else (Follow the view on) the ready one; else null. An own set is returned as it is; a ready one as the READY_SETS entry (give it to fillReady).
 */
export function followFor(kind, sets, on) {
  const ow = openWithOf(kind);
  if (!ow) return null;
  const own = (sets || []).find((s) => s.openWith === ow);
  return own || (on ? READY_SETS.find((r) => r.openWith === ow) : null) || null;
}

export function readViewSets(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, SETS_PSET), raw = [];
  for (const [id, v] of Object.entries(ps || {})) { const c = json(v); if (c) raw.push({ ...c, id }); }
  return cleanSets(raw);
}

/** A tile naming a view that is not in the model any more becomes empty; skipped = how many. has(kind, ref) → true when it is there. */
export function resolveSet(set, has) {
  let skipped = 0;
  const tiles = set.tiles.map((t) => {
    if (t.kind === '3d' || t.kind === 'empty' || has(t.kind, t.ref)) return { ...t };
    skipped++;
    return { kind: 'empty', ref: '' };
  });
  return { set: { ...set, tiles }, skipped };
}

const write = (w, id, set) => w.upsertPset(project(w), SETS_PSET, [[id, 'IFCTEXT', set ? JSON.stringify({ name: set.name, n: set.n, active: set.active, openWith: set.openWith, tiles: set.tiles }) : '']]);
const must = (w, id) => readViewSets(w).find((x) => x.id === id) || refuse('model.err.vset.gone');

export function saveViewSet(spec) {
  const S = JSON.parse(JSON.stringify(spec));
  let fixed = null;
  return op((w) => {
    const name = cleanSetName(S.name);
    if (!name) refuse('model.err.vset.name');
    const list = readViewSets(w), had = list.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!fixed) {
      if (had) fixed = had.id;
      else {
        if (list.length >= MAX_SETS) refuse('model.err.vset.max');
        const ps = w.readPset(project(w), SETS_PSET) || {};
        let n = 1; while (ps['set-' + n]) n++;
        fixed = 'set-' + n;
      }
    }
    const n = [2, 3, 4].includes(S.n) ? S.n : 2;
    write(w, fixed, { name, n, active: S.active >= 0 && S.active < n ? S.active : 0, openWith: had?.openWith || '', tiles: cleanTiles(S.tiles, n) });
    return { id: project(w), ids: [], set: fixed };
  });
}
export function renameViewSet(id, name) {
  return op((w) => {
    const s = must(w, id), nm = cleanSetName(name);
    if (!nm || readViewSets(w).some((x) => x.id !== id && x.name.toLowerCase() === nm.toLowerCase())) refuse('model.err.vset.name');
    write(w, id, { ...s, name: nm });
    return { id: project(w), ids: [] };
  });
}
export function deleteViewSet(id) {
  return op((w) => { must(w, id); write(w, id, null); return { id: null, ids: [] }; });
}
/** Follow the view: on or off, kept as the entry 'follow' of the property set; an older file has none (off). */
export function readFollow(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, SETS_PSET);
  return String(ps?.[FOLLOW_KEY] ?? '') === '1';
}
export function setFollow(on) {
  return op((w) => { w.upsertPset(project(w), SETS_PSET, [[FOLLOW_KEY, 'IFCTEXT', on ? '1' : '']]); return { id: project(w), ids: [] }; });
}
export function setOpenWith(id, openWith) {
  return op((w) => {
    const s = must(w, id), v = OPEN_WITH.includes(openWith) ? openWith : '';
    if (v) for (const o of readViewSets(w)) if (o.id !== id && o.openWith === v) write(w, o.id, { ...o, openWith: '' });
    write(w, id, { ...s, openWith: v });
    return { id: project(w), ids: [] };
  });
}
