/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-render-store.js (MW.1621): the one place BimCraft's render settings are read and written. It holds this browser's
 * settings (localStorage "bimcraft.render") and, over them, those of the saved view that is open. While a view is open, changes
 * to the per-view values stay in a working copy: not in the browser's settings and not in the view until "Save to this view".
 * No DOM.
 *
 *   pickView(settings) → the per-view subset, cleaned by looks.js cleanSettings (the file's values pass through this)
 *   browserSettings() → object | null             what this browser remembers
 *   readSettings() → object | null                the browser's with the open view's over them
 *   writeSettings(settings)                       the Render window's changes
 *   openView({name, kept, valid?})                kept = the view's subset or null; valid() false = the file is no longer open
 *   closeView() · renameOpen(name) · setKept(kept) (the view's row changed: saved, cleared, undone)
 *   openState() → {name, kept, changed} | null
 *   markUsed() · keepWanted() · setKeepWanted(on)  "Keep render settings" (on once the Render window was used)
 *   onChange(fn(kind, cam)) → off                 kind 'open' (the values shown changed) | 'edit' (only the state did)
 */
import { cleanSettings } from './render/looks.js';
import { VIEW_KEYS, overlaySettings } from './view-render.js';

export const KEY = 'bimcraft.render';
let open = null;   // {name, kept, working, valid}
let used = false, wanted = null;
const subs = new Set();
const emit = (kind, cam = null) => { for (const f of [...subs]) { try { f(kind, cam); } catch (e) { console.error(e); } } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function pickView(settings) {
  const s = cleanSettings(settings), out = {};
  for (const k of VIEW_KEYS) out[k] = s[k];
  return out;
}
const clean = (kept) => (kept ? pickView(kept) : null);
export function browserSettings() {
  try { const j = JSON.parse(globalThis.localStorage.getItem(KEY) || 'null'); return j && typeof j === 'object' ? j : null; } catch { return null; }
}
function current() {
  if (open && open.valid && !open.valid()) { open = null; emit('open'); }
  return open;
}
export function readSettings() {
  const o = current(), over = o && (o.working || o.kept);
  return over ? overlaySettings(browserSettings(), over) : browserSettings();
}
function store(st) {
  try { globalThis.localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* private window: this page only */ }
}
export function writeSettings(st) {
  if (!st || typeof st !== 'object') return;
  const o = current();
  if (!o) { store(st); return; }
  // the other values (size, quality, materials…) are this browser's as always; the view's values wait in the working copy
  const b = browserSettings() || {}, rest = { ...st };
  for (const k of VIEW_KEYS) { if (Object.prototype.hasOwnProperty.call(b, k)) rest[k] = b[k]; else delete rest[k]; }
  store(rest);
  const now = pickView(st), base = o.kept || pickView(cleanSettings(b));
  o.working = same(now, base) ? null : now;
  emit('edit');
}
export function openView({ name, kept = null, valid = null, cam = null }) {
  open = { name, kept: clean(kept), working: null, valid, cam };
  emit('open', cam);   // MW.1789: the camera of a view just gone to (the live view's walker takes it)
}
/** MW.1789: the open view's camera {pos, dir, fov} in the 3D view's coordinates, or null (saved just now, or none open). */
export const openCamera = () => current()?.cam || null;
export function closeView() {
  if (!open) return;
  open = null;
  emit('open');
}
export function renameOpen(name) {
  if (!open) return;
  open.name = name;
  emit('edit');
}
/** The open view's row as the file now has it. */
export function setKept(row) {
  const kept = clean(row);
  if (!open || same(open.kept, kept)) return;
  const shown = open.working || open.kept;
  open.kept = kept;
  if (open.working && open.kept && same(open.working, open.kept)) open.working = null;
  const now = open.working || open.kept;
  emit(same(shown, now) ? 'edit' : 'open');
}
/** After "Save to this view" / "Clear from this view": the working copy is done with. */
export function settle(kept) {
  if (!open) return;
  const shown = open.working || open.kept;
  open.kept = clean(kept);
  open.working = null;
  emit(same(shown, open.kept) ? 'edit' : 'open');
}
export function openState() {
  const o = current();
  return o ? { name: o.name, kept: !!o.kept, changed: !!o.working } : null;
}
/** The settings a view would keep if it were saved now. */
export const workingSubset = () => pickView(readSettings() || {});
export function markUsed() { used = true; emit('used'); }
export const keepWanted = () => (wanted === null ? used : wanted);
export function setKeepWanted(on) { wanted = !!on; }
export function onChange(fn) { subs.add(fn); return () => subs.delete(fn); }
/** Tests only. */
export function reset() { open = null; used = false; wanted = null; subs.clear(); }
