/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dictionary-ui.js — the Dictionary tab of the Classification dialog: look a class up in the buildingSMART Data Dictionary and put it on
 * the picked elements. Only shown while Settings › Data dictionary lookup is on. The reading is classify/dictionary-client.js, the model
 * side classify-dictionary.js. Everything the service answers is shown with textContent, never as markup.
 *
 *   drawDictionary({ pane, T(key, vars), client, S (kept between openings), picked() → [guid], apply(dictionary, entry, guids), addProps(dictionary, properties, guids), status(text, bad) })
 *   dictionaryError(T, e) → the message for a failed lookup
 */
import { el } from './ui-util.js';
import { SKIP_SET, setNameOf } from './classify-dictionary.js';

const KINDS = ['off', 'offline', 'timeout', 'refused', 'rate', 'notfound', 'shape'];
export const dictionaryError = (T, e) => T('err.' + (KINDS.includes(e?.kind) ? e.kind : 'refused'));
const PAGE_ROWS = 50;

export function newDictionaryState() { return { list: null, uri: '', lang: '', text: '', filter: '', rows: null, total: 0, detail: null, off: new Set() }; }

export function drawDictionary({ pane, T, client, S, lang = '', picked, apply, addProps, status }) {
  const error = el('p', { className: 'bc-error', role: 'alert', 'data-dict-error': '' });
  const note = el('p', { className: 'bc-muted', 'data-dict-done': '', role: 'status' });
  const busy = el('p', { className: 'bc-muted', 'data-dict-busy': '', hidden: true }, T('busy'));
  let waiting = 0, ticket = 0;
  const wait = async (fn) => {
    error.textContent = ''; waiting++; busy.hidden = false;
    try { return await fn(); }
    catch (e) { if (!e?.kind) console.error(e); error.textContent = dictionaryError(T, e); return undefined; }
    finally { if (!--waiting) busy.hidden = true; }
  };
  const current = () => (S.list || []).find((d) => d.uri === S.uri) || null;
  const dictionaryOf = (d) => ({ name: d.name, version: d.version, organization: d.owner, uri: d.uri });

  const filter = el('input', { type: 'search', className: 'bc-input', value: S.filter, maxLength: 80, autocomplete: 'off', 'data-dict-filter': '', 'aria-label': T('filter') });
  const choose = el('select', { className: 'bc-mb-select field-cc', 'data-dict-list': '', 'aria-label': T('dictionary') });
  const langSel = el('select', { className: 'bc-mb-select field-cc', 'data-dict-lang': '', 'aria-label': T('language') });
  const about = el('p', { className: 'bc-muted', 'data-dict-about': '' });
  const text = el('input', { type: 'search', className: 'bc-input', value: S.text, maxLength: 100, autocomplete: 'off', 'data-dict-text': '', 'aria-label': T('search') });
  const results = el('ul', { className: 'bc-counts', 'data-dict-results': '', style: 'max-height:14rem;overflow:auto' });
  const more = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dict-more': '', hidden: true }, T('more'));
  const count = el('p', { className: 'bc-muted', 'data-dict-count': '' });
  const detail = el('div', { 'data-dict-detail': '' });

  const fillList = () => {
    const q = S.filter.trim().toLowerCase();
    const list = (S.list || []).filter((d) => d.uri === S.uri || !q || (d.name + ' ' + d.version + ' ' + d.owner).toLowerCase().includes(q));
    choose.replaceChildren(el('option', { value: '' }, S.list ? T('choose', { n: list.length }) : T('busy')),
      ...list.map((d) => el('option', { value: d.uri, selected: d.uri === S.uri }, T('row', { name: d.name, version: d.version, owner: d.owner }))));
  };
  const fillDictionary = () => {
    const d = current();
    const langs = d?.languages.length ? d.languages : [];
    if (d && !langs.some((l) => l.code === S.lang)) S.lang = langs.find((l) => l.code.toLowerCase().split('-')[0] === lang.split('-')[0])?.code || d.lang || '';
    langSel.replaceChildren(...langs.map((l) => el('option', { value: l.code, selected: l.code === S.lang }, l.name || l.code)));
    langSel.disabled = !langs.length;
    about.replaceChildren();
    if (d) {
      about.append(T('licence', { licence: d.licence || T('licence.none'), owner: d.owner }) + ' ');
      if (d.licenceUrl) about.append(el('a', { href: d.licenceUrl, target: '_blank', rel: 'noopener', 'data-dict-licence': '' }, T('licence.link')));
    }
  };
  const drawRows = () => {
    results.replaceChildren(...(S.rows || []).map((r) => el('li', { 'data-dict-row': r.code, style: 'display:flex;gap:.5rem;align-items:flex-start;justify-content:flex-start' },
      el('button', { type: 'button', style: 'flex:none', className: 'btn-line btn-sm-cc', 'data-dict-open': r.code, 'aria-pressed': S.detail?.uri === r.uri ? 'true' : 'false', onClick: () => open(r.uri) }, r.code),
      el('span', {}, ' ', el('strong', {}, r.name), r.definition ? ' ' + r.definition : ''))));
    count.textContent = S.rows ? (S.rows.length ? T('found', { shown: S.rows.length, n: S.total }) : T('nothing')) : '';
    more.hidden = !S.rows || S.rows.length >= S.total;
  };
  const drawDetail = () => {
    const c = S.detail, d = current();
    if (!c || !d) { detail.replaceChildren(); return; }
    const guids = picked();
    const props = c.properties.filter((p) => p.set !== SKIP_SET);
    const chosen = () => props.filter((p) => !S.off.has(p.uri || p.set + '|' + p.name));
    const addBtn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dict-add': '', disabled: !guids.length || !chosen().length, onClick: () => { const r = addProps(dictionaryOf(d), chosen(), picked()); if (r) note.textContent = r; } }, T('add', { n: chosen().length }));
    const rows = props.map((p) => {
      const key = p.uri || p.set + '|' + p.name;
      const box = el('input', { type: 'checkbox', checked: !S.off.has(key), 'data-dict-prop': p.name, 'aria-label': p.name });
      box.addEventListener('change', () => { if (box.checked) S.off.delete(key); else S.off.add(key); addBtn.textContent = T('add', { n: chosen().length }); addBtn.disabled = !guids.length || !chosen().length; });
      return el('tr', {}, el('td', {}, box), el('td', {}, p.name), el('td', {}, setNameOf(p, d)), el('td', {}, p.dataType), el('td', {}, p.unit),
        el('td', {}, p.allowed.slice(0, 8).join(', ') + (p.allowed.length > 8 ? '…' : '')));
    });
    detail.replaceChildren(
      el('h3', { className: 'bc-h', 'data-dict-class': c.code }, c.code + ' ' + c.name),
      el('p', {}, c.definition),
      el('p', {}, el('a', { href: c.uri, target: '_blank', rel: 'noopener', 'data-dict-link': '' }, c.uri)),
      el('p', { className: 'bc-muted', 'data-dict-picked': String(guids.length) }, guids.length ? T('picked', { n: guids.length }) : T('picked.none')),
      el('p', { className: 'bc-lib-actions' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dict-apply': '', disabled: !guids.length, onClick: () => { const r = apply(dictionaryOf(d), { code: c.code, name: c.name, uri: c.uri }, picked()); if (r) note.textContent = r; } }, T('apply')), ' ', addBtn),
      props.length ? el('div', { style: 'max-height:16rem;overflow:auto' }, el('table', { className: 'bc-qto-table', 'data-dict-props': String(props.length) },
        el('thead', {}, el('tr', {}, ...['col.use', 'col.name', 'col.set', 'col.type', 'col.unit', 'col.values'].map((k) => el('th', {}, T(k))))),
        el('tbody', {}, ...rows))) : el('p', { className: 'bc-muted', 'data-dict-noprops': '' }, T('noprops')),
      c.more ? el('p', { className: 'bc-muted' }, T('propsmore', { n: c.more })) : null);
  };

  const run = async (offset) => {
    const d = current();
    if (!d) { error.textContent = T('err.choose'); return; }
    if (!S.text.trim()) { error.textContent = T('err.empty'); return; }
    const mine = ++ticket;
    const r = await wait(() => client.search(d.uri, S.text, { lang: S.lang, offset, limit: PAGE_ROWS }));
    if (mine !== ticket) return;
    if (!r) { if (!offset) { S.rows = null; drawRows(); } return; }
    S.rows = offset ? S.rows.concat(r.rows) : r.rows;
    S.total = r.total;
    drawRows();
  };
  async function open(uri) {
    const mine = ++ticket;
    const c = await wait(() => client.classDetail(uri, { lang: S.lang }));
    if (mine !== ticket || !c) return;
    S.detail = c; S.off = new Set();
    note.textContent = '';
    drawRows(); drawDetail();
  }
  const reset = () => { S.rows = null; S.total = 0; S.detail = null; S.off = new Set(); ticket++; drawRows(); drawDetail(); };

  filter.addEventListener('input', () => { S.filter = filter.value; fillList(); });
  choose.addEventListener('change', () => { S.uri = choose.value; S.lang = ''; fillDictionary(); reset(); });
  langSel.addEventListener('change', () => { S.lang = langSel.value; reset(); });
  text.addEventListener('input', () => { S.text = text.value; });
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(0); } });
  more.addEventListener('click', () => run(S.rows.length));

  const field = (label, ...nodes) => el('p', {}, el('label', { className: 'bc-dlg-field' }, label, ...nodes));
  // one block inside the pane: the dialog's own rules would lay the pane's children side by side
  pane.replaceChildren(el('div', { style: 'display:block;width:100%' },
    el('p', { className: 'bc-muted', 'data-dict-privacy': '' }, T('privacy')),
    field(T('filter'), filter), field(T('dictionary'), choose), about, field(T('language'), langSel),
    field(T('search'), text),
    el('p', { className: 'bc-lib-actions' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dict-search': '', onClick: () => run(0) }, T('find'))),
    busy, error, count, results, more, note, detail));
  fillList(); fillDictionary(); drawRows(); drawDetail();
  if (!S.list) wait(() => client.dictionaries()).then((list) => { if (list) { S.list = list; fillList(); fillDictionary(); drawDetail(); } else { choose.replaceChildren(el('option', { value: '' }, T('nolist'))); } });
}
