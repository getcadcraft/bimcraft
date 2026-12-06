/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: errors carry a `code`; sitelink-bim-ui.js words them through t() */
/**
 * sitelink-bim.js — BimCraft's side of the site link to CivilCraft (0.13 FX.720, lane site-link). No DOM: tools/bimcraft-test/sitelink-test.mjs runs it in Node.
 * The package, book and store are cc-sitelink's (./sitelink.js, a copy of lib/sitelink/index.js written only by tools/sitelink/sync.mjs).
 *
 *   frameOf(pkg, meta) → { unitMm, shift: [dx, dy, dz] mm }          where a package's 0,0,0 sits in the model, against the link's own origin
 *   groundSpec(obj, pkg, meta) → { points, faces, datum, offset, unit }   the ground as res-terrain.js wants it (model mm)
 *   applyPackageOp(pkg, meta, opts?) → op                            ONE undo step: the ground placed or replaced (replaceTerrainSurface, lane A), the link psets written
 *   readLink(w) → { meta, rows } | null                              the link a saved model remembers (CadCraft_SiteLink on the site, CadCraft_SiteLinked on elements)
 *   writeLinkOp(meta, rows) → op                                     the psets again (Auto switched, rows changed)
 *
 * meta = { link, rev, from, auto, units, origin: { x, y, z } } — origin is the link's: the first package's, never moved, so later packages sit in the same place.
 * IFC: pset CadCraft_SiteLink on the IfcSite = Link, Rev, From, Auto (as the spec says) + Units, OriginX, OriginY, OriginZ so a reopened file knows its origin.
 */
import * as SL from './sitelink.js';
import { op } from './model-ops.js';
import { ModelWriter } from './model-write.js';
import { ids, val } from './ifc-util.js';
import { writers as SITE_WRITERS, removeLocals } from './site-objects.js';
import { placeTerrain, replaceTerrainSurface, readTerrain, loadTin, TERRAIN_PSET } from './res-terrain.js';

export const UNIT_MM = { m: 1000, ft: 304.8 };
const LINKED_CLASSES = ['IFCGEOGRAPHICELEMENT', 'IFCWALL', 'IFCWALLSTANDARDCASE', 'IFCCIVILELEMENT', 'IFCSLAB', 'IFCANNOTATION', 'IFCRAILING', 'IFCBUILDINGELEMENTPROXY'];
const siteOf = (w) => { try { return ids(w.api, w.mid, 'IFCSITE')[0] ?? null; } catch { return null; } };
const mergeJournals = (a, b) => {
  if (!a) return b; if (!b) return a;
  const before = new Map(a.before);
  for (const [k, v] of b.before) if (!before.has(k) && !a.created.includes(k)) before.set(k, v);
  return { ...b, created: [...a.created, ...b.created], before };
};
const pad = (v) => (Number.isFinite(v) ? v : 0);

export function frameOf(pkg, meta) {
  const unitMm = UNIT_MM[pkg.units];
  const o = meta.origin || pkg.origin;
  return { unitMm, shift: [(pkg.origin.x - o.x) * unitMm, (pkg.origin.y - o.y) * unitMm, (pkg.origin.z - o.z) * unitMm] };
}

/** A ground object → { points: [{x,y,z}] model mm, faces, datum (the link origin's level, package units), offset [mm, mm], unit }. */
export function groundSpec(obj, pkg, meta) {
  const { pos, idx } = SL.decodeMesh(obj.data);
  const F = frameOf(pkg, meta), n = pos.length / 3, points = new Array(n);
  for (let i = 0; i < n; i++) points[i] = { x: pos[i * 3] * F.unitMm + F.shift[0], y: pos[i * 3 + 1] * F.unitMm + F.shift[1], z: pos[i * 3 + 2] * F.unitMm + F.shift[2] };
  const faces = new Array(idx.length / 3);
  for (let i = 0; i < faces.length; i++) faces[i] = [idx[i * 3], idx[i * 3 + 1], idx[i * 3 + 2]];
  const o = meta.origin || pkg.origin;
  return { points, faces, datum: o.z, offset: [o.x * F.unitMm, o.y * F.unitMm], unit: pkg.units };
}

