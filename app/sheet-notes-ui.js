/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-notes-ui.js: the "Standard notes" picker of the sheet dialog (booklet row BK.157, session bk-r3-regs; rules and layout in
 * sheet-notes.js). Choose a regulation pack that carries notes, filter by discipline, tick the notes, Place on sheet: the sheet keeps them with
 * the pack and clause they came from (D.notes) and the preview redraws. The packs come from the regs add-on (window.ccRegsLocal); without it
 * the panel says so. Notes of a pack nobody has confirmed are marked unverified here and on the printed sheet.
 *
 *   mountNotesPicker({ D, draw, status, icon }) → { button, panel }      D = the sheet being edited (D.notes is read and written)
 */
import { partyControl } from './party-ui.js';   // MW.1639
import { isOthers } from './party-private.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { spellable } from './spelling.js';   // MW.404
import { pickNotes, cleanSheetNotes } from './sheet-notes.js';
import { layOutNotes, ownNotesItems, COLUMN_W, MAX_COLUMNS, MAX_PLACED, MAX_SETS, MAX_SET_TEXT, MAX_SET_NAME, layOutCalc, calcItems, CALC_W, MAX_CALC_SETS, MAX_CALC_TEXT } from './sheet-own-notes.js';   // MW.222, MW.565

const DISCIPLINES = ['general', 'architectural', 'structural', 'civil', 'mechanical', 'electrical', 'plumbing', 'fire', 'accessibility', 'energy', 'landscape'];

export function mountNotesPicker({ D, draw, status, icon }) {
  const L = () => { try { return window.ccRegsLocal || null; } catch (e) { return null; } };
  const panel = el('div', { className: 'bc-sh-notes', 'data-sh-notes-panel': '', hidden: true });
  const button = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-notes': '', title: t('sheet.notes.tip') }, icon('bi-card-text'), ' ' + t('sheet.notes.btn'));
  let packId = '', discipline = '';
  const chosen = new Set((D.notes?.items || []).map((x) => x.id));
  function paint() {
    const api = L(), packs = api ? api.list().filter((x) => x.has.includes('notes')) : [];
    if (!api) { panel.replaceChildren(el('p', { className: 'bc-note', 'data-sh-notes-needregs': '' }, t('sheet.notes.needregs'))); return; }
    if (!packs.length) { panel.replaceChildren(el('p', { className: 'bc-note' }, t('sheet.notes.nopacks'))); return; }
    if (!packs.some((p) => p.id === packId)) packId = D.notes?.items?.[0]?.pack && packs.some((p) => p.id === D.notes.items[0].pack) ? D.notes.items[0].pack : packs[0].id;
    const info = packs.find((p) => p.id === packId), offered = api.notes(packId, {}), have = DISCIPLINES.filter((d) => offered.some((n) => n.discipline === d));
    const shown = offered.filter((n) => !discipline || n.discipline === discipline);
    const pack = el('select', { className: 'select-cc', 'data-sh-notes-pack': '', 'aria-label': t('sheet.notes.pack') }, ...packs.map((p) => el('option', { value: p.id, selected: p.id === packId }, p.name)));
    pack.addEventListener('change', () => { packId = pack.value; discipline = ''; chosen.clear(); paint(); });
    const disc = el('select', { className: 'select-cc', 'data-sh-notes-disc': '', 'aria-label': t('sheet.notes.disc') }, el('option', { value: '' }, t('sheet.notes.disc.all')), ...have.map((d) => el('option', { value: d, selected: d === discipline }, t('sheet.notes.d.' + d))));
    disc.addEventListener('change', () => { discipline = disc.value; paint(); });
    const place = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-notes-place': '' }, t('sheet.notes.place'));
    place.addEventListener('click', () => {
      const picked = pickNotes(offered, [...chosen]);
      if (!picked.length) { status(t('sheet.notes.none'), true); return; }
      D.notes = cleanSheetNotes({ title: t('sheet.notes.title'), items: picked });
      draw(); status(t('sheet.notes.placed', { n: D.notes.items.length })); paint();
    });
    const remove = el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'data-sh-notes-remove': '', hidden: !D.notes }, t('sheet.notes.remove'));
    remove.addEventListener('click', () => { D.notes = null; chosen.clear(); draw(); paint(); });
    panel.replaceChildren(
      el('p', { className: 'bc-muted' }, t('sheet.notes.intro')),
      el('p', { className: 'bc-note', 'data-sh-notes-state': info.review.state }, t('sheet.notes.state.' + info.review.state)),
      el('div', { className: 'bc-sh-head' }, pack, disc),
      el('ul', { className: 'bc-checks-res', 'data-sh-notes-list': '' }, ...shown.map((n) => {
        const cb = el('input', { type: 'checkbox', 'data-sh-note': n.id, checked: chosen.has(n.id), 'aria-label': n.title });
        cb.addEventListener('change', () => { if (cb.checked) chosen.add(n.id); else chosen.delete(n.id); });
        return el('li', {}, el('label', {}, cb, ' ', el('strong', {}, n.title), ' ', el('span', { className: 'bc-muted' }, '[' + n.clause + ']')), el('div', { className: 'bc-muted' }, n.text));
      })),
      el('div', { className: 'bc-find-row' }, place, remove));
  }
  button.addEventListener('click', () => { panel.hidden = !panel.hidden; if (!panel.hidden) paint(); });
  return { button, panel };
}

