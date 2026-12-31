/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-opening-ui.js — MW.266: what a wall opening can carry, on the page.
 *   openingFields(ctx, wall, o) → nodes for one opening (Properties and the elevation's strip): Head with its size, Reveal finish and
 *     depth, Lintel height, bearing and material, Change to door / window. One undo step each; a refusal is said in words.
 *     ctx = { t (wshape.*), units(), run(opFn), say(text), change(guid, kind) }
 *   mountOpeningChange(modelUi) → Change to door / window / opening as commands ([data-op-change]) and in the right-click menu:
 *     window.bimcraftOpeningChange = { rclick(event, where) → command ids, run(kind, guid) }
 *   lintelSchedule(walls, levels, { fmtLen, units, t }) → the Lintels schedule, or null when no opening has one
 * The model is wall-shape.js (changeWallOpening, openingToElement, elementsToOpenings); the shapes are opening-heads.js.
 */
import { changeWallOpening, openingToElement, elementsToOpenings } from './wall-shape.js';
import { HEAD_KINDS } from './opening-heads.js';
import { fmtLen, parseLen } from './model-units.js';
import { unitFmt } from './object-units.js';   // 0.13 MU.3: units per object
import { el } from './ui-util.js';

const START = { rise: 200, radius: 150, bearing: 150 };   // mm: what a new arch, corner or lintel bearing starts at, to be typed over

export function openingFields({ t, units, fmt, run, say, change }, wall, o) {
  const L = fmt || ((mm) => fmtLen(mm, units()));   // 0.13 MU.3: fmt = the wall's own units, when it has some
  const set = (ch) => run(changeWallOpening(o.guid, ch));
  const field = (label, node) => el('label', { className: 'bc-mb-field' }, el('span', {}, label + ' '), node);
  const text = (attr, value, label, onSet, size = 6) => {
    const i = el('input', { type: 'text', className: 'bc-input bc-num', size, value, [attr]: '', 'aria-label': label });
    i.addEventListener('change', () => onSet(i.value.trim(), i));
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); i.blur(); } else if (e.key !== 'Escape') e.stopPropagation(); });
    return field(label, i);
  };
  const length = (attr, mm, label, onSet) => text(attr, mm === null || mm === undefined ? '' : L(mm), label, (v, i) => {
    if (v === '') { onSet(null); return; }
    const n = parseLen(v, units());
    if (!Number.isFinite(n)) { say(t('err.length'), true); i.value = i.defaultValue; return; }
    onSet(n);
  });
  const kind = o.head?.kind || 'flat';
  const head = el('select', { className: 'bc-mb-select field-cc', 'data-oh-head': '', 'aria-label': t('head') }, ...HEAD_KINDS.filter((k) => k !== 'outline').map((k) => el('option', { value: k, selected: k === kind }, t('head.' + k))));
  head.addEventListener('change', () => {
    const k = head.value;
    const next = k === 'flat' ? null : k === 'arch' ? { kind: k, rise: Math.min(START.rise, o.width / 2, o.height) }
      : k === 'rounded' ? { kind: k, radius: Math.min(START.radius, o.width / 2, o.height / 2) } : k === 'circle' ? { kind: k, dia: Math.min(o.width, o.height) } : { kind: k };
    set({ head: next });
    if (k === 'circle' && o.lintel) say(t('lintel.dropped'));
  });
  const out = [field(t('head'), head)];
  if (kind === 'arch') out.push(length('data-oh-rise', o.head.rise, t('rise'), (v) => set({ head: { kind, rise: v ?? 0 } })));
  if (kind === 'rounded') out.push(length('data-oh-radius', o.head.radius, t('radius'), (v) => set({ head: { kind, radius: v ?? 0 } })));
  if (kind === 'circle') out.push(length('data-oh-dia', o.width, t('dia'), (v) => { if (v > 0) set({ head: { kind, dia: v } }); }));
  // reveal: the finish on the sides of the hole; a blank depth is the wall's thickness
  out.push(text('data-oh-reveal', o.reveal?.finish || '', t('reveal'), (v) => set({ reveal: v ? { finish: v, depth: o.reveal?.depth ?? null } : null }), 10));
  if (o.reveal) {
    const d = length('data-oh-rdepth', o.reveal.depth, t('reveal.depth'), (v) => set({ reveal: { finish: o.reveal.finish, depth: v } }));
    d.querySelector('input').placeholder = L(wall.t);
    out.push(d);
  }
  if (kind !== 'circle') {
    const l = o.lintel;
    out.push(length('data-oh-lintel', l?.height, t('lintel.height'), (v) => set({ lintel: v > 0 ? { height: v, bearing: l?.bearing ?? START.bearing, material: l?.material || '' } : null })));
    if (l) {
      out.push(length('data-oh-bearing', l.bearing, t('lintel.bearing'), (v) => set({ lintel: { ...l, bearing: v ?? 0 } })));
      out.push(text('data-oh-material', l.material, t('lintel.material'), (v) => set({ lintel: { ...l, material: v } }), 10));
    }
  }
  for (const k of ['door', 'window']) {
    const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', ['data-oh-to' + k]: '' }, t('to' + k));
    b.addEventListener('click', () => change(o.guid, k));
    out.push(b);
  }
  return out;
}

