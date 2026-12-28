/* SPDX-License-Identifier: Apache-2.0 */
/**
 * share-ui.js (MW.1680): File › Copy a link with the model. Packs the model as Save writes it (share-link.js), with what a viewer does
 * not need left out (share-strip.js), shows how long the link is and copies it, or a frame tag that shows it.
 *
 *   mountShareLink({ ST, root, el, t, status })  → { open(), make(strip) }   wires [data-share-link]
 */
import './share-words.js';
import * as S from './share-link.js';
import { stripForViewer } from './share-strip.js';

export function mountShareLink({ ST, root, el, t, status }) {
  const num = (v) => Number(v).toLocaleString(document.documentElement.lang || undefined);
  const editor = () => (ST.mode === 'ifc' && ST.editor ? ST.editor : null);

  /** → { link, left, length } or { over: true, length } or { toobig: bytes }. */
  async function make(strip = true) {
    const e = editor();
    if (!e) throw new Error(t('model.needs.ifc'));
    window.dispatchEvent(new Event('bimcraft-before-save'));   // a sheet held open is put in the model first
    try { ST.placesUi?.beforeSave(); } catch (err) { console.warn('share link:', err); }
    const { tidyForExport } = await import('./ifc-export-tidy.js');
    let bytes = tidyForExport(e.save()).bytes, left = null;
    if (strip) ({ bytes, left } = stripForViewer({ WebIFC: e.W, api: e.api }, bytes));
    if (bytes.length > S.MAX_UNPACKED) return { toobig: bytes.length, left };
    const link = S.makeLink(location.origin + location.pathname, await S.packLink(bytes, ST.ifcName || 'model.ifc'));
    return S.lengthClass(link.length) === 'over' ? { over: true, length: link.length, left } : { link, length: link.length, left };
  }

  const leftLine = (left) => {
    if (!left) return t('share.strip.off');
    const list = ['steps', 'copies', 'notes', 'types', 'materials', 'pictures'].filter((k) => left[k]).map((k) => t('share.left.' + k, { n: num(left[k]) }));
    return list.length ? t('share.left', { list: list.join(', ') }) : t('share.left.none');
  };

  async function copy(text, area, done, say) {
    try { await navigator.clipboard.writeText(text); say(done); return; } catch { /* no permission: the person copies it */ }
    area.value = text;
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    say(ok ? done : t('share.copy_failed'));
  }

  function open() {
    if (!editor()) { status(t('model.needs.ifc'), true); return null; }
    document.querySelector('dialog[data-share-dialog]')?.remove();
    const strip = el('input', { type: 'checkbox', 'data-share-strip': '' });
    strip.checked = true;
    const length = el('p', { 'data-share-length': '', role: 'status' });
    const kind = el('p', { 'data-share-class': '' });
    const left = el('p', { className: 'bc-muted', 'data-share-left': '' });
    const area = el('textarea', { className: 'field-cc bc-share-text', rows: '3', readOnly: true, spellcheck: 'false', 'aria-label': t('share.link'), 'data-share-text': '' });
    const said = el('p', { 'data-share-said': '', role: 'status' });
    const say = (s) => { said.textContent = s; };
    let link = '';
    const copyLink = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-share-copy': '' }, t('share.copy_link'));
    const copySnippet = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-share-snippet': '' }, t('share.copy_snippet'));
    copyLink.addEventListener('click', () => { area.value = link; copy(link, area, t('share.copied.link'), say); });
    copySnippet.addEventListener('click', () => { const s = S.snippet(link); area.value = s; copy(s, area, t('share.copied.snippet'), say); });
    const dlg = el('dialog', { className: 'bc-dialog', 'data-share-dialog': '', 'aria-label': t('share.title') },
      el('form', { method: 'dialog' }, el('h2', { className: 'bc-h' }, t('share.title')),
        el('p', {}, t('share.lede')),
        el('p', {}, el('label', { title: t('share.strip.title') }, strip, ' ' + t('share.strip'))),
        left, length, kind, area, said,
        el('p', { className: 'bc-lib-actions' }, copyLink, ' ', copySnippet, ' ', el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel', 'data-share-close': '' }, t('share.close')))));
    let turn = 0;
    async function show() {
      const mine = ++turn;
      link = '';
      copyLink.disabled = copySnippet.disabled = true;
      dlg.dataset.state = 'busy';
      length.textContent = t('share.packing');
      kind.textContent = left.textContent = said.textContent = area.value = '';
      area.hidden = false;
      await new Promise((ok) => setTimeout(ok, 30));   // the words are on screen before the work starts
      try {
        const r = await make(strip.checked);
        if (mine !== turn) return;
        left.textContent = leftLine(r.left);
        if (r.toobig) { length.textContent = t('share.too_big', { mb: (r.toobig / 1048576).toFixed(1), max: num(S.MAX_UNPACKED / 1048576) }); area.hidden = true; }
        else if (r.over) { length.textContent = t('share.over', { n: num(r.length), max: num(S.MAX_LINK) }); area.hidden = true; }
        else {
          const c = S.lengthClass(r.length);
          link = r.link;
          length.textContent = t('share.length', { n: num(r.length) });
          kind.textContent = t('share.class.' + c, { max: num(c === 'everywhere' ? S.EVERYWHERE : S.BROWSERS) });
          area.value = link;
          copyLink.disabled = copySnippet.disabled = false;
        }
        dlg.dataset.state = link ? 'ready' : 'refused';
      } catch (err) {
        console.warn('share link:', err?.message || err);
        length.textContent = t('share.failed', { error: String(err?.message || err) });
        dlg.dataset.state = 'failed';
      }
    }
    strip.addEventListener('change', show);
    dlg.addEventListener('close', () => { turn++; dlg.remove(); });
    document.body.append(dlg);
    dlg.showModal();
    show();
    return dlg;
  }

  root.querySelectorAll('[data-share-link]').forEach((b) => {
    b.title = t('share.command.title');
    b.append(' ' + t('share.command'));
    b.addEventListener('click', () => { try { open(); } catch (err) { console.error(err); status(String(err.message || err), true); } });
  });
  return { open, make };
}
