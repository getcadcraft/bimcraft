/* SPDX-License-Identifier: Apache-2.0 */
/**
 * anno-scale-ui.js: "Annotation sizes" (0.10 BK.10, session bk-r3-scale-10): the building's paper heights for text, dimensions,
 * tags, room names, grid bubbles, view titles and schedule text, kept in the file (anno-standard.js) and used by every sheet, the
 * plan PDF, the plan on screen (a view with a scale of its own) and plan symbols (anno-scale-bim.js; the rule is annoscale.js).
 *
 *   mountAnnoScale(modelUi) → { open(), startFromOffice() }
 *     Project browser › Sheets › Annotation sizes [data-pb-anno] opens the dialog [data-anno-dialog]: one box per kind
 *     [data-anno-h="<kind>"] in millimetres on paper (empty = BimCraft's own, shown as the placeholder), "Use my office's sizes"
 *     [data-anno-office] (only when the Default Policies add-on has some set), Save [data-anno-ok] = one undo step.
 *     startFromOffice(): a NEW building takes the office's sizes (policies all.anno.<kind>); nothing when none is set.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { ModelWriter } from './model-write.js';
import { KINDS, MIN_MM, MAX_MM, paperMm } from './annoscale.js';
import { annoStandard, setAnnoStandard, officeStandard } from './anno-scale-bim.js';
import { readAnnoStandard, saveAnnoStandard } from './anno-standard.js';
import { FRAME_SHAPES, TAG_SHAPES, SECOND_KINDS, FORMULA_FIELDS, formulaOf, formulaProblem, secondText, tagStyle, setTagStyle, setTagProps, setTagHeads, sameTagStyle, formulaProps, roomFormulaProps, roomFormulaProblem, roomFormulaText, ROOM_FORMULA_FIELDS } from './tag-style.js';   // MW.47: door and window tag shapes
import { readTagStyleW, saveTagStyle, propsFor, headsFor } from './tag-style-store.js';
import { tagHeadFamilies } from './anno-symbols.js';   // MW.748
import { readProjectDefs, tagField } from './tags.js';
import { formulaWords } from './schedule-layouts.js';   // MW.564: the schedule's own words for a refused formula
import { getDisplayUnits } from './model-units.js';
const projectUnits = () => { try { return getDisplayUnits(); } catch (e) { return 'mm'; } };
import { packSizes, packNote } from './anno-from-packs.js';   // BK.157: a regulation pack's text heights, offered

export function mountAnnoScale(modelUi) {
  let A = null;
  const writer = () => { const e = A?.ed(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  const num = (v) => String(Math.round(v * 100) / 100);
  function save(heights, label, fileStart = false) {
    let why = null;
    try { A.commit(saveAnnoStandard(heights), { label: label || t('model.anno.title'), verb: t('model.verb.changed'), fileStart, onError: (e, w) => { why = w; } }); }
    catch (e) { why = e.key ? t(e.key, { min: MIN_MM, max: MAX_MM }) : String(e.message || e); }
    return why;
  }
  function saveStyle(style) {
    let why = null;
    try { A.commit(saveTagStyle(style), { label: t('model.tagstyle.h'), verb: t('model.verb.changed'), onError: (e, w) => { why = w; } }); }
    catch (e) { why = String(e.message || e); }
    return why;
  }
  function open() {
    if (!A?.ed()) return;
    const std = annoStandard(), office = officeStandard();
    const boxes = new Map();
    const rows = KINDS.map((k) => {
      const inp = el('input', { className: 'form-control', type: 'number', min: String(MIN_MM), max: String(MAX_MM), step: 'any', inputMode: 'decimal', placeholder: num(paperMm(k, null)), value: std.heights[k] !== undefined ? num(std.heights[k]) : '', 'data-anno-h': k });
      boxes.set(k, inp);
      return el('label', { className: 'bc-dlg-field' }, el('span', {}, t('model.anno.k.' + k)), inp);
    });
    // MW.47: door and window tags, each a Shape and a Second line (the tag definitions offer the properties)
    const defs = (() => { try { const w = writer(); return w ? readProjectDefs(w) : []; } catch (e) { return []; } })();
    const cur = tagStyle(), pick = new Map();
    const tagHeads = (() => { try { const w = writer(); return w ? tagHeadFamilies(w) : []; } catch (e) { return []; } })();   // MW.748
    const tagRows = ['door', 'window'].map((kind) => {
      const shape = el('select', { className: 'form-select', 'data-tag-shape': kind }, ...TAG_SHAPES.map((v) => el('option', { value: v, selected: cur[kind].shape === v }, t('model.tagstyle.shape.' + v))));
      const fields = [...defs.map((d) => tagField(d.name))];
      if (cur[kind].second.startsWith('p:') && !fields.includes(cur[kind].second)) fields.push(cur[kind].second);
      const second = el('select', { className: 'form-select', 'data-tag-second': kind },
        ...SECOND_KINDS.map((v) => el('option', { value: v, selected: cur[kind].second === v }, t('model.tagstyle.second.' + (v || 'none')))),
        ...fields.map((f) => el('option', { value: f, selected: cur[kind].second === f }, t('model.tagstyle.second.prop', { name: f.slice(f.indexOf('.') + 1) }))));
      // MW.564: Formula = a worked-out line, the schedule's formula language (width * height); a live sample under the box
      const FX = '@formula', curF = formulaOf(cur[kind].second);
      second.append(el('option', { value: FX, selected: curF !== null }, t('model.tagstyle.second.formula')));
      if (curF !== null) second.value = FX;
      const fx = el('input', { className: 'form-control', type: 'text', maxLength: 500, value: curF || '', placeholder: 'width * height', 'data-tag-formula': kind, 'aria-label': t('model.tagstyle.formula.label') });   // i18n-ignore: example of the formula language: width and height are its field words
      const sample = el('p', { className: 'bc-muted', 'data-tag-formula-sample': kind, role: 'status' });
      const wrap = el('div', { className: 'bc-dlg-field', hidden: curF === null }, el('span', {}, t('model.tagstyle.formula.label')), fx, sample);
      const sync = () => {
        wrap.hidden = second.value !== FX;
        if (wrap.hidden) { sample.textContent = ''; return; }
        const bad = fx.value.trim() ? formulaProblem(fx.value) : { code: 'empty' };
        const v = bad ? '' : secondText({ width: 900, height: 2100, sill: 0, mark: 'D1', typeName: 'Single' }, { second: 'f:' + fx.value.trim() }, projectUnits(), true);   // i18n-ignore: sample element data for the live formula sample
        sample.textContent = bad ? formulaWords(bad, t) : !v && formulaProps('f:' + fx.value.trim()).length ? t('model.tagstyle.formula.fromprops') : t('model.tagstyle.formula.sample', { v });
        sample.dataset.bad = bad ? '1' : '';
      };
      second.addEventListener('change', sync); fx.addEventListener('input', sync); sync();
      // MW.748: your own tag head instead of the shape
      const headList = [...tagHeads];
      if (cur[kind].head && !headList.some((h) => h.key === cur[kind].head)) headList.push({ key: cur[kind].head, name: t('model.tagstyle.head.gone') });
      const head = el('select', { className: 'form-select', 'data-tag-head': kind }, el('option', { value: '' }, t('model.tagstyle.head.none')), ...headList.map((h) => el('option', { value: h.key, selected: cur[kind].head === h.key }, h.name)));
      const offShape = () => { shape.disabled = !!head.value; };
      head.addEventListener('change', offShape); offShape();
      pick.set(kind, { shape, second, fx, FX, sample, head });
      return el('div', { className: 'bc-pv-grid' }, el('label', { className: 'bc-dlg-field' }, el('span', {}, t('model.tagstyle.' + kind)), shape), el('label', { className: 'bc-dlg-field' }, el('span', {}, t('model.tagstyle.head')), head), el('label', { className: 'bc-dlg-field' }, el('span', {}, t('model.tagstyle.secondline')), second), wrap);
    });
    // MW.638: room and area tags: a frame, and for rooms a second line for every tag (the tag's own choice when left alone)
    const roomPick = new Map();
    const roomRows = ['room', 'area'].map((kind) => {
      const shape = el('select', { className: 'form-select', 'data-tag-shape': kind }, ...FRAME_SHAPES.map((v) => el('option', { value: v, selected: cur[kind].shape === v }, t('model.tagstyle.shape.' + v))));
      const second = kind === 'room' ? el('select', { className: 'form-select', 'data-tag-second': kind }, ...['', 'area', 'size', 'both', 'none'].map((v) => el('option', { value: v, selected: cur.room.second === v }, t(v ? 'spaces.tag.lines.' + v : 'model.tagstyle.second.own')))) : null;
      // MW.564: Formula for every room tag at once: the same box as doors and windows, over a room's fields
      let fx = null, sample = null, wrap = null;
      if (second) {
        const FX = '@formula', curF = formulaOf(cur.room.second);
        second.append(el('option', { value: FX }, t('model.tagstyle.second.formula')));
        if (curF !== null) second.value = FX;
        fx = el('input', { className: 'form-control', type: 'text', maxLength: 500, value: curF || '', placeholder: 'area / 1.5', 'data-tag-formula': kind, 'aria-label': t('spaces.tag.formula.label'), title: t('spaces.tag.formula.fields', { fields: ROOM_FORMULA_FIELDS.join(', ') }) });   // i18n-ignore: example of the formula language: area is its field word
        sample = el('p', { className: 'bc-muted', 'data-tag-formula-sample': kind, role: 'status' });
        wrap = el('div', { className: 'bc-dlg-field', hidden: curF === null }, el('span', {}, t('spaces.tag.formula.label')), fx, sample);
        const sync = () => {
          wrap.hidden = second.value !== FX;
          if (wrap.hidden) { sample.textContent = ''; return; }
          const bad = fx.value.trim() ? roomFormulaProblem(fx.value, projectUnits()) : { code: 'empty' };
          const v = bad ? '' : roomFormulaText({ name: 'Bed Room', number: '1', area: 24e6, perimeter: 20000, height: 2700 }, 'f:' + fx.value.trim(), projectUnits(), true);   // i18n-ignore: sample room data for the live formula sample
          sample.textContent = bad ? formulaWords(bad, t) : !v && roomFormulaProps('f:' + fx.value.trim()).length ? t('model.tagstyle.formula.fromprops') : t('model.tagstyle.formula.roomsample', { v });
          sample.dataset.bad = bad ? '1' : '';
        };
        second.addEventListener('change', sync); fx.addEventListener('input', sync); sync();
      }
      roomPick.set(kind, { shape, second, fx, sample });
      return el('div', { className: 'bc-pv-grid' }, el('label', { className: 'bc-dlg-field' }, el('span', {}, t('model.tagstyle.' + kind)), shape), second ? el('label', { className: 'bc-dlg-field' }, el('span', {}, t('model.tagstyle.secondline')), second) : null, wrap);
    });
    const err = el('p', { className: 'bc-input-err', role: 'alert' });
    const btn = (value, label, attrs = {}, primary = false) => el('button', { type: 'submit', className: (primary ? 'btn-plot' : 'btn-line') + ' btn-sm-cc', value, ...attrs }, label);
    const hasOffice = Object.keys(office.heights).length > 0, pk = packSizes();   // BK.157
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-anno-h', 'data-anno-dialog': '' },
      el('form', { method: 'dialog', noValidate: true }, el('h2', { className: 'bc-h', id: 'bc-anno-h' }, t('model.anno.title')),
        el('p', {}, t('model.anno.lede')), el('div', { className: 'bc-pv-grid' }, ...rows), el('p', { className: 'bc-muted' }, t('model.anno.note')),
        el('h3', { className: 'bc-h' }, t('model.tagstyle.h')), ...tagRows, el('h3', { className: 'bc-h' }, t('model.tagstyle.roomh')), ...roomRows, el('p', { className: 'bc-muted' }, t('model.tagstyle.note')), err,
        el('p', { className: 'bc-lib-actions' }, btn('ok', t('model.anno.ok'), { 'data-anno-ok': '' }, true), hasOffice ? btn('office', t('model.anno.office'), { 'data-anno-office': '' }) : null, pk ? btn('pack', t('model.anno.pack'), { 'data-anno-pack': '', title: packNote(pk, t) }) : null, btn('own', t('model.anno.own'), { 'data-anno-own': '' }), btn('cancel', t('model.gp.cancel')))));
    dlg.querySelector('form').addEventListener('submit', (e) => {
      const v = e.submitter?.value;
      if (v === 'cancel' || !v) return;
      if (v === 'office') { e.preventDefault(); for (const k of KINDS) boxes.get(k).value = office.heights[k] !== undefined ? num(office.heights[k]) : ''; return; }
      if (v === 'pack') { e.preventDefault(); for (const k of KINDS) if (pk.heights[k] !== undefined) boxes.get(k).value = num(pk.heights[k]); err.textContent = packNote(pk, t); return; }
      if (v === 'own') { e.preventDefault(); for (const k of KINDS) boxes.get(k).value = ''; return; }
      const heights = {};
      for (const k of KINDS) {
        const raw = boxes.get(k).value.trim();
        if (!raw) continue;
        const n = Number(raw.replace(',', '.'));
        if (!(Number.isFinite(n) && n >= MIN_MM && n <= MAX_MM)) { e.preventDefault(); err.textContent = t('model.err.anno.height', { min: MIN_MM, max: MAX_MM }); boxes.get(k).focus(); return; }
        heights[k] = n;
      }
      const secondOf = (k) => { const p = pick.get(k); return p.second.value === p.FX ? 'f:' + p.fx.value.trim() : p.second.value; };
      for (const k of ['door', 'window']) {
        const p = pick.get(k);
        if (p.second.value === p.FX && (!p.fx.value.trim() || formulaProblem(p.fx.value))) { e.preventDefault(); err.textContent = t('model.tagstyle.formula.bad', { why: p.sample.textContent }); p.fx.focus(); return; }
      }
      const rp = roomPick.get('room'), roomFx = rp.second.value === '@formula';
      if (roomFx && (!rp.fx.value.trim() || roomFormulaProblem(rp.fx.value, projectUnits()))) { e.preventDefault(); err.textContent = t('model.tagstyle.formula.bad', { why: rp.sample.textContent }); rp.fx.focus(); return; }
      const headOf = (k) => (pick.get(k).head.value ? { head: pick.get(k).head.value } : {});   // MW.748
      const next = { door: { shape: pick.get('door').shape.value, second: secondOf('door'), ...headOf('door') }, window: { shape: pick.get('window').shape.value, second: secondOf('window'), ...headOf('window') },
        room: { shape: roomPick.get('room').shape.value, second: roomFx ? 'f:' + rp.fx.value.trim() : rp.second.value }, area: { shape: roomPick.get('area').shape.value, second: '' } };
      const why = save(heights) || (sameTagStyle(next, tagStyle()) ? null : saveStyle(next));
      if (why) { e.preventDefault(); err.textContent = why; return; }
      A.host.status(t('model.anno.saved'));
    });
    dlg.addEventListener('close', () => dlg.remove());
    A.root.append(dlg);
    dlg.showModal();
  }
  A = modelUi.extend({
    refresh() {
      const w = writer(); setAnnoStandard(w ? readAnnoStandard(w) : null);
      const st = w ? readTagStyleW(w) : null;
      try { setTagHeads(st ? headsFor(w, st) : null); } catch (e) { console.error(e); setTagHeads(null); }   // MW.748
      setTagStyle(st);   // MW.47
      try { setTagProps(w ? propsFor(w, tagStyle()) : null); } catch (e) { setTagProps(null); }
    },
    openAnnoSizes: open,
  });
  return {
    open,
    startFromOffice() {
      const office = officeStandard();
      if (!Object.keys(office.heights).length || !A?.ed()) return false;
      return !save(office.heights, t('model.anno.fromoffice'), true);
    },
  };
}