// ---------------------------------------------------------------- the link in the IFC
const T = { text: 'IFCLABEL', num: 'IFCREAL', int: 'IFCINTEGER' };
function siteRows(meta) {
  const o = meta.origin || { x: 0, y: 0, z: 0 };
  return [['Link', T.text, meta.link], ['Rev', T.int, meta.rev | 0], ['From', T.text, meta.from || ''], ['Auto', T.text, meta.auto ? 'true' : 'false'], ['Units', T.text, meta.units || 'm'],
    ['OriginX', T.num, o.x], ['OriginY', T.num, o.y], ['OriginZ', T.num, o.z]];
}
const elemRows = (r, link) => [['Link', T.text, link], ['ObjectId', T.text, r.id], ['Hash', T.text, r.hash || ''], ['Owner', T.text, r.owner], ['Rev', T.int, r.rev | 0],
  // what a reopened file must still know: the change waiting for the owner, the changes the owner's version replaced (Restore), the owner's refusal
  ['Pending', 'IFCTEXT', r.state === 'changed-here' && r.pending?.change ? JSON.stringify(r.pending.change) : ''], ['Lost', 'IFCTEXT', r.lost?.length ? JSON.stringify(r.lost) : ''], ['Problem', T.text, r.state === 'conflict' ? String(r.pending?.problem || '') : '']];

/** Write the link psets: the site's, and each row's element (`local` = its GlobalId). */
function writeLink(w, meta, rows) {
  const site = siteOf(w);
  if (site != null) w.upsertPset(site, SL.PSET, siteRows(meta));
  for (const r of rows) {
    if (!r.local) continue;
    const id = w.productByGuid(r.local);
    if (id != null) w.upsertPset(id, SL.LINKED_PSET, elemRows(r, meta.link));
  }
}
export function writeLinkOp(meta, rows) { return op((w) => { writeLink(w, meta, rows); return { id: null, ids: [] }; }); }

/** The link a saved model remembers → { meta, rows } | null. */
export function readLink(w) {
  const site = siteOf(w);
  const ps = site != null ? w.readPset(site, SL.PSET) : null;
  if (!ps || !SL.isLinkId(String(ps.Link))) return null;
  const meta = { link: String(ps.Link), rev: Number(ps.Rev) || 0, from: String(ps.From || ''), auto: ps.Auto === 'true' || ps.Auto === true, units: ps.Units === 'ft' ? 'ft' : 'm', origin: { x: Number(ps.OriginX) || 0, y: Number(ps.OriginY) || 0, z: Number(ps.OriginZ) || 0 } };
  const rows = [];
  for (const c of LINKED_CLASSES) {
    let list = [];
    try { list = ids(w.api, w.mid, c); } catch { continue; }
    for (const id of list) {
      const p = w.readPset(id, SL.LINKED_PSET);
      if (!p || p.Link !== meta.link || !SL.isObjectId(String(p.ObjectId))) continue;
      const oid = String(p.ObjectId);
      const keep = (txt) => { try { const v = JSON.parse(String(txt || '')); return v; } catch { return null; } };
      const pend = keep(p.Pending), lostL = keep(p.Lost), problem = String(p.Problem || '');
      const clean = (c) => { try { return SL.readChange(c); } catch { return null; } };
      const change = pend && clean(pend), lost = (Array.isArray(lostL) ? lostL : []).map(clean).filter(Boolean);
      rows.push({ id: oid, kind: oid.split(':')[0], owner: String(p.Owner || SL.OWNER_OF[oid.split(':')[0]]), hash: String(p.Hash || ''), rev: Number(p.Rev) || 0, local: val(w.api.GetLine(w.mid, id, false).GlobalId),
        state: problem ? 'conflict' : change ? 'changed-here' : 'linked', pending: problem ? { problem } : change ? { hash: String(p.Hash || ''), rev: Number(p.Rev) || 0, kind: 'change-request', change } : null, lost });
    }
  }
  return { meta, rows };
}
export const readLinkOf = (ed) => readLink(new ModelWriter(ed.W, ed.api, ed.mid));

