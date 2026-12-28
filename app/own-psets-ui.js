/* SPDX-License-Identifier: Apache-2.0 */
/**
 * own-psets-ui.js: property sets of your own (MW.497, lane 2). The model is own-psets.js, the file side own-psets-ifc.js.
 *   mountOwnPsets({ ST, el, t, status, afterEdit, renderChanges, keysOfGuids(guids), reshow(), pickKeys(keys), fileMm(), displayMm(text), showMm(mm) }) → { open(), decorate(container, ids), state() }
 *   open()  dialog [data-ops-dialog]: the sets [data-ops-set], the fields of the chosen set [data-ops-field], Add set [data-ops-addset], Add field [data-ops-addfield]
 *           (name [data-ops-fname], kind [data-ops-fkind], choices [data-ops-flist], start [data-ops-fstart]), Rename [data-ops-rename], Remove [data-ops-remove],
 *           Split [data-ops-split] / Merge [data-ops-merge]; the line [data-ops-say].
 *   decorate(container, ids)  the Properties block [data-ops-block]: Put a set on these [data-ops-put], Take off [data-ops-off], Select by set [data-ops-select],
 *           and one input per field of each own set the elements carry [data-ops-input]; one change fills every selected element in ONE undo step.
 * Carried between projects (MW.791, own-psets-file.js): Save sets to a file [data-ops-savefile] (ticks [data-ops-tick], [data-ops-filego]) and Bring sets from a
 *   file [data-ops-bringfile] (hidden input [data-ops-filein]; one row [data-ops-in] per set: a tick, or for a set already there [data-ops-mode]).
 * A hidden opener [data-ops-open] is the command's button (the registry clicks it).
 */
import * as P from './own-psets.js';
import * as F from './own-psets-file.js';
import * as S2 from './shared-params-file.js';
import { download } from './util.js';
import { readList, writeList, readHolders, applyChanges, readScopes } from './own-psets-ifc.js';
import { ModelWriter } from './model-write.js';

