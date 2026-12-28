/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rclick-menu.js: BimCraft's right-click menu on the model (0.13 FX.767). DOM-free list builder, plus the opener that hands the list to
 * the shell's own menu part (window.ccWindows.menu, app-workspace-popout.js: the "…" menu of every panel grip), so it gets the keyboard
 * (arrows, Home, End, Esc), the shadow and the translations of the others.
 *
 *   rclickIds({ onObject, wall, allPinned, where })  → the command ids to list, in order
 *   openRclickMenu({ x, y, ids, run, label })        → { ul, close() } | null (null while the shell's menu part is not there)
 *
 * Every entry is a command of the input registry (input-bimcraft.js); window.ccInput.run(id) starts it exactly as the toolbar button
 * does and says why in the status line when it cannot start (Paste with nothing copied).
 * On an object: Move, Copy, Rotate, Mirror, Align, Array, Split (a wall only: BimCraft's split tool is the wall's), Delete, Duplicate, Create similar,
 * Match properties, Copy to levels, Pin or Unpin. On empty space: Paste, Paste in place, Select all, Fit.
 */
import { COMMANDS } from './input-bimcraft.js';
import { t } from './i18n.js';

const KNOWN = new Map(COMMANDS.map((c) => [c.id, c]));

/** The ids of the menu, only those the registry has (an id that goes away drops out here, it never shows a dead entry). */
export function rclickIds({ onObject, wall = false, allPinned = false, where = 'plan', extra = [] } = {}) {
  const ids = onObject
    ? ['modify.move', 'modify.copy', 'modify.rotate', 'modify.scale', 'modify.mirror', 'modify.align', 'modify.array', ...(wall ? ['wall.split'] : []), 'edit.delete', 'edit.duplicate', 'edit.create-similar', 'edit.match-props', 'edit.copy-levels', allPinned ? 'modify.unpin' : 'modify.pin']
    : ['edit.paste', 'edit.paste-in-place', 'edit.select-all', where === '3d' ? 'view.fit' : 'view.planfit'];
  return [...extra, ...ids].filter((id) => KNOWN.has(id));   // extra: MW.266 Change to door / window / opening, first
}

/**
 * FX.1326: the menu as GROUPS (a separator line between them): the context groups the registry gave (rclick-context.js collect: Replace,
 * Change to ..., the old extras), then Modify, Edit, Pin; on empty space the context groups, then Paste ... Fit. Ids the registry lacks drop out.
 */
export function rclickGroups({ onObject, wall = false, allPinned = false, where = 'plan', context = [] } = {}) {
  const keep = (ids) => ids.filter((id) => KNOWN.has(id));
  const groups = context.map((g) => ({ name: g.name, ids: keep(g.ids) }));
  if (onObject) {
    const had = new Set(groups.flatMap((g) => g.ids));   // MW.1706: what the context block offers is not listed twice
    groups.push({ name: 'modify', ids: keep(['modify.move', 'modify.copy', 'modify.rotate', 'modify.scale', 'modify.mirror', 'modify.align', 'modify.array', ...(wall ? ['wall.split'] : [])]).filter((id) => !had.has(id)) });
    groups.push({ name: 'edit', ids: keep(['edit.delete', 'edit.duplicate', 'edit.create-similar', 'edit.match-props', 'edit.copy-levels']) });
    groups.push({ name: 'pin', ids: keep([allPinned ? 'modify.unpin' : 'modify.pin']) });
  } else groups.push({ name: 'clipboard', ids: keep(['edit.paste', 'edit.paste-in-place', 'edit.select-all', where === '3d' ? 'view.fit' : 'view.planfit']) });
  return groups.filter((g) => g.ids.length);
}

/** The menu label of a command: its own registry label (lang key input.cmd.<id>). */
export const rclickLabel = (id) => t(KNOWN.get(id)?.label || 'input.cmd.' + id);

/** A point as an anchor: the shell's menu opens under an element, here a zero-size one at the pointer. */
function pointAnchor(x, y) {
  const r = { left: x, right: x, top: y, bottom: y, width: 0, height: 0, x, y };
  return { ownerDocument: document, getBoundingClientRect: () => r, setAttribute() {}, focus() {}, contains: () => false };
}

let open = null;
export function closeRclickMenu() { if (open) { open.close(); open = null; } }

export function openRclickMenu({ x, y, ids, groups, run, label, kind }) {
  closeRclickMenu();
  const menu = window.ccWindows?.menu;
  if (groups) ids = groups.flatMap((g) => g.ids || g);   // FX.1326: groups of ids, a separator between them
  if (typeof menu !== 'function' || !ids.length) return null;
  const item = (id) => [rclickLabel(id), KNOWN.get(id)?.icon || 'bi-dot', () => run(id)];
  const items = groups ? groups.map((g) => (g.ids || g).map(item)).flatMap((g, i) => (i ? [null, ...g] : g)) : ids.map(item);
  const m = menu(pointAnchor(x, y), label, items);
  if (!m) return null;
  m.ul.dataset.bcRclick = kind || '';
  [...m.ul.querySelectorAll('[role="menuitem"]')].forEach((b, i) => { b.dataset.cmd = ids[i]; });
  m.onClose = () => { if (open === m) open = null; };
  open = m;
  return m;
}
