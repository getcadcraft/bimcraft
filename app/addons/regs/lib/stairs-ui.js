/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stairs-ui.js — Check stairs (0.14 MW.219): every stair of the model in one table against the ticked regulation packs, Select failing,
 * and Fit to the rules. BimCraft's own (not one of the engine files tools/regs/sync.mjs copies). The reading and the judging are plain
 * functions (bin/test-bimcraft.mjs --regs); only mountStairCheck touches the page. The check advises: it never stops a draw or a save.
 *
 *   readStairHeadrooms(w) → { guid: mm | null (nothing over the steps) }     design-checks.js headroomOf, the one measure
 *   readStairList(w) → { stairs, walls }                                     the model as plain data
 *   stairTable(data, profile | null) → { cols, rows, failing }               profile null = BimCraft's built-in limits
 *   planFit(data, profile | null, guids) → [{ stair, fit, reason, risers }]  which stairs get which risers and going
 *   mountStairCheck(api, { profiles, packVersion }) → { open(), button() }
 */
import { readStairs, stairHeight, stairLayout, changeStairIn, STAIR_LIMITS, SPIRAL_LIMITS } from '../../../res-stair.js';
import { readLevels } from '../../../model-levels.js';
import { readWalls } from '../../../model-walls.js';
import { readDesignInput } from '../../../design-read.js';
import { headroomOf } from '../../../design-checks.js';
import { pinGuardGuid } from '../../../pin-core.js';
import { ids, val } from '../../../ifc-util.js';
import { fmtLen, getDisplayUnits } from '../../../model-units.js';
import { t as appT } from '../../../i18n.js';
import { stairRows, stairParts, fitStair, fitLimits, wallsHit } from './check.js';
import { limitText } from './rows.js';
import { strictest } from './regs.js';

export function readStairHeadrooms(w) {
  const input = readDesignInput(w), out = {};
  for (const s of input.stairs) { const h = headroomOf(s, input.slabs); out[s.guid] = h ? h.height : null; }
  return out;
}

export function readStairList(w) {
  const levels = readLevels(w), head = readStairHeadrooms(w), mine = readStairs(w), made = new Set(mine.map((s) => s.id)), so = w.storeyOf();
  const label = (id) => { const l = w.api.GetLine(w.mid, id, false); return { guid: String(val(l?.GlobalId) || ''), name: String(val(l?.Tag) || val(l?.Name) || '') }; };
  const level = (id) => levels.find((l) => l.id === id);
  const stairs = mine.map((st) => {
    const { height } = stairHeight(w, st, levels), layout = stairLayout({ ...st, height });
    return { ...st, ...label(st.id), height, layout: layout.error ? null : layout, head: head[st.guid], level: level(st.storey)?.name || '' };
  });
  // stairs of another program or another tool: listed, so the list is every stair, but not judged
  let all = [];
  try { all = ids(w.api, w.mid, 'IFCSTAIR'); } catch (e) { all = []; }
  for (const id of all) if (!made.has(id)) stairs.push({ id, ...label(id), storey: so.get(id) ?? null, level: level(so.get(id))?.name || '', kind: null, layout: null, parts: [] });
  const order = (s) => level(s.storey)?.elevation ?? 0;
  stairs.sort((a, b) => order(a) - order(b) || a.id - b.id);
  // two stairs with the same name get a number
  const seen = new Map(), total = new Map();
  for (const s of stairs) total.set(s.name, (total.get(s.name) || 0) + 1);
  for (const s of stairs) { const n = (seen.get(s.name) || 0) + 1; seen.set(s.name, n); if (total.get(s.name) > 1) s.name = s.name + ' ' + n; }
  const walls = readWalls(w).map((x) => ({ storey: x.storey, a: x.a, b: x.b, t: x.t }));
  return { stairs, walls };
}

