/* SPDX-License-Identifier: Apache-2.0 */
/**
 * systems-ui.js — MW.499 lane 2/3: the Systems browser panel. mep-ui.js mounts it through model-ui.js `extend()`.
 *   Button [data-sysb-open] opens the panel [data-sysb]: every pipe, duct and electrical system of the open model as a tree
 *   (kind → system → source, runs by size with a total length, fittings and valves by kind, what it serves, marks), from
 *   systems-wire.js (reader) and systems-tree.js (the tree). It follows the model: refresh() rebuilds the rows after every change.
 *   Click a row: its elements are selected in every view. Double-click (or Z): the views zoom to it. Isolate / Show all: the 3D view
 *   shows only that system and the plan draws only its runs. Rename and Colour sit on the system row, one undo step each, written to
 *   the system's own record (its Name and CadCraft_MepSystem Label / Color); the plan labels, run colours and schedules read them.
 *   A pipe system row also has Straight runs and Turns (mep/bearings-model.js): the next Route systems, Connect or route alternatives uses
 *   them; nothing is routed again by the change itself.
 *   Save as CSV writes the tree. Keys: arrows move, Right / Left open and close, Enter selects, Z zooms, F2 renames.
 */
import { ModelWriter } from './model-write.js';
import { readSystemsInput, readElectricalInput } from './systems-wire.js';
import { buildSystemsTree, filterTree, treeCsvRows, csvText } from './systems-tree.js';
import { SYSTEM_LOOK, PIPE_SYSTEMS, DUCT_SYSTEMS, systemForKey, assignToSystem } from './mep-model.js';
import { fmtLen } from './model-units.js';
import { objectUnits, lenFor } from './object-units.js';   // 0.13 MU.3: units per object
import { download } from './util.js';
import { el } from './ui-util.js';
import { bearingsOf, saveBearings, BEARING_DEFAULT } from './mep/bearings-model.js';

const SYS_PSET = 'CadCraft_MepSystem';

