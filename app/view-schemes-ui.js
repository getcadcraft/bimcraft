/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-schemes-ui.js — the Project browser's schemes (MW.299). Called by views-ui.js; the model is view-schemes.js.
 *   [data-pb-schemes]        the row of scheme buttons under By kind / By folder: [data-pb-scheme=<id>] (aria-pressed), [data-pb-editschemes]
 *   [data-pb-scheme-tree]    the grouped list: headings [data-pb-sgroup=<path>] (details; the summary says its count), the rows inside
 *                            are the SAME elements By kind uses (open, rename, right-click, drag onto a sheet work as there)
 *   [data-vs-dialog]         Edit schemes: list [data-vs-pick], New / Copy / Delete, name [data-vs-name], group by [data-vs-group=0..2],
 *                            sort [data-vs-sort] [data-vs-dir], filter [data-vs-filter] [data-vs-fprop] [data-vs-fequals], count [data-vs-count]
 *   [data-vp-dialog]         Set discipline / Set tag / Set stage (the right-click of a view row): the value and the views it applies to
 * The chosen scheme is kept per browser (localStorage bimcraft.pb.scheme); By kind and By folder clear it. Dragging a view between
 * headings is not offered. Nothing here changes the model except through view-schemes.js ops (one undo step each).
 */
import { readSchemes, saveScheme, deleteScheme, setViewProps, addReadyMade, projectKey, groupViews, countMatching, DISCIPLINES, VIEW_PROPS, ALL_PROPS, SORT_BYS, SHEET_PROPS, MAX_SCHEMES } from './view-schemes.js';

const KEY = 'bimcraft.pb.scheme';
// FX.1110: "No thanks" to the two ready-made schemes is remembered in this browser, by the project's id, and is NOT written into the file: writing it
// marked an unchanged model as changed (the star in the title bar). A file that already says "offer done" (older answers) stays closed too.
const NO_KEY = 'bimcraft.pb.noOffer';
const declinedList = () => { try { const v = JSON.parse(localStorage.getItem(NO_KEY) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch (e) { return []; } };
const declinedHere = new Set();
const isDeclined = (id) => !!id && (declinedHere.has(id) || declinedList().includes(id));
const rememberDecline = (id) => { if (!id) return; declinedHere.add(id); try { localStorage.setItem(NO_KEY, JSON.stringify([id, ...declinedList().filter((x) => x !== id)].slice(0, 500))); } catch (e) { /* kept for this page only */ } };
const get = () => { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } };
const put = (v) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) { /* kept for this page only */ } };
const KIND_WORDS = { plan: 'model.pb.plans', rcp: 'model.pb.rcps', elev: 'model.pb.elevations', section: 'model.pb.sections', callout: 'model.pb.callouts', copy: 'model.pb.copies', drafting: 'model.pb.draftings' };

