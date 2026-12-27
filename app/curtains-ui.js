/* SPDX-License-Identifier: Apache-2.0 */
/**
 * curtains-ui.js — the Curtains and blinds dialog (0.13 MW.54): the settings on top (how far the rod reaches past a window,
 * fullness, fabric width, hems, how far a blind is from the opening …), then the windows of each room with the choice for each:
 * curtain, blind, both or none. One Save = one undo step (curtains-model.js saveCurtainsOp); the Curtains and blinds schedule
 * follows. Lengths are typed in the project's units; fullness as a number.
 *
 *   openCurtainsDialog({ A, t, status, writer() }) → the <dialog>
 */
import { el } from './ui-util.js';
import { fmtLen, parseLen } from './model-units.js';
import { unitFmt } from './object-units.js';   // 0.13 MU.3: units per object
import { roomInputs } from './finishes-model.js';
import { readCurtains, saveCurtainsOp } from './curtains-model.js';
import { cleanCurtains, cleanCurtainSettings, choiceFor, CHOICES, ENDS, FITS } from './quantities/curtains.js';

const LENGTHS = ['past', 'above', 'floorGap', 'below', 'fabricWidth', 'hem', 'heading', 'sideHem', 'hookSpacing', 'shareGap'];
const BLIND = ['side', 'top', 'inset'];

