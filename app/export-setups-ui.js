/* SPDX-License-Identifier: Apache-2.0 */
/**
 * export-setups-ui.js — the project's DWG / DXF layer setups (MW.658): the list the save dialog (cad-export-ui.js) offers and the
 * window that edits them. The engine is export-setups.js. MW.707: the window also sets each kind's linetype, the text styles,
 * the names hatch patterns are written under, the units and the coordinates.
 *
 *   projectSetups(A) → { list(), chosen, edit(name) → Promise<name of the setup to pick> }     A = the model tools' api
 */
import { el } from './ui-util.js';
import { op } from './model-ops.js';
import { ModelWriter } from './model-write.js';
import { CAD_LAYERS } from './plan-cad.js';
import { aciColor } from './dwg-compile.js';
import { kinds, LINEWEIGHTS, TEXT_KINDS, UNITS, COORDS, linetypeNames, defaultRows, cleanSetup, readSetups, writeSetups, setupToJson, setupFromJson } from './export-setups.js';
import { readPatterns } from './hatch-patterns.js';

export function projectSetups(A) {
  const list = () => { const e = A.ed(); if (!e) return []; try { return readSetups(new ModelWriter(e.W, e.api, e.mid)); } catch (x) { A.host.status(x.message, true); return []; } };
  return { chosen: null, list, edit: (name) => openSetups(A, list, name) };
}

