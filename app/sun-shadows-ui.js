/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sun-shadows-ui.js (MW.320): the Sun shadows switch on the plan's view bar: on or off, date, time of day (a slider), tone (gray, per cent).
 * The place and north are read from the project and shown, not typed. State is sun-shadows-state.js (the date and time are one for the session, the
 * switch and tone are per plan). The status line says when the sun is down, with the sunrise and sunset times.
 *   mountSunShadows(modelUi) → { sync() }
 */
import { sunView, setSunView, sunTime, setSunTime, loadSunStored, storeSun } from './sun-shadows-state.js';
import { ModelWriter } from './model-write.js';
import { clockText } from './sun-shadows.js';

export function mountSunShadows(modelUi) {
  let A = null, loadedMid = null, loadedEd = null, loadedBytes = null, mine = 0, bar = null, on = null, date = null, slider = null, timeTxt = null, tone = null, info = null, queued = false, raf = 0;
  const t = (k, v) => A.t('sun.' + k, v);
  const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'className') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2).toLowerCase(), v); else n.setAttribute(k, v === true ? '' : v); } n.append(...kids.filter((x) => x != null)); return n; };
  const key = () => A.annoKey();
  const redraw = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; if (!A.ed()) { redraw(); return; } A.rangeChanged(); sync(); }); };   // the file is being rebuilt after a kept change: wait a frame   // thinned: one rebuild per frame while the slider moves
  const keep = () => { mine = Date.now() + 2500; try { A.commit(storeSun(key()), { label: t('label'), verb: A.t('sun.verb') }); } catch (e) { console.error(e); } };   // kept in the file: a sheet, the PDF and a reload show it
  function build() {
    const host = A.root.querySelector('[data-ao-bar]') || A.root.querySelector('[data-model-viewkind]');
    if (!host) return false;
    on = el('input', { type: 'checkbox', 'data-sun-on': '', 'aria-label': t('label') });
    on.addEventListener('change', () => { setSunView(key(), { on: on.checked }); keep(); redraw(); });
    date = el('input', { type: 'date', 'data-sun-date': '', className: 'input-cc', 'aria-label': t('date') });
    date.addEventListener('change', () => { setSunTime({ date: date.value }); keep(); redraw(); });
    slider = el('input', { type: 'range', min: '0', max: '1439', step: '5', 'data-sun-time': '', 'aria-label': t('time') });
    slider.addEventListener('change', keep);
    slider.addEventListener('input', () => { setSunTime({ minutes: Number(slider.value) }); timeTxt.textContent = clockText(sunTime().minutes); redraw(); });
    timeTxt = el('span', { 'data-sun-clock': '' });
    tone = el('input', { type: 'number', min: '5', max: '90', step: '5', 'data-sun-tone': '', className: 'input-cc', 'aria-label': t('tone'), style: 'width:4rem' });
    tone.addEventListener('change', () => { setSunView(key(), { tone: tone.value }); keep(); redraw(); });
    info = el('span', { className: 'bc-muted', 'data-sun-info': '', role: 'status' });
    bar = el('span', { className: 'bc-ao', 'data-sun-bar': '' }, el('label', {}, on, ' ', t('label')), date, slider, timeTxt, el('label', {}, t('tone'), ' ', tone, '%'), info);
    host.after(bar);
    return true;
  }
  function sync() {
    queued = false;
    if (!A?.S) return;
    if (!bar?.isConnected && !build()) return;
    // r null: the file is still opening, ask again at the next sync
    try { const ed = A.ed(); if (ed && (loadedMid !== ed.mid || loadedEd !== ed || loadedBytes !== ed.api)) { const r = Date.now() > mine ? loadSunStored(new ModelWriter(ed.W, ed.api, ed.mid)) : null;   // within 2.5 s of our own kept change the session already is the file: ask again later
       if (r !== null) { loadedMid = ed.mid; loadedEd = ed; loadedBytes = ed.api; } if (r) A.rangeChanged(); } } catch (e) { /* no file yet */ }
    const v = sunView(key()), w = sunTime(), plan = A.S.on && !A.ask('elevationKey');
    bar.hidden = !plan;
    on.checked = v.on; date.value = w.date; slider.value = String(w.minutes); timeTxt.textContent = clockText(w.minutes); tone.value = String(v.tone);
    for (const n of [date, slider, tone]) n.disabled = !v.on;
    const sh = A.pv()?.scene?.sunShadow;
    let msg = '';
    if (v.on && A.pv()?.scene && !sh) msg = t('noplace');
    else if (v.on && sh?.down) msg = sh.text?.sunrise ? t('down', sh.text) : t('down.polar');
    else if (v.on && sh) msg = t('place', { alt: Math.round(sh.alt), az: Math.round(sh.az) });
    info.textContent = msg;
    info.dataset.sunDown = sh?.down ? '1' : '';
  }
  const later = () => { if (queued) return; queued = true; queueMicrotask(sync); };
  A = modelUi.extend({ scene() { later(); }, refresh() { later(); } });
  if (typeof window !== 'undefined') window.bimcraftSunShadows = { sync, state: () => ({ view: sunView(key()), time: sunTime() }) };   // for tests
  return { sync };
}
