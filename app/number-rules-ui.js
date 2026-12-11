/* SPDX-License-Identifier: Apache-2.0 */
/**
 * number-rules-ui.js: Tools › Number by rule (MW.291): the dialog. Rules and counting: number-rules.js; reading and writing the model: number-rules-model.js.
 *   mountNumberRules({ ST, el, t, status, afterEdit, renderChanges, pick(id), selectedIds() }) → { open(), state() }
 *   open()  dialog [data-nr-dialog]: class [data-nr-class] (+ [data-nr-classtext]), scope [data-nr-scope] (+ level [data-nr-level]), pattern [data-nr-pattern]
 *           with the pieces to insert [data-nr-piece], order [data-nr-order] (+ property [data-nr-orderprop]), restart [data-nr-restart], the two options
 *           [data-nr-keep] / [data-nr-like], the saved rules [data-nr-saved] with name [data-nr-name], Save rule [data-nr-save] and Delete rule
 *           [data-nr-delete]; the preview table [data-nr-table] (old, new, flags; a click selects the element), the line [data-nr-say], Apply [data-nr-apply].
 *   Apply writes every changed mark in ONE undo step and is refused while two elements would get the same mark or the pattern is wrong.
 * A hidden opener [data-nr-open] is the command's button (the registry clicks it), as in the other tool panels.
 */
import { collect, marksOp, readSavedRules, saveRulesOp } from './number-rules-model.js';
import { planNumbers, parsePattern, cleanRule, cleanRules, LIMITS } from './number-rules.js';
import { ModelWriter } from './model-write.js';

const CLASSES = [['IFCDOOR', 'nr.class.door'], ['IFCWINDOW', 'nr.class.window'], ['IFCCOLUMN', 'nr.class.column'], ['IFCBEAM', 'nr.class.beam'], ['IFCWALL', 'nr.class.wall'], ['IFCFURNISHINGELEMENT', 'nr.class.furniture'], ['IFCSLAB', 'nr.class.slab'], ['', 'nr.class.other']];
const PIECES = [['{counter 1 1 3}', 'nr.piece.counter'], ['{letter}', 'nr.piece.letter'], ['{level}', 'nr.piece.level'], ['{room}', 'nr.piece.room'], ['{roomTo}', 'nr.piece.roomTo'], ['{type}', 'nr.piece.type'], ['{grid}', 'nr.piece.grid'], ['{prop Pset_DoorCommon.FireRating}', 'nr.piece.prop']];

