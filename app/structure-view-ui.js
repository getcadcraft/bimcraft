/* SPDX-License-Identifier: Apache-2.0 */
/**
 * structure-view-ui.js (MW.314, MW.623): the Structure control beside Annotations only on the plan's view bar: Off / Fade others / Hide others.
 * With a section or elevation open (MW.623) the same control is that view's: its lines and cut are faded or left out (load-bearing.js applyStructureView).
 * The choice is the view's, kept in the file (load-bearing.js setStructureMode), one undo step, and so a sheet and a PDF show it.
 *
 *   mountStructureView(modelUi) → { sync() }
 */
import { ModelWriter } from './model-write.js';
import { structureMode, setStructureMode, STRUCTURE_MODES } from './load-bearing.js';

export function mountStructureView(modelUi) {
  let A = null, bar = null, sel = null, queued = false;
  const t = (k, v) => A.t('lb.structure.' + k, v);
  const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v === true ? '' : v); n.append(...kids.filter((x) => x != null)); return n; };
  const viewKeyNow = () => { const k = A.ask('elevationKey'); return k && /^(elevation|section):/.test(k) ? k : null; };
  const key = () => viewKeyNow() || A.annoKey();
  const modeNow = () => { try { const ed = A.ed(); return ed ? structureMode(new ModelWriter(ed.W, ed.api, ed.mid), key()) : 'off'; } catch (e) { return 'off'; } };
  function build() {
    const host = A.root.querySelector('[data-ao-bar]') || A.root.querySelector('[data-co-chip]') || A.root.querySelector('[data-model-viewkind]')?.closest('label');
    if (!host) return false;
    sel = el('select', { class: 'select-cc', 'data-st-mode': '', 'aria-label': t('aria') }, ...STRUCTURE_MODES.map((m) => { const o = el('option', { value: m }, t(m)); return o; }));
    sel.addEventListener('change', () => {
      const mode = sel.value;
      A.commit(setStructureMode(key(), mode), { label: t('label'), verb: A.t('lb.verb') });
      if (viewKeyNow()) A.ask('elevationRedraw');
      sync();
    });
    bar = el('span', { class: 'bc-ao', 'data-st-bar': '' }, el('span', { class: 'bc-muted' }, t('label')), sel);
    host.after(bar);
    return true;
  }
  function sync() {
    queued = false;
    if (!A?.S) return;
    if (!bar?.isConnected && !build()) return;
    sel.value = A.S.on ? modeNow() : 'off';
    sel.disabled = !A.S.on || (!!A.ask('elevationKey') && !viewKeyNow());
  }
  const later = () => { if (queued) return; queued = true; queueMicrotask(sync); };
  A = modelUi.extend({ scene() { later(); }, refresh() { later(); } });
  A.root.addEventListener('bc-elev-view', later);
  if (typeof window !== 'undefined') window.bimcraftStructure = { ...(window.bimcraftStructure || {}), sync, mode: modeNow };   // for tests
  return { sync };
}
