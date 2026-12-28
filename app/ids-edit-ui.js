/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ids-edit-ui.js (MW.1472): write and change an IDS in the app (New IDS, Edit beside Load in Check against an IDS) and save it
 * as an .ids file. The data is the truth (cc-ids ids.js shape); after a change it is written (ids/write.js), read again
 * (readIds: one reading path, the same faults a loaded file shows) and checked against the open model through ids-ui.js's
 * preview, so Problems and the counts follow. Nothing goes into the IFC until Use for this model. The draft is kept in this
 * browser. The window is not modal: Problems and the model stay usable.
 *
 *   mountIdsEditor({ t, el, api }) → { open('new' | 'edit'), changedModel(), isOpen() }
 *     api: { session, preview(text, name), endPreview(), use(text, name), canUse(), loaded() → { text, name } | null,
 *            schema() → 'IFC4' | 'IFC2X3' | 'IFC4X3' | '', draftGet(), draftPut(text), download(data, name, type) }
 */
import { readIds } from './ids/ids.js';
import { writeIds } from './ids/write.js';
import { newIds, newSpec, newFacet, cleanIds, editFaults, valueKind, baseFor, IFC_VERSIONS, RELATIONS, FACET_KINDS } from './ids/edit.js';
import { paramText } from './ids/values.js';
import { schemaFor } from './ifc/schema.js';

// on the left: the Problems list docks on the right and stays in reach beside the window
const CSS = '.bc-ied{position:fixed;top:3.5rem;left:.75rem;right:auto;bottom:auto;margin:0;z-index:40;width:min(58rem,calc(100vw - 1.5rem),max(36rem,100vw - 28rem));max-width:none;max-height:62vh;padding:0;overflow:hidden;box-shadow:0 6px 24px rgba(0,0,0,.3)}'
  + '.bc-ied[open]{display:flex;flex-direction:column}.bc-ied-head{display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;padding:.6rem .9rem;border-bottom:var(--pen-1,1px) solid var(--grid,#ccc)}.bc-ied-head .bc-h{margin:0;flex:1}'
  + '.bc-ied-body{display:grid;grid-template-columns:minmax(14rem,18rem) 1fr;min-height:0;flex:1;overflow:hidden}.bc-ied-side,.bc-ied-main{overflow:auto;padding:.7rem .9rem;min-height:0}.bc-ied-side{border-inline-end:var(--pen-1,1px) solid var(--grid,#ccc)}'
  + '.bc-ied.bc-ied-small .bc-ied-body{display:none}.bc-ied label.bc-ied-f{display:grid;gap:.15rem;margin:0 0 .45rem;font-size:.8rem;font-weight:600}.bc-ied label.bc-ied-f>*{font-weight:400;width:100%;min-width:0}'
  + '.bc-ied-specs{list-style:none;margin:.3rem 0;padding:0}.bc-ied-specs button{display:block;width:100%;text-align:start;background:none;border:1px solid transparent;border-radius:6px;padding:.25rem .4rem;color:inherit;cursor:pointer}.bc-ied-specs button[aria-current=true]{border-color:var(--action,#2563eb)}'
  + '.bc-ied-line{border:var(--pen-1,1px) solid var(--grid,#ccc);border-radius:6px;padding:.4rem .5rem;margin:0 0 .4rem}.bc-ied-row{display:flex;flex-wrap:wrap;gap:.35rem .6rem;align-items:flex-start}.bc-ied-val{display:flex;flex-wrap:wrap;gap:.25rem;align-items:center}.bc-ied-val>span:first-child{font-size:.8rem;font-weight:600;min-width:100%}.bc-ied-val input[type=text],.bc-ied-val textarea{min-width:10rem}'
  + '.bc-ied-ask{padding:.5rem .9rem;border-bottom:var(--pen-1,1px) solid var(--grid,#ccc);background:var(--surface-2,#f3f4f6);display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}.bc-ied-ask[hidden]{display:none}.bc-ied-vers label{margin-inline-end:.8rem;white-space:nowrap}'
  + '@media(max-width:720px){.bc-ied-body{grid-template-columns:1fr;overflow:auto}.bc-ied-side,.bc-ied-main{overflow:visible}}';