export function mountSchemeUi(h) {
  const { t, el, icon } = h;
  const S = { closed: new Set(), data: { schemes: [], props: {}, offered: true }, pid: '' };
  const reread = () => { try { const w = h.writer(); if (w) { S.data = readSchemes(w); S.pid = projectKey(w); } } catch (e) { /* keep what was read */ } return S.data; };
  const schemeById = (id) => S.data.schemes.find((s) => s.id === id) || null;
  const active = () => { const id = get(); return id ? schemeById(id) : null; };

  /** One record per view (key → what a scheme can group by). c = h.ctx(). */
  function records() {
    const c = h.ctx(), out = [], P = S.data.props;
    const sheetOf = (key) => { const on = c.sheetsOf(key); return on[0] ? { label: on[0].number || on[0].name || on[0].sheetId, number: on[0].number || '' } : { label: '', number: '' }; };
    const levelByGuid = new Map(c.levels.map((l) => [l.guid, l]));
    for (const key of c.keys) {
      const [pre, rest] = [key.split(':')[0], key.slice(key.indexOf(':') + 1)];
      let kind = pre, level = null, scale = 0;
      if (pre === 'plan' || pre === 'rcp') { level = levelByGuid.get(rest) || null; scale = c.planScale(rest, pre) || 0; if (pre === 'plan') kind = 'plan'; }
      else if (pre === 'elevation') kind = 'elev';
      else if (pre === 'section') kind = c.elevMarkers.has(rest) ? 'elev' : 'section';
      else if (pre === 'callout') {
        const cp = c.copies.find((x) => x.id === rest);
        kind = cp ? 'copy' : 'callout';
        const root = c.rootOf(rest); level = root ? levelByGuid.get(root.level) || null : null;
        scale = cp ? Number(cp.range?.scale) || 0 : Number(c.callouts.find((x) => x.id === rest)?.scale) || 0;
      }
      const sh = sheetOf(key), p = P[key] || {};
      out.push({ key, name: c.nameOf(key), kind, kindName: t(KIND_WORDS[kind] || 'model.pb.plans'), level: level?.guid || '', levelName: level?.name || '', elevation: level ? Number(level.elevation) : NaN, scale,
        discipline: p.discipline || '', stage: p.stage || '', tag: p.tag || '', sheet: sh.label, number: sh.number });
    }
    return out;
  }
  function sheetRecords() {
    const c = h.ctx(), P = S.data.props;
    return c.sheets.map((s) => { const p = P['sheet:' + s.id] || {}; return { isSheet: true, key: 'sheet:' + s.id, id: s.id, name: (s.number ? s.number + ' ' : '') + (s.title || ''), number: s.number || '', prefix: /^[^\s._/-]+/.exec(s.number || '')?.[0] || '', discipline: p.discipline || '', stage: p.stage || '', tag: p.tag || '', sheet: '' }; });
  }
  const propName = (p) => t('model.vs.prop.' + p);

  // ----------------------------------------------------------------------------------------------- the list under a scheme
  const pathKey = (id, path) => 'sg:' + id + ':' + path.join('/');
  /** The headings and the views under them → an array of elements for the browser's tree. rowByKey: key → the row li. */
  function tree(scheme, rowByKey) {
    const g = groupViews(records(), scheme);
    const showKind = !scheme.groupBy.includes('kind');   // the kind is said on the row when no heading says it (a plan and its ceiling plan read alike)
    const mkLeaf = (views, depth) => el('ul', { role: 'group' }, ...views.map((v) => { const li = rowByKey.get(v.key); if (!li) return null; if (showKind && !li.querySelector(':scope > [data-pb-kindtag]')) li.append(el('span', { className: 'bc-pb-tag', 'data-pb-kindtag': '' }, v.kindName)); li.setAttribute('role', 'treeitem'); li.setAttribute('aria-level', String(depth + 1)); return li; }).filter(Boolean));
    const mk = (n, path, depth) => {
      const k = pathKey(scheme.id, path), label = n.label ?? t('model.vs.none');
      const d = el('details', { 'data-pb-sgroup': path.join('/'), 'data-pb-sprop': n.prop, role: 'treeitem', 'aria-level': String(depth) },
        el('summary', { 'aria-label': t('model.vs.heading.aria', { name: label, n: n.count }) }, label + ' (' + n.count + ')'),
        n.children.length ? el('div', { className: 'bc-pb-sub' }, ...n.children.map((c, i) => mk(c, [...path, i], depth + 1))) : mkLeaf(n.views, depth));
      d.open = !S.closed.has(k);
      d.addEventListener('toggle', (e) => { if (e.target !== d) return; if (d.open) S.closed.delete(k); else S.closed.add(k); });
      return d;
    };
    const body = g.nodes.length ? g.nodes.map((n, i) => mk(n, [i], 1)) : [mkLeaf(g.views, 0)];
    const head = el('p', { className: 'bc-pb-tag', 'data-pb-scheme-count': String(g.total), role: 'status' }, t('model.vs.count', { name: scheme.name, n: g.total }));
    return [el('div', { className: 'bc-pb-scheme-tree', 'data-pb-scheme-tree': scheme.id, role: 'tree', 'aria-label': scheme.name }, head, ...body)];
  }
  /** The Sheets list under the active scheme: only the properties a sheet has group it; none left = the plain list. */
  function sheetRows(scheme, rowBySheet) {
    const recs = sheetRecords();
    const usable = scheme.groupBy.filter((p) => SHEET_PROPS.includes(p));
    if (!usable.length || !recs.length) return null;
    const g = groupViews(recs, { ...scheme, groupBy: usable, filter: 'all', sort: { by: 'number', dir: scheme.sort.dir } });
    const leaf = (views) => el('ul', { role: 'group' }, ...views.map((v) => rowBySheet.get(v.id)).filter(Boolean));
    const mk = (n, path) => {
      const k = pathKey(scheme.id, ['sheets', ...path]), label = n.label ?? t('model.vs.none');
      const d = el('details', { 'data-pb-sgroup': 'sheets/' + path.join('/'), 'data-pb-sprop': n.prop }, el('summary', { 'aria-label': t('model.vs.heading.aria', { name: label, n: n.count }) }, label + ' (' + n.count + ')'),
        n.children.length ? el('div', { className: 'bc-pb-sub' }, ...n.children.map((c, i) => mk(c, [...path, i]))) : leaf(n.views));
      d.open = !S.closed.has(k);
      d.addEventListener('toggle', (e) => { if (e.target !== d) return; if (d.open) S.closed.delete(k); else S.closed.add(k); });
      return d;
    };
    return g.nodes.map((n, i) => el('li', { className: 'bc-pb-sheetgroup' }, mk(n, [i])));
  }

  // ----------------------------------------------------------------------------------------------- the buttons
  /** The schemes row; also wires By kind / By folder to clear the scheme (the folder switch itself is not changed). */
  function toolbar(modeBar) {
    const cur = active();
    const clear = (e) => {
      if (!e.target.closest?.('[data-pb-mode]') || !get()) return;
      put('');   // a scheme is on: By kind / By folder puts the list back (the folder switch itself is unchanged)
      setTimeout(() => h.rerender(), 0);
    };
    modeBar.addEventListener('click', clear, true);
    const bar = el('div', { className: 'bc-pb-mode bc-pb-schemes', role: 'group', 'aria-label': t('model.vs.bar'), 'data-pb-schemes': '' },
      ...S.data.schemes.map((s) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pb-scheme': s.id, 'aria-pressed': cur?.id === s.id ? 'true' : 'false', title: t('model.vs.pick.title', { name: s.name }), onClick: () => { put(cur?.id === s.id ? '' : s.id); h.rerender(); } }, s.name)),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pb-editschemes': '', onClick: () => openEditor(cur?.id || null) }, icon('bi-sliders'), ' ' + t('model.vs.edit')));
    const offer = !S.data.offered && !S.data.schemes.length && !isDeclined(S.pid) ? el('p', { className: 'bc-pb-tag', 'data-pb-offer': '' }, t('model.vs.offer') + ' ',
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pb-offer-yes': '', onClick: () => { h.run(addReadyMade(), { label: t('model.vs.bar'), verb: t('model.verb.changed') }); reread(); h.rerender(); } }, t('model.vs.offer.yes')), ' ',
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pb-offer-no': '', onClick: () => { rememberDecline(S.pid); h.rerender(); } }, t('model.vs.offer.no'))) : null;
    return offer ? el('div', {}, bar, offer) : bar;
  }

  // ----------------------------------------------------------------------------------------------- Set discipline / tag / stage
  function menuExtra(key) {
    const keys = () => [key];
    return [{ heading: t('model.vs.menu') },
      { label: t('model.vs.set.discipline'), attrs: { 'data-pb-setdiscipline': key }, run: () => openSet('discipline', keys()) },
      { label: t('model.vs.set.tag'), attrs: { 'data-pb-settag': key }, run: () => openSet('tag', keys()) },
      { label: t('model.vs.set.stage'), attrs: { 'data-pb-setstage': key }, run: () => openSet('stage', keys()) }];
  }
  /** MW.630: the same three commands on a sheet row; the window lists the sheets, so several can be ticked together. */
  function sheetMenuExtra(id) {
    const keys = () => ['sheet:' + id];
    return [{ heading: t('model.vs.menu') },
      { label: t('model.vs.set.discipline'), attrs: { 'data-pb-setdiscipline': 'sheet:' + id }, run: () => openSet('discipline', keys(), true) },
      { label: t('model.vs.set.tag'), attrs: { 'data-pb-settag': 'sheet:' + id }, run: () => openSet('tag', keys(), true) },
      { label: t('model.vs.set.stage'), attrs: { 'data-pb-setstage': 'sheet:' + id }, run: () => openSet('stage', keys(), true) }];
  }
  function openSet(field, first, sheets = false) {
    reread();
    const c = h.ctx(), recs = sheets ? sheetRecords() : records(), P = S.data.props;
    const used = [...new Set(Object.values(P).map((p) => p[field]).filter(Boolean))].sort();
    const list = field === 'discipline' ? [...new Set([...DISCIPLINES, ...used])] : used;
    const dl = el('datalist', { id: 'bc-vp-list' }, ...list.map((x) => el('option', { value: x })));
    const val = el('input', { type: 'text', className: 'bc-input', maxLength: 60, list: 'bc-vp-list', 'data-vp-value': '', value: first.length === 1 ? P[first[0]]?.[field] || '' : '' });
    const boxes = recs.map((r) => { const cb = el('input', { type: 'checkbox', 'data-vp-view': r.key }); cb.checked = first.includes(r.key); return el('label', { className: 'bc-vp-row' }, cb, ' ' + r.name, P[r.key]?.[field] ? el('span', { className: 'bc-pb-tag' }, ' ' + P[r.key][field]) : null); });
    h.dialog({ 'data-vp-dialog': field }, t('model.vs.set.' + field), [h.field(t('model.vs.set.value.' + field), val), dl, el('p', { className: 'bc-muted' }, t(sheets ? 'model.vs.set.note.sheets' : 'model.vs.set.note')), el('div', { className: 'bc-vp-list', role: 'group', 'aria-label': t(sheets ? 'model.vs.set.sheets' : 'model.vs.set.views') }, ...boxes)],
      [h.btn('ok', t('model.vs.set.ok'), { 'data-vp-ok': '' }, true), h.btn('cancel', t('model.gp.cancel'))], (what) => {
        if (what !== 'ok') return null;
        const keys = [...document.querySelectorAll('[data-vp-dialog] [data-vp-view]')].filter((b) => b.checked).map((b) => b.dataset.vpView);
        if (!keys.length) return t(sheets ? 'model.vs.set.none.sheets' : 'model.vs.set.none');
        const why = h.runIn(setViewProps(keys, { [field]: val.value }), { label: t('model.vs.set.' + field), verb: t('model.verb.changed') });
        if (!why) { reread(); setTimeout(() => h.rerender(), 0); }
        return why;
      });
  }

  // ----------------------------------------------------------------------------------------------- Edit schemes
  function openEditor(startId) {
    reread();
    let draft = null;
    const blank = () => ({ id: null, name: '', groupBy: [], sort: { by: 'name', dir: 'asc' }, filter: 'all' });
    draft = startId && schemeById(startId) ? JSON.parse(JSON.stringify(schemeById(startId))) : S.data.schemes[0] ? JSON.parse(JSON.stringify(S.data.schemes[0])) : blank();
    const listBox = el('ul', { className: 'bc-vs-list', 'data-vs-list': '' });
    const name = el('input', { type: 'text', className: 'bc-input', maxLength: 60, 'data-vs-name': '' });
    const opt = (v, label) => el('option', { value: v }, label);
    const groups = [0, 1, 2].map((i) => el('select', { className: 'select-cc', 'data-vs-group': String(i) }, opt('', t('model.vs.group.none')), ...ALL_PROPS.map((p) => opt(p, propName(p)))));
    const sortBy = el('select', { className: 'select-cc', 'data-vs-sort': '' }, ...SORT_BYS.map((s) => opt(s, t('model.vs.sort.' + s))));
    const dir = el('select', { className: 'select-cc', 'data-vs-dir': '' }, opt('asc', t('model.vs.dir.asc')), opt('desc', t('model.vs.dir.desc')));
    const filter = el('select', { className: 'select-cc', 'data-vs-filter': '' }, opt('all', t('model.vs.filter.all')), opt('on-sheet', t('model.vs.filter.on')), opt('not-on-sheet', t('model.vs.filter.not')), opt('prop', t('model.vs.filter.prop')));
    const fprop = el('select', { className: 'select-cc', 'data-vs-fprop': '' }, ...VIEW_PROPS.map((p) => opt(p, propName(p))));
    const fequals = el('input', { type: 'text', className: 'bc-input', maxLength: 60, 'data-vs-fequals': '' });
    const fbox = el('div', { className: 'bc-pv-grid' }, h.field(t('model.vs.filter.prop.is'), fprop), h.field(t('model.vs.filter.equals'), fequals));
    const count = el('p', { className: 'bc-pb-tag', 'data-vs-count': '', role: 'status' });
    const read = () => {
      const by = groups.map((g) => g.value).filter(Boolean).filter((p, i, a) => a.indexOf(p) === i);
      return { id: draft.id, name: name.value, groupBy: by, sort: { by: sortBy.value, dir: dir.value }, filter: filter.value === 'prop' ? { prop: fprop.value, equals: fequals.value } : filter.value };
    };
    const refresh = () => {
      fbox.hidden = filter.value !== 'prop';
      try { const n = countMatching(records(), { ...read(), filter: read().filter }); count.textContent = t('model.vs.preview', { n, total: records().length }); } catch (e) { count.textContent = ''; }
    };
    const fill = () => {
      name.value = draft.name; groups.forEach((g, i) => { g.value = draft.groupBy[i] || ''; });
      sortBy.value = draft.sort.by; dir.value = draft.sort.dir;
      if (draft.filter && typeof draft.filter === 'object') { filter.value = 'prop'; fprop.value = draft.filter.prop; fequals.value = draft.filter.equals; } else { filter.value = draft.filter || 'all'; fequals.value = ''; }
      for (const b of listBox.querySelectorAll('[data-vs-pick]')) b.setAttribute('aria-current', b.dataset.vsPick === draft.id ? 'true' : 'false');
      refresh();
    };
    const drawList = () => {
      listBox.replaceChildren(...S.data.schemes.map((s) => el('li', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-vs-pick': s.id, onClick: () => { draft = JSON.parse(JSON.stringify(s)); fill(); } }, s.name))), ...(!draft.id ? [el('li', { className: 'bc-pb-tag' }, t('model.vs.unsaved'))] : []));
    };
    for (const x of [name, ...groups, sortBy, dir, filter, fprop, fequals]) { x.addEventListener('input', refresh); x.addEventListener('change', refresh); }
    const small = (attrs, label, fn) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', ...attrs, onClick: fn }, label);
    const tools = el('div', { className: 'bc-pb-actions' },
      small({ 'data-vs-new': '' }, t('model.vs.new'), () => { draft = { ...blank(), name: t('model.vs.new.name') }; drawList(); fill(); name.focus(); }),
      small({ 'data-vs-copy': '' }, t('model.vs.copy'), () => { const d = read(); draft = { ...d, id: null, name: t('model.vs.copy.name', { name: d.name }) }; drawList(); fill(); name.focus(); }),
      small({ 'data-vs-delete': '' }, t('model.vs.delete'), () => {
        if (!draft.id) { draft = S.data.schemes[0] ? JSON.parse(JSON.stringify(S.data.schemes[0])) : blank(); drawList(); fill(); return; }
        const gone = draft.id, why = h.runIn(deleteScheme(gone), { label: draft.name, verb: t('model.verb.deleted') });
        if (why) { dlg.querySelector('.bc-input-err').textContent = why; return; }
        if (get() === gone) put('');
        reread(); draft = S.data.schemes[0] ? JSON.parse(JSON.stringify(S.data.schemes[0])) : blank(); drawList(); fill(); h.rerender();
      }));
    const body = [el('div', { className: 'bc-vs-body' },
      el('div', {}, el('h3', { className: 'bc-pv-h' }, t('model.vs.list')), listBox, tools),
      el('div', {}, h.field(t('model.vs.name'), name),
        el('h3', { className: 'bc-pv-h' }, t('model.vs.group')), el('div', { className: 'bc-pv-grid' }, ...groups.map((g, i) => h.field(t('model.vs.group.n', { n: i + 1 }), g))),
        el('h3', { className: 'bc-pv-h' }, t('model.vs.sort')), el('div', { className: 'bc-pv-grid' }, h.field(t('model.vs.sort.by'), sortBy), h.field(t('model.vs.sort.dir'), dir)),
        el('h3', { className: 'bc-pv-h' }, t('model.vs.filter')), h.field(t('model.vs.filter.show'), filter), fbox, count,
        el('p', { className: 'bc-muted' }, t('model.vs.note'))))];
    const dlg = h.dialog({ 'data-vs-dialog': '' }, t('model.vs.edit.title'), body, [h.btn('save', t('model.vs.save'), { 'data-vs-save': '' }, true), h.btn('close', t('model.vs.close'))], (what) => {
      if (what !== 'save') return null;
      if (S.data.schemes.length >= MAX_SCHEMES && !draft.id) return t('model.err.vs.max');
      const why = h.runIn(saveScheme(read()), { label: name.value, verb: t('model.verb.changed')});
      if (why) return why;
      reread();
      const saved = S.data.schemes.find((s) => s.name.toLowerCase() === name.value.trim().toLowerCase());
      if (saved) put(saved.id);
      setTimeout(() => h.rerender(), 0);
      return null;
    });
    drawList(); fill();
  }

  return { toolbar, tree, sheetRows, menuExtra, sheetMenuExtra, active, reread, openEditor, records, data: () => S.data, setActive: put, CSS: `
.bc-pb-schemes { margin-top: .25rem; }
.bc-pb-sub { padding-left: .9rem; }
.bc-pb [data-pb-scheme-tree] details > ul { padding-left: .9rem; }
.bc-vs-body { display: grid; grid-template-columns: 13rem minmax(0, 1fr); gap: .75rem; }
.bc-vs-list { list-style: none; margin: 0 0 .4rem; padding: 0; display: grid; gap: .2rem; max-height: 40vh; overflow: auto; }
.bc-vs-list button { width: 100%; text-align: left; }
.bc-vs-list button[aria-current="true"] { outline: 2px solid var(--action); }
.bc-vp-list { max-height: 40vh; overflow: auto; display: grid; gap: .1rem; margin-top: .4rem; }
.bc-vp-row { display: flex; gap: .3rem; align-items: center; font-size: var(--fs-sm, .875rem); }
@media (max-width: 760px) { .bc-vs-body { grid-template-columns: 1fr; } }
` };
}
