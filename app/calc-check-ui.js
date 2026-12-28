/* SPDX-License-Identifier: Apache-2.0 */
/**
 * calc-check-ui.js — "Mark as checked" in the page (calc-check.js has the fingerprint and the record): the line that says where a result stands, the box that
 * asks for the name, and the record kept on the project of the open IFC (its own property, one undo step, saved with the file).
 *
 *   calcCheck({ editor, W, pset, figures(run) → object, write(change, label), status }) → { view(run), mark(run), clear(), labels }
 *     run = what a fresh result is made of ({ key, … }: `key` is an object that stays the same while the result does), or null when there is none
 *     view(run) → { state: 'none' | 'checked' | 'fallen' | 'unrun', line, report, sentence, marked }
 *   checkBlock(check, run, cls) → element: the line, Mark as checked (with a result), Remove the mark (with a mark) and the sentence
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { ModelWriter } from './model-write.js';
import { op } from './model-ops.js';
import { resultPrint, cleanCheck, checkState, parseCheck, today } from './calc-check.js';

const PROP = 'Check';
const NAME_KEY = 'bimcraft.verify';   // the name box of Mark as checked on elements: one remembered name for both
function rememberedName() {
  try { return String(JSON.parse(localStorage.getItem(NAME_KEY) || '{}')?.by || localStorage.getItem('bimcraft.author') || '').slice(0, 80); } catch { return ''; }
}
function rememberName(by) {
  try { const o = JSON.parse(localStorage.getItem(NAME_KEY) || '{}') || {}; localStorage.setItem(NAME_KEY, JSON.stringify({ ...o, by })); } catch { /* private window */ }
}

/** The name and note box. → { by, note } | null. */
export function askName() {
  return new Promise((resolve) => {
    const name = el('input', { type: 'text', className: 'bc-input', maxlength: '80', value: rememberedName(), 'data-cc-name': '', required: true });
    const note = el('input', { type: 'text', className: 'bc-input', maxlength: '300', 'data-cc-note': '' });
    const ok = el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', 'data-cc-ok': '' }, t('calccheck.mark'));
    const sync = () => { ok.disabled = !name.value.trim(); };
    let answer = null;
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-cc-h', 'data-cc-dialog': '' },
      el('form', { onsubmit: (ev) => { ev.preventDefault(); if (!name.value.trim()) return; answer = { by: name.value.trim(), note: note.value.trim() }; dlg.close(); } },
        el('h2', { id: 'bc-cc-h' }, t('calccheck.mark')),
        el('p', {}, el('label', { className: 'fa-field' }, el('span', {}, t('calccheck.dlg-name')), name)),
        el('p', {}, el('label', { className: 'fa-field' }, el('span', {}, t('calccheck.dlg-note')), note)),
        el('p', { className: 'bc-muted' }, t('calccheck.sentence')),
        el('p', { className: 'bc-lib-actions' }, ok, ' ', el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cc-cancel': '', onclick: () => dlg.close() }, t('calccheck.cancel')))));
    name.addEventListener('input', sync);
    dlg.addEventListener('keydown', (ev) => ev.stopPropagation());
    dlg.addEventListener('close', () => { dlg.remove(); resolve(answer); });
    document.body.append(dlg);
    sync();
    dlg.showModal();
  });
}

export function calcCheck({ editor, W, pset, figures, write, status }) {
  const prints = new WeakMap();
  const printOf = (run) => { let p = prints.get(run.key); if (!p) prints.set(run.key, (p = resultPrint(figures(run)))); return p; };
  const project = (e) => { const v = e.api.GetLineIDsWithType(e.mid, W.IFCPROJECT); return v.size() ? v.get(0) : null; };
  function read() {
    const e = editor();
    if (!e) return null;
    try { const id = project(e); return id == null ? null : parseCheck(new ModelWriter(e.W, e.api, e.mid).readPset(id, pset)?.[PROP]); } catch (err) { console.error(err); return null; }
  }
  function save(text, label) {
    const change = op((w) => {
      const v = w.api.GetLineIDsWithType(w.mid, w.W.IFCPROJECT);
      if (!v.size()) throw Object.assign(new Error('frame.err.no-project'), { key: 'frame.err.no-project' });
      const id = v.get(0);
      w.upsertPset(id, pset, [[PROP, 'IFCTEXT', text]]);
      return { id, ids: [id], made: new Map() };
    });
    try { write(change, label); return true; } catch (err) { status(err.key ? t(err.key) : String(err.message || err), true); return false; }
  }
  function view(run) {
    const rec = read();
    const state = !rec ? 'none' : run ? checkState(rec, printOf(run)) : 'unrun';
    const words = { by: rec?.by || '', on: rec?.on || '' };
    const note = rec?.note ? ' ' + t('calccheck.note-shown', { note: rec.note }) : '';
    const line = state === 'none' ? t('calccheck.none') : t('calccheck.' + state, words) + note;
    return { state, line, report: line, sentence: t('calccheck.sentence'), marked: !!rec };
  }
  return {
    view,
    async mark(run) {
      if (!run) return false;
      const print = printOf(run), who = await askName();
      if (!who) return false;
      const rec = cleanCheck({ by: who.by, note: who.note, on: today(), print });
      if (!rec || !save(JSON.stringify(rec), t('calccheck.undo-mark'))) return false;
      rememberName(rec.by);
      status(t('calccheck.done', { by: rec.by }));
      return true;
    },
    clear() { if (!read() || !save('', t('calccheck.undo-remove'))) return false; status(t('calccheck.removed')); return true; },
    labels: { mark: () => t('calccheck.mark'), clear: () => t('calccheck.remove') },
  };
}

/** The same line and buttons outside the frame panel (the Room loads schedule and the Heating and cooling section). */
export function checkBlock(check, run) {
  const v = check.view(run);
  return el('div', { className: 'fa-block', 'data-cc-block': v.state },
    el('p', { className: 'bc-muted', role: 'status', 'data-cc-line': '' }, v.line),
    el('div', { className: 'fa-row' },
      run ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cc-mark': '', onclick: () => check.mark(run) }, check.labels.mark()) : null,
      v.marked ? el('button', { type: 'button', className: 'bc-linkbtn', 'data-cc-clear': '', onclick: () => check.clear() }, check.labels.clear()) : null),
    el('p', { className: 'bc-muted' }, v.sentence));
}