const PSETS = ['Beam', 'BuildingElementProxy', 'Column', 'Covering', 'CurtainWall', 'Door', 'Roof', 'Railing', 'Ramp', 'Slab', 'Space', 'Stair', 'Wall', 'Window'].map((x) => 'Pset_' + x + 'Common');
const INFO_FIELDS = ['title', 'version', 'author', 'date', 'purpose', 'description'];
const CARDS = ['required', 'optional', 'prohibited'];

export function mountIdsEditor({ t, el, api }) {
  let dlg = null, data = null, name = '', sel = 0, dirty = false, gen = 0, timer = 0, seen = null, opening = false;
  let refs = {};

  const button = (label, data_, onClick, cls = 'btn-line btn-sm-cc', extra = {}) => el('button', { type: 'button', className: cls, [data_]: '', onClick, ...extra }, label);
  const option = (value, label, on) => el('option', { value, selected: on }, label);
  const select = (attrs, values, cur, label, onChange) => {
    const s = el('select', { className: 'select-cc', 'aria-label': label, ...attrs }, values.map(([v, l]) => option(v, l, v === cur)));
    s.value = cur;
    s.addEventListener('change', () => onChange(s.value));
    return s;
  };
  const fileName = () => (String(data.info.title || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 80) || name.replace(/\.(ids|xml)$/i, '') || t('idsed.filename')) + '.ids';
  const versions = () => (data.specs[sel]?.ifcVersion.length ? data.specs[sel].ifcVersion : ['IFC4']);

  /** Something changed: the draft, the faults and the check follow after a short pause. */
  function change() {
    dirty = true;
    clearTimeout(timer);
    gen++;   // a check of the older text is dropped
    timer = setTimeout(refresh, 400);
  }
  const keepDraft = () => api.draftPut(dirty ? JSON.stringify({ name, data: cleanIds(data) }) : '');

  async function refresh() {
    clearTimeout(timer);
    if (!dlg?.open || !data) return;
    const my = ++gen;
    keepDraft();
    let text = '', read = null;
    try { text = writeIds(data); read = readIds(text); } catch (e) { if (refs.msg) refs.msg.textContent = String(e.message || e); return; }
    seen = read;
    paintFaults();
    try { await api.preview(text, fileName()); } catch (e) { if (refs.msg) refs.msg.textContent = String(e.message || e); }
    if (my !== gen || !dlg?.open) return;
    paintCounts();
  }

  const faultsOf = (i) => [
    ...editFaults(data).filter((f) => f.spec === i).map(() => t('idsed.fault.name')),
    ...(seen?.issues || []).filter((x) => x.spec === i).map((x) => t('ids.issue.' + x.code, x.vars || {})),
  ];
  function paintFaults() {
    const whole = (seen?.issues || []).filter((x) => x.spec < 0).map((x) => t('ids.issue.' + x.code, x.vars || {}));
    refs.docFaults?.replaceChildren(...whole.map((x) => el('li', {}, x)));
    refs.faults?.replaceChildren(...faultsOf(sel).map((x) => el('li', {}, x)));
    (refs.items || []).forEach((it, i) => { const n = faultsOf(i).length; it.faults.textContent = n ? t('idsed.faults', { n }) : ''; });
  }
  function countsOf(i) {
    const r = api.session.state.result, s = r?.specs[i];
    if (!s) return '';
    if (s.specFailure) return t('ids.spec.none');
    if (s.cardinality === 'prohibited') return s.applicable ? t('ids.spec.prohibited', { n: s.applicable }) : t('idsed.counts', { applicable: 0, passed: 0, failed: 0 });
    return t('idsed.counts', { applicable: s.applicable, passed: s.passed, failed: s.failed });
  }
  function paintCounts() {
    (refs.items || []).forEach((it, i) => {
      it.counts.textContent = countsOf(i);
      it.counts.dataset.status = api.session.state.result?.specs[i]?.status || '';
    });
    const s = api.session.state.result?.specs[sel];
    refs.counts?.replaceChildren(countsOf(sel) || t('idsed.nomodel'));
    refs.failing?.replaceChildren(...(s?.failures || []).slice(0, 20).map((f) => el('li', {}, [f.cls || f.type, f.name].filter(Boolean).join(' '))));
  }

  // ---- one value (a parameter of cc-ids values.js): any, exactly, one of, pattern, between, or kept as the file has it
  function valueBox({ key, label, get, set, required = false, list = null, upper = false, base = () => 'string' }) {
    const box = el('div', { className: 'bc-ied-val', 'data-ied-val': key });
    let kind = valueKind(get());
    if (required && kind === 'any') kind = 'exact';
    const draw = () => {
      const p = get();
      const kinds = [...(required ? [] : ['any']), 'exact', 'list', 'pattern', 'between', ...(kind === 'other' ? ['other'] : [])];
      const kindSel = select({ 'data-ied-kind': key }, kinds.map((k) => [k, t('idsed.kind.' + k)]), kind, t('idsed.kind.label', { what: label }), (k) => {
        const old = get(), first = old?.simple ?? old?.enumeration?.[0] ?? '';
        kind = k;
        if (k === 'any') set(null);
        else if (k === 'exact') set(required && !first ? null : { simple: first });
        else if (k === 'list') set({ base: base(), enumeration: first ? [first] : [], patterns: [] });
        else if (k === 'pattern') set({ base: 'string', enumeration: [], patterns: [] });
        else if (k === 'between') set({ base: base() === 'integer' ? 'integer' : 'double', enumeration: [], patterns: [] });
        draw(); change();
      });
      const parts = [el('span', {}, label), kindSel];
      const text = (attrs, value, onInput) => {
        const i = el('input', { type: 'text', className: 'bc-input field-cc', autocomplete: 'off', 'aria-label': label, ...attrs });
        i.value = value;
        i.addEventListener('input', () => { onInput(i.value); change(); });
        return i;
      };
      if (kind === 'exact') {
        const i = text({ 'data-ied-in': key, ...(list ? { list } : {}) }, p?.simple ?? '', (v) => set(required && v === '' ? null : { simple: v }));
        if (upper) i.addEventListener('change', () => { if (i.value !== i.value.toUpperCase() && /^ifc/i.test(i.value)) { i.value = i.value.toUpperCase(); set({ simple: i.value }); change(); } });
        parts.push(i);
      } else if (kind === 'list' || kind === 'pattern') {
        const area = el('textarea', { className: 'bc-input field-cc', rows: 3, 'data-ied-in': key, 'aria-label': label, placeholder: t('idsed.perline') });
        area.value = kind === 'list' ? (p?.enumeration || []).join('\n') : (p?.patterns || []).map((x) => x.source).join('\n');
        area.addEventListener('input', () => {
          const lines = area.value.split('\n').map((x) => (upper ? x.trim().toUpperCase() : x)).filter((x) => x !== '');
          set(kind === 'list' ? { base: p?.base || base(), enumeration: lines, patterns: [] } : { base: p?.base || 'string', enumeration: [], patterns: lines.map((source) => ({ source })) });
          change();
        });
        parts.push(area);
      } else if (kind === 'between') {
        const end = (lo) => {
          const inc = lo ? 'minInclusive' : 'maxInclusive', exc = lo ? 'minExclusive' : 'maxExclusive';
          const cur = () => get() || { base: 'double', enumeration: [], patterns: [] };
          const q = get() || {};
          const check = el('input', { type: 'checkbox', 'data-ied-inc': lo ? 'min' : 'max' });
          check.checked = q[exc] === undefined;
          const write = (v) => { const next = { ...cur() }; delete next[inc]; delete next[exc]; if (v !== '') next[check.checked ? inc : exc] = v; set(next); };
          const i = text({ 'data-ied-in': key + (lo ? '.min' : '.max'), inputmode: 'decimal', size: 8 }, q[inc] ?? q[exc] ?? '', (v) => write(v.trim()));
          i.setAttribute('aria-label', t(lo ? 'idsed.from' : 'idsed.to'));
          check.addEventListener('change', () => { write(i.value.trim()); change(); });
          return el('span', { className: 'bc-ied-row' }, el('span', {}, t(lo ? 'idsed.from' : 'idsed.to')), i, el('label', {}, check, ' ', t('idsed.inclusive')));
        };
        parts.push(end(true), end(false));
      } else if (kind === 'other') parts.push(el('code', {}, paramText(p)));
      box.replaceChildren(...parts);
    };
    draw();
    return box;
  }

  // ---- one line of "Which elements" or "What they must have"
  function facetLine(spec, listName, f, k) {
    const req = listName === 'requirements';
    const box = (key, label, obj, prop, opts = {}) => valueBox({ key: listName + '.' + k + '.' + key, label, get: () => obj[prop], set: (v) => { obj[prop] = v; }, ...opts });
    const parts = [];
    const classOpts = { required: true, list: 'bc-ied-classes', upper: true };
    if (f.kind === 'entity') parts.push(box('name', t('idsed.class'), f, 'name', classOpts), box('predefinedType', t('idsed.predefined'), f, 'predefinedType'));
    else if (f.kind === 'attribute') parts.push(box('name', t('idsed.attribute'), f, 'name', { required: true, list: 'bc-ied-attrs' }), box('value', t('idsed.value'), f, 'value'));
    else if (f.kind === 'property') {
      const type = el('input', { type: 'text', className: 'bc-input field-cc', list: 'bc-ied-types', 'data-ied-datatype': '', autocomplete: 'off' });
      type.value = f.dataType;
      type.addEventListener('input', () => { f.dataType = type.value.trim().toUpperCase(); if (f.value && valueKind(f.value) === 'list') f.value.base = baseFor(f.dataType, spec.ifcVersion); change(); });
      parts.push(box('propertySet', t('idsed.pset'), f, 'propertySet', { required: true, list: 'bc-ied-psets' }), box('baseName', t('idsed.property'), f, 'baseName', { required: true }),
        el('label', { className: 'bc-ied-f' }, t('idsed.datatype'), type), box('value', t('idsed.value'), f, 'value', { base: () => baseFor(f.dataType, spec.ifcVersion) }));
    } else if (f.kind === 'classification') parts.push(box('system', t('idsed.system'), f, 'system', { required: true }), box('value', t('idsed.value'), f, 'value'));
    else if (f.kind === 'material') parts.push(box('value', t('idsed.material'), f, 'value'));
    else {
      if (!f.entity) f.entity = { name: null, predefinedType: null };
      const rels = ['', ...RELATIONS, ...(f.relation && !RELATIONS.includes(f.relation) ? [f.relation] : [])];
      parts.push(el('label', { className: 'bc-ied-f' }, t('idsed.relation'), select({ 'data-ied-relation': '' }, rels.map((r) => [r, r || t('idsed.relation.any')]), f.relation, t('idsed.relation'), (v) => { f.relation = v; change(); })),
        box('name', t('idsed.partof.class'), f.entity, 'name', classOpts), box('predefinedType', t('idsed.predefined'), f.entity, 'predefinedType'));
    }
    const tools = [];
    if (req && f.kind !== 'entity') {
      const allowed = f.kind === 'partOf' ? ['required', 'prohibited'] : CARDS;
      const values = allowed.includes(f.cardinality) ? allowed : [...allowed, f.cardinality];
      tools.push(select({ 'data-ied-card': '' }, values.map((c) => [c, t('idsed.req.' + c)]), f.cardinality, t('idsed.req.label'), (v) => { f.cardinality = v; change(); }));
    }
    if (req) {
      const note = el('input', { type: 'text', className: 'bc-input field-cc', placeholder: t('idsed.instructions'), 'aria-label': t('idsed.instructions') });
      note.value = f.instructions;
      note.addEventListener('input', () => { f.instructions = note.value; change(); });
      tools.push(note);
    }
    tools.push(button(t('idsed.remove'), 'data-ied-remove-line', () => { spec[listName].splice(k, 1); renderSpec(); change(); }, 'bc-linkbtn'));
    return el('div', { className: 'bc-ied-line', 'data-ied-line': f.kind }, el('p', { className: 'bc-h' }, t('ids.facet.' + f.kind.toLowerCase())), el('div', { className: 'bc-ied-row' }, parts), el('div', { className: 'bc-ied-row' }, tools));
  }

  function facetList(spec, listName, title) {
    // the schema allows one class line in each list
    const kinds = FACET_KINDS.filter((k) => k !== 'entity' || !spec[listName].some((f) => f.kind === 'entity'));
    const add = select({ 'data-ied-addkind': listName }, kinds.map((k) => [k, t('ids.facet.' + k.toLowerCase())]), kinds[0], t('idsed.addkind'), () => {});
    return el('div', { 'data-ied-list': listName }, el('p', { className: 'bc-h' }, title),
      spec[listName].map((f, k) => facetLine(spec, listName, f, k)),
      el('div', { className: 'bc-ied-row' }, add, button(t('idsed.add.line'), 'data-ied-addline', () => { spec[listName].push(newFacet(add.value)); renderSpec(); change(); })));
  }

  function datalists(spec) {
    const sch = schemaFor(spec ? versions()[0] : 'IFC4');
    const opts = (id, values) => el('datalist', { id }, values.map((v) => el('option', { value: v })));
    const classes = Object.keys(sch.table.ent).filter((u) => sch.isA(u, 'IFCOBJECTDEFINITION') || sch.isA(u, 'IFCTYPEOBJECT')).sort();
    const cls = spec?.applicability.find((f) => f.kind === 'entity')?.name?.simple;
    const ent = (cls && sch.entity(cls)) || sch.entity('IFCELEMENT');
    return [opts('bc-ied-classes', classes), opts('bc-ied-attrs', ent ? ent.attrs.map((a) => a.name).filter((a) => !ent.derived.has(a)) : []),
      opts('bc-ied-types', Object.keys(sch.table.typ).filter((u) => sch.typeCode(u) && sch.typeCode(u) !== 'S').sort()), opts('bc-ied-psets', PSETS)];
  }

  function renderSpec() {
    const spec = data.specs[sel];
    refs.faults = null;
    if (!spec) { refs.main.replaceChildren(el('p', { className: 'bc-muted' }, t('idsed.empty'))); return; }
    const field = (prop, label, area) => {
      const i = el(area ? 'textarea' : 'input', { className: 'bc-input field-cc', 'data-ied-spec-f': prop, ...(area ? { rows: 2 } : { type: 'text' }) });
      i.value = spec[prop];
      i.addEventListener('input', () => { spec[prop] = i.value; if (prop === 'name' && refs.items[sel]) refs.items[sel].name.textContent = i.value || t('idsed.unnamed', { n: sel + 1 }); change(); });
      return el('label', { className: 'bc-ied-f' }, label, i);
    };
    const vers = [...IFC_VERSIONS, ...spec.ifcVersion.filter((v) => !IFC_VERSIONS.includes(v))].map((v) => {
      const c = el('input', { type: 'checkbox', 'data-ied-version': v });
      c.checked = spec.ifcVersion.includes(v);
      c.addEventListener('change', () => { spec.ifcVersion = c.checked ? [...spec.ifcVersion, v] : spec.ifcVersion.filter((x) => x !== v); change(); });
      return el('label', {}, c, ' ', v);
    });
    refs.faults = el('ul', { className: 'bc-note', 'data-ied-faults': '' });
    refs.counts = el('p', { 'data-ied-counts': '', 'aria-live': 'polite' });
    refs.failing = el('ul', { className: 'bc-muted', 'data-ied-failing': '' });
    refs.main.replaceChildren(
      field('name', t('idsed.spec.name')), refs.faults, refs.counts, refs.failing,
      field('description', t('idsed.info.description'), true), field('instructions', t('idsed.instructions'), true),
      el('p', { className: 'bc-ied-vers' }, el('span', { className: 'bc-muted' }, t('idsed.versions') + ' '), vers),
      el('label', { className: 'bc-ied-f' }, t('idsed.card.label'), select({ 'data-ied-speccard': '' }, CARDS.map((c) => [c, t('idsed.card.' + c)]), spec.cardinality, t('idsed.card.label'), (v) => { spec.cardinality = v; change(); })),
      facetList(spec, 'applicability', t('idsed.which')), facetList(spec, 'requirements', t('idsed.must')),
      ...datalists(spec));
    paintFaults();
    paintCounts();
  }

  function renderSide() {
    const info = INFO_FIELDS.map((k) => {
      const i = el(k === 'description' ? 'textarea' : 'input', { className: 'bc-input field-cc', 'data-ied-info': k, ...(k === 'description' ? { rows: 2 } : { type: k === 'date' ? 'date' : 'text' }) });
      // a date the file wrote another way stays visible and editable
      if (k === 'date' && data.info.date && !/^\d{4}-\d{2}-\d{2}$/.test(data.info.date)) i.type = 'text';
      i.value = data.info[k];
      i.addEventListener('input', () => { data.info[k] = i.value; change(); });
      return el('label', { className: 'bc-ied-f' }, t('idsed.info.' + k), i);
    });
    refs.items = [];
    const items = data.specs.map((s, i) => {
      const it = { name: el('span', {}, s.name || t('idsed.unnamed', { n: i + 1 })), counts: el('span', { className: 'bc-muted', 'data-ied-itemcounts': '' }), faults: el('span', { className: 'bc-muted', 'data-ied-itemfaults': '' }) };
      refs.items.push(it);
      return el('li', {}, el('button', { type: 'button', 'data-ied-item': String(i), 'aria-current': i === sel ? 'true' : 'false', onClick: () => { sel = i; renderAll(); } }, it.name, el('br'), it.counts, ' ', it.faults));
    });
    const move = (d) => { const j = sel + d; if (j < 0 || j >= data.specs.length) return; [data.specs[sel], data.specs[j]] = [data.specs[j], data.specs[sel]]; sel = j; renderAll(); change(); };
    const has = !!data.specs[sel];
    refs.docFaults = el('ul', { className: 'bc-note', 'data-ied-docfaults': '' });
    refs.side.replaceChildren(...info, refs.docFaults, el('p', { className: 'bc-h' }, t('idsed.specs')), el('ul', { className: 'bc-ied-specs' }, items),
      el('div', { className: 'bc-ied-row' },
        button(t('idsed.spec.add'), 'data-ied-spec-add', () => {
          const s = newSpec(), m = api.schema();
          if (m) s.ifcVersion = [m === 'IFC4X3' ? 'IFC4X3_ADD2' : m];
          s.applicability.push(newFacet('entity'));
          data.specs.push(s); sel = data.specs.length - 1; renderAll(); change();
        }),
        button(t('idsed.spec.copy'), 'data-ied-spec-copy', () => { const c = cleanIds({ specs: [data.specs[sel]] }).specs[0]; c.identifier = ''; data.specs.splice(sel + 1, 0, c); sel++; renderAll(); change(); }, 'btn-line btn-sm-cc', { disabled: !has }),
        button(t('idsed.up'), 'data-ied-spec-up', () => move(-1), 'btn-line btn-sm-cc', { disabled: !has || sel === 0 }),
        button(t('idsed.down'), 'data-ied-spec-down', () => move(1), 'btn-line btn-sm-cc', { disabled: !has || sel >= data.specs.length - 1 }),
        button(t('idsed.remove'), 'data-ied-spec-remove', () => { data.specs.splice(sel, 1); sel = Math.max(0, Math.min(sel, data.specs.length - 1)); renderAll(); change(); }, 'btn-line btn-sm-cc', { disabled: !has })));
  }
  function renderAll() {
    renderSide(); renderSpec(); paintFaults(); paintCounts();
  }

  // ---- questions in the window (no browser pop-ups)
  function ask(text, choices) {
    refs.ask.replaceChildren(el('span', {}, text), ...choices.map(([label, attr, fn]) => button(label, attr, () => { refs.ask.hidden = true; fn(); })));
    refs.ask.hidden = false;
  }
  function save() {
    const text = writeIds(data);
    api.download(text, fileName(), 'application/xml');
    dirty = false; keepDraft();
    refs.msg.textContent = t('idsed.saved', { file: fileName() });
  }
  async function use() {
    if (!api.canUse()) { refs.msg.textContent = t('ids.err.noifc'); return; }
    clearTimeout(timer); gen++;
    await api.use(writeIds(data), fileName());
    dirty = false; keepDraft();
    refs.msg.textContent = t('idsed.used');
  }
  function shut() {
    clearTimeout(timer); gen++;
    dlg.close();
    api.endPreview();
  }
  function close() {
    if (!dirty) return shut();
    ask(t('idsed.close.ask'), [
      [t('idsed.close.keep'), 'data-ied-close-keep', () => { keepDraft(); shut(); }],
      [t('idsed.close.discard'), 'data-ied-close-discard', () => { dirty = false; api.draftPut(''); shut(); }],
      [t('idsed.close.stay'), 'data-ied-close-stay', () => {}],
    ]);
  }

  function build() {
    if (!document.getElementById('bc-ied-css')) document.head.append(el('style', { id: 'bc-ied-css' }, CSS));
    refs = {
      side: el('div', { className: 'bc-ied-side' }), main: el('div', { className: 'bc-ied-main' }),
      ask: el('div', { className: 'bc-ied-ask', role: 'alertdialog', hidden: true, 'data-ied-ask': '' }), msg: el('span', { className: 'bc-muted', role: 'status', 'data-ied-msg': '' }),
    };
    const small = button(t('idsed.hide'), 'data-ied-small', () => { const on = dlg.classList.toggle('bc-ied-small'); small.textContent = t(on ? 'idsed.show' : 'idsed.hide'); }, 'bc-linkbtn');
    refs.use = button(t('idsed.use'), 'data-ied-use', () => use());
    dlg = el('dialog', { className: 'bc-dialog bc-ied', 'data-ied': '', 'aria-label': t('idsed.title') },
      el('div', { className: 'bc-ied-head' }, el('h2', { className: 'bc-h' }, t('idsed.title')), refs.msg,
        button(t('idsed.save'), 'data-ied-save', () => save(), 'btn-plot btn-sm-cc'), refs.use, small, button(t('ids.close'), 'data-ied-close', () => close())),
      refs.ask, el('div', { className: 'bc-ied-body' }, refs.side, refs.main));
    // typing here must not reach the model's keyboard commands
    dlg.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } });
    document.body.append(dlg);
  }

  function start(next, fileNm, changed) {
    data = next; name = fileNm; sel = 0; dirty = changed; seen = null;
    renderAll();
    refresh();
  }

  async function open(how) {
    if (opening) return;
    if (dlg?.open) { dlg.classList.remove('bc-ied-small'); dlg.querySelector('input')?.focus(); return; }
    opening = true;
    try {
      let draft = null;
      try { draft = JSON.parse((await api.draftGet()) || 'null'); } catch (e) { draft = null; }
      dlg?.remove();
      build();
      const fresh = () => {
        const cur = how === 'edit' ? api.loaded() : null;
        if (!cur) return start(newIds(), '', false);
        try { start(cleanIds(readIds(cur.text)), cur.name, false); } catch (e) { start(newIds(), '', false); refs.msg.textContent = t('ids.err.read', { msg: String(e.message || e) }); }
      };
      dlg.show();
      refs.use.disabled = !api.canUse();
      if (draft?.data) {
        data = newIds(); renderAll();
        const d = cleanIds(draft.data);
        ask(t('idsed.draft.ask', { title: d.info.title || draft.name || t('idsed.filename') }), [
          [t('idsed.draft.go'), 'data-ied-draft-go', () => start(d, String(draft.name || ''), true)],
          [t(how === 'edit' ? 'idsed.draft.loaded' : 'idsed.draft.new'), 'data-ied-draft-new', () => { api.draftPut(''); fresh(); }],
        ]);
      } else fresh();
      refs.side.querySelector('input')?.focus();
    } finally { opening = false; }
  }

  return {
    open,
    isOpen: () => !!dlg?.open,
    /** The model changed or another one is open: check again against it. */
    changedModel: () => { if (!dlg?.open || !data) return; refs.use.disabled = !api.canUse(); clearTimeout(timer); timer = setTimeout(refresh, 400); },
  };
}