/** BimCraft's own labelled limits as a profile (no pack ticked); a spiral stair has its own. */
function builtIn(kind) {
  const L = kind === 'spiral' ? { ...SPIRAL_LIMITS, headroom: STAIR_LIMITS.headroom } : STAIR_LIMITS;
  const rules = new Map([
    ['stair.riser.max', { op: '<=', unit: 'mm', value: L.riserMax }], ['stair.tread.min', { op: '>=', unit: 'mm', value: L.treadMin }],
    ['stair.width.min', { op: '>=', unit: 'mm', value: L.widthMin }], ['stair.headroom.min', { op: '>=', unit: 'mm', value: L.headroom }],
    ['stair.rail.height', { op: 'between', unit: 'mm', min: L.railMin, max: L.railMax }],
  ].map(([id, r]) => [id, { id, label: id, clause: '', ...r }]));
  return { builtIn: true, rule: (id) => rules.get(id) || null };
}
const profileFor = (profile, st) => profile || builtIn(st.kind);

/** column → its rules and the figure of a stair (null: the stair has no such part). */
const COLS = [
  { id: 'riser', rules: ['stair.riser.max'], value: (s) => s.layout.riser },
  { id: 'going', rules: ['stair.tread.min'], value: (s) => s.layout.tread },
  { id: 'width', rules: ['stair.width.min'], value: (s) => s.width },
  { id: 'pitch', rules: ['stair.pitch.max'], value: (s) => Math.atan2(s.layout.riser, s.layout.tread) * 180 / Math.PI, unit: 'deg' },
  { id: 'rg', rules: ['stair.rise2going.range'], value: (s) => 2 * s.layout.riser + s.layout.tread },
  { id: 'headroom', rules: ['stair.headroom.min'], value: (s) => s.head, empty: 'nothingover' },
  { id: 'landing', rules: ['stair.landing.length.min'], value: (s) => stairParts(s.layout).landing, empty: 'nolanding' },
  { id: 'rail', rules: ['stair.rail.height'], value: (s) => (s.railings === 'none' ? null : s.railHeight), empty: 'norail', optional: true },
  { id: 'flight', rules: ['stair.flight.risers.max', 'stair.flight.rise.max'], value: (s) => stairParts(s.layout).risers, unit: 'count', optional: true },
];

export function stairTable(data, profile) {
  const cols = COLS.filter((c) => !c.optional || data.stairs.some((s) => c.rules.some((id) => profileFor(profile, s).rule(id)))).map((c) => c.id);
  const rows = data.stairs.map((s) => {
    if (!s.layout) return { stair: s, cells: null, why: s.kind ? 'nolayout' : 'notmade', fails: false };
    const prof = profileFor(profile, s), found = stairRows([s], prof, { headroomOf: () => s.head });
    const cells = {};
    for (const c of COLS) {
      if (!cols.includes(c.id)) continue;
      const hits = found.filter((r) => c.rules.includes(r.id)), v = c.value(s), has = c.rules.some((id) => prof.rule(id));
      const bad = hits.find((r) => r.ok === false);
      // for a flight, the failing rule's own figure and unit are shown (risers, or their height)
      const shown = c.id === 'flight' && hits.length ? (bad || hits[0]) : null;
      const cell = { value: shown ? shown.found : Number.isFinite(v) ? v : null, unit: shown ? shown.unit : c.unit || 'mm', limit: shown || bad || hits[0] || null, empty: null, mark: 'none' };
      if (!cell.limit && has) { const r = prof.rule(c.rules.find((id) => prof.rule(id))); cell.limit = { op: r.op, unit: r.unit, req: r.op === 'between' ? [r.min, r.max] : r.value }; }
      if (cell.value === null) cell.empty = v === undefined ? 'unmeasured' : c.empty || 'unmeasured';
      if (has) cell.mark = bad ? 'fails' : hits.length ? 'meets' : v === null ? 'meets' : 'unchecked';
      cells[c.id] = cell;
    }
    return { stair: s, cells, why: null, fails: Object.values(cells).some((x) => x.mark === 'fails') };
  });
  return { cols, rows, failing: rows.filter((r) => r.fails).map((r) => r.stair) };
}

export function planFit(data, profile, guids) {
  const want = new Set(guids);
  return data.stairs.filter((s) => want.has(s.guid)).map((s) => {
    if (!s.layout) return { stair: s, fit: null, reason: 'unchecked', risers: null };
    const walls = data.walls.filter((x) => x.storey === s.storey), now = wallsHit(s.layout, walls);
    // a refitted stair may not run into a wall it does not touch now
    const limits = { ...fitLimits(profileFor(profile, s)), room: (lay) => [...wallsHit(lay, walls)].every((i) => now.has(i)) };
    return { stair: s, ...fitStair(s, limits, s.height) };
  });
}