export function openCurtainsDialog({ A, t, status, writer }) {
  const w = writer(), snap = A.S.data;
  if (!w || !snap) return null;
  const U = A.units();
  const loops = new Map(), loopsFor = (id) => { if (!loops.has(id)) { let L = null; try { L = A.loopsOf(id); } catch (e) { L = null; } loops.set(id, L); } return loops.get(id); };
  const rooms = roomInputs(snap, loopsFor);
  const doc = readCurtains(w);
  const S = { settings: JSON.parse(JSON.stringify(doc.settings)), windows: { ...doc.windows }, typed: {} };
  const dlg = el('dialog', { className: 'bc-dialog bc-cur-dlg', 'aria-label': t('cur.title'), 'data-cur-dialog': '', style: 'width:min(900px,96vw);max-width:900px' });
  const alert = el('p', { role: 'alert', className: 'bc-fin-alert', 'data-cur-alert': '', hidden: true });
  const say = (text) => { alert.textContent = text; alert.hidden = !text; };
  const input = (value, attrs = {}) => { const i = el('input', { type: 'text', className: 'bc-input', value: value ?? '', autocomplete: 'off', ...attrs }); i.addEventListener('keydown', (e) => e.stopPropagation()); return i; };
  const pick = (options, value, attrs = {}) => { const s = el('select', { className: 'bc-mb-select field-cc', ...attrs }, options.map(([v, text]) => el('option', { value: v }, text))); s.value = value; return s; };
  const lenBox = (key, get) => { const i = input(fmtLen(get(), U), { size: 8, 'data-cur-set': key, 'aria-label': t('cur.set.' + key.toLowerCase()) }); i.addEventListener('input', () => { S.typed[key] = i.value; }); return i; };
  const field = (label, node) => el('label', { className: 'bc-sched-ctl' }, el('span', {}, label), node);

  const settingsBox = () => {
    const s = S.settings, b = s.blind;
    const end = pick(ENDS.map((k) => [k, t('cur.end.' + k)]), s.end, { 'data-cur-set': 'end', 'aria-label': t('cur.set.end') });
    end.addEventListener('change', () => { s.end = end.value; });
    const fit = pick(FITS.map((k) => [k, t('cur.fit.' + k)]), b.fit, { 'data-cur-set': 'fit', 'aria-label': t('cur.set.fit') });
    fit.addEventListener('change', () => { b.fit = fit.value; });
    const full = input(String(s.fullness), { size: 5, inputmode: 'decimal', 'data-cur-set': 'fullness', 'aria-label': t('cur.set.fullness') });
    full.addEventListener('input', () => { S.typed.fullness = full.value; });
    const pair = el('input', { type: 'checkbox', checked: s.pair, 'data-cur-set': 'pair', 'aria-label': t('cur.set.pair') });
    pair.addEventListener('change', () => { s.pair = pair.checked; });
    return el('div', { className: 'bc-sched-row', 'data-cur-settings': '', style: 'flex-wrap:wrap;gap:.6rem' },
      field(t('cur.set.end'), end), field(t('cur.set.fullness'), full), field(t('cur.set.pair'), pair),
      ...LENGTHS.map((k) => field(t('cur.set.' + k.toLowerCase()), lenBox(k, () => s[k]))),
      field(t('cur.set.fit'), fit), ...BLIND.map((k) => field(t('cur.set.blind.' + k), lenBox('blind.' + k, () => b[k]))));
  };
  const label = (r) => (r.number ? r.number + ' ' : '') + (r.name || '');
  const roomBlocks = () => {
    const blocks = [];
    for (const r of rooms) {
      const seen = new Set(), list = r.edges.flatMap((e) => e.openings).filter((o) => o.key && !seen.has(o.key) && seen.add(o.key));
      if (!list.length) continue;
      blocks.push(el('h4', {}, label(r)), el('table', { className: 'bc-fin-table', 'data-cur-room': r.key },
        el('thead', {}, el('tr', {}, [t('cur.h.window'), t('cur.h.size'), t('cur.h.sill'), t('cur.h.choice')].map((h) => el('th', {}, h)))),
        el('tbody', {}, list.map((o) => {
          const sel = pick(CHOICES.map((c) => [c, t('cur.choice.' + c)]), choiceFor({ windows: S.windows }, o), { 'data-cur-choice': o.key, 'aria-label': t('cur.h.choice') });
          sel.addEventListener('change', () => { S.windows[o.key] = sel.value; });
          const F = unitFmt(A.S.data?.ownUnits?.byId.get(o.id), U);   // MU.3: each window in its own units
          return el('tr', { 'data-cur-window': o.key }, el('td', {}, (o.door ? t('cur.door') + ' ' : '') + (o.mark || t('cur.unmarked'))), el('td', {}, F(o.width) + ' × ' + F(o.height)), el('td', {}, F(o.sill)), el('td', {}, sel));
        }))));
    }
    return blocks.length ? blocks : [el('p', { className: 'bc-muted' }, t('cur.none'))];
  };
  /** What was typed → settings; the first value that cannot be read is said and nothing is saved. */
  function collect() {
    const out = JSON.parse(JSON.stringify(S.settings));
    let bad = null;
    const set = (key, apply) => {
      const raw = S.typed[key];
      if (raw === undefined) return;
      const v = key === 'fullness' ? Number(String(raw).trim().replace(',', '.')) : parseLen(String(raw).trim(), U);
      if (!Number.isFinite(v) || v < 0 || ((key === 'fabricWidth' || key === 'hookSpacing' || key === 'fullness') && v === 0)) { bad = bad || t('cur.err.length', { what: t('cur.set.' + key.toLowerCase()) }); return; }
      apply(v);
    };
    set('fullness', (v) => { out.fullness = v; });
    for (const k of LENGTHS) set(k, (v) => { out[k] = v; });
    for (const k of BLIND) set('blind.' + k, (v) => { out.blind[k] = v; });
    return { out, bad };
  }
  function save() {
    say('');
    const { out, bad } = collect();
    if (bad) { say(bad); return; }
    const next = { format: 'cadcraft-curtains', version: 1, settings: cleanCurtainSettings(out), windows: S.windows };
    const chk = cleanCurtains(next);
    if (chk.errors.length) { say(t('cur.err.' + chk.errors[0].code, { at: chk.errors[0].at })); return; }
    try { A.commit(saveCurtainsOp(next), { label: t('cur.undo') }); }
    catch (e) { say(e?.key ? t(e.key, e.fill || {}) : String(e?.message || e)); return; }
    status(t('cur.saved'));
    dlg.close();
  }
  dlg.append(el('h2', {}, t('cur.title')), el('p', { className: 'bc-muted' }, t('cur.lede')), el('div', { className: 'bc-fin-body', style: 'max-height:70vh;overflow:auto' }, el('h3', {}, t('cur.sec.settings')), settingsBox(), el('h3', {}, t('cur.sec.windows')), ...roomBlocks()), alert,
    el('div', { className: 'bc-dialog-actions' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cur-cancel': '', onClick: () => dlg.close() }, t('cur.cancel')), ' ',
      el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-cur-save': '', onClick: save }, t('cur.save'))));
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('keydown', (e) => e.stopPropagation());
  A.host.root.append(dlg);
  dlg.showModal();
  return dlg;
}