export function mountNumberRules({ ST, el, t, status, afterEdit = () => {}, renderChanges = () => {}, pick = () => {}, selectedIds = () => [] }) {
  const editor = () => (ST.mode === 'ifc' && ST.model && ST.editor?.mid != null ? ST.editor : null);
  const S = { rule: cleanRule({ pattern: 'D-{counter 1 1 3}', keepExisting: true }), plan: null, found: null, saved: [], name: '', levels: [], classText: '' };
  let dlg = null, refs = {}, timer = 0;

  const writer = () => { const e = editor(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  const guidsOfSelection = () => { const e = editor(); if (!e) return []; const out = []; for (const id of selectedIds()) { try { const g = e.api.GetLine(e.mid, id, false)?.GlobalId?.value; if (g) out.push(g); } catch (x) { /* a key that is not a line */ } } return out; };
  const errText = (er) => t(er.key, er.fill || {});

  function recompute() {
    const e = editor();
    if (!e) { S.plan = null; return; }
    const rule = S.rule;
    const pr = parsePattern(rule.pattern);
    if (pr.errors.length) { S.plan = { rows: [], dups: [], errors: pr.errors, counts: { total: 0, changed: 0, dup: 0, kept: 0 } }; S.found = null; return; }
    try { S.found = collect(e, { cls: rule.cls, scope: rule.scope, level: rule.level, guids: guidsOfSelection(), pattern: rule.pattern, orderProp: rule.orderProp }); }
    catch (err) { console.error(err); S.found = null; S.plan = { rows: [], dups: [], errors: [{ key: 'nr.err.read', fill: {} }], counts: { total: 0, changed: 0, dup: 0, kept: 0 } }; return; }
    S.levels = S.found.levels;
    S.byGuid = new Map(S.found.elements.map((x) => [x.guid, x]));
    S.plan = planNumbers(rule, S.found.elements, { taken: S.found.taken });
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(() => { recompute(); render(); }, 120); };

  function render() {
    if (!dlg) return;
    const P = S.plan, R = refs;
    R.table.replaceChildren();
    const sayLines = [];
    if (!editor()) sayLines.push(t('model.needs.ifc'));
    if (P?.errors.length) sayLines.push(...P.errors.map(errText));
    else if (P) {
      if (!P.counts.total) sayLines.push(t('nr.none'));
      else {
        sayLines.push(t('nr.summary', { n: P.counts.total, changed: P.counts.changed, kept: P.counts.kept }));
        if (P.dups.length) sayLines.push(t('nr.dups', { n: P.counts.dup, marks: P.dups.slice(0, 5).join(', ') + (P.dups.length > 5 ? ' …' : '') }));
      }
      const head = el('tr', {}, ...['nr.col.element', 'nr.col.level', 'nr.col.old', 'nr.col.new', ''].map((k) => el('th', { scope: 'col' }, k ? t(k) : '')));
      R.table.append(el('thead', {}, head));
      const body = el('tbody', {});
      for (const r of P.rows.slice(0, 500)) {
        const e = S.byGuid.get(r.guid);
        const tr = el('tr', { className: (r.dup ? 'is-dup ' : '') + (r.changed ? 'is-changed' : ''), 'data-nr-row': r.guid, tabIndex: 0 },
          el('td', {}, (e?.typeName || e?.cls || '') + (e?.room ? ' · ' + e.room : '')), el('td', {}, e?.levelName || ''), el('td', {}, r.old || ''),
          el('td', { className: 'bc-nr-new' }, r.mark), el('td', {}, r.dup ? t('nr.flag.dup') : r.kept ? t('nr.flag.kept') : r.like ? t('nr.flag.like') : ''));
        const go = () => { if (e) pick(e.id); };
        tr.addEventListener('click', go); tr.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') go(); });
        body.append(tr);
      }
      R.table.append(body);
      if (P.rows.length > 500) sayLines.push(t('nr.more', { n: P.rows.length - 500 }));
    }
    R.say.textContent = sayLines.join(' ');
    R.apply.disabled = !P || !!P.errors.length || !P.counts.total || !!P.dups.length || !P.counts.changed;
    // fields follow the rule
    const rule = S.rule;
    const known = CLASSES.some(([v]) => v && v === rule.cls);
    R.cls.value = known ? rule.cls : '';
    R.clsText.hidden = known; if (!known && document.activeElement !== R.clsText) R.clsText.value = rule.cls;
    R.scope.value = rule.scope;
    R.levelWrap.hidden = rule.scope !== 'level';
    R.level.replaceChildren(...S.levels.map((l) => el('option', { value: l.guid }, l.name)));
    if (rule.level && S.levels.some((l) => l.guid === rule.level)) R.level.value = rule.level; else if (S.levels[0]) { rule.level = S.levels[0].guid; R.level.value = rule.level; }
    if (document.activeElement !== R.pattern) R.pattern.value = rule.pattern;
    R.order.value = rule.order; R.orderProp.hidden = rule.order !== 'prop'; if (document.activeElement !== R.orderProp) R.orderProp.value = rule.orderProp;
    R.restart.value = rule.restart; R.keep.checked = rule.keepExisting; R.like.checked = rule.sameForLike;
    R.saved.replaceChildren(el('option', { value: '' }, t('nr.saved.new')), ...S.saved.map((r) => el('option', { value: r.name }, r.name)));
    R.saved.value = S.saved.some((r) => r.name === S.name) ? S.name : '';
    if (document.activeElement !== R.name) R.name.value = S.name;
    R.del.disabled = !S.saved.some((r) => r.name === S.name);
  }

  function apply() {
    const e = editor();
    if (!e || !S.plan || S.plan.errors.length || S.plan.dups.length) return;
    try { e.modelChange(marksOp(S.plan.rows), { label: t('nr.label'), verb: t('nr.verb') }); }
    catch (err) { status(err?.key ? t(err.key, err.fill || {}) : String(err?.message || err), true); return; }
    renderChanges(); afterEdit();
    status(t('nr.done', { n: S.plan.counts.changed }));
    recompute(); render();
  }
  function saveRule() {
    const e = editor();
    const name = refs.name.value.trim().slice(0, LIMITS.name);
    if (!e || !name) { refs.say.textContent = t('nr.err.name'); return; }
    const list = S.saved.filter((r) => r.name.toLowerCase() !== name.toLowerCase());
    list.push({ name, ...cleanRule(S.rule), level: S.rule.scope === 'level' ? S.rule.level : '' });
    try { e.modelChange(saveRulesOp(list), { label: t('nr.label.save'), verb: t('nr.verb.save') }); } catch (err) { refs.say.textContent = err?.key ? t(err.key, err.fill || {}) : String(err?.message || err); return; }
    renderChanges(); afterEdit();
    S.name = name; S.saved = readSaved(); render();
    status(t('nr.saved.done', { name }));
  }
  function deleteRule() {
    const e = editor();
    if (!e || !S.name) return;
    const list = S.saved.filter((r) => r.name !== S.name);
    try { e.modelChange(saveRulesOp(list), { label: t('nr.label.save'), verb: t('nr.verb.delete') }); } catch (err) { refs.say.textContent = String(err?.message || err); return; }
    renderChanges(); afterEdit();
    S.name = ''; S.saved = readSaved(); render();
  }
  const readSaved = () => { const w = writer(); return w ? readSavedRules(w) : []; };
  function useSaved(name) {
    const r = S.saved.find((x) => x.name === name);
    S.name = name || '';
    if (r) { S.rule = cleanRule(r); S.rule.keepExisting = r.keepExisting === true; }
    later(); render();
  }

  function build() {
    const sel = (attr, opts, onChange) => { const s = el('select', { className: 'bc-mb-select field-cc', [attr]: '' }, ...opts.map(([v, l]) => el('option', { value: v }, l))); s.addEventListener('change', () => onChange(s.value)); return s; };
    const field = (label, ...kids) => el('label', { className: 'bc-nr-field' }, el('span', {}, label), ...kids);
    const set = (patch) => { S.rule = cleanRule({ ...S.rule, ...patch }); later(); };
    refs.saved = sel('data-nr-saved', [['', t('nr.saved.new')]], useSaved);
    refs.name = el('input', { type: 'text', className: 'bc-input field-cc', 'data-nr-name': '', maxLength: LIMITS.name, placeholder: t('nr.name.ph'), 'aria-label': t('nr.name'), autocomplete: 'off' });
    refs.name.addEventListener('input', () => { S.name = refs.name.value; });
    refs.cls = sel('data-nr-class', CLASSES.map(([v, k]) => [v, t(k)]), (v) => set({ cls: v || 'IFCPRODUCT' }));
    refs.clsText = el('input', { type: 'text', className: 'bc-input field-cc', 'data-nr-classtext': '', placeholder: 'IFCSANITARYTERMINAL', 'aria-label': t('nr.class.text'), maxLength: 60, autocomplete: 'off', hidden: true });
    refs.clsText.addEventListener('input', () => set({ cls: refs.clsText.value || 'IFCPRODUCT' }));
    refs.scope = sel('data-nr-scope', [['model', t('nr.scope.model')], ['level', t('nr.scope.level')], ['selection', t('nr.scope.selection')]], (v) => set({ scope: v }));
    refs.level = sel('data-nr-level', [], (v) => set({ level: v }));
    refs.levelWrap = field(t('nr.level'), refs.level); refs.levelWrap.hidden = true;
    refs.pattern = el('input', { type: 'text', className: 'bc-input field-cc', 'data-nr-pattern': '', maxLength: LIMITS.pattern, 'aria-label': t('nr.pattern'), autocomplete: 'off', spellcheck: false });
    refs.pattern.addEventListener('input', () => set({ pattern: refs.pattern.value }));
    refs.piece = sel('data-nr-piece', [['', t('nr.piece.add')], ...PIECES.map(([v, k]) => [v, t(k)])], (v) => { if (!v) return; refs.pattern.value += v; refs.piece.value = ''; set({ pattern: refs.pattern.value }); refs.pattern.focus(); });
    refs.order = sel('data-nr-order', [['reading', t('nr.order.reading')], ['across', t('nr.order.across')], ['prop', t('nr.order.prop')]], (v) => set({ order: v }));
    refs.orderProp = el('input', { type: 'text', className: 'bc-input field-cc', 'data-nr-orderprop': '', placeholder: 'Pset_DoorCommon.FireRating', 'aria-label': t('nr.order.propname'), maxLength: 140, autocomplete: 'off', hidden: true });
    refs.orderProp.addEventListener('input', () => set({ orderProp: refs.orderProp.value }));
    refs.restart = sel('data-nr-restart', [['never', t('nr.restart.never')], ['level', t('nr.restart.level')], ['text', t('nr.restart.text')]], (v) => set({ restart: v }));
    const check = (attr, label, key) => { const c = el('input', { type: 'checkbox', className: 'bc-check', [attr]: '' }); c.addEventListener('change', () => set({ [key]: c.checked })); return [c, el('label', { className: 'bc-nr-check' }, c, ' ', label)]; };
    const [keep, keepL] = check('data-nr-keep', t('nr.keep'), 'keepExisting'), [like, likeL] = check('data-nr-like', t('nr.like'), 'sameForLike');
    refs.keep = keep; refs.like = like;
    refs.table = el('table', { className: 'bc-table bc-nr-table', 'data-nr-table': '' });
    refs.say = el('p', { className: 'bc-muted', role: 'status', 'data-nr-say': '' });
    refs.apply = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-nr-apply': '', onClick: apply }, t('nr.apply'));
    refs.save = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-nr-save': '', onClick: saveRule }, t('nr.save'));
    refs.del = el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'data-nr-delete': '', onClick: deleteRule }, t('nr.delete'));
    dlg = el('dialog', { className: 'bc-dialog bc-nr-dialog', 'data-nr-dialog': '', 'aria-labelledby': 'bc-nr-h' },
      el('h2', { className: 'bc-h', id: 'bc-nr-h' }, t('nr.title')), el('p', { className: 'bc-muted' }, t('nr.lede')),
      el('div', { className: 'bc-nr-grid' },
        field(t('nr.saved'), refs.saved), field(t('nr.name'), refs.name),
        field(t('nr.class'), refs.cls, refs.clsText), field(t('nr.scope'), refs.scope), refs.levelWrap,
        field(t('nr.pattern'), refs.pattern), field(t('nr.piece'), refs.piece),
        field(t('nr.order'), refs.order, refs.orderProp), field(t('nr.restart'), refs.restart),
        el('div', { className: 'bc-nr-checks' }, keepL, likeL)),
      refs.say,
      el('div', { className: 'bc-nr-scroll' }, refs.table),
      el('p', { className: 'bc-lib-actions' }, refs.apply, refs.save, refs.del,
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-nr-close': '', onClick: () => dlg.close() }, t('nr.close'))));
    dlg.addEventListener('close', () => { clearTimeout(timer); dlg.remove(); dlg = null; refs = {}; });
  }

  function open() {
    if (!editor()) { status(t('model.needs.ifc'), true); return null; }
    if (dlg) return dlg;
    S.saved = readSaved();
    build();
    document.body.append(dlg);
    recompute(); render();
    dlg.showModal();
    return dlg;
  }
  // the command's button: the registry clicks it from every menu style
  const opener = el('button', { type: 'button', hidden: true, tabIndex: -1, 'data-nr-open': '', 'aria-hidden': 'true', onClick: () => open() });
  (document.querySelector('.bc') || document.body).append(opener);
  return { open, state: () => ({ rule: S.rule, plan: S.plan, saved: S.saved, open: !!dlg }), recompute: () => { recompute(); render(); }, set: (patch) => { S.rule = cleanRule({ ...S.rule, ...patch }); recompute(); render(); } };
}
