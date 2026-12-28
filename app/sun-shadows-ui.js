/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sun-shadows-ui.js (MW.320; MW.760 elevations and sections): the Sun shadows switch on the view bar of a plan, an elevation or a section: on or off, date, time of day (a slider), tone (gray, per cent),
 * and the Shadow study (sun-shadows-study-ui.js). The place and north are read from the project and shown, not typed. State is
 * sun-shadows-state.js (the date and time are one for the session, shared with the 3D sun path (sun-path-ui.js); the switch and tone are per
 * view). The status line says when the sun is down, with the sunrise and sunset times. The shadow outlines are made with manifold-3d, loaded here.
 *   mountSunShadows(modelUi, { views, entry }) → { sync() }
 */
import { sunView, setSunView, sunTime, setSunTime, loadSunStored, storeSun, sunStoredText, sunList, sunUsers, viewNamedSun, countPlaced } from './sun-shadows-state.js';
import { openSuns } from './sun-suns-ui.js';   // MW.1411
import { ModelWriter } from './model-write.js';
import { clockText, sunAtLocal } from './sun-shadows.js';
import { openSunStudy } from './sun-shadows-study-ui.js';
import { mountSunPath } from './sun-path-ui.js';

export function mountSunShadows(modelUi, { views = () => null, entry = () => null } = {}) {
  let A = null, loadedMid = null, loadedEd = null, loadedBytes = null, mine = 0, seenEd = null, seen = {}, bar = null, on = null, date = null, slider = null, timeTxt = null, tone = null, study = null, info = null, where = null, pick = null, sunsBtn = null, uses = null, queued = false, raf = 0, path = null, kernel = false, siteSeen = null, again = 0;
  const t = (k, v) => A.t('sun.' + k, v);
  const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'className') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2).toLowerCase(), v); else n.setAttribute(k, v === true ? '' : v); } n.append(...kids.filter((x) => x != null)); return n; };
  /** How many placed views on the sheets keep this sun (not asked while the file is being rebuilt). */
  const placedUsing = (id) => {
    const ed = A.ed();
    if (!ed || A.S.busy || A.S.reloading) { if (!again) again = setTimeout(() => { again = 0; sync(); }, 250); return 0; }   // a change is being written: count once it is done
    try { return countPlaced(new ModelWriter(ed.W, ed.api, ed.mid), id); } catch (e) { return 0; }
  };
  /** The elevation or section shown in the plan pane, else null. */
  const viewShown = () => { const k = A.ask('elevationKey'); return k && /^(elevation|section):/.test(k) ? k : null; };
  const key = () => viewShown() || A.annoKey();
  const redraw = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; if (!A.ed()) { redraw(); return; } A.rangeChanged(); if (viewShown() && !A.S.busy && !A.S.reloading) { try { A.ask('elevationRedraw'); } catch (e) { /* the file is being rebuilt: its refresh draws the view */ } } sync(); }); };   // the file is being rebuilt after a kept change: wait a frame   // thinned: one rebuild per frame while the slider moves
  const keep = (keys = key(), opt = {}) => { mine = Date.now() + 2500; Object.assign(seen, sunStoredText(keys)); try { A.commit(storeSun(keys, opt), { label: t('label'), verb: A.t('sun.verb') }); } catch (e) { console.error(e); } };   // kept in the file: a sheet, the PDF and a reload show it
  /** The date and time changed here or in the 3D view: the other one follows. */
  const changed = () => { path?.timeChanged(); redraw(); };
  function loadKernel() {
    if (kernel) return;
    kernel = true;
    import('manifold-3d').then(async (m) => { const M = await (m.default || m)(); M.setup?.(); A.setSunKernel(M.CrossSection); if (sunView(key()).on) redraw(); })
      .catch((e) => console.warn('sun shadows: the outline kernel did not load: ' + (e?.message || e)));   // i18n-ignore: a console note; the raw pieces still draw
  }
  function build() {
    const host = A.root.querySelector('[data-ao-bar]') || A.root.querySelector('[data-model-viewkind]');
    if (!host) return false;
    on = el('input', { type: 'checkbox', 'data-sun-on': '', 'aria-label': t('label') });
    on.addEventListener('change', () => { setSunView(key(), { on: on.checked }); loadKernel(); keep(); redraw(); });
    pick = el('select', { 'data-sun-pick': '', className: 'select-cc', 'aria-label': t('suns.pick') });   // MW.1411: the project sun or a named one, per view
    pick.addEventListener('change', () => { setSunView(key(), { sun: pick.value }); keep(); changed(); });
    sunsBtn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sun-suns': '' }, t('suns.open'));
    sunsBtn.addEventListener('click', () => openSuns(A, { at: () => sunTime(key()), countPlaced: placedUsing, keep: (keys, opt) => { keep(keys, opt); loadKernel(); changed(); sync(); } }));
    uses = el('span', { className: 'bc-muted', 'data-sun-uses': '', role: 'status' });
    date = el('input', { type: 'date', 'data-sun-pdate': '', className: 'input-cc', 'aria-label': t('date') });
    date.addEventListener('change', () => { setSunTime({ date: date.value }, key()); keep(); changed(); });
    slider = el('input', { type: 'range', min: '0', max: '1439', step: '5', 'data-sun-time': '', 'aria-label': t('time') });
    slider.addEventListener('change', () => keep());
    slider.addEventListener('input', () => { setSunTime({ minutes: Number(slider.value) }, key()); timeTxt.textContent = clockText(sunTime(key()).minutes); changed(); });
    timeTxt = el('span', { 'data-sun-clock': '' });
    tone = el('input', { type: 'number', min: '5', max: '90', step: '5', 'data-sun-tone': '', className: 'input-cc', 'aria-label': t('tone'), style: 'width:4rem' });
    tone.addEventListener('change', () => { setSunView(key(), { tone: tone.value }); keep(); redraw(); });
    study = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sun-study': '' }, t('study.open'));
    study.addEventListener('click', () => openSunStudy(A, { key: key(), views, keepNow: () => { mine = Date.now() + 2500; } }));
    info = el('span', { className: 'bc-muted', 'data-sun-info': '', role: 'status' });
    where = el('span', { className: 'bc-muted', 'data-sun-site': '' });   // the project's place and true north, read only
    bar = el('span', { className: 'bc-ao', 'data-sun-bar': '' }, el('label', {}, on, ' ', t('label')), pick, sunsBtn, date, slider, timeTxt, el('label', {}, t('tone'), ' ', tone, '%'), study, uses, info, where);
    host.after(bar);
    return true;
  }
  function sync() {
    queued = false;
    if (!A?.S) return;
    path?.sync();
    if (!bar?.isConnected && !build()) return;
    // r null: the file is still opening, ask again at the next sync
    try { const ed = A.ed(); if (ed && (loadedMid !== ed.mid || loadedEd !== ed || loadedBytes !== ed.api)) { if (seenEd !== ed) { seenEd = ed; seen = {}; }   // another file: read all of it
       const r = Date.now() > mine ? loadSunStored(new ModelWriter(ed.W, ed.api, ed.mid), seen) : null;   // within 2.5 s of our own kept change the session already is the file: ask again later
       if (r !== null) { loadedMid = ed.mid; loadedEd = ed; loadedBytes = ed.api; } if (r) { loadKernel(); A.rangeChanged(); } } } catch (e) { /* no file yet */ }
    const v = sunView(key()), w = sunTime(key()), ev = viewShown();
    const named = viewNamedSun(key()), list = sunList(), sig = JSON.stringify([t('suns.project'), list.map((s) => [s.id, s.name])]);
    if (pick.dataset.sunList !== sig) { pick.dataset.sunList = sig; pick.replaceChildren(el('option', { value: '' }, t('suns.project')), ...list.map((s) => el('option', { value: s.id }, s.name))); }
    pick.value = named ? named.id : '';
    uses.textContent = named && v.on ? t('suns.changes', { name: named.name, n: sunUsers(named.id).length + placedUsing(named.id) }) : '';
    bar.hidden = !(A.S.on && (ev || !A.ask('elevationKey')));
    if (v.on) loadKernel();
    on.checked = v.on; date.value = w.date; slider.value = String(w.minutes); timeTxt.textContent = clockText(w.minutes); tone.value = String(v.tone);
    for (const n of [pick, date, slider, tone, study]) n.disabled = !v.on;
    let sh = ev ? null : A.pv()?.scene?.sunShadow, placed = true;
    if (ev && v.on) {   // an elevation or a section: the same words from the sun itself
      if (A.ed() && !A.S.busy && !A.S.reloading) { try { siteSeen = { ed: A.ed(), site: A.sunSiteHere() }; } catch (e) { /* the file is being rebuilt: the place as last read */ } }
      else if (!again) again = setTimeout(() => { again = 0; sync(); }, 250);   // a change is being written: read the place once it is done
      const site = siteSeen?.site, sun = site && sunAtLocal(site, w.date, w.minutes);
      placed = siteSeen ? !!site : true;
      if (sun && !sun.bad) sh = { down: !sun.up, alt: sun.alt, az: sun.az, text: !sun.up && sun.status ? { sunrise: clockText(sun.status.sunrise), sunset: clockText(sun.status.sunset) } : {} };
    }
    let msg = '';
    if (v.on && (ev ? !placed : A.pv()?.scene && !sh)) msg = t('noplace');
    else if (v.on && sh?.down) msg = sh.text?.sunrise ? t('down', sh.text) : t('down.polar');
    else if (v.on && sh) msg = t('place', { alt: Math.round(sh.alt), az: Math.round(sh.az) });
    if (v.on && ev && window.bimcraftElevEdit?.state?.view?.sunShadow?.tooBig) msg = t('toobig');
    info.textContent = msg;
    if (!v.on) where.textContent = '';
    else if (A.ed() && !A.S.busy && !A.S.reloading) {
      try {
        const s = A.sunSiteHere(), turn = s && ((Math.round(Math.atan2(s.north[0], s.north[1]) * 1800 / Math.PI) / 10) + 360) % 360;
        where.textContent = s ? t('site', { lat: s.lat.toFixed(3), lon: s.lon.toFixed(3), north: turn }) : '';
      } catch (e) { /* the file is being rebuilt: the redraw that follows syncs again */ }
    }
    info.dataset.sunDown = sh?.down ? '1' : '';
  }
  const later = () => { if (queued) return; queued = true; queueMicrotask(sync); };
  A = modelUi.extend({ scene() { later(); }, refresh() { later(); } });
  A.root.addEventListener('bc-elev-view', () => later());   // an elevation or a section was opened or closed
  // the 3D sun path: a button beside the 3D view's switches; a drag of its sun sets the shared time and the plan follows
  try { path = mountSunPath(A, modelUi, { entry, el, redraw, view: () => (A.S?.on ? key() : null), keep: () => { if (A.S.on) keep(); } }); } catch (e) { console.error(e); }
  if (typeof window !== 'undefined') window.bimcraftSunShadows = { sync, state: () => ({ view: sunView(key()), time: sunTime(key()), project: sunTime(), suns: sunList() }), path: () => path?.info() };   // for tests
  return { sync };
}
