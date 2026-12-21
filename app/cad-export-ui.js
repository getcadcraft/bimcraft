/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cad-export-ui.js — the small dialog that asks which CAD file to save (SU.1994): DWG in one of six AutoCAD versions or DXF 2000,
 * with what goes in it. model-ui.js (the plan's Save as DWG or DXF) and res-ui.js (the drawing set's) open it.
 *
 *   askCadFormat(root, { title, note, setups }) → Promise<format key (plan-cad.js CAD_FORMATS) | null>
 *   layout (MW.1144): { chosen } adds the choice True size | Sheet as laid out (paper size); the pick is left in layout.chosen ('true' | 'paper')
 *   setups (MW.658, export-setups-ui.js projectSetups): adds the export setup list; the one picked is left in setups.chosen (null = default)
 *   MW.707: a setup that changes the units or the coordinates says so under the list
 *
 * The last choice is remembered in this browser (a convenience only: DWG 2018 when nothing is kept).
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { CAD_FORMATS } from './plan-cad.js';

const KEY = 'bimcraft.cad.format';
const SETUP_KEY = 'bimcraft.cad.setup';
const kept = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
const lastFormat = () => { try { const v = localStorage.getItem(KEY); return CAD_FORMATS[v] ? v : 'dwg'; } catch (e) { return 'dwg'; } };

const LAYOUT_KEY = 'bimcraft.cad.layout';
export function askCadFormat(root, { title = '', note = '', setups = null, layout = null, unit = '' } = {}) {
  return new Promise((done) => {
    const sel = el('select', { className: 'bc-mb-select field-cc bc-cad-format', 'data-cad-format': '', 'aria-label': t('cad.format') },
      ...Object.entries(CAD_FORMATS).map(([k, f]) => el('option', { value: k, selected: k === lastFormat() }, f.label)));
    let answer = null;
    // MW.1144: true size (as before) or each sheet as laid out, at paper size
    const lay = layout ? el('select', { className: 'bc-mb-select field-cc bc-cad-format', 'data-cad-layout': '', 'aria-label': t('cad.layout') },
      el('option', { value: 'true', selected: kept(LAYOUT_KEY) !== 'paper' }, t('cad.layout.true')), el('option', { value: 'paper', selected: kept(LAYOUT_KEY) === 'paper' }, t('cad.layout.paper'))) : null;
    const layNote = lay ? el('p', { className: 'bc-muted', 'data-cad-layout-note': '', hidden: lay.value !== 'paper' }, t('cad.layout.note', { unit })) : null;
    lay?.addEventListener('change', () => { layNote.hidden = lay.value !== 'paper'; });
    // MW.658: which layer names, colours and weights go into the file
    let list = setups ? setups.list() : [];
    const setup = setups ? el('select', { className: 'bc-mb-select field-cc bc-cad-format', 'data-cad-setup': '', 'aria-label': t('cadset.pick') }) : null;
    const writes = el('p', { className: 'bc-muted', 'data-cad-writes': '', role: 'status', hidden: true });
    const say = () => {
      const s = list.find((x) => x.name === setup.value);
      const what = [s?.units && t('cadset.units.' + s.units), s?.coords === 'survey' && t('cadset.coords.survey')].filter(Boolean);
      writes.hidden = !what.length;
      writes.textContent = what.length ? t('cadset.writes', { what: what.join(', ') }) : '';
    };
    const fill = (name) => {
      setup.replaceChildren(el('option', { value: '' }, t('cadset.default')), ...list.map((s) => el('option', { value: s.name }, s.name)));
      setup.value = list.some((s) => s.name === name) ? name : '';
      say();
    };
    setup?.addEventListener('change', say);
    if (setup) fill(kept(SETUP_KEY));
    const dlg = el('dialog', { className: 'bc-dialog bc-cad-dlg', 'data-cad-dlg': '', 'aria-labelledby': 'bc-cad-h' },
      el('h2', { id: 'bc-cad-h', className: 'bc-h' }, title),
      el('label', { className: 'bc-cad-field' }, el('span', {}, t('cad.format')), sel),
      setup ? el('div', { className: 'bc-cad-setup' },
        el('label', { className: 'bc-cad-field' }, el('span', {}, t('cadset.pick')), setup),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cad-setups': '', onClick: async () => { const name = await setups.edit(setup.value); list = setups.list(); fill(name || setup.value); } }, t('cadset.edit'))) : null,
      lay ? el('label', { className: 'bc-cad-field' }, el('span', {}, t('cad.layout')), lay) : null,
      note ? el('p', { className: 'bc-muted', 'data-cad-note': '' }, note) : null,
      layNote,
      setup ? writes : null,
      el('div', { className: 'bc-cad-actions' },
        el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-cad-save': '', onClick: () => { answer = sel.value; if (layout) { layout.chosen = lay.value; try { localStorage.setItem(LAYOUT_KEY, lay.value); } catch (e) { /* only a convenience */ } } if (setup) { setups.chosen = list.find((s) => s.name === setup.value) || null; } try { localStorage.setItem(KEY, answer); if (setup) localStorage.setItem(SETUP_KEY, setup.value); } catch (e) { /* this tab only */ } dlg.close(); } },
          el('i', { className: 'bi bi-download', 'aria-hidden': 'true' }), ' ' + t('cad.save')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cad-cancel': '', onClick: () => dlg.close() }, t('cad.cancel'))));
    dlg.addEventListener('keydown', (e) => e.stopPropagation());   // the app's keys stay out while it is open
    dlg.addEventListener('close', () => { dlg.remove(); done(answer); });
    root.append(dlg);
    dlg.showModal();
    sel.focus();
  });
}
