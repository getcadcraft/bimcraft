/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-adopt-ui.js — "Make editable" for walls, floors, beams and columns another program wrote (wall-adopt.js, floor-adopt.js, member-adopt.js). mountWallAdopt(modelUi) →
 *   commands [data-adopt-run="picked" | "level"] (menus, command list, right-click), a block in Properties for a picked fixed wall,
 *   and the list of the walls left as they were, with each one's reason. Test hook: window.bimcraftAdopt = { run(scope), decorate(el), rclick(key) }.
 */
import { el } from './ui-util.js';
import { has } from './i18n.js';
import { adoptPlan, fixedWallsOn } from './wall-adopt.js';
import { floorAdoptPlan, adoptBoth, fixedFloorsOn, fixedFloorsAll, isFixedFloor } from './floor-adopt.js';   // MW.1097: floors too
import { memberAdoptPlan, fixedMembersOn, fixedMembersAll, fixedMembersByLevel, isFixedMember } from './member-adopt.js';
import { ModelWriter } from './model-write.js';
import { ids } from './ifc-util.js';

export function mountWallAdopt(modelUi) {
  let A = null, panel = null;
  const t = (k, v) => A.t('adopt.' + k, v);
  const writer = () => { const e = A.ed(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  /** The walls, floors, beams and columns that the tools cannot edit, among the picked elements: [{ id, guid, floor, member }]. */
  function pickedFixed(w) {
    const keys = A.selectedKeys(), kb = A.kb();
    if (!w || !keys.length) return [];
    const walls = new Set([...ids(w.api, w.mid, 'IFCWALL'), ...ids(w.api, w.mid, 'IFCWALLSTANDARDCASE'), ...ids(w.api, w.mid, 'IFCWALLELEMENTEDCASE')]);
    const slabs = new Set(ids(w.api, w.mid, 'IFCSLAB'));
    return keys.map((k) => k - kb).map((id) => ({ id, floor: slabs.has(id), member: !slabs.has(id) && !walls.has(id) && isFixedMember(w, id), wall: walls.has(id) }))
      .filter((x) => x.member || (x.wall && !w.readPset(x.id, 'CadCraft_Wall')) || (x.floor && isFixedFloor(w, x.id))).map(({ id, floor, member }) => ({ id, guid: w.guidOf(id), floor, member }));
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
    let walls = mine.filter((x) => !x.floor && !x.member).map((x) => x.guid), floors = mine.filter((x) => x.floor).map((x) => x.guid), members = mine.filter((x) => x.member).map((x) => x.guid);
    if (scope === 'level') { const lv = level(w, mine); walls = lv ? fixedWallsOn(w, lv.guid) : []; floors = lv ? fixedFloorsOn(w, lv.guid) : []; members = lv ? fixedMembersOn(w, lv.guid) : []; }
    if (scope === 'file') { walls = []; floors = fixedFloorsAll(w); members = fixedMembersAll(w); for (const st of levels(w)) walls.push(...fixedWallsOn(w, st)); }
    if (!walls.length && !floors.length && !members.length) { A.host.status(t(scope === 'level' ? 'nolevel.all' : 'pick.all'), true); return; }
    return convert(w, walls, floors, members);
  }
  /** Everything made editable in ONE undo step; the refused ones are listed with their reasons. */
  function convert(w, walls, floors, members) {
    let plan, fp, mp;
    try { plan = adoptPlan(w, walls); fp = floorAdoptPlan(w, floors); mp = memberAdoptPlan(w, members); } catch (e) { console.error(e); A.host.status(A.t('model.err.failed', { why: e.message || e }), true); return; }
    const planned = [...plan.refused.map((r) => ({ ...r, kind: 'wall' })), ...fp.refused.map((r) => ({ ...r, kind: 'floor' })), ...mp.refused.map((r) => ({ ...r, kind: 'member' }))];
    let refused = planned, notes = [], done = null;
    if (plan.convert.length || fp.convert.length || mp.convert.length) {
      let failed = null;
      const change = adoptBoth(plan.convert.map((c) => c.guid), fp.convert.map((c) => c.guid), mp.convert.map((c) => c.guid));
      A.commit((ed) => { done = change(ed); return done; }, { label: t(mp.convert.length ? 'change.all' : fp.convert.length ? 'change.both' : 'change'), verb: A.t('model.verb.changed'), onError: (e, why) => { failed = e; A.host.status(why, true); } });
      // an element found different only when written is in `failed.refused` / `done.refused`, beside what the plan refused
      const late = (list) => (list || []).filter((r) => r.reason === 'differs' && !planned.some((p) => p.guid === r.guid));
      if (failed) { if (failed.refused) result({ n: 0, f: 0, b: 0, c: 0, refused: [...planned, ...late(failed.refused)], notes: [], all: true, both: false }); return; }
      if (done) { refused = [...planned, ...late(done.refused)]; notes = done.notes || []; }
    }
    const made = done ? new Set(done.converted) : null;
    const count = (list, more = () => true) => list.filter((x) => more(x) && (!made || made.has(x.guid))).length;
    const n = count(plan.convert), f = count(fp.convert), b = count(mp.convert, (x) => x.beam), c = count(mp.convert, (x) => !x.beam), m = refused.length;
    const all = members.length > 0, both = !!floors.length;
    A.host.status(all ? t('done.all', { n, f, b, c, m }) : f || both ? t('done.both', { n, f, m }) : t('done', { n, m }), !n && !f && !b && !c);
    result({ n, f, b, c, refused, notes, all, both });
    window.bimcraftReceipt?.refresh?.();
    return { n, f, b, c, m };
  }
  const levels = (w) => ids(w.api, w.mid, 'IFCBUILDINGSTOREY').map((id) => w.guidOf(id));
  function result({ n, f, b, c, refused, notes, all, both }) {
    close();
    if (!refused.length && !notes.length) return;
    const m = refused.length;
    panel = el('aside', { className: 'bc-rcpt', 'data-adopt-result': '', role: 'dialog', 'aria-label': t(all ? 'result.all' : 'result') },
      el('div', { className: 'bc-rcpt-head' }, el('strong', {}, t(all ? 'result.all' : both ? 'result.both' : 'result')), el('button', { type: 'button', className: 'bc-linkbtn', 'data-adopt-close': '', onClick: close }, t('close'))),
      el('p', { className: 'bc-muted' }, all ? t('done.all', { n, f, b, c, m }) : both ? t('done.both', { n, f, m }) : t('done', { n, m })),
      el('ul', { className: 'bc-rcpt-list' }, refused.map((r) => el('li', { 'data-adopt-why': r.reason },
        el('button', { type: 'button', className: 'bc-linkbtn', onClick: () => pick(r.guid) }, r.name || r.guid), ': ' + why(r)))),
      notes.length ? el('ul', { className: 'bc-rcpt-list bc-muted' }, notes.map((x) => el('li', { 'data-adopt-note': '' },
        x.material ? t('note.material', { name: x.name || x.guid, material: x.material }) : t('note.nomaterial', { name: x.name || x.guid })))) : '');
    panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    A.root.appendChild(panel);
    const stage = A.root.querySelector('.bc-stage')?.getBoundingClientRect();
    if (stage) { panel.style.left = Math.max(8, stage.left + 8) + 'px'; panel.style.top = Math.max(8, stage.top + 88) + 'px'; panel.style.maxHeight = Math.max(220, window.innerHeight - stage.top - 160) + 'px'; }
  }
  /** The words for a reason: the floors' and members' own where they mean something else by it (member keys: noBody → no-body). */
  const own = (r) => (r.kind === 'floor' ? 'why.floor.' + r.reason : r.kind === 'member' ? 'why.member.' + r.reason.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()) : '');
  const why = (r) => (own(r) && has('adopt.' + own(r)) ? t(own(r), r.vars) : t('why.' + r.reason));
  function pick(guid) { const id = writer()?.productByGuid(guid); if (id) A.host.select([A.kb() + id]); }   // productByGuid: byGuid knows no beams
  function close() { panel?.remove(); panel = null; }
  function lead(mine) {
    if (mine.some((x) => x.member)) return mine.length > 1 ? t('lead.elements', { n: mine.length }) : t('lead.member');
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
    const floors = fixedFloorsAll(w), wallsAll = byLevel.flatMap((x) => x[1]), members = [...fixedMembersByLevel(w).values()].flat();
    const total = floors.length + wallsAll.length + members.length;
    if (!total) return;
    let left = CAP, nW = 0, nF = 0, nB = 0, nC = 0;
    const later = () => new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < floors.length && left > 0; i += SLICE) {
      const part = floors.slice(i, i + Math.min(SLICE, left)); left -= part.length;
      nF += floorAdoptPlan(w, part).convert.length; await later();
      if (!live() || A.ed() !== ed) return;
    }
    for (let i = 0; i < members.length && left > 0; i += SLICE) {
      const part = members.slice(i, i + Math.min(SLICE, left)); left -= part.length;
      for (const x of memberAdoptPlan(w, part).convert) if (x.beam) nB++; else nC++;
      await later();
      if (!live() || A.ed() !== ed) return;
    }
    for (const [, list] of byLevel) for (let i = 0; i < list.length && left > 0; i += SLICE) {
      const part = list.slice(i, i + Math.min(SLICE, left)); left -= part.length;
      nW += adoptPlan(w, part).convert.length; await later();
      if (!live() || A.ed() !== ed) return;
    }
    w = writer();
    const more = total > CAP;
    if (!nW && !nF && !nB && !nC) return;
    showOffer(nW, nF, nB, nC, more);
  }
  function showOffer(nW, nF, nB, nC, more) {
    closeOffer();
    const parts = [[nW, 'offer.walls'], [nF, 'offer.floors'], [nB, 'offer.beams'], [nC, 'offer.columns']].filter((x) => x[0]).map(([n, key]) => t(key, { n }));
    const [a, b, c, d] = parts;
    const text = more ? t(nB || nC ? 'offer.more.all' : 'offer.more') : t(['offer.one', 'offer.both', 'offer.three', 'offer.four'][parts.length - 1], { a, b, c, d });
    shown = { walls: nW, floors: nF, beams: nB, columns: nC, more, text };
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