/**
 * MW.222: "General notes" of your own in the sheet dialog: which note sets this sheet shows (D.ownNotes), and the Note sets editor
 * (the sets belong to the model, so every sheet follows an edit). A placed block can be dragged on the sheet (views-ui.js).
 *
 *   mountOwnNotes({ D, draw, status, icon, L, parse, dialog, btn, sets, save, remove, usedOn, values }) → { button, panel, paint }
 *       sets() → [{ id, name, text }] · save(set) → { why } | { id } · remove(id) → why | null · usedOn(id) → n sheets
 *       values() → { field name: text } as the sheet would fill them · L(mm) → text · parse(text) → mm (throws on nonsense)
 */
export function mountOwnNotes({ D, draw, status, icon, L, parse, dialog, btn, sets, save, remove, usedOn, values, writer = () => null }) {
  const panel = el('div', { className: 'bc-sh-notes', 'data-sh-own-panel': '', hidden: true });
  const button = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-own': '', title: t('sheet.own.tip') }, icon('bi-journal-text'), ' ' + t('sheet.own.btn'));
  const field = (label, input) => el('label', {}, el('span', {}, label), input);
  function paint() {
    if (panel.hidden) return;
    const all = sets(), placed = D.ownNotes || [];
    const rows = placed.map((p, i) => {
      const pick = el('select', { className: 'select-cc', 'data-sh-own-set': String(i) }, ...all.map((x) => el('option', { value: x.id, selected: x.id === p.set }, x.name)));
      pick.addEventListener('change', () => { p.set = pick.value; draw(); });
      const cols = el('select', { className: 'select-cc', 'data-sh-own-cols': String(i) }, ...Array.from({ length: MAX_COLUMNS }, (_, k) => el('option', { value: String(k + 1), selected: p.columns === k + 1 }, String(k + 1))));
      cols.addEventListener('change', () => { p.columns = Number(cols.value); draw(); });
      const width = el('input', { type: 'text', className: 'bc-input bc-num', 'data-sh-own-width': String(i), value: p.width ? L(p.width) : '', placeholder: L(p.columns * COLUMN_W) });
      width.addEventListener('change', () => {
        let v = 0;
        try { v = width.value.trim() ? parse(width.value) : 0; } catch (e) { width.value = p.width ? L(p.width) : ''; return; }
        if (v > 0) p.width = Math.round(Math.max(20, Math.min(1200, v)) * 100) / 100; else delete p.width;
        draw();
      });
      const back = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-own-column': String(i), hidden: p.x === undefined }, t('sheet.own.column'));
      back.addEventListener('click', () => { delete p.x; delete p.y; draw(); paint(); });
      const rm = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-own-remove': String(i) }, t('sheet.own.remove'));
      rm.addEventListener('click', () => { D.ownNotes.splice(i, 1); draw(); paint(); });
      return el('div', { className: 'bc-sh-head', 'data-sh-own-row': String(i) }, field(t('sheet.own.set'), pick), field(t('sheet.own.cols'), cols), field(t('sheet.own.width'), width), back, rm);
    });
    const add = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-own-add': '', hidden: !all.length || placed.length >= MAX_PLACED }, t('sheet.own.add'));
    add.addEventListener('click', () => {
      const free = all.find((x) => !placed.some((p) => p.set === x.id)) || all[0];
      (D.ownNotes ||= []).push({ set: free.id, columns: 1 });
      draw(); paint();
    });
    const edit = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ns-open': '' }, t('sheet.own.sets'));
    edit.addEventListener('click', () => openSets());
    panel.replaceChildren(...rows, el('div', { className: 'bc-find-row' }, add, edit), el('p', { className: 'bc-muted' }, all.length ? t('sheet.own.drag') : t('sheet.own.none')));
  }
  button.addEventListener('click', () => { panel.hidden = !panel.hidden; paint(); });

  function openSets() {
    let cur = sets()[0]?.id || '';
    const list = el('ul', { className: 'bc-ns-list', 'data-ns-list': '' });
    const name = el('input', { type: 'text', className: 'bc-input', 'data-ns-name': '', maxLength: MAX_SET_NAME });
    const text = el('textarea', { className: 'bc-input', 'data-ns-text': '', rows: 14, maxLength: MAX_SET_TEXT });
    spellable(name, 'words'); spellable(text, 'words');
    const used = el('p', { className: 'bc-muted', 'data-ns-used': '' });
    const preview = el('div', { className: 'bc-ns-preview', 'data-ns-preview': '' });
    const err = el('p', { className: 'bc-input-err', role: 'alert' });
    const NS = 'http://www.w3.org/2000/svg', PT_MM = 25.4 / 72;
    const showPreview = () => {
      const lay = layOutNotes({ text: text.value }, { width: COLUMN_W - 2, columns: 1, values: values() });
      const h = Math.max(10, lay.height + 4);
      const svg = document.createElementNS(NS, 'svg');
      for (const [k, v] of Object.entries({ viewBox: `0 0 ${COLUMN_W} ${h}`, width: COLUMN_W + 'mm', height: h + 'mm' })) svg.setAttribute(k, v);
      for (const it of ownNotesItems(lay, { x: 1, y: h - 2 })) {
        const n = document.createElementNS(NS, 'text');
        for (const [k, v] of Object.entries({ x: it.x, y: h - it.y, 'font-family': 'Helvetica, Arial, sans-serif', 'font-size': it.size * PT_MM, 'font-weight': it.bold ? 700 : 400, fill: '#000' })) n.setAttribute(k, v);
        n.textContent = it.s;   // note text is only ever text
        svg.append(n);
      }
      preview.replaceChildren(svg);
    };
    const current = () => sets().find((x) => x.id === cur) || null;
    const mark = el('div', { 'data-party-notemark': '' });
    const fill = () => {
      const all = sets(), set = current() || all[0] || null;
      cur = set?.id || '';
      list.replaceChildren(...all.map((x) => {
        const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ns-item': x.id, 'aria-pressed': x.id === cur ? 'true' : 'false' }, x.name);
        b.addEventListener('click', () => { cur = x.id; fill(); });
        return el('li', {}, b);
      }));
      name.disabled = text.disabled = copy.disabled = del.disabled = !set;
      add.disabled = all.length >= MAX_SETS;
      name.value = set?.name || ''; text.value = set?.text || '';
      used.textContent = set ? t('ns.used', { n: usedOn(set.id) }) : t('sheet.own.none');
      // MW.1639: "Private to my firm"; another party's set is read only
      const w = set ? writer() : null, others = !!w && isOthers(w, set.privateTo);
      name.readOnly = text.readOnly = others;
      if (others) del.disabled = true;
      mark.replaceChildren(...[w ? partyControl({ writer, value: set.privateTo || '', status, attr: 'data-party-noteset', onChange: (privateTo) => { if (keep({ id: set.id, name: name.value, text: text.value, privateTo })) fill(); } }) : null].filter(Boolean));
      showPreview();
    };
    const keep = (set) => {
      const r = save(set);
      err.textContent = r.why || '';
      if (r.why) return false;
      if (set.id && r.id !== set.id && D.ownNotes) D.ownNotes = D.ownNotes.map((p) => (p.set === set.id ? { ...p, set: r.id } : p));   // MW.1639: a set made private is renumbered
      cur = r.id; draw(); return true;
    };
    const commitBoxes = () => {
      const set = current();
      if (!set || (set.name === name.value.trim() && set.text === text.value)) return;
      if (keep({ id: set.id, name: name.value, text: text.value })) {
        const b = list.querySelector(`[data-ns-item="${set.id}"]`);
        if (b) b.textContent = name.value.trim();
      }
    };
    name.addEventListener('change', commitBoxes);
    text.addEventListener('change', commitBoxes);
    text.addEventListener('input', showPreview);
    const fresh = (base) => { const names = new Set(sets().map((x) => x.name)); let n = 2, out = base; while (names.has(out)) out = base + ' ' + n++; return out.slice(0, MAX_SET_NAME); };
    const add = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ns-new': '' }, t('ns.new'));
    add.addEventListener('click', () => { if (keep({ name: fresh(t('ns.newname')), text: '' })) { fill(); name.focus(); name.select(); } });
    const copy = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ns-copy': '' }, t('ns.copy'));
    copy.addEventListener('click', () => { const set = current(); if (set && keep({ name: fresh(t('ns.copyname', { name: set.name })), text: set.text, privateTo: set.privateTo })) fill(); });
    const del = el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'data-ns-delete': '' }, t('ns.delete'));
    del.addEventListener('click', () => {
      const set = current();
      if (!set) return;
      const n = usedOn(set.id), why = remove(set.id);
      if (why) { err.textContent = why; return; }
      if (D.ownNotes) D.ownNotes = D.ownNotes.filter((p) => p.set !== set.id);
      cur = ''; fill(); draw(); status(t('ns.deleted', { n }));
    });
    const dlg = dialog({ 'data-ns-dialog': '' }, t('ns.title'),
      [el('div', { className: 'bc-ns-body' },
        el('div', {}, list, el('p', { className: 'bc-lib-actions' }, add, copy, del)),
        el('div', {}, field(t('ns.name'), name), field(t('ns.text'), text), mark, used),
        el('div', {}, el('p', { className: 'bc-muted' }, t('ns.preview')), preview)),
      el('p', { className: 'bc-muted' }, t('ns.help', { fields: Object.keys(values()).map((k) => '{' + k + '}').join(' ') })),
      el('p', { className: 'bc-muted' }, t('ns.saved')), err],
      [btn('cancel', t('model.sh.close'), { 'data-ns-close': '' }, true)], () => { commitBoxes(); return null; });
    dlg.classList.add('bc-ns-dlg');
    dlg.addEventListener('close', () => { commitBoxes(); paint(); draw(); });
    fill();
  }
  return { button, panel, paint };
}

