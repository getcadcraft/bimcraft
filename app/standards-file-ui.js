/* SPDX-License-Identifier: Apache-2.0 */
/**
 * standards-file-ui.js: File › Save standards and File › Read standards (MW.697; the file itself is standards-file.js).
 *   mountStandardsFile(modelUi, { root, download, fileName }) → { save(), pick(), openText(source) }
 *   Save [data-std-save] downloads <project>.ccstandards.json. Read [data-std-read] asks for a file, then the dialog [data-std-dialog]:
 *   one row per entry [data-std-item="<section>" data-std-name="…" data-std-status="new|same|differs"]; a new one has a tick
 *   [data-std-tick], a differing one a choice [data-std-action] keep | replace | rename (with [data-std-newname]); Tick all new
 *   [data-std-all]; Bring in [data-std-ok] = one undo step; what was left out [data-std-leftout].
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { ModelWriter } from './model-write.js';
import { dt } from './drawing-standard-words.js';   // MW.1687
import { fileText, parseStandards, compare, applyOp, freeName, collect, SECTIONS, NAME_OF, EXT, FILE_MAX } from './standards-file.js';
import { ensure as ensurePhotos } from './photo-materials.js';
import { knowProjectMaterials } from './paint-bim.js';

/** What replacing an entry of a section also changes in the project: said under the section's heading. */
const EFFECTS = ['materials', 'photoMaterials', 'viewTemplates', 'openingStyles', 'tagDefs', 'tagStyle', 'annotationSizes', 'penTable'];

