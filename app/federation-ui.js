/* SPDX-License-Identifier: Apache-2.0 */
/**
 * federation-ui.js: bimcraft.js's 13 bindings for this topic, moved out of init() unchanged (0.11 PERF.71 round two, perf-finish-11 bimcraft; no behaviour change).
 * mountFederation(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { KEY_SPAN, IfcModel, keyOf } from './ifc-model.js';
import { inv4 } from './ifc-util.js';
import { frameByCoordinates, placeInFrame, sameSystem } from './georef-place.js';
import { t } from './i18n.js';
import { IfcEditor } from './ifc-edit.js';
import * as WebIFC from './ifc/api.js';
import { el, num } from './ui-util.js';
import { lenMark, getDisplayUnits, parseLen } from './model-units.js';
import { changedNotice } from './checksum/notice.js';

export function mountFederation(ctx) {
  const { ST, ui, status, frame, guard, ifcWithUnits, fillIfcInfo, fillStoreys, fillClasses, clearProps, renderChanges, applySection, stopPlacing } = ctx;

  function cur() { return ST.active || ctx.models[0]; }
  const isSpaceKey = (k) => { const e = entryOf(k); return !!e && e.model.classOf.get(k - e.model.keyBase) === 'IfcSpace'; };
  function entryOf(key) { return ctx.models.find((m) => m.mi === Math.floor(key / KEY_SPAN)) || null; }
  /** A model's placement: its own coordination undone, its frame applied (by map coordinates, else the first model's), then its turn and offset (IFC X, Y, Z → viewer). */
  const placementOf = (m) => m.matrix || placeInFrame(m.frame || ST.refC, [...m.ifc.api.GetCoordinationMatrix(m.model.modelID)], m.rot, m.offset);   // georef-place.js; a link (0.6 DF.21) carries its whole `matrix`
  /** Active model's viewer coordinates ↔ the scene (the placement matrix). */
  const toWorld = (v) => { const M = ST.viewer.modelMatrix(cur().mi); return [M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14]]; };
  const toLocal = (v) => { const M = inv4(ST.viewer.modelMatrix(cur().mi)); return [M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14]]; };

  /** Where an added model goes by its map coordinates: { frame, how } with how = 'coords', or why not: 'none' (its file has no map conversion),
   *  'first' (the first model has none), 'system' (the two name different coordinate systems). The first model's is read while it is here and
   *  kept for the scene, so a model added after it was taken out still lines up. */
  async function byCoordinates(im, m) {
    const { readGeoref } = await import('./ifc-geo.js');
    const read = (api, mid) => { try { const g = readGeoref(api, mid); return g?.kind === 'map' ? g : null; } catch (e) { return null; } };
    const first = ctx.models.find((x) => x.mi === 0);
    if (first) ST.refGeo = { refC: ST.refC, geo: read(first.ifc.api, first.model.modelID) };
    const a = ST.refGeo?.refC === ST.refC ? ST.refGeo.geo : null, b = read(im.api, m.modelID);
    if (!b) return { frame: null, how: 'none' };
    if (!a) return { frame: null, how: 'first' };
    if (!sameSystem(a, b)) return { frame: null, how: 'system' };
    const frame = frameByCoordinates(ST.refC, a, b);
    return { frame, how: frame ? 'coords' : 'none' };
  }

  /** Open another IFC into the scene, beside what is open. `offset` (meters) and `rot` (degrees) are put on top of where its file places it. */
  async function addModel(file, { link = null, offset = [0, 0, 0], rot = 0 } = {}) {   // link (0.6 DF.21): { id, … } — shown by reference, never edited
    if (!ctx.models.length) { await ctx.open(file, null); return null; }
    const free = [...Array(63).keys()].map((i) => i + 1).find((i) => !ctx.models.some((m) => m.mi === i));
    if (!free) { status(t('fed.full'), true); return null; }
    status(t('fed.reading', { file: file.name }));
    await frame();
    const t0 = performance.now();
    // An FBX file (a coordination model from a mesh program) comes in as a reference model: industry-open.js turns it into IFC
    // here; the list keeps the FBX file's name, and the file itself is never written.
    let source = file, read = null;
    if (/\.fbx$/i.test(file.name)) {
      try { read = await (await import('./industry-open.js')).readIndustry(file); }
      catch (e) { throw Object.assign(new Error(t('industry.failed', { name: file.name, why: e.message })), { userFacing: true }); }
      source = new File([read.text], read.name + '.ifc', { type: 'application/x-step' });   // i18n-ignore: a file name
    }
    const im = IfcModel.sharing(ST.ifc);
    let m;
    const raw = new Uint8Array(await source.arrayBuffer()), changed = await changedNotice(raw, file.name);   // MW.1726
    const added = await ifcWithUnits(raw, source);   // 0.10 BK.8: an added model with no length unit is asked about too
    if (!added) { im.close(); return null; }
    try { m = await im.load(added, (done, total) => status(t('fed.building', { file: file.name, done, total })), { keyBase: keyOf(free, 0) }); }
    catch (e) { im.close(); throw new Error(t('fed.unreadable', { file: file.name })); }
    const ent = { mi: free, ifc: im, model: m, editor: new IfcEditor(WebIFC, im), name: file.name, size: file.size, file: source, tag: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10), offset: [...offset], rot, visible: true, link, matrix: null, frame: null, how: null };
    if (!link) Object.assign(ent, await byCoordinates(im, m));   // a link has a placement of its own (links-ui.js)
    if (read) ent.how = 'reference';
    ctx.models.push(ent);
    ST.viewer.setModelMatrix(free, placementOf(ent));
    m.still = !!link;   // 0.14 MW.346: a linked model stays in place in the exploded view
    ST.viewer.setModel(m, { add: true });
    if (ST.cut) applySection();
    renderModels();
    const kept = !link && ST.placesUi ? await ST.placesUi.onAdded(ent, file) : '';   // the place kept in the model for this file
    status(t(link ? 'link.loaded' : ent.how === 'coords' ? 'fed.added.coords' : ent.how === 'system' ? 'fed.added.system' : ent.how === 'reference' ? 'fed.added.reference' : 'fed.added', { file: file.name, n: m.elements, s: ((performance.now() - t0) / 1000).toFixed(1) })
      + (read ? ' ' + t(read.facts.key, read.facts.vars) + read.notes.map((n) => ' ' + t(n.key, n.vars)).join('') : '')
      + (kept ? ' ' + kept : ''));
    if (changed) status(changed, true);   // MW.1726
    return ent;
  }
  /** Make another model the one edits, the tree, storeys and Color by work on. */
  function setActive(ent) {
    if (!ent || ent === cur() || ent.link) return;   // a link (0.6 DF.21) is never the model you edit
    stopPlacing();
    if (ST.colorField) ctx.colorOff();
    ST.active = ent;
    if (ST.editor?.lock) { ent.editor.lock = ST.editor.lock; ST.editor.lock = null; }   // 0.14 MW.346: exploded, the model being edited is the locked one
    ST.ifc = ent.ifc; ST.model = ent.model; ST.editor = ent.editor; ST.ifcName = ent.name; ST.modelTag = ent.tag;
    ST.swapTarget = null;
    ST.selected = null; ST.pickToken++;
    for (const m of ctx.models) m.ix = null;   // the model that was active may have been edited
    fillIfcInfo(ST.model, { name: ent.name, size: ent.size ?? 0 });
    fillStoreys(ST.model);
    fillClasses(ST.model);
    ctx.fillTree(false);
    ST.propIx = null;
    renderChanges();
    renderModels();
    ctx.renderColor();
    clearProps();
    ctx.afterPick();
    status(t('fed.active', { file: ent.name }));
  }
  async function removeModel(ent) {
    if (ctx.models.length < 2) return;
    if (await ctx.keepEdits(ent)) return;
    if (ent === cur()) setActive(ctx.models.find((m) => m !== ent));
    ST.viewer.removeModel(ent.mi);
    ST.viewer.vis.prune((k) => Math.floor(k / KEY_SPAN) !== ent.mi);
    ent.ifc.close();
    ent.asDoc?.close();
    ctx.models.splice(ctx.models.indexOf(ent), 1);
    renderModels();
    ctx.afterPick();
    status(t('fed.removed', { file: ent.name }));
  }
  /** Move a model by an offset [x, y, z] in metres (IFC axes): the Offset form below, and SuperCad Studio's placements (window.bimcraftModels.setOffset). */
  const applyOffset = (m, v) => { m.offset = v; ST.viewer.setModelMatrix(m.mi, placementOf(m)); if (ST.cut) applySection(); };
  function renderModels() {
    if (!ui.modelsSec) return;
    ui.modelsSec.hidden = ST.mode !== 'ifc' || !ctx.models.length;
    try { showTeamBtn(); } catch (e) { /* not set up yet */ }
    queueMicrotask(() => { if (ST.cmpRes && !(ST.cmpPair || []).every((m) => m.isRev || ctx.models.includes(m))) ctx.clearCompare(true); else ctx.renderCompare(); });
    ui.modelList.replaceChildren(...ctx.models.map((m) => {
      const radio = el('input', { type: 'radio', name: 'bc-active-model', checked: m === cur(), disabled: !!m.link, title: m.link ? t('link.noedit') : null, 'aria-label': t('fed.edit.this', { file: m.name }), 'data-model-active': String(m.mi) });
      radio.addEventListener('change', () => { if (radio.checked) setActive(m); });
      const vis = el('input', { type: 'checkbox', checked: m.visible, 'aria-label': t('fed.show', { file: m.name }), 'data-model-visible': String(m.mi) });
      vis.addEventListener('change', () => { m.visible = vis.checked; ST.viewer.setModelVisible(m.mi, m.visible); ctx.afterPick(); });
      const off = el('details', { className: 'bc-model-offset', 'data-model-offset': String(m.mi) },
        el('summary', { title: t('fed.offset.title.u') }, t('fed.offset')),
        el('form', { className: 'bc-model-offset-form', onsubmit: null },
          ...['X', 'Y', 'Z'].map((ax, i) => el('label', {}, ax, el('input', { type: 'text', className: 'bc-input', inputMode: 'decimal', value: lenMark(m.offset[i] * 1000, getDisplayUnits()), size: 9, 'data-axis': ax }))),   // GH.3-A: the display unit (offsets are kept in metres)
          el('button', { type: 'submit', className: 'btn-line btn-sm-cc' }, t('fed.offset.apply'))));
      off.querySelector('form').addEventListener('submit', (e) => {
        e.preventDefault();
        if (ST.placesUi && !m.link) { ST.placesUi.apply(m, e.target); return; }
        const v = [...off.querySelectorAll('input')].map((i) => parseLen(String(i.value).trim(), getDisplayUnits()) / 1000);
        if (!v.every(Number.isFinite)) { status(t('fed.offset.bad.u'), true); return; }
        applyOffset(m, v);
        status(t('fed.offset.done.u', { file: m.name, x: lenMark(v[0] * 1000, getDisplayUnits()), y: lenMark(v[1] * 1000, getDisplayUnits()), z: lenMark(v[2] * 1000, getDisplayUnits()) }));
      });
      if (!m.link) ST.placesUi?.form(m, off);
      return el('li', { 'data-model': String(m.mi), className: m === cur() ? 'is-active' : '' },
        el('div', { className: 'bc-model-row' }, radio, vis,
          el('span', { className: 'bc-model-name', title: m.name }, m.name),
          m.link ? el('span', { className: 'bc-sub', 'data-model-link': m.link.id }, t('link.tag')) : null,
          el('span', { className: 'n' }, num(m.model.elements)),
          ctx.models.length > 1 ? el('button', { type: 'button', className: 'bc-forget btn-icon-cc', title: t('fed.remove', { file: m.name }), 'aria-label': t('fed.remove', { file: m.name }), 'data-model-remove': String(m.mi), onClick: () => guard(() => removeModel(m)) }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' })) : null),
        m.how ? el('div', { className: 'bc-sub', 'data-model-placed': m.how, title: t('fed.tag.' + m.how + '.title') },
          t(m.how === 'coords' ? 'fed.tag.coords' : m.how === 'system' ? 'fed.tag.system' : m.how === 'reference' ? 'fed.tag.reference' : 'fed.tag.none')) : null,
        off);
    }));
    queueMicrotask(() => ST.multiTree?.refresh());
  }

  const teamTw = () => window.ccTeamwork?.tw || null;
  const showTeamBtn = () => { if (ctx.teamBtn) ctx.teamBtn.hidden = !(teamTw() && teamTw().drawing); };

  return { cur, isSpaceKey, entryOf, placementOf, toWorld, toLocal, addModel, setActive, removeModel, applyOffset, renderModels, teamTw, showTeamBtn };
}
