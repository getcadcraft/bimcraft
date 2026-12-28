/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-sets-ui.js: the "Sheet sets and Publish" page of the Sheets dialog (MW.301). The data and the rules are in sheet-sets.js (no DOM); this file is
 * the page: the sets list (add, rename, duplicate, delete, tick sheets, order by drag or arrows), the output, a preview of the pages with what is not
 * ready, Publish (one PDF with a bookmark per sheet, a PDF per sheet in a zip, or CAD files one per sheet in a zip) and the Receipts list.
 *
 *   mountSheetSets({ dlg, t, R, writer, commit(op, label), host, paperNow, units, openingKinds(), setups(), input(), ownSheets(), refill() }) → { refresh(), show(on), shown() }
 *   MW.1300: a set may fill itself by stage and discipline; such a set lists the project's own sheets (ownSheets() draws them), and has the
 *   list of the sheets its stage should hold (sheet-stage-lists.js) with Make the missing sheets.
 *   R.sheets = the sheets the dialog lists now; host = { download(name, data, mime), status(text, isError), fileName() }.
 */
import { lw } from './sheet-legend-words.js';   // MW.1609
import { el } from './ui-util.js';
import { isMetric } from './model-units.js';
import * as SS from './sheet-sets.js';
import { setPdf, sheetSvg, PAPERS } from './res-sheets.js';
import { prepareSheetLogos } from './logo-image.js';
import { printSheets } from './print-style.js';
import { zipStored } from './render/webm.js';
import { cadFile, setCad, sheetAsCad, CAD_FORMATS } from './plan-cad.js';
import { frameFor } from './export-setups.js';   // MW.707
import { readSheets } from './views-model.js';
import * as SL from './sheet-stage-lists.js';   // MW.1300: sets by stage and discipline, and the sheets each stage should have
import { readSchemes, DISCIPLINES } from './view-schemes.js';
import { arrangeSheet, noteFlow } from './res-sheets.js';
import { readIssues } from './issue-set.js';
import { mountSheetContent } from './sheet-content-ui.js';   // MW.1790: the drawings checked against the model

const PREVIEW_MAX = 100;
const today = () => new Date().toLocaleDateString('sv');   // YYYY-MM-DD in this computer's own time zone
const tick = () => new Promise((ok) => setTimeout(ok, 0));