// ---------------------------------------------------------------- applying a package
/**
 * One undo step for the whole package. Ground: placeTerrain when the model has none, else replaceTerrainSurface (pads, paving and regions stay).
 * Other kinds go through `opts.writers[kind](pkg, obj, meta) → op` (site-objects.js). `opts.only` limits the objects (ids) when the person updates part of it.
 * Returns the op; after it ran, `op.result` is not set: ask readLinkOf(ed) for the local ids, or use `opts.onApplied(ed, r)`.
 */
export function applyPackageOp(pkg, meta, { writers = SITE_WRITERS, only = null, onApplied = null, detail = null, rows = null, bookRows = null } = {}) {   // rows: Map object id -> the GlobalId its element has (the book's `local`)
  const objs = pkg.objects.filter((o) => !only || only.includes(o.id));
  return (ed) => {
    let r = null;
    const add = (o) => { const r2 = o(ed); r = r ? { ...r2, id: r2.id ?? r.id, ids: [...(r.ids || []), ...(r2.ids || [])], made: new Map([...(r.made || []), ...(r2.made || [])]), journal: mergeJournals(r.journal, r2.journal) } : r2; };
    const probe = new ModelWriter(ed.W, ed.api, ed.mid);
    const local = new Map();
    for (const o of objs) {
      if (o.kind === 'ground') {
        const spec = groundSpec(o, pkg, meta), trn = readTerrain(probe);
        if (trn) { add(replaceTerrainSurface(trn.guid, { points: spec.points, faces: spec.faces, datum: spec.datum, offset: spec.offset, unit: spec.unit, source: 'sitelink', ...(detail ? { detail } : {}) })); local.set(o.id, trn.guid); }
        else {
          const guid = SL_GUID(probe);
          add(placeTerrain({ source: 'sitelink', points: spec.points, faces: spec.faces, datum: spec.datum, offset: spec.offset, unit: spec.unit, interval: pkg.units === 'm' ? 500 : 304.8, guid }));
          local.set(o.id, guid);
        }
      } else if (writers[o.kind]) {
        const r2 = writers[o.kind](pkg, o, meta, rows?.get(o.id) || null)(ed);
        add(() => r2);
        const g = r2.made ? [...r2.made.keys()][0] : null;
        if (g) local.set(o.id, g);
      }
    }
    // objects the sender owns that its package no longer has: their elements go (the ground stays)
    if (rows && !only) {
      const gone = [...rows].filter(([id, g]) => g && id !== 'ground' && !pkg.objects.some((o) => o.id === id) && (SL.OWNER_OF[id.split(':')[0]] === pkg.from)).map(([, g]) => g);
      if (gone.length) add(removeLocals(gone));
    }
    // the removed objects are deleted by the caller's writers (kinds with a writer only); then the psets
    const linkRows = objs.map((o) => ({ id: o.id, kind: o.kind, owner: o.owner, hash: o.hash, rev: pkg.rev, local: local.get(o.id) || null, lost: bookRows?.get(o.id)?.lost || [] }));
    const merged = { ...meta, rev: Math.max(meta.rev || 0, pkg.rev || 0), from: pkg.from };
    add(op((w) => {
      const site = siteOf(w);
      if (site != null) w.upsertPset(site, SL.PSET, siteRows(merged));
      const trn = readTerrain(w);
      for (const row of linkRows) {
        const id = row.kind === 'ground' ? trn?.id : (row.local ? w.productByGuid(row.local) : null);
        if (id != null) w.upsertPset(id, SL.LINKED_PSET, elemRows(row, meta.link));
      }
      return { id: null, ids: [] };
    }));
    r.local = local;
    if (onApplied) onApplied(ed, r);
    return r;
  };
}
const SL_GUID = (w) => val(w.guid());
export { loadTin, TERRAIN_PSET };
