/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — DOM-free library: it returns codes and names; every word a person reads comes from the app (t()). */
/**
 * vault-autobackup.js — a project folder backed up by itself into a second folder, keeping dated copies (0.16). DOM-free; works on
 * any VaultFs (vault-fs.js). The zip is vault-backup.js's, so "Restore a backup" reads it.
 *
 *   clean(settings) → { on, every: 15|60|1440 (minutes), keep: 3..100, last: { at, checked, fingerprint, name } | null, made: [names] }
 *   due(settings, now, minuteMs)     → true when a turn is due
 *   scanProject(fsx)                 → { fingerprint: string | null, files: { path: 'size:mtime' } }   names, sizes and dates only; no file
 *                                      is read. The history's log counts in the fingerprint, not in `files`. null = the folder kind gives no
 *                                      dates, so a change cannot be ruled out.
 *   changedCount(before, after)      → how many files were added, removed or changed
 *   backupName(project, date, taken) → '<project> 2026-12-22 1432.zip' (' (2)' … when that name is taken)
 *   isOurs(name, project)            → only a name backupName can make for this project
 *   thin(names, keep)                → the names to remove, oldest first
 *   listBackups(backupFs, project)   → [{ name, at, size }] newest first
 *   runOnce(fsx, backupFs, settings, { project, now, inside, minuteMs, limits })
 *       → { ok: true, wrote: true, name, removed: [name], settings, scan }
 *       → { ok: false, code: 'no_access'|'inside'|'gone'|'unchanged'|'taken'|'too_big'|'too_many'|'bad_name'|'read'|'write'|'full', path?, settings, scan? }
 *     `settings` is what to keep for the next turn. Only names this feature wrote (settings.made) and that isOurs accepts are ever removed.
 */
import { VAULT_DIR } from './vault-fs.js';
import { makeBackup, LIMITS } from './vault-backup.js';
import { listFolder } from './vault-list.js';
import { sha256Hex } from './vault.js';

export const EVERY = [15, 60, 1440];
export const KEEP = { min: 3, max: 100, start: 10 };
const two = (n) => String(n).padStart(2, '0');

export function clean(s) {
  const keep = Math.round(Number(s?.keep));
  return {
    on: !!s?.on,
    every: EVERY.includes(Number(s?.every)) ? Number(s.every) : 60,
    keep: Number.isFinite(keep) && s?.keep !== '' && s?.keep !== null ? Math.min(KEEP.max, Math.max(KEEP.min, keep)) : KEEP.start,
    last: s?.last && Number.isFinite(s.last.at) ? { at: s.last.at, checked: Number.isFinite(s.last.checked) ? s.last.checked : s.last.at, fingerprint: s.last.fingerprint || null, name: String(s.last.name || '') } : null,
    tried: Number.isFinite(s?.tried) ? s.tried : 0,
    made: Array.isArray(s?.made) ? s.made.filter((n) => typeof n === 'string') : [],
  };
}

export function due(settings, now = Date.now(), minuteMs = 60000) {
  if (!settings?.on) return false;
  const since = Math.max(settings.tried || 0, settings.last?.checked || 0);
  return !since || now - since >= settings.every * minuteMs || since > now + 60000;   // a clock set back does not stop the backups
}

export async function scanProject(fsx) {
  const r = await listFolder(fsx);
  if (!r.ok) return { fingerprint: null, files: {} };
  const files = {};
  let dated = true;
  for (const row of r.rows) {
    if (row.mtime === '') dated = false;
    files[row.folder ? row.folder + '/' + row.name : row.name] = row.size + ':' + row.mtime;
  }
  const log = fsx.stat ? await fsx.stat(VAULT_DIR + '/log.jsonl') : null;
  const text = JSON.stringify([Object.keys(files).sort().map((p) => [p, files[p]]), log ? [log.size, log.mtime] : 0]);
  return { fingerprint: dated ? (await sha256Hex(new TextEncoder().encode(text))).slice(0, 24) : null, files };
}

export function changedCount(before = {}, after = {}) {
  let n = 0;
  for (const p of Object.keys(after)) if (!Object.hasOwn(before, p) || before[p] !== after[p]) n++;
  for (const p of Object.keys(before)) if (!Object.hasOwn(after, p)) n++;
  return n;
}

