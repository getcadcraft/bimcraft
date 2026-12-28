/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-save-unit-ui.js: the "Length unit" pick beside Save as IFC (ifc-save-unit.js does the rewrite) and the question
 * about rooms and areas that are not enclosed (ifc-save-rooms.js), asked before the file is written.
 *
 *   const u = mountSaveUnit({ ST, ui, status, cur, schemaPick, settings, showElements });
 *   u.sync()               after the open model changed (the list is rebuilt; hidden with no IFC model)
 *   u.pick()               the unit to write: '' = as the file
 *   u.differs()            the pick would write another unit than the file last written (so there is something to save)
 *   u.saved(unit)          a file was written in `unit` ('' = as the file)
 *   u.check(tool)          → { go, warnings }: asks the person (never for a tool) when something is not enclosed
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { lengthUnitOf } from './ifc-util.js';
import { keyOfMm, UNITS } from './ifc-save-unit.js';
import { roomWarnings, MAX_SPACES } from './ifc-save-rooms.js';

const KEY = 'cc-bim:ifc-unit';
const mem = () => { try { const v = window.localStorage.getItem(KEY) || ''; return UNITS.includes(v) ? v : ''; } catch (e) { return ''; } };
const remember = (k) => { try { window.localStorage.setItem(KEY, k); } catch (e) { /* private window: the pick lasts for this model only */ } };
const SHOWN = 12;

export function mountSaveUnit(host) {
  const { ST, ui, status, cur, schemaPick, showElements } = host;   // host.settings is read when used: bimcraft.js declares it after this mounts
  const picks = new WeakMap(), written = new WeakMap();   // per open model
  let sel = null;
  const model = () => (ST.mode === 'ifc' && ST.editor ? cur() : null);
  const fileKey = () => { try { const u = lengthUnitOf(ST.editor.api, ST.editor.mid); return u.stated ? keyOfMm(u.mm) : ''; } catch (e) { return ''; } };
  const unit = {
    pick: () => { const m = model(); return m ? picks.get(m) ?? mem() : ''; },
    name: (k) => t('save.unit.name.' + k),
    done: (k) => t('save.unit.done.' + k),
    differs() {
      const m = model();
      if (!m) return false;
      const file = fileKey();
      return !!file && (unit.pick() || file) !== (written.get(m) || file);
    },
    saved(k) { const m = model(); if (m) written.set(m, k || ''); },
    sync() {
      const m = model();
      if (!m) { sel?.remove(); sel = null; return; }
      if (!sel) {
        sel = el('select', { className: 'select-cc bc-schema-pick', 'data-ifc-unit': '', 'aria-label': t('save.unit.label') });
        sel.addEventListener('change', () => { picks.set(model(), sel.value); remember(sel.value); ST.saveStateChanged?.(); });
        const after = ui.save?.parentElement?.querySelector('[data-ifc-schema]') || ui.save;
        after?.after(sel);
      }
      const file = fileKey(), k = unit.pick();
      sel.replaceChildren(...UNITS.map((u) => el('option', { value: u, selected: u === k }, u ? unit.name(u) : file ? t('save.unit.asfile', { unit: file }) : t('save.unit.asfile.plain'))));
      sel.value = k;
      sel.title = t('save.unit.title');
    },
    async check(tool = false) {
      if (!ST.editor) return { go: true, warnings: [] };
      let list = [];
      if (tool || host.settings.saveRoomCheck !== false) {
        try { list = roomWarnings(ST.editor.api, ST.editor.mid, ST.editor.W); } catch (e) { console.error(e); }
        if (list.skipped) console.info('Save as IFC: ' + list.skipped + ' spaces with no shape and no placement were not checked.');   // i18n-ignore: the log
      }
      const warnings = list.map((w) => ({ kind: w.kind, id: w.id, name: w.name, storey: w.storey }));
      if (tool || !warnings.length) return { go: true, warnings };
      const rows = warnings.slice(0, SHOWN).map((w) => t(w.storey ? 'save.rooms.line' : 'save.rooms.line.nolevel', { name: w.name, level: w.storey, why: t('save.rooms.why.' + w.kind) }));
      if (warnings.length > SHOWN) rows.push(t('save.rooms.more', { n: warnings.length - SHOWN }));
      if (list.capped) rows.push(t('save.rooms.capped', { n: MAX_SPACES }));
      const choice = await schemaPick.ask(t('save.rooms.title'), [t('save.rooms.text', { n: warnings.length })], rows,
        [{ value: 'anyway', label: t('save.rooms.anyway'), primary: true }, { value: 'show', label: t('save.rooms.show') }, { value: 'cancel', label: t('dialog.cancel') }], host.leftOut?.block());
      if (choice === 'show') { showElements(warnings.map((w) => w.id), list[0]); status(t('save.rooms.shown', { n: warnings.length })); }
      else if (choice !== 'anyway') status(t('save.rooms.cancelled'));
      return { go: choice === 'anyway', warnings };
    },
  };
  window.bimcraftSaveUnit = unit;   // test hook
  return unit;
}
