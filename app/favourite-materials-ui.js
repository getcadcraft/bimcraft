/* SPDX-License-Identifier: Apache-2.0 */
/**
 * favourite-materials-ui.js — the words and the dialog of favourite materials (MW.687): the copy's name beside a project's own, the
 * mark a favourite wears in a material list, the star, and "Favourite materials…" (rename, remove, save to a file, read a file).
 * The store and the rules are favourite-materials.js.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import * as F from './favourite-materials.js';

export const copyName = (name, n) => t(n > 1 ? 'matfav.copy_n' : 'matfav.copy', { name, n });
/** The name in a drop-down list: favourites wear a star. */
export const optionLabel = (o) => (o.fav ? '★ ' + o.material.name : o.material.name);
/** What a material list offers, favourites first. */
export const offers = (projectList, patterns) => F.offerMaterials(projectList, F.list(), patterns, copyName);
export const words = (key, v) => (String(key).startsWith('matfav.') ? t(key, v) : String(key));

export function starButton(on, name, onClick, props = {}) {
  const label = t(on ? 'matfav.unstar' : 'matfav.star', { name });
  return el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'aria-pressed': String(on), 'aria-label': label, title: label, onClick, ...props },
    el('i', { className: 'bi ' + (on ? 'bi-star-fill' : 'bi-star'), 'aria-hidden': 'true' }));
}

/** "Favourite materials…": every favourite with its name to change and a remove; save all to a file; read a file. */
export async function openFavourites({ root, download, onClose = () => {} }) {
  const rows = el('div', { 'data-matfav-list': '' }), note = el('p', { role: 'status', 'data-matfav-note': '', className: 'bc-muted' });
  const dlg = el('dialog', { className: 'bc-dialog bc-fam-dlg', 'aria-label': t('matfav.title'), 'data-matfav': '' });
  const button = (text, fn, props = {}) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: fn, ...props }, text);
  const say = (text, bad) => { note.textContent = text; note.className = bad ? 'bc-error' : 'bc-muted'; };
  const guard = async (fn) => { try { await fn(); } catch (e) { say(words(e.message), true); } };
  function draw() {
    const all = F.list();
    rows.replaceChildren(...(all.length ? all.map((r) => {
      const name = el('input', { className: 'bc-input', value: F.nameOfRecord(r), maxlength: r.kind === 'photo' ? 80 : 100, 'aria-label': t('matfav.name') });
      name.addEventListener('change', () => guard(async () => {
        const v = name.value.trim();
        if (!v) { name.value = F.nameOfRecord(r); return; }
        await F.put(r.kind === 'photo' ? { ...r, photo: { ...r.photo, name: v } } : { ...r, material: { ...r.material, name: v } });
        say(t('matfav.renamed', { name: v }));
        draw();
      }));
      const color = r.kind === 'photo' ? r.photo.color : r.material.color;
      return el('div', { 'data-matfav-row': r.favId, style: 'display:flex;gap:.5rem;align-items:center;margin:.3rem 0' },   // i18n-ignore: CSS
        el('span', { style: 'flex:0 0 1.5rem;height:1.5rem;border:1px solid #888;background:' + color, 'aria-hidden': 'true' }),   // i18n-ignore: CSS
        name, el('span', { className: 'bc-muted' }, t(r.kind === 'photo' ? 'matfav.kind.photo' : 'matfav.kind.project')),
        el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'aria-label': t('matfav.remove', { name: F.nameOfRecord(r) }), title: t('matfav.remove', { name: F.nameOfRecord(r) }), 'data-matfav-remove': '', onClick: () => guard(async () => { await F.remove(r.favId); say(t('matfav.removed', { name: F.nameOfRecord(r) })); draw(); }) }, '×'));
    }) : [el('p', { className: 'bc-muted', 'data-matfav-empty': '' }, t('matfav.empty'))]));
    out.disabled = clear.disabled = !all.length;
  }
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-matfav-file': '' });
  file.addEventListener('change', () => guard(async () => {
    const f = file.files?.[0]; file.value = '';
    if (!f) return;
    if (f.size > F.MAX_TEXT) throw new Error('matfav.err.file');
    const { records, bad } = F.importText(await f.text());
    if (records.length) await F.put(...records);
    say(t('matfav.imported', { n: records.length }) + (bad ? ' ' + t('matfav.skipped', { n: bad }) : ''), !!bad);
    draw();
  }));
  const out = button(t('matfav.export'), () => guard(async () => {
    const all = await F.load();
    download('favourite-materials.json', F.exportText(all), 'application/json');   // i18n-ignore: a file name
    say(t('matfav.exported', { n: all.length }));
  }), { 'data-matfav-export': '' });
  let armed = false;
  const clear = button(t('matfav.clear'), () => guard(async () => {
    if (!armed) { armed = true; clear.textContent = t('matfav.clear_confirm'); return; }
    armed = false; clear.textContent = t('matfav.clear');
    await F.clear(); say(t('matfav.cleared')); draw();
  }), { 'data-matfav-clear': '' });
  dlg.append(el('h2', { className: 'bc-h' }, t('matfav.title')), el('p', { className: 'bc-muted' }, t('matfav.about')), rows, note,
    el('p', { className: 'bc-lib-actions' }, out, button(t('matfav.import'), () => file.click(), { 'data-matfav-import': '' }), clear, button(t('matfav.done'), () => dlg.close(), { 'data-matfav-done': '' })), file);
  dlg.addEventListener('keydown', (e) => e.stopPropagation());
  dlg.addEventListener('close', () => { dlg.remove(); onClose(); });
  try { await F.load(); } catch (e) { say(t('matfav.err.store'), true); }
  draw();
  root.append(dlg); dlg.showModal();
  return dlg;
}
