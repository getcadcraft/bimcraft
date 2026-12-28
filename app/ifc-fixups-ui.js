/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-fixups-ui.js — the "IFC fix-ups" panel (0.14 MW.432): ready changes run on an IFC file and saved as a new file. The changes are
 * ifc/fixups.js (cc-ifc; DOM-free), run in ifc-fixups-worker.js with progress and Cancel. Nothing here changes the open model or the source file:
 * the result is a new file, saved or opened.
 *   const fx = mountFixups({ root, ui, status, download });   fx.open()
 * Test hook: window.bimcraftFixups { open, close }. Sets (several fix-ups in order) are kept in localStorage `cc-bim:ifc-fixup-sets` and as a small JSON file.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';

const KEY = 'cc-bim:ifc-fixup-sets';
export const TESTED_MB = 47;   // the largest file the engine was run on (a 47 MB IFC2X3 model: every fix-up, 1 GB of memory, under 10 s; see the help topic)
const IDS = [
  { id: 'move-origin', inputs: [{ name: 'axes', kind: 'choice', choices: ['xy', 'xyz'], def: 'xy' }, { name: 'crs', kind: 'text', optional: true }] },
  { id: 'keep-only', inputs: [{ name: 'storey', kind: 'filter' }, { name: 'classes', kind: 'filter' }, { name: 'name', kind: 'filter' }, { name: 'property', kind: 'filter' }] },
  { id: 'remove-sets', inputs: [{ name: 'pattern', kind: 'text' }, { name: 'kind', kind: 'choice', choices: ['both', 'property', 'quantity'], def: 'both' }] },
  { id: 'merge', multi: true, inputs: [{ name: 'convert', kind: 'choice', choices: ['no', 'yes'], def: 'no' }] },
  { id: 'split-storeys', inputs: [] },
  { id: 'change-unit', inputs: [{ name: 'unit', kind: 'choice', choices: ['mm', 'cm', 'm', 'in', 'ft'], def: 'm' }] },
  { id: 'new-ids', inputs: [] },
  { id: 'header-only', inputs: [{ name: 'schema', kind: 'choice', choices: ['keep', 'IFC2X3', 'IFC4', 'IFC4X3_ADD2'], def: 'keep' }, { name: 'description', kind: 'text' }] },
];
/** This app's el() only wires onClick: other events are added here. */
const on = (node, ev, fn) => { node.addEventListener(ev, fn); return node; };
const byId = (id) => IDS.find((x) => x.id === id);
const readSets = () => { try { return JSON.parse(window.localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
const writeSets = (o) => { try { window.localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private window: the JSON file is the copy */ } };
const mb = (n) => (n / 1048576).toFixed(n > 10485760 ? 0 : 1);
const size = (n) => (n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : mb(n) + ' MB');
const show = (v) => (Array.isArray(v) ? '(' + v.join(', ') + ')' : v === undefined || v === null ? '' : String(v));

/** One result line of the engine in words. */
export function lineText(l) {
  const { code, ...p } = l;
  const key = 'ifcfix.' + String(code).replace(/^fixup\./, '');
  const params = {};
  for (const [k, v] of Object.entries(p)) params[k] = show(v);
  const s = t(key, params);
  return s === key ? code + ' ' + JSON.stringify(p) : s;
}

export function mountFixups({ root, ui, status, download, places = () => [] }) {   // places: where the open model's added models sit (places-ui.js)
  const S = { dlg: null, files: [], worker: null, results: [], steps: [], busy: false };

  const readFile = async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
  function call(msg) {
    return new Promise((resolve, reject) => {
      let w = null;
      try { w = new Worker(import.meta.resolve('./ifc-fixups-worker.js'), { type: 'module' }); } catch (e) { w = null; }
      const copies = msg.files.map((f) => ({ name: f.name, bytes: f.bytes.slice() }));
      const payload = { ...msg, files: copies };
      if (!w) {   // no worker: run here (the page waits)
        import('./ifc/fixups.js').then((m) => {
          try { resolve(msg.op === 'plan' ? m.plan(msg.id, copies, msg.inputs) : msg.op === 'set' ? m.runSet(msg.set, copies) : m.run(msg.id, copies, msg.inputs)); } catch (e) { reject(e); }
        });
        return;
      }
      S.worker = w;
      w.onmessage = (e) => {
        if (e.data.progress !== undefined) { setProgress(e.data.progress); return; }
        w.terminate(); S.worker = null;
        if (e.data.error) reject({ code: e.data.error }); else resolve(e.data.result);
      };
      w.onerror = (e) => { w.terminate(); S.worker = null; reject({ code: 'fixup.unreadable', why: e.message || '' }); };
      w.postMessage(payload, copies.map((f) => f.bytes.buffer));
    });
  }
  const cancel = () => { if (S.worker) { S.worker.terminate(); S.worker = null; } S.cancelled = true; };

  // ---- the panel
  const q = (sel) => S.dlg?.querySelector(sel);
  function setProgress(f) { const p = q('[data-fx-progress]'); if (p) { p.hidden = false; p.value = Math.round((f || 0) * 100); } }
  function setBusy(on) {
    S.busy = on;
    for (const b of S.dlg.querySelectorAll('[data-fx-preview],[data-fx-run]')) b.disabled = on || !S.files.length;
    for (const b of S.dlg.querySelectorAll('[data-fx-set-run]')) b.disabled = on || !S.files.length || !S.steps.length;
    q('[data-fx-cancel]').hidden = !on;
    const p = q('[data-fx-progress]'); p.hidden = !on; p.value = 0;
  }
  const fixup = () => byId(q('[data-fx-id]').value);
  function inputs() {
    const o = {};
    for (const i of fixup().inputs) { const c = q('[data-fx-in="' + i.name + '"]'); if (c && c.value !== '') o[i.name] = c.value; }
    if (q('[data-fx-places]')?.checked) o.records = places();
    return o;
  }
  function drawInputs() {
    const f = fixup(), box = q('[data-fx-inputs]');
    box.replaceChildren(...f.inputs.map((i) => el('label', { className: 'bc-fx-field' }, el('span', {}, t('ifcfix.in.' + f.id + '.' + i.name)),
      i.kind === 'choice'
        ? el('select', { className: 'select-cc', 'data-fx-in': i.name }, ...i.choices.map((c) => el('option', { value: c, selected: c === i.def }, t('ifcfix.opt.' + c) === 'ifcfix.opt.' + c ? c : t('ifcfix.opt.' + c))))
        : el('input', { type: 'text', className: 'input-cc', 'data-fx-in': i.name, placeholder: t('ifcfix.ph.' + f.id + '.' + i.name) === 'ifcfix.ph.' + f.id + '.' + i.name ? '' : t('ifcfix.ph.' + f.id + '.' + i.name) }))));
    if (f.id === 'merge' && places().length) box.append(el('label', { className: 'bc-fx-field' }, el('input', { type: 'checkbox', checked: true, 'data-fx-places': '' }), ' ', el('span', {}, t('ifcfix.in.merge.places'))));
    q('[data-fx-desc]').textContent = t('ifcfix.desc.' + f.id);
    S.results = []; drawResults(); q('[data-fx-out]').replaceChildren();   // what was shown belonged to the other fix-up
  }
  function drawFiles() {
    const ul = q('[data-fx-filelist]');
    ul.replaceChildren(...S.files.map((f) => el('li', {}, f.name + ' (' + size(f.bytes.length) + ')')));
    const total = S.files.reduce((n, f) => n + f.bytes.length, 0);
    q('[data-fx-limit]').textContent = t('ifcfix.limit', { mb: TESTED_MB }) + (total > TESTED_MB * 1048576 ? ' ' + t('ifcfix.limit.over', { mb: mb(total) }) : '');
    setBusy(false);
  }
  const lines = (arr, head) => [head ? el('li', { className: 'bc-fx-head' }, head) : null, ...arr.map((l) => el('li', { 'data-fx-line': l.code }, lineText(l)))].filter(Boolean);
  const refusedLi = (r, head) => el('li', { className: 'bc-fx-refused', 'data-fx-refused': r.code }, (head ? head + ': ' : '') + t('ifcfix.refused') + ' ' + lineText({ ...r, code: r.code }));

  /** The groups a fix-up runs on: one group of all files for a merge, else one per file. */
  const groups = (id) => (byId(id)?.multi ? [S.files] : S.files.map((f) => [f]));

  async function preview() {
    if (S.busy || !S.files.length) return;
    const out = q('[data-fx-out]'); out.replaceChildren(); S.results = []; drawResults();
    setBusy(true); S.cancelled = false;
    const id = fixup().id, inp = inputs();
    try {
      for (const g of groups(id)) {
        const r = await call({ op: 'plan', id, files: g, inputs: inp });
        const head = g.length > 1 ? null : g[0].name;
        if (!r.ok) out.append(refusedLi(r.refused, head));
        else out.append(...lines(r.lines, head), ...r.examples.map((x) => el('li', { className: 'bc-fx-example', 'data-fx-example': '' }, lineText(x))));
      }
      status(t('ifcfix.previewed'));
    } catch (e) { if (!S.cancelled) out.append(refusedLi({ code: e.code || 'fixup.unreadable', why: e.why || '' })); else out.append(el('li', {}, t('ifcfix.cancelled'))); }
    setBusy(false);
  }

  async function runOne(op, payload) {
    const out = q('[data-fx-out]'); out.replaceChildren(); S.results = []; drawResults();
    setBusy(true); S.cancelled = false;
    try {
      for (const g of payload.groups) {
        const r = await call({ op, id: payload.id, files: g, inputs: payload.inputs, set: payload.set });
        const head = g.length > 1 ? null : g[0].name;
        if (!r.ok) { out.append(refusedLi(r.refused, head)); continue; }
        const rl = r.report ? r.report.lines : [];
        out.append(el('li', { className: 'bc-fx-head' }, (head || t('ifcfix.group', { n: g.length })) + ' — ' + (r.none || !r.files.length ? t('ifcfix.nochange') : t('ifcfix.report'))), ...lines(rl));
        for (const f of r.files) S.results.push(f);
      }
      status(t('ifcfix.done', { n: S.results.length }));
    } catch (e) { out.append(el('li', {}, e.code === 'cancelled' || S.cancelled ? t('ifcfix.cancelled') : t('ifcfix.fail') + ' ' + lineText({ code: e.code || 'fixup.unreadable', why: e.why || '' }))); }
    setBusy(false); drawResults();
  }
  const run = () => (S.busy || !S.files.length ? null : runOne('run', { groups: groups(fixup().id), id: fixup().id, inputs: inputs() }));

  function drawResults() {
    const box = q('[data-fx-result]');
    box.hidden = !S.results.length;
    box.replaceChildren(...(S.results.length ? [el('h3', { className: 'bc-h' }, t('ifcfix.results'))] : []), ...S.results.map((f, i) => el('p', { className: 'bc-fx-res', 'data-fx-res': f.name },
      el('span', {}, f.name + ' (' + size(f.bytes.length) + ')'), ' ',
      el('button', { type: 'button', className: 'btn-plot btn-xs-cc', 'data-fx-save': String(i), onClick: () => saveResult(f) }, t('ifcfix.save')), ' ',
      el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-fx-open': String(i), onClick: () => openResult(f) }, t('ifcfix.open')))));
  }
  const ensureNew = (name) => (S.files.some((s) => s.name === name) ? name.replace(/\.ifc$/i, '') + '-new.ifc' : name);   // never the source's name
  function saveResult(f) { download(ensureNew(f.name), f.bytes, 'application/x-step'); status(t('ifcfix.saved', { name: ensureNew(f.name) })); }
  function openResult(f) {
    const dt = new DataTransfer();
    dt.items.add(new File([f.bytes], ensureNew(f.name), { type: 'application/x-step' }));
    ui.file.files = dt.files;
    ui.file.dispatchEvent(new Event('change', { bubbles: true }));
    close();
  }

  // ---- sets
  function drawSet() {
    const ol = q('[data-fx-set-steps]');
    ol.replaceChildren(...S.steps.map((s, i) => el('li', { 'data-fx-step': s.id }, t('ifcfix.name.' + s.id) + (Object.keys(s.inputs).length ? ' — ' + Object.entries(s.inputs).map(([k, v]) => v).join(', ') : '') + ' ',
      el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'aria-label': t('ifcfix.set.remove'), onClick: () => { S.steps.splice(i, 1); drawSet(); } }, '×'))));
    const sets = readSets();
    const sel = q('[data-fx-set-pick]');
    sel.replaceChildren(el('option', { value: '' }, t('ifcfix.set.pick')), ...Object.keys(sets).sort().map((n) => el('option', { value: n }, n)));
    const have = S.steps.length > 0;
    q('[data-fx-set-save]').disabled = !have; q('[data-fx-set-run]').disabled = !have || !S.files.length || S.busy;
  }
  const setNow = () => ({ name: q('[data-fx-set-name]').value.trim() || t('ifcfix.set.default'), steps: S.steps });
  function saveSet() {
    const set = setNow();
    const all = readSets(); all[set.name] = set; writeSets(all);
    const json = JSON.stringify({ format: 'cc-ifc-fixup-set', version: 1, name: set.name, steps: set.steps }, null, 2);
    download(set.name.replace(/[^\w.-]+/g, '_') + '.ifcfixups.json', new TextEncoder().encode(json), 'application/json');
    status(t('ifcfix.set.saved', { name: set.name })); drawSet();
  }
  function takeSet(o) {
    if (!o || o.format !== 'cc-ifc-fixup-set' || !Array.isArray(o.steps) || !o.steps.every((s) => s && byId(s.id))) { status(t('ifcfix.set.bad'), true); return; }
    S.steps = o.steps.map((s) => ({ id: s.id, inputs: s.inputs && typeof s.inputs === 'object' ? s.inputs : {} }));
    q('[data-fx-set-name]').value = o.name || ''; drawSet();
  }
  async function runSet() {
    if (S.busy || !S.steps.length || !S.files.length) return;
    const multi = S.steps.some((s) => byId(s.id).multi);
    await runOne('set', { groups: multi ? [S.files] : S.files.map((f) => [f]), set: { name: setNow().name, steps: S.steps } });
  }

  function open() {
    if (S.dlg) { S.dlg.showModal?.(); return; }
    S.files = []; S.results = []; S.steps = [];
    const dlg = S.dlg = el('dialog', { className: 'bc-dialog bc-fx', 'aria-labelledby': 'bc-fx-h', 'data-ifc-fixups': '' },
      el('div', { className: 'bc-fx-body' },
        el('h2', { className: 'bc-h', id: 'bc-fx-h' }, t('ifcfix.title')),
        el('p', { className: 'bc-note' }, t('ifcfix.intro')),
        el('p', {}, el('label', { className: 'btn-line btn-sm-cc' }, t('ifcfix.pick'), ' ',
          on(el('input', { type: 'file', accept: '.ifc', multiple: true, className: 'visually-hidden', 'data-fx-files': '' }), 'change', async (e) => { S.files = await Promise.all([...e.target.files].map(readFile)); S.results = []; drawFiles(); drawResults(); drawSet(); q('[data-fx-out]').replaceChildren(); }))),
        el('ul', { className: 'bc-sub', 'data-fx-filelist': '' }),
        el('p', { className: 'bc-note', 'data-fx-limit': '' }),
        el('label', { className: 'bc-fx-field' }, el('span', {}, t('ifcfix.fixup')),
          on(el('select', { className: 'select-cc', 'data-fx-id': '' }, ...IDS.map((x) => el('option', { value: x.id }, t('ifcfix.name.' + x.id)))), 'change', drawInputs)),
        el('p', { className: 'bc-note', 'data-fx-desc': '' }),
        el('div', { 'data-fx-inputs': '' }),
        el('p', { className: 'bc-lib-actions' },
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fx-preview': '', onClick: preview }, t('ifcfix.preview')), ' ',
          el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-fx-run': '', onClick: run }, t('ifcfix.run')), ' ',
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fx-cancel': '', hidden: true, onClick: cancel }, t('ifcfix.cancel')), ' ',
          el('progress', { max: 100, value: 0, hidden: true, 'data-fx-progress': '' })),
        el('ul', { className: 'bc-sub', 'data-fx-out': '', 'aria-live': 'polite' }),
        el('div', { 'data-fx-result': '', hidden: true }),
        el('details', { className: 'bc-set', 'data-fx-set': '' }, el('summary', {}, t('ifcfix.set.title')),
          el('p', { className: 'bc-note' }, t('ifcfix.set.note')),
          el('ol', { className: 'bc-sub', 'data-fx-set-steps': '' }),
          el('p', { className: 'bc-lib-actions' },
            el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fx-set-add': '', onClick: () => { const { records, ...kept } = inputs(); S.steps.push({ id: fixup().id, inputs: kept }); drawSet(); /* places belong to the open model, not to a saved set */ } }, t('ifcfix.set.add'))),
          el('label', { className: 'bc-fx-field' }, el('span', {}, t('ifcfix.set.name')), el('input', { type: 'text', className: 'input-cc', 'data-fx-set-name': '' })),
          el('p', { className: 'bc-lib-actions' },
            el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fx-set-save': '', onClick: saveSet }, t('ifcfix.set.save')), ' ',
            el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-fx-set-run': '', onClick: runSet }, t('ifcfix.set.run'))),
          el('p', { className: 'bc-lib-actions' },
            on(el('select', { className: 'select-cc', 'data-fx-set-pick': '', 'aria-label': t('ifcfix.set.pick') }), 'change', (e) => { const s = readSets()[e.target.value]; if (s) takeSet({ format: 'cc-ifc-fixup-set', ...s }); }), ' ',
            el('label', { className: 'btn-line btn-sm-cc' }, t('ifcfix.set.load'), ' ',
              on(el('input', { type: 'file', accept: '.json,application/json', className: 'visually-hidden', 'data-fx-set-load': '' }), 'change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { try { takeSet(JSON.parse(await f.text())); } catch (x) { status(t('ifcfix.set.bad'), true); } } })))),
        el('form', { method: 'dialog', className: 'bc-lib-actions' }, el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'close', 'data-fx-close': '' }, t('dialog.close')))));
    dlg.addEventListener('close', () => { cancel(); dlg.remove(); S.dlg = null; });
    document.body.append(dlg);
    dlg.showModal();
    drawInputs(); drawFiles(); drawSet();
  }
  function close() { S.dlg?.close(); }
  root.querySelectorAll('[data-ifc-fixups-open]').forEach((b) => b.addEventListener('click', open));
  window.bimcraftFixups = { open, close };
  return { open, close };
}
