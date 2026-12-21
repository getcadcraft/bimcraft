/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-adopt-ui.js — "Make editable" for walls another program wrote (wall-adopt.js). mountWallAdopt(modelUi) →
 *   commands [data-adopt-run="picked" | "level"] (menus, command list, right-click), a block in Properties for a picked fixed wall,
 *   and the list of the walls left as they were, with each one's reason. Test hook: window.bimcraftAdopt = { run(scope), decorate(el), rclick(key) }.
 */
import { el } from './ui-util.js';
import { has } from './i18n.js';
import { adoptPlan, fixedWallsOn } from './wall-adopt.js';
import { floorAdoptPlan, adoptBoth, fixedFloorsOn, fixedFloorsAll, isFixedFloor } from './floor-adopt.js';   // MW.1097: floors too
import { ModelWriter } from './model-write.js';
import { ids } from './ifc-util.js';

export function mountWallAdopt(modelUi) {
  let A = null, panel = null;
  const t = (k, v) => A.t('adopt.' + k, v);
  const writer = () => { const e = A.ed(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  /** The walls and floors of the model that the tools cannot edit, among the picked elements: [{ id, guid, floor }]. */
  function pickedFixed(w) {
    const keys = A.selectedKeys(), kb = A.kb();
    if (!w || !keys.length) return [];
    const walls = new Set([...ids(w.api, w.mid, 'IFCWALL'), ...ids(w.api, w.mid, 'IFCWALLSTANDARDCASE'), ...ids(w.api, w.mid, 'IFCWALLELEMENTEDCASE')]);
    const slabs = new Set(ids(w.api, w.mid, 'IFCSLAB'));
    return keys.map((k) => k - kb).filter((id) => (walls.has(id) && !w.readPset(id, 'CadCraft_Wall')) || (slabs.has(id) && isFixedFloor(w, id))).map((id) => ({ id, guid: w.guidOf(id), floor: slabs.has(id) }));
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
    let walls = mine.filter((x) => !x.floor).map((x) => x.guid), floors = mine.filter((x) => x.floor).map((x) => x.guid);
    if (scope === 'level') { const lv = level(w, mine); walls = lv ? fixedWallsOn(w, lv.guid) : []; floors = lv ? fixedFloorsOn(w, lv.guid) : []; }
    if (scope === 'file') { walls = []; floors = fixedFloorsAll(w); for (const st of levels(w)) walls.push(...fixedWallsOn(w, st)); }
    if (!walls.length && !floors.length) { A.host.status(t(scope === 'level' ? 'nolevelany' : 'pick.any'), true); return; }
    return convert(w, walls, floors);
  }
  /** Walls and floors made editable in ONE undo step; the refused ones are listed with their reasons. */
  function convert(w, walls, floors) {
    let plan, fp;
    try { plan = adoptPlan(w, walls); fp = floorAdoptPlan(w, floors); } catch (e) { console.error(e); A.host.status(A.t('model.err.failed', { why: e.message || e }), true); return; }
    const refused = [...plan.refused.map((r) => ({ ...r, kind: 'wall' })), ...fp.refused.map((r) => ({ ...r, kind: 'floor' }))];
    const n = plan.convert.length, f = fp.convert.length;
    if (n || f) {
      let failed = false;
      A.commit(adoptBoth(plan.convert.map((c) => c.guid), fp.convert.map((c) => c.guid)), { label: t(f ? 'change.both' : 'change'), verb: A.t('model.verb.changed'), onError: (e, why) => { failed = true; A.host.status(why, true); } });
      if (failed) return;
    }
    A.host.status(f || floors.length ? t('done.both', { n, f, m: refused.length }) : t('done', { n, m: refused.length }), !n && !f);
    result({ convert: [...plan.convert, ...fp.convert], refused, both: !!floors.length });
    window.bimcraftReceipt?.refresh?.();
    return { n, f, m: refused.length };
  }
  const levels = (w) => ids(w.api, w.mid, 'IFCBUILDINGSTOREY').map((id) => w.guidOf(id));
  function result(plan) {
    close();
    if (!plan.refused.length) return;
    panel = el('aside', { className: 'bc-rcpt', 'data-adopt-result': '', role: 'dialog', 'aria-label': t('result') },
      el('div', { className: 'bc-rcpt-head' }, el('strong', {}, t(plan.both ? 'result.both' : 'result')), el('button', { type: 'button', className: 'bc-linkbtn', 'data-adopt-close': '', onClick: close }, t('close'))),
      el('p', { className: 'bc-muted' }, plan.both ? t('done.both', { n: plan.convert.filter((c) => !c.thickness).length, f: plan.convert.filter((c) => c.thickness).length, m: plan.refused.length }) : t('done', { n: plan.convert.length, m: plan.refused.length })),
      el('ul', { className: 'bc-rcpt-list' }, plan.refused.map((r) => el('li', { 'data-adopt-why': r.reason },
        el('button', { type: 'button', className: 'bc-linkbtn', onClick: () => pick(r.guid) }, r.name || r.guid), ': ' + why(r)))));
    panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    A.root.appendChild(panel);
    const stage = A.root.querySelector('.bc-stage')?.getBoundingClientRect();
    if (stage) { panel.style.left = Math.max(8, stage.left + 8) + 'px'; panel.style.top = Math.max(8, stage.top + 88) + 'px'; panel.style.maxHeight = Math.max(220, window.innerHeight - stage.top - 160) + 'px'; }
  }
  /** The words for a reason: the floors' own where a floor means something else by it. */
  const why = (r) => (r.kind === 'floor' && has('adopt.why.floor.' + r.reason) ? t('why.floor.' + r.reason) : t('why.' + r.reason));
  function pick(guid) { const id = writer()?.byGuid(guid); if (id) A.host.select([A.kb() + id]); }
  function close() { panel?.remove(); panel = null; }
  function lead(mine) {
    const f = mine.filter((x) => x.floor).length, n = mine.length - f;
    if (f && n) return t('lead.mixed', { n, f });
    if (f) return f > 1 ? t('lead.floors', { n: f }) : t('lead.floor');
    return t(n > 1 ? 'lead.many' : 'lead', { n });
  }
  /** The block in Properties: shown while a fixed wall or floor is picked. */
  function decorate(container) {
    container.querySelector('[data-adopt-block]')?.remove();
    const mine = pickedFixed(writer());
    if (!mine.length) return;
    const button = (scope, key) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-adopt': scope, onClick: () => run(scope) }, t(key));
    const block = el('div', { 'data-adopt-block': '', style: 'margin:.5rem 0' }, // i18n-ignore: CSS
      el('p', { className: 'bc-muted' }, lead(mine)),
      el('p', { style: 'display:flex;flex-wrap:wrap;gap:.35rem;margin:0' }, button('picked', 'make'), button('level', 'make.level'))); // i18n-ignore: CSS
    const at = container.querySelector('.bc-prop-name, [data-pick-count]');
    if (at) at.after(block); else container.prepend(block);
  }
  // ---- the offer when a file from another program opens (MW.1097)
  const SLICE = 300, CAP = 2000;
  let offer = null, token = 0, shown = null;
  const offerOn = () => { try { return JSON.parse(localStorage.getItem('bimcraft.settings') || '{}').offerAdopt !== false; } catch (e) { return true; } };
  function closeOffer() { offer?.remove(); offer = null; }
  /** A file has opened: count, in slices, what could be made editable; show one line when it is anything. Never for a file whose elements are already ours. */
  function opened() {
    closeOffer(); shown = null;
    const mine = ++token;
    if (!offerOn()) return;
    const attempt = (tries) => setTimeout(async () => {   // after the opening receipt has had its turn; once more if the model is not ready yet
      if (mine !== token) return;
      if (!writer() && tries < 6) { attempt(tries + 1); return; }
      try { await count(mine); } catch (e) { console.warn('make editable offer:', e); if (tries < 6 && mine === token) attempt(tries + 3); }   // i18n-ignore: a console note
    }, 1500);
    attempt(0);
  }
  async function count(mine) {
    const live = () => mine === token && !!writer();
    if (!live()) return;
    const ed = A.ed();
    let w = writer();
    const byLevel = levels(w).map((st) => [st, fixedWallsOn(w, st)]);
    const floors = fixedFloorsAll(w), wallsAll = byLevel.flatMap((x) => x[1]);
    const total = floors.length + wallsAll.length;
    if (!total) return;
    let left = CAP, nW = 0, nF = 0;
    const later = () => new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < floors.length && left > 0; i += SLICE) {
      const part = floors.slice(i, i + Math.min(SLICE, left)); left -= part.length;
      nF += floorAdoptPlan(w, part).convert.length; await later();
      if (!live() || A.ed() !== ed) return;
    }
    for (const [, list] of byLevel) for (let i = 0; i < list.length && left > 0; i += SLICE) {
      const part = list.slice(i, i + Math.min(SLICE, left)); left -= part.length;
      nW += adoptPlan(w, part).convert.length; await later();
      if (!live() || A.ed() !== ed) return;
    }
    w = writer();
    const more = total > CAP;
    if (!nW && !nF) return;
    showOffer(nW, nF, more);
  }
  function showOffer(nW, nF, more) {
    closeOffer();
    const a = nW ? t('offer.walls', { n: nW }) : '', b = nF ? t('offer.floors', { n: nF }) : '';
    const text = more ? t('offer.more') : nW && nF ? t('offer.both', { a, b }) : t('offer.one', { a: a || b });
    shown = { walls: nW, floors: nF, more, text };
    offer = el('aside', { className: 'bc-rcpt bc-adopt-offer', 'data-adopt-offer': '', role: 'status', style: 'width:min(34rem,calc(100vw - 1rem))' }, // i18n-ignore: CSS
      el('p', {}, text),
      el('div', { className: 'bc-rcpt-head' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-adopt-offer-run': '', onClick: () => { closeOffer(); const w = writer(); if (w) run('file'); } }, t('offer.run')),
        el('button', { type: 'button', className: 'bc-linkbtn', 'data-adopt-offer-close': '', 'aria-label': t('offer.close'), title: t('offer.close'), onClick: closeOffer }, '\u00d7')));
    A.root.appendChild(offer);
    const stage = A.root.querySelector('.bc-stage')?.getBoundingClientRect();
    if (stage) { offer.style.left = Math.max(8, stage.right - offer.offsetWidth - 8) + 'px'; offer.style.bottom = Math.max(8, window.innerHeight - stage.bottom + 48) + 'px'; }
  }
  A = modelUi.extend({ tools: [] });
  A.root.append(el('span', { className: 'visually-hidden', 'data-adopt-runs': '' }, ['picked', 'level'].map((scope) =>
    el('button', { type: 'button', tabIndex: -1, 'data-adopt-run': scope, onClick: () => run(scope) }, A.t(scope === 'level' ? 'input.cmd.modify.make-editable-level' : 'input.cmd.modify.make-editable')))));
  window.bimcraftAdopt = {
    run, decorate, close, opened, pick, offerState: () => shown, closeOffer,
    rclick(key) { return key !== null && pickedFixed(writer()).length ? ['modify.make-editable', 'modify.make-editable-level'] : []; },
  };
  return { opened };
}
