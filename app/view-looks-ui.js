/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-looks-ui.js: the look each view shows, kept in the model (MW.63 finish). view-looks.js is the store; looks.js turns a view key
 * into the legend the plan, the elevation / section drawing, the sheets and the PDF paint with (setLookResolver).
 *   window.bimcraftViewLooks = { get(key), set(key, spec | null), legendFor(key), openKey(), openName(), save3d(spec | null), restore3d(), control(key) }
 * A view with no entry of its own follows the 3D look (as plans did before views had their own); 'off' shows the model's own colours.
 */
import { ModelWriter } from './model-write.js';
import { readViewLooks, setViewLook, VIEW_LOOK_VALUES } from './view-looks.js';
import { followed, sets } from './kind-template-store.js';   // MW.289: a view template can set the look
import { lookBy, applyLookScheme, setLookResolver } from './looks.js';
import { el } from './ui-util.js';

export function mountViewLooks(modelUi) {
  const R = { map: new Map(), seen: null, cache: new Map(), tries: 0 };
  let A = null;
  const t = (...a) => A.t(...a);
  const W = () => { const ed = A.ed(); return ed ? new ModelWriter(ed.W, ed.api, ed.mid) : null; };
  const theme = () => (document.documentElement.dataset.space === 'model' ? 'dark' : 'light');
  const tell = () => window.dispatchEvent(new Event('bimcraft-look'));
  function read() {
    const w = W();
    try { R.map = w ? readViewLooks(w) : new Map(); } catch (e) { R.map = new Map(); }
    R.cache.clear();
  }
  const fresh = () => { const d = A.S.data; if (R.seen !== d) { R.seen = d; read(); } };
  const get = (key) => { fresh(); return R.map.get(key) || null; };
  /** The legend { look, colorOf } a view paints with, or null (no look). */
  function legendFor(key) {
    const base = lookLegendFor(key);
    try { return window.bimcraftViewFilters?.overlay(key, base) || base; } catch (e) { console.error(e); return base; }   // MW.876: the view's filter colours over its look
  }
  function lookLegendFor(key) {
    fresh();
    const s = R.map.get(key);
    if (!s) return window.bimcraftColor?.legend?.() || null;   // follows the 3D look
    if (s.look === 'off') return null;
    const id = [s.look, theme(), s.keepGlass, JSON.stringify(s.scheme || null)].join('|');
    if (R.cache.has(id)) return R.cache.get(id);
    const ix = window.bimcraftColor?.index?.();
    if (!ix) return null;
    const lg = s.scheme ? applyLookScheme(ix, s.scheme) : lookBy(ix, s.look, { theme: theme(), keepGlass: s.keepGlass });
    R.cache.set(id, lg);
    return lg;
  }
  /** The view in front: an elevation or section open in its panel, else the plan on screen; null when none. */
  const openKey = () => A.ask('elevationKey') || (A.S.on ? globalThis.bimcraftViews?.api?.viewKey?.() || null : null);
  const openName = (k) => globalThis.bimcraftViews?.api?.anyName?.(k) || k;
  function commit(spec, key) {
    const w = W();
    if (!w) { A.host.status(t('model.needs.ifc'), true); return false; }
    let why = null;
    A.commit(setViewLook(key, spec), { label: t('model.looks.what'), verb: t('model.verb.changed'), onError: (e, m) => { why = m; } });
    if (why) { A.host.status(why, true); return false; }
    read(); tell();
    return true;
  }
  const set = (key, spec) => commit(spec, key);
  /** The 3D view's look is kept like any view's, under '3d'; no entry = no look. Quiet when the model cannot be written. */
  function save3d(spec) {
    if (R.restoring || !W()) return false;
    const was = get('3d');
    if (!spec && !was) return false;
    if (spec && was && JSON.stringify(was) === JSON.stringify({ look: spec.look, keepGlass: spec.look === 'white' ? spec.keepGlass !== false : false, ...(spec.scheme ? { scheme: spec.scheme } : {}) })) return false;
    try { return commit(spec, '3d'); } catch (e) { return false; }
  }
  /** After a model opens: the saved 3D look comes back (once; the Color tab is told). */
  function restore3d() {
    const s = get('3d');
    if (!s || s.look === 'off' || !window.bimcraftColor?.restore || window.bimcraftColor.legend()) return !!window.bimcraftColor?.legend();
    R.restoring = true;
    try { return window.bimcraftColor.restore(s); } finally { R.restoring = false; }
  }
  /** The chooser for one view: Same as 3D, Off, White model, Pastel by kind. */
  function control(key) {
    const s = get(key);
    const sel = el('select', { className: 'select-cc', 'data-view-look': key, 'aria-label': t('color.view.title') },
      el('option', { value: '' }, t('color.view.same')), ...VIEW_LOOK_VALUES.map((v) => el('option', { value: v }, t(v === 'off' ? 'color.view.off' : 'color.look.' + v))));
    sel.value = s ? s.look : '';
    const w = W();
    let by = null;
    try { const f = w ? followed(w, key) : null; by = f && sets(f, 'look') ? f : null; } catch (e) { console.error(e); }
    if (by) { sel.disabled = true; sel.title = t('model.vt.mark', { name: by.name }); }
    sel.addEventListener('change', () => {
      if (!sel.value) { if (R.map.has(key)) commit(null, key); return; }
      const prev = R.map.get(key);
      commit({ look: sel.value, keepGlass: prev?.look === sel.value ? prev.keepGlass : sel.value === 'white' }, key);
      A.host.status(t('color.view.done', { view: openName(key) }));
    });
    return sel;
  }

  setLookResolver(legendFor);
  new MutationObserver(() => { R.cache.clear(); tell(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-space'] });
  A = modelUi.extend({
    refresh() { R.seen = A.S.data; read(); tell(); },
    scene(scene) { try { scene.lookKey = A.S.callout ? openKey() : scene.lookKey || openKey(); } catch (e) { /* no look key: the view follows the 3D look */ } },   // the plan on screen and its print: the look of the view shown
  });
  // a model opens (or another one): its saved 3D look comes back, tried a few times as the model's index may still be loading
  const modelNow = () => window.bimcraftColor?.model?.() || null;
  setInterval(() => {
    const m = modelNow();
    if (m === R.model) {
      if (R.pending && ++R.tries > 20) R.pending = false;
      else if (R.pending) {
        read();
        // FX.1315: a saved look waits for a large model's index (read in slices); waiting does not use up a try
        const s = R.map.get('3d');
        if (s && s.look !== 'off' && !window.bimcraftColor?.legend() && window.bimcraftColor?.warm && !window.bimcraftColor.warm()) R.tries--;
        else if (restore3d() || !R.map.has('3d')) R.pending = false;
      }
      return;
    }
    R.model = m; R.pending = !!m; R.tries = 0; R.seen = null;
  }, 1500);
  window.bimcraftViewLooks = { get, set, legendFor, openKey, openName, save3d, restore3d, control, state: R };
  return A;
}
