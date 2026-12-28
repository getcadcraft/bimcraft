/* SPDX-License-Identifier: Apache-2.0 */
/**
 * room-fill-ui.js — "Fill a room" (MW.1283): a room filled with an even grid of the ceiling item being placed (equipment such as a
 * supply diffuser: mep/equip-ui.js; a family from the Families list: family-ui.js). Click the room, a box asks how, a ghost shows the
 * points, OK places them in one undo step. The maths is room-grid-fill.js.
 *   const F = roomFill()     F.arm(spec) · F.armed · F.click(A, p) · F.overlay(o) · F.close()
 *       spec = { name, mount (mm: the height when the room has no ceiling), run(points, height, storeyGuid, ceilinged) → refusal words | null }
 */
import { el } from './ui-util.js';
import { fillGrid } from './room-grid-fill.js';
import { levelItems } from './room-occupants.js';
import { ModelWriter } from './model-write.js';
import { loopAt, ceilingLoop } from './model-rooms.js';
import { gridSpecOf } from './ceiling-grid.js';
import { readShafts } from './slab-openings.js';
import { openedRooms } from './imported-host.js';
import { pointInRing } from './geom2d.js';
import { fmtLen, parseLen } from './model-units.js';

const DEFAULTS = { by: 'spacing', spacing: 1800, count: 6, wallGap: 600, itemGap: 600, line: 'wall', cap: 50 };
const LIMIT = 500;   // the most one fill may place, whatever is typed
const inRoom = (p, r) => pointInRing(p[0], p[1], r.poly) && !(r.holes || []).some((h) => pointInRing(p[0], p[1], h));

/** The room under p: its outline and holes, its ceiling (the lowest one over it), the shafts through this level, what hangs there. */
function roomData(A, p) {
  const S = A.S, level = S.data.levels.find((l) => l.id === S.level);
  if (!level) return null;
  let loop = S.loops && loopAt(S.loops.rooms, p);
  if (!loop) loop = openedRooms(A.host, S.level, new Set((S.data.derived?.spaces || []).map((x) => x.id))).find((r) => inRoom(p, r)) || null;
  if (!loop) return null;
  const ceilings = (S.data.derived?.ceilings || []).filter((c) => c.storey === S.level)
    .map((c) => ({ c, l: S.loops && ceilingLoop(c, S.loops) })).filter((x) => x.l && inRoom(p, x.l)).sort((a, b) => a.c.height - b.c.height);
  const ceiling = ceilings[0] || null;
  const w = new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const lv = S.data.levels;
  const shafts = readShafts(w).filter((s) => {
    if (s.points.length < 3 || s.owner) return false;
    if (s.kind !== 'shaft') return s.storey === level.guid && !!ceiling && s.host === ceiling.c.guid;
    const b = lv.find((l) => l.guid === s.base), t = lv.find((l) => l.guid === s.top);
    if (!b || !t) return false;
    const lo = b.elevation + s.baseOffset, hi = t.elevation + s.topOffset, z = level.elevation + (ceiling ? ceiling.c.height : level.height / 2);
    return z >= Math.min(lo, hi) - 1 && z <= Math.max(lo, hi) + 1;
  }).map((s) => s.points);
  const items = levelItems(w, S.level);
  return { level, loop, ceiling, shafts, items };
}

