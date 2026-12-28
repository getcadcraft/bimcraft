/* SPDX-License-Identifier: Apache-2.0 */
/**
 * explode-ui.js — the Explode button and bar of the 3D view (0.14 MW.346). explode.js has the arithmetic, viewer3d.js setExplode draws
 * it; this wires the slider, the Gap and Out by fields, Walls outwards, Show services, Play and Back to the model.
 *
 *   mountExplode({ ST, root, status, stopPlacing }) → { get(), set(spec|null), open(), close(), sync() }   ST.explodeUi is this
 *     get()  → the spec {pct, gap, walls, services, wallOut, by, dir, off} while the slider is above 0 (or a trade is switched off),
 *              else null (a saved view keeps it). MW.1563: by 'trade' pulls the trades apart and switches each on or off (explode-trade.js)
 *     set(x) → show that spec (null = back in place), as a saved view does
 *     reset() → another file is being opened: back in place, the bar closed, and the next one starts with its own gap
 *     forPicture(spec|null) → draw the viewer as a saved view keeps it (for a sheet's picture, sheet-3d.js); returns what puts it back,
 *                    or null when nothing has to change. Also on the canvas as `explodePicture`.
 *
 * While the slider is above 0 the editor refuses placing, moving and deleting (ifc-edit.js `lock`): what is on screen is not where it is
 * in the model. Nothing in the model is written by any of this, so the file is not marked changed. Show services uses See-through
 * (vis.isolate with ghost) for the rest of the building and Show all ends it.
 */
import { t } from './i18n.js';
import { getDisplayUnits, fmtLen, parseLen } from './model-units.js';
import { normSpec, defaultGap, MAX_PCT } from './explode.js';
import { TRADES } from './explode-trade.js';
import * as WebIFC from './ifc/api.js';
import { readServices, isServiceClass } from './services-view.js';   // MW.1704: one reader of what a service is

const PLAY_MS = 2600;   // each way