export function mountOwnPsets({ ST, el, t, status, afterEdit = () => {}, renderChanges = () => {}, selectedIds = () => [], keysOfGuids = () => [], reshow = () => {}, pickKeys = () => {}, fileMm = () => 1, displayMm = () => NaN, showMm = (mm) => String(mm) }) {
  const editor = () => (ST.mode === 'ifc' && ST.model && ST.editor?.mid != null ? ST.editor : null);
  const writer = () => { const e = editor(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  const guidOf = (e, id) => { try { return e.api.GetLine(e.mid, id, false)?.GlobalId?.value || null; } catch (x) { return null; } };
  const S = { sel: '' };
  let dlg = null, refs = {};

  const state = () => { const w = writer(); if (!w) return { project: P.emptyProject(), holders: [] }; const project = readList(w); return { project, holders: readHolders(w, project) }; };
  const say = (text, bad) => { if (refs.say) { refs.say.textContent = text || ''; refs.say.className = 'bc-muted' + (bad ? ' text-danger' : ''); } status(text || '', !!bad); };
  const errText = (r) => {   // a refusal from the model, worded through the lang file
    const key = r.code ? 'ops.err.' + r.code : null, why = r.code ? 'ops.why.' + r.code : null;
    if (key && t(key) !== key) return t(key);
    return t('ops.err.generic', { why: (why && t(why, { max: P.MAX_NAME }) !== why ? t(why, { max: P.MAX_NAME }) : r.error) + (r.field ? ' (' + r.field + ')' : '') });
  };
  /** Apply a model result as ONE undo step: the changed list (if any) and the changes to the elements. */
  function commit(r, { label, done, keepDlg = true }) {
    const e = editor();
    if (!e) { status(t('model.needs.ifc'), true); return false; }
    if (!r.ok) { say(errText(r), true); return false; }
    try { e.modelChange((x) => new ModelWriter(x.W, x.api, x.mid).run((w) => { if (r.project) writeList(w, r.project); applyChanges(w, r.changes || []); }), { label: label || t('ops.label'), verb: t('ops.verb') }); }
    catch (err) { console.error(err); say(err.key ? t(err.key) : err.message, true); return false; }
    renderChanges(); afterEdit();
    if (done) say(done);
    if (keepDlg && dlg) render();
    reshow();
    return true;
  }
  const pretty = (v) => (typeof v === 'boolean' ? (v ? t('ops.yes') : t('ops.no')) : String(v ?? ''));

  // ---- the editor of sets ----
  const field = (label, node) => el('label', { className: 'd-block' }, el('span', {}, label + ' '), node);
  function build() {
    refs.list = el('select', { className: 'bc-input', 'data-ops-set': '', size: 6, 'aria-label': t('ops.sets'), });
    refs.list.addEventListener('change', () => { S.sel = refs.list.value; render(); });
    refs.table = el('table', { className: 'bc-table', 'data-ops-field': '' });
    refs.name = el('input', { type: 'text', className: 'bc-input', 'data-ops-name': '', maxLength: 80, 'aria-label': t('ops.name') });
    refs.fname = el('input', { type: 'text', className: 'bc-input', 'data-ops-fname': '', maxLength: 80, 'aria-label': t('ops.fname') });
    refs.fkind = el('select', { className: 'bc-input', 'data-ops-fkind': '', 'aria-label': t('ops.fkind') }, P.KINDS.map((k) => el('option', { value: k }, t('ops.kind.' + k))));
    refs.flist = el('input', { type: 'text', className: 'bc-input', 'data-ops-flist': '', placeholder: t('ops.flist.ph'), 'aria-label': t('ops.flist') });
    refs.fstart = el('input', { type: 'text', className: 'bc-input', 'data-ops-fstart': '', 'aria-label': t('ops.fstart') });
    refs.other = el('select', { className: 'bc-input', 'data-ops-other': '', 'aria-label': t('ops.other') });
    refs.moveNames = el('input', { type: 'text', className: 'bc-input', 'data-ops-move': '', placeholder: t('ops.move.ph'), 'aria-label': t('ops.move') });
    refs.say = el('p', { className: 'bc-muted', 'data-ops-say': '', role: 'status' });
    const btn = (attr, key, fn) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', ['data-ops-' + attr]: '', onClick: fn }, t(key));
    refs.panel = el('div', { 'data-ops-panel': '' });
    refs.fileIn = el('input', { type: 'file', accept: F.FILE_EXT + ',.json,application/json', hidden: true, 'data-ops-filein': '' });
    refs.fileIn.addEventListener('change', readFile);
    // MW.1339: the shared parameter text file, by button or dropped on this dialog
    refs.spIn = el('input', { type: 'file', accept: '.txt,text/plain', hidden: true, 'data-ops-spin': '' });
    refs.spIn.addEventListener('change', () => { const f = refs.spIn.files?.[0]; refs.spIn.value = ''; readShared(f); });
    dlg = el('dialog', { className: 'bc-dialog bc-ops', 'data-ops-dialog': '', 'aria-label': t('ops.title') },
      el('h3', {}, t('ops.title')), el('p', { className: 'bc-muted' }, t('ops.hint')),
      el('p', { className: 'bc-lib-actions' }, btn('savefile', 'ops.file.save', chooseSave), btn('bringfile', 'ops.file.bring', () => refs.fileIn.click()), refs.fileIn),
      el('p', { className: 'bc-lib-actions' }, btn('spread', 'ops.sp.read', () => refs.spIn.click()), btn('spwrite', 'ops.sp.write', chooseWrite), refs.spIn, el('span', { className: 'bc-muted' }, t('ops.sp.drop'))),
      refs.panel,
      el('div', { className: 'd-flex gap-3 flex-wrap' },
        el('div', {}, refs.list, field(t('ops.name'), refs.name),
          el('p', { className: 'bc-lib-actions' }, btn('addset', 'ops.addset', addSet), btn('rename', 'ops.rename', renameSet), btn('remove', 'ops.remove', removeSet))),
        el('div', {}, refs.table,
          el('p', { className: 'bc-h' }, t('ops.addfield')),
          field(t('ops.fname'), refs.fname), field(t('ops.fkind'), refs.fkind), field(t('ops.flist'), refs.flist), field(t('ops.fstart'), refs.fstart),
          el('p', { className: 'bc-lib-actions' }, btn('addfield', 'ops.addfield', addField)),
          el('p', { className: 'bc-h' }, t('ops.splitmerge')),
          field(t('ops.move'), refs.moveNames), btn('split', 'ops.split', splitSet),
          field(t('ops.other'), refs.other), btn('merge', 'ops.merge', mergeSets))),
      refs.say,
      el('p', { className: 'bc-lib-actions' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ops-close': '', onClick: () => dlg.close() }, t('ops.close'))));
    dlg.addEventListener('close', () => { dlg.remove(); dlg = null; refs = {}; });
    const hasFile = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    for (const type of ['dragenter', 'dragover']) dlg.addEventListener(type, (e) => { if (hasFile(e)) { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; } });
    dlg.addEventListener('drop', (e) => { if (!hasFile(e)) return; e.preventDefault(); e.stopPropagation(); readShared(e.dataTransfer.files[0]); });
  }
  function render() {
    if (!dlg) return;
    const { project, holders } = state(), sets = project.sets;
    if (!sets.some((s) => s.name === S.sel)) S.sel = sets[0]?.name || '';
    refs.list.replaceChildren(...sets.map((s) => { const n = holders.filter((h) => h.sets[s.name]).length; return el('option', { value: s.name, selected: s.name === S.sel }, s.name + ' (' + n + ')'); }));
    const cur = sets.find((s) => s.name === S.sel);
    refs.table.replaceChildren(el('thead', {}, el('tr', {}, ...['ops.fname', 'ops.fkind', 'ops.fstart', ''].map((k) => el('th', { scope: 'col' }, k ? t(k) : '')))),
      el('tbody', {}, ...(cur?.fields || []).map((f) => el('tr', { 'data-ops-frow': f.name },
        el('td', {}, (() => { const i = el('input', { type: 'text', className: 'bc-input', value: f.name, 'data-ops-frename': f.name, 'aria-label': t('ops.frename') }); i.addEventListener('change', () => commit(P.renameField(project, cur.name, f.name, i.value, holders), { done: t('ops.done.frename') })); return i; })()),
        el('td', {}, t('ops.kind.' + f.kind) + (f.list ? ' (' + f.list.join(', ') + ')' : '')), el('td', {}, f.kind === 'length' ? showMm(P.startValue(f) * fileMm()) : pretty(P.startValue(f))),
        el('td', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ops-fremove': f.name, onClick: () => commit(P.removeField(project, cur.name, f.name, holders), { done: t('ops.done.fremove') }) }, t('ops.remove')))))));
    refs.other.replaceChildren(...sets.filter((s) => s.name !== S.sel).map((s) => el('option', { value: s.name }, s.name)));
  }
  const cur = () => { const { project, holders } = state(); return { project, holders }; };
  function addSet() { const { project } = cur(); const name = refs.name.value; const r = P.addSet(project, name, []); if (commit(r, { done: t('ops.done.addset') })) { S.sel = name.trim(); render(); refs.name.value = ''; } }
  function renameSet() { const { project, holders } = cur(); commit(P.renameSet(project, S.sel, refs.name.value, holders), { done: t('ops.done.rename') }); }
  function removeSet() { const { project, holders } = cur(); commit(P.removeSet(project, S.sel, holders), { done: t('ops.done.remove') }); }
  function addField() {
    const { project, holders } = cur();
    const kind = refs.fkind.value;
    let start = refs.fstart.value;
    if (kind === 'length' && start.trim()) {   // typed in the display units, kept in the file's units
      const mm = displayMm(start);
      if (!Number.isFinite(mm)) { say(t('ops.err.number'), true); return; }
      start = mm / fileMm();
    }
    const list = kind === 'choice' ? refs.flist.value.split(',') : undefined;
    commit(P.addField(project, S.sel, { name: refs.fname.value, kind, list, start }, holders), { done: t('ops.done.addfield') });
  }
  function splitSet() { const { project, holders } = cur(); const names = refs.moveNames.value.split(',').map((s) => s.trim()).filter(Boolean); commit(P.splitSet(project, S.sel, names, refs.name.value, holders), { done: t('ops.done.split') }); }
  function mergeSets() { const { project, holders } = cur(); commit(P.mergeSets(project, S.sel, refs.other.value, holders), { done: t('ops.done.merge') }); }

  // ---- carried between projects (MW.791) ----
  const panel = (...kids) => refs.panel.replaceChildren(...kids);
  const goBar = (key, fn) => el('p', { className: 'bc-lib-actions' },
    el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ops-filego': '', onClick: fn }, t(key)),
    el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ops-filecancel': '', onClick: () => panel() }, t('ops.file.cancel')));
  const tick = (name, attr) => el('input', { type: 'checkbox', checked: true, [attr]: name });
  function chooseSave() {
    const { project } = cur();
    if (!project.sets.length) { panel(); say(t('ops.file.nosets'), true); return; }
    say('');
    const boxes = project.sets.map((s) => [s.name, tick(s.name, 'data-ops-tick')]);
    panel(el('p', { className: 'bc-h' }, t('ops.file.save.h')), ...boxes.map(([name, box]) => el('label', { className: 'd-block' }, box, ' ' + name)),
      goBar('ops.file.save.go', () => {
        const names = boxes.filter(([, box]) => box.checked).map(([name]) => name);
        if (!names.length) { say(t('ops.file.pick'), true); return; }
        download(F.writeSets(cur().project, names, fileMm()), 'property-sets' + F.FILE_EXT, 'application/json');
        panel(); say(t('ops.file.saved', { n: names.length }));
      }));
  }
  async function readFile() {
    const f = refs.fileIn.files?.[0];
    refs.fileIn.value = '';
    if (!f || !dlg) return;
    panel(); say('');
    let r;
    try { r = f.size > F.MAX_BYTES ? { ok: false, error: 'toobig' } : F.readSets(await f.text()); }
    catch (e) { console.error(e); r = { ok: false, error: 'notours' }; }
    if (!dlg) return;
    if (!r.ok) { say(t('ops.file.err.' + r.error, { name: r.name || '' }), true); return; }
    if (!r.sets.length) { say(t('ops.file.empty'), true); return; }
    chooseBring(r.sets);
  }
  const clashText = (name, fields) => t('ops.file.clash', { set: name, field: fields.join(', ') });
  function chooseBring(incoming) {
    const plan = F.planBring(cur().project, incoming);
    const picks = [];
    const rows = plan.map((x) => {
      const what = x.set.fields.map((f) => f.name + ' (' + t('ops.kind.' + f.kind) + ')').join(', ');
      let head;
      if (!x.there) {
        const box = tick(x.name, 'data-ops-tick');
        picks.push(() => (box.checked ? { name: x.name } : null));
        head = el('label', { className: 'd-block' }, box, ' ' + x.name);
      } else {
        const sel = el('select', { className: 'bc-input', 'data-ops-mode': x.name, disabled: !!x.clash.length, 'aria-label': t('ops.file.mode', { set: x.name }) }, F.MODES.map((m) => el('option', { value: m }, t('ops.file.mode.' + m))));
        picks.push(() => ({ name: x.name, mode: x.clash.length ? 'missing' : sel.value }));   // a clashing set is reported as skipped
        head = el('div', {}, x.name + ' ', el('strong', { 'data-ops-there': '' }, t('ops.file.there')), ' ', sel);
      }
      return el('div', { 'data-ops-in': x.name }, head, el('div', { className: 'bc-muted' }, what), ...(x.clash.length ? [el('div', { className: 'text-danger', 'data-ops-clash': '' }, clashText(x.name, x.clash))] : []));
    });
    panel(el('p', { className: 'bc-h' }, t('ops.file.bring.h')), ...rows, goBar('ops.file.bring.go', () => {
      const { project, holders } = cur();
      const chosen = picks.map((p) => p()).filter(Boolean);
      const r = F.bringSets(project, incoming, chosen, holders, fileMm());
      if (!r.ok) { say(errText(r), true); return; }
      const notes = r.skipped.map((s) => clashText(s.name, s.fields));
      if (!r.added.length && !r.updated.length) { panel(); say([t('ops.file.nothing'), ...notes].join(' '), !!notes.length); return; }
      const done = [t('ops.file.done', { added: r.added.length, updated: r.updated.length }), ...notes].join(' ');
      if (commit(r, { label: t('ops.label.bring'), done })) { panel(); S.sel = r.added[0] || r.updated[0]; render(); }
    }));
  }

  // ---- the shared parameter file (MW.1339, shared-params-file.js) ----
  async function readShared(file) {
    if (!file || !dlg) return;
    panel(); say('');
    let r;
    try { r = file.size > S2.MAX_BYTES ? { ok: false, error: 'toobig' } : S2.readShared(new Uint8Array(await file.arrayBuffer())); }
    catch (e) { console.error(e); r = { ok: false, error: 'notshared' }; }
    if (!dlg) return;
    if (!r.ok) { say(t('ops.sp.err.' + r.error), true); return; }
    chooseShared(r);
  }
  function chooseShared(parsed) {
    const plan = S2.planShared(cur().project, parsed);
    const groupBoxes = new Map(), paramBoxes = new Map(), modes = new Map();
    const rows = plan.map((g) => {
      const box = el('input', { type: 'checkbox', checked: !g.problem, disabled: !!g.problem, 'data-ops-spgroup': g.group.name });
      groupBoxes.set(g.key, box);
      const list = g.params.map((x) => {
        const tickBox = el('input', { type: 'checkbox', checked: !g.problem, disabled: !!g.problem, 'data-ops-spparam': x.param.name });
        paramBoxes.set(x.key, tickBox);
        let mode = null;
        if (x.clash) {
          mode = el('select', { className: 'bc-input', 'data-ops-spmode': x.param.name, 'aria-label': t('ops.sp.clash', { name: x.param.name }) }, el('option', { value: 'mine' }, t('ops.sp.mine')), el('option', { value: 'file' }, t('ops.sp.file')));
          modes.set(x.key, mode);
        }
        return el('li', {}, el('label', {}, tickBox, ' ' + x.param.name), el('span', { className: 'bc-muted' }, ' ' + x.param.type + ', ' + t('ops.kind.' + x.kind) + (x.param.description ? ': ' + x.param.description : '')),   // i18n-ignore: separators
          ...(mode ? [' ', el('strong', {}, t('ops.sp.there')), ' ', mode, ...(x.clash.sameKind ? [] : [el('div', { className: 'text-danger' }, t('ops.sp.kinds', { have: t('ops.kind.' + x.clash.kind), file: t('ops.kind.' + x.kind) }))])] : []));
      });
      box.addEventListener('change', () => { for (const x of g.params) { const b = paramBoxes.get(x.key); b.checked = box.checked; b.disabled = !box.checked; } });
      return el('div', { 'data-ops-spin-group': g.group.name }, el('label', { className: 'd-block' }, box, ' ', el('strong', {}, g.group.name)),
        ...(g.problem ? [el('div', { className: 'text-danger' }, t('ops.sp.badgroup'))] : []), el('ul', {}, ...list));
    });
    panel(el('p', { className: 'bc-h' }, t('ops.sp.read.h', { groups: plan.length, params: parsed.params.length })),
      ...(parsed.skipped.length ? [el('p', { className: 'text-danger', 'data-ops-spskipped': '' }, t('ops.sp.skipped', { n: parsed.skipped.length, lines: parsed.skipped.slice(0, 8).map((s) => s.line ?? '').filter(Boolean).join(', ') || '-' }))] : []),
      el('div', { style: 'max-height:40vh;overflow:auto' }, ...rows), goBar('ops.sp.go', () => {
        const { project, holders } = cur();
        const ticked = (m) => new Set([...m].filter(([, b]) => b.checked).map(([k]) => k));
        const r = S2.bringShared(project, parsed, { groups: ticked(groupBoxes), params: ticked(paramBoxes), clash: new Map([...modes].map(([k, s]) => [k, s.value])) }, holders);
        if (!r.ok) { say(errText(r), true); return; }
        if (!r.added && !r.replaced && JSON.stringify(r.project) === JSON.stringify(project)) { panel(); say(t('ops.sp.nothing')); return; }
        if (commit(r, { label: t('ops.sp.label'), done: t('ops.sp.done', { added: r.added, replaced: r.replaced, kept: r.kept }) })) { panel(); S.sel = r.sets[0] || S.sel; render(); }
      }));
  }
  function chooseWrite() {
    const { project } = cur();
    if (!project.sets.length) { panel(); say(t('ops.file.nosets'), true); return; }
    say('');
    const boxes = project.sets.map((s) => [s.name, tick(s.name, 'data-ops-tick')]);
    panel(el('p', { className: 'bc-h' }, t('ops.sp.write.h')), el('p', { className: 'bc-muted' }, t('ops.sp.write.note')), ...boxes.map(([name, box]) => el('label', { className: 'd-block' }, box, ' ' + name)),
      goBar('ops.sp.write.go', () => {
        const names = boxes.filter(([, box]) => box.checked).map(([name]) => name);
        if (!names.length) { say(t('ops.file.pick'), true); return; }
        const r = S2.writeShared(cur().project, names);
        // new ids are stored in the project first (one Undo), so the next write gives the same ones
        if (r.fresh && !commit({ ok: true, project: r.project, changes: [] }, { label: t('ops.sp.label.ids') })) return;
        download(S2.encodeUtf16(r.text), 'shared-parameters' + S2.FILE_EXT, 'text/plain;charset=utf-16le');
        panel(); say(t('ops.sp.written', { groups: r.groups, params: r.params }));
      }));
  }

  function open() {
    if (!editor()) { status(t('model.needs.ifc'), true); return null; }
    if (dlg) return dlg;
    build(); document.body.append(dlg); render(); dlg.showModal();
    return dlg;
  }

  // ---- the Properties block ----
  function decorate(container, ids) {
    container.querySelector('[data-ops-block]')?.remove();
    const e = editor();
    if (!e || !ids?.length) return;
    const guids = ids.map((id) => guidOf(e, id)).filter(Boolean);
    const { project, holders } = state();
    const mine = new Map(holders.filter((h) => guids.includes(h.guid)).map((h) => [h.guid, h]));
    const sets = project.sets;
    const block = el('details', { className: 'bc-set bc-ops-block', 'data-ops-block': '', open: !!mine.size },
      el('summary', {}, t('ops.block')));
    const pick = el('select', { className: 'bc-input', 'data-ops-pick': '', 'aria-label': t('ops.sets') }, sets.map((s) => el('option', { value: s.name, selected: s.name === S.sel }, s.name)));
    pick.addEventListener('change', () => { S.sel = pick.value; });
    const chosen = () => pick.value;
    const bar = el('p', { className: 'bc-lib-actions' },
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ops-put': '', disabled: !sets.length, onClick: () => commit(P.putSet(project, chosen(), guids, holders), { label: t('ops.label.put'), done: t('ops.done.put', { n: guids.length }), keepDlg: false }) }, t('ops.put')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ops-off': '', disabled: !sets.length, onClick: () => commit(P.takeOff(project, chosen(), guids, holders), { label: t('ops.label.off'), done: t('ops.done.off'), keepDlg: false }) }, t('ops.off')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ops-select': '', disabled: !sets.length, onClick: () => {
        const have = holders.filter((h) => h.sets[chosen()]).map((h) => h.guid);
        const keys = keysOfGuids(have); if (!keys.length) { status(t('ops.select.none'), true); return; }
        pickKeys(keys); status(t('ops.select.done', { n: keys.length }));
      } }, t('ops.select')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ops-edit': '', onClick: () => open() }, t('ops.edit')));
    // put the set on every element of one category or one type: one undo step
    const sc = (() => { const w = writer(); return w ? readScopes(w) : { categories: [], types: [] }; })();
    const nice = (c) => c.replace(/^IFC/, '').replace(/^./, (x) => x).toLowerCase().replace(/^./, (x) => x.toUpperCase());
    const scope = el('select', { className: 'bc-input', 'data-ops-scope': '', 'aria-label': t('ops.scope') },
      el('optgroup', { label: t('ops.scope.cat') }, sc.categories.map((c) => el('option', { value: 'c:' + c.name }, nice(c.name) + ' (' + c.guids.length + ')'))),
      el('optgroup', { label: t('ops.scope.type') }, sc.types.map((c) => el('option', { value: 't:' + c.name }, c.name + ' (' + c.guids.length + ')'))));
    const putAll = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ops-putall': '', disabled: !sets.length || !(sc.categories.length || sc.types.length), onClick: () => {
      const v = scope.value, grp = (v.startsWith('c:') ? sc.categories : sc.types).find((c) => c.name === v.slice(2));
      if (!grp) return;
      commit(P.putSet(project, chosen(), grp.guids, holders), { label: t('ops.label.put'), done: t('ops.done.put', { n: grp.guids.length }), keepDlg: false });
    } }, t('ops.putall'));
    block.append(sets.length ? el('p', {}, pick) : el('p', { className: 'bc-muted' }, t('ops.none')), bar);
    block.append(el('p', { className: 'bc-lib-actions' }, scope, putAll));
    for (const s of sets) {
      const have = [...mine.values()].filter((h) => h.sets[s.name]);
      if (!have.length) continue;
      const dl = el('dl', { className: 'bc-dl', 'data-ops-set-of': s.name });
      for (const f of s.fields) {
        const vals = have.map((h) => h.sets[s.name][f.name]);
        const same = vals.every((v) => v === vals[0]);
        const shown = (v) => showMm(Number(v) * fileMm());
        let input;
        const commitVal = () => {
          let raw = input.value;
          if (f.kind === 'length') { const mm = displayMm(raw); if (!Number.isFinite(mm)) { status(t('ops.err.number'), true); return; } }
          const r = f.kind === 'length' ? P.setValue(project, s.name, f.name, displayMm(raw), guids, holders, { displayMm: 1, fileMm: fileMm() }) : P.setValue(project, s.name, f.name, raw, guids, holders);
          commit(r, { label: t('ops.label.fill', { set: s.name, field: f.name }), done: t('ops.done.fill', { n: have.length }), keepDlg: false });
        };
        if (f.kind === 'yesno') {
          input = el('select', { className: 'bc-input', 'data-ops-input': f.name }, ...(same ? [] : [el('option', { value: '', selected: true }, t('ops.mixed'))]), el('option', { value: 'yes', selected: same && vals[0] === true }, t('ops.yes')), el('option', { value: 'no', selected: same && vals[0] === false }, t('ops.no')));
          input.addEventListener('change', () => { if (input.value) commitVal(); });
        } else if (f.kind === 'choice') {
          input = el('select', { className: 'bc-input', 'data-ops-input': f.name }, ...(same ? [] : [el('option', { value: '', selected: true }, t('ops.mixed'))]), ...f.list.map((o) => el('option', { value: o, selected: same && vals[0] === o }, o)));
          input.addEventListener('change', () => { if (input.value) commitVal(); });
        } else {
          input = el('input', { type: 'text', className: 'bc-input', 'data-ops-input': f.name, value: same ? (f.kind === 'length' ? shown(vals[0]) : String(vals[0] ?? '')) : '', placeholder: same ? '' : t('ops.mixed') });
          input.addEventListener('change', commitVal);
        }
        dl.append(el('dt', {}, f.name), el('dd', {}, input));
      }
      block.append(el('p', { className: 'bc-h' }, s.name + (have.length < guids.length ? ' (' + have.length + '/' + guids.length + ')' : '')), dl);
    }
    container.append(block);
  }

  const opener = el('button', { type: 'button', className: 'd-none', tabIndex: -1, 'data-ops-open': '', 'aria-hidden': 'true', onClick: () => open() });
  (document.querySelector('.bc') || document.body).append(opener);
  // MW.1339: the two commands' buttons open the dialog and go straight to the step (not [hidden]: the command registry reads that as "off")
  const spOpener = (attr, fn) => (document.querySelector('.bc') || document.body).append(el('button', { type: 'button', className: 'd-none', tabIndex: -1, [attr]: '', 'aria-hidden': 'true', onClick: () => { if (open()) fn(); } }));
  spOpener('data-ops-spreadopen', () => refs.spIn.click());
  spOpener('data-ops-spwriteopen', chooseWrite);
  /** The fields of every own set as index field ids ('p:Set.Field') with their names: tag schedules list them (MW.497). */
  const fieldIds = () => P.columns(state().project).map((c) => ({ id: 'p:' + c.set + '.' + c.prop, name: c.name }));
  return { open, decorate, state, fieldIds };
}