const secNameOf = (t, s) => (s === 'drawingStandards' ? dt('stdfile.sec.drawingStandards') : t('stdfile.s.' + s.toLowerCase()));
export function mountStandardsFile(modelUi, { root, download, fileName = () => '' }) {
  let A = null;
  const editor = () => A?.ed() || null;
  const writer = () => { const e = editor(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  const say = (text, bad) => A.host.status(text, bad);
  const needs = () => { if (editor()) return false; say(t('model.needs.ifc'), true); return true; };
  const errText = (e) => (e?.key ? t(e.key, e.fill || {}) : String(e?.message || e));

  const projectName = () => String(fileName() || '').replace(/\.[A-Za-z0-9]+$/, '') || t('stdfile.project');
  function save() {
    if (needs()) return false;
    const out = fileText(writer(), projectName());
    const n = Object.values(out.counts).reduce((a, b) => a + b, 0);
    const file = projectName().replace(/[\\/:*?"<>|]+/g, '-') + EXT;
    download(file, new TextEncoder().encode(out.text), 'application/json');
    const broken = out.leftOut.map((x) => secNameOf(t, x.section));
    say(t('stdfile.saved', { n, file }) + (broken.length ? ' ' + t('stdfile.saved.broken', { kinds: broken.join(', ') }) : ''), broken.length > 0);
    return true;
  }

  function pick() {
    if (needs()) return;
    const input = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-std-file': '' });
    input.addEventListener('change', async () => {
      const f = input.files?.[0];
      input.remove();
      if (!f) return;
      if (f.size > FILE_MAX) { say(t('stdfile.err.big'), true); return; }
      try { openText(await f.text()); } catch (e) { say(errText(e), true); }
    });
    input.addEventListener('cancel', () => input.remove());
    A.root.append(input);
    input.click();
  }

  const label = (section, name) => (section === 'tagStyle' ? t('model.tagstyle.' + name) : section === 'annotationSizes' ? t('model.anno.k.' + name)
    : section === 'penTable' ? t('stdfile.pentable') + (name && name !== 'shown' && name !== 'table' ? ' (' + name + ')' : '') : name);
  const whyRow = (x) => {
    const kind = x.section ? secNameOf(t, x.section) : '';
    if (x.why === 'stdfile.why.many') return t('stdfile.why.many', { kind, n: x.name });
    return (kind ? kind + ': ' : '') + (x.name ? x.name + ': ' : '') + t(x.why);
  };

  function openText(source) {
    if (needs()) return false;
    const parsed = parseStandards(source);
    if (!parsed.ok) { say(t(parsed.reason), true); return false; }
    const { items, leftOut } = compare(writer(), parsed);
    const mine = collect(writer()).sections;
    const rows = new Map();   // item id → () => choice | null
    const err = el('p', { className: 'bc-input-err', role: 'alert' });
    const ok = el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok', 'data-std-ok': '', disabled: true }, t('stdfile.ok'));
    const count = () => [...rows.values()].filter((f) => f()).length;
    const changed = () => { ok.disabled = !count(); err.textContent = ''; };
    const badge = (status) => el('span', { className: 'bc-std-badge', 'data-std-badge': status }, t('stdfile.status.' + status));
    const row = (item) => {
      const name = label(item.section, item.name);
      const attrs = { className: 'bc-std-row', 'data-std-item': item.section, 'data-std-name': item.name, 'data-std-status': item.status };
      if (item.status === 'new') {
        const tick = el('input', { type: 'checkbox', className: 'form-check-input', 'data-std-tick': '' });
        tick.addEventListener('change', changed);
        rows.set(item.id, () => (tick.checked ? { action: 'add' } : null));
        return el('li', attrs, el('label', { className: 'bc-std-name' }, tick, ' ', el('span', {}, name)), badge('new'));
      }
      const used = new Set(mine[item.section].map((x) => String(NAME_OF[item.section](x)).toLowerCase()));
      const select = el('select', { className: 'form-select', 'data-std-action': '', 'aria-label': t('stdfile.action', { name }) },
        el('option', { value: 'keep' }, t('stdfile.keep')),
        item.replace ? el('option', { value: 'replace' }, t('stdfile.replace')) : null,
        item.rename ? el('option', { value: 'rename' }, t('stdfile.rename')) : null);
      const newName = item.rename ? el('input', { type: 'text', className: 'form-control', maxLength: 100, value: freeName(item.section, item.name, used), hidden: true, 'data-std-newname': '', 'aria-label': t('stdfile.newname', { name }) }) : null;
      select.addEventListener('change', () => { if (newName) newName.hidden = select.value !== 'rename'; changed(); });
      rows.set(item.id, () => (select.value === 'keep' ? null : { action: select.value, ...(select.value === 'rename' ? { name: newName.value } : {}) }));
      return el('li', attrs, el('span', { className: 'bc-std-name' }, name), badge('differs'), select, newName);
    };
    const groups = SECTIONS.map((s) => {
      const list = items.filter((i) => i.section === s);
      if (!list.length) return null;
      const open = list.filter((i) => i.status !== 'same'), same = list.filter((i) => i.status === 'same');
      return el('section', { 'data-std-section': s }, el('h3', { className: 'bc-h' }, secNameOf(t, s)),
        open.some((i) => i.status === 'differs') && EFFECTS.includes(s) ? el('p', { className: 'bc-muted' }, t('stdfile.effect.' + s.toLowerCase())) : null,
        open.length ? el('ul', { className: 'bc-std-list' }, ...open.map(row)) : null,
        same.length ? el('p', { className: 'bc-muted', 'data-std-same': '' }, t('stdfile.same', { n: same.length, names: same.map((i) => label(s, i.name)).join(', ') })) : null);
    });
    const all = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-std-all': '' }, t('stdfile.all'));
    all.hidden = !items.some((i) => i.status === 'new');
    const dlg = el('dialog', { className: 'bc-dialog bc-std-dlg', 'aria-labelledby': 'bc-std-h', 'data-std-dialog': '' },
      el('form', { method: 'dialog', noValidate: true }, el('h2', { className: 'bc-h', id: 'bc-std-h' }, t('stdfile.title')),
        el('p', {}, parsed.from ? t('stdfile.lede.from', { project: parsed.from }) : t('stdfile.lede')),
        parsed.newer ? el('p', { className: 'bc-muted', 'data-std-newer': '' }, t('stdfile.newer')) : null,
        items.length ? null : el('p', {}, t('stdfile.empty')),
        ...groups,
        leftOut.length ? el('section', { 'data-std-leftout': '' }, el('h3', { className: 'bc-h' }, t('stdfile.leftout')), el('ul', {}, ...leftOut.map((x) => el('li', {}, whyRow(x))))) : null,
        err,
        el('p', { className: 'bc-lib-actions' }, ok, all, el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('dialog.cancel')))));
    all.addEventListener('click', () => { for (const c of dlg.querySelectorAll('[data-std-tick]')) c.checked = true; changed(); });
    dlg.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'ok') { if (!e.submitter) e.preventDefault(); return; }
      const choices = {};
      for (const [id, f] of rows) { const c = f(); if (c) choices[id] = c; }
      const report = {};
      let why = null;
      try { A.commit(applyOp(parsed, choices, report), { label: t('stdfile.title'), verb: t('model.verb.changed'), onError: (x) => { why = errText(x); } }); }
      catch (x) { why = errText(x); }
      if (why) { e.preventDefault(); err.textContent = why; return; }
      const ed = editor();
      try { knowProjectMaterials(ed.api, ed.mid); ensurePhotos(ed.api, ed.mid); } catch (x) { console.error(x); }
      let done = t('stdfile.done', { added: report.added || 0, replaced: report.replaced || 0, renamed: report.renamed || 0 });
      if (report.also?.length) done += ' ' + t('stdfile.done.also', { names: report.also.map((x) => x.name).join(', ') });
      say(done);
      if (Object.keys(choices).some((id) => id.startsWith('drawingStandards:'))) setTimeout(() => window.bimcraftDrawStd?.offer({ tiedOnly: true }), 0);   // MW.1687
    });
    dlg.addEventListener('close', () => dlg.remove());
    A.root.append(dlg);
    dlg.showModal();
    return true;
  }

  A = modelUi.extend({ openStandardsRead: pick });
  root.querySelectorAll('[data-std-save]').forEach((b) => b.addEventListener('click', () => { try { save(); } catch (e) { console.error(e); say(errText(e), true); } }));
  root.querySelectorAll('[data-std-read]').forEach((b) => b.addEventListener('click', () => pick()));
  return { save, pick, openText };
}
