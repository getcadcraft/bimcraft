/* SPDX-License-Identifier: Apache-2.0 */
/**
 * explode-ui.js — the Explode button and bar of the 3D view (0.14 MW.346). explode.js has the arithmetic, viewer3d.js setExplode draws
 * it; this wires the slider, the Gap and Out by fields, Walls outwards, Show services, Play and Back to the model.
 *
 *   mountExplode({ ST, root, status, stopPlacing }) → { get(), set(spec|null), open(), close(), sync() }   ST.explodeUi is this
 *     get()  → the spec {pct, gap, walls, services, wallOut} while the slider is above 0, else null (a saved view keeps it)
 *     set(x) → show that spec (null = back in place), as a saved view does
 *
 * While the slider is above 0 the editor refuses placing, moving and deleting (ifc-edit.js `lock`): what is on screen is not where it is
 * in the model. Nothing in the model is written by any of this, so the file is not marked changed. Show services uses See-through
 * (vis.isolate with ghost) for the rest of the building and Show all ends it.
 */
import { t } from './i18n.js';
import { getDisplayUnits, fmtLen, parseLen } from './model-units.js';
import { normSpec, defaultGap, MAX_PCT } from './explode.js';

const SERVICE = /^Ifc(Pipe|Duct|CableCarrier|Cable|Flow|Valve|Pump|Fan|Boiler|Chiller|Tank|Sensor|Controller|ElectricDistribution)/;
const PLAY_MS = 2600;   // each way

export function mountExplode({ ST, root, status, stopPlacing }) {
  const q = (s) => root.querySelector(s);
  const btn = q('[data-toggle="explode"]'), bar = q('[data-explodebar]');
  if (!btn || !bar) return null;
  const el = { range: q('[data-ex-range]'), pct: q('[data-ex-pct]'), gap: q('[data-ex-gap]'), walls: q('[data-ex-walls]'), out: q('[data-ex-out]'), services: q('[data-ex-services]'), play: q('[data-ex-play]'), back: q('[data-ex-back]'), note: q('[data-ex-note]') };
  let spec = normSpec({}), forModel = null, playing = 0, isolated = false, told = false;
  const units = () => getDisplayUnits();
  const text = (m) => fmtLen(m * 1000, units(), { unit: true });

  /** A new model starts at 0 with a gap of one storey height. */
  function fresh() {
    if (forModel === ST.editor) return;
    forModel = ST.editor;   // a new file has a new editor
    spec = normSpec({ gap: defaultGap(ST.model?.storeys), wallOut: 1.5 });
    if (isolated) { ST.viewer?.vis.showAll(); isolated = false; }
    ST.viewer?.setExplode(null);
  }
  function serviceKeys() {
    const m = ST.model, out = [];
    if (!m?.classOf) return out;
    for (const [id, c] of m.classOf) if (SERVICE.test(c)) out.push((m.keyBase || 0) + id);
    return out;
  }
  function fields() {
    el.range.value = String(spec.pct);
    el.pct.textContent = t('ex.pct', { n: Math.round(spec.pct) });
    if (document.activeElement !== el.gap) el.gap.value = text(spec.gap);
    if (document.activeElement !== el.out) el.out.value = text(spec.wallOut);
    el.walls.checked = spec.walls; el.services.checked = spec.services;
    el.play.textContent = playing ? t('ex.stop') : t('ex.play');
    el.back.disabled = spec.pct === 0;
    el.note.textContent = spec.pct > 0 ? t('ex.measure') : '';
    el.note.title = t('ex.span');
    btn.setAttribute('aria-pressed', String(!bar.hidden));
  }
  function services() {
    const v = ST.viewer;
    if (!v) return;
    if (spec.services && spec.pct > 0) {
      const keys = serviceKeys();
      if (!keys.length) { status(t('ex.noservices')); spec.services = false; return; }
      v.vis.isolate(keys, { ghost: true }); isolated = true; v.applyVisibility();
    } else if (isolated) { v.vis.showAll(); isolated = false; v.applyVisibility(); }
  }
  /** Draw `spec` and keep the editor's lock in step with the slider. */
  function apply() {
    const v = ST.viewer;
    if (!v) return;
    v.setExplode(spec.pct > 0 ? spec : null);
    services();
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
    fresh(); bar.hidden = false; place(); fields();
    return true;
  }
  function close() { stop(); if (spec.pct > 0) { spec.pct = 0; apply(); } bar.hidden = true; fields(); }
  function stop() { if (playing) { cancelAnimationFrame(playing); playing = 0; } fields(); }

  btn.addEventListener('click', () => { if (bar.hidden) open(); else close(); });
  el.range.addEventListener('input', () => { const n = Number(el.range.value) || 0; stop(); fresh(); spec.pct = n; apply(); });
  const length = (input, key) => {
    const mm = parseLen(input.value.trim().replace(',', '.'), units());
    if (!Number.isFinite(mm) || mm <= 0) { status(t('ex.gap.bad'), true); fields(); return; }
    spec[key] = normSpec({ ...spec, [key]: mm / 1000 })[key]; apply();
  };
  el.gap.addEventListener('change', () => length(el.gap, 'gap'));
  el.out.addEventListener('change', () => length(el.out, 'wallOut'));
  for (const i of [el.gap, el.out]) i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.dispatchEvent(new Event('change')); } });
  el.walls.addEventListener('change', () => { spec.walls = el.walls.checked; apply(); });
  el.services.addEventListener('change', () => { spec.services = el.services.checked; apply(); });
  el.back.addEventListener('click', () => { stop(); spec.pct = 0; apply(); });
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

  const api = {
    get: () => (spec.pct > 0 && forModel === ST.editor ? { ...spec } : null),
    set(x) {
      fresh();
      if (x && x.pct > 0) { spec = { ...normSpec(x) }; bar.hidden = false; } else { if (spec.pct === 0 && !isolated) return; spec.pct = 0; }
      apply();
    },
    open, close, sync: fields,
    get spec() { return spec; },
  };
  ST.explodeUi = api;
  // the header of a saved file carries the time of the save, so the sum starts at DATA;
  window.bimcraftExplode = { ui: api, changes: () => ST.editor?.changes.length ?? 0, sum: () => { const b = ST.editor.save(), at = new TextDecoder().decode(b.subarray(0, Math.min(b.length, 4000))).indexOf('DATA;'); let h = 0; for (let i = Math.max(0, at); i < b.length; i++) h = (h * 31 + b[i]) >>> 0; return b.length + ':' + h; }, lock: () => ST.editor?.lock ?? null };   // for tests
  return api;
}
