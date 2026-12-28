/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-schema-ui.js: the "IFC version" pick beside Save as IFC, and the words when a move to IFC 4.3 has something to say (IFC 4.3 across the
 * suite, 0.11 IFC43.2). The logic is ifc-schema-pick.js; the conversion itself is cc-ifc's convert.js, loaded only when it is used.
 *
 *   const pick = mountSchemaPick({ ST, ui, status });
 *   pick.sync()                      after the open model or its schema changed: the list is rebuilt (hidden with no IFC model)
 *   pick.needed()                    the file will be written in another schema than it is open in
 *   pick.convert(bytes)              → { bytes, n } | null (cancelled: the person read the notes and said no); n = notes shown
 *   pick.out(bytes)                  the same for a package that has no dialog of its own: unchanged bytes when refused, a status line for the notes
 * Also at window.bimcraftSchema (the packages' buttons live in other modules).
 * A pick of IFC 4.3 for an IFC4 file is remembered for the next IFC4 file (localStorage `cc-bim:ifc-schema`, a convenience, never needed).
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { fileSchemaName, choicesFor, defaultKeyFor, convertForSave, problemText } from './ifc-schema-pick.js';
import { tidyForExport } from './ifc-export-tidy.js';

const KEY = 'cc-bim:ifc-schema';
const mem = () => { try { return window.localStorage.getItem(KEY) || ''; } catch (e) { return ''; } };
const remember = (k) => { try { window.localStorage.setItem(KEY, k); } catch (e) { /* private window: the pick lasts for this file only */ } };
const SHOWN = 24;

export function mountSchemaPick({ ST, ui, status }) {
  const S = { sel: null, key: null, fam: null };   // the pick for the open model (reset when its family changes)
  const family = () => { try { return ST.mode === 'ifc' && ST.editor ? fileSchemaName(String(ST.editor.api.GetModelSchema(ST.editor.mid) || '')) : null; } catch (e) { return null; } };

  /** A modal list: title, paragraphs, optional rows, buttons ({ value, label, primary }) → the value pressed ('cancel' on Esc). */
  function ask(title, paras, rows, buttons, extra = null) {
    return new Promise((done) => {
      const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-schema-h', 'data-ifc-schema-dialog': '' },
        el('form', { method: 'dialog' },
          el('h2', { className: 'bc-h', id: 'bc-schema-h' }, title),
          ...paras.map((x) => el('p', {}, x)),
          rows.length ? el('ul', { className: 'bc-sub', 'data-ifc-schema-notes': '' }, ...rows.map((r) => el('li', {}, r))) : null,
          extra,
          el('p', { className: 'bc-lib-actions' }, ...buttons.map((b) => el('button', { type: 'submit', className: b.primary ? 'btn-plot btn-sm-cc' : 'btn-line btn-sm-cc', value: b.value, 'data-ifc-schema-choice': b.value }, b.label)))));
      dlg.addEventListener('close', () => { dlg.remove(); done(dlg.returnValue || 'cancel'); });
      document.body.append(dlg); dlg.showModal();
      dlg.querySelector('button[value="cancel"]')?.focus();
    });
  }
  const rowsOf = (all) => {
    const rank = { error: 0, warning: 1 }, problems = [...all].sort((a, b) => (rank[a.severity] ?? 2) - (rank[b.severity] ?? 2));
    const rows = problems.slice(0, SHOWN).map((p) => (t('ifc.schema.sev.' + p.severity) === 'ifc.schema.sev.' + p.severity ? p.severity : t('ifc.schema.sev.' + p.severity)) + ': ' + problemText(p));
    if (problems.length > SHOWN) rows.push(t('ifc.schema.more', { n: problems.length - SHOWN }));
    return rows;
  };
  const cancel = { value: 'cancel', label: t('dialog.cancel') };

  /** Say why a file cannot go to the schema asked (a class the newer schema has no equivalent for: the converter names it). → true when the person still wants it saved as it is. */
  async function refusal(r, fam) {
    if (fam === 'IFC2X3') return (await ask(t('ifc.schema.label'), [t('ifc.schema.failed', { why: r.problems.filter((p) => p.severity === 'error').slice(0, 3).map(problemText).join(' ') })], [], [{ value: 'keep', label: t('ifc.schema.save.keep'), primary: true }, cancel])) === 'keep';
    await ask(t('ifc.schema.label'), [t('ifc.schema.failed', { why: r.problems.map(problemText).join(' ') })], [], [{ value: 'cancel', label: t('dialog.close') }]);
    return false;
  }

  const pick = {
    ask,   // the same modal list for the other questions of Save as IFC (ifc-save-unit-ui.js)
    key() { const f = family(); if (!f) return null; if (S.fam !== f) { S.fam = f; S.key = defaultKeyFor(f, mem()); } return S.key; },
    needed() { const f = family(); const k = f && pick.key(); return !!k && !(k === 'IFC4X3_ADD2' ? f === 'IFC4X3' : k === 'IFC4' ? f === 'IFC4' : f === 'IFC2X3'); },
    /** The person's pick, with the note in a dialog when it has one. */
    async convert(bytes) {
      const f = family(), k = pick.key();
      const r = await convertForSave(bytes, k);
      if (r.refused) {
        const keep = await refusal(r, f);
        if (!keep) return null;
        S.key = defaultKeyFor(f, ''); pick.sync();
        return { bytes, n: 0 };
      }
      if (r.problems.some((p) => p.severity === 'warning' || p.severity === 'error')) {   // information alone is counted in the status line, not asked about
        const go = await ask(t('ifc.schema.problems.title'), [t('ifc.schema.problems', { n: r.problems.length })], rowsOf(r.problems), [{ value: 'go', label: t('ifc.schema.save.43'), primary: true }, cancel]);
        if (go !== 'go') return null;
      }
      return { bytes: r.bytes, n: r.problems.length, notes: r.converted ? r.problems : [] };
    },
    /** A package's IFC: the pick applied; refused → the file as it is, and the status says so; notes → counted in the status. */
    async out(bytes) {
      bytes = tidyForExport(bytes).bytes;   // 0.12 (#1984, #1986, #1987): mended for strict readers, as Save as IFC does
      if (!pick.needed()) return bytes;
      const r = await convertForSave(bytes, pick.key());
      if (r.refused) { status(t('ifc.schema.failed', { why: r.problems.map(problemText).join(' ') }), true); return bytes; }
      if (r.problems.length) status(t('ifc.schema.problems', { n: r.problems.length }) + ': ' + r.problems.slice(0, 3).map(problemText).join(' '), true);
      return r.bytes;
    },
    sync() {
      const f = family();
      if (!f) { S.sel?.remove(); S.sel = null; return; }
      const k = pick.key(), list = choicesFor(f);
      if (!S.sel) {
        S.sel = el('select', { className: 'select-cc bc-schema-pick', 'data-ifc-schema': '', 'aria-label': t('ifc.schema.label') });
        S.sel.addEventListener('change', async () => {
          const f2 = family(), want = S.sel.value;
          S.key = want; if (f2 === 'IFC4' || f2 === 'IFC2X3') remember(want === 'IFC2X3' ? 'IFC4' : want);
          pick.sync();
        });
        if (ui.save?.parentElement) ui.save.after(S.sel);
      }
      S.sel.replaceChildren(...list.map((c) => el('option', { value: c.key, selected: c.key === k }, t(c.label))));
      S.sel.value = k; S.sel.disabled = list.length < 2;
      S.sel.title = t('ifc.schema.label') + (k === 'IFC4X3_ADD2' && f === 'IFC4' ? ': ' + t('ifc.schema.note.43') : '');
    },
  };
  window.bimcraftSchema = { out: (b) => pick.out(b), needed: pick.needed, key: pick.key };
  return pick;
}
