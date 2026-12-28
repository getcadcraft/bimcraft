/* SPDX-License-Identifier: Apache-2.0 */
/**
 * date-schedules-ui.js: the "Date schedules" view of the Deliverables dialog (the store is date-schedules.js).
 *   mountDateSchedules({ el, t, download, writer, editor, ifcName, changed, rerender, sayText, sayErr }) → { view({ deliverables, parties, labelOf, now }) → nodes, reset(), setPrintHook(fn), printHtml(which) }
 *   [data-ds-note] the line "a view, not a lock" · New: [data-ds-newname] [data-ds-new] · Show for [data-ds-show] · list [data-ds-pick=id]
 *   the schedule shown: [data-ds-name] [data-ds-del], parties [data-ds-party=id], milestones [data-ds-ms=id] with [data-ds-ms-title] [data-ds-ms-date] [data-ds-ms-note] [data-ds-ms-del],
 *   add: [data-ds-newms-title] [data-ds-newms-date] [data-ds-addms]; deliverables [data-ds-item=id] [data-ds-item-del]; pick list [data-ds-pickbox] [data-ds-pickitem=id] [data-ds-additems]
 *   dates [data-ds-date] (data-late) · out: [data-ds-print] [data-ds-csv] [data-ds-ics], everything for the party shown: [data-ds-print-all] [data-ds-csv-all] [data-ds-ics-all]
 *   Each change is one undo step.
 */
import { readGuestSchedules, writeGuestSchedules } from './party-private.js';   // MW.1639
import { tw } from './party-words.js';
import { newId } from './responsibilities.js';
import { LIMITS, readSchedules, saveOp, forParty, rowsOf, csvOf, icsOf, validDate } from './date-schedules.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fileName = (s) => String(s || '').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'dates';