export function mountSystems(modelUi, { runs = () => [] } = {}) {
  const S = { tree: null, input: null, filter: '', open: new Set(['kind:pipe', 'kind:duct', 'kind:electrical', 'nis']), cur: null, isolated: null, sig: '', panel: null };
  let A = null;
  const t = (...a) => A.t(...a);
  /** A string with its English here: the language files get the key later. */
  const tx = (k, en) => { const s = A.t(k); return s && s !== k ? s : en; };
  S.bear = new Map();
  const kb = () => A.kb();
  const keysOf = (ids) => [...new Set(ids)].map((i) => kb() + i);

  /** The names and colours the records carry, for the plan's labels and colours. */
  function look(w, input) {
    SYSTEM_LOOK.clear();
    for (const s of input.systems) {
      if (s.kind === 'electrical' || s.groupId === undefined) continue;
      const ps = w.readPset(s.groupId, SYS_PSET) || {};
      const rec = {};
      if (ps.Label) rec.name = String(ps.Label);
      if (ps.Color) rec.color = String(ps.Color);
      if (rec.name || rec.color) SYSTEM_LOOK.set(s.key, rec);
    }
  }
  function read() {
    const ed = A.ed();
    if (!ed) { S.tree = null; SYSTEM_LOOK.clear(); return; }
    try {
      const w = new ModelWriter(ed.W, ed.api, ed.mid);
      const inp = readSystemsInput(w, { lengthOf: (mm) => mm });
      look(w, inp);
      S.bear = new Map(inp.systems.filter((s) => s.kind === 'pipe').map((s) => [s.key, bearingsOf(w, s.key.slice(5))]));
      const e = readElectricalInput(w);
      S.input = { systems: [...inp.systems, ...e.systems], runs: [...inp.runs, ...e.runs], fittings: inp.fittings, served: [...inp.served, ...e.served], loose: inp.loose };
      for (const s of S.input.systems) if (SYSTEM_LOOK.has(s.key)) s.color = SYSTEM_LOOK.get(s.key).color || s.color;
      S.tree = buildSystemsTree(S.input);
    } catch (err) { console.error(err); S.tree = null; }
  }

  // ---- rows (flat list for keyboard use) ----
  const L = (mm) => fmtLen(mm, A.units());
  // 0.13 MU.3: a length of elements that all have the same units of their own is written in them, else in the drawing's
  const lenOf = () => { const ed = A.ed(); return lenFor(ed ? objectUnits(new ModelWriter(ed.W, ed.api, ed.mid)) : null, A.units(), L); };
  function rowsOf(tree) {
    const out = [];
    for (const k of tree.kinds) {
      out.push({ id: 'kind:' + k.kind, level: 1, text: t('sysb.kind.' + k.kind), count: k.systems.length, ids: k.ids, kids: true });
      if (!S.open.has('kind:' + k.kind)) continue;
      for (const s of k.systems) {
        const id = 'sys:' + s.id;
        out.push({ id, level: 2, text: s.name, sys: s, count: s.ids.length, len: s.total, ids: s.ids, kids: true, marked: s.marks.length > 0 });
        if (!S.open.has(id)) continue;
        for (const x of s.source) out.push({ id: id + ':src:' + x.id, level: 3, text: t('sysb.source') + ': ' + x.name, ids: [x.id] });
        for (const r of s.runs) out.push({ id: id + ':run:' + r.size, level: 3, text: s.kind === 'electrical' ? t('sysb.circuit', { name: r.size }) : t('sysb.run', { size: r.size, n: r.n }), len: r.length, ids: r.ids });
        for (const f of s.fittings) out.push({ id: id + ':fit:' + f.what + f.valve, level: 3, text: f.what + ' ×' + f.n, ids: f.ids });
        for (const v of s.served) out.push({ id: id + ':srv:' + v.id, level: 3, text: t('sysb.serves') + ': ' + v.name, ids: [v.id] });
        for (const m of s.marks) out.push({ id: id + ':mk:' + m.type + m.id, level: 3, mark: true, text: m.type === 'no-source' ? t('sysb.mark.nosource') : t('sysb.mark.open', { name: m.name }), ids: m.id != null ? [m.id] : [] });
      }
    }
    if (tree.notInSystem) {
      const n = tree.notInSystem;
      const parts = n.parts || [];
      out.push({ id: 'nis', level: 1, text: t('sysb.notin'), count: n.ids.length, ids: n.ids, kids: n.marks.length + parts.length > 0 });
      if (S.open.has('nis')) for (const p of parts) out.push({ id: 'nis:part:' + p.id, level: 3, text: p.name, ids: [p.id] });
      if (S.open.has('nis')) for (const m of n.marks) out.push({ id: 'nis:' + m.id, level: 3, mark: true, text: t('sysb.mark.open', { name: m.name }), ids: [m.id] });
    }
    return out;
  }
  const shown = () => (S.tree ? (S.filter ? filterTree(S.tree, S.filter) : S.tree) : null);

  // ---- actions ----
  const select = (row) => { S.cur = row.id; A.host.select(keysOf(row.ids)); A.host.status(t('sysb.selected', { n: row.ids.length })); };
  function zoom(row) {
    const keys = keysOf(row.ids), v = A.host.viewer?.();
    if (v?.frameKeys) v.frameKeys(keys);
    // the plan: the box of the runs that hold these parts
    const idset = new Set(row.ids), pts = [];
    for (const r of runs()) if (r.parts.some((p) => idset.has(p))) for (const p of r.points || []) pts.push(p);
    const pv = A.pv();
    if (pts.length && pv?.canvas) {
      const x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
      const r = pv.canvas.getBoundingClientRect(), w = Math.max(x1 - x0, 600), h = Math.max(y1 - y0, 600);
      pv.cx = (x0 + x1) / 2; pv.cy = (y0 + y1) / 2; pv.scale = Math.min(r.width / (w * 1.3), r.height / (h * 1.3)); pv.fitted = false; pv.render?.();
    }
    A.host.status(t('sysb.zoomed', { name: row.text }));
  }
  function isolate(row) {
    const v = A.host.viewer?.();
    S.isolated = new Set(row.ids);
    if (v?.vis) { v.vis.isolate(keysOf(row.ids), { ghost: false }); v.applyVisibility?.(); }
    A.refresh?.();
    A.host.status(t('sysb.isolated', { name: row.text, n: row.ids.length }));
    draw();
  }
  function showAll() {
    const v = A.host.viewer?.();
    S.isolated = null;
    if (v?.vis) { v.vis.showAll(); v.applyVisibility?.(); }
    A.refresh?.();
    A.host.status(t('sysb.shown'));
    draw();
  }
  /** The system's record (made when a run from an older build has none), then the change in the one commit. */
  function change(s, what, ch) {
    A.commit((ed) => {
      const w = new ModelWriter(ed.W, ed.api, ed.mid);
      return w.run(() => {
        let id = s.groupId;
        if (id === undefined) { const [kind, ...rest] = s.key.split(':'); id = systemForKey(w, kind, rest.join(':')); assignToSystem(w, id, s.ids); }
        if (ch.name !== undefined) { const l = w.touch(id); l.Name = w.L(ch.name); w.write(l); }
        const rows = [];
        if (ch.name !== undefined) rows.push(['Label', 'IFCLABEL', ch.name]);
        if (ch.color !== undefined) rows.push(['Color', 'IFCLABEL', ch.color]);
        w.upsertPset(id, SYS_PSET, rows);
        return { id };
      });
    }, { label: what, verb: t('model.verb.changed') });
  }
  const rename = (s, name) => { name = String(name || '').trim(); if (name && name !== s.name) change(s, t('sysb.rename'), { name }); };
  const recolor = (s, color) => { if (/^#[0-9a-f]{6}$/i.test(color)) change(s, t('sysb.color'), { color }); };
  /** Straight runs / Turns of a pipe system, one undo step. */
  function setBearing(s, patch) {
    A.commit((ed) => {
      const w = new ModelWriter(ed.W, ed.api, ed.mid);
      return w.run(() => { saveBearings(w, s.key.slice(5), patch); return { id: s.groupId ?? null, ids: [] }; });
    }, { label: tx('sysb.bearing.label', 'Routing choices'), verb: t('model.verb.changed') });
  }
  function bearingBox(s) {
    const c = S.bear.get(s.key) || BEARING_DEFAULT;
    const box = el('div', { className: 'bc-sysb-bear', 'data-sysb-bear': s.key });
    const pick = (field, label, choices) => {
      const sel = el('select', { className: 'field-cc', ['data-sysb-' + field]: '', 'aria-label': label + ': ' + s.name }, ...choices.map(([value, text]) => el('option', { value }, text)));
      sel.value = c[field];
      sel.addEventListener('change', () => setBearing(s, { [field]: sel.value }));
      return el('label', {}, el('span', {}, label), sel);
    };
    box.append(
      pick('runs', tx('sysb.bearing.runs', 'Straight runs'), [['grid', tx('sysb.bearing.grid', 'Along the grid only')], ['grid45', tx('sysb.bearing.grid45', 'Also at 45 degrees')]]),
      pick('turns', tx('sysb.bearing.turns', 'Turns'), [['one90', tx('sysb.bearing.one90', 'One 90 degree elbow')], ['two45', tx('sysb.bearing.two45', 'Two 45 degree elbows')]]),
      el('p', { className: 'bc-sub' }, tx('sysb.bearing.note', 'A change moves no pipe by itself: the next Route systems or Connect ports uses it.')),
    );
    for (const type of ['click', 'dblclick', 'keydown']) box.addEventListener(type, (e) => e.stopPropagation());
    return box;
  }
  function saveCsv() {
    const tree = shown(); if (!tree) return;
    const f = lenOf();
    download(csvText(treeCsvRows(tree, (mm, ids) => f(ids)(mm))), 'systems.csv', 'text/csv');
    A.host.status(t('sysb.saved'));
  }

  // ---- drawing ----
  /** The colour the plan draws a system in: its record's own, else the default of its kind of system (the theme token the plan uses). */
  function shownColor(s) {
    const hex = /^#[0-9a-f]{6}$/i;
    if (hex.test(s.color || '')) return s.color;
    const d = (s.kind === 'pipe' ? PIPE_SYSTEMS : DUCT_SYSTEMS)[String(s.key).slice(s.kind.length + 1)];
    if (!d) return '#1a73c2';
    const css = getComputedStyle(document.documentElement).getPropertyValue(d.token).trim();
    return hex.test(css) ? css.toLowerCase() : '#' + d.rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  }
  function row(r, i, f) {
    const open = r.kids && S.open.has(r.id);
    const b = el('div', { className: 'bc-sysb-row' + (S.cur === r.id ? ' is-cur' : '') + (r.mark ? ' is-mark' : ''), role: 'treeitem', tabIndex: i === 0 && !S.cur || S.cur === r.id ? 0 : -1,
      'aria-level': String(r.level), 'aria-selected': S.cur === r.id ? 'true' : 'false', 'data-sysb-row': r.id, style: 'padding-left:' + (r.level - 1) * 14 + 'px' });
    if (r.kids) b.setAttribute('aria-expanded', open ? 'true' : 'false');
    const caret = el('span', { className: 'bc-sysb-caret', 'aria-hidden': 'true' }, r.kids ? (open ? '▾' : '▸') : '');
    caret.addEventListener('click', (e) => { e.stopPropagation(); toggle(r); });
    const sw = r.sys?.color ? el('span', { className: 'bc-sysb-sw', style: 'background:' + r.sys.color }) : null;
    b.append(caret, ...(sw ? [sw] : []), el('span', { className: 'bc-sysb-t' }, r.text), el('span', { className: 'bc-sub bc-sysb-n' }, [r.count != null ? String(r.count) : '', r.len ? f(r.ids)(r.len) : ''].filter(Boolean).join(' · ')));
    b.addEventListener('click', () => { select(r); draw(); focusCur(); });
    b.addEventListener('dblclick', () => zoom(r));
    if (r.sys && r.sys.kind !== 'electrical') {
      const s = r.sys;
      const iso = el('button', { type: 'button', className: 'btn-link-cc', 'data-sysb-isolate': '' }, t('sysb.isolate'));
      iso.addEventListener('click', (e) => { e.stopPropagation(); isolate(r); });
      const ren = el('button', { type: 'button', className: 'btn-link-cc', 'data-sysb-rename': '' }, t('sysb.rename'));
      ren.addEventListener('click', (e) => { e.stopPropagation(); renameRow(r, b); });
      const col = el('input', { type: 'color', value: shownColor(s), 'data-sysb-color': '', 'aria-label': t('sysb.color'), title: t('sysb.color') });
      col.addEventListener('click', (e) => e.stopPropagation());
      col.addEventListener('change', () => recolor(s, col.value));
      b.append(iso, ren, col);
      if (s.kind === 'pipe') { b.classList.add('is-pipe'); b.append(bearingBox(s)); }
    }
    return b;
  }
  function renameRow(r, b) {
    const inp = el('input', { type: 'text', value: r.sys.name, className: 'field-cc', 'data-sysb-name': '', 'aria-label': t('sysb.rename') });
    let over = false;
    const done = (ok) => { if (over) return; over = true; if (ok) rename(r.sys, inp.value); else draw(); };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false); });
    inp.addEventListener('blur', () => { if (inp.isConnected) done(true); });
    inp.addEventListener('click', (e) => e.stopPropagation());
    b.querySelector('.bc-sysb-t').replaceWith(inp); inp.focus(); inp.select();
  }
  function toggle(r) { if (S.open.has(r.id)) S.open.delete(r.id); else S.open.add(r.id); draw(); focusCur(); }
  function focusCur() { S.panel?.querySelector('[data-sysb-row][tabindex="0"]')?.focus(); }
  function draw() {
    if (!S.panel || S.panel.hidden) return;
    const list = S.panel.querySelector('[data-sysb-list]'), tree = shown();
    S.rows = tree ? rowsOf(tree) : [];
    if (!tree || !S.rows.length) list.replaceChildren(el('p', { className: 'bc-sub', 'data-sysb-empty': '' }, t(S.filter ? 'sysb.nomatch' : 'sysb.empty')));
    else { const f = lenOf(); list.replaceChildren(...S.rows.map((r, i) => row(r, i, f))); }
    S.panel.querySelector('[data-sysb-showall]').disabled = !S.isolated;
  }
  function onKey(e) {
    if (e.target.matches('input, select')) return;
    const rows = S.rows || [], i = Math.max(0, rows.findIndex((r) => r.id === S.cur)), r = rows[i];
    if (!r) return;
    const go = (j) => { const n = rows[Math.max(0, Math.min(rows.length - 1, j))]; S.cur = n.id; draw(); focusCur(); };
    if (e.key === 'ArrowDown') { e.preventDefault(); go(i + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); go(i - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); if (r.kids && !S.open.has(r.id)) toggle(r); else go(i + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); if (r.kids && S.open.has(r.id)) toggle(r); else { const p = [...rows.slice(0, i)].reverse().find((x) => x.level < r.level); if (p) go(rows.indexOf(p)); } }
    else if (e.key === 'Enter') { e.preventDefault(); select(r); draw(); focusCur(); }
    else if (e.key === 'F2' && r.sys && r.sys.kind !== 'electrical') { e.preventDefault(); const b = S.panel.querySelector('[data-sysb-row="' + CSS.escape(r.id) + '"]'); if (b) renameRow(r, b); }
    else if (e.key.toLowerCase() === 'z') { e.preventDefault(); zoom(r); }
  }
  function build() {
    const filter = el('input', { type: 'search', className: 'field-cc', 'data-sysb-filter': '', placeholder: t('sysb.filter'), 'aria-label': t('sysb.filter') });
    filter.addEventListener('input', () => { S.filter = filter.value; draw(); });
    const csv = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sysb-csv': '' }, t('sysb.csv'));
    csv.addEventListener('click', saveCsv);
    const all = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sysb-showall': '' }, t('sysb.showall'));
    all.addEventListener('click', showAll);
    const close = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sysb-close': '' }, t('sysb.close'));
    close.addEventListener('click', () => { S.panel.hidden = true; });
    const list = el('div', { className: 'bc-sysb-list', role: 'tree', 'data-sysb-list': '', 'aria-label': t('sysb.title') });
    list.addEventListener('keydown', onKey);
    S.panel = el('section', { className: 'bc-sysb', 'data-sysb': '', 'data-phone': 'keep', role: 'region', 'aria-label': t('sysb.title'), hidden: true },
      el('header', { className: 'bc-sysb-head' }, el('strong', {}, t('sysb.title')), close),
      el('div', { className: 'bc-sysb-bar' }, filter, all, csv), list, el('p', { className: 'bc-sub' }, t('sysb.aid')));
    A.root.append(S.panel);
  }

  A = modelUi.extend({
    refresh() {
      read();
      // the plan was drawn before this read: a new name or colour needs one more pass
      const lk = JSON.stringify([...SYSTEM_LOOK]);
      if (lk !== S.lookSig) { S.lookSig = lk; setTimeout(() => { try { A.refresh(); } catch (e) { /* closed */ } }, 0); }
      if (S.panel && !S.panel.hidden) {
        const sig = JSON.stringify(S.tree) + (S.isolated ? 'i' : '') + JSON.stringify([...S.bear]);
        if (sig !== S.sig) { S.sig = sig; draw(); }
      }
    },
  });
  build();
  const btn = A.root.querySelector('[data-sysb-open]');
  if (btn && !btn.dataset.bound) {
    btn.dataset.bound = '1';
    btn.addEventListener('click', () => { const m = btn.closest('details'); if (m) m.open = false; read(); S.panel.hidden = false; S.sig = ''; draw(); S.panel.querySelector('[data-sysb-filter]')?.focus(); });
  }
  read();
  const api = { state: S, tree: () => S.tree, shown, read, draw, select, zoom, isolate, showAll, rename, recolor, saveCsv, csv: () => { const f = lenOf(); return csvText(treeCsvRows(shown() || { kinds: [] }, (mm, ids) => f(ids)(mm))); },
    /** the plan asks: does this run (its part ids) belong to the isolated set? */
    isolated: (parts) => (S.isolated ? (parts || []).some((p) => S.isolated.has(p)) : true) };
  if (typeof window !== 'undefined') window.bimcraftSystems = api;   // for tests
  return api;
}