export function mountExplode({ ST, root, status, stopPlacing, resection }) {
  const q = (s) => root.querySelector(s);
  const btn = q('[data-toggle="explode"]'), bar = q('[data-explodebar]');
  if (!btn || !bar) return null;
  const el = { range: q('[data-ex-range]'), pct: q('[data-ex-pct]'), gap: q('[data-ex-gap]'), walls: q('[data-ex-walls]'), out: q('[data-ex-out]'), services: q('[data-ex-services]'), play: q('[data-ex-play]'), back: q('[data-ex-back]'), note: q('[data-ex-note]'), by: q('[data-ex-by]'), dir: q('[data-ex-dir]'), trades: q('[data-ex-trades]') };
  let spec = normSpec({}), started = false, playing = 0, isolated = false, told = false;
  const rows = TRADES.map((id) => { const row = q('[data-ex-trade="' + id + '"]'); return row?.querySelector && { id, row, on: row.querySelector('[data-ex-on]'), count: row.querySelector('[data-ex-count]') }; }).filter(Boolean);
  const units = () => getDisplayUnits();
  const text = (m) => fmtLen(m * 1000, units(), { unit: true });

  /** A new file starts at 0 with a gap of one storey height (ifc-open-ui.js calls reset()). */
  function fresh() {
    if (started) return;
    started = true;
    spec = normSpec({ gap: defaultGap(ST.model?.storeys), wallOut: 1.5 });
    endServices();
    ST.viewer?.setExplode(null);
  }
  function serviceKeys() {
    const out = [];
    const layers = ST.viewer?.layers ? [...ST.viewer.layers.values()] : [];   // an added services model counts too
    const list = ST.openModels?.() || [];
    for (const L of layers) {
      const m = L.model, api = (list.find((x) => x.mi === L.mi)?.ifc || ST.ifc)?.api;
      if (!m?.classOf) continue;
      try { out.push(...readServices(api, WebIFC, m.modelID, m.classOf, m.keyBase || 0, m.readTrades?.() || null).items.keys()); } catch (e) { for (const [id, c] of m.classOf) if (isServiceClass(c)) out.push((m.keyBase || 0) + id); }
    }
    return out;
  }
  /** MW.1563: hide the elements of the trades switched off; `x` = null, or a spec not by trade, shows them all. */
  function hideTrades(x) {
    const v = ST.viewer;
    if (!v?.vis?.setTrades) return;
    const off = x && x.by === 'trade' ? x.off : [];
    const keys = off.length ? [...v.tradeKeys()].filter(([, tr]) => off.includes(tr)).map(([k]) => k) : [];
    if (v.vis.setTrades(keys)) v.applyVisibility();
  }
  /** The six rows: how many elements each trade has (one with none is gray, without a switch). */
  function tradeRows() {
    if (spec.by !== 'trade' || !ST.viewer?.tradeKeys) return;
    const n = new Map();
    for (const tr of ST.viewer.tradeKeys().values()) n.set(tr, (n.get(tr) || 0) + 1);
    for (const r of rows) {
      const count = n.get(r.id) || 0;
      r.count.textContent = String(count);
      r.row.classList.toggle('bc-ex-none', !count);
      r.on.disabled = !count;
      r.on.checked = !spec.off.includes(r.id);
    }
  }
  /** End the see-through that Show services set; what the person hid stays hidden. */
  function endServices() {
    const v = ST.viewer;
    if (!isolated || !v) return false;
    v.vis.load({ hidden: [...v.vis.hidden], isolated: null }); isolated = false;
    return true;
  }
  /** MW.1704: the Services view takes Show services' place while it is on. */
  const svcView = () => !!ST.servicesView?.on();
  function fields() {
    // FX (owner 2026-12-14, a 47 MB Revit model): every open ran this through reset() and its t() calls read the panel's language file with a blocking request
    // (about 0.4 s with the page stopped) while the bar is not even shown. A hidden bar is filled when it is opened (open() calls this after showing it).
    if (bar.hidden) return;
    el.range.value = String(spec.pct);
    el.pct.textContent = t('ex.pct', { n: Math.round(spec.pct) });
    if (document.activeElement !== el.gap) el.gap.value = text(spec.gap);
    if (document.activeElement !== el.out) el.out.value = text(spec.wallOut);
    el.walls.checked = spec.walls; el.services.checked = spec.services || svcView(); el.services.disabled = svcView();
    const byTrade = spec.by === 'trade';
    if (el.by) { el.by.value = spec.by; el.dir.value = spec.dir; }
    for (const x of root.querySelectorAll?.('[data-ex-trade-only]') || []) x.hidden = !byTrade;
    for (const x of root.querySelectorAll?.('[data-ex-storey-only]') || []) x.hidden = byTrade;
    el.gap.closest?.('label')?.setAttribute('title', t(byTrade ? 'ex.gap.trade.title' : 'ex.gap.title'));
    tradeRows();
    el.play.textContent = playing ? t('ex.stop') : t('ex.play');
    el.back.disabled = spec.pct === 0 && !(byTrade && spec.off.length);
    el.note.textContent = spec.pct > 0 ? t('ex.measure') : '';
    el.note.title = byTrade ? '' : t('ex.span');
    btn.setAttribute('aria-pressed', String(!bar.hidden));
  }
  function services() {
    const v = ST.viewer;
    if (!v || svcView()) return;
    if (spec.services && spec.by !== 'trade' && spec.pct > 0) {
      const keys = serviceKeys();
      if (!keys.length) { status(t('ex.noservices')); spec.services = false; return; }
      v.vis.isolate(keys, { ghost: true }); isolated = true; v.applyVisibility();
    } else if (endServices()) v.applyVisibility();
  }
  /** Draw `spec` and keep the editor's lock in step with the slider. */
  function apply() {
    const v = ST.viewer;
    if (!v) return;
    hideTrades(spec);
    v.setExplode(spec.pct > 0 ? spec : null);
    services();
    if (ST.cut) resection?.();   // the section's sliders span the picture, pulled apart or not
    ST.redrawMeasure?.();
    if (ST.editor) ST.editor.lock = spec.pct > 0 ? t('ex.locked') : null;
    if (spec.pct > 0 && ST.placing) stopPlacing?.();
    if (spec.pct > 0 && !told) { told = true; status(t('ex.on'), false, true); }
    if (spec.pct === 0 && told) { told = false; status(t('ex.off'), false, true); }
    fields();
  }
  /** Under the toolbar, never over it (the section bar does the same: placeSectionBar). */
  function place() {
    const tb = q('[data-toolbar]'), par = bar.offsetParent || bar.parentElement;
    if (!tb || !par || bar.hidden) return;
    bar.style.top = Math.max(4, Math.round(tb.getBoundingClientRect().bottom - par.getBoundingClientRect().top + 6)) + 'px';
  }
  if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(place); const tb = q('[data-toolbar]'); if (tb) ro.observe(tb); ro.observe(root); }
  function open() {
    if (!ST.viewer || ST.mode !== 'ifc' || ST.viewer.box.isEmpty()) { status(t('ex.nomodel'), true); return false; }
    ST.modelUi?.need3d?.();
    fresh(); bar.hidden = false; place(); hideTrades(spec); fields();
    return true;
  }
  function close() { stop(); if (spec.pct > 0 || spec.off.length) { spec.pct = 0; spec.off = []; apply(); } bar.hidden = true; fields(); }
  function stop() { if (playing) { cancelAnimationFrame(playing); playing = 0; } fields(); }

  btn.addEventListener('click', () => { if (bar.hidden) open(); else close(); });
  el.range.addEventListener('input', () => { const n = Number(el.range.value) || 0; stop(); fresh(); spec.pct = n; apply(); });
  const length = (input, key) => {
    const mm = parseLen(input.value.trim(), units());
    if (!Number.isFinite(mm) || mm <= 0) { status(t('ex.gap.bad'), true); fields(); return; }
    spec[key] = normSpec({ ...spec, [key]: mm / 1000 })[key]; apply();
  };
  el.gap.addEventListener('change', () => length(el.gap, 'gap'));
  el.out.addEventListener('change', () => length(el.out, 'wallOut'));
  for (const i of [el.gap, el.out]) i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.dispatchEvent(new Event('change')); } });
  el.walls.addEventListener('change', () => { spec.walls = el.walls.checked; apply(); });
  el.services.addEventListener('change', () => { spec.services = el.services.checked; apply(); });
  el.back.addEventListener('click', () => { stop(); spec.pct = 0; spec.off = []; apply(); });
  el.by?.addEventListener('change', () => {
    const by = el.by.value;   // read first: stop() writes the fields again from the spec
    stop(); fresh();
    spec = normSpec({ ...spec, by, off: [], services: false });
    ST.viewer?.tradeMaps && (ST.viewer.tradeMaps = new WeakMap());   // read afresh: the model may have been edited since
    apply(); place();
  });
  el.dir?.addEventListener('change', () => { spec.dir = el.dir.value === 'side' ? 'side' : 'up'; apply(); });
  for (const r of rows) r.on.addEventListener('change', () => { spec.off = TRADES.filter((id) => (id === r.id ? !r.on.checked : spec.off.includes(id))); apply(); });
  el.play.addEventListener('click', () => {
    if (playing) { stop(); return; }
    fresh();
    const from = spec.pct, t0 = performance.now();
    const step = (now) => {
      const f = Math.min(2, (now - t0) / PLAY_MS);   // 0 → 1 out, 1 → 2 back
      const x = f <= 1 ? f : 2 - f;
      spec.pct = Math.round(MAX_PCT * x * 10) / 10;
      apply();
      if (f < 2) playing = requestAnimationFrame(step); else { playing = 0; spec.pct = 0; apply(); }
    };
    spec.pct = from ? from : 0;
    playing = requestAnimationFrame(step);
    fields();
  });

  function reset() {
    stop();
    ST.servicesView?.reset();   // MW.1704
    if (spec.pct > 0 || spec.off.length) { spec.pct = 0; spec.off = []; apply(); }
    spec.by = 'storey';
    endServices();
    bar.hidden = true; started = false; told = false; fields();
  }
  function forPicture(x, services = null) {
    const svcBack = ST.servicesView?.forPicture(services) || null;   // MW.1704: the view's Services view first, put back last
    const back = explodedPicture(x);
    return back || svcBack ? () => { back?.(); svcBack?.(); } : null;
  }
  function explodedPicture(x) {
    const v = ST.viewer;
    if (!v) return null;
    const holds = (s) => !!s && (s.pct > 0 || (s.by === 'trade' && s.off?.length > 0));   // MW.1563: a trade switched off is part of the picture
    const live = holds(spec) ? { ...spec } : null, want = holds(x) ? normSpec(x) : null;
    if (!live && !want) return null;
    const vis = v.vis.toJSON(), keys = want?.services && want.by !== 'trade' && !svcView() ? serviceKeys() : [];
    if (!svcView() && (isolated || keys.length)) {   // the see-through on screen is not this view's, and this view's may not be on screen
      v.vis.load(isolated ? { hidden: vis.hidden, isolated: null } : vis);
      if (keys.length) v.vis.isolate(keys, { ghost: true });
      v.applyVisibility();
    }
    hideTrades(want);
    v.setExplode(want?.pct > 0 ? want : null);
    return () => { if (!svcView()) { v.vis.load(vis); v.applyVisibility(); } hideTrades(live); v.setExplode(live?.pct > 0 ? live : null); };
  }
  const canvas = root.querySelector('[data-canvas]');
  if (canvas) canvas.explodePicture = forPicture;
  const api = {
    get: () => (spec.pct > 0 || (spec.by === 'trade' && spec.off.length) ? { ...spec } : null),
    set(x) {
      fresh();
      if (x && (x.pct > 0 || (x.by === 'trade' && x.off?.length))) { spec = { ...normSpec(x) }; bar.hidden = false; } else { if (spec.pct === 0 && !isolated && !spec.off.length) return; spec.pct = 0; spec.off = []; }
      apply();
    },
    open, close, reset, forPicture, sync: fields,
    suspendServices: () => { if (endServices()) ST.viewer.applyVisibility(); },
    resumeServices: () => { if (ST.viewer && spec.services && spec.pct > 0) services(); },
    get spec() { return spec; },
  };
  ST.explodeUi = api;
  // the header of a saved file carries the time of the save, so the sum starts at DATA;
  window.bimcraftExplode = { ui: api, changes: () => ST.editor?.changes.length ?? 0, sum: () => { const b = ST.editor.save(), at = new TextDecoder().decode(b.subarray(0, Math.min(b.length, 4000))).indexOf('DATA;'); let h = 0; for (let i = Math.max(0, at); i < b.length; i++) h = (h * 31 + b[i]) >>> 0; return b.length + ':' + h; }, lock: () => ST.editor?.lock ?? null, bytes: () => Array.from(ST.editor.save()) };   // for tests
  return api;
}
