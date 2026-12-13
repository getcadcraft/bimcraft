/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-options-ui.js: the Design options panel (0.14 MW.286; design-options.js has the model). Left panel, section "Design options":
 *   New set (name, first option) · per set: its options with how many elements each holds, Make primary, Edit / Stop editing,
 *   Add selection, Select, Rename, Remove · Accept primary (primary elements become ordinary, the others go, the set is gone) · Delete set
 *   Move selection to the main model · a chip beside the status line names the option being edited.
 * Every change is ONE undo step through IfcEditor.modelChange. Which option a view shows is chosen in the view's properties.
 * mountDesignOptions(host): host = { root, editor(), model(), selection(), select(keys), status(text, isError), afterEdit() }.
 * Test hook: window.bimcraftDesignOptions = { render, changed, sets, editing, state }.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { KEY_SPAN } from './ifc-model.js';
import { ModelWriter } from './model-write.js';
import { readSets, addSet, addOption, setPrimary, assign, toMain, acceptPrimary, renameOption, removeOption, removeSet, guidsOf, setEditing, editOption, countNotPrimary } from './design-options.js';

export function mountDesignOptions(host) {
  const box = host.root?.querySelector('[data-mw286]');
  if (!box) return null;
  const S = { sets: [], rename: '', newSet: '', newFirst: '', newOpt: {} };
  const ed = () => host.editor();
  const W = () => { const e = ed(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  const say = (err) => host.status(err.key ? t(err.key, err.fill || {}) : String(err.message || err), true);
  // the chip beside the status line: which option is being edited
  const chip = el('span', { className: 'bc-chip bc-dopt-chip', 'data-dopt-chip': '', hidden: true });
  host.root.querySelector('[data-status]')?.before(chip);
  function read() { try { const w = W(); S.sets = w ? readSets(w) : []; } catch (e) { S.sets = []; } }
  function showChip() {
    const cur = editOption();
    const live = cur && S.sets.some((s) => s.set === cur.set && s.options.some((o) => o.name === cur.option));
    if (cur && !live) setEditing();
    chip.hidden = !live;
    chip.textContent = live ? t('dopt.chip', { set: cur.set, option: cur.option }) : '';
  }
  function run(o, label, done) {
    const e = ed();
    if (!e) { host.status(t('eg58.nomodel'), true); return null; }
    let r;
    try { r = e.modelChange(o, { label, verb: t('dopt.verb') }); } catch (err) { say(err); return null; }
    Promise.resolve(host.afterEdit()).then(() => { if (done) host.status(typeof done === 'function' ? done(r) : done); render(); });
    return r;
  }
  function selectedGuids() {
    const e = ed(), m = host.model();
    if (!e || !m) return [];
    const kb = m.keyBase || 0, out = [];
    for (const k of host.selection()) {
      if (k < kb || k >= kb + KEY_SPAN) continue;
      try { const l = e.api.GetLine(e.mid, k - kb, false); const g = l?.GlobalId?.value ?? l?.GlobalId; if (g) out.push(String(g)); } catch (err) { /* not a line */ }
    }
    return out;
  }
  function edit(set, option) {
    const cur = editOption();
    if (cur && cur.set === set && cur.option === option) setEditing(); else setEditing(set, option);
    host.refreshPlan?.(); host.afterEdit(); render();   // the plan shows the option being edited
  }
  function addSelection(set, option) {
    const g = selectedGuids();
    if (!g.length) { host.status(t('dopt.need.pick'), true); return; }
    run(assign(g, set, option), t('dopt.add.label', { option }), t('dopt.added', { n: g.length, option }));
  }
  function moveToMain() {
    const g = selectedGuids();
    if (!g.length) { host.status(t('dopt.need.pick'), true); return; }
    run(toMain(g), t('dopt.main.label'), t('dopt.moved', { n: g.length }));
  }
  function selectOf(set, option) {
    const e = ed(), m = host.model(), w = W();
    if (!e || !m || !w) return;
    const keys = guidsOf(w, set, option).map((g) => w.productByGuid(g)).filter((x) => x !== null && x !== undefined).map((id) => (m.keyBase || 0) + id);
    host.select?.(keys);
  }
  function optRow(s, o) {
    const cur = editOption(), editing = cur && cur.set === s.set && cur.option === o.name;
    const b = (key, attr, fn) => el('button', { type: 'button', className: 'bc-linkbtn', [attr]: '', onClick: fn }, t(key));
    const name = S.rename === s.set + '\u0000' + o.name
      ? (() => { const i = el('input', { className: 'bc-input', value: o.name, maxLength: 60, 'data-dopt-name': '', 'aria-label': t('dopt.rename') }); const go = () => { const v = i.value.trim(); S.rename = ''; if (v && v !== o.name) run(renameOption(s.set, o.name, v), t('dopt.rename.label', { name: v })); else render(); }; i.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } else if (ev.key === 'Escape') { S.rename = ''; render(); } }); i.addEventListener('blur', go); setTimeout(() => i.focus(), 0); return i; })()
      : el('span', { 'data-dopt-option': o.name }, o.name);
    return el('tr', { 'data-dopt-row': s.set + '/' + o.name, className: editing ? 'is-current' : '' },
      el('td', {}, name, o.primary ? el('span', { className: 'bc-sub', 'data-dopt-primary': '' }, ' ' + t('dopt.primary')) : '', editing ? el('span', { className: 'bc-sub', 'data-dopt-editing': '' }, ' ' + t('dopt.editing')) : ''),
      el('td', { 'data-dopt-count': '' }, String(o.count)),
      el('td', { className: 'bc-massopt-acts' },
        !o.primary ? b('dopt.makeprimary', 'data-dopt-makeprimary', () => run(setPrimary(s.set, o.name), t('dopt.primary.label', { option: o.name }), t('dopt.primary.done', { option: o.name }))) : '',
        b(editing ? 'dopt.stop' : 'dopt.edit', 'data-dopt-edit', () => edit(s.set, o.name)),
        b('dopt.addsel', 'data-dopt-addsel', () => addSelection(s.set, o.name)),
        b('dopt.select', 'data-dopt-select', () => selectOf(s.set, o.name)),
        b('dopt.rename', 'data-dopt-rename', () => { S.rename = s.set + '\u0000' + o.name; render(); }),
        s.options.length > 1 ? b('dopt.remove', 'data-dopt-remove', () => run(removeOption(s.set, o.name), t('dopt.remove.label', { option: o.name }), t('dopt.removed', { option: o.name }))) : ''));
  }
  function render() {
    read();
    const kids = [el('p', { className: 'bc-muted' }, t('dopt.intro'))];
    const nm = el('input', { className: 'bc-input', value: S.newSet, maxLength: 60, 'data-dopt-newset': '', 'aria-label': t('dopt.newset') });
    const first = el('input', { className: 'bc-input', value: S.newFirst, maxLength: 60, 'data-dopt-newfirst': '', 'aria-label': t('dopt.first') });
    nm.addEventListener('input', () => { S.newSet = nm.value; }); first.addEventListener('input', () => { S.newFirst = first.value; });
    kids.push(el('label', { className: 'bc-4d-grouplabel' }, el('span', {}, t('dopt.newset')), nm), el('label', { className: 'bc-4d-grouplabel' }, el('span', {}, t('dopt.first')), first),
      el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-dopt-addset': '', onClick: () => { const n = S.newSet, f = S.newFirst; if (run(addSet(n, f), t('dopt.addset.label', { name: n }), t('dopt.addset.done', { name: n })) !== null) { S.newSet = ''; S.newFirst = ''; } } }, t('dopt.addset')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dopt-tomain': '', onClick: moveToMain }, t('dopt.tomain'))));
    if (!S.sets.length) kids.push(el('p', { className: 'bc-muted', 'data-dopt-empty': '' }, t('dopt.none')));
    for (const s of S.sets) {
      kids.push(el('h4', { className: 'bc-massopt-set', 'data-dopt-setname': s.set }, s.set, ' ', el('span', { className: 'bc-sub' }, t('dopt.count', { n: s.options.length, e: s.count }))));
      kids.push(el('div', { className: 'bc-massopt-scroll' }, el('table', { className: 'bc-massopt-table' },
        el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, t('dopt.col.option')), el('th', { scope: 'col' }, t('dopt.col.count')), el('th', {}, ''))),
        el('tbody', {}, s.options.map((o) => optRow(s, o))))));
      const oi = el('input', { className: 'bc-input', value: S.newOpt[s.set] || '', maxLength: 60, 'data-dopt-newopt': s.set, 'aria-label': t('dopt.newopt') });
      oi.addEventListener('input', () => { S.newOpt[s.set] = oi.value; });
      kids.push(el('div', { className: 'bc-find-row' }, oi,
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dopt-addopt': s.set, onClick: () => { const v = S.newOpt[s.set] || ''; if (run(addOption(s.set, v), t('dopt.addopt.label', { option: v }), t('dopt.addopt.done', { option: v })) !== null) S.newOpt[s.set] = ''; } }, t('dopt.addopt')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dopt-accept': s.set, title: t('dopt.accept.note'), onClick: () => run(acceptPrimary(s.set), t('dopt.accept.label', { set: s.set }), (r) => t('dopt.accept.done', { kept: r?.kept ?? 0, deleted: r?.deleted ?? 0 })) }, t('dopt.accept')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dopt-delset': s.set, onClick: () => run(removeSet(s.set), t('dopt.delset.label', { set: s.set }), t('dopt.delset.done', { set: s.set })) }, t('dopt.delset'))));
    }
    if (S.sets.length) kids.push(el('p', { className: 'bc-muted' }, t('dopt.note')));
    box.replaceChildren(...kids);
    showChip();
  }
  const changed = () => { if (box.closest('details')?.open) { try { render(); } catch (e) { /* nothing to show yet */ } } else { read(); showChip(); } };
  box.closest('details')?.addEventListener('toggle', (ev) => { if (ev.target.open) render(); });
  const api = { render, changed, sets: () => { read(); return S.sets; }, editing: editOption, edit, notPrimary: () => { const w = W(); return w ? countNotPrimary(w) : 0; }, state: S };
  if (typeof window !== 'undefined') window.bimcraftDesignOptions = api;
  return api;
}
