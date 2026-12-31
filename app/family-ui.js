/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-ui.js — families on screen (0.6 DC.114, session bim-families_PART_2), through model-ui.js `extend()`:
 *   Project browser › Families  [data-pb-group="families"]: the file's families ([data-pb-family=<key>]: its sizes, how many are
 *                 placed; other programs' types grouped by a guess, marked so), the starter families ([data-pb-starter=<key>]),
 *                 New family [data-pb-famnew], Open a family file [data-pb-famopen], Place family [data-pb-famplace].
 *   Family dialog [data-fam-dialog]: its sizes ([data-fam-size=<type GlobalId>]: Select [data-fam-select], Rename
 *                 [data-fam-rename], Remove [data-fam-remove]), New size from this family [data-fam-newsize] (its parameters,
 *                 a name), Duplicate [data-fam-dup], Edit the family [data-fam-edit] (family-editor.js), Place [data-fam-place],
 *                 Save the family file [data-fam-file], Save as IFC [data-fam-ifc], Remove the family [data-fam-delete].
 *   New family    dialog [data-fam-newdlg]: name, what it is, for doors / windows the starter it takes its plan symbol from.
 *   Place family  tool [data-mtool="family"] (a row [data-mopts="family"]: family, size, turn): click on the plan places the size
 *                 on the level; R turns it 90°. Picked family elements: Properties (size, where, turn), Delete.
 * Doors and windows choose their family and size in the Door / Window tools and in Properties (model-ui.js).
 * The model side: family-model.js / family-ops.js. Test hook: window.bimcraftFamilies = { state, api }.
 */
import { readFamilies, readFamilyElements, unhostedFamilies, newSize, renameSize, removeSizes, duplicateFamily, newFamily, importFamilies, removeFamily,
  placeFamily, placeFamilies, setFamilySize, familyLibrary, readFamilyLibrary, moveFamilyElement, removeFamilyElements, familyFile, familyWriter, saveFamily, importSizes, importSizeRows, previewSizeRows, sizesCsv, setFamilyDetail, setFamilyInstance, resizeFamilyElements, setSizeRecipe } from './family-ops.js';
import { sharedFields } from './shared-params-file.js';   // MW.1339
import { readOds } from './ods-read.js';   // MW.1339
import { readList } from './own-psets-ifc.js';
import { familyFor, evaluateFamily, inputParams, sizeParams, instanceParams, fullValues, DETAIL_CHOICES, isWordKind, sizeValues, planBounds, newFamilyKey, familyDetail, detailForScale, evalCtx } from './family-model.js';
import { ensureBuilt } from './family-script-run.js';   // MW.968
import { compute as computeExpr } from './expr.js';
import { renameFamily, renameElement } from './rename-ops.js';   // 0.9 SU.1123: rename from the project browser
import { dragHotspot } from './family-edit.js';
import { valueControl, readControl } from './family-values-ui.js';
import { readMaterials } from './project-materials.js';
import { adoptMaterial } from './favourite-materials.js';   // MW.687
import { offers, optionLabel, copyName } from './favourite-materials-ui.js';   // MW.687
import { readPatterns } from './hatch-patterns.js';   // MW.687
import { op as materialOp } from './model-ops.js';   // MW.687
import { symbolScene } from './family-symbol.js';
import { hatchSegments } from './drafting.js';
import { STARTER_KEYS, starterRecipe } from './family-starters.js';
import { DOOR_TYPES, WINDOW_TYPES, openingTypeName } from './opening-types.js';
import { familyScratch } from './family-ifc.js';
import { exportFromModel } from './family-export.js';   // MW.1622
import { FXW } from './family-export-words.js';
const familyEditor = () => import('./family-editor.js');   // PERF.51: the editor and its panels are read at the first Edit
import { openHeadTypes } from './anno-heads-ui.js';   // MW.698
import { ModelWriter } from './model-write.js';
import { IfcModel } from './ifc-model.js';
import { fmtLen, parseLen, lenWhy } from './model-units.js';
import { el } from './ui-util.js';
import { CATEGORIES, categoryOf, categoryKeyOf, categoryFor, categoryClasses, hostingOf, groupByCategory, filterByCategory, familyScheduleRows, isPaperCategory } from './family-categories.js';   // DC.123
import { nextMode, buildScene, resolveHost, rehostFamilyElements } from './family-host.js';   // DC.123
import { dot3 as dot } from './geom-vec.js';   // shared helpers (0.11 PERF.74)
import { mountPointPlacing } from './family-points-ui.js';   // MW.1657
import * as FAV from './favourite-families.js';   // MW.750
import * as FUI from './favourite-families-ui.js';   // MW.750
import { roomFill } from './room-fill-ui.js';   // MW.1283
import { op as modelOp } from './model-ops.js';   // MW.750
import { familyTotalsOf, quantitiesShown, sizeKeyOf } from './family-cost.js';   // MW.1004
import { money, unsavedPrices } from './cost5d-ui.js';   // MW.1004: money as the cost pane shows it, and its unsaved prices
import { readCostSettings } from './cost5d.js';
import { readRecipe, recipeStatus, findRow, cleanRecipe, RECIPE_LIMIT, PER } from './family-recipe.js';   // MW.1178

const CSS = `
.bc-fam-dlg { width: min(46rem, calc(100vw - 2rem)); max-width: none; max-height: calc(100vh - 2rem); overflow: auto; }
.bc-fam-dlg table { width: 100%; border-collapse: collapse; font-size: var(--fs-sm, .875rem); margin: .4rem 0; }
.bc-fam-dlg th, .bc-fam-dlg td { text-align: left; padding: .2rem .35rem; border-bottom: var(--pen-1, 1px) solid var(--line); vertical-align: middle; }
.bc-fam-dlg td.bc-fam-n { text-align: right; font-variant-numeric: tabular-nums; }
.bc-fam-dlg .bc-fam-acts { display: flex; flex-wrap: wrap; gap: .3rem; }
.bc-fam-dlg .bc-fam-acts > .bc-dlg-field { margin-bottom: 0; }   /* 2026-12-04: so Make the size sits on the Size name field's line */
.bc-fam-dlg .bc-fam-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); gap: .3rem .75rem; margin: .3rem 0; }
.bc-fam-dlg .bc-fam-grid label { display: grid; gap: .1rem; font-size: var(--fs-sm, .875rem); }
.bc-fam-dlg .bc-fam-grid label.bc-fam-yn { display: flex; gap: .35rem; align-items: center; }
.bc-fam-dlg h3 { font-size: var(--fs-base, 1rem); margin: .8rem 0 .2rem; }
.bc-fam-dlg .bc-busy-spin { display: inline-block; width: .8rem; height: .8rem; border-width: 2px; vertical-align: middle; }
.bc-pb .bc-pb-guess { font-style: italic; }
`;