export function roomFill() {
  const F = { armed: null, box: null, res: null, data: null };
  let A = null;
  const prefs = { ...DEFAULTS };
  F.arm = (spec) => { F.close(); F.armed = spec; };
  F.close = () => { F.box?.remove(); F.box = null; F.armed = null; F.res = null; F.data = null; A?.drawOverlay(); };

  function work() {
    const d = F.data, spec = F.armed;
    const height = d.ceiling ? d.ceiling.c.height : spec.mount;
    const near = Math.min(1900, height - 800);
    const existing = d.items.filter((i) => i.z >= near).map((i) => i.at);
    const grid = d.ceiling && gridSpecOf(d.ceiling.c);
    let tileSpec = null;
    if (prefs.line === 'tiles' && grid) {
      const xs = d.ceiling.l.poly.map((q) => q[0]), ys = d.ceiling.l.poly.map((q) => q[1]);
      tileSpec = { ...grid, ox: grid.ox ?? (Math.min(...xs) + Math.max(...xs)) / 2 - grid.u / 2, oy: grid.oy ?? (Math.min(...ys) + Math.max(...ys)) / 2 - grid.v / 2 };
    }
    const res = fillGrid([d.loop.poly, ...(d.loop.holes || [])], { ...(prefs.by === 'count' ? { count: prefs.count } : { spacing: prefs.spacing }), wallGap: prefs.wallGap, itemGap: prefs.itemGap, tileSpec, cap: prefs.cap, avoid: d.shafts }, existing);
    F.res = { ...res, height };
    return F.res;
  }
  /** "Placed 5 items. 1 left out: too near another ceiling item." */
  function words(res, key) {
    const t = A.t, parts = [t('spaces.fill.' + key, { n: res.points.length })];
    if (res.left.item) parts.push(t('spaces.fill.left.item', { n: res.left.item }));
    if (res.left.wall) parts.push(t('spaces.fill.left.wall', { n: res.left.wall }));
    if (res.left.cap) parts.push(t('spaces.fill.left.cap', { n: res.left.cap, cap: prefs.cap }));
    return parts.join(' ');
  }

  function dialog() {
    const t = (k, v) => A.t('spaces.fill.' + k, v);
    const L = (mm) => fmtLen(mm, A.units());
    const note = el('p', { className: 'bc-muted', 'data-fill-note': '', role: 'status' });
    const refresh = () => { const r = work(); note.textContent = words(r, 'will') + ' ' + t(F.data.ceiling ? 'at.ceiling' : 'at.mount', { z: L(r.height) }); ok.disabled = !r.points.length; A.drawOverlay(); };
    const len = (attr, key, min) => {
      const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 8, [attr]: '', value: L(prefs[key]) });
      i.addEventListener('input', () => { const mm = parseLen(i.value, A.units()); if (Number.isFinite(mm) && mm >= min) { prefs[key] = mm; refresh(); } });
      return i;
    };
    const num = (attr, key) => {
      const i = el('input', { type: 'number', className: 'bc-input bc-num', min: '1', max: String(LIMIT), step: '1', [attr]: '', value: String(prefs[key]) });
      i.addEventListener('input', () => { const n = Math.floor(Number(i.value)); if (n >= 1) { prefs[key] = Math.min(LIMIT, n); refresh(); } });
      return i;
    };
    const field = (label, input) => el('label', { className: 'bc-dlg-field' }, el('span', {}, label), ' ', input);
    const by = el('select', { className: 'bc-input field-cc', 'data-fill-by': '' }, el('option', { value: 'spacing' }, t('spacing')), el('option', { value: 'count' }, t('count')));
    by.value = prefs.by;
    const spacing = field(t('spacing'), len('data-fill-spacing', 'spacing', 100)), count = field(t('count'), num('data-fill-count', 'count'));
    const which = () => { spacing.hidden = prefs.by !== 'spacing'; count.hidden = prefs.by !== 'count'; };
    by.addEventListener('change', () => { prefs.by = by.value; which(); refresh(); });
    const tiles = !!(F.data.ceiling && gridSpecOf(F.data.ceiling.c));
    const line = el('select', { className: 'bc-input field-cc', 'data-fill-line': '' }, el('option', { value: 'wall' }, t('line.wall')), el('option', { value: 'tiles', disabled: !tiles }, t(tiles ? 'line.tiles' : 'line.notiles')));
    line.value = tiles ? prefs.line : 'wall';
    line.addEventListener('change', () => { prefs.line = line.value; refresh(); });
    const ok = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fill-ok': '' }, A.t('spaces.fill.ok'));
    const cancel = el('button', { type: 'button', className: 'btn-link-cc', 'data-fill-cancel': '' }, t('cancel'));
    ok.addEventListener('click', () => {
      const r = work(), spec = F.armed, guid = F.data.level.guid;
      if (!r.points.length) return;
      const t0 = performance.now(), why = spec.run(r.points, r.height, guid, !!F.data.ceiling);
      F.lastMs = performance.now() - t0;
      const said = why || words(r, 'done');
      F.close();
      A.host.status(said, !!why);
    });
    cancel.addEventListener('click', () => F.close());
    const d = el('dialog', { className: 'bc-dialog bc-roomfill', 'data-fill-dialog': '', 'aria-label': t('title') },
      el('h2', { className: 'bc-dialog-title' }, t('title')), el('p', {}, F.armed.name), field(t('by'), by), spacing, count,
      field(t('wallgap'), len('data-fill-wallgap', 'wallGap', 0)), field(t('itemgap'), len('data-fill-itemgap', 'itemGap', 0)),
      field(t('line'), line), field(t('cap'), num('data-fill-cap', 'cap')), note, el('p', { className: 'bc-dlg-acts' }, ok, ' ', cancel));
    d.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); F.close(); } });
    // beside the drawing, not over it: the ghost has to be seen while the numbers are typed
    d.style.cssText = 'position:fixed;top:6rem;right:1rem;left:auto;margin:0;z-index:1040;max-width:20rem;max-height:calc(100vh - 8rem);overflow:auto';
    d.querySelectorAll('.bc-dlg-field').forEach((f) => { f.style.display = f.hidden ? '' : 'flex'; f.style.justifyContent = 'space-between'; f.style.gap = '.5rem'; f.style.marginBottom = '.4rem'; });
    which();
    document.querySelectorAll('[data-fill-dialog]').forEach((x) => x.remove());
    document.body.append(d);
    d.show();
    F.box = d;
    refresh();
  }

  /** A click while armed: the room under it, then the box. → true when the click was taken. */
  F.click = (ui, p) => {
    if (!F.armed) return false;
    A = ui;
    let d = null;
    try { d = roomData(A, p); } catch (e) { console.error(e); }
    if (!d) { A.host.status(A.t('spaces.fill.noroom'), true); return true; }
    F.data = d;
    if (!F.box) dialog(); else { const spec = F.armed; F.box.remove(); F.box = null; F.armed = spec; dialog(); }
    return true;
  };
  F.overlay = (o) => {
    if (!F.armed || !F.res || !F.box) return;
    const r = Math.max(60, (A.pv()?.pxToMm(6)) || 100);
    o.walls.push(F.data.loop.poly);
    for (const [x, y] of F.res.points) { o.lines.push([x - r, y, x + r, y], [x, y - r, x, y + r]); o.points.push([x, y]); }
  };
  return F;
}
