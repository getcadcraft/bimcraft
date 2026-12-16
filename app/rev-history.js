/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — DOM-free: it returns codes and data; every word a person reads comes from the page (t()). */
/**
 * rev-history.js — the saved revisions of the open file and dated milestones (0.15). No DOM: bin/test-bimcraft.mjs --compare.
 * Revisions are the copies the Documents panel keeps (.ccvault/revs/<id>/<sha256>). Milestones are one small file of our own,
 * .ccvault/milestones.json; a build that does not know it leaves it alone, and a folder backup carries it with .ccvault.
 *
 *   { format: 'cc-milestones-1', items: [{ id, name, date, at, by, open: Pin, links: [Pin + { linkId, mode, m, look }], left: [name] }] }
 *     Pin = { file (vault file id), path, rev, sha }
 *
 * Everything read from the folder is untrusted: sizes are capped, ids and hashes are checked, a revision's bytes must hash to
 * their own name, and a milestone file that does not read is never written over.
 */
import { PATHS, sha256Hex } from './vault/vault.js';
import { compareModels } from './ifc-compare.js';

export const FILE = '.ccvault/milestones.json';
export const FORMAT = 'cc-milestones-1';
export const LIMITS = { bytes: 2 * 1024 * 1024, items: 500, links: 62, revBytes: 1024 * 1024 * 1024, history: 40 };
const ID_RE = /^f[a-z2-7]{12}$/, SHA_RE = /^[0-9a-f]{64}$/;
const text = (v, n = 200) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const lower = (s) => String(s || '').toLowerCase();
export const baseName = (p) => String(p || '').split(/[\\/]/).pop();
const dirName = (p) => String(p || '').split('/').slice(0, -1).join('/');

/** A file record's revisions for a list: one per revision name (the last one kept under it), in the order they were made. */
export function revList(rec) {
  const by = new Map();
  for (const r of rec?.revs || []) if (r && typeof r.rev === 'string' && SHA_RE.test(r.sha)) by.set(r.rev, { rev: r.rev, sha: r.sha, size: r.size, at: r.at, by: r.by, note: r.note || '' });
  return [...by.values()];
}

/** The revisions whose bytes differ from the one before (approving a file adds a letter, not a change), newest `cap` of them. */
export function changingRevs(rec, cap = LIMITS.history) {
  const out = [];
  for (const r of revList(rec)) if (!out.length || out[out.length - 1].sha !== r.sha) out.push(r);
  return { list: out.slice(-cap), dropped: Math.max(0, out.length - cap) };
}

/** One revision's bytes, or null: the copy is missing, too big, or not the bytes its name says. */
export async function readRevision(fsx, id, sha) {
  if (!ID_RE.test(id) || !SHA_RE.test(sha)) return null;
  const path = PATHS.revs + '/' + id + '/' + sha;
  const st = await fsx.stat?.(path);
  if (st && st.size > LIMITS.revBytes) return null;
  const b = await fsx.read(path);
  if (!b || b.length > LIMITS.revBytes || (await sha256Hex(b)) !== sha) return null;
  return b;
}

const cleanPin = (p) => (p && ID_RE.test(p.file) && SHA_RE.test(p.sha) && typeof p.path === 'string' && p.path ? { file: p.file, path: p.path.slice(0, 1000), rev: text(p.rev, 16), sha: p.sha } : null);
const cleanLinkPin = (l) => {
  const p = cleanPin(l);
  if (!p || !/^link-\d{1,6}$/.test(l.linkId) || !Array.isArray(l.m) || l.m.length !== 16 || !l.m.every(Number.isFinite)) return null;
  return { ...p, linkId: l.linkId, mode: ['file', 'map', 'points'].includes(l.mode) ? l.mode : 'file', m: l.m.slice(), look: l.look && typeof l.look === 'object' ? l.look : null };
};
function cleanItem(x) {
  const open = cleanPin(x?.open), name = text(x?.name, 120);
  if (!open || !name || !/^[a-z0-9]{8,32}$/.test(x.id)) return null;
  return { id: x.id, name, date: /^\d{4}-\d{2}-\d{2}$/.test(x.date) ? x.date : '', at: text(x.at, 40), by: text(x.by, 80), open,
    links: (Array.isArray(x.links) ? x.links : []).slice(0, LIMITS.links).map(cleanLinkPin).filter(Boolean),
    left: (Array.isArray(x.left) ? x.left : []).slice(0, LIMITS.links).map((n) => text(n)).filter(Boolean) };
}