export function mountOpeningChange(modelUi) {
  let A = null, picked = null;   // the opening last right-clicked
  const t = (k, v) => A.t('wshape.' + k, v);
  const say = (m, bad = false) => A.host.status(m, bad);
  const walls = () => A.S.data?.walls || [];
  const holes = () => walls().flatMap((w) => w.holes || []);
  const elements = () => (A.S.data?.openings || []).filter((o) => A.selectedKeys().includes(A.kb() + o.id));
  /** The wall opening a command acts on: the one right-clicked, else the only one of the one picked wall. */
  function target() {
    const keys = A.selectedKeys();
    const wall = keys.length === 1 ? walls().find((w) => A.kb() + w.id === keys[0]) : null;
    if (wall?.holes?.length === 1) return wall.holes[0];
    return holes().find((o) => o.guid === picked) || null;
  }
  function run(kind, guid = null) {
    if (kind === 'opening') {
      const list = elements();
      if (!list.length) { say(t('change.pickelem'), true); return; }
      A.commit(elementsToOpenings(list.map((o) => o.guid)), { label: t('opening'), verb: A.t('model.verb.changed') });
      return;
    }
    // FX.1326: a door or window picked (plan or 3D): Change to window / door is a Replace with the first type of that kind, no dialog
    const keys = A.selectedKeys();
    if (!guid && elements().length && elements().length === keys.length) { window.bimcraftReplace?.change(kind); return; }
    const o = guid ? holes().find((x) => x.guid === guid) : target();
    if (!o) { say(t('change.pick'), true); return; }
    const wall = walls().find((w) => w.id === o.wall), before = A.S.data;
    A.commit(openingToElement(o.guid, kind, { sizeName: A.sizeName }), { label: A.t('model.' + kind), verb: A.t('model.verb.changed') });
    if (A.S.data === before) return;   // refused: the reason is in the status line
    picked = null;
    const notes = [];
    if (o.head) notes.push(t('changed.flat'));
    if (o.reveal || o.lintel) notes.push(t('changed.lost'));
    if (kind === 'door' && o.sill > (wall?.baseOffset || 0) + 0.5) notes.push(t('changed.floor'));
    if (notes.length) say(notes.join(' '));
  }
  /** The wall opening under a right-click in the plan (its gap), or null. */
  function holeAt(e) {
    const pv = A.pv();
    if (!pv?.canvas) return null;
    const p = pv.toPlan(e.clientX, e.clientY);
    for (const w of A.wallsHere()) {
      if (!w.holes?.length || w.bulge) continue;
      const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L], rx = p[0] - w.a[0], ry = p[1] - w.a[1];
      const s = rx * u[0] + ry * u[1], d = -rx * u[1] + ry * u[0];
      if (Math.abs(d) > w.t / 2 + pv.pxToMm(6)) continue;
      const o = w.holes.find((x) => s >= x.offset && s <= x.offset + x.width);
      if (o) return o;
    }
    return null;
  }
  A = modelUi.extend({
    tools: [],
    schedules() {
      const s = lintelSchedule(walls(), A.S.data?.levels || [], { fmtLen: (mm) => fmtLen(mm, A.units()), units: A.units(), t: A.t });
      return s ? { lintels: s } : {};
    },
    scheduleKeys(kind, i) { const s = kind === 'lintels' && lintelSchedule(walls(), A.S.data?.levels || [], { fmtLen: (mm) => String(mm), t: A.t }); return s?.ids[i] ? s.ids[i].map((id) => A.kb() + id) : []; },
    refresh() {
      const sel = A.root.querySelector('[data-msched-kind]'), opt = sel?.querySelector('option[value="lintels"]'), has = holes().some((o) => o.lintel);
      if (sel && has && !opt) sel.append(el('option', { value: 'lintels' }, A.t('wshape.sch.lintels')));
      if (opt && !has && sel.value !== 'lintels') opt.remove();
    },
  });
  // the commands' buttons: off the screen, run by the input registry (menus, command list, right-click)
  const bar = el('span', { className: 'visually-hidden', 'data-op-changes': '' }, ...['door', 'window', 'opening'].map((k) => {
    const b = el('button', { type: 'button', tabIndex: -1, 'data-op-change': k }, A.t('input.cmd.opening.to' + k));
    b.addEventListener('click', () => run(k));
    return b;
  }));
  A.root.append(bar);
  if (typeof window !== 'undefined') window.bimcraftOpeningChange = {
    run,
    rclick(e, where) {
      picked = null;
      const o = where === 'plan' && e ? holeAt(e) : null;   // MW.1077: the edit bar asks with no pointer event
      if (o) { picked = o.guid; return ['opening.todoor', 'opening.towindow']; }
      // FX.1326: what every picked element can become: doors → window, windows → door, either → opening; a mixed pick only what all share
      const els = elements(), n = A.selectedKeys().length;
      if (!els.length || els.length !== n) return [];
      const doors = els.filter((x) => x.kind !== 'window').length;
      return [...(doors === els.length ? ['opening.towindow'] : []), ...(doors === 0 ? ['opening.todoor'] : []), 'opening.toopening'];
    },
  };
  return {};
}

export function lintelSchedule(walls, levels, { fmtLen: drawn, units = '', t }) {   // units (MU.3): the drawing's, so a wall in its own units is written in them
  const rows = [], ids = [];
  for (const lv of levels) {
    for (const w of walls.filter((x) => x.storey === lv.id)) {
      for (const o of w.holes || []) {
        if (!o.lintel) continue;
        const L = units ? unitFmt(o.ownUnits || w.ownUnits, units, drawn) : drawn;   // an opening with no door is part of its wall
        rows.push([lv.name, t('wshape.head.' + (o.head?.kind || 'flat')), L(o.width), L(o.width + 2 * o.lintel.bearing), L(o.lintel.height), L(o.lintel.bearing), o.lintel.material || '']);
        ids.push([w.id]);
      }
    }
  }
  if (!rows.length) return null;
  return {
    title: t('wshape.sch.lintels'),
    head: [t('model.level'), t('wshape.head'), t('wshape.sch.opening'), t('wshape.sch.length'), t('wshape.lintel.height'), t('wshape.lintel.bearing'), t('wshape.lintel.material')],
    rows, ids, total: [t('model.sch.count', { n: rows.length }), '', '', '', '', '', ''], note: t('wshape.sch.note'),
  };
}
