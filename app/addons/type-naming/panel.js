/* SPDX-License-Identifier: Apache-2.0 */
/**
 * panel.js — the "Type names" tab: rule set, rules per category, preview with check boxes, Apply (one undo step), export / import, the
 * convenience lock and run on open. State that lasts is in api.storage: `set` (the working rule set), `saved` ({ name: set }), `runOnOpen`.
 */
import { CATEGORIES, FIELDS, starterRule, starterSet, validateSet, previewRows, applicable, renamePlan, lockSet, unlockOk } from './lib/engine.js';
import { readTypes, renameTypes, propNames } from './lib/model.js';

export function start(api) {
  const t = api.t;
  const say = (s) => { try { api.status?.(s); } catch { /* none */ } };
  const stored = (k, d) => { const v = api.storage.get(k); return v === null || v === undefined ? d : v; };
  const S = {
    set: (() => { const v = validateSet(stored('set', null)); return v.ok ? v.set : starterSet('metric'); })(),
    saved: stored('saved', {}), runOnOpen: stored('runOnOpen', 'off'),
    unlocked: false, rows: null, picked: null, notice: '', error: '', pane: null, open: new Set(['wall']), names: [], pinNote: '',
  };
  const persist = () => { api.storage.set('set', S.set); api.storage.set('saved', S.saved); api.storage.set('runOnOpen', S.runOnOpen); };
  const locked = () => !!S.set.lock && !S.unlocked;
  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
      else if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
      else if (v === true) e.setAttribute(k, ''); else e.setAttribute(k, v);
    }
    for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return e;
  };
  const again = () => {   // a change event fired by the blur of a removed input must not start a second render inside the first
    if (!S.pane) return;
    if (S.busy) { S.again = true; return; }
    S.busy = true;
    try { S.pane.replaceChildren(); render(S.pane); } finally { S.busy = false; }
    if (S.again) { S.again = false; again(); }
  };
  const edit = (fn) => { if (locked()) { S.error = t('err.locked'); return again(); } fn(); S.rows = null; S.picked = null; persist(); again(); };
  const readNow = () => { try { return api.model.read((w) => readTypes(w)); } catch { return null; } };

  const refreshRows = () => {
    const r = readNow();
    if (!r) { S.rows = null; S.error = t('err.nomodel'); return null; }
    S.names = propNames(r.records);
    S.rows = previewRows(r.records, S.set, S.picked ? { checked: S.picked } : {});
    if (!S.picked) S.picked = new Set(S.rows.filter((x) => x.checked).map((x) => x.id));
    return r;
  };
  async function applyNow(onlyIds = null) {
    const r = readNow();
    if (!r) { S.error = t('err.nomodel'); return 0; }
    const rows = previewRows(r.records, S.set, onlyIds ? { checked: onlyIds } : {});
    const steps = renamePlan(rows, r.records);
    if (!steps.length) return 0;
    let n = 0;
    await api.model.write(t('cmd.undo'), (w) => { n = renameTypes(w, steps); return n; });
    return applicable(rows).length;
  }

  function fileIn(label, accept, onText) {
    const i = el('input', { type: 'file', accept, class: 'form-control form-control-sm', 'aria-label': label, 'data-tn-file': '' });
    i.addEventListener('change', async () => { const f = i.files && i.files[0]; if (f) { try { onText(await f.text()); } catch (e) { S.error = e.message; again(); } } });
    return i;
  }
  const download = (name, text) => { const a = el('a', { download: name, href: URL.createObjectURL(new Blob([text], { type: 'application/json' })) }); document.body.append(a); a.click(); a.remove(); };
  const btn = (label, on, extra = {}) => el('button', { type: 'button', class: 'btn-line btn-sm-cc', on: { click: on }, ...extra }, label);
  const sel = (opts, value, on, extra = {}) => el('select', { class: 'form-select form-select-sm', on: { change: (e) => on(e.target.value) }, ...extra }, opts.map(([v, l]) => el('option', { value: v, selected: v === value }, l)));
  const txt = (value, on, extra = {}) => el('input', { type: 'text', class: 'form-control form-control-sm', value: value ?? '', on: { change: (e) => on(e.target.value) }, ...extra });
  const chk = (label, value, on, extra = {}) => el('label', { class: 'form-check-label d-flex align-items-center gap-1' }, el('input', { type: 'checkbox', class: 'form-check-input mt-0', checked: !!value, on: { change: (e) => on(e.target.checked) }, ...extra }), label);
  const dis = () => (locked() ? { disabled: true } : {});
  const sec = (title, ...body) => el('section', { class: 'mb-3' }, el('h6', { class: 'mb-1', text: title }), body);

  // ---- parts
  function lockBlock() {
    const pin = el('input', { type: 'password', class: 'form-control form-control-sm', autocomplete: 'off', 'aria-label': t('lock.pin'), 'data-tn-pin': '', placeholder: t('lock.pin') });
    const row = [];
    if (locked()) {
      row.push(el('p', { class: 'mb-1', text: t('lock.locked') }), pin, btn(t('lock.unlock'), async () => {
        if (await unlockOk(S.set, pin.value)) { S.unlocked = true; S.error = ''; S.notice = t('lock.unlocked'); } else S.error = t('lock.wrong');
        again();
      }, { 'data-tn-unlock': '' }));
    } else if (S.set.lock) {
      row.push(btn(t('lock.lock'), () => { S.unlocked = false; again(); }, { 'data-tn-lockagain': '' }), btn(t('lock.remove'), () => { const { lock, ...rest } = S.set; S.set = rest; S.unlocked = false; persist(); S.notice = t('lock.off.say'); again(); }, { 'data-tn-unlockall': '' }));
    } else {
      row.push(pin, btn(t('lock.set'), async () => {
        try { S.set = await lockSet(S.set, pin.value); S.unlocked = true; persist(); S.notice = t('lock.on.say'); S.error = ''; } catch (e) { S.error = t('lock.short'); }
        again();
      }, { 'data-tn-lockset': '' }));
    }
    return sec(t('lock.title'), el('p', { class: 'small text-muted mb-1', 'data-tn-locknote': '', text: t('lock.note') }), el('div', { class: 'd-flex flex-wrap gap-1 align-items-center' }, row));
  }
  function setBlock() {
    const names = Object.keys(S.saved).sort();
    const pick = sel([['', '…'], ...names.map((n) => [n, n])], '', () => {}, { 'data-tn-saved': '', 'aria-label': t('set.saved') });
    return sec(t('set.title'),
      el('div', { class: 'd-flex flex-wrap gap-1 mb-1' },
        btn(t('set.starter.metric'), () => edit(() => { S.set = { ...starterSet('metric'), name: t('set.starter.name.metric') }; S.notice = t('set.started.say', { name: S.set.name }); }), { 'data-tn-starter': 'metric', ...dis() }),
        btn(t('set.starter.imperial'), () => edit(() => { S.set = { ...starterSet('imperial'), name: t('set.starter.name.imperial') }; S.notice = t('set.started.say', { name: S.set.name }); }), { 'data-tn-starter': 'imperial', ...dis() })),
      el('div', { class: 'd-flex gap-1 mb-1' }, txt(S.set.name, (v) => { S.set.name = v.slice(0, 80); persist(); }, { 'aria-label': t('set.name'), 'data-tn-setname': '', ...dis() }),
        btn(t('set.save'), () => { const n = (S.set.name || t('set.default-name')).trim(); S.saved[n] = JSON.parse(JSON.stringify(S.set)); persist(); S.notice = t('set.saved.say', { name: n }); again(); }, { 'data-tn-save': '' })),
      names.length ? el('div', { class: 'd-flex gap-1 mb-1' }, pick,
        btn(t('set.load'), () => { const n = pick.value; const v = n && validateSet(S.saved[n]); if (v && v.ok) edit(() => { S.set = v.set; S.notice = t('set.loaded.say', { name: n }); }); }, { 'data-tn-load': '', ...dis() }),
        btn(t('set.delete'), () => { const n = pick.value; if (n && S.saved[n]) { delete S.saved[n]; persist(); S.notice = t('set.deleted.say', { name: n }); again(); } }, { 'data-tn-delete': '' }))
        : el('p', { class: 'small text-muted mb-1', text: t('set.none') }),
      el('div', { class: 'd-flex flex-wrap gap-1 align-items-center' },
        btn(t('set.export'), () => download((S.set.name || 'type-naming').replace(/[^\w.-]+/g, '-') + '.json', JSON.stringify(S.set, null, 2) + '\n'), { 'data-tn-export': '' }),
        locked() ? null : fileIn(t('set.import'), '.json,application/json', (text) => {
          const v = validateSet(text);
          if (!v.ok) { S.error = t('err.' + v.error); return again(); }
          S.set = v.set; S.unlocked = false; S.rows = null; S.picked = null; S.error = ''; S.notice = t('set.imported', { name: v.set.name }); persist(); again();
        })));
  }
  function unitsBlock() {
    const s = S.set;
    const replText = (s.replacements || []).map((p) => p.find + ' -> ' + p.replace).join('\n');
    return sec(t('units.title'),
      el('div', { class: 'row g-1 mb-1' },
        el('div', { class: 'col-7' }, el('label', { class: 'small' }, t('units.units'), sel([['metric', t('units.metric')], ['imperial', t('units.imperial')]], s.units, (v) => edit(() => { s.units = v; }), { 'data-tn-units': '', ...dis() }))),
        el('div', { class: 'col-5' }, el('label', { class: 'small' }, t('units.round'), el('input', { type: 'number', min: 0, max: 4, step: 1, class: 'form-control form-control-sm', value: s.round, 'data-tn-round': '', ...dis(), on: { change: (e) => edit(() => { s.round = Math.max(0, Math.min(4, parseInt(e.target.value, 10) || 0)); }) } })))),
      chk(t('units.showUnit'), s.showUnit, (v) => edit(() => { s.showUnit = v; }), { 'data-tn-showunit': '', ...dis() }),
      chk(t('units.colorNames'), s.colorNames, (v) => edit(() => { s.colorNames = v; }), { 'data-tn-colornames': '', ...dis() }),
      el('label', { class: 'small mt-1 d-block' }, t('repl.title'), el('textarea', { class: 'form-control form-control-sm', rows: 3, 'data-tn-repl': '', ...dis(), on: { change: (e) => edit(() => {
        s.replacements = e.target.value.split('\n').map((l) => { const i = l.indexOf('->'); return i < 0 ? null : { find: l.slice(0, i).trim(), replace: l.slice(i + 2).trim() }; }).filter((p) => p && p.find);
      }) } }, replText)),
      el('p', { class: 'small text-muted mb-0', text: t('repl.hint') }));
  }
  const TYPES_FOR = (cat) => (cat === 'group' ? ['text', 'name', 'prop', 'field', 'number'] : FIELDS[cat] ? ['text', 'name', 'field', 'number'] : ['text', 'family', 'name', 'prop', 'total', 'layers']);
  function tokenRow(cat, rule, tok, i, key = 'tokens') {
    const list = rule[key];
    const mv = (d) => edit(() => { const j = i + d; if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]]; });
    const head = el('div', { class: 'd-flex gap-1 align-items-center mb-1' },
      sel(TYPES_FOR(cat).map((x) => [x, t('tok.' + x)]), tok.type, (v) => edit(() => { list[i] = { type: v, ...(v === 'layers' ? { sep: ' + ', format: '{t} {mat}', mergeFormat: '{n}x{t} {mat}', merge: true, order: 'outside-in' } : {}), ...(v === 'text' ? { text: '' } : {}), ...(v === 'prop' ? { name: '' } : {}), ...(v === 'field' ? { field: FIELDS[cat][0] } : {}), ...(v === 'number' ? { start: 1, pad: 0, step: 1 } : {}) }; }), { 'data-tn-toktype': '', ...dis() }),
      txt(tok.pre ?? '', (v) => edit(() => { tok.pre = v; }), { placeholder: t('tok.before'), 'aria-label': t('tok.before'), style: 'max-width:5rem', 'data-tn-pre': '', ...dis() }),
      txt(tok.post ?? '', (v) => edit(() => { tok.post = v; }), { placeholder: t('tok.after'), 'aria-label': t('tok.after'), style: 'max-width:5rem', 'data-tn-post': '', ...dis() }),
      btn('↑', () => mv(-1), { title: t('rule.up'), 'aria-label': t('rule.up'), ...dis() }), btn('↓', () => mv(1), { title: t('rule.down'), 'aria-label': t('rule.down'), ...dis() }),
      btn('×', () => edit(() => { list.splice(i, 1); }), { title: t('rule.remove'), 'aria-label': t('rule.remove'), 'data-tn-tokdel': '', ...dis() }));
    const more = [];
    if (tok.type === 'text') more.push(txt(tok.text ?? '', (v) => edit(() => { tok.text = v; }), { 'aria-label': t('tok.value'), placeholder: t('tok.value'), 'data-tn-text': '', ...dis() }));
    if (tok.type === 'prop') {
      const id = 'tn-names-' + cat;
      more.push(el('div', { class: 'd-flex gap-2 align-items-center' }, el('input', { type: 'text', class: 'form-control form-control-sm', list: id, value: tok.name ?? '', placeholder: t('tok.propname'), 'aria-label': t('tok.propname'), 'data-tn-prop': '', ...dis(), on: { change: (e) => edit(() => { tok.name = e.target.value.trim(); }) } }),
        el('datalist', { id }, S.names.map((n) => el('option', { value: n }))), chk(t('tok.length'), tok.length, (v) => edit(() => { tok.length = v; }), { 'data-tn-length': '', ...dis() })));
    }
    if (tok.type === 'field') more.push(sel(FIELDS[cat].map((f) => [f, t('field.' + f)]), tok.field, (v) => edit(() => { tok.field = v; }), { 'aria-label': t('tok.field'), 'data-tn-field': '', ...dis() }));
    if (tok.type === 'number') {
      const num = (k, label, min, max) => el('div', { class: 'col-4' }, el('label', { class: 'small' }, label, el('input', { type: 'number', min, max, step: 1, class: 'form-control form-control-sm', value: tok[k] ?? 0, [`data-tn-num-${k}`]: '', ...dis(), on: { change: (e) => edit(() => { tok[k] = Math.max(min, Math.min(max, parseInt(e.target.value, 10) || 0)); }) } })));   // i18n-ignore: attribute name (a test selector)
      more.push(el('div', { class: 'row g-1' }, num('start', t('num.start'), 0, 1000000), num('pad', t('num.pad'), 0, 8), num('step', t('num.step'), 1, 1000)));
    }
    if (tok.type === 'layers') {
      more.push(el('div', { class: 'row g-1' },
        el('div', { class: 'col-4' }, el('label', { class: 'small' }, t('tok.layers.sep'), txt(tok.sep, (v) => edit(() => { tok.sep = v; }), { 'data-tn-lsep': '', ...dis() }))),
        el('div', { class: 'col-4' }, el('label', { class: 'small' }, t('tok.layers.format'), txt(tok.format, (v) => edit(() => { tok.format = v; }), { 'data-tn-lfmt': '', ...dis() }))),
        el('div', { class: 'col-4' }, el('label', { class: 'small' }, t('tok.layers.mergeFormat'), txt(tok.mergeFormat, (v) => edit(() => { tok.mergeFormat = v; }), { 'data-tn-lmfmt': '', ...dis() }))),
        el('div', { class: 'col-6' }, chk(t('tok.layers.merge'), tok.merge, (v) => edit(() => { tok.merge = v; }), { 'data-tn-lmerge': '', ...dis() })),
        el('div', { class: 'col-6' }, sel([['outside-in', t('tok.layers.out')], ['inside-out', t('tok.layers.in')]], tok.order, (v) => edit(() => { tok.order = v; }), { 'aria-label': t('tok.layers.order'), 'data-tn-lorder': '', ...dis() }))),
      el('p', { class: 'small text-muted mb-0', text: t('tok.layers.fields') }));
    }
    return el('div', { class: 'border rounded p-1 mb-1', 'data-tn-token': tok.type }, head, more);
  }
  function ruleBlock(cat) {
    const rule = S.set.rules[cat] || (S.set.rules[cat] = { ...(starterRule(cat) || { prefix: '', suffix: '', tokens: [] }), enabled: false });   // a set from before this kind of thing: its rule is there, switched off
    const d = el('details', { class: 'mb-1', 'data-tn-cat': cat, open: S.open.has(cat) },
      el('summary', { class: 'fw-semibold' }, t('cat.' + cat), rule.enabled ? ' ✓' : ''));
    d.addEventListener('toggle', () => { if (d.open) S.open.add(cat); else S.open.delete(cat); });
    d.append(chk(t('rule.enabled'), rule.enabled, (v) => edit(() => { rule.enabled = v; S.open.add(cat); }), { 'data-tn-enabled': cat, ...dis() }),
      el('div', { class: 'row g-1 my-1' },
        el('div', { class: 'col-6' }, el('label', { class: 'small' }, t('rule.prefix'), txt(rule.prefix, (v) => edit(() => { rule.prefix = v; S.open.add(cat); }), { 'data-tn-prefix': cat, ...dis() }))),
        el('div', { class: 'col-6' }, el('label', { class: 'small' }, t('rule.suffix'), txt(rule.suffix, (v) => edit(() => { rule.suffix = v; S.open.add(cat); }), { 'data-tn-suffix': cat, ...dis() })))),
      el('div', { class: 'small fw-semibold' }, t('rule.tokens')),
      ...rule.tokens.map((tok, i) => tokenRow(cat, rule, tok, i)),
      btn(t('rule.add'), () => edit(() => { rule.tokens.push({ type: 'text', text: '' }); S.open.add(cat); }), { 'data-tn-addtok': cat, ...dis() }));
    if (cat === 'sheet') {
      rule.numberTokens ||= [];
      d.append(el('div', { class: 'small fw-semibold mt-2' }, t('rule.numtokens')),
        el('div', { class: 'row g-1 my-1' },
          el('div', { class: 'col-6' }, el('label', { class: 'small' }, t('rule.prefix'), txt(rule.numberPrefix ?? '', (v) => edit(() => { rule.numberPrefix = v; S.open.add(cat); }), { 'data-tn-numprefix': '', ...dis() }))),
          el('div', { class: 'col-6' }, el('label', { class: 'small' }, t('rule.suffix'), txt(rule.numberSuffix ?? '', (v) => edit(() => { rule.numberSuffix = v; S.open.add(cat); }), { 'data-tn-numsuffix': '', ...dis() })))),
        ...rule.numberTokens.map((tok, i) => tokenRow(cat, rule, tok, i, 'numberTokens')),
        btn(t('rule.add'), () => edit(() => { rule.numberTokens.push({ type: 'text', text: '' }); S.open.add(cat); }), { 'data-tn-addnumtok': '', ...dis() }),
        el('p', { class: 'small text-muted mb-0', text: t('rule.numnote') }));
    }
    return d;
  }
  function previewBlock() {
    const body = [btn(t('pv.run'), () => { S.picked = null; S.notice = ''; S.error = ''; refreshRows(); again(); }, { 'data-tn-preview': '' })];
    const rows = S.rows;
    if (rows) {
      if (!rows.length) body.push(el('p', { class: 'small mt-2', 'data-tn-pvempty': '', text: Object.values(S.set.rules).some((r) => r.enabled) ? t('pv.empty') : t('pv.norules') }));
      else {
        const n = rows.filter((r) => r.checked).length;
        const setAll = (v) => { S.picked = new Set(v ? rows.filter((r) => r.status !== 'same' && r.status !== 'empty').map((r) => r.id) : []); refreshRowsKeep(); again(); };
        body.push(el('div', { class: 'd-flex flex-wrap gap-1 align-items-center my-2' },
          btn(t('pv.all'), () => setAll(true), { 'data-tn-all': '' }), btn(t('pv.none'), () => setAll(false), { 'data-tn-none': '' }),
          el('span', { class: 'small text-muted', 'data-tn-count': '', text: t('pv.count', { n, total: rows.length }) })));
        body.push(el('table', { class: 'table table-sm align-middle mb-2', 'data-tn-table': '' },
          el('thead', {}, el('tr', {}, el('th', { class: 'small', scope: 'col', text: t('pv.head.use') }), el('th', { class: 'small', scope: 'col', text: t('pv.head.names') }))),
          el('tbody', {}, rows.map((r) => el('tr', { 'data-tn-row': r.id, 'data-tn-status': r.status, class: r.status === 'same' || r.status === 'empty' ? 'text-muted opacity-50' : (r.status === 'dup' ? 'table-warning' : '') },
            el('td', { style: 'width:2rem' }, el('input', { type: 'checkbox', class: 'form-check-input', checked: r.checked, disabled: r.status === 'same' || r.status === 'empty', 'aria-label': t('pv.head.use') + ' ' + r.oldName, on: { change: (e) => { S.picked = new Set(S.picked); if (e.target.checked) S.picked.add(r.id); else S.picked.delete(r.id); refreshRowsKeep(); again(); } } })),
            el('td', { style: 'overflow-wrap:anywhere' },
              el('div', { class: 'small text-muted', 'data-tn-old': '', text: r.category === 'sheet' ? (r.oldNumber + ' ' + r.oldName).trim() : r.oldName }),
              el('div', { class: r.status === 'same' ? '' : 'fw-semibold', 'data-tn-new': '', text: r.category === 'sheet' ? (r.newNumber + ' ' + r.newName).trim() : r.newName }),
              el('div', { class: 'small' }, t('cat.' + r.category), r.status === 'dup' ? ' · ' + t(r.category === 'sheet' ? 'pv.dup.sheet' : 'pv.dup') : r.status === 'same' ? ' · ' + t('pv.same') : r.status === 'empty' ? ' · ' + t('pv.empty.name') : '')))))));
        body.push(btn(t('pv.apply', { n }), async () => {
          try {
            const done = await applyNow(new Set(S.picked));
            S.notice = t('pv.applied', { n: done }); S.error = ''; say(S.notice);
          } catch (e) { S.error = t('err.write', { message: e.message }); }
          S.rows = null; S.picked = null; refreshRows(); again();
        }, { 'data-tn-apply': '', disabled: n === 0 }));
      }
    }
    return sec(t('pv.title'), body);
  }
  const refreshRowsKeep = () => { const r = readNow(); if (r) S.rows = previewRows(r.records, S.set, { checked: S.picked }); };
  function runBlock() {
    return sec(t('run.title'), sel([['off', t('run.off')], ['preview', t('run.preview')], ['apply', t('run.apply')]], S.runOnOpen, (v) => { S.runOnOpen = v; persist(); }, { 'data-tn-runonopen': '', 'aria-label': t('run.title') }),
      el('p', { class: 'small text-muted mb-0', text: t('run.hint') }));
  }
  function render(pane) {
    S.pane = pane;
    pane.append(el('div', { class: 'p-2', 'data-type-naming': '' },
      el('p', { class: 'small text-muted', text: t('intro') }),
      S.error ? el('div', { class: 'alert alert-warning py-1 small', role: 'alert', 'data-tn-error': '', text: S.error }) : null,
      S.notice ? el('div', { class: 'alert alert-info py-1 small', role: 'status', 'data-tn-notice': '', text: S.notice }) : null,
      previewBlock(), setBlock(), unitsBlock(),
      sec(t('rule.tokens'), CATEGORIES.map(ruleBlock)),
      runBlock(), lockBlock()));
  }
  api.ui.panelTab({ id: 'type-naming', title: t('tab'), render });

  // ---- run on open: the first look at each model that opens
  let lastName;
  // a model that is still loading is read again until two looks, a moment apart, agree: only then are the rules run
  const settle = (name, last, tries) => setTimeout(() => {
    const cur = api.model.current();
    if (!cur) { if (tries < 150) settle(name, '', tries + 1); return; }   // the model is between two files: wait
    if (cur.name !== name) return;   // another model came in meanwhile: its own change event starts its own wait
    const r = readNow(), sig = r ? r.records.map((x) => x.id + x.name).join('|') : '';
    if (!r || !sig || sig !== last) { /* nothing readable yet, or still changing */ if (tries < 150) settle(name, sig, tries + 1); return; }
    onOpen().catch((e) => { S.error = t('err.write', { message: e.message }); api.log?.('run on open', e); again(); });   // i18n-ignore: developer log
  }, 400);
  const onOpen = async () => {
    if (S.runOnOpen === 'off') return;
    const r = readNow();
    if (!r) return;
    const rows = previewRows(r.records, S.set);
    const todo = rows.filter((x) => x.checked);
    if (!todo.length) return;   // a model with nothing to change: nothing happens
    if (S.runOnOpen === 'apply') {
      try { const n = await applyNow(new Set(todo.map((x) => x.id))); if (n) { S.notice = t('run.done', { n }); say(S.notice); } } catch (e) { S.error = t('err.write', { message: e.message }); }
    } else { S.rows = rows; S.picked = new Set(todo.map((x) => x.id)); S.notice = t('run.ready', { n: todo.length }); say(S.notice); }
    again();
  };
  api.model.onChange(() => {
    const cur = api.model.current();
    const name = cur ? cur.name : null;
    if (name === lastName) return;
    lastName = name;
    if (name !== null) settle(name, '', 0);
  });
  { const c0 = api.model.current(); if (c0) { lastName = c0.name; settle(c0.name, '', 0); } }   // a model is already open when the add-on is switched on
  api.commands?.add('preview', () => { refreshRows(); again(); }, { label: t('cmd.preview') });
  window.__typeNaming = { state: S, api };   // i18n-ignore: a handle for the page test
  api.onDeactivate?.(() => { delete window.__typeNaming; });
}
