/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-filters-ui.js: the Filters list of a view (MW.876): rules that colour or hide elements, kept in the model per view (view-filters.js)
 * and carried by view templates. The legend the plan, elevation, section, sheet and PDF paint with is the view's look with the filter colours
 * over it (view-looks-ui.js asks overlay()); Hidden elements are left out of the plan scene, the projected lines and the 3D view.
 *   window.bimcraftViewFilters = { rules(key), resolved(key), overlay(key, base), hiddenGuids(key), hiddenKeys(key), set(key, rules), panel(key),
 *                                  saveInTemplate(key, name), follow3d(name), syncThree(), state }
 * Order of precedence in a view: a filter's colour > the view's own look > the 3D look / Color by property of the session; an element no filter matches
 * keeps what those give it. The 3D view takes the key '3d'.
 */
import { ModelWriter } from './model-write.js';
import { readViewFilters, setViewFilters, resolveFilters, effectiveFilters, followedTemplate, setFollow3dIn, saveTemplateFiltersIn, tplKey, TESTS, MAX_RULES } from './view-filters.js';
import { readTemplates } from './views-model.js';
import { readKindTemplates } from './kind-template-store.js';
import { op } from './model-ops.js';
import { el } from './ui-util.js';

export function mountViewFilters(modelUi) {
  const R = { map: new Map(), seen: null, cache: new Map(), tpl: new Map(), threeSig: '' };
  let A = null;
  const t = (...a) => A.t(...a);
  const W = () => { const ed = A.ed(); return ed ? new ModelWriter(ed.W, ed.api, ed.mid) : null; };
  const tell = () => window.dispatchEvent(new Event('bimcraft-look'));
  function read() {
    const w = W();
    R.cache.clear(); R.tpl.clear(); R.ovl = new Map();
    try { R.map = w ? readViewFilters(w) : new Map(); } catch (e) { R.map = new Map(); }
  }
  const fresh = () => { const d = A.S.data; if (R.seen !== d) { R.seen = d; read(); } };
  const tplOf = (key) => {
    if (!R.tpl.has(key)) { const w = W(); R.tpl.set(key, w ? followedTemplate(w, key) : ''); }
    return R.tpl.get(key);
  };
  /** The rules a view uses now: its template's when it follows one that carries rules, else its own. */
  function rules(key) { fresh(); return effectiveFilters(R.map, key, tplOf(key)); }
  /** { colorOf, hidden, hiddenGuids, hits } for the view, from the property index; null when no rule is on. */
  function resolved(key) {
    const { rules: rs } = rules(key);
    if (!rs.some((r) => r.on !== false)) return null;
    const ix = window.bimcraftColor?.index?.();
    if (!ix) return null;
    if (R.ix !== ix) { R.ix = ix; R.cache.clear(); R.ovl = new Map(); }   // a rebuilt index: every answer is worked out again
    const id = key + '|' + JSON.stringify(rs);
    if (R.cache.has(id)) return R.cache.get(id);
    const r = resolveFilters(ix, rs);
    r.hiddenGuids = new Set();
    if (r.hidden.size) for (const k of r.hidden) { const g = ix.value('guid', k - ix.keyBase); if (g) r.hiddenGuids.add(g); }
    R.cache.set(id, r);
    return r;
  }
  /** The legend a view paints with: `base` (its look) with the filter colours over it. */
  function overlay(key, base) {
    const r = resolved(key);
    if (!r || !r.colorOf.size) return base;
    R.ovl = R.ovl || new Map();
    const was = R.ovl.get(key);
    if (was && was.base === base && was.r === r) return was.out;   // one legend per change, not one per redraw
    const colorOf = new Map(base && base.colorOf ? base.colorOf : []);
    for (const [k, c] of r.colorOf) colorOf.set(k, c);
    const out = base ? { ...base, look: base.look || 'filters', colorOf } : { kind: 'category', look: 'filters', keepGlass: false, legend: [], colorOf };
    R.ovl.set(key, { base, r, out });
    return out;
  }
  const hiddenGuids = (key) => resolved(key)?.hiddenGuids || null;
  const hiddenKeys = (key) => resolved(key)?.hidden || null;
  function commit(fn, label) {
    const w = W();
    if (!w) { A.host.status(t('model.needs.ifc'), true); return false; }
    let why = null;
    A.commit(op((x) => { fn(x); return { id: 0, ids: [] }; }), { label, verb: t('model.verb.changed'), onError: (e, m) => { why = m; } });
    if (why) { A.host.status(why, true); return false; }
    read(); R.threeSig = ''; syncThree(); tell();
    return true;
  }
  function set(key, rs) {
    const w = W();
    if (!w) { A.host.status(t('model.needs.ifc'), true); return false; }
    let why = null;
    A.commit(setViewFilters(key, rs), { label: t('filters.what'), verb: t('model.verb.changed'), onError: (e, m) => { why = m; } });
    if (why) { A.host.status(why, true); return false; }
    read(); R.threeSig = ''; syncThree(); tell();
    return true;
  }
  function saveInTemplate(key, name) {
    const own = R.map.get(key) || [];
    return commit((x) => saveTemplateFiltersIn(x, name, own), t('filters.what'));
  }
  const follow3d = (name) => commit((x) => setFollow3dIn(x, name), t('filters.what'));

  /** The 3D view: filter colours and Hidden keys go to the viewer (key '3d'). */
  function syncThree() {
    try {
      const v = A.host.viewer?.();
      if (!v || !v.setFilters) return;
      // FX.1315: with a rule on and a large model not read yet, the timer below applies them once it is
      if (window.bimcraftColor?.warm && rules('3d').rules.some((x) => x.on !== false) && !window.bimcraftColor.warm()) return;
      const r = resolved('3d');
      const sig = r ? [...r.colorOf].join(';') + '|' + [...r.hidden].join(',') : '';
      if (sig === R.threeSig && v === R.threeViewer) return;
      R.threeSig = sig; R.threeViewer = v;
      v.setFilters(r ? r.colorOf : null, r ? r.hidden : null);
    } catch (e) { console.error(e); }
  }

  // ---- the Filters list ----
  const fieldLabel = (f) => (f.group ? f.label : t('color.field.' + f.id));
  const nameOfKey = (key) => (key === '3d' ? t('filters.view.3d') : globalThis.bimcraftViewLooks?.openName?.(key) || key);
  function templatesFor(key) {
    const w = W(), out = [];
    if (!w) return out;
    try {
      if (/^plan:/.test(key)) for (const x of readTemplates(w)) out.push(x.name);
      else {
        const kind = key.startsWith('rcp:') ? ['rcp'] : /^(section|elevation|callout):/.test(key) ? ['section', 'elevation'] : ['3d'];
        for (const x of readKindTemplates(w)) if (kind.includes(x.kind)) out.push(x.name);
      }
    } catch (e) { console.error(e); }
    return out;
  }
  function panel(key) {
    const box = el('div', { className: 'bc-filters', 'data-view-filters': key });
    const draw = () => {
      if (!box.isConnected && box.dataset.drawn) return;
      box.dataset.drawn = '1';
      fresh();
      const eff = rules(key), own = R.map.get(key) || [], locked = !!eff.by, list = locked ? eff.rules : own;
      const ix = window.bimcraftColor?.index?.();
      const r = resolved(key);
      const kids = [el('h4', {}, t('filters.title', { view: nameOfKey(key) })), el('p', { className: 'bc-muted' }, t('filters.intro'))];
      if (locked) {
        kids.push(el('p', { className: 'bc-muted', 'data-filters-locked': eff.by }, t('filters.locked', { name: eff.by })));
        kids.push(el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-filters-copy': '', title: t('filters.copy.title'), onClick: () => set(key, eff.rules) }, t('filters.copy')));
      }
      const save = (next) => set(key, next);
      const rows = list.map((rule, i) => {
        const upd = (patch) => save(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
        const dis = locked;
        const fieldSel = el('select', { className: 'select-cc', 'data-filter-field': String(i), disabled: dis, 'aria-label': t('filters.field') });
        const fields = ix ? ix.fields : [];
        if (!fields.some((f) => f.id === rule.field)) fieldSel.append(el('option', { value: rule.field }, rule.field));
        for (const f of fields) fieldSel.append(el('option', { value: f.id }, fieldLabel(f)));
        fieldSel.value = rule.field;
        fieldSel.addEventListener('change', () => upd({ field: fieldSel.value }));
        const testSel = el('select', { className: 'select-cc', 'data-filter-test': String(i), disabled: dis, 'aria-label': t('filters.test') }, TESTS.map((x) => el('option', { value: x }, t('filters.test.' + x))));
        testSel.value = rule.test;
        testSel.addEventListener('change', () => upd({ test: testSel.value }));
        const val = el('input', { type: 'text', className: 'input-cc', value: rule.value, 'data-filter-value': String(i), disabled: dis || rule.test === 'empty', 'aria-label': t('filters.value') });
        val.addEventListener('change', () => upd({ value: val.value }));
        const nameIn = el('input', { type: 'text', className: 'input-cc', value: rule.name, placeholder: t('filters.name'), 'data-filter-name': String(i), disabled: dis, 'aria-label': t('filters.name') });
        nameIn.addEventListener('change', () => upd({ name: nameIn.value }));
        const hid = el('input', { type: 'checkbox', checked: rule.hidden, 'data-filter-hidden': String(i), disabled: dis });
        hid.addEventListener('change', () => upd(hid.checked ? { hidden: true, color: null } : { hidden: false, color: rule.color || '#d9480f' }));
        const col = el('input', { type: 'color', className: 'bc-sw-pick', value: rule.color || '#d9480f', 'data-filter-color': String(i), disabled: dis || rule.hidden, 'aria-label': t('filters.color') });
        col.addEventListener('change', () => upd({ color: col.value }));
        const on = el('input', { type: 'checkbox', checked: rule.on, 'data-filter-on': String(i), disabled: dis, 'aria-label': t('filters.on') });
        on.addEventListener('change', () => upd({ on: on.checked }));
        const move = (d) => { const n = list.slice(); const [x] = n.splice(i, 1); n.splice(i + d, 0, x); save(n); };
        const btn = (cls, attr, title, fn, off) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: String(i), title, 'aria-label': title, disabled: dis || off, onClick: fn }, el('i', { className: 'bi ' + cls, 'aria-hidden': 'true' }));
        return el('li', { className: 'bc-filter-row' }, on, nameIn, fieldSel, testSel, val, el('label', { className: 'bc-check' }, hid, ' ', t('filters.hidden')), col,
          btn('bi-arrow-up', 'data-filter-up', t('filters.up'), () => move(-1), i === 0), btn('bi-arrow-down', 'data-filter-down', t('filters.down'), () => move(1), i === list.length - 1),
          btn('bi-trash', 'data-filter-del', t('filters.delete'), () => save(list.filter((_, j) => j !== i))));
      });
      kids.push(el('ol', { className: 'bc-filter-list', 'data-filter-list': '' }, rows));
      if (!locked) {
        const firstField = ix?.fields?.find((f) => f.id === 'name') || ix?.fields?.[0];
        kids.push(el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-filter-add': '', disabled: !firstField || list.length >= MAX_RULES,
          onClick: () => save([...list, { name: '', field: firstField.id, test: 'is', value: '', color: '#d9480f', hidden: false, on: true }]) }, el('i', { className: 'bi bi-plus-lg', 'aria-hidden': 'true' }), ' ', t('filters.add')));
      }
      // the small legend: what each rule does in this view
      if (list.length) kids.push(el('ul', { className: 'bc-legend', 'data-filter-legend': '' }, list.map((rule, i) => el('li', { className: rule.on ? '' : 'is-empty' },
        el('span', { className: 'bc-sw', style: rule.hidden ? 'background:transparent;border:1px dashed currentColor' : 'background:' + rule.color }),
        el('span', { className: 'bc-lv' }, (rule.name || (ix ? (ix.fields.find((f) => f.id === rule.field) ? fieldLabel(ix.fields.find((f) => f.id === rule.field)) : rule.field) : rule.field)) + (rule.hidden ? ' · ' + t('filters.hidden') : '')),
        el('span', { className: 'n' }, String(r ? r.hits[i] : 0))))));
      // templates: put these filters into one, or (the live 3D view) follow one
      const names = templatesFor(key);
      if (names.length || key === '3d') {
        const sel = el('select', { className: 'select-cc', 'data-filter-template': '', 'aria-label': t('filters.template') }, el('option', { value: '' }, key === '3d' ? t('filters.tpl.none') : t('filters.tpl.pick')), names.map((n) => el('option', { value: n }, n)));
        const w = W();
        if (key === '3d') sel.value = w ? followedTemplate(w, '3d') : '';
        const go = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-filter-tpl-save': '', disabled: locked || !own.length, title: t('filters.tpl.save.title'), onClick: () => { if (sel.value) { saveInTemplate(key, sel.value); A.host.status(t('filters.tpl.saved', { name: sel.value })); } } }, t('filters.tpl.save'));
        kids.push(el('div', { className: 'bc-filter-tpl' }, el('label', {}, t('filters.template'), ' ', sel), key === '3d' ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-filter-tpl-follow': '', onClick: () => follow3d(sel.value) }, t('filters.tpl.follow')) : go,
          key === '3d' ? go : null));
      }
      box.replaceChildren(...kids);
    };
    draw();
    const on = () => { if (!box.isConnected && box.dataset.drawn === '2') { window.removeEventListener('bimcraft-look', on); return; } box.dataset.drawn = box.isConnected ? '2' : box.dataset.drawn; draw(); };
    window.addEventListener('bimcraft-look', on);
    return box;
  }

  /** The Color tab's Filters list: it follows the view in front (a plan, an elevation or a section on screen; else the 3D view). */
  function host() {
    const box = el('div', { className: 'bc-filters-host', 'data-view-filters-host': '' });
    const keyNow = () => globalThis.bimcraftViewLooks?.openKey?.() || '3d';
    let shown = null;
    const draw = () => { const k = keyNow(); if (k === shown && box.firstChild) return; shown = k; box.replaceChildren(panel(k)); };
    draw();
    const tick = setInterval(() => { if (!box.isConnected) { if (box.dataset.seen) clearInterval(tick); return; } box.dataset.seen = '1'; try { draw(); } catch (e) { console.error(e); } }, 700);
    return box;
  }
  A = modelUi.extend({
    refresh() { R.seen = A.S.data; read(); syncThree(); tell(); },
  });
  // the 3D view takes its filters again after a model opens or the viewer is rebuilt (a large model's index is read in slices: syncThree)
  setInterval(() => { try { syncThree(); } catch (e) { /* no model yet */ } }, 1500);   // the property index is built only when a rule needs it (MW.962)
  window.bimcraftViewFilters = { rules, resolved, overlay, hiddenGuids, hiddenKeys, set, panel, saveInTemplate, follow3d, syncThree, host, state: R, tplKey };
  return A;
}
