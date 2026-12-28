/* SPDX-License-Identifier: Apache-2.0 */
/**
 * editing-addons-ui.js: bimcraft.js's 14 bindings for this topic, moved out of init() unchanged (0.11 PERF.71 round two, perf-finish-11 bimcraft; no behaviour change).
 * mountEditingAddons(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { el, followRounds } from './ui-util.js';
import { t } from './i18n.js';
import { elementText, elementCsv } from './clipboard.js';
import { handoverBundleFiles } from './handover-docs.js';
import { mountAlignments3d } from './alignments-3d.js';   // 0.11 IFC43.3: an IFC 4.3 file's alignments drawn in 3D
import { keeper as keepCopy } from './render/keep-copy.js';   // 0.14 MW.362
import { mountPackSave } from './ifc-pack-ui.js';
import { mountSchemaPick } from './ifc-schema-ui.js';   // 0.11 IFC43.2: the IFC version beside Save as IFC
import { tidyForExport } from './ifc-export-tidy.js';   // 0.12 (#1984, #1986, #1987): the saved IFC mended for strict readers
import { readConversion } from './georef-model.js';   // 0.12 #1984: a model not on a map is told where to place it
import { mountLeftOut } from './ifc-save-left-out-ui.js';   // MW.1268: what the saved IFC does not carry
import { mountSaveUnit } from './ifc-save-unit-ui.js';   // MW.1008: the saved file's length unit, and rooms or areas not enclosed
import { inUnit } from './ifc-save-unit.js';
import { editOption } from './design-option-read.js';   // MW.1407
import { stampedIfc } from './checksum/notice.js';

export function mountEditingAddons(ctx) {
  const { ST, ui, status, guard, rebuild, download, syncEdit, copyText, root } = ctx;
  ST.alignUi = mountAlignments3d({ ST });   // draw() after a model opens (ifc-open-ui.js)
  const schemaPick = ST.schemaPick = mountSchemaPick({ ST, ui, status });   // the IFC version list (rebuilt in renderChanges), and the move to 4.3 when one is asked for
  const packSave = mountPackSave({ ST, ui, status, guard, schemaPick, root, get fileHost() { return ctx.fileHost; }, get models() { return ctx.models; } });   // Save a copy as .ifczip / .ifcxml

  const leftOut = mountLeftOut({ ST, ui, status, copyText, cur: () => ctx.cur(), get fileHost() { return ctx.fileHost; } });
  const saveUnit = ST.saveUnit = mountSaveUnit({ ST, ui, status, schemaPick, leftOut, cur: () => ctx.cur(), get settings() { return ctx.settings; }, showElements: (ids, first) => ctx.showElements(ids, first) });
  ST.saveStateChanged = () => { renderChanges(); ST.workspace?.refresh(); };

  // ---- Editing ----
  const readRow = (k, v) => [el('dt', {}, k), el('dd', {}, v === null || v === undefined ? '' : String(v))];
  // ---- Copy property values (0.5 WL.3): a copy button on every value in Properties (active or another model's element),
  // and Copy all as text / CSV at the top. Values go out as shown. ----
  const copyBtn = (name, value) => el('button', { type: 'button', className: 'bc-copy-val btn-icon-cc', title: t('prop.copy.title', { name }), 'aria-label': t('prop.copy.title', { name }), 'data-copy-value': name,
    onClick: (e) => { e.stopPropagation(); copyValue(name, value); } }, el('i', { className: 'bi bi-copy', 'aria-hidden': 'true' }));
  /** A read-only Properties row whose value can be copied. */
  const copyRow = (k, v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return [el('dt', {}, k), el('dd', { className: 'bc-copyable' }, el('span', { className: 'bc-copy-text-val' }, s), s ? copyBtn(k, s) : null)];
  };
  async function copyValue(name, value) {
    await copyText(value);
    status(t('prop.copied', { name, value: value.length > 60 ? value.slice(0, 57) + '…' : value }), false, true);
  }
  /** Copy all / Copy as CSV for one element's properties (`p` from properties(); `file` names another model). */
  const copyAllBar = (p, file) => el('p', { className: 'bc-copy-all', 'data-props-copy': '' },
    el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-props-copy-text': '', title: t('prop.copyall.title'), onClick: async () => { await copyText(elementText(p)); status(t('prop.copied.all', { name: p.name || t('prop.unnamed') }), false, true); } },
      el('i', { className: 'bi bi-copy', 'aria-hidden': 'true' }), ' ', t('prop.copyall')),
    el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-props-copy-csv': '', title: t('prop.copycsv.title'), onClick: async () => { await copyText(elementCsv(p, { file: ctx.models.length > 1 ? file : undefined })); status(t('prop.copied.csv', { name: p.name || t('prop.unnamed') }), false, true); } },
      el('i', { className: 'bi bi-filetype-csv', 'aria-hidden': 'true' }), ' ', t('prop.copycsv')));

  /** dt + a dd that turns into an input on click. Enter or leaving the field saves; Esc cancels. */
  // ---- Add-ons (0.5 AO.7): the state the add-on API reads, its Properties sections and exporter buttons ----
  /** The pick as the open model's express ids (add-ons see the active model only). */
  function addonSelection() {
    const m = ctx.cur();
    if (!m || !ST.viewer) return [];
    return [...ST.viewer.selection].filter((k) => ctx.entryOf(k) === m).map((k) => k - m.model.keyBase);
  }
  async function addonSections(ids, token) {
    if (!ST.addons || ST.mode !== 'ifc' || !ids.length) return;
    let secs;
    try { secs = await ST.addons.propsSections(ids, ST.ifc); } catch (e) { return; }
    if (token !== ST.pickToken || !secs?.length) return;
    for (const s of secs) {
      ui.props.append(el('details', { className: 'bc-set', open: true, 'data-addon-props': s.key }, el('summary', {}, s.label),
        el('dl', { className: 'bc-dl' }, s.fields.flatMap((f) => (f.edit ? ctx.editableRow(f.label, f.value, false, {}, (v) => f.edit(v)) : readRow(f.label, f.value))))));
    }
  }
  /** One button per add-on exporter beside Save as IFC (the IFC with every edit goes to the add-on's write()). */
  function renderAddonExports() {
    if (!ui.save) return;
    let box = ui.save.parentElement.querySelector('[data-addon-exports]');
    const list = ST.addons && ST.mode === 'ifc' && ST.model ? ST.addons.exporters() : [];
    if (!list.length) { box?.remove(); return; }
    if (!box) { box = el('span', { className: 'bc-addon-exports', 'data-addon-exports': '' }); ui.save.after(box); }
    box.replaceChildren(...list.map((x) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-addon-export': x.id, title: t('addon.export.title', { label: x.label }),
      onClick: () => guard(async () => {
        const stem = ST.ifcName.replace(/\.ifc$/i, '');
        const out = await x.write(ST.addons.exportInput(ST.ifcName));
        if (out === null || out === undefined) { status(t('addon.export.nothing', { label: x.label }), true); return; }
        await download(stem + x.extension, out instanceof Blob ? out : new Blob([out], { type: x.mime }), x.mime);
        status(t('addon.export.done', { file: stem + x.extension }), false, true);
      }) }, el('i', { className: 'bi bi-box-arrow-up-right', 'aria-hidden': 'true' }), ' ', x.label)));
  }

  const tagLast = (label) => { const c = ST.editor.changes[ST.editor.changes.length - 1]; if (c) c.label = label; };

  function afterEdit() {
    renderChanges();
    ST.bimTotalsInvalidate();
    if (ST.selected !== null) ctx.showProps(ST.selected);
  }

  const followRound = followRounds();
  const LARGE_MODEL = 1000;   // elements
  function renderChanges() {
    // FX.1315: on a large model the readers that go through the whole file take a task each
    const follow = followRound(ST.model?.elements > LARGE_MODEL);
    ctx.undoHook.settle();
    ST.placesUi?.changed();   // a move of an added model or cloud (kept in the file) follows an edit, Undo or Redo
    window.dispatchEvent(new CustomEvent('bimcraft-changes'));   // MW.1333: the Views panel redraws after an undo or redo
    ST.adviceSrc?.invalidate();   // 0.10 BK.73: a file just opened (or changed): its drawing advice is worked out again
    follow(() => ctx.syncAccepted());
    ST.mepCalcUi?.modelChanged?.();   // a drawn cable path goes when the model it was read from changes
    ST.mepCalcUi?.circuitsChanged?.(!!root.querySelector('[data-mepcalc]')?.closest('[hidden]'));   // MW.1299: the outage lists and their notes follow an edit, undo or redo
    if (ST.mepCalcUi?.state.kind === 'weights' && !root.querySelector('[data-mepcalc]')?.closest('[hidden]')) ST.mepCalcUi.redraw();   // MW.1241: the weight list follows an edit, undo or redo
    if (root.querySelector('[data-eg44-details]')?.open) window.bimcraftPermit?.render();   // 0.10 BK.109: the supporting-documents list follows an edit, undo or redo while its section is open
    if (root.querySelector('[data-issues-details]')?.open) window.bimcraftIssueLog?.render();   // 0.10 BK.46 / BK.48: the issue history follows an edit, undo or redo while its section is open
    if (root.querySelector('[data-eg49-details]')?.open) window.bimcraftAcoustics?.readingsChanged?.();   // 0.16 MW.1315: typed reverberation times follow an edit, undo, redo or open
    follow(() => window.bimcraftMassOptions?.changed());   // 0.10 BK.44: the massing options list (and what is hidden) follows an edit, undo, redo or open
    window.bimcraftSiteConstraints?.invalidate();   // 0.10 BK.104: walls against building lines and servitudes, re-checked after any edit, undo, redo or open (the plan need not be showing)
    follow(() => ST.bimShell?.changed());   // calc sheets and reasons live in the IFC: an edit, undo, redo, open or save may have moved them   // 0.7.1 → 0.8: the IFC's accepted problems after an edit, undo or redo
    follow(() => ST.idsUi?.changed());   // 0.7.1 71.25: re-check against the IDS (and read it again: an undo may have changed it)
    const list = ST.editor ? ST.editor.changes : [];
    ui.changes.hidden = !ST.editor;
    const VERB = { place: t('changes.verb.place'), swap: t('changes.verb.swap'), update: t('changes.verb.update'), remove: t('edit.verb.removed'), paste: t('edit.verb.pasted') };
    const ATTR = { Name: t('prop.name'), ObjectType: t('prop.objtype'), Tag: t('prop.tag'), Description: t('prop.desc') };
    // MW.531: who made a step (host-set `by`; none = the person; an older step labelled "Assistant: …" reads as the assistant's) and the filter
    const makerOf = (c) => (c.by ? c.by.kind : String(c.label || '').startsWith('Assistant: ') ? 'assistant' : 'mine');
    const FILT = ST.changeFilter || 'all';
    // MW.1407: the design option a step was made in (ifc-edit.js stamps it), and the second filter, on it
    const optKey = (c) => (c.option ? c.option.set + '\u0000' + c.option.option : 'main');
    const opts = new Map(list.filter((c) => c.option).map((c) => [optKey(c), c.option]));
    const optName = (o) => ([...opts.values()].some((x) => x.option === o.option && x.set !== o.set) ? o.set + ': ' + o.option : o.option);   // i18n-ignore: two user names
    if (ST.changeOption && ST.changeOption !== 'main' && !opts.has(ST.changeOption)) ST.changeOption = '';
    const OPT = ST.changeOption || 'all';
    const shown = list.filter((c) => (FILT === 'all' || makerOf(c) === (FILT === 'addons' ? 'addon' : FILT === 'assistants' ? 'assistant' : 'mine')) && (OPT === 'all' || optKey(c) === OPT));
    const whoTxt = (c, what) => { const n = c.by && c.by.name ? String(c.by.name).slice(0, 40) : ''; return n && !String(what).startsWith(n + ': ') ? t('changes.by', { name: n, what }) : what; };
    let fsel = ui.changeList.parentElement.querySelector('[data-change-filter]');
    if (!fsel) {
      fsel = el('select', { className: 'bc-change-filter', 'data-change-filter': '', 'aria-label': t('changes.filter.label') },
        ...[['all', 'changes.filter.all'], ['mine', 'changes.filter.mine'], ['assistants', 'changes.filter.assistants'], ['addons', 'changes.filter.addons']].map(([v, k]) => el('option', { value: v }, t(k))));
      fsel.addEventListener('change', () => { ST.changeFilter = fsel.value; renderChanges(); });
      ui.changeList.before(fsel);
    }
    fsel.value = FILT; fsel.hidden = !list.some((c) => c.by || String(c.label || '').startsWith('Assistant: ')) && FILT === 'all';
    let osel = ui.changeList.parentElement.querySelector('[data-change-option-filter]');
    if (!osel) {
      osel = el('select', { className: 'bc-change-filter', 'data-change-option-filter': '', 'aria-label': t('changes.opt.label') });
      osel.addEventListener('change', () => { ST.changeOption = osel.value === 'all' ? '' : osel.value; renderChanges(); });
      ui.changeList.before(osel);
    }
    osel.replaceChildren(el('option', { value: 'all' }, t('changes.opt.all')), el('option', { value: 'main' }, t('changes.opt.main')), ...[...opts].map(([k, o]) => el('option', { value: k }, optName(o))));
    osel.value = OPT; osel.hidden = !opts.size && OPT === 'all';
    const lineOf = (c) => (VERB[c.kind] || c.verb || c.kind === 'model' || c.kind === 'group')
      // a model change with no verb (0.6 DF.25: an assistant's "Assistant: add 4 walls") reads as its label
      ? el('li', {}, el('span', { className: 'bc-change-what' }, (VERB[c.kind] || c.verb) ? t('changes.line', { verb: VERB[c.kind] || c.verb, what: whoTxt(c, c.label || '#' + c.id) }) : whoTxt(c, c.label || '#' + c.id)), c.old ? el('span', { className: 'bc-sub' }, t('changes.was', { old: c.old })) : null)
      : el('li', {},
        el('span', { className: 'bc-change-what' }, t(c.fromType ? 'changes.prop.type' : 'changes.prop', { what: c.label || '#' + c.id, prop: c.kind === 'attr' ? ATTR[c.attr] || c.attr : c.propName })),
        el('span', { className: 'bc-sub' }, t('changes.fromto', { from: fmtVal(c.old), to: fmtVal(c.value) })));
    ui.changeList.replaceChildren(...shown.slice().reverse().slice(0, 50).map((c) => {
      const li = lineOf(c);
      if (c.option) li.append(el('span', { className: 'bc-sub', 'data-change-option': '' }, t('changes.opt.line', { option: optName(c.option) })));
      return li;
    }));
    if (!list.length) ui.changeList.append(el('li', { className: 'bc-muted' }, t('changes.none')));
    else if (!shown.length) ui.changeList.append(el('li', { className: 'bc-muted' }, t(OPT === 'all' ? 'changes.filter.empty' : 'changes.opt.empty')));
    ui.undo.disabled = !list.length;
    if (ST.editor && (ST.editor.dirty || ST.editor.undone.length) && keepCopy.forBase === String(ctx.cur()?.mi)) keepCopy.noteChanged();   // 0.14 MW.362
    // MW.531: the Undo and Redo buttons (panel and toolbar, syncEdit) name their step as Changes does, with who made it
    ST.stepText = (c) => { if (!c || !(c.by || c.label)) return ''; const verb = VERB[c.kind] || c.verb, what = whoTxt(c, c.label || c.kind); return verb ? t('changes.line', { verb, what }) : what; };
    ui.undo.dataset.titleDefault ??= ui.undo.title;
    ui.undo.title = ST.stepText(list[list.length - 1]) || ui.undo.dataset.titleDefault;
    const unsaved = ST.editor?.unsavedSteps || 0;   // MW.531: steps since the last save; the list itself is kept
    schemaPick.sync();
    saveUnit.sync();
    leftOut.sync();
    ui.save.disabled = !unsaved && !saveUnit.differs() && !ST.editor?.recovered && !ST.editor?.isNew && !(ST.ifcName && !/\.ifc$/i.test(ST.ifcName));   // owner 2026-12-14: a .rvt document can always be saved as IFC
    ctx.syncAutosave();
    ST.tabs?.sync();   // MW.1683: the unsaved marks of the tabs
    packSave.sync();
    ui.save.lastChild.textContent = ' ' + (unsaved ? t('save.ifc.count', { n: unsaved }) : t('save.ifc'));
    syncEdit();
    ST.addons?.changed('model');   // 0.5 AO.7: after an edit, an undo, a rebuild or a new model
    ST.analysisUi?.changed();      // 0.6 LC.4: analysis results go stale, the frame is read again
    ST.pointsUi?.changed();        // 0.6 LC.22: field points made before the change say so
    ST.pc?.cropFollow?.();         // 0.15 MW.627: an Undo or Redo moved the point cloud's crop box kept in the file
    ST.assetsUi?.changed();        // 0.6 LC.12: assets read again
    ST.phasesUi?.changed();        // 0.8 EG.59: phases and a phase view read again
    follow(() => {
      ST.designOptionsUi?.changed(); // 0.14 MW.286: design options read again
      renderOptionUndo(list, (c) => lineOf(c).querySelector('.bc-change-what').textContent);   // MW.1407: after the panel above, which drops an option that is gone
    });
    if (document.querySelector('[data-eg60-details]')?.open) window.bimcraftFurnish?.render();   // 0.8 EG.60: the rooms may have changed
    ST.tagsUi?.changed();          // 0.8 SU.915 / SU.889 (sx-tags): tags and documents read again
    ST.findTableUi?.changed();     // MW.610: an open Table of Find reads its rows again
    ST.propsSheetUi?.changed();    // MW.218: the spreadsheet buttons show while a model is open
    ST.daylightUi?.changed();      // 0.6 LC.20: results made before the change say so
    renderAddonExports();
  }
  /** MW.1407: while an option is edited, Undo in this option: it is Undo, offered only when the newest step of the whole list
   *  was made in this option; otherwise greyed, with the newer step that stands in the way named. Nothing is undone out of order. */
  const inEdited = (c) => { const e = editOption(); return !!(e && c?.option && c.option.set === e.set && c.option.option === e.option); };
  function renderOptionUndo(list, nameOf) {
    let box = ui.changeList.parentElement.querySelector('[data-option-undo]');
    if (!box) {
      if (!editOption()) return;
      box = el('div', { 'data-option-undo': '' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-option-undo-btn': '', onClick: () => { if (inEdited(ST.editor?.changes.at(-1))) ui.undo.click(); } },
          el('i', { className: 'bi bi-arrow-counterclockwise', 'aria-hidden': 'true' }), ' ', t('changes.opt.undo')),
        el('p', { className: 'bc-muted', 'data-option-undo-why': '' }));
      ui.changeList.before(box);
    }
    box.hidden = !editOption();
    if (box.hidden) return;
    const top = list[list.length - 1], can = inEdited(top);
    box.querySelector('button').disabled = !can;
    const why = box.querySelector('[data-option-undo-why]');
    why.hidden = can;
    why.textContent = can ? '' : top ? t('changes.opt.blocked', { what: nameOf(top) }) : t('changes.opt.nothing');
  }
  const fmtVal = (v) => v === null || v === undefined || v === '' ? t('prop.empty') : v === true ? t('prop.yes') : v === false ? t('prop.no') : typeof v === 'string' ? '"' + v + '"' : String(v);   // i18n-ignore: quotes round a text value

  function undo() {
    if (!ST.editor) return;
    const c = ST.editor.undo();
    if (!c) return;
    ctx.undoHook.undone();   // 0.8 EG.77
    if (c.journal) { guard(async () => { await rebuild(null); status(t('edit.undid.step', { what: c.by?.name && !String(c.label || '').startsWith(String(c.by.name).slice(0, 40) + ': ') ? t('changes.by', { name: String(c.by.name).slice(0, 40), what: c.label || c.kind }) : c.label || c.kind })); }); return; }
    status(t('edit.undid', { what: c.kind === 'attr' ? c.attr : c.propName })); afterEdit();
  }

  /** Download a new IFC with every change. The original file is never touched. */
  /** Save as IFC: a NEW file, never the original (desktop: the save dialog, named "<name> (edited).ifc"; browser: a
   *  download, as before). host.js W2.19. */
  async function saveIfc(opts) {
    const tool = opts?.tool === true;   // an assistant's model_save: never asked, its own unit for this one save
    window.dispatchEvent(new Event('bimcraft-before-save'));   // MW.1529: a sheet held open behind an active view is put in the model first
    if (ST.milestone && ST.milestone.tag === ST.modelTag) { status(t('ms.readonly', { name: ST.milestone.name }), true); return false; }   // 0.15: a milestone is looked at, never saved
    if (ST.vaultUi) { const ro = await ST.vaultUi.saveBlocked(); if (ro) { status(ro, true); return false; } }   // 0.8 SU.1058: a vault file is saved over only while checked out to you
    ST.placesUi?.beforeSave();   // where each added model and cloud sits goes into the file being saved
    const fromOther = !!ST.ifcName && !/\.ifc$/i.test(ST.ifcName);   // owner 2026-12-14: a document read from another file (a .rvt) is saved as "<name>.ifc" (even with no changes: that is how it becomes an IFC), and from then on that is its name
    if (!fromOther && !ctx.unsavedIn(ST.editor) && !ST.picturesUi?.wantBundle() && !saveUnit.differs() && !(tool && opts.unit)) {
      if (tool) opts.warnings = (await saveUnit.check(true)).warnings;
      return true;
    }
    const checked = await saveUnit.check(tool);   // MW.1008: before anything is written
    if (tool) opts.warnings = checked.warnings;
    if (!checked.go) return false;
    const unit = tool && opts.unit ? opts.unit : saveUnit.pick();
    let changedTo = '', changed43 = [];
    ST.bimShell?.stampSave?.();   // 0.9 DI.1: the drawing details' save time, only when details were written
    // 0.12 (#1984, #1986, #1987): the file someone else will read is mended first (ifc-export-tidy.js: bare Tags, PredefinedType left to the type,
    // no orphan shapes); then 0.11 IFC43.2: saving an IFC4 file as IFC 4.3 (the notes are shown first; null = the person said no)
    // MW.1008: the length unit is the last step, on the finished bytes (the open model keeps its own unit)
    const toSchema = async (b) => {
      const tb = tidyForExport(b).bytes;
      const c = schemaPick.needed() ? await schemaPick.convert(tb) : { bytes: tb, n: 0 };
      changed43 = c?.notes || [];
      if (!c || !unit) return c;
      const u = inUnit(c.bytes, unit, ST.ifcName);
      if (u.error) { status(t('save.unit.failed', { why: t(u.error === 'fixup.unit.nounit' ? 'save.unit.why.nounit' : 'save.unit.why.unreadable') }), true); return null; }
      if (u.changed) changedTo = unit;
      return { ...c, bytes: u.bytes };
    };
    const pk = ST.picturesUi ? await ST.picturesUi.beforeSave(ST.editor, ST.ifcName, { handover: handoverBundleFiles(ST.editor.api, ST.editor.mid), convert: toSchema }) : null;   // 0.8 D8.8: pictures kept beside the IFC → a bundle, or a plain IFC with the small ones embedded
    if (pk?.cancel) return false;
    let bytes = pk?.bytes, notes = pk?.notes || 0;
    if (!bytes) {
      bytes = ST.editor.save();
      if (toSchema) { const c = await toSchema(bytes); if (!c) return false; bytes = c.bytes; notes = c.n; }
    }
    if (!pk?.mime) bytes = await stampedIfc(bytes, status);   // MW.1726: the checksum goes on last, on the bytes that are written (a bundle stamped its own IFC)
    const own = ctx.cur();   // the model being saved: its entry keeps the name the header shows
    if (own?.askName && ST.tabs) {   // MW.1683: a duplicate is given its file's name the first time
      const chosen = await ST.tabs.askName(own);
      if (!chosen) { status(t('save.cancelled')); return false; }
      own.name = chosen; own.savedAs = true; own.askName = false; ST.ifcName = chosen;
    }
    let name = pk?.name || (fromOther ? ST.ifcName.replace(/\.[^.]+$/, '') + '.ifc' : ST.editor.isNew || own?.savedAs ? ST.ifcName : ST.ifcName.replace(/\.ifc$/i, '') + ' (edited).ifc');   // i18n-ignore: the saved file's name (a new building and a file this page already wrote keep their own)
    const r = await ctx.fileHost.saveAs({ data: new Blob([bytes], { type: pk?.mime || 'application/x-step' }), name, types: pk?.types || ctx.IFC_TYPES });
    if (!r.ok) { status(r.cancelled ? t('save.cancelled') : (r.error?.message || String(r.error)), !r.cancelled); return false; }
    name = r.name || name;
    // The header and the tab follow the file that was written (2026-12-09): the model's name becomes that file's name, in the form Open gives it
    // (the name with its extension). A plain download keeps the name (the browser decides where it lands), and a project bundle keeps it too:
    // Open shows a bundle by the model file inside it (bundle-view.js), which is this name.
    if (fromOther && !pk?.name && own && r.how !== 'written') { ST.ifcName = name; own.name = name; own.savedAs = true; }   // a download: the copy is the .ifc now
    if (r.how === 'written' && !pk?.name && own) {
      const written = String(r.name || r.target?.name || r.path || '').split(/[\\/]/).pop();
      if (written) { ST.ifcName = written; own.name = written; own.savedAs = true; }
    }
    // MW.670: the start screen's picture of this file is the view as it is at this save
    const shot = r.target?.handle || r.path ? r.target : own?.hostFile;
    if (own && (r.target?.handle || r.path)) own.hostFile = r.target;
    if (shot && ST.viewer) { ST.viewer.draw(true); ctx.fileHost.recentPicture(shot, ST.viewer.canvas); }
    const n = ST.editor.unsavedSteps;
    if (!tool || !opts.unit) saveUnit.saved(unit);
    leftOut.converted(changed43);
    ST.editor.markSaved();   // MW.531: the saved file holds them; the list stays, so they can still be undone
    ST.savedOnce = true;
    window.ccTotals?.markSaved?.();   // EG.30: "the change since the last save" is measured from here
    ST.editor.recovered = false;
    ST.editor.isNew = false;
    renderChanges();
    if (keepCopy.forBase === String(own?.mi)) keepCopy.noteSaved();   // 0.14 MW.362: the kept copy for another rendering program is written again
    window.ccWorkspaceEngine?.refresh?.();   // the bar draws the name and the unsaved mark now, not at the next change of state
    let noMap = false;
    try { noMap = !readConversion(ST.editor.api, ST.editor.mid); } catch (e) { noMap = false; }   // 0.12 #1984: where a projected CRS and map conversion come from
    status(t('save.done', { file: name, n, bytes: bytes.length.toLocaleString('en-US') }) + (pk?.notice ? ' ' + pk.notice : '') + (notes ? ' ' + t('ifc.schema.problems', { n: notes }) : '') + (changedTo ? ' ' + saveUnit.done(changedTo) : '') + (noMap ? ' ' + t('save.nomap') : ''));
    return true;
  }

  // MW.1212: the open model for About > Report a problem's "Attach a copy of the open file": the IFC with every change, built only at Send
  if (typeof window !== 'undefined') window.ccAboutFile = {
    name: () => (ST.mode === 'ifc' && ST.editor ? (ST.ifcName ? ST.ifcName.replace(/\.[^.]+$/, '') : 'model') + '.ifc' : ''),   // i18n-ignore: a file name
    size: () => null,
    bytes: () => new Blob([tidyForExport(ST.editor.save()).bytes], { type: 'application/x-step' }),
  };

  return { copyBtn, copyRow, copyAllBar, addonSelection, addonSections, renderAddonExports, tagLast, afterEdit, renderChanges, undo, saveIfc };
}
