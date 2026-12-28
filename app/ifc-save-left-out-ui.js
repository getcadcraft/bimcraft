/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-save-left-out-ui.js: the fold "Not carried by this file" (ifc-save-left-out.js reads the lists), under Save as IFC in the Changes
 * section and under the warnings of the question about rooms that are not enclosed. Read only when the fold is opened, so saving stays
 * one click. After a move to IFC 4.3 the converter's notes are listed under "Changed for IFC 4.3".
 *
 *   const lo = mountLeftOut({ ST, ui, status, cur, copyText, fileHost })
 *   lo.sync()            after the open model changed (the fold in the panel; read again if it is open)
 *   lo.block()           → a new fold for a dialog
 *   lo.converted(list)   the notes of the conversion of the file just written ([] or null: none)
 */
import { kw } from './issue-markups-words.js';   // MW.1659
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { problemText } from './ifc-schema-pick.js';
import { notCarried, textOf, MAX_RELS } from './ifc-save-left-out.js';

const stored = (key) => { try { return window.localStorage.getItem(key) || ''; } catch (e) { return ''; } };

export function mountLeftOut(host) {
  const { ST, ui, status, cur, copyText } = host;   // host.fileHost is read when used
  const notes = new WeakMap();   // per open model: the conversion notes of its last save
  let panel = null;
  const model = () => (ST.mode === 'ifc' && ST.editor ? cur() : null);
  const counts = () => ({
    mapLayers: () => (ST.bimMaps ? ST.bimMaps.state().layers : JSON.parse(stored('bimcraft.maps') || '{}').layers || []).length,
    clouds: () => (ST.pc?.state() ? 1 : 0),
    issues: () => (ST.editor ? 0 : ST.issues?.length || 0),   // MW.1659: with a model that can be edited, the issues are in the file
    siteRoads: () => {
      const { api, mid, W } = ST.editor, v = api.GetLineIDsWithType(mid, W.IFCPROJECT);
      const guid = String(api.GetLine(mid, v.size ? v.get(0) : v[0], false).GlobalId.value || '');
      return guid && stored('bc.siteRoads.' + guid) ? 1 : 0;
    },
  });
  const say = (r) => (r.id === 'issues.kept' ? kw('mk.leftout', { n: r.count }) : r.failed ? t('save.left.failed', { what: t('save.left.what.' + r.id) }) : t('save.left.' + r.id, { n: r.count }));   // MW.1659
  const heads = () => ({ absent: t('save.left.absent'), own: t('save.left.own'), notes: t('save.left.notes'), none: t('save.left.none') });

  function read() {
    const rows = notCarried(ST.editor.api, ST.editor.mid, ST.editor.W, counts());
    const m = model(), said = (m && notes.get(m)) || [];
    return { rows, said, capped: rows.capped };
  }

  async function saveList(text) {
    const name = String(ST.ifcName || 'model').replace(/\.[^.]+$/, '') + '-not-carried.txt';   // i18n-ignore: the saved file's name
    const r = await host.fileHost.saveAs({ data: new Blob([text], { type: 'text/plain' }), name, types: [{ description: 'Text', extensions: ['.txt'] }] });   // i18n-ignore: a file type label the OS shows
    if (r.ok) status(t('save.left.saved', { file: r.name || name }));
    else if (!r.cancelled) status(r.error?.message || String(r.error), true);
  }

  function fill(body) {
    if (!model()) { body.replaceChildren(); return; }
    let data;
    try { data = read(); } catch (e) { console.error(e); body.replaceChildren(el('p', {}, t('save.left.unread'))); return; }
    const { rows, said, capped } = data, h = heads();
    const absent = rows.filter((r) => r.group === 'absent'), own = rows.filter((r) => r.group === 'own');
    const lines = said.map(problemText);
    const text = textOf(rows, say, h, lines) + (capped ? t('save.left.capped', { n: MAX_RELS }) + '\n' : '');
    const list = (id, items) => el('ul', { className: 'bc-sub', 'data-left-group': id }, ...items.map((x) => el('li', {}, x)));
    body.replaceChildren(...[
      absent.length ? el('p', { className: 'bc-sub' }, el('strong', {}, h.absent)) : el('p', { 'data-left-none': '' }, h.none),
      absent.length ? list('absent', absent.map(say)) : null,
      own.length ? el('p', { className: 'bc-sub' }, el('strong', {}, h.own)) : null,
      own.length ? el('p', { className: 'bc-muted' }, t('save.left.own.note')) : null,
      own.length ? list('own', own.map(say)) : null,
      lines.length ? el('p', { className: 'bc-sub' }, el('strong', {}, h.notes)) : null,
      lines.length ? list('notes', lines) : null,
      capped ? el('p', { className: 'bc-muted' }, t('save.left.capped', { n: MAX_RELS })) : null,
      el('p', { className: 'bc-lib-actions' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-left-copy': '', onClick: async () => { await copyText(text); status(t('save.left.copied')); } }, t('save.left.copy')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-left-save': '', onClick: () => saveList(text).catch((e) => status(String(e?.message || e), true)) }, t('save.left.save'))),
    ].filter(Boolean));
  }

  function fold(where) {
    const body = el('div', { 'data-left-body': '' });
    const d = el('details', { className: 'bc-left-out', 'data-save-left-out': where }, el('summary', {}, t('save.left.title')), body);
    d.addEventListener('toggle', () => { if (d.open) fill(body); });
    return d;
  }

  const lo = {
    block: () => fold('dialog'),
    converted(list) { const m = model(); if (m) notes.set(m, list || []); if (panel?.open) fill(panel.lastElementChild); },
    sync() {
      const at = ui.save?.closest('section');
      if (!model() || !at) { panel?.remove(); panel = null; return; }
      if (!panel) { panel = fold('panel'); at.append(panel); }
      else if (panel.open) fill(panel.lastElementChild);
    },
  };
  window.bimcraftLeftOut = { read: () => (model() ? read() : null) };   // test hook
  return lo;
}
