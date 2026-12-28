/* SPDX-License-Identifier: Apache-2.0 */
/**
 * party-ui.js (MW.1639): the parts of the page for private notes: asking which party this computer works for, the tick and the
 * lock on a note, the "For party" choice, and File › Save a copy for a party… (party-copy.js does the work).
 *
 *   partyControl({ w, value, others, onChange, label })  → an element: the tick (or, for another party's note, the lock and why it is read only)
 *   forPartyChoice(w, attrs)                             → { row, value() } : "For party", default everything
 *   mountPartyCopy({ ST, root, status, download })       → { open() }   wires [data-party-copy]
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { tw } from './party-words.js';
import { ModelWriter } from './model-write.js';
import { readResponsibilities } from './responsibilities.js';
import { readMyParty, writeMyParty, partyName } from './party-private.js';
import { leftOut, copyFor } from './party-copy.js';
import { stampedIfc } from './checksum/notice.js';

export function askDialog(title, body, okLabel, attr) {
  return new Promise((done) => {
    const dlg = el('dialog', { className: 'bc-dialog', [attr]: '', 'aria-label': title },
      el('form', { method: 'dialog' }, el('h2', { className: 'bc-h' }, title), ...body,
        el('p', { className: 'bc-lib-actions' },
          el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok', 'data-party-ok': '' }, okLabel),
          el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('dialog.cancel')))));
    dlg.addEventListener('close', () => { dlg.remove(); done(dlg.returnValue === 'ok'); });
    document.body.append(dlg); dlg.showModal();
  });
}
const partySelect = (parties, value, attr, first = null) => el('select', { className: 'select-cc field-cc', [attr]: '' },
  ...(first === null ? [] : [el('option', { value: '', selected: !value }, first)]), ...parties.map((p) => el('option', { value: p.id, selected: p.id === value }, p.name)));

/** → the party this computer works for, asked for when none is set; '' when there are no parties or the person said no. */
export async function askMyParty(w, status = () => {}) {
  const have = readMyParty(w);
  if (have) return have;
  const parties = readResponsibilities(w).parties;
  if (!parties.length) { status(tw('party.ask.none'), true); return ''; }
  const sel = partySelect(parties, parties[0].id, 'data-party-pick');
  if (!(await askDialog(tw('party.ask.title'), [el('p', {}, el('label', {}, tw('party.mine') + ' ', sel)), el('p', { className: 'bc-muted' }, tw('party.mine.title'))], tw('party.ask.ok'), 'data-party-ask'))) return '';
  writeMyParty(w, sel.value);
  return sel.value;
}

export const lockLine = (w, party) => el('span', { className: 'bc-party-lock', 'data-party-lock': party }, el('i', { className: 'bi bi-lock-fill', 'aria-hidden': 'true' }), ' ' + tw('party.lock', { name: partyName(w, party) }));

/** The tick "Private to my firm" with the lock; `writer()` is asked again when the person ticks. */
export function partyControl({ writer, value = '', onChange, status = () => {}, label = null, attr = 'data-party-private' }) {
  const w = writer();
  if (!w) return null;
  const mine = readMyParty(w);
  if (value && value !== mine) return el('div', { 'data-party-readonly': '' }, lockLine(w, value), el('p', { className: 'bc-muted' }, tw('party.readonly', { name: partyName(w, value) })));
  if (!value && !readResponsibilities(w).parties.length) return null;   // no party list: nothing to be private to
  const box = el('input', { type: 'checkbox', checked: !!value, [attr]: '' });
  box.addEventListener('change', async () => {
    let party = '';
    if (box.checked) { party = await askMyParty(writer(), status); if (!party) { box.checked = false; return; } }
    onChange(party);
  });
  return el('div', {}, el('label', {}, box, ' ' + (label || tw('party.private'))), value ? el('div', {}, lockLine(w, value)) : null);
}

export function forPartyChoice(w, attr = 'data-party-for') {
  const parties = w ? readResponsibilities(w).parties : [];
  if (!parties.length) return { row: null, value: () => '' };
  const sel = partySelect(parties, '', attr, tw('party.copy.everything'));
  return { row: el('label', {}, tw('party.copy.for') + ' ', sel), value: () => sel.value };
}

