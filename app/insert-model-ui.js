/* SPDX-License-Identifier: Apache-2.0 */
/**
 * insert-model-ui.js — the Insert from a model file dialog (MW.1064; insert-model.js reads the file, drawn-clip.js makes the
 * elements). Edit › More, the command edit.insert-model and the Find a command list call MS.insertModel(). The file is loaded as a
 * second model in memory, never shown, and closed when the dialog closes or the elements are collected.
 * The result uses the Paste result line (element-paste-ui.js) and names what stood on levels that were not ticked.
 */
import * as WebIFC from './ifc/api.js';
import { IfcModel } from './ifc-model.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { openModelFile, KINDS } from './insert-model.js';
import { drawnCount } from './clipboard.js';
import { parseLen } from './model-units.js';

export function mountInsertModel(ctx) {
  const { MS, S, root, host, show } = ctx;
  const say = (text, bad) => host.status(text, bad);
  const words = (e) => (e?.key && /^[a-z]+\.err\./.test(e.key) ? t(e.key, e.fill || {}) : t('model.err.failed', { why: e?.message || e }));

  /** "3 walls, 1 stair" for a level's or a left-out set's counts. */
  const countText = (counts) => KINDS.filter((k) => counts[k]).map((k) => t('copylv.n.' + k, { n: counts[k] })).join(', ');

  MS.insertModel = () => {
    if (!S.on) show(true);
    if (!S.on || !S.data?.levels.length) { say(t('drawnclip.err.nolevel'), true); return; }
    let file = null, opening = 0;
    const closeFile = () => { if (file) { file.close(); file = null; } };
    const input = el('input', { type: 'file', accept: '.ifc,.ifczip', 'data-insert-file': '' });
    const err = el('p', { className: 'bc-muted', role: 'alert', 'data-insert-err': '' });
    const list = el('div', { className: 'bc-ctl-list', role: 'group', 'aria-label': t('insertmodel.levels'), 'data-insert-levels': '' });
    const ok = el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok', 'data-insert-ok': '', disabled: true }, t('insertmodel.ok'));
    let boxes = [];
    const sync = () => { ok.disabled = !file || !boxes.some((b) => b.box.checked) || (onto.value === 'levels' && !chooser.chosen().length); };
    const chooser = MS.levelChooser(sync);
    const ontoName = el('input', { type: 'radio', name: 'bc-insert-onto', value: 'name', checked: true, 'data-insert-onto': 'name' });
    const ontoLevels = el('input', { type: 'radio', name: 'bc-insert-onto', value: 'levels', 'data-insert-onto': 'levels' });
    const onto = { get value() { return ontoLevels.checked ? 'levels' : 'name'; } };
    chooser.node.hidden = true;
    for (const r of [ontoName, ontoLevels]) r.addEventListener('change', () => { chooser.node.hidden = onto.value !== 'levels'; sync(); });
    const sx = el('input', { type: 'text', value: '0', size: 8, 'data-insert-x': '', 'aria-label': t('insertmodel.x') });
    const sy = el('input', { type: 'text', value: '0', size: 8, 'data-insert-y': '', 'aria-label': t('insertmodel.y') });

    input.addEventListener('change', async () => {
      const f = input.files?.[0], mine = ++opening;
      closeFile(); boxes = []; list.replaceChildren(); err.textContent = ''; sync();
      if (!f) return;
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const m = await openModelFile(WebIFC, IfcModel, bytes, { name: f.name });
        if (mine !== opening) { m.close(); return; }
        file = m;
        boxes = m.levels.map((l) => ({ l, box: el('input', { type: 'checkbox', value: l.guid, 'data-insert-level': l.name, checked: l.n > 0, disabled: l.n === 0 }) }));
        list.append(...boxes.slice().reverse().map((b) => el('label', { className: 'bc-check' }, b.box, el('span', {}, t('copylv.level', { name: b.l.name, what: b.l.n ? countText(b.l.counts) : t('insertmodel.empty') })))));
        list.addEventListener('change', sync);
      } catch (e) { if (mine === opening) err.textContent = words(e); }
      sync();
    });

    const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-insert-h', 'data-insert-dialog': '' },
      el('form', { method: 'dialog' },
        el('h2', { className: 'bc-h', id: 'bc-insert-h' }, t('insertmodel.title')),
        el('p', {}, t('insertmodel.what')),
        el('label', {}, t('insertmodel.file') + ' ', input), err, list,
        el('fieldset', {}, el('legend', {}, t('insertmodel.onto')),
          el('label', { className: 'bc-check' }, ontoName, el('span', {}, t('insertmodel.onto.name'))),
          el('label', { className: 'bc-check' }, ontoLevels, el('span', {}, t('insertmodel.onto.levels'))),
          chooser.node),
        el('p', {}, t('insertmodel.shift') + ' ', sx, ' ', sy),
        el('p', { className: 'bc-muted' }, t('insertmodel.rules')),
        el('p', { className: 'bc-lib-actions' }, ok, el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('model.gp.cancel')))));
    dlg.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'ok' || !file) return;
      let got;
      try {
        const x = parseLen(sx.value || '0', S.units), y = parseLen(sy.value || '0', S.units);
        if (!Number.isFinite(x) || !Number.isFinite(y)) throw Object.assign(new Error('insert.err.shift'), { key: 'insert.err.shift' });
        got = { ...file.collect(boxes.filter((b) => b.box.checked).map((b) => b.l.guid)), shift: [x, y] };
      } catch (er) { say(words(er), true); return; }
      finally { closeFile(); }
      const left = countText(got.left);
      const extra = left ? t('insertmodel.left', { what: left }) + (got.left.stairs ? ' ' + t('insertmodel.left.stairs') : '') : '';
      const spec = onto.value === 'levels' ? { mode: 'levels', levels: chooser.chosen() } : { mode: 'place' };
      MS.drawnRun({ data: got.data, count: drawnCount(got.data) }, { ...spec, shift: got.shift }, false, extra);
    });
    dlg.addEventListener('close', () => { closeFile(); dlg.remove(); });
    root.append(dlg);
    dlg.showModal();
  };
}