export function mountDateSchedules({ el, t, download, writer, editor, ifcName = () => '', changed = () => {}, rerender, sayText, sayErr }) {
  let data = { schedules: [], notes: [] }, ctx = null, current = '', show = '', pickOpen = false, hook = null;
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const reset = () => { current = ''; show = ''; pickOpen = false; };

  /** Save as one undo step; the notes about deleted things go with the first change. */
  function commit(next, verb, focus = null) {
    const e = editor();
    if (!e) return false;
    next.notes = [];
    try { e.modelChange(saveOp(next), { label: t('dlv.label'), verb }); }
    catch (err) { sayErr(err); rerender(); return false; }
    changed(); sayText(''); rerender(focus);
    return true;
  }
  const edit = (id, fn, verb, focus) => { const c = copy(data), s = c.schedules.find((x) => x.id === id); if (!s || fn(s) === false) return false; return commit(c, verb, focus); };

  const btn = (attr, label, fn, extra = {}) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '', onClick: fn, ...extra }, label);
  const input = (cls, attr, props) => el('input', { className: 'bc-input ' + cls, [attr]: '', autocomplete: 'off', ...props });
  const onChange = (i, fn) => { i.addEventListener('change', () => fn(i.value)); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } }); return i; };
  const enter = (i, fn) => { i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); fn(); } }); return i; };

  const nameOk = (name, id = '') => {
    if (!name) { sayErr({ key: 'dlv.ds.err.name' }); return false; }
    if (data.schedules.some((s) => s.id !== id && s.name.toLowerCase() === name.toLowerCase())) { sayErr({ key: 'dlv.ds.err.dup', fill: { name } }); return false; }
    return true;
  };
  function addSchedule(i) {
    const name = i.value.trim();
    if (!nameOk(name)) return;
    if (data.schedules.length >= LIMITS.schedules) { sayErr({ key: 'dlv.ds.err.toomany', fill: { n: LIMITS.schedules } }); return; }
    const c = copy(data), id = newId(c.schedules, 'x');
    c.schedules.push({ id, name, parties: show ? [show] : [], milestones: [], items: [] });
    current = id;
    commit(c, t('dlv.ds.verb.add'), '[data-ds-newname]');
  }

  // ---- what goes out
  const rows = (schedules) => rowsOf(schedules, ctx.deliverables, ctx.now, ctx.labelOf);
  const daysText = (n) => (n === 0 ? t('dlv.ds.today') : n > 0 ? t('dlv.ds.daysleft', { n }) : t('dlv.ds.daysago', { n: -n }));
  const partyNames = (s) => s.parties.map((id) => ctx.parties.find((p) => p.id === id)?.name).filter(Boolean);
  /** what = { schedules, title, parties: [names] } */
  const whatOf = (which) => {
    if (which === 'all') { const p = ctx.parties.find((x) => x.id === show); return p ? { schedules: forParty(data, show), title: t('dlv.ds.all', { party: p.name }), parties: [p.name], name: p.name } : null; }
    const s = data.schedules.find((x) => x.id === current);
    return s ? { schedules: [s], title: s.name, parties: partyNames(s), name: s.name } : null;
  };
  const head = () => [t('dlv.ds.col.schedule'), t('dlv.ds.col.date'), t('dlv.ds.col.title'), t('dlv.ds.col.type'), t('dlv.ds.col.days'), t('dlv.ds.col.late'), t('dlv.col.note')];
  const say = () => ({ milestone: t('dlv.ds.milestone'), deliverable: t('dlv.ds.deliverable'), late: t('dlv.late') });
  function csvOut(which) {
    const w = whatOf(which); if (!w) return;
    download('schedule-' + fileName(w.name) + '.csv', new TextEncoder().encode(csvOf(rows(w.schedules), head(), say())), 'text/csv');   // i18n-ignore: a file name
  }
  function icsOut(which) {
    const w = whatOf(which); if (!w) return;
    const r = rows(w.schedules);
    if (!r.length) { sayText(t('dlv.ds.nodates')); return; }
    download('schedule-' + fileName(w.name) + '.ics', new TextEncoder().encode(icsOf(r, { seed: ctx.seed, calName: w.title })), 'text/calendar');   // i18n-ignore: a file name
  }
  /** The page the browser prints: the schedule's name, its parties and the dates, nothing of the app. */
  function printHtml(which = 'one') {
    const w = whatOf(which); if (!w) return '';
    const r = rows(w.schedules), all = which === 'all';
    const h = [t('dlv.ds.col.date'), t('dlv.ds.col.title'), t('dlv.ds.col.type'), t('dlv.ds.col.days'), ...(all ? [t('dlv.ds.col.schedule')] : []), t('dlv.col.note')];
    const body = r.map((x) => '<tr' + (x.late ? ' class="l"' : '') + '><td class="d">' + esc(x.date) + '</td><td>' + esc(x.title) + '</td><td>' + esc(say()[x.type]) + '</td><td class="d">' + esc(daysText(x.days)) + (x.late ? ' · ' + esc(t('dlv.late')) : '') + '</td>'
      + (all ? '<td>' + esc(x.schedules.join('; ')) + '</td>' : '') + '<td>' + esc(x.note) + '</td></tr>').join('');
    const name = ifcName() ? '<p>' + esc(ifcName()) + '</p>' : '';
    return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(w.title) + '</title><style>'
      + 'body{font:11pt/1.35 system-ui,sans-serif;margin:12mm;color:#000}h1{font-size:16pt;margin:0 0 2mm}p{margin:0 0 3mm;color:#333}'
      + 'table{border-collapse:collapse;width:100%}th,td{border:1px solid #777;padding:1.2mm 2mm;text-align:left;vertical-align:top}td.d{white-space:nowrap}thead th{background:#eee}tr.l td{font-weight:700}tr{break-inside:avoid}'
      + '</style></head><body><h1>' + esc(w.title) + '</h1><p>' + esc(t('dlv.ds.print.for', { parties: w.parties.join(', ') || t('dlv.none') })) + '</p>' + name
      + '<p>' + esc(t('dlv.ds.print.made', { date: ctx.now })) + '</p>'
      + (r.length ? '<table><thead><tr>' + h.map((x) => '<th>' + esc(x) + '</th>').join('') + '</tr></thead><tbody>' + body + '</tbody></table>' : '<p>' + esc(t('dlv.ds.nodates')) + '</p>')
      + '</body></html>';
  }
  function print(which) {
    const html = printHtml(which);
    if (!html) return;
    if (hook) { hook(html); return; }
    const f = el('iframe', { className: 'bc-ds-printframe', title: t('dlv.ds.print'), 'aria-hidden': 'true', tabindex: '-1' });
    f.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;visibility:hidden';
    f.addEventListener('load', () => {
      const w = f.contentWindow;
      const done = () => setTimeout(() => f.remove(), 500);
      w.addEventListener('afterprint', done);
      w.focus(); w.print();
      setTimeout(done, 60000);
    }, { once: true });
    f.srcdoc = html;
    document.body.append(f);
  }

  // ---- the view
  function detail(s) {
    const nm = onChange(input('bc-ds-name', 'data-ds-name', { type: 'text', value: s.name, maxLength: LIMITS.name, 'aria-label': t('dlv.ds.name') }), (v) => {
      const n = v.trim();
      if (n === s.name) return;
      if (!nameOk(n, s.id)) { rerender(); return; }
      edit(s.id, (x) => { x.name = n; }, t('dlv.verb.rename'), '[data-ds-name]');
    });
    const ticks = ctx.parties.map((p) => {
      const c = el('input', { type: 'checkbox', 'data-ds-party': p.id }); c.checked = s.parties.includes(p.id);
      c.addEventListener('change', () => edit(s.id, (x) => { x.parties = c.checked ? [...x.parties, p.id] : x.parties.filter((v) => v !== p.id); }, t('dlv.ds.verb.parties'), '[data-ds-party="' + p.id + '"]'));
      return el('label', { className: 'bc-dl-flt' }, c, el('span', {}, ' ' + p.name));
    });
    const msField = (m, key, type, label) => onChange(input('bc-ds-ms-' + key, 'data-ds-ms-' + key, { type, value: m[key], 'aria-label': label + ': ' + m.title, ...(type === 'text' ? { maxLength: key === 'note' ? LIMITS.note : LIMITS.name } : {}) }), (v) => {
      const val = v.trim();
      if (val === m[key]) return;
      if ((key === 'title' && !val) || (key === 'date' && !validDate(val))) { sayErr({ key: 'dlv.ds.err.milestone' }); rerender(); return; }
      edit(s.id, (x) => { x.milestones.find((y) => y.id === m.id)[key] = val; }, t('dlv.verb.set'), '[data-ds-ms="' + m.id + '"] [data-ds-ms-' + key + ']');   // i18n-ignore: a selector
    });
    const ms = s.milestones.map((m) => el('div', { className: 'bc-dl-setrow', 'data-ds-ms': m.id },
      msField(m, 'title', 'text', t('dlv.ds.col.title')), msField(m, 'date', 'date', t('dlv.ds.col.date')), msField(m, 'note', 'text', t('dlv.col.note')),
      btn('data-ds-ms-del', '✕', () => edit(s.id, (x) => { x.milestones = x.milestones.filter((y) => y.id !== m.id); }, t('dlv.verb.del')), { 'aria-label': t('dlv.ds.remove', { title: m.title }) })));
    const nt = input('bc-ds-newms-title', 'data-ds-newms-title', { type: 'text', maxLength: LIMITS.name, placeholder: t('dlv.ds.newms.ph'), 'aria-label': t('dlv.ds.newms') });
    const nd = input('bc-ds-newms-date', 'data-ds-newms-date', { type: 'date', 'aria-label': t('dlv.ds.col.date') });
    const addMs = () => {
      const title = nt.value.trim();
      if (!title || !validDate(nd.value)) { sayErr({ key: 'dlv.ds.err.milestone' }); return; }
      if (s.milestones.length >= LIMITS.milestones) { sayErr({ key: 'dlv.ds.err.toomanydates', fill: { n: LIMITS.milestones } }); return; }
      edit(s.id, (x) => { x.milestones.push({ id: newId(x.milestones, 'm'), title, date: nd.value, note: '' }); }, t('dlv.ds.verb.addms'), '[data-ds-newms-title]');
    };
    enter(nt, addMs); enter(nd, addMs);
    const by = new Map(ctx.deliverables.map((d) => [d.id, d]));
    const items = s.items.map((id) => by.get(id)).filter(Boolean).map((d) => el('span', { className: 'bc-dl-item', 'data-ds-item': d.id }, el('span', {}, ctx.labelOf(d) + (d.due ? '' : ' (' + t('dlv.ds.nodue') + ')')),
      btn('data-ds-item-del', '✕', () => edit(s.id, (x) => { x.items = x.items.filter((v) => v !== d.id); }, t('dlv.verb.del')), { 'aria-label': t('dlv.ds.remove', { title: ctx.labelOf(d) }) })));
    const rest = ctx.deliverables.filter((d) => !s.items.includes(d.id));
    const picks = rest.map((d) => el('label', { className: 'bc-dl-flt', style: 'display:block' }, el('input', { type: 'checkbox', 'data-ds-pickitem': d.id }), el('span', {}, ' ' + ctx.labelOf(d) + ' · ' + (d.due || t('dlv.ds.nodue')))));
    const pickbox = el('details', { className: 'bc-dl-sets', 'data-ds-pickbox': '' }, el('summary', {}, t('dlv.ds.additems')),
      rest.length ? el('div', { style: 'max-height:12rem;overflow:auto' }, ...picks) : el('p', { className: 'bc-muted' }, t(ctx.deliverables.length ? 'dlv.ds.allin' : 'dlv.empty')),
      rest.length ? btn('data-ds-additems', t('dlv.ds.addticked'), () => {
        const ticked = picks.map((l) => l.querySelector('input')).filter((c) => c.checked).map((c) => c.getAttribute('data-ds-pickitem'));
        if (!ticked.length) { sayErr({ key: 'dlv.err.nopick' }); return; }
        pickOpen = false;
        edit(s.id, (x) => { x.items.push(...ticked); }, t('dlv.ds.verb.additems'), '[data-ds-pickbox] summary');
      }) : null);
    if (pickOpen) pickbox.open = true;
    pickbox.addEventListener('toggle', () => { pickOpen = pickbox.open; });
    const dates = rows([s]);
    const table = dates.length ? el('div', { className: 'bc-dl-scroll' }, el('table', { className: 'bc-dl-table', 'data-ds-dates': '' },
      el('thead', {}, el('tr', {}, ...[t('dlv.ds.col.date'), t('dlv.ds.col.title'), t('dlv.ds.col.type'), t('dlv.ds.col.days')].map((x) => el('th', { scope: 'col' }, x)))),
      el('tbody', {}, ...dates.map((r) => el('tr', { className: 'bc-dl-trow' + (r.late ? ' is-late' : ''), 'data-ds-date': r.date, 'data-ds-type': r.type, ...(r.late ? { 'data-late': '' } : {}) },
        el('td', {}, r.date), el('td', {}, r.title), el('td', {}, say()[r.type]), el('td', {}, daysText(r.days), r.late ? el('span', { className: 'bc-dl-flag', 'data-ds-latemark': '' }, ' ' + t('dlv.late')) : null))))))
      : el('p', { className: 'bc-muted', 'data-ds-nodates': '' }, t('dlv.ds.nodates'));
    return el('div', { 'data-ds-detail': s.id },
      el('div', { className: 'bc-dl-setrow' }, el('strong', {}, t('dlv.ds.name')), nm, btn('data-ds-del', t('dlv.ds.delete'), () => { const c = copy(data); c.schedules = c.schedules.filter((x) => x.id !== s.id); current = ''; commit(c, t('dlv.verb.del')); })),
      el('div', { className: 'bc-dl-setrow' }, el('strong', {}, t('dlv.parties')), ...(ticks.length ? ticks : [el('span', { className: 'bc-muted', 'data-ds-noparties': '' }, t('dlv.ds.noparties'))])),
      el('p', {}, el('strong', {}, t('dlv.ds.milestones'))), ...ms,
      el('div', { className: 'bc-pi-add' }, nt, nd, btn('data-ds-addms', t('dlv.ds.addms'), addMs)),
      el('div', { className: 'bc-dl-setrow' }, el('strong', {}, t('dlv.title')), ...items), pickbox,
      el('p', {}, el('strong', {}, t('dlv.ds.dates'))), table,
      el('p', { className: 'bc-lib-actions' }, btn('data-ds-print', t('dlv.ds.print'), () => print('one')), btn('data-ds-csv', t('dlv.csv.out'), () => csvOut('one')), btn('data-ds-ics', t('dlv.ds.ics'), () => icsOut('one'))));
  }

  /** MW.1639: what a live session hosted from this computer shows of the schedules. */
  function guestTick() {
    const w = writer();
    if (!w) return null;
    const c = el('input', { type: 'checkbox', checked: readGuestSchedules(w), 'data-party-guestdates': '' });
    c.addEventListener('change', () => writeGuestSchedules(writer(), c.checked));
    return el('label', { className: 'bc-dl-flt' }, c, el('span', {}, ' ' + tw('party.live.guestdates')));
  }
  function view(c) {
    ctx = c;
    const w = writer();
    data = w ? readSchedules(w) : { schedules: [], notes: [] };
    ctx.seed = c.seed || '';
    if (show && !ctx.parties.some((p) => p.id === show)) show = '';
    const shown = forParty(data, show);
    if (!shown.some((s) => s.id === current)) current = shown[0]?.id || '';
    const notes = data.notes.map((n) => el('p', { className: 'bc-input-err', role: 'status', 'data-ds-gone': n.kind }, t(n.kind === 'party' ? 'dlv.ds.gone.party' : 'dlv.ds.gone.item', { name: n.name, list: n.schedules.join(', ') })));
    const nn = input('bc-ds-newname', 'data-ds-newname', { type: 'text', maxLength: LIMITS.name, placeholder: t('dlv.ds.new.ph'), 'aria-label': t('dlv.ds.name') });
    enter(nn, () => addSchedule(nn));
    const sel = el('select', { className: 'select-cc bc-dl-sel', 'data-ds-show': '', 'aria-label': t('dlv.ds.show') }, el('option', { value: '' }, t('dlv.ds.everyone')), ...ctx.parties.map((p) => el('option', { value: p.id }, p.name)));
    sel.value = show; sel.addEventListener('change', () => { show = sel.value; sayText(''); rerender('[data-ds-show]'); });
    const picks = shown.map((s) => el('button', { type: 'button', className: (s.id === current ? 'btn-plot' : 'btn-line') + ' btn-sm-cc', 'data-ds-pick': s.id, 'aria-pressed': String(s.id === current), onClick: () => { current = s.id; pickOpen = false; rerender('[data-ds-pick="' + s.id + '"]'); } }, s.name));
    const cur = shown.find((s) => s.id === current);
    return [
      el('p', { className: 'bc-muted', 'data-ds-note': '' }, t('dlv.ds.note')), ...notes,
      guestTick(),   // MW.1639
      el('div', { className: 'bc-dl-bar' }, el('label', { className: 'bc-dl-flt' }, el('span', {}, t('dlv.ds.show') + ' '), sel),
        ...(show ? [el('span', { 'data-ds-allbar': '' }, el('span', {}, t('dlv.ds.allfor') + ' '), btn('data-ds-print-all', t('dlv.ds.print'), () => print('all')), ' ', btn('data-ds-csv-all', t('dlv.csv.out'), () => csvOut('all')), ' ', btn('data-ds-ics-all', t('dlv.ds.ics'), () => icsOut('all')))] : [])),
      el('div', { className: 'bc-pi-add' }, nn, btn('data-ds-new', t('dlv.ds.new'), () => addSchedule(nn))),
      shown.length ? el('div', { className: 'bc-dl-setrow', 'data-ds-list': '' }, ...picks) : el('p', { className: 'bc-muted', 'data-ds-empty': '' }, t(data.schedules.length ? 'dlv.ds.noneforparty' : 'dlv.ds.empty')),
      cur ? detail(cur) : null,
    ];
  }
  return { view, reset, printHtml, setPrintHook: (fn) => { hook = fn; } };
}
