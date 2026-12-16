/* SPDX-License-Identifier: Apache-2.0 */
/**
 * favourite-families-ui.js — the words, lists and dialog of favourite families (MW.750): the star, the favourites at the head of the
 * family drop-downs, the sentence about a project family that stays, and "Favourite families…" (remove, save to a file, read a file).
 * The store and the rules are favourite-families.js.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import * as F from './favourite-families.js';

export const PREFIX = 'fav:';   // a drop-down value for a favourite that is not in the project yet
export const copyName = (name, n) => t(n > 1 ? 'famfav.copy_n' : 'famfav.copy', { name, n });
export const words = (key, v) => (String(key).startsWith('famfav.') ? t(key, v) : String(key));
export const offers = (w) => (w ? F.offers(w, F.list(), copyName) : []);
export const recordFor = (value) => (String(value).startsWith(PREFIX) ? F.list().find((r) => r.favId === String(value).slice(PREFIX.length)) || null : null);
/** The sizes of a favourite that is not in the project, as the tools list them. */
export const recordSizes = (rec) => (rec.family.sizes || []).map((z, i) => ({ guid: PREFIX + i, name: z.name, values: z.values, count: 0 }));

/** `list` ([{ key, name }]) with the favourites that `keep(recipe)` takes at its head, each with a star. */
export function favouritesFirst(w, list, keep) {
  const first = [], used = new Set();
  for (const o of offers(w)) {
    if (!keep(o.rec.family)) continue;
    const key = o.inProject ? o.key : PREFIX + o.rec.favId;
    if (used.has(key)) continue;
    used.add(key);
    first.push({ key, name: '★ ' + o.name });
  }
  return [...first, ...list.filter((x) => !used.has(x.key))];
}

/** What to say after a favourite was copied in (got = adopt()'s answer): a project family of the same name stayed as it was. */
export const addedText = (got) => (got.clash ? t('famfav.kept', { name: got.clash, copy: got.name }) : t('famfav.added', { name: got.name }));

export function starButton(on, name, onClick, props = {}) {
  const label = t(on ? 'famfav.unstar' : 'famfav.star', { name });
  return el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'aria-pressed': String(on), 'aria-label': label, title: label, onClick, ...props },
    el('i', { className: 'bi ' + (on ? 'bi-star-fill' : 'bi-star'), 'aria-hidden': 'true' }));
}

/** "Favourite families…": every favourite with a remove (and Add to this model); save all to a file; read a file. */
export async function openFavourites({ root, download, add = null, inProject = () => false }) {
  const rows = el('div', { 'data-famfav-list': '' }), note = el('p', { role: 'status', 'data-famfav-note': '', className: 'bc-muted' });
  const dlg = el('dialog', { className: 'bc-dialog bc-fam-dlg', 'aria-label': t('famfav.title'), 'data-famfav': '' });
  const button = (text, fn, props = {}) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: fn, ...props }, text);
  const say = (text, bad) => { note.textContent = text; note.className = bad ? 'bc-error' : 'bc-muted'; };
  const guard = async (fn) => { try { await fn(); } catch (e) { say(words(e.message), true); } };
  function draw() {
    const all = F.list();
    rows.replaceChildren(...(all.length ? all.map((r) => {
      const name = F.nameOfRecord(r), sizes = (r.family.sizes || []).length, here = inProject(r);
      return el('div', { 'data-famfav-row': r.favId, style: 'display:flex;gap:.5rem;align-items:center;margin:.3rem 0' },   // i18n-ignore: CSS
        el('span', { style: 'flex:1' }, name), el('span', { className: 'bc-muted' }, t('famfav.sizes', { n: sizes })),   // i18n-ignore: CSS
        here ? el('span', { className: 'bc-muted' }, t('famfav.here')) : add ? button(t('famfav.add'), () => guard(async () => { say(add(r) || ''); draw(); }), { 'data-famfav-add': r.favId }) : null,
        el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'aria-label': t('famfav.remove', { name }), title: t('famfav.remove', { name }), 'data-famfav-remove': '', onClick: () => guard(async () => { await F.remove(r.favId); say(t('famfav.removed', { name })); draw(); }) }, '×'));
    }) : [el('p', { className: 'bc-muted', 'data-famfav-empty': '' }, t('famfav.empty'))]));
    out.disabled = clear.disabled = !all.length;
  }
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-famfav-file': '' });
  file.addEventListener('change', () => guard(async () => {
    const f = file.files?.[0]; file.value = '';
    if (!f) return;
    if (f.size > F.MAX_TEXT) throw new Error('famfav.err.file');
    const { records, bad } = F.importText(await f.text());
    if (records.length) await F.put(...records);
    say(t('famfav.imported', { n: records.length }) + (bad ? ' ' + t('famfav.skipped', { n: bad }) : ''), !!bad);
    draw();
  }));
  const out = button(t('famfav.export'), () => guard(async () => {
    const all = await F.load();
    download('favorite-families.json', F.exportText(all), 'application/json');   // i18n-ignore: a file name
    say(t('famfav.exported', { n: all.length }));
  }), { 'data-famfav-export': '' });
  let armed = false;
  const clear = button(t('famfav.clear'), () => guard(async () => {
    if (!armed) { armed = true; clear.textContent = t('famfav.clear_confirm'); return; }
    armed = false; clear.textContent = t('famfav.clear');
    await F.clear(); say(t('famfav.cleared')); draw();
  }), { 'data-famfav-clear': '' });
  dlg.append(el('h2', { className: 'bc-h' }, t('famfav.title')), el('p', { className: 'bc-muted' }, t('famfav.about')), rows, note,
    el('p', { className: 'bc-fam-acts' }, out, button(t('famfav.import'), () => file.click(), { 'data-famfav-import': '' }), clear, button(t('famfav.done'), () => dlg.close(), { 'data-famfav-done': '' })), file);
  dlg.addEventListener('keydown', (e) => e.stopPropagation());
  dlg.addEventListener('close', () => dlg.remove());
  try { await F.load(); } catch (e) { say(t('famfav.err.store'), true); }
  draw();
  root.append(dlg); dlg.showModal();
  return dlg;
}