export function mountFamilies(modelUi) {
  if (typeof document !== 'undefined' && !document.getElementById('bc-fam-css')) { const st = document.createElement('style'); st.id = 'bc-fam-css'; st.textContent = CSS; document.head.append(st); }
  const R = { fams: [], elements: [], place: { key: 'fam-table', typeGuid: '', rot: 0, at: null, mode: null, res: null }, dlg: null, scratch: null };
  let A = null;
  const F = roomFill();   // MW.1283: Fill a room
  const t = (...a) => A.t(...a);
  const W = () => { const ed = A.ed(); if (!ed) return null; const w = new ModelWriter(ed.W, ed.api, ed.mid); familyWriter(w); return w; };
  const L = (mm) => fmtLen(mm, A.units());
  const icon = (c) => el('i', { className: 'bi ' + c, 'aria-hidden': 'true' });
  function read() {
    const w = W();
    if (!w) { R.fams = []; R.elements = []; return; }
    try { R.fams = readFamilies(w); R.elements = readFamilyElements(w); } catch (e) { console.error(e); R.fams = []; R.elements = []; }
    R.detail = familyDetail(w);
    R.symbols = new Map();
    for (const e of R.elements) if (!R.symbols.has(e.family)) { const fam = familyFor(w, e.family); R.symbols.set(e.family, fam?.symbol?.parts?.length && fam.symbol.mode !== 'cut' ? fam : null); }
  }
  /** The plan symbol of a placed element's family: its recipe when it has a symbol the plan draws, else null. */
  const symbolFamily = (e) => R.symbols?.get(e.family) || null;
  const hiddenInPlan = (e) => categoryOf(e.category).plan === 'hidden';   // DC.123
  // MW.750: a key 'fav:<id>' is a favourite that is not in this project yet; it is read from the favourite itself
  const famOf = (key) => { const rec = FUI.recordFor(key); return rec ? { key, name: rec.family.name, sizes: FUI.recordSizes(rec), count: 0 } : R.fams.find((f) => f.key === key) || null; };
  const favOffers = () => { try { return FUI.offers(W()); } catch (e) { console.error(e); return []; } };
  /** Copy a favourite into the project (one undo step) and say what happened. → the refusal in words, or null. */
  function addFavourite(rec) {
    const keys = {};
    let got = null;
    const why = run(modelOp((w) => { got = FAV.adopt(w, rec, FUI.copyName, keys); return { id: null, ids: [] }; }), { label: rec.family.name, verb: t('model.verb.made') });
    if (why) { A.host.status(why, true); return why; }
    if (got) A.host.status(FUI.addedText(got), false, true);
    return null;
  }
  /** Star (keep a copy of this family) or unstar (forget the favourites that are it). */
  async function toggleStar(key, on) {
    try {
      if (on) { for (const r of FAV.list().filter((x) => FAV.find(W(), x, FUI.copyName) === key)) await FAV.remove(r.favId); }
      else await FAV.put(FAV.fromFamily(W(), key, FAV.list()));
    } catch (e) { say(FUI.words(e.message)); A.host.status(FUI.words(e.message), true); }
  }
  const isFavourite = (key) => { try { const w = W(); return !!w && FAV.list().some((r) => FAV.find(w, r, FUI.copyName) === key); } catch (e) { return false; } };
  const recipeOf = (key) => { const rec = FUI.recordFor(key); if (rec) return rec.family; try { return familyFor(W(), key) || starterRecipe(key); } catch (e) { return starterRecipe(key); } };   // (the model is being rebuilt: only a starter can be named)
  /** A size's values as people read them: lengths in their units, Yes / No, numbers. */
  function valuesText(fam, values) {
    if (!fam) return '';
    const v = sizeValues(fam, values);
    const mats = new Map(materialList());
    return sizeParams(fam).map((p) => (p.label || p.key) + ' ' + (p.kind === 'length' ? L(v[p.key]) : p.kind === 'yesno' ? t(v[p.key] ? 'fam.yes' : 'fam.no') : p.kind === 'angle' ? v[p.key] + '°' : p.kind === 'material' ? (mats.get(v[p.key]) || v[p.key] || t('fam.val.nomaterial')) : p.kind === 'fill' ? t('fam.fill.' + v[p.key]) : String(v[p.key]))).join(', ');   // i18n-ignore: a degree sign
  }
  const sizeName = (fam, v) => (['Width', 'Height'].every((k) => k in v) ? L(v.Width) + ' × ' + L(v.Height) : sizeParams(fam).filter((p) => p.kind === 'length').slice(0, 3).map((p) => L(v[p.key])).join(' × ') || fam.name);
  async function scratch() { for (let i = 0; i < 100 && !A.ed(); i++) await new Promise((ok) => setTimeout(ok, 100));   // MW.750: the model may still be reloading after the save that opened the editor
    if (!R.scratch) R.scratch = await familyScratch(A.ed().W, IfcModel); return R.scratch; }
  /** A refusal in words (a reason that is itself a key, as fam.err.atsize carries, is put in words too). */
  function msgOf(e) {
    if (!e?.key) return e ? String(e.message || e) : '';
    if (/^fam\.export\./.test(e.key)) return e.message;   // MW.1622: put in words where it was thrown
    const fill = { ...(e.fill || {}) };
    if (typeof fill.why === 'string' && /^fam\.err\./.test(fill.why)) fill.why = t(fill.why, e.fill || {});
    return t(e.key, fill);
  }
  /** Run an op (one undo step); a refusal comes back as its message (dialogs stay open and show it). */
  function run(op, meta = {}) {
    let why = null, back = false;
    // a change that waited for the model to reload is refused later: its words go to the open dialog then
    A.commit(op, { ...meta, onError: (e) => { const m = msgOf(e); if (back) say(m); else why = m; } });
    back = true;
    return why;
  }
  const keysOf = (ids) => ids.map((id) => A.kb() + id);

  // ---------------------------------------------------------------------------------------------- the project browser
  function browserGroups({ group, row, small }) {
    const mine = R.fams.filter((f) => f.source !== 'guess'), guess = R.fams.filter((f) => f.source === 'guess');
    // 0.9 SU.1123: rename the family, each size (its type) and each placed element right here; sizes and elements open under the family
    const renameBtn = (attrs, label, fn) => el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', ...attrs, title: label, 'aria-label': label, onClick: fn }, icon('bi-pencil'));
    const elementName = (id) => { try { const ed = A.ed(); return String(ed.api.GetLine(ed.mid, id, false)?.Name?.value || '#' + id); } catch (e) { return '#' + id; } };
    const elementGuid = (id) => { try { const ed = A.ed(); return String(ed.api.GetLine(ed.mid, id, false)?.GlobalId?.value || ''); } catch (e) { return ''; } };
    const sizesOf = (f) => f.source !== 'project' || !f.sizes.length ? null : el('li', {}, el('details', { 'data-pb-famsizes': f.key }, el('summary', { className: 'bc-pb-tag' }, t('fam.pb.sizelist', { n: f.sizes.length })),
      el('ul', {}, ...f.sizes.filter((z) => z.guid).map((z) => el('li', {}, el('span', { className: 'bc-pb-go' }, z.name), el('span', { className: 'bc-pb-tag' }, String(z.count)),
        renameBtn({ 'data-pb-sizerename': z.guid }, t('fam.pb.rename.size', { name: z.name }), () => askRename('size', z.guid, z.name)),
        z.elements.length && z.elements.length <= 40 ? el('ul', {}, ...z.elements.map((id) => el('li', {}, el('span', { className: 'bc-pb-go' }, elementName(id)),
          renameBtn({ 'data-pb-elrename': elementGuid(id) }, t('fam.pb.rename.element', { name: elementName(id) }), () => askRename('element', elementGuid(id), elementName(id)))))) : null)))));
    const rowOf = (f, mark = '') => [row({ 'data-pb-family': f.key, className: f.source === 'guess' ? 'bc-pb-go bc-pb-guess' : 'bc-pb-go' }, (typeof mark === 'string' ? mark : '') + f.name, () => openFamily(f.key),
      el('span', { className: 'bc-pb-tag' }, t('fam.pb.sizes', { n: f.sizes.length, placed: f.count })),
      f.source === 'project' && f.editable ? renameBtn({ 'data-pb-famrename': f.key }, t('fam.pb.rename.family', { name: f.name }), () => askRename('family', f.key, f.name)) : null), sizesOf(f)];
    // MW.750: the favourites first, whether the project holds them yet or not; those it holds are not listed again below
    const favs = favOffers(), starred = new Set(favs.filter((o) => o.inProject).map((o) => o.key)), shownFav = new Set();
    const favRows = favs.flatMap((o) => {
      if (!o.inProject) return [row({ 'data-pb-favfam': o.rec.favId, className: 'bc-pb-go' }, '★ ' + o.name, () => openFavourite(o.rec), el('span', { className: 'bc-pb-tag' }, t('famfav.not_here')))];
      if (shownFav.has(o.key)) return [];
      shownFav.add(o.key);
      const f = mine.find((x) => x.key === o.key);
      return f ? rowOf(f, '★ ').filter(Boolean) : [row({ 'data-pb-starter': o.key }, '★ ' + o.name, () => openFamily(o.key))];
    });
    const startersLeft = STARTER_KEYS.filter((k) => !mine.some((f) => f.key === k) && !starred.has(k));
    const starters = el('li', {}, el('details', { 'data-pb-starters': '' }, el('summary', {}, t('fam.pb.starters') + ' (' + startersLeft.length + ')'),
      el('ul', {}, ...startersLeft.map((k) => row({ 'data-pb-starter': k }, starterRecipe(k).name, () => openFamily(k))))));
    // DC.123: grouped by category
    const grouped = groupByCategory(mine.filter((f) => !starred.has(f.key)), (f) => f.category).flatMap((g) => [el('li', { className: 'bc-pb-tag', 'data-pb-cat': g.category.key }, t(g.category.name)), ...g.items.flatMap((f) => rowOf(f)).filter(Boolean)]);
    const items = [...(favRows.length ? [el('li', { className: 'bc-pb-tag', 'data-pb-favs': '' }, t('famfav.group')), ...favRows] : []), ...grouped, ...(guess.length ? [el('li', { className: 'bc-pb-tag' }, t('fam.pb.guessed', { n: guess.length }))] : []), ...guess.flatMap((f) => rowOf(f)).filter(Boolean), starters];
    return [group('families', t('fam.pb.title'), mine.length + guess.length, items, [
      small({ 'data-pb-famnew': '' }, t('fam.new'), () => openNew(), 'bi-plus-lg'),
      small({ 'data-pb-famopen': '' }, t('fam.openfile'), () => openFile(), 'bi-folder2-open'),
      small({ 'data-pb-famplace': '' }, t('fam.place'), () => startPlace(R.place.key), 'bi-box'),
    ])];
  }

  /** 0.9 SU.1123: one name to change — a family, a size or an element — in one undo step. */
  function askRename(kind, ref, now) {
    const nm = el('input', { type: 'text', className: 'bc-input', 'data-rn-name': '', value: now, maxLength: kind === 'element' ? 255 : 80 });
    dialog({ 'data-rn-dialog': kind }, t('fam.pb.rename.' + kind, { name: now }), [el('label', { className: 'bc-dlg-field' }, el('span', {}, t('fam.name')), nm)],
      [btn('ok', t('fam.pb.rename'), { 'data-rn-ok': '' }, true), btn('cancel', t('model.gp.cancel'))],
      (what) => {
        if (what !== 'ok') return null;
        const v = nm.value.trim();
        if (!v) return t('fam.err.name');
        if (v === now) return null;
        const o = kind === 'family' ? renameFamily(ref, v) : kind === 'size' ? renameSize(ref, v) : renameElement(ref, v);
        return run(o, { label: v, verb: t('model.verb.renamed') });
      }, false);
    setTimeout(() => nm.select(), 0);
  }

  // ---------------------------------------------------------------------------------------------- dialogs
  function dialog(attrs, title, body, buttons, onSubmit, wide = true) {
    const err = el('p', { className: 'bc-input-err', role: 'alert', 'data-fam-err': '' });
    const id = 'bc-' + Object.keys(attrs)[0] + '-h';
    const dlg = el('dialog', { className: 'bc-dialog bc-dlg-parts' + (wide ? ' bc-fam-dlg' : ''), 'aria-labelledby': id, ...attrs },
      el('form', { method: 'dialog' }, el('div', { className: 'dlg-head-cc' }, el('h2', { className: 'bc-h', id }, title), el('button', { type: 'button', className: 'btn-icon-cc', 'aria-label': t('dialog.close'), title: t('dialog.close'), onClick: () => dlg.close() }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }))),
        el('div', { className: 'dlg-body-cc' }, el('div', { 'data-fam-body': '' }, ...body), err), el('div', { className: 'dlg-foot-cc' }, ...buttons)));
    dlg.querySelector('form').addEventListener('submit', (e) => { const why = onSubmit(e.submitter?.value, e); if (why) { e.preventDefault(); err.textContent = why; } });
    dlg.addEventListener('close', () => { dlg.remove(); if (R.dlg?.el === dlg) R.dlg = null; });
    A.root.append(dlg);
    dlg.showModal();
    return dlg;
  }
  const btn = (value, label, attrs = {}, primary = false) => el('button', { type: 'submit', className: (primary ? 'btn-plot' : 'btn-line') + ' btn-sm-cc', value, ...attrs }, label);
  const small = (attrs, label, onClick, ic) => { const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', ...attrs }, ic ? icon(ic) : null, ic ? ' ' + label : label); b.addEventListener('click', onClick); return b; };
  const say = (text) => { const e = R.dlg?.el?.querySelector('[data-fam-err]'); if (e) e.textContent = text || ''; else if (text) A.host.status(text, true); };

  /** Inputs for a family's input parameters, filled from `values`; value() → values or null (a length that does not read). */
  function paramInputs(fam, values, attr) {
    const v = sizeValues(fam, values), ins = [];
    const box = el('div', { className: 'bc-fam-grid' });
    for (const p of sizeParams(fam)) {
      const i = valueControl({ p, value: v[p.key], L, units: () => A.units(), parseLen, t, materials: materialList(), attrs: { [attr]: p.key }, onChange: () => {} });
      box.append(p.kind === 'yesno' ? el('label', { className: 'bc-fam-yn' }, i, p.label || p.key) : el('label', {}, el('span', {}, (p.label || p.key) + (p.kind === 'angle' ? ' (°)' : '')), i));   // i18n-ignore: a degree sign
      ins.push([p, i]);
    }
    const value = () => {
      const out = {};
      for (const [p, i] of ins) { const n = readControl(p, i, { parseLen, units: () => A.units() }); if (n === null) return null; out[p.key] = n; }
      return out;
    };
    return { box, value };
  }
  let famOffer = [];   // MW.687: what the family editor was opened with
  /** The project's materials as [[id, name, adopt?]] (family parameters of kind material pick from them), favourites first (MW.687):
   *  a favourite that is not in the project yet carries `adopt`, which copies it in. */
  function materialList() {
    try {
      const w = W();
      if (!w) return [];
      let patterns = [];
      try { patterns = readPatterns(w); } catch (e) { /* a damaged record: the plain fill */ }
      return offers(readMaterials(w), patterns).map((o) => [o.material.id, optionLabel(o), ...(o.inProject ? [] : [() => run(materialOp((w2) => { adoptMaterial(w2, o.fav, copyName); return []; }), { label: o.material.name, verb: t('model.verb.changed') })])]);
    } catch (e) { return []; }
  }

  function openFamily(key) {
    const draw = () => {
      const f = famOf(key), fam = f?.fam || recipeOf(key);
      if (!fam && !f) return null;
      const editable = !f || f.source !== 'guess';
      const sizes = f?.sizes || [];
      const prices = sizes.length ? priceRows() : [];   // MW.1178: what each size's cost recipe is checked against
      const rows = sizes.map((z) => el('tr', { 'data-fam-size': z.guid || 'legacy' },
        el('td', {}, z.name, z.legacy ? el('span', { className: 'bc-muted' }, ' ' + t('fam.legacy')) : null),
        el('td', { className: 'bc-muted' }, editable ? valuesText(fam, z.values) : ''),
        el('td', { className: 'bc-fam-n' }, String(z.count)),
        ...(f.count ? [el('td', { className: 'bc-fam-n', 'data-fam-qty': sizeKeyOf(z) }), el('td', { className: 'bc-fam-n', 'data-fam-cost': sizeKeyOf(z) })] : []),
        recipeCell(z, prices),
        el('td', {}, el('span', { className: 'bc-fam-acts' },
          z.count ? small({ 'data-fam-select': '' }, t('fam.select'), () => { R.dlg?.el?.close(); A.host.select(keysOf(z.elements)); }) : null,
          editable && z.guid ? small({ 'data-fam-rename': '' }, t('fam.rename'), () => renameDialog(z)) : null,
          editable && z.guid && !z.count ? small({ 'data-fam-remove': '' }, t('fam.remove'), () => say(run(removeSizes([z.guid]), { label: z.name, verb: t('model.verb.deleted') }))) : null,
          ...(editable && fam ? ['glb', 'step'].map((fmt) => small({ ['data-fam-' + fmt]: '', title: FXW('fam.export.' + fmt + '.title') }, FXW('fam.export.' + fmt), () => saveSize(key, z, fmt))) : [])))));   // MW.1622
      const body = [];
      { const cat = categoryOf(categoryKeyOf(fam)), cls = fam?.ifc?.class || cat.ifc.class; body.push(el('p', { className: 'bc-muted', 'data-fam-cat': cat.key }, t('fam.cat') + ': ' + t(cat.name) + '. ' + t('fam.cat.ifc', { class: cls }) + '.')); }   // DC.123
      if (isPaperCategory(categoryKeyOf(fam))) { body.push(el('p', { className: 'bc-muted', 'data-fam-about': '' }, t({ annotation_head: 'fam.about.head', annotation_tag: 'fam.about.tag', annotation_symbol: 'fam.about.symbol' }[categoryKeyOf(fam)]))); return { body, fam, f, editable }; }   // MW.698: no sizes, nothing to place
      if (editable && fam) body.push(starLine(key, f?.name || fam.name));   // MW.750
      body.push(el('p', { className: 'bc-muted', 'data-fam-about': '' }, f?.source === 'guess' ? t('fam.guess.' + (f.how || 'numbers')) : t(fam.host === 'wall' ? 'fam.about.hosted' : 'fam.about.free', { base: fam.base ? openingTypeName(DOOR_TYPES.concat(WINDOW_TYPES).find((x) => x.key === fam.base)) : '' })));
      body.push(sizes.length ? el('table', { 'data-fam-sizes': '' }, el('thead', {}, el('tr', {}, el('th', {}, t('fam.size')), el('th', {}, t('fam.values')), el('th', { className: 'bc-fam-n' }, t('fam.placed')), ...(f.count ? [el('th', { className: 'bc-fam-n' }, t('fam.cost.qty')), el('th', { className: 'bc-fam-n', 'data-fam-costhead': '' }, t('fam.cost.cost'))] : []), el('th', {}, t('fam.recipe')), el('th', {}, ''))), el('tbody', {}, ...rows))
        : el('p', { className: 'bc-muted' }, t('fam.nosizes')));
      if (sizes.length && editable && fam) body.push(el('p', { className: 'bc-muted', 'data-fam-exportnote': '' }, FXW('fam.export.note')));   // MW.1622
      if (sizes.length && f.count) body.push(el('div', { 'data-fam-totals': '', 'aria-live': 'polite' }));   // MW.1004
      if (editable && fam) {
        const P = paramInputs(fam, sizes.find((z) => z.guid)?.values || {}, 'data-fam-nv');
        const nm = el('input', { type: 'text', className: 'bc-input', 'data-fam-nvname': '', maxLength: 80, placeholder: t('fam.size.autoname') });
        const make = small({ 'data-fam-newsize': '' }, t('fam.newsize'), async () => {
          const v = P.value();
          if (!v) { say(lenWhy(t)); return; }
          if (fam.script) { const r = await ensureBuilt(fam, v); if (!r.ok) { say(t(r.error.key, r.error.fill)); return; } }   // MW.968: built first
          say(run(newSize(key, { name: nm.value.trim() || (fam.script ? '' : sizeName(fam, v)), values: v }), { label: fam.name, verb: t('model.verb.made') }));
        }, 'bi-plus-lg');
        body.push(el('h3', {}, t('fam.newsize.h')), P.box, el('p', { className: 'bc-fam-acts' }, el('label', { className: 'bc-dlg-field' }, el('span', {}, t('fam.size.name')), nm), make));
      }
      return { body, fam, f, editable };
    };
    const first = draw();
    if (!first) return;
    const { fam, f, editable } = first;
    const buttons = [];
    if (editable) {
      buttons.push(btn('edit', t('fam.edit'), { 'data-fam-edit': '' }, true), btn('dup', t('fam.dup'), { 'data-fam-dup': '' }));
      const head = isPaperCategory(categoryKeyOf(fam));   // MW.698, MW.748
      if (fam.host !== 'wall' && !head) buttons.push(btn('place', t('fam.place'), { 'data-fam-place': '' }));
      buttons.push(btn('file', t('fam.file'), { 'data-fam-file': '' }));
      if (!head) buttons.push(btn('ifc', t('fam.ifc'), { 'data-fam-ifc': '' }), btn('csvin', t('fam.csv.import'), { 'data-fam-csvin': '' }), btn('odsin', t('fam.ods.import'), { 'data-fam-odsin': '' }), btn('csvout', t('fam.csv.export'), { 'data-fam-csvout': '' }));
      if (f?.source === 'project' && !f.count) buttons.push(btn('delete', t('fam.delete'), { 'data-fam-delete': '' }));
    }
    buttons.push(btn('close', t('model.sh.close')));
    const dlg = dialog({ 'data-fam-dialog': key }, t('fam.dlg.title', { name: f?.name || fam.name }), first.body, buttons, (what, e) => {
      if (what === 'close' || !what) return null;
      if (what === 'edit') { setTimeout(() => editFamily(key), 0); return null; }
      if (what === 'place') { setTimeout(() => startPlace(key), 0); return null; }
      if (what === 'dup') { e.preventDefault(); dupDialog(key, fam); return null; }
      if (what === 'file') { e.preventDefault(); saveFile(key); return null; }
      if (what === 'csvout') { e.preventDefault(); saveCsv(key); return null; }
      if (what === 'csvin') { e.preventDefault(); openCsv(key); return null; }
      if (what === 'odsin') { e.preventDefault(); openOds(key); return null; }
      if (what === 'ifc') { e.preventDefault(); saveIfc(key).catch((x) => say(String(x.message || x))); return null; }
      if (what === 'delete') return run(removeFamily(key), { label: fam.name, verb: t('model.verb.deleted') });
      return null;
    });
    R.dlg = { el: dlg, key, redraw: () => { const d = draw(); if (d) { dlg.querySelector('[data-fam-body]').replaceChildren(...d.body); fillTotals(dlg, key); } } };
    fillTotals(dlg, key);
  }

  // ---- MW.1178: the cost recipe of a size (family-recipe.js): the price list rows one placed element takes ----
  /** The prices the figures are worked out from: the cost pane's unsaved table when it has one, else the table saved in the model. */
  function priceRows() {
    const w = W();
    if (!w) return [];
    try { return unsavedPrices(w)?.rows || readCostSettings(w).rows; } catch (e) { console.error(e); return []; }
  }
  const statusText = (s) => t('fam.recipe.st.' + s.status, { lines: s.missing.join(', ') });
  const sizeRecipe = (z) => { try { return readRecipe(W(), z.typeId); } catch (e) { return null; } };
  function recipeCell(z, prices) {
    // a size of a file made before families has no object of its own to keep a recipe on
    if (!z.guid) return el('td', { 'data-fam-recipe': 'legacy' }, el('span', { className: 'bc-muted' }, t('fam.recipe.legacy')));
    const s = recipeStatus(sizeRecipe(z), prices);
    return el('td', { 'data-fam-recipe': z.guid }, el('span', { className: 'bc-fam-acts' },
      el('span', { 'data-fam-recipe-status': s.status, className: s.status === 'incomplete' ? 'bc-input-err' : 'bc-muted' }, statusText(s)),
      small({ 'data-fam-recipe-edit': '', title: t('fam.recipe.title', { name: z.name }) }, t('fam.recipe.edit'), () => recipeDialog(z), 'bi-list-check')));
  }
  function recipeDialog(z) {
    const prices = priceRows(), recipe = sizeRecipe(z), rowText = (r) => r.name || r.match?.[0] || r.id;
    const optionText = (r) => [r.id, rowText(r)].join(' · ') + ' (' + r.unit + ')';
    const byOption = new Map(prices.map((r) => [optionText(r), r]));
    const listId = 'bc-recipe-rows';
    const body = el('tbody', {}), lines = [];
    const add = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-recipe-add': '' }, icon('bi-plus-lg'), ' ' + t('fam.recipe.add'));
    const addLine = (l = null) => {
      if (lines.length >= RECIPE_LIMIT.lines) return;
      const found = l ? findRow(prices, l.row) : null;
      const shown = found ? optionText(found) : l ? l.row.text || l.row.article : '';
      const pick = el('input', { type: 'search', className: 'bc-input', 'data-recipe-row': '', value: shown, placeholder: t('fam.recipe.search'), 'aria-label': t('fam.recipe.row'), maxLength: RECIPE_LIMIT.text + 100, autocomplete: 'off' });
      pick.setAttribute('list', listId);
      const amount = el('input', { type: 'text', inputMode: 'decimal', className: 'bc-input', 'data-recipe-amount': '', value: l ? String(l.amount) : '1', size: 7, 'aria-label': t('fam.recipe.amount') });
      const per = el('select', { className: 'select-cc', 'data-recipe-per': '', 'aria-label': t('fam.recipe.per') }, ...PER.map((p) => el('option', { value: p, selected: (l?.per || 'each') === p }, t('fam.recipe.per.' + p))));
      const line = { pick, amount, per, shown, ref: l?.row || null };
      const tr = el('tr', { 'data-recipe-line': '' }, el('td', {}, pick), el('td', {}, amount), el('td', {}, per),
        el('td', {}, small({ 'data-recipe-remove': '' }, t('fam.recipe.remove'), () => { lines.splice(lines.indexOf(line), 1); tr.remove(); add.disabled = false; })));
      lines.push(line);
      body.append(tr);
      add.disabled = lines.length >= RECIPE_LIMIT.lines;
    };
    add.addEventListener('click', () => { addLine(); lines.at(-1)?.pick.focus(); });
    for (const l of recipe?.lines || []) addLine(l);
    if (!recipe) addLine();
    /** What the person's line names: the row it was saved with when untouched, else the row picked or typed. */
    const refOf = (line) => {
      const typed = line.pick.value.trim();
      if (line.ref && typed === line.shown) return line.ref;
      const r = byOption.get(typed) || findRow(prices, { article: typed, text: typed });
      return r ? { article: r.id, text: rowText(r) } : { article: typed, text: typed };
    };
    dialog({ 'data-fam-recipedlg': z.guid }, t('fam.recipe.title', { name: z.name }), [
      el('p', { className: 'bc-muted' }, t('fam.recipe.about')),
      prices.length ? null : el('p', { className: 'bc-muted', 'data-recipe-nolist': '' }, t('fam.recipe.nolist')),
      el('datalist', { id: listId }, ...[...byOption.keys()].map((x) => el('option', { value: x }))),
      el('table', { 'data-recipe-lines': '' }, el('thead', {}, el('tr', {}, el('th', {}, t('fam.recipe.row')), el('th', {}, t('fam.recipe.amount')), el('th', {}, t('fam.recipe.per')), el('th', {}, ''))), body),
      el('p', {}, add),
    ].filter(Boolean), [btn('ok', t('fam.recipe.save'), { 'data-recipe-save': '' }, true), btn('cancel', t('model.gp.cancel'), { 'data-recipe-cancel': '' })], (what) => {
      if (what !== 'ok') return null;
      // a line left empty is no line
      const raw = lines.filter((l) => l.pick.value.trim() !== '').map((l) => ({ row: refOf(l), amount: l.amount.value, per: l.per.value }));
      const c = cleanRecipe({ lines: raw });
      if (c.errors.length) return t('fam.recipe.err.' + c.errors[0]);
      if (!c.recipe && !recipe) return null;
      return run(setSizeRecipe(z.guid, c.recipe || { lines: [] }), { label: z.name, verb: t('model.verb.changed') });
    });
  }

  // ---- MW.1004: what a family's placed elements add up to (family-cost.js): one read for every family, again whenever the dialog is drawn ----
  /** The figures of the model as it is now, priced with the cost pane's unsaved table when it has one, else the table saved in the model. */
  async function totalsNow(alive) {
    const w = W();
    if (!w) return null;
    const live = unsavedPrices(w);
    const res = await familyTotalsOf(w, { families: readFamilies(w), rows: live?.rows || null, currency: live?.currency || '', alive });
    return res ? { ...res, unsaved: !!live?.rows.length } : null;
  }
  async function fillTotals(dlg, key) {
    const box = dlg.querySelector('[data-fam-totals]');
    if (!box) return;
    const cells = [...dlg.querySelectorAll('[data-fam-qty], [data-fam-cost]')];
    const busy = () => el('span', { className: 'bc-busy-spin', role: 'img', 'aria-label': t('fam.cost.busy'), 'data-fam-busy': '' });
    for (const c of cells) c.replaceChildren(busy());
    box.replaceChildren(el('p', { className: 'bc-muted' }, busy(), ' ' + t('fam.cost.busy')));
    const stamp = R.totalsStamp = (R.totalsStamp || 0) + 1, model = A.ed()?.mid, t0 = performance.now();
    const current = () => stamp === R.totalsStamp && box.isConnected && A.ed()?.mid === model;
    let res = null;
    try { res = await totalsNow(current); } catch (e) {
      console.error(e);
      if (current()) { for (const c of cells) c.textContent = '—'; box.replaceChildren(el('p', { className: 'bc-input-err' }, t('fam.cost.failed', { why: e.message || e }))); }
      return;
    }
    if (!res || !current()) return;
    const units = A.units(), fam = res.byFamily[key];
    const qtyText = (tot) => quantitiesShown(tot?.qty, units).slice(0, 2).map((q) => (q.kind === 'count' ? t('fam.cost.items', { n: q.text }) : q.text)).join(', ') || '—';
    for (const c of dlg.querySelectorAll('[data-fam-qty]')) c.textContent = qtyText(fam?.sizes[c.getAttribute('data-fam-qty')]);
    for (const c of dlg.querySelectorAll('[data-fam-cost]')) {
      const z = fam?.sizes[c.getAttribute('data-fam-cost')];
      c.textContent = res.priced && z && (z.priced || !z.count) ? money(z.cost) : '—';
    }
    const head = dlg.querySelector('[data-fam-costhead]');
    if (head && res.priced) head.textContent = t('fam.cost.costin', { cur: res.currency });
    const line = el('p', { className: 'bc-fam-acts', 'data-fam-total': '' },
      el('strong', {}, res.priced ? t('fam.cost.total', { cost: fam?.priced ? money(fam.cost) : '—', cur: res.currency }) : t('fam.cost.total.noprices')),
      el('span', {}, qtyText(fam)),
      fam?.unpriced && res.priced ? el('span', { 'data-fam-unpriced': '' }, t('fam.cost.unpriced', { n: fam.unpriced })) : null,
      fam?.unpriced && res.priced ? small({ 'data-fam-selectunpriced': '' }, t('fam.cost.selectunpriced'), () => { R.dlg?.el?.close(); A.host.select(keysOf(fam.unpricedIds)); }) : null,
      fam?.partial ? el('span', { 'data-fam-partial': '' }, t('fam.cost.partial', { n: fam.partial })) : null);
    box.replaceChildren(line);
    if (res.unsaved) box.append(el('p', { className: 'bc-muted', 'data-fam-unsaved': '' }, t('fam.cost.unsaved')));
    if (!res.priced) box.append(el('p', { className: 'bc-fam-acts bc-muted', 'data-fam-noprices': '' }, el('span', {}, t('fam.cost.noprices')),
      A.root.querySelector('[data-rtab="energy"]') ? small({ 'data-fam-costpane': '' }, t('fam.cost.open'), openCostPane, 'bi-cash-stack') : null));
    box.setAttribute('data-fam-ms', String(Math.round(performance.now() - t0)));
  }
  function openCostPane() {
    R.dlg?.el?.close();
    A.root.querySelector('[data-rtab="energy"]')?.click();
    const sec = A.root.querySelector('[data-energy-cost]')?.closest('details');
    if (sec) { sec.open = true; sec.scrollIntoView({ block: 'nearest' }); }
  }
  /** MW.750: the star of a family in its dialog, and, when the favourite it came from differs, a button to bring that up to date. */
  function starLine(key, name) {
    const on = isFavourite(key);
    let old = null;
    try { old = on ? null : FAV.stale(W(), key, FAV.list(), FUI.copyName); } catch (e) { old = null; }
    return el('p', { className: 'bc-fam-acts', 'data-fam-starline': '' }, FUI.starButton(on, name, () => toggleStar(key, on), { 'data-fam-star': '' }),
      el('span', { className: 'bc-muted' }, t(on ? 'famfav.is' : 'famfav.isnot')),
      old ? small({ 'data-fam-favupdate': '' }, t('famfav.update', { name: old.family.name }), () => FAV.put({ ...FAV.fromFamily(W(), key), favId: old.favId }).catch((e) => say(FUI.words(e.message)))) : null);
  }
  /** MW.750: a favourite that is not in this project: what it is, add it, place it, or forget it. */
  function openFavourite(rec) {
    const fam = rec.family, placeable = fam.host !== 'wall' && fam.category !== 'annotation_head';
    const buttons = [btn('add', t('famfav.add'), { 'data-famfav-add': rec.favId }, true)];
    if (placeable) buttons.push(btn('place', t('fam.place'), { 'data-famfav-place': '' }));
    buttons.push(btn('unstar', t('famfav.unstar.short'), { 'data-famfav-unstar': '' }), btn('close', t('model.sh.close')));
    dialog({ 'data-famfav-one': rec.favId }, t('fam.dlg.title', { name: fam.name }), [el('p', { className: 'bc-muted' }, t('famfav.one.about')),
      el('ul', {}, ...(fam.sizes || []).map((z) => el('li', {}, z.name)))], buttons, (what) => {
      if (what === 'add') return addFavourite(rec);
      if (what === 'place') { setTimeout(() => startPlace(FUI.PREFIX + rec.favId), 0); return null; }
      if (what === 'unstar') { FAV.remove(rec.favId).catch((e) => A.host.status(FUI.words(e.message), true)); return null; }
      return null;
    }, false);
  }
  const manageFavourites = () => FUI.openFavourites({ root: A.root, download: (n, text, type) => A.host.download(n, new TextEncoder().encode(text), type),
    add: A.ed() ? (rec) => addFavourite(rec) : null, inProject: (rec) => { try { return !!FAV.find(W(), rec, FUI.copyName); } catch (e) { return false; } } });
  function renameDialog(z) {
    const nm = el('input', { type: 'text', className: 'bc-input', 'data-fam-newname': '', value: z.name, maxLength: 80 });
    dialog({ 'data-fam-renamedlg': '' }, t('fam.rename.title', { name: z.name }), [el('label', { className: 'bc-dlg-field' }, el('span', {}, t('fam.size.name')), nm)],
      [btn('ok', t('fam.rename'), { 'data-fam-renameok': '' }, true), btn('cancel', t('model.gp.cancel'))],
      (what) => (what === 'ok' ? run(renameSize(z.guid, nm.value), { label: nm.value, verb: t('model.verb.changed') }) : null), false);
  }
  function dupDialog(key, fam) {
    const nm = el('input', { type: 'text', className: 'bc-input', 'data-fam-dupname': '', value: t('fam.dup.name', { name: fam.name }), maxLength: 80 });
    const newKey = newFamilyKey();
    dialog({ 'data-fam-dupdlg': '' }, t('fam.dup.title', { name: fam.name }), [el('p', { className: 'bc-muted' }, t('fam.dup.note')), el('label', { className: 'bc-dlg-field' }, el('span', {}, t('fam.name')), nm)],
      [btn('ok', t('fam.dup'), { 'data-fam-dupok': '' }, true), btn('cancel', t('model.gp.cancel'))],
      (what) => {
        if (what !== 'ok') return null;
        const why = run(duplicateFamily(key, { name: nm.value.trim(), key: newKey }), { label: nm.value.trim(), verb: t('model.verb.made') });
        if (!why) { R.dlg?.el?.close(); setTimeout(() => openFamily(newKey), 0); }
        return why;
      }, false);
  }
  function openNew() {
    const nm = el('input', { type: 'text', className: 'bc-input', 'data-fam-newnm': '', maxLength: 80 });
    const kind = el('select', { className: 'select-cc', 'data-fam-newkind': '', title: t('fam.cat') }, ...CATEGORIES.map((c) => el('option', { value: c.key, selected: c.key === 'generic' }, t(c.name))));   // DC.123: the category list (value = category key; door, window, furniture, generic are the older kinds' names too)
    const base = el('select', { className: 'select-cc', 'data-fam-newbase': '' });
    const fillBase = () => { const list = kind.value === 'window' ? WINDOW_TYPES : DOOR_TYPES; base.replaceChildren(...list.map((x) => el('option', { value: x.key }, openingTypeName(x)))); base.closest('label').hidden = !['door', 'window'].includes(kind.value); };
    const baseL = el('label', { className: 'bc-dlg-field' }, el('span', {}, t('fam.base')), base);
    kind.addEventListener('change', fillBase);
    const key = newFamilyKey();
    dialog({ 'data-fam-newdlg': '' }, t('fam.new.title'), [el('p', { className: 'bc-muted' }, t('fam.new.note')), el('label', { className: 'bc-dlg-field' }, el('span', {}, t('fam.name')), nm),
      el('label', { className: 'bc-dlg-field' }, el('span', {}, t('fam.cat')), kind), baseL],
      [btn('ok', t('fam.new.ok'), { 'data-fam-newok': '' }, true), btn('cancel', t('model.gp.cancel'))],
      (what) => {
        if (what !== 'ok') return null;
        const name = nm.value.trim();
        if (!name) return t('fam.err.name');
        const hosted = ['door', 'window'].includes(kind.value);
        const why = run(newFamily({ name, category: kind.value, host: hosted ? 'wall' : 'none', base: hosted ? base.value : '', key }), { label: name, verb: t('model.verb.made') });
        if (!why) setTimeout(() => editFamily(key), 0);
        return why;
      }, false);
    fillBase();
  }
  function openFile() {
    const input = el('input', { type: 'file', accept: '.ccfamily.json,.ccfamilies.json,.json,.ifc', hidden: true, 'data-fam-fileinput': '' });
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return;
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let list;
        if (/\.ifc$/i.test(file.name)) list = await (await scratch()).familiesIn(bytes);
        else {
          let parsed;
          try { parsed = JSON.parse(new TextDecoder().decode(bytes)); } catch (e) { A.host.status(t('fam.err.notfamily'), true); return; }
          if (parsed && parsed.format === 'cadcraft-family-library') {   // 0.8 BIM-FAM-MORE step 8: a library file brings every family it holds
            const lib = readFamilyLibrary(parsed);
            if (!lib.ok) { A.host.status(t(lib.key), true); return; }
            list = lib.list;
          } else list = [parsed];
        }
        if (!list.length) { A.host.status(t('fam.err.nonein'), true); return; }
        const keys = list.map(() => newFamilyKey());
        const why = run(importFamilies(list, { keys }), { label: list.length === 1 ? String(list[0]?.name || file.name) : file.name, verb: t('model.verb.made') });
        if (why) A.host.status(why, true); else { A.host.status(t('fam.opened', { n: list.length })); if (list.length === 1) setTimeout(() => openFamily(keys[0]), 0); }
      } catch (e) { A.host.status(t('fam.err.read', { why: e.message || e }), true); }
    });
    A.root.append(input);
    input.click();
  }
  const baseName = (key) => String(familyFile(W(), key)?.name || key).replace(/[\\/:*?"<>|]+/g, ' ').trim();
  /** The sizes as a table to save (family-csv.js). */
  /** DC.123: the placed family elements counted per category, family and size, as a CSV (the category filter applies). */
  async function saveSchedule() {
    let totals = null;
    try { totals = await totalsNow(() => true); } catch (e) { console.error(e); A.host.status(t('fam.cost.failed', { why: e.message || e }), true); }   // MW.1004: without the figures the file is the counts alone
    const csv = (v) => '"' + String(v).replace(/"/g, '""').replace(/^([=+\-@\t\r])/, "'$1") + '"';
    const rows = familyScheduleRows(R.elements.filter((e) => !R.catFilter || categoryKeyOf(recipeOf(e.family)) === R.catFilter), recipeOf, totals ? (e) => totals.byElement.get(e.id) : null);
    const shown = rows.map((r) => quantitiesShown(r.qty, A.units())), cols = new Map(shown.flat().map((q) => [q.kind, q.mark]));
    const kinds = ['area', 'volume', 'length', 'mass', 'count'].filter((k) => cols.has(k));
    const extra = totals ? [...kinds.map((k) => (k === 'count' ? t('fam.cost.sched.items') : t('fam.cost.sched.qty', { unit: cols.get(k) }))), totals.priced ? t('fam.cost.costin', { cur: totals.currency }) : t('fam.cost.cost'), t('fam.cost.sched.unpriced')] : [];
    const extraOf = (r, i) => (totals ? [...kinds.map((k) => shown[i].find((q) => q.kind === k)?.value ?? ''), totals.priced && r.count > r.unpriced ? (r.cents / 100).toFixed(2) : '', totals.priced ? r.unpriced : ''] : []);
    // MW.1178: the last column says how each size's cost recipe stands
    const prices = priceRows(), typeOfSize = new Map(R.elements.map((e) => [e.family + '\u0001' + (e.size || ''), e.typeId]));
    const recipeOfRow = (r) => statusText(recipeStatus(sizeRecipe({ typeId: typeOfSize.get(r.key + '\u0001' + r.size) }), prices));
    const measured = ['length', 'area'].filter((k) => rows.some((r) => r[k] !== undefined));   // MW.1657
    const measureOf = (r) => measured.map((k) => (r[k] === undefined ? '' : k === 'length' ? L(r[k]) : (r[k] / 1e6).toFixed(3)));
    const heads = measured.map((k) => (k === 'length' ? t('fam.pt.sched.length') : t('fam.pt.sched.area')));
    const lines = [t('fam.sched.head') + [...heads, ...extra, t('fam.recipe')].map((h) => ',' + csv(h)).join(''), ...rows.map((r, i) => [t(categoryOf(r.category).name), r.family, r.size, r.count, ...measureOf(r), ...extraOf(r, i), recipeOfRow(r)].map(csv).join(','))];
    A.host.download(t('fam.list.title') + '.csv', new TextEncoder().encode(lines.join('\r\n') + '\r\n'), 'text/csv');
  }
  function saveCsv(key) {
    const text = sizesCsv(W(), key);
    if (text) A.host.download(baseName(key) + ' ' + t('fam.csv.suffix') + '.csv', new TextEncoder().encode(text), 'text/csv');
  }
  /** Sizes from a table: the file is read as text (untrusted), made in one step; the dialog says how many and what it left out. */
  function openCsv(key) {
    const input = el('input', { type: 'file', accept: '.csv,.tsv,.txt,text/csv', hidden: true, 'data-fam-csvinput': '' });
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return;
      let text = '';
      try { text = await file.text(); } catch (e) { say(t('fam.err.read', { why: e.message || e })); return; }
      let res = null;
      const why = run((ed) => { res = importSizes(key, text)(ed); return res; }, { label: file.name, verb: t('model.verb.made') });
      if (why) { say(why); return; }
      const r = res || {};
      A.host.status(t('fam.csv.done', { n: r.added ?? 0, skipped: r.skipped ?? 0 }), false, true);
    });
    A.root.append(input);
    input.click();
  }
  // ---- MW.1339: a type table from a spreadsheet (.ods) ----
  function openOds(key) {
    const input = el('input', { type: 'file', accept: '.ods,application/vnd.oasis.opendocument.spreadsheet', hidden: true, 'data-fam-odsinput': '' });
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return;
      const r = await readOds(file);
      if (!r.ok) { odsSay(t('fam.ods.err.' + r.error)); return; }
      const sheets = r.sheets.filter((s) => s.rows.length);
      if (!sheets.length) { odsSay(t('fam.err.csvempty')); return; }
      odsPreview(key, sheets, file.name);
    });
    A.root.append(input);
    input.click();
  }
  const odsSay = (text) => { say(text); A.host.status(text, true); };
  /** The sheet picker (several sheets) and what the picked one would add; Add is one undo step. */
  function odsPreview(key, sheets, fileName) {
    const box = el('div', { 'data-fam-odsview': '' });
    const pick = sheets.length > 1 ? el('select', { className: 'bc-input', 'data-fam-odssheet': '', 'aria-label': t('fam.ods.sheet') }, sheets.map((s, i) => el('option', { value: String(i) }, s.name))) : null;
    const add = btn('ok', t('fam.ods.add'), { 'data-fam-odsok': '' }, true);
    const chosen = () => sheets[Number(pick?.value || 0)];
    const show = () => {
      const w = W(), p = w && previewSizeRows(w, key, chosen().rows);
      if (!p) { box.replaceChildren(el('p', { className: 'bc-input-err' }, t('fam.err.nofamily'))); add.disabled = true; return; }
      const params = sizeParams(p.fam);
      add.disabled = !!p.errors.length || !p.sizes.length;
      box.replaceChildren(
        el('p', { className: 'bc-muted', 'data-fam-odscount': '' }, t('fam.ods.count', { n: p.sizes.length })),
        ...p.errors.slice(0, 5).map((x) => el('p', { className: 'bc-input-err', 'data-fam-odserr': '' }, t(x.key, { ...x.fill, ...(x.fill?.why ? { why: t(x.fill.why, x.fill) } : {}) }))),
        ...p.notes.slice(0, 5).map((x) => el('p', { className: 'bc-muted', 'data-fam-odsnote': '' }, t(x.key, x.fill))),
        el('div', { style: 'overflow:auto;max-height:45vh' }, el('table', { 'data-fam-odstable': '' },
          el('thead', {}, el('tr', {}, el('th', {}, t('fam.ed.types.name')), ...params.map((q) => el('th', {}, q.label || q.key)))),
          el('tbody', {}, ...p.sizes.map((z) => el('tr', {}, el('td', {}, z.name || t('fam.ed.types.autoname')), ...params.map((q) => el('td', {}, q.kind === 'length' ? L(z.values[q.key]) : q.kind === 'yesno' ? t(z.values[q.key] ? 'fam.yes' : 'fam.no') : String(z.values[q.key]))))))))) ;
    };
    pick?.addEventListener('change', show);
    const name = famOf(key)?.name || recipeOf(key)?.name || key;
    dialog({ 'data-fam-odsdlg': key }, t('fam.ods.title', { name }), [el('p', { className: 'bc-muted' }, t('fam.ods.note')), ...(pick ? [el('label', { className: 'bc-dlg-field' }, el('span', {}, t('fam.ods.sheet')), pick)] : []), box],
      [add, btn('cancel', t('model.gp.cancel'))],
      (what) => {
        if (what !== 'ok') return null;
        let res = null;
        const why = run((ed) => { res = importSizeRows(key, chosen().rows)(ed); return res; }, { label: fileName, verb: t('model.verb.made') });
        if (why) return why;
        A.host.status(t('fam.csv.done', { n: res?.added ?? 0, skipped: res?.skipped ?? 0 }), false, true);
        R.dlg?.redraw?.();
        return null;
      });
    show();
  }
  /** The command: pick a family of this model by name, then the .ods file. */
  function openOdsByName() {
    if (!A.ed()) { A.host.status(t('model.needs.ifc'), true); return; }
    read();
    const mine = R.fams.filter((f) => f.source === 'project' && f.key);
    if (!mine.length) { A.host.status(t('fam.ods.nofamily'), true); return; }
    const pick = el('select', { className: 'bc-input', 'data-fam-odsfam': '', 'aria-label': t('fam.ods.family') }, mine.map((f) => el('option', { value: f.key }, f.name)));
    dialog({ 'data-fam-odspick': '' }, t('fam.ods.import.title'), [el('label', { className: 'bc-dlg-field' }, el('span', {}, t('fam.ods.family')), pick)],
      [btn('ok', t('fam.ods.choose'), { 'data-fam-odschoose': '' }, true), btn('cancel', t('model.gp.cancel'))],
      (what) => { if (what === 'ok') openOds(pick.value); return null; }, false);
  }
  const odsOpener = el('button', { type: 'button', className: 'd-none', tabIndex: -1, 'data-fam-odsopen': '', 'aria-hidden': 'true', onClick: () => openOdsByName() });
  (document.querySelector('.bc') || document.body).append(odsOpener);

  function saveFile(key) {
    const file = familyFile(W(), key);
    if (!file) return;
    A.host.download(baseName(key) + '.ccfamily.json', new TextEncoder().encode(JSON.stringify(file, null, 2) + '\n'), 'application/json');
  }
  /** MW.1622: one size on its own, as GLB or STEP (family-export.js). */
  async function saveSize(key, z, format) {
    say('');
    try {
      const sc = await scratch();
      const r = await exportFromModel(sc, W(), { family: key, size: z.name, sizeGuid: z.guid || '', format });
      A.host.download(r.fileName, r.bytes, format === 'glb' ? 'model/gltf-binary' : 'application/step');
      A.host.status(FXW('fam.export.saved', { file: r.fileName }));
    } catch (e) { say(msgOf(e)); }
  }
  /** Every family of this project as one library file (.ccfamilies.json): another project opens it with Open a family file… (0.8 BIM-FAM-MORE step 8). */
  function saveLibrary() {
    const lib = familyLibrary(W(), String(A.host.fileName?.() || '').replace(/\.ifc$/i, ''));
    if (!lib.families.length) { A.host.status(t('fam.err.nolibrary'), true); return; }
    A.host.download((lib.name || t('fam.savelib.name')).replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.ccfamilies.json', new TextEncoder().encode(JSON.stringify(lib, null, 2) + '\n'), 'application/json');
    A.host.status(t('fam.savelib.done', { n: lib.families.length }));
  }
  async function saveIfc(key) {
    const file = familyFile(W(), key);
    if (!file) return;
    const bytes = await (await scratch()).library(file);
    A.host.download(baseName(key) + ' ' + t('fam.ifc.suffix') + '.ifc', bytes, 'application/x-step');
  }

  // ---- 0.8 BIM-FAM-MORE: the family library as a Library item kind (kind family): the public list, then one item.json whose `family` is read as untrusted data ----
  const LIB_FAMILIES = '/api/v1/library/items?kind=family&per=50';
  async function libraryItems() {
    const r = await fetch(LIB_FAMILIES, { headers: { Accept: 'application/json' } });
    const list = (await r.json()).data?.items;
    if (!r.ok || !Array.isArray(list)) throw new Error('list');
    return list.map((x) => ({ uuid: String(x.uuid), name: String(x.name || ''), description: String(x.description || '') }));
  }
  /** One Library family → the recipe (a record of kind family whose block is the recipe), or null. */
  async function libraryFamily(uuid) {
    const r = await fetch('/api/v1/library/items/' + encodeURIComponent(uuid), { headers: { Accept: 'application/json' } });
    const d = (await r.json()).data?.item;
    if (!r.ok || !d?.version) return null;
    const f = await fetch('/api/v1/library/items/' + encodeURIComponent(uuid) + '/' + d.version + '/item.json');
    const json = await f.json();
    return f.ok && json?.kind === 'family' && json.family && typeof json.family === 'object' ? json.family : null;
  }
  async function openLibrary() {
    if (!A.ed()) { A.host.status(t('model.needs.ifc')); return; }
    let rows = null, failed = false;
    try { rows = await libraryItems(); } catch (e) { failed = true; }
    const add = async (x, b) => {
      b.disabled = true;
      try {
        const rec = await libraryFamily(x.uuid);
        if (!rec) { A.host.status(t('fam.lib.bad'), true); b.disabled = false; return; }
        const key = newFamilyKey();
        const why = run(importFamilies([rec], { keys: [key] }), { label: x.name || String(rec.name || ''), verb: t('model.verb.made') });
        if (why) { A.host.status(why, true); b.disabled = false; return; }
        A.host.status(t('fam.lib.added', { name: x.name || String(rec.name || '') }));
        dlg.close();
        setTimeout(() => openFamily(key), 0);
      } catch (e) { A.host.status(t('fam.lib.offline'), true); b.disabled = false; }
    };
    const body = failed ? [el('p', { className: 'bc-muted', 'data-famlib-offline': '' }, t('fam.lib.offline'))]
      : !rows.length ? [el('p', { className: 'bc-muted', 'data-famlib-none': '' }, t('fam.lib.none'))]
        : [el('table', { 'data-famlib': '' }, el('tbody', {}, ...rows.map((x) => { const b = small({ 'data-famlib-add': x.uuid }, t('fam.lib.add'), () => add(x, b)); return el('tr', { 'data-famlib-row': x.uuid }, el('td', {}, x.name, x.description ? el('span', { className: 'bc-muted' }, ' - ' + x.description) : null), el('td', {}, b)); })))];
    const dlg = dialog({ 'data-famlib-dialog': '' }, t('fam.lib.title'), [...body, el('p', { className: 'bc-muted' }, t('fam.lib.note'))], [btn('close', t('model.sh.close'))], () => null);
  }

  /** Every family in one dialog (the toolbar's Families…): the same list as the project browser's group. */
  function openList() {
    read();
    const draw = () => {
      const mine = R.fams.filter((f) => f.source !== 'guess'), guess = R.fams.filter((f) => f.source === 'guess');
      const shown = filterByCategory(mine, (f) => f.category, R.catFilter ? [R.catFilter] : []);   // DC.123: filter and group by category
      // MW.750: favourites first
      const favs = favOffers(), starred = new Set(favs.filter((o) => o.inProject).map((o) => o.key)), shownFav = new Set();
      const favRows = () => favs.flatMap((o) => {
        if (R.catFilter && categoryKeyOf(o.rec.family) !== R.catFilter) return [];
        if (!o.inProject) return [el('tr', { 'data-famlist-fav': o.rec.favId },
          el('td', {}, '★ ' + o.name, el('span', { className: 'bc-muted' }, ' ' + t('famfav.not_here'))),
          el('td', { className: 'bc-fam-n' }, String((o.rec.family.sizes || []).length)), el('td', { className: 'bc-fam-n' }, '0'),
          el('td', {}, el('span', { className: 'bc-fam-acts' },
            small({ 'data-famlist-favadd': o.rec.favId }, t('famfav.add'), () => { if (!addFavourite(o.rec)) R.dlg?.redraw(); }),
            o.rec.family.host !== 'wall' && o.rec.family.category !== 'annotation_head' ? small({ 'data-famlist-favplace': o.rec.favId }, t('fam.place'), () => startPlace(FUI.PREFIX + o.rec.favId)) : null,
            FUI.starButton(true, o.name, () => FAV.remove(o.rec.favId), { 'data-famlist-unstar': o.rec.favId }))))];
        if (shownFav.has(o.key)) return [];
        shownFav.add(o.key);
        return [rowOf(mine.find((x) => x.key === o.key) || { key: o.key, name: o.name, source: 'starter', sizes: [], count: 0 }, true)];
      });
      const catRows = (list) => groupByCategory(list, (f) => f.category).flatMap((g) => [el('tr', { className: 'bc-fam-cat', 'data-famlist-cat-row': g.category.key }, el('th', { colSpan: 4 }, t(g.category.name))), ...g.items.map((f) => rowOf(f))]);
      const catSel = el('select', { className: 'select-cc', 'data-famlist-catfilter': '', title: t('fam.cat.filter'), 'aria-label': t('fam.cat.filter') }, el('option', { value: '' }, t('fam.cat.all')), ...CATEGORIES.filter((c) => mine.some((f) => categoryKeyOf(f) === c.key || f.category === c.key)).map((c) => el('option', { value: c.key, selected: c.key === R.catFilter }, t(c.name))));
      catSel.addEventListener('change', () => { R.catFilter = catSel.value; R.dlg?.redraw(); });
      const rowOf = (f, fav = false) => el('tr', { 'data-famlist-row': f.key, className: f.source === 'guess' ? 'bc-pb-guess' : null },
        el('td', {}, fav === true ? '★ ' + f.name : f.name, f.source === 'guess' ? el('span', { className: 'bc-muted' }, ' ' + t('fam.list.guessed')) : f.source === 'starter' ? el('span', { className: 'bc-muted' }, ' ' + t('fam.list.starter')) : null),
        el('td', { className: 'bc-fam-n' }, String(f.sizes.length)), el('td', { className: 'bc-fam-n' }, String(f.count)),
        el('td', {}, el('span', { className: 'bc-fam-acts' }, small({ 'data-famlist-open': f.key }, t('fam.open'), () => { R.dlg?.el?.close(); setTimeout(() => openFamily(f.key), 0); }),
          f.source === 'guess' ? null : FUI.starButton(fav === true, f.name, () => toggleStar(f.key, fav === true), { 'data-famlist-star': f.key }))));
      const startersLeft = STARTER_KEYS.filter((k) => !mine.some((f) => f.key === k) && !starred.has(k));
      return [
        R.fams.length ? el('label', { className: 'bc-dlg-field' }, el('span', {}, t('fam.cat.filter')), catSel) : null,
        R.fams.length || favs.length ? el('table', { 'data-famlist': '' }, el('thead', {}, el('tr', {}, el('th', {}, t('fam.family')), el('th', { className: 'bc-fam-n' }, t('fam.list.sizes')), el('th', { className: 'bc-fam-n' }, t('fam.placed')), el('th', {}, ''))),
          el('tbody', {}, ...favRows(), ...catRows(shown.filter((f) => !starred.has(f.key))), ...guess.map((f) => rowOf(f)))) : el('p', { className: 'bc-muted' }, t('fam.list.none')),
        guess.length ? el('p', { className: 'bc-muted' }, t('fam.list.guessnote')) : null,
        // 0.7 BIM-FAM-MORE (5): the project's detail level for families (what is saved in the solids and drawn in the plan symbols)
        el('div', { className: 'bc-fam-grid', 'data-famlist-detailbox': '' }, el('label', {}, el('span', {}, t('fam.detail')), (() => {
          const s = el('select', { className: 'select-cc', 'data-famlist-detail': '', title: t('fam.detail.note') }, ...DETAIL_CHOICES.map((k) => el('option', { value: k, selected: k === (R.detail || 'auto') }, t('fam.detail.' + k))));
          s.addEventListener('change', () => { const why = run(setFamilyDetail(s.value), { label: t('fam.detail'), verb: t('model.verb.changed') }); if (why) { say(why); s.value = R.detail || 'auto'; } });
          return s;
        })())),
        el('p', { className: 'bc-muted' }, t('fam.detail.note')),
        el('details', { 'data-famlist-starters': '' }, el('summary', {}, t('fam.pb.starters') + ' (' + startersLeft.length + ')'),   // i18n-ignore: a count in brackets
          el('p', { className: 'bc-fam-acts' }, ...startersLeft.map((k) => small({ 'data-famlist-starter': k }, starterRecipe(k).name, () => { R.dlg?.el?.close(); setTimeout(() => openFamily(k), 0); })))),
        el('p', { className: 'bc-fam-acts' },
          small({ 'data-famlist-new': '' }, t('fam.new'), () => { R.dlg?.el?.close(); setTimeout(openNew, 0); }, 'bi-plus-lg'),
          small({ 'data-famlist-file': '' }, t('fam.openfile'), () => { R.dlg?.el?.close(); openFile(); }, 'bi-folder2-open'),
          small({ 'data-famlist-favs': '' }, t('famfav.manage'), () => { R.dlg?.el?.close(); manageFavourites(); }, 'bi-star'),   // MW.750
          small({ 'data-famlist-lib': '' }, t('fam.lib.open'), () => { R.dlg?.el?.close(); setTimeout(openLibrary, 0); }, 'bi-cloud-arrow-down'),   // 0.8 BIM-FAM-MORE: families in the Library
          mine.some((f) => f.key && f.source !== 'starter') ? small({ 'data-famlist-savelib': '' }, t('fam.savelib'), saveLibrary, 'bi-box-arrow-down') : null,
          R.elements.length ? small({ 'data-famlist-sched': '' }, t('fam.sched.csv'), saveSchedule, 'bi-table') : null,   // DC.123
          small({ 'data-famlist-heads': '' }, t('heads.open'), () => { R.dlg?.el?.close(); setTimeout(() => openHeadTypes(A, {}), 0); }, 'bi-hexagon'),   // MW.698
          small({ 'data-famlist-place': '' }, t('fam.place'), () => startPlace(R.place.key), 'bi-box')),
      ];
    };
    const dlg = dialog({ 'data-famlist-dialog': '' }, t('fam.list.title'), draw(), [btn('close', t('model.sh.close'))], () => null);
    R.dlg = { el: dlg, key: null, redraw: () => dlg.querySelector('[data-fam-body]').replaceChildren(...draw()) };
  }

  // ---------------------------------------------------------------------------------------------- the editor
  async function editFamily(key) {
    const fam = recipeOf(key);
    if (!fam) return;
    const f = famOf(key);
    const values = f?.sizes.find((z) => z.guid || z.legacy)?.values || sizeValues(fam, {});
    let openFamilyEditor;
    try { ({ openFamilyEditor } = await familyEditor()); } catch (e) { console.error(e); return; }
    openFamilyEditor({
      root: A.root, t, units: () => A.units(), recipe: JSON.parse(JSON.stringify(fam)), values, starter: !!fam.starter, scratch,
      checkScratch: async () => { await scratch(); return familyScratch(A.ed().W, IfcModel); },   // MW.1722: its own engine, so the preview goes on beside it
      materials: (famOffer = materialList()), detail: R.detail || 'auto', getFamily: (k) => recipeOf(k), families: () => R.fams.filter((f2) => f2.source !== 'guess' && f2.key).map((f2) => [f2.key, f2.name]),
      // a starter edited here is kept in this file under its key: other files keep the starter as it is
      sizes: f?.sizes || [],
      download: (name, bytes, type) => A.host.download(name, bytes, type),   // a size table saved as CSV
      shared: () => { try { const w = W(); return w ? sharedFields(readList(w)) : []; } catch (e) { return []; } },   // MW.1339
      onSave: (recipe, table) => {   // MW.687: a favourite chosen anywhere in the family is copied into the project with it
        const used = JSON.stringify(recipe);
        for (const [id, , adopt] of famOffer) if (adopt && used.includes('"' + id + '"')) adopt();
        return run(saveFamily(recipe, table), { label: recipe.name, verb: t('model.verb.changed') });
      },
      onClose: () => { read(); R.dlg?.redraw(); A.root.querySelector('[data-res-tools] > summary')?.focus?.(); },   // the focus goes back to the Build menu, not to the page
    });
  }

  // ---------------------------------------------------------------------------------------------- placing
  function startPlace(key) {
    if (key && key !== R.place.key) R.place.mode = null;   // DC.123: a family's own hosting mode starts each time
    if (key) R.place.key = key;
    R.dlg?.el?.close();
    if (!modelUi.on) modelUi.show(true);
    A.setTool('family');
  }
  function placeRow() {
    let row = A.root.querySelector('[data-mopts="family"]');
    if (row) return row;
    const anchor = A.root.querySelector('[data-mopts="door"]');
    if (!anchor) return null;
    const fam = el('select', { className: 'bc-mb-select field-cc', 'data-fam-pfam': '', 'aria-label': t('fam.family') });
    const size = el('select', { className: 'bc-mb-select field-cc', 'data-fam-psize': '', 'aria-label': t('fam.size') });
    const turn = el('button', { type: 'button', className: 'bc-tool', 'data-fam-pturn': '', title: t('fam.turn.title') }, icon('bi-arrow-clockwise'), el('span', {}, t('fam.turn')));
    fam.addEventListener('change', () => { F.close(); R.place.key = fam.value; R.place.mode = null; R.place.typeGuid = ''; fillPlace(); A.drawOverlay(); });
    size.addEventListener('change', () => { F.close(); R.place.typeGuid = size.value; A.drawOverlay(); });
    turn.addEventListener('click', () => { R.place.rot = (R.place.rot + 90) % 360; A.drawOverlay(); });
    // DC.123: how the family is hosted: one button (and the H key) cycles face, level, vertical face, free; the label says what is under the pointer
    const mode = el('button', { type: 'button', className: 'bc-tool', 'data-fam-pmode': '', title: t('fam.host.title') }, icon('bi-layers'), el('span', { 'data-fam-pmodename': '' }, ''));
    mode.addEventListener('click', cycleMode);
    const hostLabel = el('span', { className: 'bc-muted', 'data-fam-hostlabel': '', role: 'status' }, '');
    row = el('div', { className: 'bc-modelbar-row', 'data-mopts': 'family', hidden: true },
      el('label', {}, el('span', { className: 'visually-hidden' }, t('fam.family')), fam), el('label', {}, el('span', { className: 'visually-hidden' }, t('fam.size')), size), turn, mode, hostLabel);
    // MW.1283: added in place, at the end of the row
    const fill = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fam-fill': '', 'aria-pressed': 'false' }, t('spaces.fill.btn'));
    fill.addEventListener('click', () => { if (F.armed) F.close(); else armFill(); fill.setAttribute('aria-pressed', String(!!F.armed)); });
    row.append(fill);
    anchor.parentNode.insertBefore(row, anchor);
    return row;
  }
  // ---------------------------------------------------------------------------------------------- hosting (DC.123)
  const curMode = () => (R.rehost ? R.rehost.mode : R.place.mode || hostingOf(recipeOf(R.place.key) || {}));
  function cycleMode() {
    const m = nextMode(curMode());
    if (R.rehost) R.rehost.mode = m; else R.place.mode = m;
    hostAt(R.place.at);
    showMode();
    A.drawOverlay();
  }
  function showMode() {
    const row = A.root.querySelector('[data-mopts="family"]');
    if (!row) return;
    row.querySelector('[data-fam-pmodename]').textContent = t('fam.host.' + curMode());
    const r = R.place.res;
    row.querySelector('[data-fam-hostlabel]').textContent = r && R.place.at ? t('fam.host.now', { what: t('fam.host.what.' + (r.label === 'nohost' ? 'nohost' : r.kind)) }) : '';
  }
  /** The scene of the level the plan shows, kept until the model changes. */
  function sceneOf() {
    const lv = A.level(), w = W();
    if (!lv || !w) return null;
    if (R.scene?.guid !== lv.guid) { try { R.scene = { guid: lv.guid, scene: buildScene(w, w.byGuid(lv.guid)) }; } catch (e) { R.scene = null; } }
    return R.scene?.scene || null;
  }
  /** What is under the pointer for the family (or the element being re-hosted): R.place.res. */
  function hostAt(p) {
    R.place.res = null;
    const sc = p ? sceneOf() : null;
    if (!sc) return null;
    const fam = recipeOf(R.place.key), cat = fam ? categoryFor(fam) : null;
    R.place.res = resolveHost(sc, p, curMode(), { prefer: cat?.prefer, height: cat?.height || 0, rot: R.rehost ? 0 : R.place.rot });
    return R.place.res;
  }
  function pickHost(items) {
    const e = items[0].e, fam = recipeOf(e.family);
    const h = hostingOf(fam || {});
    R.rehost = { guids: items.map((i) => i.guid), mode: e.host?.mode || (h === 'level' ? 'face' : h) };   // a family not hosted yet starts from face (or its category's own mode)
    R.place.at = null; R.place.res = null;
    A.setTool('family');
    A.host.status(t('fam.host.pick.hint'));
  }
  function fillPlace() {
    const row = placeRow();
    if (!row) return;
    row.hidden = A.S.tool !== 'family';
    row.querySelector('[data-fam-fill]')?.setAttribute('aria-pressed', String(!!F.armed));
    showMode();   // made on the tool's first use, after model-ui.js hid the other rows
    // MW.750: favourites first; one that has just been copied in is now the project's family, with the same size chosen
    const rec = FUI.recordFor(R.place.key);
    if (rec) {
      let got = null;
      try { got = FAV.resolve(W(), rec, FUI.copyName); } catch (e) { got = null; }
      if (got?.inProject) {
        const size = FUI.recordSizes(rec).find((z) => z.guid === R.place.typeGuid)?.name;
        R.place.key = got.key;
        R.place.typeGuid = R.fams.find((f) => f.key === got.key)?.sizes.find((z) => z.name === size)?.guid || '';
      }
    }
    const list = FUI.favouritesFirst(W(), unhostedFamilies(W()), (r) => r.host !== 'wall' && r.category !== 'annotation_head');
    if (!list.some((f) => f.key === R.place.key)) R.place.key = list[0]?.key || '';
    const fam = row.querySelector('[data-fam-pfam]'), size = row.querySelector('[data-fam-psize]');
    fam.replaceChildren(...list.map((f) => el('option', { value: f.key, selected: f.key === R.place.key }, f.name)));
    const sizes = famOf(R.place.key)?.sizes.filter((z) => z.guid) || [];
    if (!sizes.some((z) => z.guid === R.place.typeGuid)) R.place.typeGuid = sizes[0]?.guid || '';
    size.replaceChildren(...(sizes.length ? [] : [el('option', { value: '' }, t('fam.size.default'))]), ...sizes.map((z) => el('option', { value: z.guid, selected: z.guid === R.place.typeGuid }, z.name)));
    PL.fillRow(row);   // MW.1657: a family placed by points takes several clicks
  }
  /** The outline the placed size will have on the plan: its solids' plan bounds, turned, at p. */
  function ghost(p, rotDeg = R.place.rot) {
    const fam = recipeOf(R.place.key);
    if (!fam) return [];
    const z = famOf(R.place.key)?.sizes.find((q) => q.guid === R.place.typeGuid);
    const ev = evaluateFamily(fam, z?.values || {}, {});
    if (!ev.ok) return [];
    const a = rotDeg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), out = [];
    for (const sol of ev.solids.values()) {
      if (!sol.visible) continue;
      const b = planBounds(sol);
      if (!b) continue;
      const pts = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([x, y]) => [p[0] + x * c - y * s, p[1] + x * s + y * c]);
      for (let i = 0; i < 4; i++) out.push([...pts[i], ...pts[(i + 1) % 4]]);
    }
    return out;
  }
  function placeAt(p) {
    const lv = A.level();
    if (!lv) return;
    const fam = recipeOf(R.place.key);
    if (!fam) return;
    const spec = { storey: lv.guid, x: p[0], y: p[1], rot: R.place.rot, hosting: { mode: curMode() } }, rec = FUI.recordFor(R.place.key);
    let got = null;
    if (rec) try { got = FAV.resolve(W(), rec, FUI.copyName); } catch (e) { got = null; }
    const size = famOf(R.place.key)?.sizes.find((z) => z.guid === R.place.typeGuid), key = R.place.key, typeGuid = R.place.typeGuid || null;
    const go = () => {
      const o = rec ? FAV.placeOp(rec, { ...spec, values: size?.values || {} }, FUI.copyName) : placeFamily({ ...spec, family: key, typeGuid });
      const why = run(o, { label: fam.name, verb: t('model.verb.placed') });
      if (why) A.host.status(why, true);
      else if (got?.clash) A.host.status(FUI.addedText(got), false, true);
    };
    if (!fam.script || (typeGuid && !rec)) return go();
    ensureBuilt(fam, size?.values || {}).then((r) => { if (r.ok) go(); else A.host.status(t(r.error.key, r.error.fill), true); });   // MW.968: built first
  }

  /** MW.1283: a grid of this family in a room: at the ceiling's height, else at the height its category mounts at; one undo step. */
  function armFill() {
    const fam = recipeOf(R.place.key);
    if (!fam || R.rehost) return;
    const key = R.place.key, typeGuid = R.place.typeGuid || null, rec = FUI.recordFor(key), size = famOf(key)?.sizes.find((z) => z.guid === R.place.typeGuid), rot = R.place.rot;
    F.arm({
      name: fam.name, mount: categoryFor(fam)?.height || 0,
      run(points, height, storey, ceilinged) {
        // under a ceiling the piece hangs on it (and follows it); with none it stands free at the height
        const hosting = ceilinged ? { mode: 'face', prefer: 'ceiling' } : { mode: 'free', height };
        const specs = points.map((p) => ({ storey, x: p[0], y: p[1], rot, hosting }));
        const place = () => run(rec ? FAV.placeManyOp(rec, specs.map((s) => ({ ...s, values: size?.values || {} })), FUI.copyName) : placeFamilies(specs.map((s) => ({ ...s, family: key, typeGuid }))), { label: fam.name, verb: t('model.verb.placed') });
        if (!fam.script || (typeGuid && !rec)) return place();
        ensureBuilt(fam, size?.values || {}).then((r) => { const why = r.ok ? place() : t(r.error.key, r.error.fill); if (why) A.host.status(why, true); });   // MW.968: built first
        return null;
      },
    });
    A.host.status(t('spaces.fill.pick'));
  }

  /** The parameters placed elements set themselves (instance parameters), as Properties rows: items = [{ guid, family, instance }]. */
  function instanceFields(items, kit, meta = null) {
    const fam = items.length ? recipeOf(items[0].family) : null;
    if (!fam || !items.every((i) => i.family === items[0].family)) return;
    const mats = materialList();
    for (const p of instanceParams(fam)) {
      const vals = items.map((i) => (i.instance || {})[p.key] ?? p.value), same = vals.every((v) => v === vals[0]);
      const ctl = valueControl({ p, value: same ? vals[0] : (isWordKind(p.kind) ? '' : NaN), L: kit.len || L, units: () => kit.units || A.units(), parseLen, t, materials: mats, attrs: { 'data-mp-inst': p.key }, onChange: (v) => {
        if (v === null) return;
        A.commit(setFamilyInstance(items.map((i) => i.guid), { [p.key]: v }), meta || kit.meta || { label: fam.name, verb: t('model.verb.changed') });
      } });
      kit.field(p.label || p.key, ctl);
    }
  }

  // ---------------------------------------------------------------------------------------------- hotspots in the plan
  /** The picked family element when exactly one is picked and its family has hotspots. */
  function hotspotElement() {
    const keys = A.selectedKeys();
    if (keys.length !== 1) return null;
    const e = R.elements.find((x) => x.id === keys[0] - A.kb());
    let fam = null;
    try { fam = e ? recipeOf(e.family) : null; } catch (x) { return null; }   // the model is being rebuilt
    return e && fam?.hotspots?.length ? { e, fam } : null;
  }
  /** Its hotspots in the plan: [{ id, axis, kind, p: [x, y], q: [x, y] | null }], at the dragged size when one is being dragged. */
  /** MW.968: a script family's hotspots are expressions of its inputs: placed without running the script (so they follow a drag). */
  function hotspotEval(fam, values) {
    if (!fam.script) return evaluateFamily(fam, values, evalCtx(W()));
    const env = sizeValues(fam, values);
    return { ok: true, hotspots: (fam.hotspots || []).map((x) => ({ ...x, p: x.at.map((s) => computeExpr(s, env).value) })).filter((x) => x.p.every(Number.isFinite)) };
  }
  /** Give elements a size by its values; a script family is built at them first (its own sealed run), and a refusal changes nothing. */
  async function commitValues(fam, guids, values, meta) {
    if (fam.script) {
      const r = await ensureBuilt(fam, values);
      if (!r.ok) { A.host.status(t(r.error.key, r.error.fill), true); A.buildScene(); return false; }
    }
    A.commit(resizeFamilyElements(guids, values), meta);
    return true;
  }
  /** MW.968: a script family's shape while a handle is dragged: one run at a time at the newest values; its outline is drawn over the plan. */
  async function previewDrag(fam) {
    const hot = R.hot;
    if (!hot || hot.running) return;
    hot.running = true;
    try {
      const values = hot.values, r = await ensureBuilt(fam, values);
      if (R.hot !== hot || !r.ok) return;
      const ev = evaluateFamily(fam, values, evalCtx(W()));
      if (ev.ok) { hot.boxes = [...ev.solids.values()].filter((s) => s.visible).map((s) => planBounds(s)).filter(Boolean); A.drawOverlay(); }
    } finally { hot.running = false; }
    if (R.hot === hot && hot.values && hot.ran !== hot.values) { hot.ran = hot.values; previewDrag(fam); }
  }
  function dragOutline(o, e) {
    const a = e.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), T = (x, y) => [e.x + x * c - y * s, e.y + x * s + y * c];
    for (const b of R.hot?.boxes || []) { const q = [T(b[0], b[1]), T(b[2], b[1]), T(b[2], b[3]), T(b[0], b[3])]; q.forEach((p, i) => o.lines.push([...p, ...q[(i + 1) % 4]])); }
  }
  function planHotspots(h) {
    const { e, fam } = h;
    const values = R.hot && R.hot.guid === e.guid && R.hot.values ? { ...R.hot.values, ...e.instance } : { ...e.values, ...e.instance };
    let ev;
    try { ev = hotspotEval(fam, values); } catch (x) { return []; }
    if (!ev.ok) return [];
    const a = e.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), T = (pt) => [e.x + pt[0] * c - pt[1] * s, e.y + pt[0] * s + pt[1] * c];
    return (ev.hotspots || []).filter((x) => x.axis !== 'z').map((x) => ({ id: x.id, name: x.name, axis: x.axis, kind: x.kind, p: T(x.p), q: x.q ? T(x.q) : null }));
  }
  // ---- 0.8 BIM-FAM-MORE: the same hotspots as grips in the 3D view (every axis, z too); dragging one resizes the family element like the plan grip does ----
  /** The hotspots of the picked element in model mm (the element's turn and level height applied): [{ id, axis, kind, at: [x, y, z] (grip), dir: [dx, dy, dz] (the axis), from: family value }]. */
  function hotspots3d(h, values) {
    const { e, fam } = h;
    let ev;
    try { ev = hotspotEval(fam, values); } catch (x) { return []; }
    if (!ev.ok) return [];
    const lv = (A.S.data?.levels || []).find((l) => l.id === e.storey), z0 = lv?.elevation || 0;
    const a = e.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), T = (pt) => [e.x + pt[0] * c - pt[1] * s, e.y + pt[0] * s + pt[1] * c, z0 + pt[2]];
    return (ev.hotspots || []).map((x) => {
      const m = x.q ? [(x.p[0] + x.q[0]) / 2, (x.p[1] + x.q[1]) / 2, (x.p[2] + x.q[2]) / 2] : x.p;
      return { id: x.id, name: x.name, axis: x.axis, kind: x.kind, at: T(m), dir: x.axis === 'x' ? [c, s, 0] : x.axis === 'y' ? [-s, c, 0] : [0, 0, 1], local: m };
    });
  }
  let g3 = null;   // { h, list, drag }
  function sync3d() {
    if (typeof A?.host?.grips3d !== 'function') return;
    if (PL.sync3d()) { g3 = null; return; }   // MW.1657
    const h = hotspotElement();
    if (!h || R.hot) { if (g3 && !R.hot) { g3 = null; A.host.grips3d(null); } return; }
    const list = hotspots3d(h, { ...h.e.values, ...h.e.instance });
    if (!list.length) { if (g3) { g3 = null; A.host.grips3d(null); } return; }
    g3 = { h, list, drag: null };
    const ok = A.host.grips3d(list.map((x) => ({ p: x.at, kind: x.kind === 'edge' ? 'edge' : 'corner' })), {
      start(i) { g3.drag = { i, values: null }; },
      move(i, ray) {
        const x = g3?.list[i];
        if (!x || !g3.drag) return;
        const w = [x.at[0] - ray.o[0], x.at[1] - ray.o[1], x.at[2] - ray.o[2]], b = dot(x.dir, ray.d), cc = dot(ray.d, ray.d), d = dot(x.dir, w), ee = dot(ray.d, w), den = cc - b * b;
        if (!(Math.abs(den) > 1e-9)) return;   // looking along the axis: no place to read
        const tt = (b * ee - cc * d) / den;
        const to = [x.local[0], x.local[1], x.local[2]];
        to['xyz'.indexOf(x.axis)] += tt;
        let r = { ok: false };
        try { r = dragHotspot(g3.h.fam, { ...g3.h.e.values, ...g3.h.e.instance }, x.id, to, evalCtx(W())); } catch (err) { /* rebuilding */ }
        if (r.ok) { g3.drag.values = r.values; g3.drag.moved = x.axis; }
      },
      end() {
        const dr = g3?.drag, hh = g3?.h;
        if (!dr?.values || !hh) return;
        commitValues(hh.fam, [hh.e.guid], dr.values, { label: hh.fam.name, verb: t('model.verb.changed') });
      },
    });
    if (!ok) g3 = null;
  }
  const nearSeg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, k = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; return Math.hypot(p[0] - (a[0] + k * dx), p[1] - (a[1] + k * dy)); };

  // ---------------------------------------------------------------------------------------------- picked family elements
  function pick(key) {
    const id = key - A.kb(), e = R.elements.find((x) => x.id === id);
    if (!e) return null;
    return { kind: 'family', guid: e.guid, id, label: famOf(e.family)?.name || e.family, e };
  }
  function props(items, kit) {
    const els = items.map((i) => i.e), fam0 = els[0].family;
    const same = els.every((e) => e.family === fam0), f = famOf(fam0);
    const title = items.length > 1 ? t('model.elements', { n: items.length }) : (f?.name || fam0);
    const meta = { label: title, verb: t('model.verb.changed'), select: kit.keys };
    if (same && f) {
      const sz = f.sizes.filter((z) => z.guid), one = els.every((e) => e.typeId === els[0].typeId);
      const opts = sz.map((z) => [z.guid, z.name]);
      if (!one) opts.unshift(['', t('fam.size.pick')]);
      kit.field(t('fam.size'), kit.select(opts, one ? (sz.find((z) => z.typeId === els[0].typeId)?.guid || '') : '', 'data-mp-famsize', (v) => { if (v) A.commit(setFamilySize(els.map((e) => e.guid), v), meta); }));
    }
    if (items.length === 1) {
      const e = els[0];
      kit.field('X', kit.lenInput(e.x, 'data-mp-famx', (mm) => A.commit(moveFamilyElement(e.guid, { x: mm }), meta), { any: true }));
      kit.field('Y', kit.lenInput(e.y, 'data-mp-famy', (mm) => A.commit(moveFamilyElement(e.guid, { y: mm }), meta), { any: true }));
      const r = el('input', { type: 'text', className: 'bc-input bc-num', value: String(Math.round(e.rot * 100) / 100), 'data-mp-famrot': '', size: 6 });
      r.addEventListener('change', () => { const v = Number(r.value.replace(',', '.')); if (Number.isFinite(v)) A.commit(moveFamilyElement(e.guid, { rot: v }), meta); else r.value = String(e.rot); });
      kit.field(t('fam.turn.deg'), r);
      if (e.points) PL.props(e, kit, meta);   // MW.1657: placed by points: never hosted
      else {
      // DC.123: what it is hosted on, and Pick new host
      const hk = e.host?.kind;
      kit.field(t('fam.host'), el('span', { 'data-mp-famhost': hk || '' }, hk ? t('fam.host.attached', { what: t('fam.host.what.' + hk) }) : t('fam.host.notattached')));
      kit.field('', kit.button(t('fam.host.pick'), 'data-mp-famrehost', () => pickHost(items)));
      }
    }
    // MW.1536: a sketch whose relations cannot be followed at this element's values says which; the element keeps its shape
    const sketched = same ? recipeOf(fam0) : null;
    if (sketched?.solids?.some((x) => x.cons?.length)) {
      const bad = new Set();
      for (const e of els) {
        const size = f?.sizes.find((z) => z.typeId === e.typeId);
        const ev = evaluateFamily(sketched, { ...(size?.values || {}), ...(e.values || {}) });
        if (ev.ok) for (const n of ev.notes || []) if (n.key === 'fam.sk.failed') bad.add(t(n.key, n.fill));
      }
      for (const line of bad) kit.field('', el('p', { className: 'bc-input-err', role: 'alert', 'data-mp-famsketch': '' }, line));
    }
    // MW.968: a script family's declared values, per element (each set of values is its own size, so only what is changed is built again)
    const scripted = same ? recipeOf(fam0) : null;
    if (scripted?.script && els.every((e) => e.typeId === els[0].typeId)) for (const p of sizeParams(scripted)) {
      const ctl = valueControl({ p, value: els[0].values[p.key] ?? p.value, L: kit.len || L, units: () => kit.units || A.units(), parseLen, t, materials: [], attrs: { 'data-mp-script': p.key }, onChange: (v) => {
        if (v !== null) commitValues(scripted, els.map((e) => e.guid), { ...els[0].values, [p.key]: v }, meta);
      } });
      kit.field(p.label || p.key, ctl);
    }
    if (same) instanceFields(els, kit, meta);   // 0.7 BIM-FAM-MORE (7): the parameters each element sets itself
    if (same) kit.field(t('fam.family'), kit.button(t('fam.open'), 'data-mp-famopen', () => openFamily(fam0)));
    return { title };
  }

  // MW.1657: families placed by several points (family-points-ui.js)
  const PL = mountPointPlacing({ get A() { return A; }, t: (...a) => A.t(...a), L: (mm) => L(mm), R, recipeOf: (k) => recipeOf(k), run: (o, meta) => run(o, meta),
    favouriteOp: (spec, key) => { const rec = FUI.recordFor(key); if (!rec) return null; const size = FUI.recordSizes(rec).find((z) => z.guid === R.place.typeGuid); return FAV.placeOp(rec, { ...spec, values: size?.values || {} }, FUI.copyName); } });
  A = modelUi.extend({
    tools: ['family'],
    hint: () => 'fam.hint.place.host',
    typed: () => false,
    classes: new RegExp('^Ifc(' + ['Furniture', 'FurnishingElement', 'BuildingElementProxy', 'SanitaryTerminal', 'LightFixture', 'FlowTerminal', ...categoryClasses().map((c) => c.slice(3))].filter((v, i, a) => a.indexOf(v) === i).join('|') + ')$'),   // DC.123: and the categories' classes
    move(p) { if (PL.isOn()) { PL.hover(p); return; } if (A.S.tool === 'family') { R.place.at = p; hostAt(p); showMode(); } },
    click(p) {
      if (A.S.tool !== 'family') return;
      if (F.click(A, p)) return;   // MW.1283
      if (PL.isOn()) { PL.click(p); return; }   // MW.1657
      if (R.rehost) {   // DC.123: Pick new host: the click names the surface; the element goes onto it
        const r = R.rehost, fam0 = R.elements.find((x) => x.guid === r.guids[0]), cat = fam0 ? categoryFor(recipeOf(fam0.family) || {}) : null;
        R.rehost = null;
        const why = run(rehostFamilyElements(r.guids, { mode: r.mode, at: p, prefer: cat?.prefer, height: r.mode === 'vertical' ? (cat?.height || 1200) : null }), { label: t('fam.host.pick'), verb: t('model.verb.changed') });
        A.setTool('select');
        if (why) A.host.status(why, true);
        return;
      }
      placeAt(p);
    },
    key(e, low) {
      if (A.S.tool !== 'family' || e.ctrlKey || e.metaKey) return false;
      if (PL.isOn()) return PL.key(e, low);   // MW.1657
      if (low === 'r' && !R.rehost) { R.place.rot = (R.place.rot + 90) % 360; hostAt(R.place.at); A.drawOverlay(); return true; }
      if (low === 'h') { cycleMode(); return true; }   // DC.123: the one key that cycles how the family is hosted
      return false;
    },
    escape() { PL.reset(); if (F.armed) { F.close(); return true; } if (R.rehost) { R.rehost = null; return false; } return false; },
    toolChanged(name) { PL.toolChanged(name); if (name !== 'family') F.close(); R.place.at = null; R.place.res = null; if (name !== 'family') R.rehost = null; if (name === 'family') fillPlace(); },
    overlay(o) {
      if (A.S.tool === 'family' && F.armed) { F.overlay(o); return; }
      PL.overlay(o);   // MW.1657
      if (PL.isOn()) return;
      if (A.S.tool === 'family' && R.place.at) {
        const r = R.place.res, at = r ? [r.x, r.y] : R.place.at;
        if (!R.rehost) o.lines.push(...ghost(at, r && r.kind === 'wall' ? r.rot : R.place.rot));   // DC.123: on a wall face the ghost turns to it
        o.snap = { p: at, kind: 'free' };
      }
      const h = A.S.tool === 'select' ? hotspotElement() : null;
      if (h && R.hot?.boxes) dragOutline(o, h.e);
      if (h) for (const x of planHotspots(h)) { if (x.q) o.lines.push([x.p[0], x.p[1], x.q[0], x.q[1]]); (o.points ||= []).push(x.q ? [(x.p[0] + x.q[0]) / 2, (x.p[1] + x.q[1]) / 2] : x.p); }   // grips: a point, an edge's middle
    },
    down(p) {
      if (PL.down(p)) return true;   // MW.1657: a point's grip
      const h = A.S.tool === 'select' ? hotspotElement() : null;
      if (!h || !A.pv()) return false;
      const tol = A.pv().pxToMm(10);
      const x = planHotspots(h).find((q) => (q.q ? nearSeg(p, q.p, q.q) : Math.hypot(p[0] - q.p[0], p[1] - q.p[1])) <= tol);
      if (!x) return false;
      R.hot = { guid: h.e.guid, id: x.id, el: h.e, fam: h.fam, values: null };
      return true;
    },
    drag(p) {
      if (PL.drag(p)) return;
      if (!R.hot) return;
      const { el: e, fam } = R.hot, a = -e.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      const dx = p[0] - e.x, dy = p[1] - e.y, to = [dx * c - dy * s, dx * s + dy * c, 0];   // the pointer in the family's own axes
      let r = { ok: false };
      try { r = dragHotspot(fam, { ...e.values, ...e.instance }, R.hot.id, to, evalCtx(W())); } catch (x) { /* rebuilding */ }
      if (r.ok) { R.hot.values = r.values; if (fam.script) previewDrag(fam); }
      A.drawOverlay(); A.buildScene();
    },
    up(p, e0, { moved, cancel }) {
      if (PL.up(p, moved, cancel)) return;
      const h = R.hot; R.hot = null;
      if (!h || !moved || cancel || !h.values) { A.buildScene(); return; }
      commitValues(h.fam, [h.guid], h.values, { label: h.fam.name, verb: t('model.verb.changed') });
    },
    refresh() { read(); R.scene = null; if (A.S.tool === 'family') fillPlace(); R.dlg?.redraw(); g3 = null; sync3d(); },
    // 0.7 BIM-FAM-MORE (2): a family with a 2D symbol is drawn from it in the plan (the cut of its solids is skipped for it)
    ownKeys(set, k) { for (const e of R.elements) if (symbolFamily(e) || hiddenInPlan(e)) set.add(k + e.id); },   // DC.123: a category whose default plan visibility is hidden is not drawn
    scene(scene) {
      const k = A.kb(), cutZ = scene.cutZ ?? 1200;
      for (const e of R.elements) {
        const fam = symbolFamily(e);
        if (!fam || e.storey !== A.S.level || hiddenInPlan(e)) continue;
        const ev = evaluateFamily(fam, { ...e.values, ...e.instance }, { detail: detailForScale(R.detail, scene.scale), resolve: (k) => recipeOf(k) });
        if (!ev.ok || !ev.symbol?.length) continue;
        scene.symbols.push(...symbolScene(ev.symbol, e, cutZ, k + e.id, (ring, pattern) => { try { return hatchSegments(ring, [], pattern, 1); } catch (x) { return []; } }));
      }
    },
    browserGroups,
    pick, props, instanceFields,
    remove(items) { return removeFamilyElements(items.map((i) => i.guid)); },
    openFamily,
  });
  // MW.750: a star changes what the lists show
  const relist = () => { if (A.ed()) A.refresh(); else R.dlg?.redraw(); };
  FAV.onChange(relist);
  FAV.load().then((all) => { if (all.length) relist(); }).catch(() => { /* read again when a list is opened */ });
  for (const b of A.root.querySelectorAll('[data-fam-list]')) b.addEventListener('click', () => { b.closest('details')?.removeAttribute('open'); if (!A.ed()) { A.host.status(t('model.needs.ifc')); return; } openList(); });
  const api = { openLibrary, sync3d, grips3d: () => g3 && { n: g3.list.length, ids: g3.list.map((x) => x.id) }, openFamily, editFamily, openNew, openList, openFile, startPlace, saveFile, saveIfc, read, points: PL, view3d: () => A.host.view3d?.() };   // points, view3d: MW.1657, for tests
  if (typeof window !== 'undefined') window.bimcraftFamilies = { state: R, api };   // for tests
  return api;
}