export function mountPartyCopy({ ST, root, status, download }) {
  const writer = () => (ST.mode === 'ifc' && ST.editor?.mid != null ? new ModelWriter(ST.editor.W, ST.editor.api, ST.editor.mid) : null);
  async function open() {
    const w = writer();
    if (!w) { status(t('model.needs.ifc'), true); return null; }
    window.dispatchEvent(new Event('bimcraft-before-save'));   // a sheet held open is put in the model first
    const parties = readResponsibilities(w).parties, mine = readMyParty(w);
    if (!parties.length) { status(tw('party.copy.noparty'), true); return null; }
    const first = parties.find((p) => p.id !== mine) || parties[0];
    const who = partySelect(parties, first.id, 'data-party-copyfor');
    const form = el('select', { className: 'select-cc field-cc', 'data-party-form': '' }, el('option', { value: 'ifc' }, 'IFC'), el('option', { value: 'ifczip' }, 'ifcZIP'));   // i18n-ignore: format names
    const list = el('div', { 'data-party-left': '' });
    const show = () => {
      const left = leftOut(writer(), who.value);
      const kept = copyFor({ WebIFC: ST.editor.W, api: ST.editor.api }, ST.editor.save(), who.value).left.keptCopies;
      const rows = [['notes', left.planNotes.length, left.planNotes.map((n) => n.text + ' (' + n.party + ')')], ['sets', left.noteSets.length, left.noteSets.map((n) => n.name + ' (' + n.party + ')')],
        ['dates', left.schedules.length, left.schedules.map((s) => s.name)], ['kept', kept, []]].filter((r) => r[1]);
      list.replaceChildren(rows.length ? el('div', {}, el('p', {}, tw('party.copy.left')),
        el('ul', {}, ...rows.map(([k, n, names]) => el('li', { 'data-party-row': k, 'data-party-count': String(n) }, tw('party.copy.' + k, { n }), names.length ? el('ul', {}, ...names.slice(0, 30).map((x) => el('li', {}, x))) : null))))
        : el('p', { 'data-party-nothing': '' }, tw('party.copy.nothing')));
    };
    who.addEventListener('change', show);
    show();
    const ok = await askDialog(tw('party.copy.title'), [el('p', {}, el('label', {}, tw('party.copy.for') + ' ', who)), list,
      el('p', {}, el('label', {}, tw('party.copy.form') + ' ', form)), el('p', { className: 'bc-muted' }, tw('party.copy.warn'))], tw('party.copy.save'), 'data-party-dialog');
    if (!ok) return null;
    return save(who.value, form.value);
  }
  /** The copy in the schema picked beside Save as IFC, as plain IFC or zipped. */
  async function save(party, form = 'ifc') {
    const e = ST.editor, saved = e.save();
    const schema = window.bimcraftSchema ? await window.bimcraftSchema.out(saved) : saved;
    const { bytes, left } = copyFor({ WebIFC: e.W, api: e.api }, typeof schema === 'string' ? new TextEncoder().encode(schema) : schema, party);
    const name = partyName(writer(), party).replace(/[\\/:*?"<>|]+/g, ' ').trim();
    const base = String(ST.ifcName || 'model').replace(/\.[a-z0-9]+$/i, '') + ' - ' + name;
    const stamped = await stampedIfc(bytes, status);   // MW.1726
    let out = { data: stamped, name: base + '.ifc', type: 'application/x-step' };
    if (form === 'ifczip') { const { packIfc } = await import('./ifc-pack.js'); const z = await packIfc('ifczip', stamped, base); out = { data: z.data, name: z.name, type: z.mime }; }
    download(out.name, out.data, out.type);
    status(tw('party.copy.done', { file: out.name, name: partyName(writer(), party) }));
    return { file: out.name, left };
  }
  root.querySelectorAll('[data-party-copy]').forEach((b) => {
    b.title = tw('party.copy.open.title');
    b.append(' ' + tw('party.copy.open'));
    b.addEventListener('click', () => { open().catch((e) => { console.error(e); status(String(e.message || e), true); }); });
  });
  return { open, save };
}
