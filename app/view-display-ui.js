/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-display-ui.js — MW.486: "Display in this view" for the picked elements of a plan or ceiling plan: Halftone, See-through (a strength),
 * Back to normal. Commands (display.halftone, display.seethrough, display.normal; hidden buttons [data-vd]) and the right-click menu
 * (window.bimcraftViewDisplay.rclick). The setting is the view's (view-display.js, kept by setPlanView); the model is not changed.
 * Categories are set in the view settings (views-ui.js). An own copy of a view, a section or an elevation: not here yet (said in the status line).
 */
import { setPlanView, readPlanViews } from './views-model.js';
import { ModelWriter } from './model-write.js';
import { cleanDisplay, setElements, countElements } from './view-display.js';
import { el } from './ui-util.js';

export function mountViewDisplay(modelUi) {
  let A = null;
  const say = (m, bad = false) => A.host.status(m, bad);
  const guidOfKey = (key) => { try { const m = A.host.model(); return A.host.ifc().api.GetLine(m.modelID, key - (m.keyBase || 0), false)?.GlobalId?.value || ''; } catch (e) { return ''; } };
  const current = () => {
    const lv = A.level();
    if (!lv || !A.host.ifc()) return null;
    const w = new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
    return { lv, kind: A.S.kind, display: cleanDisplay(readPlanViews(w, A.S.kind).get(lv.id)?.display) };
  };
  function apply(setting) {
    if (A.S.callout || !['plan', 'rcp'].includes(A.S.kind)) { say(A.t('model.vd.where'), true); return; }
    const cur = current(), guids = A.selectedKeys().map(guidOfKey).filter(Boolean);
    if (!cur) return;
    if (!guids.length) { say(A.t('model.vd.pick'), true); return; }
    const display = setElements(cur.display, guids, setting);
    A.commit(setPlanView(cur.lv.guid, { display }, cur.kind), { label: A.t('model.vd.title'), verb: A.t('model.verb.changed') });
    say(A.t(setting === null ? 'model.vd.done.normal' : setting.halftone ? 'model.vd.done.halftone' : 'model.vd.done.seethrough', { n: guids.length }));
  }
  function askStrength() {
    const d = el('dialog', { className: 'bc-dialog', 'data-vd-dialog': '' });
    const n = el('input', { type: 'number', min: 0, max: 100, step: 5, value: '50', className: 'bc-input bc-num', 'data-vd-strength': '', 'aria-label': A.t('model.vd.strength') });
    const ok = el('button', { type: 'button', className: 'btn-cc', 'data-vd-ok': '' }, A.t('model.pv.ok'));
    const no = el('button', { type: 'button', className: 'btn-line', 'data-vd-cancel': '' }, A.t('model.gp.cancel'));
    ok.addEventListener('click', () => { const v = Math.max(0, Math.min(100, Number(n.value) || 0)); d.close(); d.remove(); apply({ halftone: false, seeThrough: v }); });
    no.addEventListener('click', () => { d.close(); d.remove(); });
    n.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } });
    d.append(el('h3', {}, A.t('model.vd.seethrough')), el('label', {}, A.t('model.vd.strength') + ' ', n), el('p', { className: 'bc-muted' }, A.t('model.vd.strength.note')), el('p', {}, ok, no));
    document.body.append(d); d.showModal(); n.focus(); n.select();
  }
  A = modelUi.extend({ tools: [] });
  const run = (what) => { if (what === 'halftone') apply({ halftone: true, seeThrough: 0 }); else if (what === 'seethrough') askStrength(); else apply(null); };
  const bar = el('span', { className: 'visually-hidden', 'data-vd-bar': '' }, ...['halftone', 'seethrough', 'normal'].map((k) => {
    const b = el('button', { type: 'button', tabIndex: -1, 'data-vd': k }, A.t('input.cmd.display.' + k));
    b.addEventListener('click', () => run(k));
    return b;
  }));
  A.root.append(bar);
  if (typeof window !== 'undefined') window.bimcraftViewDisplay = {
    run,
    /** The ids for the right-click menu: on a picked element in a plan or ceiling plan (not in the 3D view). */
    rclick(key, where) { return where === 'plan' && key !== null && key !== undefined && !A.S.callout && ['plan', 'rcp'].includes(A.S.kind) ? ['display.halftone', 'display.seethrough', 'display.normal'] : []; },
    state: () => ({ kind: A.S.kind, callout: A.S.callout, level: A.level()?.guid || null }),
    count: () => { const c = current(); return c ? countElements(c.display) : 0; },
  };
  return {};
}