const CSS = `
dialog.rg-stairs[open] { position: fixed; inset: auto .75rem .75rem .75rem; margin: 0 auto; width: min(78rem, calc(100vw - 1.5rem)); max-height: 55vh; display: flex; flex-direction: column; gap: .5rem; padding: .75rem; z-index: 1040; }
.rg-stairs-head h2 { flex: 1; margin: 0; }
.rg-stairs p { margin: 0; font-size: .75rem; }
.rg-stairs-note { color: var(--ink-2); }
.rg-stairs-scroll { overflow: auto; min-height: 4rem; flex: 1 1 auto; }
.rg-stairs table { width: 100%; border-collapse: collapse; font-size: .75rem; }
.rg-stairs th, .rg-stairs td { border: 1px solid var(--line); padding: .2rem .4rem; text-align: left; vertical-align: top; }
.rg-stairs thead th { position: sticky; top: 0; background: var(--sheet, #fff); }
.rg-stairs tbody tr { cursor: pointer; }
.rg-stairs tbody tr[aria-selected=true] { outline: 2px solid var(--action); outline-offset: -2px; }
.rg-stairs-name { padding: 0; border: 0; background: none; color: var(--action); font: inherit; text-align: left; cursor: pointer; }
.rg-stairs-lim { display: block; color: var(--ink-2); }
.rg-stairs-mark { display: block; font-weight: 600; }
.rg-stairs td[data-mark=meets] .rg-stairs-mark { color: var(--layer-green, #2f855a); }
.rg-stairs td[data-mark=fails] { background: color-mix(in srgb, var(--layer-red, #c0392b) 12%, transparent); }
.rg-stairs td[data-mark=fails] .rg-stairs-mark { color: var(--layer-red, #c0392b); }
.rg-stairs td[data-mark=none] .rg-stairs-mark, .rg-stairs td[data-mark=unchecked] .rg-stairs-mark { font-weight: 400; color: var(--ink-2); }
.rg-stairs-acts { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
`;

