/* SPDX-License-Identifier: Apache-2.0 */
/**
 * new-building-ui.js: bimcraft.js's 7 bindings for this topic, moved out of init() unchanged (0.11 PERF.71 round two, perf-finish-11 bimcraft; no behaviour change).
 * mountNewBuilding(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { getDisplayUnits, setDisplayUnits, offeredUnits, isMetric, readLen } from './model-units.js';
import { startFor, policyMark, startBlock, startSheet, startForUnits, unitsLocked } from './new-defaults-ui.js';
import { el, num } from './ui-util.js';
import { t } from './i18n.js';
import { getHost } from "./host.js";   // openHost: host.recent.refused
import { stackLevels, levelsProblem, newBuilding } from './new-model.js';
import { bundleFiles } from './model-picture.js';
import { ModelWriter } from './model-write.js';
import { withPictures } from './autosave-pictures.js';
import { ifcJournal } from "./history/ifc-journal.js";
import { recentFolders, reopenFolder, forgetFolder } from './folder-pick.js';
import { generateBuilding } from './building-from-numbers.js';
import { newBuildingOp, describeBuildings, uniqueBuildingName, refusal, suggestOffset } from './building-add.js';   // 0.12 FX.573: a second building in the open model
import { fmtLen, parseLen } from './model-units.js';
import { numbersBlock } from './building-from-numbers-ui.js';   // MW.966: a whole building from a few numbers
import { methods as buildingMethods } from './wizard-hook.js';   // 0.12 DOME.13: building methods an add-on offers (wizard-hook.js)

/** MW.1780: the level height: a bare number is mm (metric) or feet; a typed unit or a sum is read. NaN when it is not a length. */
const typed = (text, metric) => { const r = readLen(text, metric ? 'mm' : 'ftdec'); return r.ok ? r.mm : NaN; };

