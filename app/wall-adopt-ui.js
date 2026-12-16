/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-adopt-ui.js — "Make editable" for walls another program wrote (wall-adopt.js). mountWallAdopt(modelUi) →
 *   commands [data-adopt-run="picked" | "level"] (menus, command list, right-click), a block in Properties for a picked fixed wall,
 *   and the list of the walls left as they were, with each one's reason. Test hook: window.bimcraftAdopt = { run(scope), decorate(el), rclick(key) }.
 */
import { el } from './ui-util.js';
import { adoptPlan, adoptWalls, fixedWallsOn } from './wall-adopt.js';
import { ModelWriter } from './model-write.js';
import { ids } from './ifc-util.js';

export function mountWallAdopt(modelUi) {
  let A = null, panel = null;
  const t = (k, v) => A.t('adopt.' + k, v);
  const writer = () => { const e = A.ed(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  /** The walls of the model that the tools cannot edit, among the picked elements: [{ id, guid }]. */
  function pickedFixed(w) {
    const keys = A.selectedKeys(), kb = A.kb();
    if (!w || !keys.length) return [];
    const walls = new Set([...ids(w.api, w.mid, 'IFCWALL'), ...ids(w.api, w.mid, 'IFCWALLSTANDARDCASE'), ...ids(w.api, w.mid, 'IFCWALLELEMENTEDCASE')]);
    return keys.map((k) => k - kb).filter((id) => walls.has(id) && !w.readPset(id, 'CadCraft_Wall')).map((id) => ({ id, guid: w.guidOf(id) }));
  }
  /** The level "this level" means: the picked wall's, else the plan's. → { id, guid, name } | null */
  function level(w, mine) {
    let id = mine.length ? w.storeyOf().get(mine[0].id) : null;
    if (!id) { if (!A.S.data) A.prepareWorkspace(); id = A.S.level; }
    const line = id ? w.api.GetLine(w.mid, id, false) : null;
    return line?.GlobalId ? { id, guid: line.GlobalId.value, name: line.Name?.value || '' } : null;
  }
  function run(scope) {
    const w = writer();
    if (!w) return;
    const mine = pickedFixed(w);
    let guids = mine.map((x) => x.guid);
    if (scope === 'level') { const lv = level(w, mine); guids = lv ? fixedWallsOn(w, lv.guid) : []; }
    if (!guids.length) { A.host.status(t(scope === 'level' ? 'nolevelwalls' : 'pick'), true); return; }
    let plan;
    try { plan = adoptPlan(w, guids); } catch (e) { console.error(e); A.host.status(A.t('model.err.failed', { why: e.message || e }), true); return; }
    if (plan.convert.length) {
      let failed = false;
      A.commit(adoptWalls(plan.convert.map((c) => c.guid)), { label: t('change'), verb: A.t('model.verb.changed'), onError: (e, why) => { failed = true; A.host.status(why, true); } });
      if (failed) return;
    }
    A.host.status(t('done', { n: plan.convert.length, m: plan.refused.length }), !plan.convert.length);
    result(plan);
    window.bimcraftReceipt?.refresh?.();
  }
  function result(plan) {
    close();
    if (!plan.refused.length) return;
    panel = el('aside', { className: 'bc-rcpt', 'data-adopt-result': '', role: 'dialog', 'aria-label': t('result') },
      el('div', { className: 'bc-rcpt-head' }, el('strong', {}, t('result')), el('button', { type: 'button', className: 'bc-linkbtn', 'data-adopt-close': '', onClick: close }, t('close'))),
      el('p', { className: 'bc-muted' }, t('done', { n: plan.convert.length, m: plan.refused.length })),
      el('ul', { className: 'bc-rcpt-list' }, plan.refused.map((r) => el('li', { 'data-adopt-why': r.reason },
        el('button', { type: 'button', className: 'bc-linkbtn', onClick: () => pick(r.guid) }, r.name || r.guid), ': ' + t('why.' + r.reason)))));
    panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    A.root.appendChild(panel);
    const stage = A.root.querySelector('.bc-stage')?.getBoundingClientRect();
    if (stage) { panel.style.left = Math.max(8, stage.left + 8) + 'px'; panel.style.top = Math.max(8, stage.top + 88) + 'px'; panel.style.maxHeight = Math.max(220, window.innerHeight - stage.top - 160) + 'px'; }
  }
  function pick(guid) { const id = writer()?.byGuid(guid); if (id) A.host.select([A.kb() + id]); }
  function close() { panel?.remove(); panel = null; }
  /** The block in Properties: shown while a fixed wall is picked. */
  function decorate(container) {
    container.querySelector('[data-adopt-block]')?.remove();
    const mine = pickedFixed(writer());
    if (!mine.length) return;
    const button = (scope, key) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-adopt': scope, onClick: () => run(scope) }, t(key));
    const block = el('div', { 'data-adopt-block': '', style: 'margin:.5rem 0' }, // i18n-ignore: CSS
      el('p', { className: 'bc-muted' }, t(mine.length > 1 ? 'lead.many' : 'lead', { n: mine.length })),
      el('p', { style: 'display:flex;flex-wrap:wrap;gap:.35rem;margin:0' }, button('picked', 'make'), button('level', 'make.level'))); // i18n-ignore: CSS
    const at = container.querySelector('.bc-prop-name, [data-pick-count]');
    if (at) at.after(block); else container.prepend(block);
  }
  A = modelUi.extend({ tools: [] });
  A.root.append(el('span', { className: 'visually-hidden', 'data-adopt-runs': '' }, ['picked', 'level'].map((scope) =>
    el('button', { type: 'button', tabIndex: -1, 'data-adopt-run': scope, onClick: () => run(scope) }, A.t(scope === 'level' ? 'input.cmd.modify.make-editable-level' : 'input.cmd.modify.make-editable')))));
  window.bimcraftAdopt = {
    run, decorate, close,
    rclick(key) { return key !== null && pickedFixed(writer()).length ? ['modify.make-editable', 'modify.make-editable-level'] : []; },
  };
  return {};
}