function openSetups(A, list, startName) {
  return new Promise((done) => {
    const t = (...a) => A.t(...a);
    let setups = list(), draft = null, at = -1;   // at: the saved setup being edited, -1 = a new one
    const error = el('p', { className: 'bc-error', role: 'alert', 'data-cadset-error': '' });
    const say = (m) => { error.textContent = m; };
    const msg = (e) => (e.key ? t(e.key) : e.message);
    const picker = el('select', { className: 'bc-input field-cc', 'data-cadset-pick': '', 'aria-label': t('cadset.pick') });
    const name = el('input', { type: 'text', className: 'bc-input field-cc', maxLength: 60, 'data-cadset-name': '' });
    const body = el('tbody');
    const button = (key, attr, fn, cls = 'btn-line btn-sm-cc') => el('button', { type: 'button', className: cls, [attr]: '', onClick: fn }, t(key));
    let rows = [];
    let texts = [], hatches = [];
    const units = el('select', { className: 'bc-input field-cc', 'data-cadset-units': '' }, ...['', ...Object.keys(UNITS)].map((u) => el('option', { value: u }, t('cadset.units.' + (u || 'model')))));
    const coords = el('select', { className: 'bc-input field-cc', 'data-cadset-coords': '' }, ...COORDS.map((c) => el('option', { value: c }, t('cadset.coords.' + c))));
    const textBody = el('tbody'), hatchBody = el('tbody');
    // the pattern names BimCraft writes: its own line patterns and the project's (.pat) ones
    const own = () => { try { const e = A.ed(); return e ? readPatterns(new ModelWriter(e.W, e.api, e.mid)).map((p) => p.name) : []; } catch (x) { return []; } };
    const known = el('datalist', { id: 'bc-cadset-patterns' }, ...['DIAGONAL', 'CROSS', 'EARTH', ...own()].map((n) => el('option', { value: n })));
    const text = (cls, value, max, label, attr, key) => el('input', { type: 'text', className: 'bc-input field-cc ' + cls, value, maxLength: max, 'aria-label': label, [attr]: key });
    function hatchRow(h) {
      const row = { from: text('', h.from, 31, t('cadset.hatch.from'), 'data-cadset-hatch-from', String(hatches.length)), to: text('', h.to, 31, t('cadset.hatch.to'), 'data-cadset-hatch-to', String(hatches.length)) };
      row.from.setAttribute('list', 'bc-cadset-patterns');
      const tr = el('tr', {}, el('td', {}, row.from), el('td', {}, row.to), el('td', {}, el('button', { type: 'button', className: 'btn-danger btn-sm-cc', 'data-cadset-hatch-remove': '', onClick: () => { hatches.splice(hatches.indexOf(row), 1); tr.remove(); } }, t('cadset.hatch.remove'))));
      hatches.push(row); hatchBody.append(tr);
      return row;
    }
    const read = () => ({
      name: name.value, units: units.value, coords: coords.value,
      layers: Object.fromEntries(rows.map((r) => [r.kind, { name: r.layer.value, color: r.color.value, lw: r.lw.value, lt: r.lt.value }])),
      text: Object.fromEntries(texts.map((r) => [r.kind, { style: r.style.value, font: r.font.value }])),
      hatches: hatches.map((r) => ({ from: r.from.value, to: r.to.value })),
    });
    function draw() {
      rows = [];
      body.replaceChildren(...kinds().map((kind) => {
        const v = draft.layers[kind], what = t('cadset.kind.' + kind);
        const layer = el('input', { type: 'text', className: 'bc-input field-cc', value: v.name, maxLength: 255, 'data-cadset-layer': kind, 'aria-label': t('cadset.col.layer') + ': ' + what });
        const color = el('input', { type: 'number', className: 'bc-input bc-num field-cc', value: String(v.color), min: 1, max: 255, 'data-cadset-color': kind, 'aria-label': t('cadset.col.color') + ': ' + what });
        const chip = el('span', { className: 'bc-cadset-chip', 'aria-hidden': 'true' });
        const paint = () => { const c = aciColor(Number(color.value)); chip.style.background = c === 'ink' ? 'currentColor' : c; };
        color.addEventListener('input', paint); paint();
        const lw = el('select', { className: 'bc-input field-cc', 'data-cadset-lw': kind, 'aria-label': t('cadset.col.weight') + ': ' + what }, ...LINEWEIGHTS.map((w) => el('option', { value: String(w) }, (w / 100).toFixed(2) + ' mm')));
        lw.value = String(v.lw);
        const lt = el('select', { className: 'bc-input field-cc', 'data-cadset-lt': kind, 'aria-label': t('cadset.col.linetype') + ': ' + what }, ...linetypeNames().map((n) => el('option', { value: n }, n)));
        lt.value = v.lt;
        rows.push({ kind, layer, color, lw, lt });
        return el('tr', {}, el('th', { scope: 'row' }, what, el('span', { className: 'bc-muted bc-cadset-std' }, ' ' + kind)), el('td', {}, layer), el('td', { className: 'bc-cadset-color' }, chip, color), el('td', {}, lw), el('td', {}, lt));
      }));
      texts = [];
      textBody.replaceChildren(...TEXT_KINDS.map((kind) => {
        const v = draft.text[kind] || { style: '', font: '' }, what = t('cadset.kind.' + kind);
        const row = { kind, style: text('', v.style, 255, t('cadset.text.style') + ': ' + what, 'data-cadset-style', kind), font: text('', v.font, 255, t('cadset.text.font') + ': ' + what, 'data-cadset-font', kind) };
        texts.push(row);
        return el('tr', {}, el('th', { scope: 'row' }, what), el('td', {}, row.style), el('td', {}, row.font));
      }));
      hatches = []; hatchBody.replaceChildren();
      for (const h of draft.hatches) hatchRow(h);
      units.value = draft.units; coords.value = draft.coords;
    }
    function load(i) {
      at = i;
      draft = i >= 0 ? structuredClone(setups[i]) : { name: freeName(t('cadset.newname')), layers: defaultRows(), text: {}, hatches: [], units: '', coords: 'project' };
      picker.replaceChildren(...setups.map((s, k) => el('option', { value: String(k) }, s.name)), ...(i < 0 ? [el('option', { value: '-1' }, t('cadset.unsaved'))] : []));
      picker.value = String(i);
      name.value = draft.name;
      del.disabled = i < 0;
      draw();
    }
    const freeName = (base) => { let n = base, k = 2; while (setups.some((s) => s.name.toLowerCase() === n.toLowerCase())) n = base + ' ' + k++; return n; };
    function store(next, label) {
      let failed = null;
      A.commit(op((w) => { writeSetups(w, next); return { id: null, ids: [] }; }), { label, verb: t('model.verb.changed'), onError: (e) => { failed = e; } });
      if (failed) throw failed;
      setups = next;
    }
    const save = button('cadset.save', 'data-cadset-save', () => {
      try {
        const s = cleanSetup(read()), next = setups.slice();
        if (at >= 0) next[at] = s; else next.push(s);
        if (next.some((o, k) => o !== s && o.name.toLowerCase() === s.name.toLowerCase() && k !== at)) { say(t('cadset.err.dup')); return; }
        store(next, s.name);
        load(at >= 0 ? at : next.length - 1);
        say('');
        A.host.status(t('cadset.saved', { name: s.name }));
      } catch (e) { say(msg(e)); }
    }, 'btn-plot btn-sm-cc');
    const del = button('cadset.delete', 'data-cadset-delete', () => {
      try { const gone = setups[at].name; store(setups.filter((_, k) => k !== at), gone); load(setups.length ? 0 : -1); say(''); A.host.status(t('cadset.deleted', { name: gone })); } catch (e) { say(msg(e)); }
    });
    const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-cadset-file': '' });
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      file.value = '';
      if (!f) return;
      try {
        if (f.size > 200000) throw Object.assign(new Error('cadset.err.file'), { key: 'cadset.err.file' });
        const s = setupFromJson(await f.text());
        load(-1);
        draft = { ...s, name: freeName(s.name) };
        name.value = draft.name; draw();
        say('');
      } catch (e) { say(msg(e)); }
    });
    const dlg = el('dialog', { className: 'bc-dialog bc-cadset-dlg', 'data-cadset-dlg': '', 'aria-labelledby': 'bc-cadset-h' },
      el('h2', { id: 'bc-cadset-h', className: 'bc-h' }, t('cadset.title')),
      el('p', { className: 'bc-muted' }, t('cadset.intro')),
      el('div', { className: 'bc-cadset-head' },
        el('label', { className: 'bc-cad-field' }, el('span', {}, t('cadset.pick')), picker),
        el('label', { className: 'bc-cad-field' }, el('span', {}, t('cadset.name')), name),
        button('cadset.new', 'data-cadset-new', () => { load(-1); say(''); })),
      el('div', { className: 'bc-cadset-head' },
        el('label', { className: 'bc-cad-field' }, el('span', {}, t('cadset.units')), units),
        el('label', { className: 'bc-cad-field' }, el('span', {}, t('cadset.coords')), coords)),
      el('p', { className: 'bc-muted bc-cadset-note' }, t('cadset.coords.note')),
      el('div', { className: 'bc-cadset-scroll' },
        el('table', { className: 'bc-cadset-table' },
          el('thead', {}, el('tr', {}, ...['cadset.col.kind', 'cadset.col.layer', 'cadset.col.color', 'cadset.col.weight', 'cadset.col.linetype'].map((k) => el('th', { scope: 'col' }, t(k))))), body),
        el('h3', { className: 'bc-h bc-cadset-sub' }, t('cadset.text.title')),
        el('p', { className: 'bc-muted bc-cadset-note' }, t('cadset.text.note')),
        el('table', { className: 'bc-cadset-table' },
          el('thead', {}, el('tr', {}, ...['cadset.col.kind', 'cadset.text.style', 'cadset.text.font'].map((k) => el('th', { scope: 'col' }, t(k))))), textBody),
        el('h3', { className: 'bc-h bc-cadset-sub' }, t('cadset.hatch.title')),
        el('p', { className: 'bc-muted bc-cadset-note' }, t('cadset.hatch.note')),
        el('table', { className: 'bc-cadset-table' },
          el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, t('cadset.hatch.from')), el('th', { scope: 'col' }, t('cadset.hatch.to')), el('th', {}))), hatchBody),
        button('cadset.hatch.add', 'data-cadset-hatch-add', () => hatchRow({ from: '', to: '' }).from.focus()),
        known),
      error, file,
      el('div', { className: 'bc-cad-actions' },
        button('cadset.file.read', 'data-cadset-read', () => file.click()),
        button('cadset.file.save', 'data-cadset-export', () => {
          try { const s = cleanSetup(read()); A.host.download(s.name.replace(/[^\p{L}\p{N} _-]+/gu, '_') + '.layers.json', setupToJson(s), 'application/json'); say(''); } catch (e) { say(msg(e)); }
        }),
        del, save,
        button('cadset.close', 'data-cadset-close', () => dlg.close())));
    picker.addEventListener('change', () => { load(Number(picker.value)); say(''); });
    dlg.addEventListener('keydown', (e) => e.stopPropagation());
    dlg.addEventListener('close', () => { dlg.remove(); done(setups[at]?.name || ''); });
    A.root.append(dlg);
    load(setups.findIndex((s) => s.name === startName) >= 0 ? setups.findIndex((s) => s.name === startName) : setups.length ? 0 : -1);
    dlg.showModal();
  });
}