/**
 * MW.565: "Calculation blocks" in the sheet dialog: which calculation sets this sheet shows (D.calcBlocks), and the Calculation sets editor with the
 * live table beside the text. The sets belong to the model, so every sheet follows an edit. A placed block drags on the sheet (views-ui.js).
 *
 *   mountCalcBlocks({ D, draw, status, icon, L, parse, dialog, btn, sets, save, remove, usedOn, run }) → { button, panel, paint }
 *       sets() → [{ id, name, text }] · save(set) → { why } | { id } · remove(id) → why | null · usedOn(id) → n sheets
 *       run(text) → { rows, error } the model worked out now (doc-template.js calcRows) · L(mm) → text · parse(text) → mm (throws on nonsense)
 */
export function mountCalcBlocks({ D, draw, status, icon, L, parse, dialog, btn, sets, save, remove, usedOn, run }) {
  const panel = el('div', { className: 'bc-sh-notes', 'data-sh-calc-panel': '', hidden: true });
  const button = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-calc': '', title: t('sheet.calc.tip') }, icon('bi-calculator'), ' ' + t('sheet.calc.btn'));
  const field = (label, input) => el('label', {}, el('span', {}, label), input);
  function paint() {
    if (panel.hidden) return;
    const all = sets(), placed = D.calcBlocks || [];
    const rows = placed.map((p, i) => {
      const pick = el('select', { className: 'select-cc', 'data-sh-calc-set': String(i) }, ...all.map((x) => el('option', { value: x.id, selected: x.id === p.set }, x.name)));
      pick.addEventListener('change', () => { p.set = pick.value; draw(); });
      const width = el('input', { type: 'text', className: 'bc-input bc-num', 'data-sh-calc-width': String(i), value: p.width ? L(p.width) : '', placeholder: L(CALC_W) });
      width.addEventListener('change', () => {
        let v = 0;
        try { v = width.value.trim() ? parse(width.value) : 0; } catch (e) { width.value = p.width ? L(p.width) : ''; return; }
        if (v > 0) p.width = Math.round(Math.max(40, Math.min(1200, v)) * 100) / 100; else delete p.width;
        draw();
      });
      const back = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-calc-column': String(i), hidden: p.x === undefined }, t('sheet.calc.column'));
      back.addEventListener('click', () => { delete p.x; delete p.y; draw(); paint(); });
      const rm = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-calc-remove': String(i) }, t('sheet.calc.remove'));
      rm.addEventListener('click', () => { D.calcBlocks.splice(i, 1); if (!D.calcBlocks.length) delete D.calcBlocks; draw(); paint(); });
      return el('div', { className: 'bc-sh-head', 'data-sh-calc-row': String(i) }, field(t('sheet.calc.set'), pick), field(t('sheet.calc.width'), width), back, rm);
    });
    const add = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-calc-add': '', hidden: !all.length || placed.length >= MAX_PLACED }, t('sheet.calc.add'));
    add.addEventListener('click', () => {
      const free = all.find((x) => !placed.some((p) => p.set === x.id)) || all[0];
      (D.calcBlocks ||= []).push({ set: free.id });
      draw(); paint();
    });
    const edit = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cs-open': '' }, t('sheet.calc.sets'));
    edit.addEventListener('click', () => openSets());
    panel.replaceChildren(...rows, el('div', { className: 'bc-find-row' }, add, edit), el('p', { className: 'bc-muted' }, all.length ? t('sheet.calc.drag') : t('sheet.calc.none')));
  }
  button.addEventListener('click', () => { panel.hidden = !panel.hidden; paint(); });

  function openSets() {
    let cur = sets()[0]?.id || '';
    const list = el('ul', { className: 'bc-ns-list', 'data-cs-list': '' });
    const name = el('input', { type: 'text', className: 'bc-input', 'data-cs-name': '', maxLength: MAX_SET_NAME });
    const text = el('textarea', { className: 'bc-input', 'data-cs-text': '', rows: 12, maxLength: MAX_CALC_TEXT, spellcheck: false });
    const used = el('p', { className: 'bc-muted', 'data-cs-used': '' });
    const preview = el('div', { className: 'bc-ns-preview', 'data-cs-preview': '' });
    const err = el('p', { className: 'bc-input-err', role: 'alert' });
    const NS = 'http://www.w3.org/2000/svg', PT_MM = 25.4 / 72;
    const showPreview = () => {
      let calc;
      try { calc = run(text.value); } catch (e) { calc = { rows: [], error: String(e.message || e) }; }
      if (calc.error === 'no engine') calc = { rows: calc.rows, error: t('sheet.calc.noengine') };   // i18n-ignore: error code compared with the engine result, worded through t on this line
      const lay = layOutCalc({ name: name.value.trim() }, calc, { width: CALC_W });
      const h = lay.height + 4, w = CALC_W + 2;
      const svg = document.createElementNS(NS, 'svg');
      for (const [k, v] of Object.entries({ viewBox: `0 0 ${w} ${h}`, width: w * 2 + 'mm', height: h * 2 + 'mm' })) svg.setAttribute(k, v);
      for (const it of calcItems(lay, { x: 1, y: h - 2 })) {
        if (it.t === 'line') {
          const l = document.createElementNS(NS, 'polyline');
          for (const [k, v] of Object.entries({ points: it.pts.map(([a, b]) => a + ',' + (h - b)).join(' '), 'stroke-width': it.w, stroke: '#000', fill: 'none', 'stroke-opacity': 1 - it.g * 0.6 })) l.setAttribute(k, v);
          svg.append(l); continue;
        }
        const n = document.createElementNS(NS, 'text');
        for (const [k, v] of Object.entries({ x: it.x, y: h - it.y, 'font-family': 'Helvetica, Arial, sans-serif', 'font-size': it.size * PT_MM, 'font-weight': it.bold ? 700 : 400, fill: '#000' })) n.setAttribute(k, v);
        n.textContent = it.s;   // set text and results are only ever text
        svg.append(n);
      }
      preview.replaceChildren(svg);
    };
    const current = () => sets().find((x) => x.id === cur) || null;
    const fill = () => {
      const all = sets(), set = current() || all[0] || null;
      cur = set?.id || '';
      list.replaceChildren(...all.map((x) => {
        const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cs-item': x.id, 'aria-pressed': x.id === cur ? 'true' : 'false' }, x.name);
        b.addEventListener('click', () => { cur = x.id; fill(); });
        return el('li', {}, b);
      }));
      name.disabled = text.disabled = copy.disabled = del.disabled = !set;
      add.disabled = all.length >= MAX_CALC_SETS;
      name.value = set?.name || ''; text.value = set?.text || '';
      used.textContent = set ? t('cs.used', { n: usedOn(set.id) }) : t('sheet.calc.none');
      showPreview();
    };
    const keep = (set) => {
      const r = save(set);
      err.textContent = r.why || '';
      if (r.why) return false;
      cur = r.id; draw(); return true;
    };
    const commitBoxes = () => {
      const set = current();
      if (!set || (set.name === name.value.trim() && set.text === text.value)) return;
      if (keep({ id: set.id, name: name.value, text: text.value })) {
        const b = list.querySelector(`[data-cs-item="${set.id}"]`);
        if (b) b.textContent = name.value.trim();
      }
    };
    name.addEventListener('change', commitBoxes);
    text.addEventListener('change', commitBoxes);
    text.addEventListener('input', showPreview);
    name.addEventListener('input', showPreview);
    const fresh = (base) => { const names = new Set(sets().map((x) => x.name)); let n = 2, out = base; while (names.has(out)) out = base + ' ' + n++; return out.slice(0, MAX_SET_NAME); };
    const add = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cs-new': '' }, t('ns.new'));
    add.addEventListener('click', () => { if (keep({ name: fresh(t('cs.newname')), text: '' })) { fill(); name.focus(); name.select(); } });
    const copy = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cs-copy': '' }, t('ns.copy'));
    copy.addEventListener('click', () => { const set = current(); if (set && keep({ name: fresh(t('cs.copyname', { name: set.name })), text: set.text })) fill(); });
    const del = el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'data-cs-delete': '' }, t('ns.delete'));
    del.addEventListener('click', () => {
      const set = current();
      if (!set) return;
      const n = usedOn(set.id), why = remove(set.id);
      if (why) { err.textContent = why; return; }
      if (D.calcBlocks) { D.calcBlocks = D.calcBlocks.filter((p) => p.set !== set.id); if (!D.calcBlocks.length) delete D.calcBlocks; }
      cur = ''; fill(); draw(); status(t('cs.deleted', { n }));
    });
    const dlg = dialog({ 'data-cs-dialog': '' }, t('cs.title'),
      [el('div', { className: 'bc-ns-body' },
        el('div', {}, list, el('p', { className: 'bc-lib-actions' }, add, copy, del)),
        el('div', {}, field(t('ns.name'), name), field(t('ns.text'), text), used),
        el('div', {}, el('p', { className: 'bc-muted' }, t('cs.preview')), preview)),
      el('p', { className: 'bc-muted' }, t('cs.help')),
      el('p', { className: 'bc-muted' }, t('cs.saved')), err],
      [btn('cancel', t('model.sh.close'), { 'data-cs-close': '' }, true)], () => { commitBoxes(); return null; });
    dlg.classList.add('bc-ns-dlg');
    dlg.addEventListener('close', () => { commitBoxes(); paint(); draw(); });
    fill();
  }
  return { button, panel, paint };
}
