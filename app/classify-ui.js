/* SPDX-License-Identifier: Apache-2.0 */
/**
 * classify-ui.js — classification codes in the page (0.10 BK.94, session bk-content-10). The rules are ./classify/classify.js, the
 * file side classify-model.js / classify-ops.js; this is only the page.
 *
 *   mountClassify({ modelUi, t, status }) → { decorate(container, ids), openProject(), packs() }
 *
 * 1. Properties › Classification [data-cls]: for each system the project uses (all three while none is chosen) a code box
 *    [data-cls-code=<system>] with the title beside it [data-cls-title], where the code comes from [data-cls-from] (this element, its
 *    type, the project default) and, when a code list is loaded, matches to pick from [data-cls-hits]. "Applies to" [data-cls-target]:
 *    this element or its type (every element of the type). A code can always be typed, list or no list. Codes of any other system the
 *    file carries are shown, not edited [data-cls-others].
 * 2. Model bar › Data › Classification [data-cls-open] → the project's dialog [data-cls-project]: which systems the project uses
 *    [data-cls-use=<system>], what code list each has and under what licence, Load a table (CSV) [data-cls-load=<system>] for an
 *    office's own licensed table (kept in this browser only: classify.packs in localStorage), default codes by class
 *    [data-cls-defaults], codes in the schedules [data-cls-schedules].
 * 3. Schedules: one column per system in use on doors, windows, walls by type and rooms when the project says so.
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { val } from './ifc-util.js';
import { SYSTEMS, systemById, readPack, packFromCsv, packIndex, codeLooksRight, readDefaults, cleanCode } from './classify/classify.js';
import { classificationIndex, codesOf, readProjectClassification, effectiveCodes } from './classify-model.js';
import { setClassification, setProjectClassification, acceptProposals, declineProposals, changeProposal } from './classify-ops.js';
import { openProposals, proposalKey } from './classify-propose.js';
import { anyByGuid } from './classify-model.js';
import { addClassificationColumns, offerClassGroups } from './classify-schedule.js';
import { createDictionaryClient, dictionaryOn, cleanUri } from './classify/dictionary-client.js';
import { dictionaryNames, dictionaryCodes } from './classify-model.js';
import { setDictionaryClass, addDictionaryProperties } from './classify-dictionary.js';
import { drawDictionary, newDictionaryState } from './dictionary-ui.js';

const STORE = 'bimcraft.classify.packs';
const DATA = new URL('./classify/data/', import.meta.url);

export function mountClassify({ modelUi, t, status, focus = null, picked = () => [] }) {
  let A = null;
  const T = (k, v) => t('classify.' + k, v);
  const W = () => (A.ed() ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  const sysName = (id) => systemById(id)?.name || id;
  // MW.1463: the data dictionary. One client for the page; it asks nothing while the switch is off (dictionaryOn).
  const client = createDictionaryClient({ fetch: (u, o) => window.fetch(u, o), enabled: dictionaryOn });
  const lookup = newDictionaryState();
  const pickedGuids = () => { const w = W(); return w ? picked().map((id) => val(w.api.GetLine(w.mid, id, false)?.GlobalId)).filter(Boolean) : []; };

  // ---------------------------------------------------------------------------------------------- the code lists (data, loaded when needed)
  const P = { bundled: [], own: [], defaults: {}, index: packIndex([]), loading: null, loaded: false, catalogue: null };
  const readOwn = () => { try { const j = JSON.parse(localStorage.getItem(STORE) || '[]'); return (Array.isArray(j) ? j : []).map((p) => readPack(p)).filter((r) => r.ok).map((r) => r.pack); } catch (e) { return []; } };
  const writeOwn = () => { try { localStorage.setItem(STORE, JSON.stringify(P.own)); return true; } catch (e) { return false; } };
  const reindex = () => { P.index = packIndex([...P.own, ...P.bundled]); };   // an office's own table is read first
  P.own = readOwn(); reindex();
  const getJson = async (name) => { const r = await fetch(new URL(name, DATA)); if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); };
  /** The bundled tables: the catalogue first (small), then the tables themselves. Loaded once, on first need. */
  function loadBundled() {
    if (P.loading) return P.loading;
    P.loading = (async () => {
      try {
        P.catalogue = await getJson('index.json');
        const got = await Promise.all((P.catalogue.packs || []).map((p) => getJson(p.file).then(readPack).catch(() => ({ ok: false }))));
        P.bundled = got.filter((r) => r.ok).map((r) => r.pack);
        for (const s of SYSTEMS) if (s.bundled) { try { const d = readDefaults(await getJson('defaults-' + s.id + '.json')); if (d) P.defaults[s.id] = d; } catch (e) { /* no defaults for it */ } }
      } catch (e) { P.catalogue = P.catalogue || { packs: [] }; }
      P.loaded = true; reindex();
      if (last.container?.isConnected && last.container.querySelector('[data-cls]')) decorate(last.container, last.ids);
    })();
    return P.loading;
  }

  // ---------------------------------------------------------------------------------------------- Properties
  const last = { container: null, ids: [] };
  let userOpen = null;
  function decorate(container, ids) {
    last.container = container; last.ids = ids;
    container.querySelector('[data-cls]')?.remove();
    const w = W();
    if (!w || !ids || !ids.length) return;
    let rec, ix, all;
    try { rec = readProjectClassification(w); ix = classificationIndex(w); all = ids.map((id) => ({ id, guid: val(w.api.GetLine(w.mid, id, false)?.GlobalId), c: codesOf(w, id, ix) })).filter((x) => x.guid); }
    catch (e) { return; }
    if (!all.length) return;
    if (!P.loading) loadBundled();
    const systems = rec.systems.length ? rec.systems : SYSTEMS.map((s) => s.id);
    const hasType = all.some((x) => x.c.typeId);
    const target = el('select', { className: 'bc-mb-select field-cc', 'data-cls-target': '', 'aria-label': T('target') },
      el('option', { value: 'element' }, T(all.length > 1 ? 'target.elements' : 'target.element')), ...(hasType ? [el('option', { value: 'type' }, T('target.type'))] : []));
    const rows = [];
    for (const sys of systems) {
      const eff = all.map((x) => x.c.effective[sys] || null);
      const same = eff.every((e) => (e?.code || '') === (eff[0]?.code || ''));
      const cur = same ? eff[0] : null;
      const input = el('input', { type: 'text', className: 'bc-input', value: cur?.code || '', maxLength: 60, placeholder: same ? systemById(sys).example : T('varies'), autocomplete: 'off', spellcheck: false, 'data-cls-code': sys, 'aria-label': T('code.of', { system: sysName(sys) }) });
      const title = el('span', { className: 'bc-sub', 'data-cls-title': sys }, cur?.title || P.index.find(sys, cur?.code)?.title || '');
      const from = el('span', { className: 'bc-muted', 'data-cls-from': sys, 'data-from': cur?.from || '' }, cur ? T('from.' + cur.from) : (same ? '' : T('varies')));
      const hits = el('ul', { className: 'bc-counts', 'data-cls-hits': sys, hidden: true });
      const hint = el('p', { className: 'bc-muted', 'data-cls-hint': sys, hidden: true });
      const apply = (code, ttl) => {
        code = cleanCode(code);
        const where = target.value === 'type' ? 'type' : 'element';
        const known = P.index.find(sys, code);
        let why = null;
        A.commit(setClassification(all.map((x) => x.guid), { system: sys, code, title: ttl ?? known?.title ?? '', target: where }), { label: T('label'), verb: t('model.verb.changed'), onError: (e, wtext) => { why = /^classify\./.test(e.key || '') ? t(e.key) : wtext || e.message; } });
        if (why) status(why, true);
        else status(code ? T('done', { system: sysName(sys), code }) : T('cleared', { system: sysName(sys) }));
      };
      const showHits = () => {
        const q = input.value.trim();
        const list = q && P.index.has(sys) ? P.index.search(sys, q, 12) : [];
        hits.replaceChildren(...list.map((h) => el('li', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-hit': h.code, onClick: () => { input.value = h.code; hits.hidden = true; apply(h.code, h.title); } }, h.code), el('span', {}, ' ' + h.title))));
        hits.hidden = !list.length;
        const odd = q && !codeLooksRight(sys, q), unknown = q && P.index.has(sys) && !P.index.find(sys, q);
        hint.textContent = odd ? T('hint.shape', { system: sysName(sys), example: systemById(sys).example }) : unknown ? T('hint.notinlist') : '';
        hint.hidden = !hint.textContent;
      };
      input.addEventListener('input', showHits);
      input.addEventListener('change', () => { if (input.value.trim() !== (cur?.code || '') || (cur && cur.from !== 'element' && target.value === 'element' && input.value.trim() === '')) apply(input.value); });
      input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); input.blur(); } if (e.key === 'Escape') { input.value = input.defaultValue; hits.hidden = true; input.blur(); } });
      const clear = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-clear': sys, title: T('clear.title'), disabled: !all.some((x) => (target.value === 'type' ? x.c.type[sys] : x.c.own[sys])), onClick: () => apply('') }, T('clear'));
      target.addEventListener('change', () => { clear.disabled = !all.some((x) => (target.value === 'type' ? x.c.type[sys] : x.c.own[sys])); });
      rows.push(el('dt', {}, sysName(sys)), el('dd', {}, input, ' ', clear, el('div', {}, title, title.textContent && from.textContent ? ' · ' : '', from), hits, hint));
    }
    const others = [...new Map(all.flatMap((x) => x.c.others).map((o) => [o.systemName + '|' + o.code, o])).values()];
    const linked = [...new Map(all.flatMap((x) => x.c.linked || []).map((o) => [o.systemName + '|' + o.code + '|' + o.location, o])).values()];
    const tableNote = systems.map((sys) => {
      const s = systemById(sys), n = P.index.count(sys);
      return el('li', { 'data-cls-list': sys, 'data-rows': String(n) }, sysName(sys) + ': ' + (n ? T('list.loaded', { n }) : s.bundled && !P.loaded ? T('list.loading') : T('list.none')));
    });
    const nProposed = countProposed();
    badge();
    const box = el('details', { className: 'bc-set', 'data-cls': '', 'data-count': String(all.length), open: userOpen ?? (linked.length > 0 || systems.some((s) => all.some((x) => x.c.effective[s])) || rec.systems.length > 0) },
      el('summary', {}, T('title')),
      el('p', { className: 'bc-muted' }, rec.systems.length ? T('intro.project', { systems: rec.systems.map(sysName).join(', ') }) : T('intro.none')),
      el('label', { className: 'bc-dlg-field' }, T('target'), target),
      el('dl', { className: 'bc-dl' }, ...rows),
      others.length ? el('p', { className: 'bc-muted', 'data-cls-others': '' }, T('others') + ' ' + others.map((o) => (o.systemName || '?') + ' ' + o.code).join(', ')) : null,
      linked.length ? el('ul', { 'data-cls-linked': '' }, ...linked.map((o) => { const url = cleanUri(o.location), words = (o.systemName || '?') + (o.edition ? ' ' + o.edition : '') + ': ' + o.code + (o.title ? ' ' + o.title : ''); return el('li', { 'data-cls-entry': o.code }, url ? el('a', { href: url, target: '_blank', rel: 'noopener', title: url }, words) : words); })) : null,
      dictionaryOn() ? el('p', { className: 'bc-lib-actions' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-dict-open': '', onClick: () => openProject('dictionary') }, T('dict.open'))) : null,
      el('ul', { className: 'bc-muted', 'data-cls-lists': '' }, ...tableNote),
      el('p', { className: 'bc-lib-actions' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-project-open': '', onClick: () => openProject() }, T('project.open')),
        nProposed ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-proposed-open': '', onClick: () => openProject('proposed') }, T('tab.proposed', { n: nProposed })) : null));
    box.addEventListener('toggle', () => { userOpen = box.open; });   // stays as the person left it while they pick other elements
    const at = container.querySelector('[data-ra]') || container.querySelector('[data-model-props]') || container.querySelector('.bc-prop-name, [data-pick-count]');
    if (at) at.after(box); else container.append(box);
  }

  // ---------------------------------------------------------------------------------------------- 0.14 MW.517: codes an assistant proposed
  /** The open proposals as rows: { key, guid, system, code, title, reason, by, at, name, cls }. Text from the file and the assistant: shown with textContent only. */
  function proposedRows() {
    const w = W();
    if (!w) return [];
    let list = [];
    try {
      const find = anyByGuid(w);
      list = openProposals(w).map((p) => { const id = find(p.guid), l = id ? w.api.GetLine(w.mid, id, false) : null; return { ...p, key: proposalKey(p), name: String(val(l?.Name) ?? ''), cls: String(l?.constructor?.name || '').replace(/^Ifc/i, '') }; });
    } catch (e) { list = []; }
    return list;
  }
  const countProposed = () => proposedRows().length;
  const labelTab = (b) => { const n = countProposed(); b.textContent = T('tab.proposed', { n }); b.dataset.count = String(n); };
  const badge = () => { const b = A?.root?.querySelector('[data-cls-open]'); if (!b) return; const n = countProposed(); let s = b.querySelector('[data-cls-badge]'); if (!n) { s?.remove(); return; } if (!s) { s = el('span', { className: 'bc-badge', 'data-cls-badge': '' }); b.append(s); } s.textContent = String(n); s.title = T('badge.title', { n }); };
  function drawProposed(pane, tab, dlg) {
    const rows = proposedRows();
    labelTab(tab);
    const wrap = [];
    const redraw = () => drawProposed(pane, tab, dlg);
    const done = (text, bad) => { status(text, bad); badge(); redraw(); if (last.container?.isConnected) decorate(last.container, last.ids); };
    const accept = (list) => {
      if (!list.length) return;
      let why = null;
      A.commit(acceptProposals(list.map((r) => r.key)), { label: T('proposed.label', { n: list.length }), verb: t('model.verb.changed'), onError: (e, wtext) => { why = /^classify\./.test(e.key || '') ? t(e.key) : wtext || e.message; } });
      done(why || T('proposed.accepted', { n: list.length }), !!why);
    };
    const decline = (list) => { if (!list.length) return; declineProposals(A.ed(), list.map((r) => r.key)); A.refresh?.(); done(T('proposed.declined', { n: list.length })); };
    const change = (r, code, title) => {
      const known = P.index.find(r.system, code);
      if (P.index.has(r.system) && !known) { status(T('proposed.notintable', { code }), true); return; }
      changeProposal(A.ed(), r.key, known?.code || code, known?.title || title || '');
      done(T('proposed.changed', { code: known?.code || code }));
    };
    const picker = (r, box) => {
      const input = el('input', { type: 'text', className: 'bc-input', maxLength: 60, value: r.code, autocomplete: 'off', spellcheck: false, 'data-cls-change-code': r.key, 'aria-label': T('proposed.change.label') });
      const hits = el('ul', { className: 'bc-counts', 'data-cls-change-hits': '' });
      const show = () => { const q = input.value.trim(), list = q && P.index.has(r.system) ? P.index.search(r.system, q, 8) : []; hits.replaceChildren(...list.map((h) => el('li', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-change-hit': h.code, onClick: () => change(r, h.code, h.title) }, h.code), el('span', {}, ' ' + h.title)))); };
      input.addEventListener('input', show);
      input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); change(r, input.value.trim(), ''); } if (e.key === 'Escape') { box.replaceChildren(); } });
      box.replaceChildren(input, ' ', el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-change-ok': r.key, onClick: () => change(r, input.value.trim(), '') }, T('proposed.change.ok')), hits);
      show(); input.focus();
    };
    if (!rows.length) {
      wrap.push(el('p', { className: 'bc-muted', 'data-cls-empty': '' }, T('proposed.empty')));
    } else {
      wrap.push(el('p', { className: 'bc-lib-actions' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-accept-all': '', onClick: () => accept(rows) }, T('proposed.accept.all', { n: rows.length })), ' ',
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-decline-all': '', onClick: () => decline(rows) }, T('proposed.decline.all'))));
      const groups = new Map();
      for (const r of rows) { const k = r.system + '|' + r.code + '|' + (r.uri || ''); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
      for (const [gk, list] of groups) {
        const head = list[0], box = el('div', {});
        wrap.push(el('section', { className: 'bc-set', 'data-cls-group': head.code, 'data-system': head.system, 'data-count': String(list.length) },
          el('p', {}, el('strong', {}, head.code), ' ' + (head.title ? head.title + ' ' : ''), el('span', { className: 'bc-muted' }, '(' + (head.dict ? head.dict.name + ' ' + head.dict.version : sysName(head.system)) + ', ' + T('proposed.n', { n: list.length }) + ')')),
          el('p', { className: 'bc-lib-actions' },
            el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-group-show': head.code, onClick: () => { const n = focus ? focus(list.map((r) => r.guid)) : 0; status(T('proposed.shown', { n })); } }, T('proposed.show')), ' ',
            el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-group-accept': head.code, onClick: () => accept(list) }, T('proposed.accept')), ' ',
            el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-group-decline': head.code, onClick: () => decline(list) }, T('proposed.decline'))),
          el('ul', { className: 'bc-counts' }, ...list.map((r) => {
            const slot = el('div', {});
            return el('li', { 'data-cls-row': r.guid, 'data-code': r.code },
              el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-row-show': r.guid, title: T('proposed.show.title'), onClick: () => { const n = focus ? focus([r.guid]) : 0; status(T('proposed.shown', { n })); } }, (r.name || r.guid) + (r.cls ? ' · ' + r.cls : '')),
              el('span', { className: 'bc-muted' }, (r.reason ? ' ' + r.reason : '') + ' · ' + T('proposed.by', { by: r.by })), ' ',
              el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-row-accept': r.guid, onClick: () => accept([r]) }, T('proposed.accept')), ' ',
              r.dict ? null : el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-row-change': r.guid, onClick: () => picker(r, slot) }, T('proposed.change')), r.dict ? null : ' ',
              el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-row-decline': r.guid, onClick: () => decline([r]) }, T('proposed.decline')), slot);
          }))));
      }
    }
    pane.replaceChildren(...wrap);
  }

  // ---------------------------------------------------------------------------------------------- the project's dialog
  async function openProject(tab = 'systems') {
    const w = W();
    if (!w) { status(T('err.nomodel'), true); return; }
    await loadBundled();
    const rec = readProjectClassification(w);
    const dlg = el('dialog', { className: 'bc-dialog bc-dialog-wide', 'aria-label': T('project.title'), 'data-cls-project': '', style: 'max-height:92vh;overflow:auto' });
    const error = el('p', { className: 'bc-error', role: 'alert' });
    const use = {}, sections = [];
    const defaults = el('input', { type: 'checkbox', checked: rec.defaults, 'data-cls-defaults': '' });
    const schedules = el('input', { type: 'checkbox', checked: rec.schedules, 'data-cls-schedules': '' });
    const draw = () => {
      sections.length = 0;
      for (const s of SYSTEMS) {
        use[s.id] = use[s.id] || el('input', { type: 'checkbox', checked: rec.systems.includes(s.id), 'data-cls-use': s.id });
        const bundled = P.bundled.filter((p) => p.system === s.id), own = P.own.filter((p) => p.system === s.id);
        const file = el('input', { type: 'file', accept: '.csv,.tsv,.txt,text/csv', hidden: true, 'data-cls-file': s.id });
        file.addEventListener('change', async () => {
          const f = file.files?.[0]; file.value = '';
          if (!f) return;
          const r = packFromCsv(await f.text(), { system: s.id, name: f.name.replace(/\.[a-z0-9]+$/i, ''), source: f.name });
          if (!r.ok) { error.textContent = T('load.err.' + (['rows', 'many', 'big'].includes(r.error) ? r.error : 'rows')); return; }
          P.own = P.own.filter((p) => p.id !== r.pack.id).concat(r.pack);
          if (!writeOwn()) { P.own = P.own.filter((p) => p.id !== r.pack.id); error.textContent = T('load.err.store'); return; }
          error.textContent = ''; reindex(); draw(); if (last.container?.isConnected) decorate(last.container, last.ids);
          status(T('load.done', { n: r.pack.rows.length, system: s.name, skipped: r.skipped }));
        });
        sections.push(el('section', { className: 'bc-set', 'data-cls-system': s.id, 'data-bundled': s.bundled ? '1' : '0' },
          el('label', {}, use[s.id], ' ', el('strong', {}, s.name), ' ', el('span', { className: 'bc-muted' }, s.publisher)),
          bundled.length
            ? el('div', { 'data-cls-bundled': s.id },
              el('p', {}, T('bundled.yes', { n: bundled.reduce((a, p) => a + p.rows.length, 0) })),
              el('ul', {}, ...bundled.map((p) => el('li', {}, p.name + ', ' + p.edition + ' (' + p.rows.length + ')'))),
              el('p', { className: 'bc-muted' }, T('bundled.licence', { licence: bundled[0].source.licence, publisher: s.publisher, fetched: bundled[0].source.fetched }) + ' ',
                el('a', { href: bundled[0].source.url, target: '_blank', rel: 'noopener' }, T('bundled.source')), ' · ', el('a', { href: bundled[0].source.licence_url, target: '_blank', rel: 'noopener' }, bundled[0].source.licence)),
              el('p', { className: 'bc-muted' }, T('bundled.older')))
            : el('p', { className: 'bc-muted', 'data-cls-nobundle': s.id }, s.bundled ? T('bundled.failed') : T('bundled.no', { publisher: s.publisher })),
          own.length ? el('ul', { 'data-cls-own': s.id }, ...own.map((p) => el('li', {}, T('own.row', { name: p.name, n: p.rows.length }) + ' ',
            el('button', { type: 'button', className: 'shell-x', title: T('own.remove'), 'aria-label': T('own.remove'), 'data-cls-remove': p.id, onClick: () => { P.own = P.own.filter((x) => x.id !== p.id); writeOwn(); reindex(); draw(); } }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }))))) : null,
          el('p', { className: 'bc-lib-actions' }, file, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-load': s.id, title: T('load.title'), onClick: () => file.click() }, T('load')))));
      }
      body.replaceChildren(...sections);
    };
    const body = el('div', {});
    const save = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-save': '', onClick: () => {
      const systems = SYSTEMS.map((s) => s.id).filter((id) => use[id].checked);
      const defaultCodes = {}, editions = {};
      for (const id of systems) {
        const d = P.defaults[id];
        if (defaults.checked && d) defaultCodes[id] = Object.fromEntries(Object.entries(d.classes).map(([cls, code]) => [cls, [code, P.index.find(id, code)?.title || '']]));
        const ed = P.bundled.find((p) => p.system === id && p.id === (d?.pack || ''))?.edition || P.own.find((p) => p.system === id)?.edition || '';
        if (ed) editions[id] = ed;
      }
      let why = null;
      A.commit(setProjectClassification({ version: 1, systems, defaults: defaults.checked && Object.keys(defaultCodes).length > 0, schedules: schedules.checked, defaultCodes, editions }), { label: T('project.label'), verb: t('model.verb.changed'), onError: (e, wtext) => { why = /^classify\./.test(e.key || '') ? t(e.key) : wtext || e.message; } });
      if (why) { error.textContent = why; return; }
      dlg.close(); status(systems.length ? T('project.done', { systems: systems.map(sysName).join(', ') }) : T('project.done.none'));
    } }, T('project.save'));
    const paneSystems = el('div', { 'data-cls-pane': 'systems' }, el('p', {}, T('project.intro')), body,
      el('p', {}, el('label', {}, defaults, ' ' + T('defaults'))), el('p', { className: 'bc-muted' }, T('defaults.note')),
      el('p', {}, el('label', {}, schedules, ' ' + T('schedules'))),
      error, el('p', { className: 'bc-lib-actions' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cls-cancel': '', onClick: () => dlg.close() }, T('cancel')), save));
    // 0.14 MW.517: the second tab, the codes an assistant proposed
    const paneProposed = el('div', { 'data-cls-pane': 'proposed', hidden: true });
    const tabSystems = el('button', { type: 'button', className: 'btn-line btn-sm-cc', role: 'tab', 'data-cls-tab': 'systems', onClick: () => show('systems') }, T('tab.systems'));
    const tabProposed = el('button', { type: 'button', className: 'btn-line btn-sm-cc', role: 'tab', 'data-cls-tab': 'proposed', onClick: () => show('proposed') });
    // MW.1463: the third tab, the data dictionary, only while its switch is on
    const useDict = dictionaryOn();
    const paneDict = useDict ? el('div', { 'data-cls-pane': 'dictionary', hidden: true }) : null;
    const tabDict = useDict ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', role: 'tab', 'data-cls-tab': 'dictionary', onClick: () => show('dictionary') }, T('tab.dictionary')) : null;
    const report = (opFn, label, done) => {
      let why = null, added = null;
      A.commit(opFn, { label, verb: t('model.verb.changed'), onError: (e, wtext) => { why = /^classify\./.test(e.key || '') ? t(e.key) : wtext || e.message; } });
      const text = why || done;
      status(text, !!why);
      if (last.container?.isConnected) decorate(last.container, last.ids);
      return text;
    };
    const showDict = () => drawDictionary({ pane: paneDict, T: (k, v) => T('dict.' + k, v), client, S: lookup, lang: document.documentElement.lang || 'en', picked: pickedGuids, status,
      apply: (dictionary, entry, guids) => report(setDictionaryClass(guids, { dictionary, entry }), T('dict.label'), T('dict.done', { code: entry.code, n: guids.length })),
      addProps: (dictionary, properties, guids) => report(addDictionaryProperties(guids, { dictionary, properties }), T('dict.label.props'), T('dict.done.props', { n: guids.length })) });
    const show = (which) => {
      paneSystems.hidden = which !== 'systems'; paneProposed.hidden = which !== 'proposed';
      if (paneDict) { const was = paneDict.hidden; paneDict.hidden = which !== 'dictionary'; if (which === 'dictionary' && was) showDict(); }
      for (const b of [tabSystems, tabProposed, ...(tabDict ? [tabDict] : [])]) { const on = b.dataset.clsTab === which; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.classList.toggle('is-on', on); }
      if (which === 'proposed') drawProposed(paneProposed, tabProposed, dlg);
    };
    labelTab(tabProposed);
    dlg.append(el('h2', { className: 'bc-h' }, T('project.title')), el('p', { className: 'bc-lib-actions', role: 'tablist' }, ...[tabSystems, tabProposed, tabDict].filter(Boolean)), ...[paneSystems, paneProposed, paneDict].filter(Boolean));
    dlg.addEventListener('close', () => dlg.remove());
    dlg.addEventListener('keydown', (e) => e.stopPropagation());
    draw(); A.root.append(dlg); dlg.showModal(); show(tab === 'proposed' ? 'proposed' : tab === 'dictionary' && useDict ? 'dictionary' : 'systems');
  }

  A = modelUi.extend({
    /** 0.10 BK.94: one column per system in use, when the project asks for them. */
    scheduleColumns(all) {
      const w = W();
      if (!w) return;
      let rec; try { rec = readProjectClassification(w); } catch (e) { return; }
      // MW.1463: a dictionary whose entries elements carry is a system to group by too
      let dicts = []; try { dicts = dictionaryNames(w); } catch (e) { dicts = []; }
      if (!rec.systems.length && !dicts.length) return;
      const slug = (n) => 'dict-' + [...n].map((c) => (/[A-Za-z0-9]/.test(c) ? c.toLowerCase() : c.codePointAt(0).toString(36))).join('');
      const byId = new Map(dicts.map((n) => [slug(n), n]));
      offerClassGroups(all, { systems: [...rec.systems.map((s) => ({ id: s, name: sysName(s) })), ...dicts.map((n) => ({ id: slug(n), name: n }))], codes: (sys) => (byId.has(sys) ? dictionaryCodes(w, byId.get(sys)) : effectiveCodes(w, sys)) });   // MW.1147: "group by classification system", whatever the project setting says
      if (!rec.schedules) return;
      addClassificationColumns(all, { systems: rec.systems, codes: (sys) => effectiveCodes(w, sys), label: sysName, varies: T('varies') });
    },
    openClassification: () => openProject(),
    openProposed: () => openProject('proposed'),
    refresh() { badge(); },
  });
  A.root.querySelector('[data-cls-open]')?.addEventListener('click', () => openProject());
  return { decorate, openProject, openProposed: () => openProject('proposed'), proposed: () => proposedRows(), dictionary: () => (dictionaryOn() ? client : null), tables: async (system) => { await loadBundled(); return { table: P.index, defaults: P.defaults[system] || null }; }, badge, packs: () => ({ bundled: P.bundled.map((p) => p.id), own: P.own.map((p) => p.id), loaded: P.loaded }), load: loadBundled };
}
