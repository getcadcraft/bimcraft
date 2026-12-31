/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/catalog-ui.js — FX.1395 (suggestions #3106, #3108): the visual catalog of equipment, duct and pipe components. A panel
 * ([data-mcat], opened by any [data-mcat-open]) of turnable 3D pictures (mep/catalog-view.js), filtered by connection size,
 * capacity and maker; an item is dragged (or armed with Place and clicked) into the plan or the 3D view. mep-ui.js mounts it.
 *
 *   Equipment  turns and moves so a compatible port meets the free port or open run end under the pointer; R turns it.
 *   Valves, dampers, strainers, your in-line families   cut into the run under the pointer.
 *   Pipe / duct   starts a run there (on a port: with its size and system; on a run: a branch). Clicks go on as usual.
 *   Fittings   tee: a branch from the run; reducer: the run beyond the point gets the new size; elbow: a new leg off an open end.
 * Favorites and recently used are kept in this browser. Test hook: window.bimcraftCatalog.
 */
import { UT } from '../energy-units-strings.js';   // MW.1617: the room sensor's name
import { el } from '../ui-util.js';
import { ModelWriter } from '../model-write.js';
import { fmtLen, parseLen, isMetric, lenWhy } from '../model-units.js';
import { placeRun, changeRun, addValve, inlineFits, runVertices, along, systemLabel, PIPE_SYSTEMS, DUCT_SYSTEMS } from '../mep-model.js';
import { placeEquipment, npsOd } from './equipment.js';
import { chainOps } from './hvac.js';
import { sizesFor, pipeSize } from './pipes.js';
import { modelFamilies, sizeFits } from './oem-families.js';
import { OEM_KIND, INLINE } from './inline.js';
import { STEEL } from './tables.js';
import { rayZ, nearestOnPolyline } from './pipes-3d.js';
import { catalogItems, fieldsOf, defaultsOf, preview, sizesOf, withSize, capacitiesOf, withCapacity, mate, splitRun, elbowPoints, runOf, GROUPS } from './catalog.js';
import { paint } from './catalog-view.js';
import { unitFrame, planInline, inlineOnRun } from './place-inline.js';   // MW.1701: a unit dropped on the middle of a run cuts it
import { IT } from './inline-unit-strings.js';

const STORE = 'bimcraft.catalog';
const SNAP_PX = 24, D2R = Math.PI / 180;
const load = () => { try { const v = JSON.parse(localStorage.getItem(STORE)); return { fav: Array.isArray(v?.fav) ? v.fav : [], recent: Array.isArray(v?.recent) ? v.recent : [], view: ['large', 'compact', 'list'].includes(v?.view) ? v.view : 'large' }; } catch (e) { return { fav: [], recent: [], view: 'large' }; } };

export function mountCatalog(modelUi, K) {
  const Q = { open: false, group: 'equipment', q: '', size: '', cap: '', maker: '', fits: false, sel: null, vals: new Map(), az: -0.7, el: 0.5, zoom: 1, rot: 0, drag: null, armed: null, ghost: null, ...load() };
  let A = null, panel = null, grid = null, detail = null, sizeSel = null, capSel = null, makerSel = null, famSig = '';
  const t = (...a) => A.t(...a);
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify({ fav: Q.fav, recent: Q.recent, view: Q.view })); } catch (e) { /* no storage */ } };
  const L = (mm) => fmtLen(mm, A.units());
  const E = () => K.elevOf(A.S.level);
  const items = () => catalogItems(modelFamilies());
  const byId = (id) => items().find((x) => x.id === id) || null;
  const nameOf = (it) => (it.fam ? it.fam.name : it.type === 'equipment' ? UT('mep.eq.kind.' + it.kind) : it.type === 'inline' ? t('mep.valve.' + it.kind) : it.type === 'run' ? t('mep.cat.run.' + it.kind) : t('mep.cat.fit.' + it.kind));
  const valsOf = (it) => Q.vals.get(it.id) || defaultsOf(it);
  /** The values an item is shown and placed with under the size and capacity filters; null when it does not fit them. */
  function filtered(it) {
    let v = valsOf(it);
    if (Q.cap) v = withCapacity(it, v, Q.cap);
    return v && (Q.size ? withSize(it, v, Q.size) : v);
  }
  const sizeText = (s) => (s[0] === 'p' ? (isMetric(A.units()) ? 'DN' + (STEEL[s.slice(2)]?.[3] ?? s.slice(2)) : s.slice(2) + '"') : 'Ø' + L(Number(s.slice(2))));   // i18n-ignore: size marks
  const dims = (s) => (s ? L(s.w) + ' × ' + L(s.d) + ' × ' + L(s.h) : '');   // i18n-ignore: size marks

  // ---- what the selection could take ----
  function selection() {
    let keys = [];
    try { keys = A.selectedKeys() || []; } catch (e) { return null; }
    for (const k of keys) {
      const r = K.runOfKey(k);
      if (r) return { run: r, ports: [{ kind: r.kind, system: r.system, size: r.sec?.od || r.sec?.w, nominal: r.kind === 'pipe' ? r.size : '', direction: 'both', axis: [1, 0, 0], at: [0, 0, 0] }] };
      const eq = K.EQ()?.state.eqs.find((x) => A.kb() + x.id === k);
      if (eq) return { ports: eq.ports };
    }
    return null;
  }
  function fitsSelection(it, v, sel) {
    if (it.type === 'equipment') return sel.ports.some((p) => { const m = mate(it, v, p); if (!m) return false; const s = preview(it, m.values)?.ports.find((q) => q.name === m.port); return !!s && Math.abs((s.size || 0) - p.size) < 2; });
    const kinds = new Set(sel.ports.map((p) => p.kind));
    if (it.type === 'inline') return !!sel.run && kinds.has(it.fam ? preview(it, v)?.ports[0]?.kind : INLINE[it.kind].on);
    if (it.type === 'run') return kinds.has(runOf(it).kind);
    return !!sel.run;
  }
  function shown() {
    const q = Q.q.trim().toLowerCase(), sel = Q.fits ? selection() : null;
    let list = items();
    if (Q.group === 'favorites') list = list.filter((x) => Q.fav.includes(x.id));
    else if (Q.group === 'recent') list = Q.recent.map((id) => list.find((x) => x.id === id)).filter(Boolean);
    else if (Q.group !== 'all') list = list.filter((x) => x.group === Q.group);
    return list.filter((it) => {
      if (Q.maker && (Q.maker === '*' ? !it.generic : it.maker !== Q.maker)) return false;
      if (q && !nameOf(it).toLowerCase().includes(q) && !String(it.fam?.model || '').toLowerCase().includes(q)) return false;
      const v = filtered(it);
      if (!v) return false;
      return !sel || fitsSelection(it, v, sel);
    });
  }

  // ---- the panel ----
  function options(sel, list, value) { sel.replaceChildren(...list.map(([v, l]) => el('option', { value: v }, l))); sel.value = list.some(([v]) => v === value) ? value : ''; }
  function fillFilters() {
    const all = items(), sizes = new Set(), caps = new Set(), makers = new Set();
    for (const it of all) {
      for (const s of sizesOf(it, defaultsOf(it))) sizes.add(s);
      if (it.type === 'equipment' && !it.fam) for (const [key, type] of fieldsOf(it)) if (type === 'nps' && key === 'size') for (const n of Object.keys(STEEL)) sizes.add('p:' + n);
      for (const c of capacitiesOf(it)) caps.add(c);
      if (it.maker) makers.add(it.maker);
    }
    const num = (s) => { const [a, b = '1'] = String(s).split('-'); const f = (x) => { const [n, d] = x.split('/'); return Number(n) / Number(d || 1); }; return String(s).includes('-') ? f(a) + f(b) : f(a); };
    const sorted = [...sizes].sort((a, b) => (a[0] === b[0] ? num(a.slice(2)) - num(b.slice(2)) : a[0] === 'p' ? -1 : 1));
    options(sizeSel, [['', t('mep.cat.size.any')], ...sorted.map((s) => [s, t(s[0] === 'p' ? 'mep.cat.size.pipe' : 'mep.cat.size.duct', { size: sizeText(s) })])], Q.size);
    options(capSel, [['', t('mep.cat.cap.any')], ...[...caps].sort((a, b) => a - b).map((c) => [c, t('mep.cat.cap.kw', { kw: c })])], Q.cap);
    options(makerSel, [['', t('mep.cat.maker.any')], ['*', t('mep.cat.maker.generic')], ...[...makers].sort().map((m) => [m, m])], Q.maker);
    Q.size = sizeSel.value; Q.cap = capSel.value; Q.maker = makerSel.value;
  }
  function picture(it, v, w, h, attrs = {}) {
    const c = el('canvas', { width: w, height: h, role: 'img', 'aria-label': nameOf(it), ...attrs });
    paint(c, preview(it, v), { az: -0.7, el: 0.5, ports: Q.view !== 'list' });
    return c;
  }
  function renderGrid() {
    if (!panel) return;
    const list = shown();
    grid.dataset.view = Q.view;
    grid.replaceChildren(...list.map((it) => {
      const v = filtered(it), big = Q.view === 'large' ? [300, 200] : Q.view === 'compact' ? [180, 130] : [96, 72];
      const shape = preview(it, v);
      const card = el('div', { className: 'bc-mcat-card', role: 'button', tabIndex: 0, 'data-mcat-item': it.id, 'aria-pressed': Q.sel === it.id ? 'true' : 'false', title: t('mep.cat.draghint') },
        picture(it, v, big[0], big[1], { 'data-mcat-pic': '' }),
        el('span', { className: 'bc-mcat-name' }, nameOf(it), it.maker ? el('span', { className: 'bc-sub' }, ' ' + it.maker) : null),
        el('span', { className: 'bc-sub bc-mcat-dims' }, it.type === 'equipment' ? dims(shape) : sizesOf(it, v).map(sizeText).join(', ')));
      card.addEventListener('pointerdown', (e) => startDrag(e, it, card));
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(it.id); } });
      return card;
    }));
    if (!list.length) grid.append(el('p', { className: 'bc-sub', 'data-mcat-none': '' }, t(Q.group === 'mine' ? 'mep.cat.none.mine' : 'mep.cat.none')));
  }
  function select(id) {
    Q.sel = id; Q.zoom = 1;
    for (const c of grid.querySelectorAll('[data-mcat-item]')) c.setAttribute('aria-pressed', c.dataset.mcatItem === id ? 'true' : 'false');
    renderDetail();
  }
  function fieldInput(it, v, [key, type]) {
    const label = it.type === 'run' || it.type === 'fitting' ? t('mep.cat.f.' + key) : t('mep.eq.f.' + key.toLowerCase());
    const set = (val) => { Q.vals.set(it.id, { ...v, [key]: val }); if (Q.size && key !== 'system') { Q.size = ''; sizeSel.value = ''; } if (Q.cap && (key === 'capacity' || key === 'load')) { Q.cap = ''; capSel.value = ''; } renderGrid(); renderDetail(); };
    if (type === 'len') {
      const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 6, value: L(v[key]), 'data-mcat-f': key, 'aria-label': label });
      i.addEventListener('change', () => { const mm = parseLen(i.value, A.units()); if (Number.isFinite(mm) && mm >= 10) set(mm); else { A.host.status(lenWhy(t), true); i.value = L(v[key]); } });
      return el('label', {}, el('span', {}, label), i);
    }
    let list;
    if (type === 'nps') list = Object.keys(STEEL).map((s) => [s, sizeText('p:' + s)]);
    else if (type === 'sys:pipe') list = Object.keys(PIPE_SYSTEMS).map((k) => [k, systemLabel('pipe', k)]);
    else if (type === 'sys:duct') list = Object.keys(DUCT_SYSTEMS).map((k) => [k, systemLabel('duct', k)]);
    else if (type.startsWith('choice:')) list = type.slice(7).split(',').map((c) => [c, key === 'outlets' || key === 'filter' ? c : t('mep.eq.c.' + c)]);
    else return null;
    const s = el('select', { className: 'bc-mb-select field-cc', 'data-mcat-f': key, 'aria-label': label }, ...list.map(([val, l]) => el('option', { value: val }, l)));
    s.value = v[key];
    s.addEventListener('change', () => set(s.value));
    return el('label', {}, el('span', {}, label), s);
  }
  function renderDetail() {
    const it = Q.sel && byId(Q.sel);
    detail.hidden = !it;
    if (!it) { detail.replaceChildren(); return; }
    const v = filtered(it) || valsOf(it), shape = preview(it, v);
    const c = el('canvas', { width: 600, height: 380, 'data-mcat-view': '', role: 'img', 'aria-label': t('mep.cat.turn', { name: nameOf(it) }), tabIndex: 0 });
    const redraw = () => paint(c, shape, { az: Q.az, el: Q.el, zoom: Q.zoom });
    let from = null;
    c.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY, Q.az, Q.el]; c.setPointerCapture(e.pointerId); e.preventDefault(); });
    c.addEventListener('pointermove', (e) => { if (!from) return; Q.az = from[2] + (e.clientX - from[0]) * 0.012; Q.el = Math.max(-1.55, Math.min(1.55, from[3] + (e.clientY - from[1]) * 0.012)); redraw(); });
    c.addEventListener('pointerup', () => { from = null; });
    c.addEventListener('wheel', (e) => { e.preventDefault(); Q.zoom = Math.max(0.4, Math.min(6, Q.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); redraw(); }, { passive: false });
    c.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.2], ArrowDown: [0, 0.2] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); Q.az += d[0]; Q.el += d[1]; redraw(); });
    const fav = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-mcat-fav': '', 'aria-pressed': Q.fav.includes(it.id) ? 'true' : 'false' }, t('mep.cat.favorite'));
    fav.addEventListener('click', () => { Q.fav = Q.fav.includes(it.id) ? Q.fav.filter((x) => x !== it.id) : [...Q.fav, it.id]; save(); renderDetail(); if (Q.group === 'favorites') renderGrid(); });
    const place = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-mcat-place': '', 'aria-pressed': Q.armed === it.id ? 'true' : 'false' }, t('mep.cat.place'));
    place.addEventListener('click', () => arm(Q.armed === it.id ? null : it.id));
    const fields = fieldsOf(it).filter(([, type]) => type !== 'fam').map((f) => fieldInput(it, v, f)).filter(Boolean);
    const info = [];
    if (shape) info.push(el('p', { className: 'bc-sub', 'data-mcat-dims': '' }, it.type === 'equipment' ? dims(shape) : t('mep.cat.schematic')));
    if (shape?.ports.length && it.type === 'equipment') info.push(el('p', { className: 'bc-sub', 'data-mcat-ports': '' }, t('mep.cat.ports', { n: shape.ports.length }) + ' ' + [...new Set(shape.ports.map((p) => systemLabel(p.kind, p.system)))].join(', ')));
    detail.replaceChildren(...[el('div', { className: 'bc-mcat-detail-head' }, el('strong', {}, nameOf(it)), fav), c,
      shape ? null : el('p', { className: 'bc-input-err' }, t('mep.eq.err.fit')), ...info,
      el('div', { className: 'bc-mcat-fields' }, ...fields), el('p', { className: 'bc-mcat-actions' }, place), el('p', { className: 'bc-sub' }, t(it.generic ? 'mep.cat.generic' : 'mep.oem.asplaced'))].filter(Boolean));
    redraw();
  }
  function build() {
    const search = el('input', { type: 'search', className: 'bc-input', 'data-mcat-search': '', placeholder: t('mep.cat.search'), 'aria-label': t('mep.cat.search'), value: Q.q });
    search.addEventListener('input', () => { Q.q = search.value; renderGrid(); });
    const view = el('select', { className: 'bc-mb-select field-cc', 'data-mcat-viewmode': '', 'aria-label': t('mep.cat.view') }, ...['large', 'compact', 'list'].map((v) => el('option', { value: v }, t('mep.cat.view.' + v))));
    view.value = Q.view;
    view.addEventListener('change', () => { Q.view = view.value; save(); renderGrid(); });
    const chips = el('div', { className: 'bc-mcat-chips', role: 'group', 'aria-label': t('mep.cat.groups') });
    for (const g of ['all', ...GROUPS, 'favorites', 'recent']) {
      const b = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-mcat-group': g, 'aria-pressed': Q.group === g ? 'true' : 'false' }, t('mep.cat.g.' + g));
      b.addEventListener('click', () => { Q.group = g; for (const x of chips.children) x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); if (Q.sel && !shown().some((i) => i.id === Q.sel)) { Q.sel = null; renderDetail(); } renderGrid(); });
      chips.append(b);
    }
    const filter = (attr, key, label) => { const s = el('select', { className: 'bc-mb-select field-cc', [attr]: '', 'aria-label': label }); s.addEventListener('change', () => { Q[key] = s.value; renderGrid(); renderDetail(); }); return s; };
    sizeSel = filter('data-mcat-size', 'size', t('mep.cat.size'));
    capSel = filter('data-mcat-cap', 'cap', t('mep.cat.cap'));
    makerSel = filter('data-mcat-maker', 'maker', t('mep.cat.maker'));
    const fits = el('input', { type: 'checkbox', 'data-mcat-fits': '' });
    fits.checked = Q.fits;
    fits.addEventListener('change', () => { Q.fits = fits.checked; renderGrid(); if (Q.fits && !selection()) A.host.status(t('mep.cat.fits.none')); });
    const close = el('button', { type: 'button', className: 'bc-mcat-x', 'data-mcat-close': '', 'aria-label': t('mep.cat.close'), title: t('mep.cat.close') }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }));
    close.addEventListener('click', () => toggle(false));
    detail = el('div', { className: 'bc-mcat-detail', 'data-mcat-detail': '', hidden: true });
    grid = el('div', { className: 'bc-mcat-grid', 'data-mcat-grid': '' });
    panel = el('aside', { className: 'bc-mcat dlg-cc', 'data-mcat': '', 'aria-label': t('mep.cat.title') },
      el('div', { className: 'bc-mcat-head' }, el('strong', {}, t('mep.cat.title')), close),
      el('div', { className: 'bc-mcat-bar' }, search, view), chips,
      el('div', { className: 'bc-mcat-filters' }, sizeSel, capSel, makerSel, el('label', { className: 'bc-mcat-check' }, fits, ' ', t('mep.cat.fits'))),
      el('div', { className: 'bc-mcat-scroll' }, detail, grid, el('p', { className: 'bc-sub' }, t('mep.cat.draghint'))));
    movable(panel.firstChild);
    A.root.append(panel);
    if (Q.pos) place(Q.pos[0], Q.pos[1]);
    fillFilters();
  }
  /** The panel is dragged by its head, out of the way of the part of the drawing being worked on. */
  function place(x, y) {
    Q.pos = [Math.max(0, Math.min(window.innerWidth - 80, x)), Math.max(0, Math.min(window.innerHeight - 60, y))];
    Object.assign(panel.style, { left: Q.pos[0] + 'px', top: Q.pos[1] + 'px', right: 'auto', bottom: 'auto', height: Math.max(200, window.innerHeight - Q.pos[1] - 40) + 'px' });
  }
  function movable(head) {
    let from = null;
    head.addEventListener('pointerdown', (e) => { if (e.button !== 0 || e.target.closest('button')) return; const r = panel.getBoundingClientRect(); from = [e.clientX - r.left, e.clientY - r.top]; head.setPointerCapture(e.pointerId); e.preventDefault(); });
    head.addEventListener('pointermove', (e) => { if (from) place(e.clientX - from[0], e.clientY - from[1]); });
    head.addEventListener('pointerup', () => { from = null; });
  }
  function toggle(on = !Q.open, group = null) {
    Q.open = on;
    if (group) Q.group = group;
    if (!on) { arm(null); endDrag(); panel?.remove(); panel = null; }
    else {
      if (!A.ed()) { Q.open = false; A.host.status(t('mep.spec.err.nomodel'), true); return; }
      panel?.remove(); build(); famSig = signature(); renderGrid(); renderDetail();
    }
    for (const b of document.querySelectorAll('[data-mcat-open]')) b.setAttribute('aria-pressed', Q.open ? 'true' : 'false');
  }

  // ---- where the pointer is ----
  const inRect = (r, x, y) => !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  function whereIs(x, y) {
    const hit = document.elementFromPoint(x, y);
    if (hit?.closest?.('[data-mcat]')) return null;
    if (hit?.closest?.('[data-plan-wrap]') && inRect(modelUi.planRect(), x, y)) return 'plan';
    const V = A.host.view3d?.();
    if (V?.canvas && hit === V.canvas) return '3d';
    return null;
  }
  /** Client position of a point { x, y, z above the level } in the plan or the 3D view. */
  function projector(where) {
    if (where === 'plan') { const pv = A.pv(), r = pv.canvas.getBoundingClientRect(); return (p) => { const s = pv.toScreen([p[0], p[1]]); return { x: r.left + s.x, y: r.top + s.y }; }; }
    const V = A.host.view3d(), e0 = E();
    return (p) => V.project([p[0], p[1], e0 + p[2]]);
  }
  function pointAt(where, x, y, z) {
    if (where === 'plan') { const p = modelUi.planPoint(x, y); if (!p) return null; const s = A.snapFrom(p, null, null).p; return [s[0], s[1], z]; }
    const q = rayZ(A.host.view3d().ray({ clientX: x, clientY: y }), E() + z);
    return q ? [Math.round(q[0]), Math.round(q[1]), z] : null;
  }
  /** The free ports of equipment and the open ends of runs on this level (heights above it). */
  function targets() {
    const out = [];
    for (const q of K.EQ()?.ports3d() || []) if (q.free) out.push({ ...q.port, at: q.port.at.slice(), eq: q.eq });
    for (const r of K.runs()) {
      if (!K.visible(r) || r.verts.length < 2) continue;
      const dz = K.elevOf(r.storey) - E();
      for (const k of [0, 1]) {
        if (r.ends?.[k]) continue;
        const a = r.verts[k ? r.verts.length - 1 : 0], b = r.verts[k ? r.verts.length - 2 : 1];
        const at = [a[0], a[1], a[2] + dz], l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1;
        if (out.some((o) => Math.hypot(o.at[0] - at[0], o.at[1] - at[1], o.at[2] - at[2]) < 2)) continue;
        out.push({ at, axis: [(a[0] - b[0]) / l, (a[1] - b[1]) / l, (a[2] - b[2]) / l], kind: r.kind, system: r.system, size: r.sec.od || r.sec.w, nominal: r.kind === 'pipe' ? r.size : '', direction: 'both', run: r, end: k });
      }
    }
    return out;
  }
  function nearTarget(where, x, y, ok) {
    const proj = projector(where);
    let best = null;
    for (const q of targets()) {
      if (!ok(q)) continue;
      const s = proj(q.at);
      if (!s) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d <= SNAP_PX && (!best || d < best.d)) best = { d, q };
    }
    return best?.q || null;
  }
  function nearRun(where, x, y, kind) {
    const proj = projector(where);
    let best = null;
    for (const r of K.runs()) {
      if ((kind && r.kind !== kind) || !K.visible(r)) continue;
      const dz = K.elevOf(r.storey) - E(), pl = r.verts.map((v) => [v[0], v[1], v[2] + dz]);
      const h = nearestOnPolyline(pl, proj, [x, y], SNAP_PX);
      if (h && (!best || h.d < best.d)) { const a = along(r, h.p); best = { d: h.d, r, s: a.s, p: h.p }; }
    }
    return best;
  }
  /** What a drop at (x, y) would do: { where, p, z, target?, run?, mate?, ok, text }. */
  function resolve(it, x, y, alt = false) {
    const where = whereIs(x, y);
    if (!where) return null;
    const v = filtered(it) || valsOf(it), res = { where, it, v, ok: false, text: '' };
    if (it.type === 'equipment') {
      const z = it.fam ? 0 : K.zOf(it.kind);
      const q = nearTarget(where, x, y, (c) => !!mate(it, v, c, Q.rot));
      if (q) { res.target = q; res.mate = mate(it, v, q, Q.rot); res.p = [res.mate.x, res.mate.y, res.mate.z]; res.ok = true; res.text = t('mep.cat.hud.snap', { name: nameOf(it) }); return res; }
      if (!alt && cutHere(it, v, x, y, res)) return res;
      res.p = pointAt(where, x, y, z);
      if (!res.p) return null;
      res.ok = !!preview(it, v); res.text = nameOf(it) + '\n' + t('mep.hud.z', { z: L(z) }) + ' · ' + Math.round(Q.rot) + '°';
      return res;
    }
    if (it.type === 'inline') {
      const kind = it.fam ? preview(it, v)?.ports[0]?.kind : INLINE[it.kind].on;
      const h = nearRun(where, x, y, kind);
      const fit = h && inlineFits(h.r, it.fam ? { kind: OEM_KIND, fam: it.fam.id } : { kind: it.kind });
      if (h && fit) { res.run = h; res.p = h.p; res.ok = true; res.text = nameOf(it) + '\n' + L(h.s); }
      else { res.p = pointAt(where, x, y, 0); res.text = t(kind === 'duct' ? 'mep.err.noduct' : 'mep.err.nopipe'); }
      return res.p ? res : null;
    }
    if (it.type === 'run') {
      const kind = runOf(it).kind;
      const q = nearTarget(where, x, y, (c) => c.kind === kind);
      const h = q ? null : nearRun(where, x, y, kind);
      if (q) { res.target = q; res.p = q.at; res.text = t('mep.cat.hud.start', { name: nameOf(it) }); }
      else if (h) { res.run = h; res.p = h.p; res.text = t('mep.cat.hud.branch'); }
      else { res.p = pointAt(where, x, y, K.opts(kind).z); res.text = nameOf(it); }
      res.ok = !!res.p;
      return res.ok ? res : null;
    }
    if (it.kind === 'elbow90' || it.kind === 'elbow45') {
      const q = nearTarget(where, x, y, (c) => !!c.run);
      if (q) { res.target = q; res.p = q.at; res.ok = true; res.text = nameOf(it); res.drop = [x, y]; }
      else { res.p = pointAt(where, x, y, 0); res.text = t('mep.cat.err.openend'); }
    } else {
      const h = nearRun(where, x, y, null);
      if (h) { res.run = h; res.p = h.p; res.ok = true; res.text = nameOf(it) + '\n' + L(h.s); }
      else { res.p = pointAt(where, x, y, 0); res.text = t('mep.cat.err.onrun'); }
    }
    return res.p ? res : null;
  }

  /** MW.1701: a unit with two connections in line over the middle of a run: it cuts the run there (or says why it cannot). */
  function cutHere(it, v, x, y, res) {
    const kind = it.fam ? 'oem' : it.kind, f = unitFrame(kind, v);
    if (!f.ok) return false;
    const h = nearRun(res.where, x, y, f.kind) || nearRun(res.where, x, y, null);
    if (!h) return false;
    try {
      const plan = planInline({ run: h.r, runs: K.runs(), eqs: K.EQ()?.state.eqs || [], s: Math.round(h.s), kind, values: v, units: A.units() });
      res.cut = { run: h.r.guid, s: Math.round(h.s), kind, plan };
      res.run = h; res.ok = true;
      const u = plan.unit, dz = K.elevOf(h.r.storey) - E();
      res.mate = { x: u.x, y: u.y, z: u.z + dz, rot: u.rot, values: u.values };
      res.p = [u.x, u.y, u.z + dz];
      res.text = IT('mep.eq.hud.inline', { name: nameOf(it) });
    } catch (e) {
      if (!e.key) throw e;
      res.p = h.p; res.ok = false; res.text = IT(e.key, e.fill || {});
    }
    return true;
  }

  // ---- the ghost ----
  function ghostShape(res) {
    const out = { lines: [], points: [], solid: [] };
    if (res.it.type !== 'equipment') return out;
    const s = preview(res.it, res.mate?.values || res.v);
    if (!s) return out;
    const b = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (let i = 0; i < s.mesh.positions.length; i++) { const k = i % 3; b[0][k] = Math.min(b[0][k], s.mesh.positions[i]); b[1][k] = Math.max(b[1][k], s.mesh.positions[i]); }
    const rot = (res.mate ? res.mate.rot : Q.rot) * D2R, c = Math.cos(rot), sn = Math.sin(rot);
    const at = (x, y, z) => [res.p[0] + x * c - y * sn, res.p[1] + x * sn + y * c, res.p[2] + z];
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => [b[i][0], b[j][1]]);
    for (let i = 0; i < 4; i++) {
      const a = corners[i], n = corners[(i + 1) % 4], lo = at(a[0], a[1], b[0][2]), lo2 = at(n[0], n[1], b[0][2]), hi = at(a[0], a[1], b[1][2]), hi2 = at(n[0], n[1], b[1][2]);
      out.lines.push([lo[0], lo[1], lo2[0], lo2[1]]);
      out.solid.push([...lo, ...lo2], [...hi, ...hi2], [...lo, ...hi]);
    }
    for (const p of s.ports) out.points.push(at(p.at[0], p.at[1], p.at[2]));
    return out;
  }
  function showGhost(res) {
    const had3d = Q.ghost?.where === '3d';
    Q.ghost = res ? { ...res, shape: ghostShape(res) } : null;
    const V = A.host.view3d?.();
    if (Q.ghost?.where === '3d' && V) {
      const e0 = E(), up = (s) => [s[0], s[1], s[2] + e0, s[3], s[4], s[5] + e0];
      V.draw({ lines: Q.ghost.shape.solid.map(up), dashed: [], marks: [[res.p[0], res.p[1], res.p[2] + e0, res.target || res.run ? 160 : 90], ...Q.ghost.shape.points.map((p) => [p[0], p[1], p[2] + e0, 60])] });
    } else if (had3d && V) V.draw(null);
    A.drawOverlay();
  }

  // ---- doing it ----
  function used(it) { Q.recent = [it.id, ...Q.recent.filter((x) => x !== it.id)].slice(0, 12); save(); if (Q.group === 'recent') renderGrid(); }
  const commit = (op, label, verb = 'model.verb.placed') => K.commit(op, { label, verb: t(verb) });
  const say = (text, bad) => setTimeout(() => A.host.status(text, bad), 0);
  function drop(res) {
    if (!res) return false;
    const { it, v } = res, name = nameOf(it);
    if (!res.ok) { A.host.status(res.text, true); return false; }
    const levelGuid = K.levelGuid();
    if (it.type === 'equipment' && res.cut) {
      let made;
      try { made = inlineOnRun(new ModelWriter(A.ed().W, A.ed().api, A.ed().mid), { run: res.cut.run, s: res.cut.s, kind: res.cut.kind, values: v, units: A.units(), name }); }
      catch (e) { A.host.status(IT(e.key || 'model.err.failed', { ...(e.fill || {}), why: e.message }), true); return false; }
      commit(made.op, name);
      say(IT('mep.eq.done.inline', { name }));
    } else if (it.type === 'equipment') {
      const m = res.mate, kind = it.fam ? 'oem' : it.kind, q = res.target;
      const guid = new ModelWriter(A.ed().W, A.ed().api, A.ed().mid).gid();
      const ops = [placeEquipment({ guid, storey: levelGuid, kind, values: m ? m.values : v, x: res.p[0], y: res.p[1], z: res.p[2], rot: m ? m.rot : Q.rot, name })];
      // an open run end that takes the piece is fixed to its port, so the run follows the piece
      if (q?.run) { const ends = (q.run.ends || [null, null]).slice(); ends[q.end] = { eq: guid, port: m.port }; ops.push(changeRun(q.run.guid, { ends })); }
      commit(ops.length > 1 ? chainOps(ops) : ops[0], name);
      if (q) say(t('mep.cat.done.snap', { name }));
    } else if (it.type === 'inline') {
      const vv = it.fam ? { kind: OEM_KIND, fam: it.fam.id } : { kind: it.kind };
      const fit = it.fam ? sizeFits(it.fam, res.run.r.sec) : null;
      commit(addValve(res.run.r.guid, res.run.s, vv.kind, vv.fam), name);
      if (fit && !fit.ok) say(t('mep.oem.warn.size', { name, have: fit.nominal || fit.have, want: res.run.r.sec.label }), true);
    } else if (it.type === 'run') startRun(it, v, res);
    else if (it.kind === 'tee') startRun(null, null, res);
    else if (it.kind === 'reducer') { if (!reducer(v, res.run)) return false; }
    else if (!elbow(it.kind === 'elbow90' ? 90 : 45, res)) return false;
    used(it);
    return true;
  }
  function startRun(it, v, res) {
    const run = res.run?.r, q = res.target, kind = run ? run.kind : it ? runOf(it).kind : 'pipe';
    A.setTool(kind);
    const R = K.R;
    R.pts = []; R.ends = [null, null]; R.snapPort = null; R.snapRun = null;
    if (q?.eq) R.snapPort = { d: 0, eq: q.eq, port: q };
    else if (q?.run) { K.takeFromPort(q); R.snapRun = { r: q.run, z: q.at[2], kind: 'end' }; }
    else if (run) {
      K.takeFromPort({ kind, system: run.system, nominal: run.size, size: run.sec.od || run.sec.w, shape: run.shape, w: run.w, h: run.h, ...(kind === 'duct' ? { size: run.w, h: run.h } : {}) });
      R.snapRun = { r: run, z: res.run.p[2], kind: 'mid' };
    } else {
      const r = runOf(it);
      if (r.kind === 'pipe') K.takeFromPort({ kind, system: v.system, nominal: v.size, size: npsOd(v.size) });
      else { K.takeFromPort({ kind, system: v.system, shape: r.shape, size: Number(v.w), h: Number(v.h || v.w) }); K.R.duct.flex = !!r.flex; }
      K.opts().z = res.p[2];
    }
    K.addPoint([res.p[0], res.p[1]]);
    say(t(run ? 'mep.cat.done.branch' : 'mep.cat.done.run'));
  }
  function reducer(v, hit) {
    const r = hit.r, cut = splitRun(r, hit.s);
    if (!cut) { A.host.status(t('mep.cat.err.onrun'), true); return false; }
    let next;
    if (r.kind === 'pipe') {
      const od = (s) => pipeSize(r.mat, r.cls, s)?.od || 0, sizes = sizesFor(r.mat, r.cls).filter((s) => od(s)).sort((a, b) => od(a) - od(b));
      let size = sizes.includes(v.to) ? v.to : null;
      if (!size || size === r.size) size = sizes[sizes.indexOf(r.size) - 1];
      if (!size) { A.host.status(t('mep.cat.err.size'), true); return false; }
      next = { size };
    } else {
      const w = Number(v.ductto);
      if (!(w >= 50) || w === r.w) { A.host.status(t('mep.cat.err.size'), true); return false; }
      next = { w, h: r.shape === 'round' ? w : Math.min(r.h, w) };
    }
    const level = A.S.data.levels.find((l) => l.id === r.storey)?.guid || K.levelGuid();
    const spec = { storey: level, kind: r.kind, system: r.system, ...(r.kind === 'pipe' ? { mat: r.mat, cls: r.cls, size: r.size, slope: r.slope, insulation: r.insulation || 0, cutFrom: r.guid } : { shape: r.shape, flex: r.flex, w: r.w, h: r.h, flow: r.flow || 0, slope: r.slope, insulation: r.insulation || 0 }), ...next, ...cut.b };
    commit(chainOps([changeRun(r.guid, cut.a), placeRun(spec)]), t('mep.cat.fit.reducer'));
    return true;
  }
  function elbow(angle, res) {
    const q = res.target, r = q.run, proj = projector(res.where);
    const P = r.points, prev = P[q.end ? P.length - 2 : 1];
    // which side: the side of the run the piece was dropped on, seen on screen
    const a = proj([prev[0], prev[1], q.at[2]]), b = proj(q.at), cross = (b.x - a.x) * (res.drop[1] - b.y) - (b.y - a.y) * (res.drop[0] - b.x);
    const sign = cross > 0 ? -1 : 1, od = r.sec.od || r.sec.w;
    const pts = elbowPoints({ points: P }, q.end, angle, sign, Math.max(400, od * 6));
    if (!pts) { A.host.status(t('mep.cat.err.openend'), true); return false; }
    const valves = q.end ? r.valves : r.valves.map((x) => ({ ...x, s: x.s + Math.max(400, od * 6) }));
    commit(changeRun(r.guid, { points: pts, valves }), t('mep.cat.fit.elbow' + angle));
    return true;
  }

  // ---- dragging and arming ----
  function startDrag(e, it, card) {
    if (e.button !== 0) return;
    const pic = e.target.matches?.('[data-mcat-pic]') ? e.target : null;
    Q.drag = { it, x: e.clientX, y: e.clientY, pic, az: -0.7, turned: false, flying: false, chip: null, card };
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', endDrag, true);
    e.preventDefault();
  }
  function onMove(e) {
    const d = Q.drag;
    if (!d) return;
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6;
    if (!d.flying) {
      // inside the picture the drag turns it; out of the picture it takes the piece with it
      if (d.pic && inRect(d.pic.getBoundingClientRect(), e.clientX, e.clientY)) { if (moved) { d.turned = true; paint(d.pic, preview(d.it, filtered(d.it)), { az: d.az + (e.clientX - d.x) * 0.02, el: 0.5 + (e.clientY - d.y) * 0.01 }); } return; }
      if (!moved) return;
      d.flying = true;
      d.chip = el('div', { className: 'bc-mcat-chip', 'aria-hidden': 'true' }, picture(d.it, filtered(d.it), 120, 90), el('span', {}, nameOf(d.it)));
      document.body.append(d.chip);
    }
    d.chip.style.left = e.clientX + 14 + 'px'; d.chip.style.top = e.clientY + 14 + 'px';
    d.last = [e.clientX, e.clientY];
    showGhost(resolve(d.it, e.clientX, e.clientY, e.altKey));
  }
  function onUp(e) {
    const d = Q.drag;
    if (!d) return;
    const res = d.flying ? resolve(d.it, e.clientX, e.clientY, e.altKey) : null;
    const tap = !d.flying && !d.turned;
    endDrag();
    if (tap) select(d.it.id);
    else if (res) drop(res);
  }
  function endDrag() {
    Q.drag?.chip?.remove();
    Q.drag = null;
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', endDrag, true);
    if (Q.ghost) showGhost(null);
  }
  /** Place: the next click on the plan or the 3D view puts the armed item there (no dragging needed). */
  function arm(id) {
    Q.armed = id;
    for (const b of panel?.querySelectorAll('[data-mcat-place]') || []) b.setAttribute('aria-pressed', id ? 'true' : 'false');
    const on = !!id;
    for (const ev of ['pointermove', 'pointerdown', 'pointerup', 'click', 'dblclick']) window[on ? 'addEventListener' : 'removeEventListener'](ev, armed, true);
    if (on) A.host.status(t('mep.cat.armed', { name: nameOf(byId(id)) })); else if (Q.ghost) showGhost(null);
  }
  function armed(e) {
    const it = Q.armed && byId(Q.armed);
    if (!it || e.button > 0 || !whereIs(e.clientX, e.clientY)) return;
    if (e.type === 'pointermove') { showGhost(resolve(it, e.clientX, e.clientY, e.altKey)); return; }
    e.stopImmediatePropagation(); e.preventDefault();
    if (e.type !== 'pointerup') return;
    const res = resolve(it, e.clientX, e.clientY, e.altKey);
    showGhost(null);
    if (res && drop(res)) arm(null);
    else if (res) A.host.status(res.text, true);
  }
  window.addEventListener('keydown', (e) => {
    if (!Q.open || (!Q.drag && !Q.armed)) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); endDrag(); arm(null); }
    else if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey && !e.target?.closest?.('input, textarea, select')) { e.preventDefault(); e.stopImmediatePropagation(); Q.rot = (Q.rot + 90) % 360; if (Q.drag?.last) showGhost(resolve(Q.drag.it, ...Q.drag.last)); }
  }, true);
  document.addEventListener('click', (e) => {
    const b = e.target?.closest?.('[data-mcat-open]');
    if (!b) return;
    const m = b.closest('details'); if (m) m.open = false;
    toggle(b.dataset.mcatOpen ? true : !Q.open, b.dataset.mcatOpen || null);
  });
  // "Fits selection" follows what is picked in the plan or the 3D view
  document.addEventListener('pointerup', (e) => { if (Q.open && Q.fits && !Q.drag && !e.target?.closest?.('[data-mcat]')) setTimeout(() => { if (Q.open) renderGrid(); }, 60); }, true);
  const signature = () => modelFamilies().map((f) => f.id + '@' + f.rev).join() + '|' + A.units();

  A = modelUi.extend({
    tools: [],
    refresh() { if (Q.open && signature() !== famSig) { famSig = signature(); fillFilters(); renderGrid(); renderDetail(); } },
    overlay(o) {
      const g = Q.ghost;
      if (!g || g.where !== 'plan') return;
      o.lines.push(...g.shape.lines);
      for (const p of g.shape.points) o.points.push([p[0], p[1]]);
      o.snap = { p: [g.p[0], g.p[1]], kind: g.target ? 'end' : g.run ? 'mid' : 'free' };
      o.hud = { p: [g.p[0], g.p[1]], text: g.text };
    },
  });
  const api = { state: Q, toggle, items, resolve, drop, select, arm, shown: () => shown().map((x) => x.id), targets, nameOf };
  if (typeof window !== 'undefined') window.bimcraftCatalog = api;   // for tests
  return api;
}
