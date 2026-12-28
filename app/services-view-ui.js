/* SPDX-License-Identifier: Apache-2.0 */
/**
 * services-view-ui.js — the Services view button, its storey bar and its legend (MW.1704). services-view.js reads the model.
 *
 *   mountServicesView({ ST, ui, root, status, models, syncVis, treeView }) → { on(), get(), set(spec|null), reset(), refresh(), forPicture(spec) }
 *     ST.servicesView is this.
 *     get()  → { storey: GlobalId | null, hidden: [system names] } while on, else null (a saved view keeps it)
 *     set(x) → turn the view on as x says, or off (null)
 *
 * The view only changes the picture: what was hidden, isolated, which storeys showed and the colors are put back when it ends.
 * Color by and the Structure mode wait while it is on.
 */
import { t } from './i18n.js';
import * as WebIFC from './ifc/api.js';
import { el, num } from './ui-util.js';
import { lengthUnitMm } from './ifc-util.js';
import { readServices, levelsOf, NO_SYSTEM_COLOR } from './services-view.js';

export function mountServicesView(ctx) {
  const { ST, ui, root, status } = ctx;
  const btn = root.querySelector('[data-toggle="services"]');
  if (!btn) return null;
  const items = () => [...root.querySelectorAll('[data-services-item]')];
  let saved = null;            // what to put back; null = the view is off
  let data = null;             // { items: Map(key → record|null), where: Map(key → {mi, storey}), levels }
  let chosen = null;           // GlobalId of the storey on show; null = as the storeys are (All)
  let hidden = new Set();      // names of the systems switched off in the legend ('' = no system)
  let queued = false;
  let phase = null;            // the phase view in force while on: { show, ghost, pale } | null
  let phaseTouched = false;    // chosen while on: the Phases section draws it again when the view ends
  ST.openModels = ctx.models;   // explode-ui.js reads each model's own engine
  const on = () => !!saved;
  const viewer = () => ST.viewer;

  const bar = el('div', { className: 'bc-svcbar', 'data-svcbar': '', role: 'group', tabIndex: 0, 'aria-label': t('svc.bar'), hidden: true });
  (root.querySelector('[data-explodebar]')?.parentElement || root).append(bar);

  /** The open models as the 3D view draws them. */
  function open() {
    const v = viewer(), list = ctx.models();
    const out = [];
    for (const L of v.layers.values()) {
      const m = list.find((x) => x.mi === L.mi);
      const api = (m?.ifc || ST.ifc)?.api;
      if (api) out.push({ L, m, api, model: L.model });
    }
    return out;
  }
  function read() {
    const found = new Map(), where = new Map(), forLevels = [];
    for (const { L, m, api, model } of open()) {
      let r;
      try { r = readServices(api, WebIFC, model.modelID, model.classOf, model.keyBase || 0, model.readTrades?.() || null); } catch (e) { console.warn('services view:', e); continue; }   // i18n-ignore: a console note
      const drawn = new Set();
      for (const b of [...L.batches, ...(L.copyBatches || []), ...L.markers]) if (!b.space) for (const k of b.elems.ids) { drawn.add(k); if (r.items.has(k)) where.set(k, { mi: L.mi, storey: b.storey }); }
      for (const [k, rec] of r.items) if (drawn.has(k)) found.set(k, rec);
      let unit = 0.001, z = 0;
      try { unit = lengthUnitMm(api, model.modelID) / 1000; } catch (e) { /* millimetres */ }
      try { z = m ? ST.placesUi?.placeOf(m)?.z || 0 : 0; } catch (e) { z = 0; }
      const storeys = (model.storeys || []).filter((s) => L.storeyGroups.has(s.id)).map((s) => {
        let guid = '';
        try { guid = String(api.GetLine(model.modelID, s.id, false)?.GlobalId?.value || ''); } catch (e) { guid = ''; }
        return { id: s.id, name: s.name, elevation: s.elevation, guid };
      });
      forLevels.push({ mi: L.mi, unit, z, storeys });
    }
    return { items: found, where, levels: levelsOf(forLevels) };
  }

  const levelIndex = () => (chosen === null ? -1 : data.levels.findIndex((l) => l.list.some((s) => s.guid === chosen)));
  const storeyShows = (mi, id) => viewer().layers.get(mi)?.storeyGroups.get(id)?.visible !== false;
  const nameOf = (rec) => (rec ? rec.name : '');

  function snapshot() {
    const out = [];
    for (const L of viewer().layers.values()) for (const [sid, g] of L.storeyGroups) out.push([L.mi, sid, g.visible]);
    return out;
  }
  /** The storey checkboxes of a single model say what is drawn. */
  function syncBoxes() {
    for (const box of ui.storeyList?.querySelectorAll('input[data-storey]') || []) {
      const v = viewer(), m = ST.multiTree?.on?.() ? null : [...v.layers.keys()][0] ?? 0;
      if (m !== null) box.checked = storeyShows(ctx.cur?.()?.mi ?? m, Number(box.dataset.storey));
    }
  }
  function showStoreys(all = false) {
    const i = levelIndex();
    if (i < 0 && !all) return;
    const keep = i < 0 ? null : new Set(data.levels[i].list.map((s) => s.mi + ':' + s.id));
    for (const L of viewer().layers.values()) for (const sid of L.storeyGroups.keys()) viewer().setStoreyVisible(sid, !keep || keep.has(L.mi + ':' + sid), L.mi);
  }

  /** Draw the view as it stands: services solid in their color, the rest pale, hidden systems and other storeys left out. */
  function apply(all = false) {
    const v = viewer(), keys = [...data.items.keys()];
    // a phase view: what it ghosts is pale, what it leaves out is not drawn
    const show = phase && new Set(phase.show), pale = phase && new Set(phase.ghost);
    const gone = show ? [...v.allKeys()].filter((k) => !show.has(k) && !pale.has(k) && !phase.pale) : [];
    v.vis.isolate(show ? keys.filter((k) => show.has(k)) : keys, { ghost: true });
    v.vis.setServicesOff([...gone, ...keys.filter((k) => hidden.has(nameOf(data.items.get(k))))]);
    showStoreys(all);
    v.setServiceColors(new Map(keys.map((k) => [k, data.items.get(k)?.color || NO_SYSTEM_COLOR])));
    v.applyVisibility();
    syncBoxes();
    ctx.treeView?.sync?.(); ctx.syncVis?.();
    render();
  }

  function render() {
    bar.hidden = !on();
    btn.setAttribute('aria-pressed', String(on()));
    for (const b of items()) b.setAttribute('aria-checked', String(on()));
    if (!on()) return;
    const i = levelIndex();
    const every = [...viewer().layers.values()].every((L) => [...L.storeyGroups.values()].every((g) => g.visible));
    const label = i >= 0 ? data.levels[i].name : t(every ? 'svc.all' : 'svc.some');
    const step = (dir, icon, key) => el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-svc-step': dir, title: t(key), 'aria-label': t(key), disabled: !data.levels.length, onClick: () => go(Number(dir)) }, el('i', { className: 'bi ' + icon, 'aria-hidden': 'true' }));
    const rows = new Map();
    let none = 0;
    for (const [k, rec] of data.items) {
      const w = data.where.get(k);
      if (!rec) none++;
      const name = nameOf(rec);
      let row = rows.get(name);
      if (!row) rows.set(name, row = { name, color: rec?.color || NO_SYSTEM_COLOR, order: rec ? rec.order : 1e9, n: 0 });
      if (w && storeyShows(w.mi, w.storey)) row.n++;
    }
    const list = [...rows.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    const focus = bar.contains(document.activeElement) ? document.activeElement.getAttribute('data-svc-step') || document.activeElement.getAttribute('data-svc-system') : null;
    bar.replaceChildren(
      el('div', { className: 'bc-svc-storey' },
        step('-1', 'bi-chevron-down', 'svc.down'),
        el('span', { className: 'bc-svc-name', 'data-svc-storey': '', 'aria-live': 'polite' }, label),
        step('1', 'bi-chevron-up', 'svc.up'),
        el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-svc-all': '', 'aria-pressed': String(i < 0 && every), onClick: allStoreys }, t('svc.all'))),
      el('ul', { className: 'bc-svc-legend', 'data-svc-legend': '' }, list.map((r) => el('li', {},
        el('button', { type: 'button', 'data-svc-system': r.name, 'aria-pressed': String(!hidden.has(r.name)), title: t('svc.toggle'), onClick: () => toggleSystem(r.name) },
          el('span', { className: 'bc-svc-sw', style: 'background:' + r.color, 'aria-hidden': 'true' }),
          el('span', { className: 'bc-svc-sys' }, r.name || t('svc.nosystem')),
          el('span', { className: 'n' }, num(r.n)))))),
      ...(none ? [el('p', { className: 'bc-sub', 'data-svc-none': '' }, t('svc.none', { n: none }))] : []));
    if (focus !== null) (bar.querySelector('[data-svc-step="' + CSS.escape(focus) + '"]') || bar.querySelector('[data-svc-system="' + CSS.escape(focus) + '"]'))?.focus();
  }

  /** One storey up (1) or down (-1); from All the first step goes to the lowest storey. */
  function go(dir) {
    if (!on() || !data.levels.length) return;
    let i = levelIndex();
    i = i < 0 ? 0 : Math.max(0, Math.min(data.levels.length - 1, i + dir));
    chosen = data.levels[i].list[0].guid;
    apply();
  }
  function allStoreys() { if (!on()) return; chosen = null; apply(true); }
  function toggleSystem(name) { if (!on()) return; if (hidden.has(name)) hidden.delete(name); else hidden.add(name); apply(); }

  function turnOn({ quiet = false } = {}) {
    const v = viewer();
    if (!v || ST.mode !== 'ifc' || !ST.model || v.box.isEmpty()) { status(t('svc.nomodel'), true); return false; }
    ST.modelUi?.need3d?.();
    data = read();
    if (!data.items.size) { status(t('svc.noservices')); data = null; return false; }
    ST.explodeUi?.suspendServices?.();
    saved = { vis: v.vis.toJSON(), storeys: snapshot(), editor: ST.editor };
    chosen = null; hidden = new Set(); phase = null; phaseTouched = false;
    apply();
    if (ST.phasesUi && ST.phasesUi.state.view !== 'all') { ST.phasesUi.changed(); phaseTouched = false; }   // the phase view in force applies here too
    ST.explodeUi?.sync?.();
    if (!quiet) status(t('svc.on'), false, true);
    return true;
  }
  function turnOff({ quiet = false, reset = false } = {}) {
    if (!saved) return;
    const v = viewer(), was = saved;
    saved = null; data = null; chosen = null; hidden = new Set();
    if (v) {
      v.setServiceColors(null);
      v.vis.setServicesOff([]);
      v.vis.load(was.vis);
      if (!reset) for (const [mi, sid, visible] of was.storeys) v.setStoreyVisible(sid, visible, mi);
      v.applyVisibility();
      if (!reset) syncBoxes();
    }
    render();
    if (!reset) ST.explodeUi?.resumeServices?.();
    if (!reset && phaseTouched) ST.phasesUi?.changed?.();
    phase = null; phaseTouched = false;
    ST.explodeUi?.sync?.();
    ctx.treeView?.sync?.(); ctx.syncVis?.();
    if (!quiet) status(t('svc.off'), false, true);
  }

  /** After an edit, a rebuild or a model added or taken out: read again and draw again. */
  function refresh() {
    if (!on() || queued) return;
    queued = true;
    setTimeout(() => {
      queued = false;
      if (!on()) return;
      if (saved.editor !== ST.editor && ctx.models().length < 2) { turnOff({ quiet: true, reset: true }); return; }
      data = read();
      if (chosen !== null && levelIndex() < 0) chosen = null;
      apply();
    }, 0);
  }

  /** The Phases section's view while this one is on (bundles-wire.js applyView). */
  function setPhase(v) { if (!on()) return; phase = v || null; phaseTouched = true; apply(); }

  /** What the view holds, for the assistant: storeys, systems with their counts on show, parts with no system. */
  function info() {
    if (!on()) return null;
    const systems = new Map();
    let none = 0;
    for (const [k, rec] of data.items) {
      const w = data.where.get(k), name = nameOf(rec);
      if (!rec) none++;
      const row = systems.get(name) || systems.set(name, { name, color: rec?.color || NO_SYSTEM_COLOR, count: 0, shown: !hidden.has(name) }).get(name);
      if (w && storeyShows(w.mi, w.storey)) row.count++;
    }
    const i = levelIndex();
    return { storey: i < 0 ? 'all' : data.levels[i].name, storeys: data.levels.map((l) => ({ guid: l.list[0].guid, name: l.name })), systems: [...systems.values()], none };
  }

  const get = () => (on() ? { storey: chosen, hidden: [...hidden] } : null);
  function set(spec, opts = {}) {
    if (!spec) { turnOff({ quiet: true }); return true; }
    if (!on() && !turnOn({ quiet: true })) return false;
    const had = chosen !== null;
    hidden = new Set(spec.hidden || []);
    chosen = spec.storey && data.levels.some((l) => l.list.some((s) => s.guid === spec.storey)) ? spec.storey : null;
    apply(had && chosen === null);
    if (opts.say) status(t('svc.on'), false, true);
    return true;
  }
  /** Draw the viewer as a saved view keeps it (a sheet's picture); returns what puts it back, or null. */
  function forPicture(spec) {
    const live = get();
    if (!live && !spec) return null;
    set(spec);
    return () => set(live);
  }

  const toggle = () => { if (on()) turnOff(); else turnOn(); };
  btn.addEventListener('click', toggle);
  for (const b of items()) b.addEventListener('click', () => { b.closest('details')?.removeAttribute('open'); toggle(); });
  bar.addEventListener('keydown', (e) => {
    if (e.key !== 'PageUp' && e.key !== 'PageDown') return;
    e.preventDefault(); e.stopPropagation();
    go(e.key === 'PageUp' ? 1 : -1);
  });
  // a checkbox of the storey list changed by hand: the bar says what shows now
  ui.storeyList?.addEventListener('change', () => { if (on()) { chosen = null; render(); } });
  window.addEventListener('bimcraft-changes', refresh);
  window.addEventListener('bimcraft-model-shown', refresh);

  const canvas = root.querySelector('[data-canvas]');
  if (canvas) canvas.servicesPicture = forPicture;
  const api = { on, get, set, reset: () => turnOff({ quiet: true, reset: true }), off: () => turnOff({ quiet: true }), phase: setPhase, info, refresh, forPicture, step: go, all: allStoreys };
  ST.servicesView = api;
  window.bimcraftServices = api;   // for tests
  return api;
}