export function mountNewBuilding(ctx) {
  const { ST, ui, status, guard, open, openFolder, renderChanges, root } = ctx;

  // ---- New building (0.5 part 3, BM.2 start; owner 2026-10-14) ----
  // A blank IFC4 model (project, site, building, levels; new-model.js) opened like any file: items can be placed from the
  // Library, and Save as IFC writes it under its own name. Walls, doors and windows are track BM's next items.
  // 0.7 SU.751: the level height starts in the units the person already chose (Units menu), else by the browser's language
  const metricNow = () => { const u = getDisplayUnits(); return ['mm', 'cm', 'm'].includes(u) || (!['ftin', 'ftdec', 'in'].includes(u) && !/^en-(US|LR|MM)$/i.test(navigator.language || 'en-US')); };
  /** 0.12 FX.573: what the open model holds (a model open = New building can add to it). */
  const openModel = () => {
    const ed = ST.mode === 'ifc' ? ST.editor : null;
    if (!ed) return null;
    try {
      const w = new ModelWriter(ed.W, ed.api, ed.mid);
      const list = describeBuildings(w, ST.model, [...ed.api.GetCoordinationMatrix(ed.mid)]);
      const fp = new Map(list.filter((b) => b.hull && b.hull.length >= 3).map((b) => [b.guid, { name: b.name, hull: b.hull }]));
      return { list, fp, names: list.map((b) => b.name), at: suggestOffset(fp, { count: list.length }) };
    } catch (e) { return null; }
  };
  /**
   * 0.12 FX.573: the new building goes INTO the open model: one IfcBuilding under the same site with its own levels (building-add.js), ONE undo step.
   * A building method (the Dome generator) then starts on the new building's lowest level, told where (`at`) and which levels are its own.
   */
  async function addToModel(result, metric) {
    const draw = ST.modelUi && typeof ST.modelUi.extend === 'function' ? ST.modelUi.extend({ tools: [] }) : null;
    // MW.966: from numbers, the building, its levels, walls, floors and roof are ONE step
    const run = result.gen ? generateBuilding({ ...result.gen, at: result.at, building: { name: result.name, levels: result.levels.map((l) => ({ name: l.name, elevation: l.elevation })) } }) : newBuildingOp({ name: result.name, levels: result.levels.map((l) => ({ name: l.name, elevation: l.elevation, height: l.height })), at: result.at, content: !!result.method });
    const meta = { label: t('new.add.label', { name: result.name }), verb: t('model.verb.added') };
    const settle = async () => { const t0 = Date.now(); while (draw && (draw.S.busy || draw.S.reloading || draw.S.queue?.length) && Date.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 50)); };
    if (draw) { await settle(); draw.commit(run, meta); await settle(); }
    else { ST.editor.modelChange(run, meta); renderChanges(); }
    const made = result.gen ? run.result()?.building : run.result();
    if (!made) return;   // the change was refused (its words are on the status line)
    renderChanges();
    ST.modelUi?.show(true);
    const where = result.method ? '' : ' ' + t('new.add.at', { x: fmtLen(result.at[0], getDisplayUnits()), y: fmtLen(result.at[1], getDisplayUnits()) });
    status(t('new.add.done', { name: made.name, n: made.storeys.length, count: made.storeys.length }) + where);
    if (result.method) {
      const m = buildingMethods().find((x) => x.id === result.method);
      try { if (m) await m.start({ name: made.name, metric, units: getDisplayUnits(), levels: made.storeys.map((l) => ({ name: l.name, guid: l.guid, elevation: l.elevation })), at: result.at, added: true, building: made.guid, status: (text) => status(String(text)) }); }
      catch (e) { status(t('new.method.failed', { name: m ? m.name : result.method, why: String((e && e.message) || e) }), true); }
    }
  }
  /** MW.966: walls, floors and roof of a building from numbers, ONE undo step, on the open model. */
  async function generate(spec, name) {
    const draw = ST.modelUi && typeof ST.modelUi.extend === 'function' ? ST.modelUi.extend({ tools: [] }) : null;
    const run = generateBuilding(spec), meta = { label: t('gen.label', { name }), verb: t('model.verb.added') };
    const settle = async () => { const t0 = Date.now(); while (draw && (draw.S.busy || draw.S.reloading || draw.S.queue?.length) && Date.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 50)); };
    await new Promise((r) => setTimeout(r, 0));   // what a new project starts with (its view schemes) goes in first: no step of its own, so one Undo takes back the building
    if (draw) { await settle(); draw.commit(run, meta); await settle(); }
    else { ST.editor.modelChange(run, meta); }
    renderChanges();
    const made = run.result();
    if (made) status(t('gen.done', { name, walls: made.walls.length, floors: made.floors.length }));
  }
  async function askNewBuilding() {
    const model = openModel();   // 0.12 FX.573: with a model open the choice is "Add to this model" (the default) or "Start a new file"; the unsaved-work question waits for the second
    // 0.10 DP.1: what the person's Default Policies set (levels, height, names, wall type, sheet, tool, units); with none set `start` is new-defaults.js as before
    const start0 = startFor({ metricOwn: metricNow(), unitsNow: getDisplayUnits() });
    const metricDefault = start0.metric;
    // 0.13 sg-2462: the unit of the new file is a choice in the dialog (default: the policy's, else the one in use); `start` follows it (sheet, level height)
    const lock = unitsLocked();
    let unitSel = start0.units || getDisplayUnits();
    let start = startForUnits(start0, unitSel);
    let heightTouched = false;
    let adding = !!model;   // 0.12 FX.573: true = the new building is added to the open model
    const field = (label, input, hint, mark) => el('label', { className: 'bc-new-field' }, el('span', {}, label), input, hint ? el('span', { className: 'bc-sub' }, hint) : null, mark || null);
    const defaultName = (add) => (add && model ? uniqueBuildingName(model.names, t('new.default.name')) : t('new.default.name'));
    const name = el('input', { type: 'text', className: 'field-cc', value: defaultName(!!model), maxLength: 120, required: true, 'data-new-name': '' });
    let nameTouched = false;
    name.addEventListener('input', () => { nameTouched = true; });
    const count = el('input', { type: 'number', className: 'field-cc', value: String(start.levels), min: '1', max: '200', step: '1', required: true, 'data-new-levels': '' });
    const height = el('input', { type: 'text', className: 'field-cc', value: start.heightText, required: true, 'data-new-height': '' });   // i18n-ignore: a length
    height.addEventListener('input', () => { heightTouched = true; });
    const err = el('p', { className: 'bc-new-err', role: 'alert' });
    // 0.9 D8.12-D: start from a blank building or one of your templates (template-ui.js); a template brings its own levels
    const levelFields = [field(t('new.levels'), count, null, policyMark(el, start, 'levels') || policyMark(el, start, 'levelName')), field(t('new.height'), height, t('new.height.hint'), policyMark(el, start, 'height'))];
    // 0.10 BK.74: what it starts with, said before Create: the units, the Wall tool's type (a list to change it), the first sheet
    const starts = startBlock({ el, t, metric: metricDefault, units: unitSel, wallKey: ST.modelUi?.wallDefault?.(), start: start0 });
    // 0.13 sg-2462: the Units control (new file only): the units Settings > General > Units offers, metric and imperial grouped; a policy on bimcraft.units fixes it
    const unitOpt = (u) => el('option', { value: u, selected: u === unitSel }, t('model.units.' + u));
    const pickable = offeredUnits(unitSel);
    const unitPick = el('select', { className: 'select-cc', 'data-new-unitpick': '', disabled: !!lock },
      ...[['new.units.metric', pickable.filter((u) => isMetric(u))], ['new.units.imperial', pickable.filter((u) => !isMetric(u))]].filter(([, l]) => l.length).map(([k, l]) => el('optgroup', { label: t(k) }, ...l.map(unitOpt))));
    unitPick.value = unitSel;
    const unitsRow = field(t('new.units'), unitPick, t('new.units.hint'), lock ? policyMark(el, start0, 'units') : null);
    unitsRow.setAttribute('data-new-unitsrow', '');
    unitPick.addEventListener('change', () => {
      unitSel = unitPick.value; start = startForUnits(start0, unitSel);
      if (!heightTouched && !start.from.height) height.value = start.heightText;   // a height the person typed, or a policy set, stays
      starts.update(unitSel, start);
      numbers.units(unitSel);
    });
    const numbers = numbersBlock({ units: unitSel });   // MW.966
    const from = await ctx.templates.startField((on) => { for (const f of levelFields) { f.hidden = on; f.style.display = on ? 'none' : ''; } numbers.show(!on); starts.show(!on); }, (bad) => { const b = document.querySelector('dialog.bc-new [data-new-ok]'); if (b) b.disabled = !!bad; });   // MW.303: a template that does not read keeps Create off
    // 0.12 DOME.13: a "Building method" row, only when an add-on provides one (api.wizard.provide); with none the dialog is exactly what it was. Choosing a method hides the level boxes and the
    // template row (the method makes the levels) and makes a one-level building that the method then starts on.
    const provided = buildingMethods();
    let methodId = '';
    const applyMethod = () => { const on = !!methodId, tpl = !on && !!from.choice(); for (const f of levelFields) { f.hidden = on || tpl; f.style.display = on || tpl ? 'none' : ''; } unitsRow.hidden = adding; unitsRow.style.display = adding ? 'none' : ''; const noTpl = on || adding; numbers.show(!on && !tpl); from.block(noTpl); from.row.hidden = noTpl; from.row.style.display = noTpl ? 'none' : ''; starts.show(!tpl && !adding); const okBtn = methodRow?.closest('dialog')?.querySelector('[data-new-ok]'); if (okBtn) okBtn.textContent = t(provided.some((m) => m.id === methodId && m.next) ? 'new.next' : 'new.create'); };
    const methodRow = provided.length ? el('fieldset', { className: 'bc-new-methods', 'data-new-methods': '' }, el('legend', {}, t('new.method')),
      ...[{ id: '', name: t('new.method.conventional'), summary: t('new.method.conventional.sum'), addon: '' }, ...provided].map((m) => el('label', { className: 'bc-new-method', 'data-new-method': m.id || 'conventional' },
        el('input', { type: 'radio', name: 'bc-new-method', value: m.id, checked: m.id === '', onClick: () => { methodId = m.id; applyMethod(); } }),
        el('span', {}, el('b', {}, ' ' + m.name), m.picture ? el('img', { src: m.picture, alt: '', className: 'bc-new-method-pic' }) : null,
          el('span', { className: 'bc-sub', style: 'display:block' }, m.summary + (m.addon ? ' ' + t('new.method.by', { addon: m.addon }) : '')))))) : null;
    // 0.12 FX.573: where the building goes, and (when it is added) where on the site. The start is east of everything drawn, a gap clear (ours, not from a standard); the boxes can be typed over.
    const lenUnits = () => getDisplayUnits();
    const posX = el('input', { type: 'text', className: 'field-cc', value: model ? fmtLen(model.at[0], lenUnits()) : '0', 'data-new-x': '', 'aria-label': t('new.add.x') });   // i18n-ignore: a length
    const posY = el('input', { type: 'text', className: 'field-cc', value: model ? fmtLen(model.at[1], lenUnits()) : '0', 'data-new-y': '', 'aria-label': t('new.add.y') });   // i18n-ignore: a length
    const posRow = el('div', { className: 'bc-new-pos', 'data-new-pos': '' }, field(t('new.add.x'), posX), field(t('new.add.y'), posY), el('p', { className: 'bc-sub' }, t('new.add.pos.hint')));
    const whereRow = model ? el('fieldset', { className: 'bc-new-where', 'data-new-where': '' }, el('legend', {}, t('new.where')),
      ...[['add', t('new.where.add', { n: model.list.length }), t('new.where.add.sum')], ['file', t('new.where.file'), t('new.where.file.sum')]].map(([id, label, sum]) => el('label', { className: 'bc-new-method', 'data-new-where-opt': id },
        el('input', { type: 'radio', name: 'bc-new-where', value: id, checked: id === 'add', onClick: () => { adding = id === 'add'; applyWhere(); } }),
        el('span', {}, el('b', {}, ' ' + label), el('span', { className: 'bc-sub', style: 'display:block' }, sum))))) : null;
    // adding: no template (a template is a whole file), the level boxes are always shown, and what a NEW file starts with (units, sheet) is not said: the model has its own
    const applyWhere = () => {
      posRow.hidden = !adding; posRow.style.display = adding ? '' : 'none';
      unitsRow.hidden = adding; unitsRow.style.display = adding ? 'none' : '';
      if (!nameTouched) name.value = defaultName(adding);
      if (adding) { for (const f of levelFields) { f.hidden = !!methodId; f.style.display = methodId ? 'none' : ''; } from.row.hidden = true; from.row.style.display = 'none'; from.block(true); starts.show(false); numbers.show(!methodId); }
      else applyMethod();
    };
    if (model) applyWhere();   // the dialog opens in "Add to this model": no template row, no new-file block
    const result = await new Promise((done) => {
      const dlg = el('dialog', { className: 'bc-dialog bc-new', 'aria-labelledby': 'bc-new-h' },
        el('form', { method: 'dialog', noValidate: true },
          el('h2', { className: 'bc-h', id: 'bc-new-h' }, t('new.title')),
          el('p', {}, t('new.lede')),
          whereRow,
          field(t('new.name'), name),
          model ? posRow : null,
          methodRow,
          from.row,
          from.pane,
          unitsRow,
          ...levelFields,
          numbers.row,
          ...starts.rows,
          err,
          el('p', { className: 'bc-lib-actions' },
            el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok', 'data-new-ok': '' }, t('new.create')),
            el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel', formNoValidate: true }, t('dialog.cancel')))));
      const where = () => {
        if (!model || !adding) return { adding: false };
        const x = parseLen(posX.value, lenUnits()), y = parseLen(posY.value, lenUnits());
        if (!Number.isFinite(x) || !Number.isFinite(y)) return { adding: true, bad: 'new.err.pos' };
        if (model.names.some((n) => n.trim().toLowerCase() === name.value.trim().toLowerCase())) return { adding: true, bad: 'new.err.dupname', fill: { name: name.value.trim() } };
        // a plain building has no outline yet, so it is its start point that must not be inside another building; a method's own shape is checked when it places (the Dome generator does)
        const hit = refusal(model.fp, { points: [[x, y]] });
        if (hit) { const s = suggestOffset(model.fp, { count: model.list.length }); return { adding: true, bad: 'new.err.inside', fill: { building: hit.building || t('new.add.another'), x: fmtLen(s[0], lenUnits()), y: fmtLen(s[1], lenUnits()) } }; }
        return { adding: true, at: [x, y] };
      };
      const read = () => {
        const r = read0();
        if (r.bad) return r;   // a missing name or a level problem is said first
        const wh = where();
        return wh.bad ? { ...r, bad: wh.bad, fill: wh.fill } : { ...r, adding: wh.adding, at: wh.at };
      };
      const read0 = () => {
        const choice = methodId || adding ? null : from.choice();
        const metricSel = isMetric(unitSel);   // the height's plain numbers are in the chosen system
        if (methodId) { const h1 = start.from.height && height.value === start.heightText ? start.height : typed(height.value, metricSel), lv = stackLevels(1, h1, (i) => (start.levelName ? start.levelName(i) : t('new.level', { n: i + 1 }))); return { bad: !name.value.trim() ? 'new.err.name' : levelsProblem(lv), levels: lv, name: name.value.trim(), wallType: starts.wallType(), method: methodId, units: unitSel, metric: metricSel }; }
        if (choice) return { bad: !name.value.trim() ? 'new.err.name' : choice.missing ? 'new.from.pick' : null, levels: [], name: name.value.trim(), choice, wallType: starts.wallType(), units: unitSel, metric: metricSel };
        const n = Number(count.value), whole = Number.isInteger(n), h = start.from.height && height.value === start.heightText ? start.height : typed(height.value, metricSel);   // an untouched policy height is used exactly (no trip through text)
        const levels = whole && n >= 1 ? stackLevels(n, h, (i) => (start.levelName ? start.levelName(i) : t('new.level', { n: i + 1 }))) : [];
        const bad = !name.value.trim() ? 'new.err.name' : whole ? levelsProblem(levels) : 'new.err.levels.whole';
        const gen = bad ? null : numbers.read({ floors: n, floorHeight: h, wallType: starts.wallType() });   // MW.966: null = empty levels, as before
        return { bad: bad || gen?.bad || '', levels, name: name.value.trim(), wallType: starts.wallType(), units: unitSel, metric: metricSel, gen: gen?.spec || null };
      };
      dlg.querySelector('form').addEventListener('submit', (e) => {
        if (e.submitter?.value !== 'ok') return;
        const r = read();
        if (r.bad) { e.preventDefault(); err.textContent = t(r.bad, r.fill || {}); return; }
        dlg.result = r;
      });
      dlg.addEventListener('close', () => { dlg.remove(); done(dlg.returnValue === 'ok' ? dlg.result : null); });
      document.body.append(dlg);
      dlg.showModal();
      name.select();
    });
    if (!result) return;
    if (result.adding) { await addToModel(result, metricDefault); return; }
    if (await ctx.keepEdits()) return;   // 0.12 FX.573: a NEW file replaces the open one: the unsaved-work question is asked here, after the choice, and only for this choice
    ST.modelUi?.setWallDefault?.(result.wallType);   // the Wall tool starts on the type the dialog showed
    // 0.10 DP.1 + 0.13 sg-2462: the unit the dialog showed (the policy's, or the one picked) becomes the display unit: toolbar select and stored
    { const us = root.querySelector('[data-model-units]'); if (us && us.value !== result.units && [...us.options].some((o) => o.value === result.units)) { us.value = result.units; us.dispatchEvent(new Event('change')); } if (getDisplayUnits() !== result.units) setDisplayUnits(result.units); }
    const fileName = result.name.replace(/[\\/:*?"<>|]+/g, '-') + '.ifc';   // i18n-ignore: a file name
    if (result.choice) {   // 0.9 D8.12-D
      const made = await ctx.templates.build(result.choice, result.name);
      if (!made) { status(t('new.from.gone'), true); return; }
      const f = new File([made.bytes], fileName, { type: 'application/x-step' });
      await ctx.openIfc(made.bytes, f, null);
      ST.editor.isNew = true;
      window.dispatchEvent(new CustomEvent('cc-doc-new'));   // DI.1: the shell starts the drawing's details today
      ST.bimShell?.started();
      renderChanges();
      status(t('new.from.done', { name: result.name, from: made.from || '' }) + (made.style ? ' ' + t('new.from.style') : ''));
      ST.modelUi?.show(true);
      if (ST.workspace?.active) ST.workspace.activatePlanWhenReady();   // owner 2026-12-04: as a blank new building, open on the floor plan
      return;
    }
    const text = newBuilding({ name: result.name, siteName: t('new.site'), levels: result.levels, fileName, version: document.querySelector('[data-bimcraft]')?.dataset.version || '',
      sheet: startSheet(start, { titleOf: (level) => t('res.sh.plan', { level }), levelName: result.levels.slice().sort((a, b) => a.elevation - b.elevation)[0].name }) });   // 0.10 BK.74: sheet A-101 with the lowest level's plan; DP.1: or what the sheet policies say, or none
    const data = new TextEncoder().encode(text);
    await ctx.openIfc(data, new File([data], fileName, { type: 'application/x-step' }), null);
    ST.editor.isNew = true;   // unsaved until Save as IFC writes it (keepEdits, autosave and Save treat it like edits)
    window.dispatchEvent(new CustomEvent('cc-doc-new'));   // DI.1: the shell starts the drawing's details today (created = today, author = the signed-in name)
    ST.bimShell?.started();
    renderChanges();
    status(t('new.done', { name: result.name, n: result.levels.length }));
    ST.modelUi?.show(true);   // a new building opens with its plan, ready to draw
    if (ST.workspace?.active) ST.workspace.activatePlanWhenReady();   // owner 2026-12-04: the ribbon layouts open a file on its 3D view; a NEW building opens on its lowest floor plan, ready for walls
    try { if (ST.annoUi?.startFromOffice()) status(t('new.done', { name: result.name, n: result.levels.length })); } catch (e) { /* the building keeps BimCraft's own sizes */ }   // 0.10 BK.10: the office's paper heights (Default Policies), when set
    if (result.gen) await generate(result.gen, result.name);   // MW.966
    if (start.tool === 'wall') ST.modelUi?.useTool?.('wall');   // 0.10 DP.1: the "tool after Create" policy (not set: Select, as before)
    if (result.method) {   // 0.12 DOME.13: the building method an add-on offered takes over from here (it makes the other levels, opens its own tab, places its parts)
      const m = buildingMethods().find((x) => x.id === result.method);
      try { if (m) await m.start({ name: result.name, metric: result.metric, units: result.units, levels: result.levels.map((l) => ({ name: l.name, elevation: l.elevation })), status: (text) => status(String(text)) }); }
      catch (e) { status(t('new.method.failed', { name: m ? m.name : result.method, why: String((e && e.message) || e) }), true); }
    }
  }

  const openHost = async (hf) => {
    if (!hf) return;
    // Owner 2026-11-28: a file this app could not open leaves Recent files (host.recent.refused): a file the host cannot read, or open() refusing it (it throws)
    const refused = async () => { try { await getHost({ app: 'bimcraft' }).recent.refused(hf); } catch { /* the list stays */ } };
    let blob;
    try { blob = await hf.file(); } catch (err) { await refused(); throw err; }
    try { await open(typeof File !== 'undefined' && blob instanceof File ? blob : new File([blob], hf.name, { lastModified: hf.lastModified || Date.now() }), null); }
    catch (err) { await refused(); throw err; }
    // MW.670: the model keeps the file it came from, for its picture on the start screen (a browser save writes a new file)
    const own = ctx.cur?.();
    if (own && own.name === hf.name && (hf.handle || hf.path)) own.hostFile = hf;
  };

  /** 0.11 PERF.24: the copy is the opened IFC's bytes + the edit map once, then only the lines that changed (history/ifc-journal.js).
   *  perf-finish-11: a model with pictures no longer falls back to the whole IFC: the picture lines are journaled as any edit and their bytes
   *  (picture-store.js, by Location) ride beside the copy as files, a picture again only when it changed (autosave-pictures.js). */
  const modelOpen = (ed) => { try { const mid = ed.mid; return mid !== null && mid !== undefined && ed.api.IsModelOpen(mid); } catch (e) { return false; } };
  function autosaveJournal(m) {
    const file = () => { try { return m.editor?.api?.file?.(m.editor.mid) || null; } catch (e) { return null; } };
    const meta = () => ({ name: m.name, changes: m.editor.unsavedSteps, tab: ST.tabs?.metaFor(m) });   // MW.1683: which tab
    const pictures = () => (m.editor ? bundleFiles(new ModelWriter(m.editor.W, m.editor.api, m.editor.mid)) : []);
    const j = withPictures(ifcJournal({ file, whole: async () => m.editor.save(), meta }), { files: pictures, meta });
    // 0.13 FX.775: a terrain with ~158,000 points takes seconds to reload; the model is closed and reopened meanwhile (editor.mid is null), and a write
    // that fires in that window used to die with "No IFC model is open" and raise "Autosave could not keep a recovery copy". Wait for the model instead.
    const ready = async () => { for (let i = 0; i < 480 && m.editor && !modelOpen(m.editor); i++) await new Promise((r) => setTimeout(r, 250)); return !!m.editor && modelOpen(m.editor); };
    const wanted = () => ctx.unsavedIn(m.editor) || !!ST.tabs?.keepCopy();   // MW.1683: with unsaved work in one tab, every tab keeps a copy
    return { epoch: () => j.epoch(), base: async () => ((await ready()) && wanted() ? j.base() : null), delta: async () => ((await ready()) && wanted() ? j.delta() : null) };
  }
  function syncAutosave() {
    for (const m of ctx.models) {
      if (!m.editor) continue;
      if (!m.asDoc) m.asDoc = ctx.autosave.doc({ name: m.name, journal: autosaveJournal(m) });
      if (ctx.unsavedIn(m.editor) || ST.tabs?.keepCopy()) m.asDoc.changed(); else m.asDoc.clean();
    }
  }

  // Recent folders: reopen without the picker (and, while the browser keeps the grant, without a prompt).
  const listing = (n) => status(t('folder.listing', { n, count: num(n) }));
  async function renderRecent() {
    const list = await recentFolders();
    ui.recentList.replaceChildren(...list.map((r, i) => el('li', {},
      el('button', { type: 'button', className: 'bc-linkbtn', onClick: () => guard(async () => {
        const picked = await reopenFolder(r, listing);
        if (!picked) { status(t('folder.recent.denied', { name: r.name }), true); return; }
        await openFolder(picked);
      }) }, t('folder.recent.reopen', { name: r.name })),
      el('button', { type: 'button', className: 'bc-forget btn-icon-cc', title: t('folder.recent.forget', { name: r.name }), 'aria-label': t('folder.recent.forget', { name: r.name }),
        onClick: async () => { await forgetFolder(i); renderRecent(); } }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' })),
    )));
    ui.recent.hidden = list.length === 0;
  }

  return { askNewBuilding, openHost, syncAutosave, listing, renderRecent };
}