/** → { ok, raw (every item as it lies in the file, kept when one is added), items (the readable ones) } | { ok: false, code: 'damaged' | 'too_big' } */
export async function readMilestones(fsx) {
  const st = await fsx.stat?.(FILE);
  if (st && st.size > LIMITS.bytes) return { ok: false, code: 'too_big' };
  const b = await fsx.read(FILE);
  if (!b) return { ok: true, raw: [], items: [] };
  if (b.length > LIMITS.bytes) return { ok: false, code: 'too_big' };
  let j;
  try { j = JSON.parse(new TextDecoder().decode(b)); } catch { return { ok: false, code: 'damaged' }; }
  if (!j || j.format !== FORMAT || !Array.isArray(j.items)) return { ok: false, code: 'damaged' };
  return { ok: true, raw: j.items, items: j.items.slice(0, LIMITS.items).map(cleanItem).filter(Boolean) };
}

/** Add one milestone, under the vault's own short lock. → { ok, item } | { ok: false, code } */
export async function saveMilestone(vault, entry) {
  if (!vault.ctx.user) return { ok: false, code: 'no_user' };
  try { await vault.lockMutex(); } catch (e) { if (e.code === 'busy') return { ok: false, code: 'busy' }; throw e; }
  try {
    const cur = await readMilestones(vault.fs);
    if (!cur.ok) return cur;
    if (cur.raw.length >= LIMITS.items) return { ok: false, code: 'too_many' };
    const id = [...vault.ctx.randomBytes(8)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const item = cleanItem({ ...entry, id, by: vault.ctx.user, at: new Date(vault.ctx.now()).toISOString() });
    if (!item) return { ok: false, code: 'bad' };
    const bytes = new TextEncoder().encode(JSON.stringify({ format: FORMAT, items: [...cur.raw, item] }));
    if (bytes.length > LIMITS.bytes) return { ok: false, code: 'too_big' };
    await vault.fs.write(FILE, bytes);
    return { ok: true, item };
  } finally { await vault.unlockMutex(); }
}

/**
 * The project file a linked model is, or null (not under Documents). By name, the host's own folder first; when the linked
 * file is loaded, its bytes must be the folder's file or one of its revisions, so another file of the same name is not taken.
 */
export async function matchLink(fsx, files, hostPath, link, loaded = null) {
  const want = lower(baseName(link.location) || link.name);
  let c = files.filter((f) => lower(baseName(f.path)) === want && f.kind === 'ifc');
  if (loaded) {
    const sha = await sha256Hex(loaded), hit = [];
    for (const f of c) {
      if (f.revs.some((r) => r.sha === sha)) { hit.push(f); continue; }
      const b = await fsx.read(f.path);
      if (b && (await sha256Hex(b)) === sha) hit.push(f);
    }
    c = hit;
  }
  const near = c.filter((f) => lower(dirName(f.path)) === lower(dirName(hostPath)));
  if (near.length === 1) return near[0];
  return c.length === 1 ? c[0] : null;
}

/** An element's triangles in the scene's coordinates, to draw as a ghost: [x, y, z] × 3 per triangle. */
export function elementTriangles(model, matrix, key) {
  const M = matrix, out = [];
  for (const b of model.batches) {
    const E = b.elems, P = b.positions, I = b.indices;
    for (let r = 0; r < E.ids.length; r++) {
      if (E.ids[r] !== key) continue;
      for (let t = E.t0[r] * 3, end = (E.t0[r] + E.tn[r]) * 3; t < end; t++) {
        const v = I[t] * 3, x = P[v], y = P[v + 1], z = P[v + 2];
        if (M) out.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]);
        else out.push(x, y, z);
      }
    }
  }
  return new Float32Array(out);
}

/** The element id with this GlobalId in a side's property index, or undefined. */
export function idOfGuid(ix, guid) {
  for (const [id, g] of ix.values('guid')) if (g === guid) return id;
  return undefined;
}

/**
 * What happened to one element between two versions. a may be null (the first version looked at). Both are sides as
 * compareModels takes them. → null (nothing to list) | { kind: 'first' | 'added' | 'changed' | 'removed', change }
 */
export function historyStep(a, b, guid) {
  const inB = idOfGuid(b.ix, guid) !== undefined;
  if (!a) return inB ? { kind: 'first', change: null } : null;
  const r = compareModels(a, b, { only: new Set([guid]) });
  if (r.added.length) return { kind: 'added', change: null };
  if (r.removed.length) return { kind: 'removed', change: null };
  return r.changed.length ? { kind: 'changed', change: r.changed[0] } : null;
}