export function mountStairCheck(api, { profiles, packVersion }) {
  const t = api.t;
  const h = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (v === false || v === null || v === undefined) continue; e.setAttribute(k, v === true ? '' : String(v)); }
    for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
    return e;
  };
  let box = null, parts = null, data = null, timer = 0, busy = false;
  /** One profile to judge by: the ticked pack, several as their strictest limits, none → null (the built-in limits). */
  const judged = () => { const list = profiles(); return list.length > 1 ? strictest(list) : list[0] || null; };
  const fmt = (v, unit) => (unit === 'deg' ? (Math.round(v * 10) / 10) + '°' : unit === 'count' ? t('regs.stairs.risers', { n: Math.round(v) }) : fmtLen(v, getDisplayUnits()));
  const kindName = (s) => (!s.kind ? '–' : s.kind === 'spiral' ? appT('comforts.st.spiral') : appT('res.st.kind.' + s.kind));
  const read = () => (api.model.current() ? api.model.read((w) => readStairList(w)) : null);
  const partsOf = (stairs) => stairs.flatMap((s) => s.parts || []);
  const picked = () => { const sel = new Set(api.model.selection()); return data ? data.stairs.filter((s) => sel.has(s.id) || (s.parts || []).some((p) => sel.has(p))) : []; };
  const say = (text) => { if (parts) parts.status.textContent = text; };

  function select(stairs, { zoom = false } = {}) {
    // the stair itself is what is picked (one stair: its Properties); its steps and rails are lit with it
    api.model.select(stairs.map((s) => s.id), { also: partsOf(stairs) });
    if (zoom && typeof api.model.frame === 'function') api.model.frame([...stairs.map((s) => s.id), ...partsOf(stairs)]);
    mark();
  }
  function mark() {
    if (!parts) return;
    const on = new Set(picked().map((s) => s.guid));
    for (const tr of parts.body.querySelectorAll('tr[data-stair]')) tr.setAttribute('aria-selected', String(on.has(tr.dataset.stair)));
  }

  function packLine() {
    const list = profiles();
    if (!list.length) return t('regs.stairs.builtin');
    const names = list.map((p) => {
      const v = packVersion(p.id);
      return [p.name, p.edition ? t('regs.stairs.edition', { v: p.edition }) : '', v ? t('regs.stairs.version', { v }) : ''].filter(Boolean).join(', ');
    });
    return t(list.length > 1 ? 'regs.stairs.packs' : 'regs.stairs.pack', { pack: names.join(' + ') });
  }

  function cellEl(col, c) {
    const value = c.value === null ? t('regs.stairs.' + c.empty) : fmt(c.value, c.unit);
    const key = c.mark === 'none' ? (profiles().length ? 'regs.stairs.mark.none' : 'regs.stairs.mark.nolimit') : 'regs.stairs.mark.' + c.mark;
    const sign = c.mark === 'meets' ? '✓ ' : c.mark === 'fails' ? '✗ ' : '';
    return h('td', { 'data-col': col, 'data-mark': c.mark }, h('span', {}, value), c.limit ? h('span', { class: 'rg-stairs-lim' }, limitText(c.limit, fmt, t)) : null, h('span', { class: 'rg-stairs-mark' }, sign + t(key)));
  }

  function paint() {
    if (!box || !box.open) return;
    try { data = read(); } catch (e) { console.warn('check stairs:', e); data = null; }   // i18n-ignore: a console note
    parts.pack.textContent = packLine();
    const table = data ? stairTable(data, judged()) : null;
    parts.failing.disabled = !table || !table.failing.length;
    parts.fit.disabled = busy || !data || !data.stairs.some((s) => s.layout);
    parts.spiral.hidden = !(profiles().length && data?.stairs.some((s) => s.kind === 'spiral'));
    if (!table || !table.rows.length) {
      parts.head.replaceChildren();
      parts.body.replaceChildren(h('tr', {}, h('td', { 'data-stairs-empty': true }, t(table ? 'regs.stairs.empty' : 'regs.stairs.nomodel'))));
      return;
    }
    parts.head.replaceChildren(h('tr', {}, h('th', { scope: 'col' }, t('regs.stairs.col.stair')), h('th', { scope: 'col' }, t('regs.stairs.col.kind')), table.cols.map((c) => h('th', { scope: 'col' }, t('regs.stairs.col.' + c)))));
    parts.body.replaceChildren(...table.rows.map((r) => {
      const s = r.stair;
      const name = h('button', { type: 'button', class: 'rg-stairs-name' }, s.name || appT('res.stair'));
      const tr = h('tr', { 'data-stair': s.guid, 'data-fails': String(r.fails) },
        h('th', { scope: 'row' }, name, h('span', { class: 'rg-stairs-lim' }, s.level)),
        h('td', {}, kindName(s), s.kind === 'spiral' ? h('span', { class: 'rg-stairs-lim', 'data-stairs-walk': true }, t('regs.stairs.walk')) : null),
        r.cells ? table.cols.map((c) => cellEl(c, r.cells[c])) : h('td', { colspan: table.cols.length, 'data-mark': 'unchecked' }, t('regs.stairs.' + r.why)));
      tr.addEventListener('click', () => select([s], { zoom: true }));
      return tr;
    }));
    mark();
  }
  const later = () => { if (!box?.open) return; clearTimeout(timer); timer = setTimeout(paint, 200); };

  async function fit() {
    if (busy) return;
    try { data = read(); } catch (e) { data = null; }
    const sel = picked();
    if (!sel.length) { say(t('regs.stairs.picksome')); return; }
    const plan = planFit(data, judged(), sel.map((s) => s.guid));
    const todo = plan.filter((p) => p.fit?.changed), failed = plan.filter((p) => !p.fit).map((p) => t('regs.stairs.why.' + p.reason, { stair: p.stair.name, n: p.risers }));
    const same = plan.filter((p) => p.fit && !p.fit.changed).length;
    let done = [];
    busy = true; parts.fit.disabled = true;
    try {
      if (todo.length) {
        await api.model.write(t('regs.stairs.undo'), (w) => {
          for (const p of todo) {
            try { pinGuardGuid(w, p.stair.guid); } catch (e) { failed.push(t('regs.stairs.why.pinned', { stair: p.stair.name })); continue; }
            changeStairIn(w, p.stair.guid, { riserMax: p.fit.riserMax, tread: p.fit.going, ...(p.fit.width ? { width: p.fit.width, start: p.fit.start } : {}) });
            done.push(p.stair.guid);
          }
        });
      }
    } catch (e) {
      done = [];
      failed.push(t('regs.stairs.why.error', { why: e?.message || String(e) }));
    } finally { busy = false; }
    paint();
    // the refitted stairs have new steps: pick them again, with the rest of what was picked
    const after = data ? data.stairs.filter((s) => sel.some((x) => x.guid === s.guid)) : [];
    if (after.length) select(after);
    const table = data ? stairTable(data, judged()) : null;
    const still = (table?.rows || []).filter((r) => r.fails && sel.some((x) => x.guid === r.stair.guid && !plan.some((p) => p.stair.guid === x.guid && !p.fit)))
      .map((r) => t('regs.stairs.still', { stair: r.stair.name, list: table.cols.filter((c) => r.cells[c].mark === 'fails').map((c) => t('regs.stairs.col.' + c)).join(', ') }));
    const line = [t(done.length === 1 ? 'regs.stairs.refit1' : 'regs.stairs.refit', { n: done.length })];
    if (same) line.push(t(same === 1 ? 'regs.stairs.same1' : 'regs.stairs.same', { n: same }));
    if (failed.length) line.push(t('regs.stairs.couldnot', { n: failed.length, why: failed.join('; ') }));
    say(line.join(', ') + '.' + (still.length ? ' ' + still.join(' ') : ''));
  }

  function build() {
    const style = h('style', { 'data-addon-style': 'regs-stairs' }, CSS);
    document.head.append(style);
    const pack = h('p', { 'data-stairs-pack': true });
    const head = h('thead'), body = h('tbody');
    const failing = h('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-stairs-failing': true }, t('regs.stairs.failing'));
    const fitBtn = h('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-stairs-fit': true }, t('regs.stairs.fit'));
    const status = h('p', { role: 'status', 'data-stairs-status': true });
    const spiral = h('p', { class: 'rg-stairs-note', 'data-stairs-spiralnote': true, hidden: true }, t('regs.stairs.spiralnote'));
    const close = h('button', { type: 'button', class: 'rg-stairs-x', 'aria-label': t('regs.stairs.close'), 'data-stairs-close': true }, h('i', { class: 'bi bi-x-lg', 'aria-hidden': 'true' }));
    box = h('dialog', { class: 'rg-stairs', 'aria-label': t('regs.stairs.title'), 'data-stairs-check': true },
      h('div', { class: 'rg-stairs-head dlg-head-cc' }, h('h2', {}, t('regs.stairs.title')), close), pack,
      h('div', { class: 'rg-stairs-scroll' }, h('table', {}, head, body)), spiral,
      h('div', { class: 'rg-stairs-acts' }, failing, fitBtn, h('span', { class: 'rg-stairs-note' }, t('regs.stairs.fitnote'))), status,
      h('p', { class: 'rg-stairs-note' }, t('regs.stairs.guide')));
    parts = { pack, head, body, failing, fit: fitBtn, status, spiral, style };
    close.addEventListener('click', () => box.close());
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); box.close(); } });
    failing.addEventListener('click', () => {
      const list = stairTable(data, judged()).failing;
      select(list, { zoom: true });
      say(list.length ? t(list.length === 1 ? 'regs.stairs.selected1' : 'regs.stairs.selected', { n: list.length }) : t('regs.stairs.nofail'));
    });
    fitBtn.addEventListener('click', () => fit());
    document.body.append(box);
  }

  const open = () => {
    if (!box) build();
    if (!box.open) { say(''); box.show(); }   // not modal: the model stays workable beside the list
    paint();
  };
  api.model.onChange(later);
  const units = () => later();
  window.addEventListener('bimcraft-units', units);
  api.onDeactivate(() => { clearTimeout(timer); window.removeEventListener('bimcraft-units', units); box?.remove(); parts?.style.remove(); box = parts = data = null; });
  return {
    open,
    refresh: later,
    button: () => { const b = h('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-regs-stairs-open': true }, t('regs.stairs.check')); b.addEventListener('click', open); return b; },
  };
}
