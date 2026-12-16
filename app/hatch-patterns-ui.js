/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hatch-patterns-ui.js — the project's hatch pattern window (MW.658): the list with every pattern drawn, the editor of its line
 * families (angle, origin, delta, dashes) with a live swatch, and .pat files in and out. The engine is hatch-patterns.js.
 *
 *   openPatterns(A, { selected, onClose(name) })     A = the model tools' api; onClose gets the pattern left selected ('' = none saved)
 */
import { el } from './ui-util.js';
import { op } from './model-ops.js';
import { ModelWriter } from './model-write.js';
import { isMetric } from './model-units.js';
import { readDrafting } from './drafting.js';
import { readMaterials } from './project-materials.js';
import { cleanLines, linesToRows } from './draftkit/hatch-lib.js';
import { readPatterns, writePatterns, cleanPattern, fromPat, toPat, swatchSvg, patKey, MAX_PATTERNS } from './hatch-patterns.js';

const FIELDS = ['angle', 'x', 'y', 'dx', 'dy', 'dashes'];
/** Our own SVG text (numbers only, from swatchSvg) → an element. */
const svgOf = (lines, size) => document.importNode(new DOMParser().parseFromString(swatchSvg(lines, size), 'image/svg+xml').documentElement, true);

export function openPatterns(A, { selected = '', onClose = () => {} } = {}) {
  if (!A.ed()) return;
  const t = (...a) => A.t(...a);
  const writer = () => { const e = A.ed(); return new ModelWriter(e.W, e.api, e.mid); };
  const error = el('p', { className: 'bc-error', role: 'alert', 'data-pat-error': '' });
  const say = (m) => { error.textContent = m; };
  const msg = (e) => (e.key ? t(e.key) : e.message);
  let lib = [];
  try { lib = readPatterns(writer()); } catch (e) { A.host.status(e.message, true); return; }
  let at = -1, draft = null, rows = [], dirty = false;
  const list = el('ul', { className: 'bc-pat-list', 'data-pat-list': '', 'aria-label': t('pat.list') });
  const name = el('input', { type: 'text', className: 'bc-input field-cc', maxLength: 31, 'data-pat-name': '' });
  const about = el('input', { type: 'text', className: 'bc-input field-cc', maxLength: 120, 'data-pat-desc': '' });
  const body = el('tbody');
  const preview = el('div', { className: 'bc-pat-edit', 'data-pat-preview': '' });
  const unit = el('select', { className: 'bc-input field-cc', 'data-pat-unit': '' }, el('option', { value: 'mm' }, t('cad.unit.mm')), el('option', { value: 'in' }, t('cad.unit.in')));
  unit.value = isMetric(A.units()) ? 'mm' : 'in';
  const button = (key, attr, fn, cls = 'btn-line btn-sm-cc') => el('button', { type: 'button', className: cls, [attr]: '', onClick: fn }, t(key));

  const readRows = () => rows.map((r) => Object.fromEntries(FIELDS.map((f) => [f, r[f].value])));
  function swatch() {
    const { lines, errors } = cleanLines(readRows());
    say(errors.length ? t('pat.err.row', { n: errors[0].row + 1, field: t('pat.col.' + (errors[0].field === 'count' ? 'angle' : errors[0].field)) }) : '');
    preview.replaceChildren(svgOf(lines, 160));
  }
  function drawRows(values) {
    rows = [];
    body.replaceChildren(...values.map((v, i) => {
      const r = {};
      const cells = FIELDS.map((f) => {
        r[f] = el('input', { type: 'text', inputMode: f === 'dashes' ? 'text' : 'decimal', className: 'bc-input field-cc', value: String(v[f] ?? ''), ['data-pat-' + f]: String(i), 'aria-label': t('pat.col.' + f) + ' ' + (i + 1) });
        r[f].addEventListener('input', () => { dirty = true; swatch(); });
        return el('td', {}, r[f]);
      });
      rows.push(r);
      return el('tr', {}, ...cells, el('td', {}, el('button', { type: 'button', className: 'btn-icon-cc', 'data-pat-row-del': String(i), 'aria-label': t('pat.row.del', { n: i + 1 }), onClick: () => { const all = readRows(); all.splice(i, 1); dirty = true; drawRows(all); swatch(); } }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }))));
    }));
  }
  function drawList() {
    list.replaceChildren(...lib.map((p, i) => el('li', {}, el('button', { type: 'button', 'data-pat-item': p.name, 'aria-current': i === at ? 'true' : 'false', onClick: () => { if (leave()) load(i); } }, svgOf(p.lines, 40), el('span', {}, p.name)))),
      ...(lib.length ? [] : [el('li', { className: 'bc-muted' }, t('pat.none'))]));
  }
  /** Unsaved typing is kept until the person asks again. */
  let asked = false;
  function leave() { if (!dirty || asked) { asked = false; return true; } asked = true; say(t('pat.unsaved')); return false; }
  function load(i) {
    at = i; dirty = false; asked = false;
    draft = i >= 0 ? lib[i] : { name: freeName('PATTERN'), description: '', lines: [{ angle: 45, x: 0, y: 0, dx: 0, dy: isMetric(A.units()) ? 3 : 3.175, dashes: [] }] };
    name.value = draft.name; about.value = draft.description;
    name.readOnly = i >= 0;   // hatch regions and materials use a pattern by its name
    del.disabled = i < 0;
    drawRows(linesToRows(draft.lines)); drawList(); swatch();
  }
  const freeName = (base) => { let n = base, k = 2; while (lib.some((p) => p.name === n)) n = base.slice(0, 27) + '_' + k++; return n; };
  function store(next, label) {
    let failed = null;
    A.commit(op((w) => { writePatterns(w, next); return { id: null, ids: [] }; }), { label, verb: t('model.verb.changed'), onError: (e) => { failed = e; } });
    if (failed) throw failed;
    lib = next;
  }
  const save = button('pat.save', 'data-pat-save', () => {
    try {
      const { lines, errors } = cleanLines(readRows());
      if (errors.length) { swatch(); return; }
      const p = cleanPattern({ name: name.value, description: about.value, lines });
      if (at < 0 && lib.some((o) => o.name === p.name)) { say(t('pat.err.dup')); return; }
      const next = lib.slice();
      if (at >= 0) next[at] = p; else next.push(p);
      store(next, p.name);
      load(at >= 0 ? at : next.length - 1);
      A.host.status(t('pat.saved', { name: p.name }));
    } catch (e) { say(msg(e)); }
  }, 'btn-plot btn-sm-cc');
  const del = button('pat.delete', 'data-pat-delete', () => {
    try {
      const gone = lib[at].name, w = writer();
      const used = readDrafting(w).filter((d) => d.pattern === patKey(gone)).length + readMaterials(w).filter((m) => m.pattern === gone).length;
      if (used) { say(t('pat.err.used', { name: gone, n: used })); return; }
      store(lib.filter((_, k) => k !== at), gone);
      load(lib.length ? 0 : -1);
      A.host.status(t('pat.deleted', { name: gone }));
    } catch (e) { say(msg(e)); }
  });
  const file = el('input', { type: 'file', accept: '.pat,text/plain', hidden: true, 'data-pat-file': '' });
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    try {
      if (f.size > 4e6) { say(t('pat.err.file')); return; }
      const r = fromPat(await f.text(), unit.value);
      if (!r.patterns.length) { say(t('pat.err.file')); return; }
      const next = lib.slice();
      for (const p of r.patterns) { const i = next.findIndex((o) => o.name === p.name); if (i >= 0) next[i] = p; else next.push(p); }   // the same name again: the file's takes its place
      if (next.length > MAX_PATTERNS) { say(t('pat.err.many')); return; }
      store(next, f.name);
      load(next.findIndex((p) => p.name === r.patterns[0].name));
      A.host.status(t('pat.read', { n: r.patterns.length }) + (r.skipped ? ' ' + t('pat.skipped', { n: r.skipped }) : ''));
    } catch (e) { say(msg(e)); }
  });
  const dlg = el('dialog', { className: 'bc-dialog bc-pat-dlg', 'data-pat-dlg': '', 'aria-labelledby': 'bc-pat-h' },
    el('h2', { id: 'bc-pat-h', className: 'bc-h' }, t('pat.title')),
    el('p', { className: 'bc-muted' }, t('pat.intro')),
    el('div', { className: 'bc-cadset-head' },
      el('label', { className: 'bc-cad-field' }, el('span', {}, t('pat.unit')), unit),
      button('pat.file.read', 'data-pat-read', () => file.click()),
      button('pat.file.save', 'data-pat-export', () => {
        if (!lib.length) { say(t('pat.none')); return; }
        const base = String(A.host.fileName?.() || 'model').replace(/\.ifc$/i, '');
        A.host.download(base + '.pat', toPat(lib, unit.value), 'text/plain');
      }),
      button('pat.new', 'data-pat-new', () => { if (leave()) load(-1); })),
    el('div', { className: 'bc-pat-cols' }, list,
      el('div', { className: 'bc-pat-edit' },
        el('label', { className: 'bc-cad-field' }, el('span', {}, t('pat.name')), name),
        el('label', { className: 'bc-cad-field' }, el('span', {}, t('pat.desc')), about),
        preview,
        el('div', { className: 'bc-pat-scroll' }, el('table', { className: 'bc-pat-table' },
          el('thead', {}, el('tr', {}, ...FIELDS.map((f) => el('th', { scope: 'col' }, t('pat.col.' + f))), el('th', {}))), body)),
        button('pat.row.add', 'data-pat-row-add', () => { const all = readRows(); all.push({ angle: 0, x: 0, y: 0, dx: 0, dy: isMetric(A.units()) ? 3 : 3.175, dashes: '' }); dirty = true; drawRows(all); swatch(); }))),
    error, file,
    el('div', { className: 'bc-cad-actions' }, del, save, button('pat.close', 'data-pat-close', () => dlg.close())));
  dlg.addEventListener('keydown', (e) => e.stopPropagation());
  dlg.addEventListener('close', () => { dlg.remove(); onClose(at >= 0 ? lib[at].name : ''); });
  A.root.append(dlg);
  load(lib.findIndex((p) => p.name === selected) >= 0 ? lib.findIndex((p) => p.name === selected) : lib.length ? 0 : -1);
  dlg.showModal();
}