export function mountSheetSets(ctx) {
  const { dlg, t, R, host } = ctx;
  const body = dlg.querySelector('.bc-sheets-body'), view = dlg.querySelector('[data-res-shview]');
  const S = { sets: [], receipts: [], pick: SS.ALL_ID, all: { out: 'pdf-one', cad: 'dxf', layout: '', naming: '', setup: '' }, on: false, busy: false, lastIds: [], msg: '', err: false };
  const root = el('section', { className: 'bc-shs', 'data-shs': '', hidden: true, 'aria-labelledby': 'bc-shs-h' });
  body.append(root);
  const content = mountSheetContent(ctx);   // MW.1790
  const plural = (n) => t(n === 1 ? 'shs.page.one' : 'shs.page.n', { n });
  const current = () => S.sets.find((s) => s.id === S.pick) || null;   // null: All sheets
  const opts = () => { const c = current(); return c ? { out: c.out, cad: c.cad || 'dxf', layout: c.layout || '', naming: c.naming || '', setup: c.setup || '' } : S.all; };
  const listed = () => R.sheets || [];
  /** MW.1300: the project's own sheets, their tags and the stage lists, as they are now. */
  // A change reloads the model; in that gap it cannot be read: the last good reading stands, and the page draws again when the model is back.
  const none = { sheets: [], props: {}, lists: [] };
  let good = none, retries = 0;
  const project = () => {
    try { const w = ctx.writer(); if (w) { good = { sheets: readSheets(w), props: readSchemes(w).props, lists: SL.readStageLists(w) }; retries = 0; return good; } } catch (e) { if (retries >= 5) console.error(e); }
    if (retries++ < 5) setTimeout(() => ctx.ready?.().then(() => { if (S.on) render(); }), 200);
    return good;
  };
  /** The drawn sheets a rule set previews and publishes: the dialog's list when it is your own sheets, else drawn once and kept until the next refresh. */
  const drawnNow = () => (listed().length && listed().every((x) => x.id) ? listed() : S.own);
  let drawing = false, changes = 0;
  const ownNow = async () => { await ctx.ready?.(); return (await ctx.ownSheets()) || []; };
  function drawOwn() {
    if (drawing) return;
    drawing = true;
    const at = changes;
    ownNow().then((list) => { if (at === changes) S.own = list; }, (e) => { console.error(e); S.own = []; }).then(() => { drawing = false; if (S.on) render(); });
  }
  const setName = (s) => (s ? s.name : t('shs.all'));
  const save = (label) => ctx.commit(SS.saveSetsOp(S.sets), label || t('shs.undo.sets'));
  const say = (text, err = false) => { S.msg = text; S.err = err; const m = root.querySelector('[data-shs-msg]'); if (m) { m.textContent = text; m.className = err ? 'bc-err' : 'bc-sub'; } };

  /** Read the project's sets and receipts; a set drops the project sheets that are gone (a sheet key 'sheet-<n>' no sheet has). */
  function refresh() {
    changes++; S.own = null;
    const w = ctx.writer();
    if (w) {
      try {
        S.sets = SS.readSets(w); S.receipts = SS.readReceipts(w);
        const have = readSheets(w).map((s) => s.id), gone = S.sets.some((x) => x.sheets.some((k) => /^sheet-\d+$/.test(k) && !have.includes(k)));
        if (gone) { S.sets = SS.dropGoneSheets(S.sets, [...have, ...S.sets.flatMap((x) => x.sheets).filter((k) => !/^sheet-\d+$/.test(k))]); save(); }
      } catch (e) { console.error(e); }
    }
    if (S.pick !== SS.ALL_ID && !current()) S.pick = SS.ALL_ID;
    if (S.on) render();
  }
  function show(on) {
    S.on = !!on; root.hidden = !S.on; view.hidden = S.on; body.dataset.shsOn = S.on ? '1' : '';
    const b = dlg.querySelector('[data-res-shsets]'); if (b) b.setAttribute('aria-pressed', S.on ? 'true' : 'false');
    if (S.on) refresh();
  }

  // ------------------------------------------------------------------------------------------------ the page
  function render() {
    const cur = current(), o = opts(), editable = !!cur, P = project(), rule = cur?.rule || null;
    const drawn = rule ? drawnNow() : listed(), list = rule ? P.sheets : listed(), members = SS.sheetsOf(cur, list, P.props);
    const sheets = rule ? SS.sheetsOf(cur, drawn || [], P.props) : members, keys = new Set(list.map(SS.sheetKey));
    const missing = cur && !rule ? cur.sheets.filter((k) => !keys.has(k)).length : 0, waiting = !!rule && !drawn;
    if (waiting) drawOwn();
    const name = el('input', { type: 'text', className: 'bc-input', 'data-shs-name': '', maxLength: SS.LIMITS.name, value: cur ? cur.name : '', 'aria-label': t('shs.name') });
    const selSet = el('select', { className: 'bc-mb-select field-cc', 'data-shs-set': '', 'aria-label': t('shs.set') },
      el('option', { value: SS.ALL_ID, selected: !cur }, t('shs.all')), ...S.sets.map((s) => el('option', { value: s.id, selected: cur?.id === s.id }, s.name)));
    selSet.addEventListener('change', () => { S.pick = selSet.value; render(); });
    const bt = (label, attr, fn, cls = 'btn-line btn-sm-cc', dis = false) => { const b = el('button', { type: 'button', className: cls, [attr]: '', disabled: dis }, label); b.addEventListener('click', fn); return b; };
    const addSet = () => {
      const nm = name.value.trim() || t('shs.newname', { n: S.sets.length + 1 });
      const r = SS.addSet(S.sets, nm, cur ? (rule ? members.map(SS.sheetKey) : [...cur.sheets]) : [], 'pdf-one'); S.sets = r.sets; S.pick = r.id; save(); render();
    };
    const outSel = el('select', { className: 'bc-mb-select field-cc', 'data-shs-out': '', 'aria-label': t('shs.out') }, ...SS.OUTS.map((k) => el('option', { value: k, selected: o.out === k }, t('shs.out.' + k))));
    const cadSel = el('select', { className: 'bc-mb-select field-cc', 'data-shs-cad': '', 'aria-label': t('shs.cad') }, ...Object.entries(CAD_FORMATS).map(([k, f]) => el('option', { value: k, selected: o.cad === k }, f.label)));
    const laySel = el('select', { className: 'bc-mb-select field-cc', 'data-shs-layout': '', 'aria-label': t('cad.layout') },   // MW.1144
      el('option', { value: '', selected: o.layout !== 'paper' }, t('cad.layout.true')), el('option', { value: 'paper', selected: o.layout === 'paper' }, t('cad.layout.paper')));
    const known = o.out === 'cad-each' ? ctx.setups?.() || [] : [];   // MW.707: the project's export setups, and a named one that has gone
    const setupSel = el('select', { className: 'bc-mb-select field-cc', 'data-shs-setup': '', 'aria-label': t('cadset.pick') }, el('option', { value: '' }, t('cadset.default')),
      ...[...known.map((s) => s.name), ...(o.setup && !known.some((s) => s.name === o.setup) ? [o.setup] : [])].map((n) => el('option', { value: n, selected: o.setup === n }, n)));
    const naming = el('input', { type: 'text', className: 'bc-input', 'data-shs-naming': '', maxLength: 120, value: o.naming, placeholder: SS.DEFAULT_NAMING, 'aria-label': t('shs.naming'), title: t('shs.naming.tip') });
    const change = (ch) => { if (cur) { S.sets = SS.changeSet(S.sets, cur.id, ch); save(); } else Object.assign(S.all, ch); };
    outSel.addEventListener('change', () => { change({ out: outSel.value }); render(); });
    cadSel.addEventListener('change', () => change({ cad: cadSel.value }));
    laySel.addEventListener('change', () => { change({ layout: laySel.value }); render(); });
    setupSel.addEventListener('change', () => change({ setup: setupSel.value }));
    naming.addEventListener('change', () => change({ naming: naming.value.trim() }));

    // the rows: the set's sheets in its order, then the others (unticked)
    const rows = rule ? members : cur ? [...cur.sheets.map((k) => list.find((s) => SS.sheetKey(s) === k)).filter(Boolean), ...list.filter((s) => !cur.sheets.includes(SS.sheetKey(s)))] : list;
    const ol = el('ol', { className: 'bc-shs-sheets', 'data-shs-sheets': '' });
    const move = (k, d) => {
      const order = cur.sheets.slice(), i = order.indexOf(k), j = i + d;
      if (i < 0 || j < 0 || j >= order.length) return;
      [order[i], order[j]] = [order[j], order[i]]; S.sets = SS.orderSet(S.sets, cur.id, order); save(); render();
    };
    for (const sh of rows) {
      const k = SS.sheetKey(sh), on = !cur || !!rule || cur.sheets.includes(k);
      const cb = el('input', { type: 'checkbox', 'data-shs-tick': k, checked: on, disabled: !editable || !!rule, id: 'shs-' + k });
      cb.addEventListener('change', () => { S.sets = SS.tickSheet(S.sets, cur.id, k, cb.checked); save(); render(); });
      const li = el('li', { className: 'bc-shs-row', 'data-shs-row': k, draggable: editable && !rule && on ? 'true' : null },
        cb, ' ', el('label', { htmlFor: 'shs-' + k }, el('strong', {}, sh.number), ' ' + sh.title), ' ',
        on && editable && !rule ? [bt('↑', 'data-shs-up', () => move(k, -1), 'btn-line btn-sm-cc', false), ' ', bt('↓', 'data-shs-down', () => move(k, 1), 'btn-line btn-sm-cc', false)] : null);
      li.querySelector('[data-shs-up]')?.setAttribute('aria-label', t('shs.up')); li.querySelector('[data-shs-down]')?.setAttribute('aria-label', t('shs.down'));
      if (editable && !rule && on) {
        li.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', k); e.dataTransfer.effectAllowed = 'move'; });
        li.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
        li.addEventListener('drop', (e) => {
          e.preventDefault();
          const from = e.dataTransfer.getData('text/plain');
          if (!from || from === k || !cur.sheets.includes(from)) return;
          const order = cur.sheets.filter((x) => x !== from); order.splice(order.indexOf(k), 0, from);
          S.sets = SS.orderSet(S.sets, cur.id, order); save(); render();
        });
      }
      ol.append(li);
    }

    // what is not ready (advice only)
    // MW.1300: by hand, or by stage and discipline
    const modeSel = cur ? el('select', { className: 'bc-mb-select field-cc', 'data-shs-mode': '', 'aria-label': t('shs.mode') },
      el('option', { value: 'hand', selected: !rule }, t('shs.mode.hand')), el('option', { value: 'rule', selected: !!rule }, t('shs.mode.rule'))) : null;
    modeSel?.addEventListener('change', () => {
      if (modeSel.value === 'rule') S.sets = SS.changeSet(S.sets, cur.id, { rule: { stage: '', disciplines: [] } });
      else S.sets = SS.ruleOff(S.sets, cur.id, P.sheets, P.props);
      save(); render();
    });
    const tags = (f) => [...new Set(Object.entries(P.props).filter(([k]) => k.startsWith('sheet:') || f === 'discipline').map(([, p]) => p[f]).filter(Boolean))].sort();
    const stages = [...new Set([...tags('stage'), ...P.lists.map((x) => x.stage)])];
    const disciplines = [...new Set([...DISCIPLINES, ...tags('discipline'), ...(rule?.disciplines || [])])];
    let ruleBox = null;
    if (rule) {
      const stage = el('input', { type: 'text', className: 'bc-input', 'data-shs-stage': '', maxLength: 60, list: 'bc-shs-stages', value: rule.stage });
      stage.addEventListener('change', () => { change({ rule: { ...rule, stage: stage.value } }); render(); });
      const boxes = disciplines.map((d) => {
        const cb = el('input', { type: 'checkbox', 'data-shs-disc': d, checked: rule.disciplines.some((x) => SL.fold(x) === SL.fold(d)) });
        cb.addEventListener('change', () => { const rest = rule.disciplines.filter((x) => SL.fold(x) !== SL.fold(d)); change({ rule: { ...rule, disciplines: cb.checked ? [...rest, d] : rest } }); render(); });
        return el('label', {}, cb, ' ' + d, ' ');
      });
      ruleBox = el('div', { 'data-shs-rule': '' },
        el('div', { className: 'bc-shs-bar' }, el('label', {}, el('span', {}, t('shs.rule.stage')), ' ', stage), el('datalist', { id: 'bc-shs-stages' }, ...stages.map((x) => el('option', { value: x })))),
        el('div', { className: 'bc-shs-bar', role: 'group', 'aria-label': t('shs.rule.disciplines') }, el('span', {}, t('shs.rule.disciplines')), ...boxes),
        el('p', { className: 'bc-sub', 'data-shs-rulenote': '' }, !rule.stage ? t('shs.rule.nostage') : members.length ? t('shs.rule.note') : t('shs.rule.empty')));
    }
    const stageBox = rule?.stage ? stageList(rule, P) : null;

    let issued = false; try { const w = ctx.writer(); issued = !!(w && readIssues(w).issues.length); } catch (e) { /* none */ }
    const adv = SS.advice(sheets, { issued, empty: (s) => (s.refs ? !s.refs.length : !(s.views || []).length) });
    const byKey = new Map(sheets.map((s) => [SS.sheetKey(s), s]));
    const advice = el('ul', { className: 'bc-shs-advice', 'data-shs-advice': '' }, ...(adv.length
      ? adv.map((a) => el('li', { 'data-shs-advice-kind': a.kind }, t('shs.advice.' + a.kind, { sheet: byKey.get(a.sheet)?.number || a.sheet, a: a.views?.[0]?.title || '', b: a.views?.[1]?.title || '', cut: (a.cut || []).join(', ') })))
      : [el('li', { className: 'bc-sub', 'data-shs-advice-none': '' }, t('shs.ready'))]));

    // the preview: the pages side by side, small
    const pv = el('div', { className: 'bc-shs-preview', 'data-shs-preview': '' });
    for (const sh of sheets.slice(0, PREVIEW_MAX)) {
      const page = el('figure', { className: 'bc-shs-page', 'data-shs-page': SS.sheetKey(sh) }, el('div', { className: 'bc-shs-svg' }), el('figcaption', {}, el('strong', {}, sh.number), ' ' + sh.title));
      page.firstChild.innerHTML = sheetSvg(sh, { paper: sh.paper && PAPERS[sh.paper] ? sh.paper : ctx.paperNow() });   // generated here; text in it is escaped
      pv.append(page);
    }

    const rc = el('ul', { className: 'bc-shs-receipts', 'data-shs-receipts': '' }, ...(S.receipts.length ? S.receipts.map((r) => {
      const d = new Date(r.when), when = isNaN(d) ? r.when : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'long' });
      return el('li', { 'data-shs-receipt': r.id },
        el('span', {}, t('shs.receipt', { when, set: r.set || t('shs.all'), out: t('shs.o.' + r.out), pages: plural(SS.pagesOf(r)), files: r.files.length }) + (r.by ? ' ' + t('shs.receipt.by', { by: r.by }) : '')), ' ',
        bt(t('shs.receipt.remove'), 'data-shs-receipt-remove', () => { S.receipts = SS.removeReceipt(S.receipts, r.id); ctx.commit(SS.saveReceiptsOp(S.receipts), t('shs.undo.receipt')); render(); }, 'btn-danger btn-sm-cc'),
        el('details', {}, el('summary', {}, t('shs.receipt.files', { n: r.files.length })),
          el('ul', {}, ...r.files.map((f) => el('li', { 'data-shs-receipt-file': f.name }, `${f.name}: ${plural(f.pages)}, ${f.bytes} B, ${f.print}`,
            f.of?.length ? el('div', { 'data-shs-receipt-of': '' }, t('shs.receipt.of', { sheets: f.of.map((x) => { const p = P.sheets.find((q) => q.id === x.sheet); return p ? p.number : x.sheet.replace(/^n:/, ''); }).join(', ') })) : null)))));
    }) : [el('li', { className: 'bc-sub', 'data-shs-receipts-none': '' }, t('shs.receipts.none'))]));

    root.replaceChildren(...[
      el('h3', { id: 'bc-shs-h', className: 'bc-h' }, t('shs.title')),
      el('p', { className: S.err ? 'bc-err' : 'bc-sub', role: 'status', 'data-shs-msg': '' }, S.msg),
      S.lastIds.length ? el('p', {}, bt(t('shs.record'), 'data-shs-record', recordIssue, 'btn-line btn-sm-cc')) : null,
      el('div', { className: 'bc-shs-bar' },
        el('label', {}, el('span', {}, t('shs.set')), ' ', selSet), name,
        bt(t('shs.new'), 'data-shs-new', addSet), bt(t('shs.rename'), 'data-shs-rename', () => { if (!cur) return; S.sets = SS.renameSet(S.sets, cur.id, name.value); save(); render(); }, 'btn-line btn-sm-cc', !editable),
        bt(t('shs.dup'), 'data-shs-dup', () => { const r = SS.duplicateSet(S.sets, cur.id, t('shs.copy')); S.sets = r.sets; S.pick = r.id; save(); render(); }, 'btn-line btn-sm-cc', !editable),
        bt(t('shs.delete'), 'data-shs-delete', () => { S.sets = SS.deleteSet(S.sets, cur.id); S.pick = SS.ALL_ID; save(); render(); }, 'btn-danger btn-sm-cc', !editable)),
      !cur ? el('p', { className: 'bc-sub' }, t('shs.allnote')) : null,
      cur ? el('div', { className: 'bc-shs-bar' }, el('label', {}, el('span', {}, t('shs.mode')), ' ', modeSel)) : null,
      ruleBox,
      missing ? el('p', { className: 'bc-sub', 'data-shs-missing': '' }, t('shs.missing', { n: missing })) : null,
      ol,
      stageBox,
      el('div', { className: 'bc-shs-bar' },
        el('label', {}, el('span', {}, t('shs.out')), ' ', outSel),
        o.out === 'cad-each' ? el('label', {}, el('span', {}, t('shs.cad')), ' ', cadSel) : null,
        o.out === 'cad-each' ? el('label', {}, el('span', {}, t('cad.layout')), ' ', laySel) : null,
        o.out === 'cad-each' ? el('label', {}, el('span', {}, t('cadset.pick')), ' ', setupSel) : null,
        o.out !== 'pdf-one' ? el('label', {}, el('span', {}, t('shs.naming')), ' ', naming) : null,
        bt(t('shs.publish'), 'data-shs-publish', () => publish(), 'btn-plot btn-sm-cc', S.busy || !(rule ? members.length : sheets.length))),
      el('p', { className: 'bc-sub', 'data-shs-outnote': '' }, t(o.out === 'cad-each' ? (o.layout === 'paper' ? 'shs.cad.note.paper' : 'shs.cad.note') : o.out === 'pdf-each' ? 'shs.each.note' : 'shs.one.note')),
      el('h4', {}, t('shs.advice')), advice,
      content.node(),
      el('h4', {}, t('shs.preview') + ' (' + plural(waiting ? members.length : sheets.length) + ')'),
      waiting ? el('p', { className: 'bc-sub', 'data-shs-drawing': '' }, t('res.sh.making')) : null,
      sheets.length > PREVIEW_MAX ? el('p', { className: 'bc-sub' }, t('shs.preview.more', { n: PREVIEW_MAX, total: sheets.length })) : null,
      pv,
      el('h4', {}, t('shs.receipts')), el('p', { className: 'bc-sub' }, t('shs.receipts.note')), rc].filter(Boolean));
  }

  // ------------------------------------------------------------------------------------------------ the sheets a stage should have (MW.1300)
  /** The ready list's key for a stage typed in this language or in English. */
  const readyKey = (stage) => SL.READY_STAGES.find((k) => [k, SL.fold(t('shs.stage.' + k))].includes(SL.fold(stage))) || stage;
  const lineWords = () => Object.fromEntries(Object.keys(SL.WORDS).map((k) => [k, t('shs.line.' + k)]));
  /** MW.1507: the rooms an enlarged-rooms line draws, each ticked or unticked here. Read when the page is first drawn and after a change. */
  let roomRead = null;
  function roomTicks(line, change) {
    const box = el('div', { className: 'bc-shs-rooms', 'data-shs-rooms': '' }), list = el('ul', { className: 'bc-shs-sheets' });
    const words = t('sdr.rooms.words').split(',');
    const draw = (rooms) => {
      list.replaceChildren(...rooms.map((r) => {
        const on = SL.enlargedRooms(line, [r], words).length > 0, id = 'shs-room-' + r.id;
        const cb = el('input', { type: 'checkbox', 'data-shs-room': r.name, checked: on, id });
        cb.addEventListener('change', () => {
          const byDefault = SL.isEnlargedByDefault(r, words), without = (l) => (l || []).filter((x) => x !== r.id);
          change({ on: cb.checked && !byDefault ? [...without(line.on), r.id] : without(line.on), off: !cb.checked && byDefault ? [...without(line.off), r.id] : without(line.off) });
        });
        return el('li', {}, cb, ' ', el('label', { htmlFor: id }, r.name + ' · ' + (r.level || '')));
      }));
      if (!rooms.length) list.replaceChildren(el('li', { className: 'bc-sub' }, t('sdr.why.rooms')));
    };
    box.append(el('p', { className: 'bc-sub' }, t('sdr.rooms.note')), list);
    if (roomRead) draw(roomRead);
    Promise.resolve(ctx.rooms?.()).then((r) => { if (JSON.stringify(r) !== JSON.stringify(roomRead)) { roomRead = r || []; draw(roomRead); } }).catch((e) => console.error(e));
    return box;
  }
  const readyFor = (rule) => SL.readyList(readyKey(rule.stage), { discipline: rule.disciplines.length === 1 ? rule.disciplines[0] : '', words: Object.fromEntries(Object.keys(SL.WORDS).map((k) => [k, t('shs.line.' + k)])) });
  function stageList(rule, P) {
    const stored = SL.linesOf(P.lists, rule.stage), lines = stored || readyFor(rule), matches = SL.match(lines, rule.stage, P.sheets, P.props);
    const missing = matches.filter((m) => !m.sheets.length).length;
    const keep = (next) => { ctx.commit(SL.saveStageListsOp(SL.withList(P.lists, rule.stage, next)), t('shs.undo.list')); render(); };
    const setLine = (i, ch) => keep(lines.map((l, j) => (j === i ? { ...l, ...ch } : l)));
    const discList = el('datalist', { id: 'bc-shs-discs' }, ...[...new Set([...DISCIPLINES, ...lines.map((l) => l.discipline).filter(Boolean)])].map((x) => el('option', { value: x })));
    const button = (label, attr, fn, cls = 'btn-line btn-sm-cc', dis = false) => { const b = el('button', { type: 'button', className: cls, [attr]: '', disabled: dis }, label); b.addEventListener('click', fn); return b; };
    const input = (attr, value, label, ch, more = {}) => { const x = el('input', { type: 'text', className: 'bc-input', [attr]: '', value, 'aria-label': label, maxLength: 120, ...more }); x.addEventListener('change', () => ch(x.value)); return x; };
    const rows = matches.map(({ line, sheets }, i) => {
      const kind = el('select', { className: 'bc-mb-select field-cc', 'data-shs-line-kind': '', 'aria-label': t('shs.line.kind') }, ...SL.KINDS.map((k) => el('option', { value: k, selected: line.kind === k }, t('shs.kind.' + k))));
      kind.addEventListener('change', () => setLine(i, { kind: kind.value }));
      const pick = el('select', { className: 'bc-mb-select field-cc', 'data-shs-line-pick': '', 'aria-label': t('shs.line.pick') }, el('option', { value: '', selected: !line.pick }, t('shs.line.pick.auto')),
        ...P.sheets.map((s) => el('option', { value: s.id, selected: line.pick === s.id }, s.number + ' ' + s.title)));
      pick.addEventListener('change', () => setLine(i, { pick: pick.value }));
      return el('li', { className: 'bc-shs-row', 'data-shs-line': line.title }, line.kind === 'rooms' ? roomTicks(line, (ch) => setLine(i, ch)) : null,
        input('data-shs-line-title', line.title, t('shs.line.title'), (v) => setLine(i, { title: v })), ' ',
        input('data-shs-line-disc', line.discipline, t('shs.rule.disciplines'), (v) => setLine(i, { discipline: v }), { list: 'bc-shs-discs' }), ' ', kind, ' ',
        el('strong', { 'data-shs-line-state': sheets.length ? 'there' : 'missing' }, sheets.length ? t('shs.line.there', { sheets: sheets.map((s) => s.number).join(', ') }) : t('shs.line.missing')), ' ',
        pick, ' ', button(t('shs.line.remove'), 'data-shs-line-remove', () => keep(lines.filter((_, j) => j !== i))));
    });
    const add = input('data-shs-line-new', '', t('shs.line.title'), () => {}, { placeholder: t('shs.line.new') });
    const addLine = () => { const title = add.value.trim(); if (title) keep([...lines, { title, discipline: rule.disciplines.length === 1 ? rule.disciplines[0] : 'Architecture', kind: 'other' }]); };
    add.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addLine(); } });
    return el('div', { 'data-shs-stagelist': '' },
      el('h4', {}, t('shs.stagelist')),
      el('p', { className: 'bc-sub' }, t('shs.stagelist.note'), ' ', button(t('shs.stagelist.help'), 'data-shs-stagehelp', () => { dlg.close(); window.cadcraftHelp?.open('permit-package'); }, 'bc-linkbtn')),
      discList,
      lines.length ? el('ul', { className: 'bc-shs-sheets', 'data-shs-lines': '' }, ...rows) : el('p', { className: 'bc-sub', 'data-shs-lines-none': '' }, t('shs.stagelist.none')),
      el('div', { className: 'bc-shs-bar' }, add, button(t('shs.line.add'), 'data-shs-line-add', addLine),
        !lines.length && readyFor(rule).length ? button(t('shs.line.ready'), 'data-shs-ready', () => keep(readyFor(rule))) : null,
        SL.useDrawn(lines, lineWords()).some((l, i) => l.kind !== lines[i].kind) ? button(t('sdr.usedrawn'), 'data-shs-usedrawn', () => keep(SL.useDrawn(lines, lineWords()))) : null,
        legendSwitch(), button(t('shs.make'), 'data-shs-make', () => makeMissing(rule, lines), 'btn-plot btn-sm-cc', S.busy || !missing)));
  }
  // MW.1609: Legend on each sheet made, on unless switched off in this browser
  const LEGEND_KEY = 'bimcraft-stage-legend';
  const legendOn = () => { try { return localStorage.getItem(LEGEND_KEY) !== '0'; } catch (e) { return true; } };
  const legendSwitch = () => {
    const box = el('input', { type: 'checkbox', 'data-shs-legend': '' });
    box.checked = legendOn();
    box.addEventListener('change', () => { try { localStorage.setItem(LEGEND_KEY, box.checked ? '1' : '0'); } catch (e) { /* this tab */ } });
    return el('label', { title: lw('sleg.opt.each.tip') }, box, ' ' + lw('sleg.opt.each'));
  };
  /** Make the missing sheets: placed as the drawing set places its views, tagged with the stage and discipline, in one undo step. */
  async function makeMissing(rule, lines) {
    if (S.busy) return;
    S.busy = true; say(t('shs.make.busy')); render();
    try {
      await ctx.ready?.();
      const input = await ctx.input();
      if (!input) throw new Error(t('shs.nomodel'));
      const P = project(), paper = ctx.paperNow(), metric = isMetric(ctx.units());
      // MW.1507: rooms are arranged by their frames before their callouts exist (makeOp makes them)
      input.roomWords = t('sdr.rooms.words').split(',');
      input.callouts = [...(input.callouts || []), ...(input.rooms || []).map((r) => ({ ref: 'room:' + r.id, title: r.name, scene: { walls: [], symbols: [], rooms: [], dims: [], cut: [], below: [], above: [], crop: SL.roomCrop(r.box), scale: SL.ROOM_SCALE[metric ? 'mm' : 'ftin'] } }))];
      const arrange = (m, views) => arrangeSheet({ number: '', title: m.title, ...(legendOn() ? { symbolLegend: { lines: true, fills: true } } : {}), views: views.map((v) => ({ ...v, x: 0, y: 0, ratio: 0 })) }, input, { paper, units: ctx.units() });
      const CAP = { callout: metric ? 25 : 24, buildup: metric ? 10 : 8 };   // the largest reduction that still reads as an enlarged plan or a detail
      const made = [], skipped = [], why = [];
      for (const m of SL.toMake(SL.match(lines, rule.stage, P.sheets, P.props), input)) {
        if (m.notes) {
          const have = input.noteSets || [], name = t('sdr.notes.general');
          if (!have.length) why.push(t('sdr.why.notes'));
          const pages = noteFlow(have.length ? have : [{ id: 'new', name, text: '' }], { paper });
          pages.forEach((pg, i) => made.push({ ...m, title: pages.length > 1 ? m.title + ' ' + (i + 1) : m.title, views: [], ownNotes: pg.ownNotes, newNotes: name }));
          continue;
        }
        if (m.kind === 'rcp' && !m.empty) skipped.push(...(input.rcps || []).filter((p) => !input.ceilingLevels.includes(p.ref)).map((p) => input.levelNames?.[p.ref] || p.title));
        if (m.empty && ['site', 'roofplan', 'rcp', 'rooms', 'details', 'bdata', 'buildups'].includes(m.kind)) why.push(t('sdr.why.' + m.kind));
        if (!m.views.length) { made.push(m); continue; }
        const cap = CAP[m.views[0].kind];
        const all = arrange(m, m.views), ok = (r) => r.fits && (!cap || r.ratio <= cap);
        if (ok(all) || !(m.group || m.kind === 'schedule') || m.views.length === 1) { made.push({ ...m, views: all.views }); continue; }
        const groups = [];   // what does not fit one sheet goes on over more
        for (const v of m.views) { const g = groups[groups.length - 1]; if (g && ok(arrange(m, [...g, v]))) g.push(v); else groups.push([v]); }
        groups.forEach((g, i) => made.push({ ...m, title: groups.length > 1 ? m.title + ' ' + (i + 1) : m.title, views: arrange(m, g).views }));
      }
      if (!made.length) throw new Error(t('shs.make.none'));
      let issued = []; try { issued = readIssues(ctx.writer()).issues.flatMap((x) => (x.sheets || []).map((s) => s.number).filter(Boolean)); } catch (e) { /* none */ }
      const before = P.sheets.length;
      await ctx.ready?.();
      ctx.commit(SL.makeOp({ stage: rule.stage, lists: SL.withList(P.lists, rule.stage, lines), sheets: made, paper, legend: legendOn(), numbersUsed: issued, roomScale: SL.ROOM_SCALE[metric ? 'mm' : 'ftin'] }), t('shs.undo.make'));
      await ctx.ready?.();
      const after = project().sheets.length;
      if (after !== before + made.length) throw new Error(t('shs.make.none'));
      const empty = made.filter((m) => m.empty).map((m) => m.title);
      S.busy = false; changes++; S.own = null;
      say(t('shs.made', { n: made.length }) + (empty.length ? ' ' + t('shs.made.empty', { names: empty.join(', ') }) : '') + why.map((x) => ' ' + x).join('') + (skipped.length ? ' ' + t('sdr.why.noceiling', { names: skipped.join(', ') }) : ''));
      host.status(S.msg);
      render();
      ctx.refill?.();
    } catch (e) {
      console.error(e); S.busy = false; say(t('shs.make.failed', { why: e.message || e }), true); host.status(S.msg, true); render();
    }
  }

  // ------------------------------------------------------------------------------------------------ publish
  /** MW.1144: the sentence after a publish of sheets as laid out: pictures, own title block designs and the crop that were left out. */
  const leftSaid = (c) => {
    const what = c ? [c.pictures && t('cad.left.pictures', { n: c.pictures }), c['svg-title'] && t('cad.left.svgtitle', { n: c['svg-title'] }), c.crop && t('cad.left.crop')].filter(Boolean) : [];
    return what.length ? ' ' + t('cad.left', { what: what.join(', ') }) : '';
  };
  /** Write the set's files: → { name, data, mime, files: receipt files }. `progress(done, total)` after each file. */
  async function write(cur, sheets, o, progress) {
    const base = String(host.fileName?.() || 'model').replace(/\.ifc$/i, ''), setN = setName(cur), date = today();
    const sheetOf = (s) => ({ sheet: SS.sheetKey(s), revision: String(s.revision || '') });
    const names = (ext) => SS.fileNames(sheets.map((s) => ({ number: s.number, title: s.title, revision: s.revision })), { pattern: o.naming || SS.DEFAULT_NAMING, set: setN, date, ext });
    const zipName = SS.cleanName(base + ' - ' + setN) + '.zip';
    await prepareSheetLogos(sheets);   // title block logos as PDF pictures
    if (o.out === 'pdf-one') {
      const data = setPdf(printSheets(sheets), { paper: ctx.paperNow(), title: base, outline: true }), name = SS.cleanName(base + ' - ' + setN) + '.pdf';
      return { name, data, mime: 'application/pdf', files: [{ name, sheet: '', revision: '', pages: sheets.length, bytes: data.length, print: SS.bytePrint(data), of: sheets.map(sheetOf) }], skipped: [] };
    }
    const files = [], zip = [], skipped = [];
    const left = {};   // MW.1144: what a sheet as laid out leaves out, summed over the files
    let unmoved = false;   // MW.707: shared coordinates asked for, and the model has nothing to shift by
    if (o.out === 'pdf-each') {
      const nm = names('pdf');
      for (let i = 0; i < sheets.length; i++) {
        const s = sheets[i], data = setPdf(printSheets([s]), { paper: s.paper && PAPERS[s.paper] ? s.paper : ctx.paperNow(), title: s.number + ' ' + s.title, outline: true });
        zip.push({ name: nm[i], data }); files.push({ name: nm[i], ...sheetOf(s), pages: 1, bytes: data.length, print: SS.bytePrint(data) });
        progress(i + 1, sheets.length); await tick();
      }
    } else if (o.layout === 'paper') {   // MW.1144: each sheet as laid out, at paper size
      const nm = names(CAD_FORMATS[o.cad]?.ext || 'dxf');
      const setup = o.setup ? (ctx.setups?.() || []).find((s) => s.name === o.setup) : null;
      if (o.setup && !setup) throw new Error(t('shs.nosetup', { name: o.setup }));
      for (let i = 0; i < sheets.length; i++) {
        const f = cadFile(sheetAsCad(sheets[i], { units: ctx.units(), setup }), o.cad, setup);
        for (const [k, n] of Object.entries(f.report.counts)) if (k === 'pictures' || k === 'svg-title' || k === 'crop' || k === 'inches') left[k] = (left[k] || 0) + n;
        zip.push({ name: nm[i], data: f.bytes }); files.push({ name: nm[i], ...sheetOf(sheets[i]), pages: 1, bytes: f.bytes.length, print: SS.bytePrint(f.bytes) });
        progress(i + 1, sheets.length); await tick();
      }
    } else {
      const input = await ctx.input();   // the model's views, as the drawing set's CAD file makes them
      if (!input) throw new Error(t('shs.nomodel'));
      const nm = names(CAD_FORMATS[o.cad]?.ext || 'dxf'), kinds = ctx.openingKinds();
      const setup = o.setup ? (ctx.setups?.() || []).find((s) => s.name === o.setup) : null;
      if (o.setup && !setup) throw new Error(t('shs.nosetup', { name: o.setup }));
      const w = setup && ctx.writer(), frameOf = (p) => { const fr = frameFor(setup, w, p.level || p.ref); if (fr && !fr.moved) unmoved = true; return fr; };
      for (let i = 0; i < sheets.length; i++) {
        const s = sheets[i];
        const pick = (list, kind) => (list || []).filter((x) => (s.refs ? s.refs.some((r) => r.kind === kind && r.ref === x.ref) : (s.views || []).some((v) => v.title === x.title)));
        const sub = { plans: pick(input.plans, 'plan'), elevations: pick(input.elevations, 'elevation'), sections: pick(input.sections, 'section') };
        if (!sub.plans.length && !sub.elevations.length && !sub.sections.length) { skipped.push(s.number); progress(i + 1, sheets.length); continue; }
        const turnOf = (kind, x) => (s.views || []).find((v) => v.kind === kind && (s.refs ? v.ref === x.ref : v.title === x.title))?.turn || 0;   // MW.669: as turned on this sheet
        const f = cadFile(setCad(sub, { units: ctx.units(), kindOf: (g) => kinds.get(g) || null, setup, frameOf, turnOf }), o.cad, setup);
        zip.push({ name: nm[i], data: f.bytes }); files.push({ name: nm[i], ...sheetOf(s), pages: 1, bytes: f.bytes.length, print: SS.bytePrint(f.bytes) });
        progress(i + 1, sheets.length); await tick();
      }
    }
    if (!zip.length) throw new Error(t('shs.nocad'));
    return { name: zipName, data: zipStored(zip), mime: 'application/zip', files, skipped, unmoved, left };
  }
  /** "Record an issue" from a publish: the Issues panel opens with the set's sheets ticked. */
  function recordIssue() {
    const d = document.querySelector('[data-issues-details]'); if (d) d.open = true;
    ctx.dlg.close();
    try { window.bimcraftIssueLog?.panel?.openIssueForm?.(S.lastIds); } catch (e) { console.error(e); }
    d?.scrollIntoView?.({ block: 'start' });
  }
  async function publish() {
    if (S.busy) return;
    const cur = current(), o = opts();
    let sheets = cur?.rule ? [] : SS.sheetsOf(cur, listed());
    if (!cur?.rule && !sheets.length) { say(t('shs.none'), true); return; }
    S.busy = true; render();
    try {
      if (cur?.rule) {   // MW.1300: the sheets the rule holds at this moment, drawn now
        S.own = await ownNow();
        sheets = SS.sheetsOf(cur, S.own, project().props);
        if (!sheets.length) throw new Error(t('shs.none'));
      }
      const out = await write(cur, sheets, o, (done, total) => { const m = t('shs.publishing', { done, total }); say(m); host.status(m); });
      host.download(out.name, out.data, out.mime);
      const by = (() => { try { return window.ccDocInfo?.info.get().author || ''; } catch (e) { return ''; } })();
      const r = SS.makeReceipt({ id: SS.nextReceiptId(S.receipts), set: cur ? cur.name : '', when: new Date().toISOString(), by, out: o.out, files: out.files });
      S.receipts = SS.addReceipt(S.receipts, r);
      S.lastIds = sheets.map((x) => x.id).filter(Boolean);
      ctx.commit(SS.saveReceiptsOp(S.receipts), t('shs.undo.receipt'));
      S.busy = false;
      say(t('shs.published', { set: setName(cur), files: out.files.length, pages: plural(SS.pagesOf(r)) }) + (out.skipped.length ? ' ' + t('shs.skipped', { n: out.skipped.length, names: out.skipped.join(', ') }) : '') + (out.unmoved ? ' ' + t('cadset.coords.none') : '') + leftSaid(out.left));
      host.status(S.msg);
    } catch (e) {
      console.error(e); S.busy = false; say(t('shs.failed', { why: e.message || e }), true); host.status(S.msg, true);
    }
    render();
  }
  return { refresh, show, shown: () => S.on, state: S };
}