const plain = (project) => String(project || '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 80) || 'project';
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const stamp = (name, project) => {
  const m = new RegExp('^' + esc(plain(project)) + ' (\\d{4})-(\\d\\d)-(\\d\\d) (\\d\\d)(\\d\\d)(?: \\((\\d{1,4})\\))?\\.zip$').exec(name);
  return m ? { at: new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime(), n: m[6] ? +m[6] : 1 } : null;
};
export const isOurs = (name, project) => !!stamp(String(name), project);

export function backupName(project, date, taken = []) {
  const d = new Date(date), have = new Set(taken.map((n) => n.toLowerCase()));
  const base = plain(project) + ' ' + d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + two(d.getMinutes());
  let name = base + '.zip';
  for (let n = 2; have.has(name.toLowerCase()); n++) name = base + ' (' + n + ').zip';
  return name;
}

const STAMP = / (\d{4}-\d\d-\d\d \d{4})(?: \((\d+)\))?\.zip$/;
const order = (a, b) => {
  const x = STAMP.exec(a), y = STAMP.exec(b);
  const k = (m) => (m ? m[1] : ''), n = (m) => (m && m[2] ? +m[2] : 1);
  return k(x) < k(y) ? -1 : k(x) > k(y) ? 1 : n(x) - n(y);
};
export const thin = (names, keep) => [...names].sort(order).slice(0, Math.max(0, names.length - clean({ keep }).keep));

/** Our files in the backup folder, newest first. A zero-byte one is what a folder that cannot delete leaves behind. */
export async function listBackups(backupFs, project) {
  const out = [];
  for (const e of await backupFs.list('')) {
    if (e.dir || !isOurs(e.name, project)) continue;
    const s = backupFs.stat ? await backupFs.stat(e.name) : null;
    if (s && s.size === 0) continue;
    out.push({ name: e.name, at: stamp(e.name, project).at, size: s ? s.size : null });
  }
  return out.sort((a, b) => order(b.name, a.name));
}

const goneCode = (e) => (e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'no_access' : 'gone');
const failCode = (e) => (e?.name === 'QuotaExceededError' || e?.code === 'ENOSPC' ? 'full' : e?.name === 'NotAllowedError' ? 'no_access' : e?.name === 'NotFoundError' ? 'gone' : 'write');

export async function runOnce(fsx, backupFs, settings, { project = '', now = Date.now(), inside = false, minuteMs = 60000, limits = LIMITS } = {}) {
  const s = { ...clean(settings), tried: now };
  const no = (code, more = {}) => ({ ok: false, code, settings: s, ...more });
  if (!backupFs) return no('no_access');
  if (inside) return no('inside');
  let list;
  try { list = await listBackups(backupFs, project); } catch (e) { return no(goneCode(e)); }
  let scan;
  try { scan = await scanProject(fsx); } catch (e) { return no('read', { path: e?.message || '' }); }
  const last = s.last;
  if (last && scan.fingerprint && last.fingerprint === scan.fingerprint && list.some((b) => b.name === last.name)) {
    s.last = { ...last, checked: now };
    return no('unchanged', { scan });
  }
  // another window (or computer) wrote into the same folder within this interval: this turn is its
  const newest = list[0];
  if (last && newest && newest.name !== last.name && !s.made.includes(newest.name) && order(newest.name, last.name) > 0 && now - newest.at < s.every * minuteMs) return no('taken', { scan });
  let zip;
  try { zip = await makeBackup(fsx, { limits }); } catch (e) { return no('read', { path: e?.message || '', scan }); }
  if (!zip.ok) return no(zip.code, { path: zip.path, scan });
  const name = backupName(project, now, (await backupFs.list('').catch(() => [])).map((e) => e.name));
  try {
    const bytes = new Uint8Array(zip.parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of zip.parts) { bytes.set(p, at); at += p.length; }
    await backupFs.write(name, bytes);
    const st = backupFs.stat ? await backupFs.stat(name) : null;
    if (st && st.size !== bytes.length) throw Object.assign(new Error('short write'), { name: 'QuotaExceededError' });
  } catch (e) {
    try { await backupFs.remove(name); } catch { /* the folder is gone: nothing to tidy */ }
    return no(failCode(e), { scan });
  }
  const have = new Set([name, ...list.map((b) => b.name)]);
  const made = [...s.made.filter((n) => have.has(n) && n !== name), name];
  const removed = [];
  for (const n of thin(made.filter((x) => isOurs(x, project)), s.keep)) {
    if (n === name) continue;
    try { await backupFs.remove(n); removed.push(n); } catch { /* left for the next turn */ }
  }
  s.made = made.filter((n) => !removed.includes(n));
  s.last = { at: now, checked: now, fingerprint: scan.fingerprint, name };
  return { ok: true, wrote: true, name, removed, settings: s, scan };
}

/** Is the backup folder the project folder or inside it? Takes { handle } (browser) or { path } (desktop, tests). */
export async function isInside(project, backup) {
  if (project?.handle?.resolve && backup?.handle) return (await project.handle.resolve(backup.handle)) !== null;
  if (project?.path && backup?.path) {
    const norm = (p) => String(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase() + '/';
    return norm(backup.path).startsWith(norm(project.path));
  }
  return false;
}
