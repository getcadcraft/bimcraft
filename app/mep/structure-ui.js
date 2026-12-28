/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/structure-ui.js — "MEP against the structure" in the Clash check (0.7 LC.9 item 4, session `mep-07`); bimcraft.js mounts it.
 *   - the clash sets ready to run on clash.js: Pipes and ducts, Walls, Slabs, Beams, Columns, Structure (all four) in both set
 *     lists, and [data-mep-clash] "Pipes and ducts × structure" picks them and runs the hard clash check;
 *   - [data-mep-gap] the gap round pipes and ducts (mm, typed; default 25) and [data-mep-soft] "Check clearances": soft clashes,
 *     an MEP part closer to the structure than its run's insulation + the gap ([data-mep-soft-row]);
 *   - [data-mep-openings] "Openings needed": where a run passes through a wall or a slab, the opening it needs (its outside size +
 *     2 × insulation + 2 × gap) and where, as a list ([data-mep-open-row]) and as CSV [data-mep-open-csv] and BCF [data-mep-open-bcf].
 *     Listing cuts nothing.
 *   - MW.1279: each row can be ticked and [data-mep-sleeve-make] makes its sleeve (a cutting solid sized by the rule table,
 *     [data-mep-rules]); [data-mep-sleeve-like] does every crossing of the same system and size. A row says Sleeve made, Run moved
 *     (make again), Run deleted (remove), or Not cut for beams and columns.
 * ctx = { t, el, viewer(), models(), host() (the open model's federation entry), editor(), keyBase(), entryOf(key), nameOfKey(key),
 *         show(keys), status(text, isError), download(name, data, type), rerender(), fileName(), apply(op, label) → Promise }
 */
import { SETS, setKeys, clearances, openings, openingsCsv, openingTopics, DEFAULT_GAP, DEFAULT_RULE, sizeByRule, readSleeveRules, saveSleeveRules } from './structure.js';
import { readRuns, systemLabel, PIPE_SYSTEMS, DUCT_SYSTEMS, runWordKey } from '../mep-model.js';
import { readSleeves, addSleeves, removeSleeves } from '../sleeves-model.js';   // MW.1279
import { candidatesOf } from '../cutters-model.js';
import { elementsOf } from '../clash.js';
import { ModelWriter } from '../model-write.js';
import { sectionOf } from '../mep-model.js';
import { getDisplayUnits, lenMark } from '../model-units.js';   // GH.3-A: the gap in the display unit
import { writeBcf, newGuid } from '../bcf.js';

const SET_ORDER = ['mep', 'walls', 'slabs', 'beams', 'columns', 'structure'];

export function mountStructure(ctx) {
  const t = ctx.t, el = ctx.el;
  const S = { gap: String(DEFAULT_GAP), soft: null, open: null, msg: '', ticks: new Set(), rules: null, rulesOpen: false, stamp: '' };
  const stamp = () => { const ed = ctx.editor(); return ed ? ed.serial + ':' + ed.changes.length + ':' + ed.undone.length : ''; };
  const keysOf = (set) => { const out = []; for (const m of ctx.models()) out.push(...setKeys(m.model.classOf, set, m.model.keyBase)); return out; };
  /** The sets for the two lists (only those the open models have). */
  function sources() {
    const out = [];
    for (const k of SET_ORDER) { const ks = keysOf(k); if (ks.length) out.push({ value: 'mep:' + k, label: t('mep.st.set.' + k, { n: ks.length }), keys: () => keysOf(k) }); }
    return out;
  }
  const mats = () => { const m = new Map(), v = ctx.viewer(); for (const L of v.layers.values()) for (const bt of L.batches) m.set(bt, L.group.matrix.elements); return m; };
  const elems = (keys) => { const M = mats(), v = ctx.viewer(); return elementsOf(v.batches, keys, (bt) => M.get(bt)); };
  const gapMm = () => { const g = Number(String(S.gap).trim().replace(',', '.')); return Number.isFinite(g) && g >= 0 && g <= 1000 ? g : null; };
  /** The open model's runs and how to bring their plan points into the viewer's frame. */
  function frame() {
    const ent = ctx.host(), ed = ctx.editor();
    if (!ent || !ed) return null;
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    const C = ent.ifc.api.GetCoordinationMatrix(ent.model.modelID), Lm = ctx.viewer().modelMatrix(ent.mi), base = ent.model.keyBase || 0;
    const SW = new Map();
    const sw = (st) => { if (!SW.has(st)) SW.set(st, w.storeyWorld(st)); return SW.get(st); };
    const ap = (M, v) => [M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14]];
    const worldMm = (st, p) => ap(sw(st), p);
    const toViewer = (st, p) => { const q = worldMm(st, p).map((x) => x / 1000); return ap(Lm || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], ap(C, [q[0], q[2], -q[1]])); };
    return { w, runs: readRuns(w), toViewer, worldMm, base, ent };
  }

  function soft() {
    const g = gapMm(), F = frame();
    if (g === null) { ctx.status(t('mep.st.err.gap'), true); return; }
    if (!F) return;
    const mepKeys = keysOf('mep'), stKeys = keysOf('structure');
    if (!mepKeys.length || !stKeys.length) { ctx.status(t('mep.st.empty'), true); return; }
    const ins = new Map();
    for (const r of F.runs) for (const id of r.parts) ins.set(F.base + id, r.insulation || 0);
    // a run through a wall is an opening, not a clearance
    const through = new Set(openingRows(F, g).map((o) => o.part + ':' + o.element));
    const res = clearances({ mep: elems(mepKeys), structure: elems(stKeys), gapMm: g, insulationOf: (k) => ins.get(k) || 0, skip: (a, b) => through.has(a + ':' + b) });
    S.soft = res; S.open = null;
    S.msg = t('mep.st.soft.found', { n: res.length });
    ctx.status(S.msg);
    ctx.rerender();
  }
  function openingRows(F, g, members = false) {
    const st = elems(keysOf('structure'));
    const cls = new Map();
    for (const m of ctx.models()) for (const [id, c] of m.model.classOf) cls.set(m.model.keyBase + id, c);
    for (const e of st) e.cls = cls.get(e.key);
    return openings({ runs: F.runs, structure: st, toViewer: F.toViewer, keyOf: (id) => F.base + id, gapMm: g, members });
  }
  /** The list: every crossing that has no sleeve, and every sleeve (its hole hides the crossing from the run), numbered. */
  function listRows(F, g) {
    const sleeves = readSleeves(F.w), rules = readSleeveRules(F.w);
    const cands = new Map(candidatesOf(F.w).filter((c) => c.kind !== 'mass' && !c.curved).map((c) => [c.id, c]));
    const ownId = new Map([...cands.values()].map((c) => [c.own, c.id]));
    const runs = new Map(F.runs.map((r) => [r.guid, r]));
    const out = [];
    for (const s of sleeves) {
      const run = runs.get(s.run), hostId = ownId.get(s.host);
      const sec = run ? sectionOf(run) : null;
      out.push({ sleeve: s, state: s.state || (s.failed.length || !s.openings ? 'failed' : 'made'), run: s.run, kind: run?.kind || 'pipe', system: run?.system || s.system, sizeLabel: sec?.label || s.sizeLabel,
        shape: s.shape === 'cylinder' ? 'round' : 'rect', w: s.shape === 'cylinder' ? s.diameter : s.width, h: s.shape === 'cylinder' ? s.diameter : s.depth, insulation: run?.insulation || 0, gap: g,
        hostId, element: hostId === undefined ? null : F.base + hostId, part: run ? F.base + run.parts[0] : null, storey: run?.storey ?? null, at: s.at, through: 0 });
    }
    for (const r of openingRows(F, g, true)) {
      const hostId = r.element - F.base;
      // a sleeve flagged "moved" keeps its own row; the run's new crossing is listed beside it
      if (out.some((x) => x.sleeve && !x.sleeve.state && x.run === r.run && x.hostId === hostId && Math.hypot(x.at[0] - r.at[0], x.at[1] - r.at[1], x.at[2] - r.at[2]) < Math.max(x.w, x.h))) continue;
      const cut = !r.member && cands.has(hostId) && ctx.entryOf(r.element) === ctx.host();
      out.push({ ...r, hostId, state: r.member ? 'member' : cut ? '' : 'nocut', ruled: r.member ? null : sizeByRule(r, rules) });
    }
    const id = (r) => (r.sleeve ? r.sleeve.guid : r.run + '|' + r.element + '|' + Math.round(r.s));
    return out.map((r, i) => ({ ...r, rowId: id(r), n: i + 1, world: r.storey === null ? [0, 0, 0] : F.worldMm(r.storey, r.at) }));
  }
  function refresh() {
    const g = gapMm(), F = frame();
    if (g === null || !F) return;
    S.open = listRows(F, g);
    S.stamp = stamp();
    const live = new Set(S.open.filter((r) => !r.state).map((r) => r.rowId));
    for (const k of S.ticks) if (!live.has(k)) S.ticks.delete(k);
  }
  async function change(op, label, done) {
    try {
      const r = await ctx.apply(op, label);
      S.ticks.clear(); refresh();
      S.msg = done(r); ctx.status(S.msg); ctx.rerender();
    } catch (e) { ctx.status(e.key ? t(e.key) : String(e.message || e), true); }
  }
  const make = (rows, drop = []) => {
    if (!rows.length && !drop.length) { ctx.status(t('mep.st.sl.err.tick'), true); return; }
    change(addSleeves(rows, { drop }), t('mep.st.sl.label'), (r) => t('mep.st.sl.done', { made: r.added, changed: r.changed }));
  };
  /** The sleeve stayed behind: it goes, and the run's crossings are sleeved again. */
  const again = (row) => make(S.open.filter((r) => !r.sleeve && !r.state && r.run === row.run), [row.sleeve.guid]);
  const remove = (row) => change(removeSleeves([row.sleeve.guid]), t('mep.st.sl.remove'), () => t('mep.st.sl.removed'));
  function opens() {
    const g = gapMm(), F = frame();
    if (g === null) { ctx.status(t('mep.st.err.gap'), true); return; }
    if (!F) return;
    if (!F.runs.length) { ctx.status(t('mep.st.noruns'), true); return; }
    refresh();
    S.soft = null;
    S.msg = t('mep.st.sl.found', { n: S.open.length, made: S.open.filter((r) => r.sleeve).length });
    ctx.status(S.msg);
    ctx.rerender();
  }
  const levelName = (st) => { try { const l = ctx.editor().api.GetLine(ctx.editor().mid, st, false); return l?.Name?.value || ''; } catch (e) { return ''; } };
  const sizeText = (r) => (r.shape === 'round' ? 'Ø' + Math.round(r.w) : Math.round(r.w) + ' × ' + Math.round(r.h));   // i18n-ignore: size marks (mm)
  const guidOf = (k) => { const e = ctx.entryOf(k); if (!e) return null; try { return e.ifc.api.GetLine(e.model.modelID, k - e.model.keyBase, false)?.GlobalId?.value || null; } catch (x) { return null; } };
  function csv() {
    const head = [t('mep.st.c.n'), t('mep.st.c.run'), t('mep.system'), t('mep.size'), t('mep.insulation'), t('mep.st.c.opening'), t('mep.st.c.through'), t('mep.st.c.guid'), t('mep.st.c.level'), 'X', 'Y', 'Z', t('mep.st.c.length')];   // i18n-ignore: axis letters
    const r1 = (v) => Math.round(v);
    const data = openingsCsv(listed(), head, (r) => [r.n, t(runWordKey(r)), systemLabel(r.kind, r.system), r.sizeLabel, r1(r.insulation), sizeText(r), ctx.nameOfKey(r.element), guidOf(r.element) || '', levelName(r.storey), r1(r.at[0]), r1(r.at[1]), r1(r.at[2]), r1(r.through)]);
    ctx.download(base() + '-openings.csv', data, 'text/csv');
  }
  async function bcf() {
    const now = new Date().toISOString();
    const topics = openingTopics(listed(), {
      title: (r) => t('mep.st.bcf.title', { n: r.n, size: sizeText(r), what: ctx.nameOfKey(r.element) }),
      description: (r) => t('mep.st.bcf.desc', { run: t(runWordKey(r)) + ' ' + r.sizeLabel + ' ' + systemLabel(r.kind, r.system), size: sizeText(r), ins: Math.round(r.insulation), gap: Math.round(r.gap), level: levelName(r.storey), x: Math.round(r.at[0]), y: Math.round(r.at[1]), z: Math.round(r.at[2]) }),
      author: ctx.author?.() || 'BimCraft', now, guidOf, worldOf: (r) => r.world.map((x) => x / 1000), newGuid,   // i18n-ignore: author fallback written into the file
    });
    const bytes = await writeBcf({ topics, file: { name: ctx.fileName() } });
    ctx.download(base() + '-openings.bcf', bytes, 'application/octet-stream');
  }
  /** What goes to CSV and BCF: the openings and sleeves (not the members, not a sleeve whose run or wall is gone). */
  const listed = () => S.open.filter((r) => r.state !== 'member' && r.part !== null && r.element !== null);

  function rulesNode() {
    const F = frame();
    if (S.rules === null) { const saved = F ? readSleeveRules(F.w) : []; S.rules = (saved.length ? saved : [DEFAULT_RULE]).map((r) => ({ system: r.system, from: r.from ? String(r.from) : '', to: r.to === null ? '' : String(r.to), clearance: String(r.clearance), round: String(r.round) })); }
    const systems = [['any', t('mep.st.rule.any')], ...Object.keys(PIPE_SYSTEMS).map((k) => ['pipe:' + k, t('mep.run.pipe') + ': ' + systemLabel('pipe', k)]), ...Object.keys(DUCT_SYSTEMS).map((k) => ['duct:' + k, t('mep.run.duct') + ': ' + systemLabel('duct', k)])];
    const cell = (i, k, label) => {
      const x = el('input', { type: 'text', className: 'bc-input', inputMode: 'decimal', size: 4, value: S.rules[i][k], 'aria-label': label, 'data-mep-rule': i + '.' + k });
      x.addEventListener('input', () => { S.rules[i][k] = x.value; });
      return el('td', {}, x);
    };
    const heads = [t('mep.system'), t('mep.st.rule.from'), t('mep.st.rule.to'), t('mep.st.rule.clearance'), t('mep.st.rule.round')];
    const trs = S.rules.map((r, i) => {
      const sel = el('select', { className: 'bc-input', 'aria-label': heads[0], 'data-mep-rule': i + '.system' }, systems.map(([v, l]) => el('option', { value: v }, l)));
      sel.value = r.system;
      sel.addEventListener('change', () => { r.system = sel.value; });
      return el('tr', {}, el('td', {}, sel), cell(i, 'from', heads[1]), cell(i, 'to', heads[2]), cell(i, 'clearance', heads[3]), cell(i, 'round', heads[4]),
        el('td', {}, el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-mep-rule-del': String(i), 'aria-label': t('mep.st.rule.del'), title: t('mep.st.rule.del'), onClick: () => { S.rules.splice(i, 1); ctx.rerender(); } }, '×')));
    });
    const box = el('details', { 'data-mep-rules': '' }, el('summary', {}, t('mep.st.rule.title')),
      el('div', { style: 'overflow-x:auto' }, el('table', { className: 'bc-table' }, el('thead', {}, el('tr', {}, heads.map((h) => el('th', {}, h)), el('th', {}))), el('tbody', {}, trs))),   // i18n-ignore: CSS
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mep-rule-add': '', onClick: () => { S.rules.push({ system: 'any', from: '', to: '', clearance: String(DEFAULT_RULE.clearance), round: String(DEFAULT_RULE.round) }); ctx.rerender(); } }, t('mep.st.rule.add')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mep-rule-save': '', onClick: () => { const list = S.rules; S.rules = null; change(saveSleeveRules(list), t('mep.st.rule.save'), () => t('mep.st.rule.saved')); } }, t('mep.st.rule.save'))),
      el('p', { className: 'bc-muted' }, t('mep.st.rule.note')));
    box.open = S.rulesOpen;
    box.addEventListener('toggle', () => { S.rulesOpen = box.open; });
    return box;
  }

  const rowSize = (r) => (r.shape === 'round' ? 'Ø' + Math.round(r.w) : Math.round(r.w) + ' × ' + Math.round(r.h));   // i18n-ignore: size marks (mm)
  function rowNode(r, i) {
    const bits = [];
    if (!r.state) {
      const tick = el('input', { type: 'checkbox', 'data-mep-open-tick': String(i), 'aria-label': t('mep.st.sl.tick', { n: r.n }) });
      tick.checked = S.ticks.has(r.rowId);
      tick.addEventListener('change', () => { if (tick.checked) S.ticks.add(r.rowId); else S.ticks.delete(r.rowId); });
      bits.push(tick);
    }
    const what = r.element === null ? t('mep.st.sl.gone') : ctx.nameOfKey(r.element);
    const note = r.state === 'member' ? t('mep.st.sl.member') : r.state === 'made' ? t('mep.st.sl.made') : r.state === 'moved' ? t('mep.st.sl.moved') : r.state === 'norun' ? t('mep.st.sl.norun')
      : r.state === 'nohost' ? t('mep.st.sl.nohost') : r.state === 'failed' ? t('mep.st.sl.failed') : r.state === 'nocut' ? t('mep.st.sl.nocut') : t('mep.st.sl.size', { size: rowSize({ shape: r.shape === 'round' ? 'round' : 'rect', ...r.ruled }) });
    bits.push(el('button', { type: 'button', className: 'bc-clash-row', style: 'flex:1;min-width:10rem', 'data-mep-open-row': String(i), onClick: () => ctx.show([r.part, r.element].filter((k) => k !== null)) },   // i18n-ignore: CSS
      el('span', {}, t('mep.st.open.row', { n: r.n, size: sizeText(r), what })), el('span', { className: 'n' }, (r.storey === null ? '' : levelName(r.storey) + ' · ') + note)));
    const btn = (attr, key, fn) => el('button', { type: 'button', className: 'btn-line btn-xs-cc', [attr]: String(i), onClick: fn }, t(key));
    if (!r.state) bits.push(btn('data-mep-sleeve-like', 'mep.st.sl.like', () => make(S.open.filter((x) => !x.state && x.kind === r.kind && x.system === r.system && x.sizeLabel === r.sizeLabel))));
    else if (r.state === 'moved') bits.push(btn('data-mep-sleeve-again', 'mep.st.sl.again', () => again(r)));
    else if (r.state === 'norun' || r.state === 'nohost') bits.push(btn('data-mep-sleeve-remove', 'mep.st.sl.remove', () => remove(r)));
    return el('li', { style: 'display:flex;flex-wrap:wrap;gap:.3rem;align-items:center', 'data-mep-sleeve-state': r.state || 'none' }, ...bits);   // i18n-ignore: CSS
  }
  const base = () => String(ctx.fileName() || 'model').replace(/\.[^.]+$/, '');

  /** The section under the Clash check's own rows. */
  function node(setPair) {
    if (S.open && S.stamp !== stamp()) { refresh(); S.msg = ''; }   // the model changed since the list was made (an edit, undo)
    const gap = el('input', { type: 'text', className: 'bc-input', inputMode: 'decimal', value: S.gap, size: 4, 'data-mep-gap': '' });
    gap.addEventListener('input', () => { S.gap = gap.value; });
    const kids = [
      el('h4', { className: 'bc-sub' }, t('mep.st.title')),
      el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mep-clash': '', onClick: () => setPair('mep:mep', 'mep:structure') }, t('mep.st.clash'))),
      el('label', {}, t('mep.st.gap'), gap),
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mep-soft': '', onClick: () => soft() }, t('mep.st.soft')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mep-openings': '', onClick: () => opens() }, t('mep.st.open'))),
    ];
    if (S.soft) kids.push(el('ul', { className: 'bc-clash-results', 'data-mep-soft-list': '' }, S.soft.map((c, i) => el('li', {}, el('button', { type: 'button', className: 'bc-clash-row', 'data-mep-soft-row': String(i), onClick: () => ctx.show([c.a, c.b]) },
      el('span', {}, t('clash.row', { a: ctx.nameOfKey(c.a), b: ctx.nameOfKey(c.b) })), el('span', { className: 'n' }, t('mep.st.soft.gap.u', { gap: lenMark(c.gap * 1000, getDisplayUnits()), need: lenMark(c.need * 1000, getDisplayUnits()) })))))));
    kids.splice(kids.length, 0, rulesNode());
    if (S.open) {
      kids.push(el('ul', { className: 'bc-clash-results', 'data-mep-open-list': '' }, S.open.map(rowNode)));
      if (S.open.some((r) => !r.state)) kids.push(el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mep-sleeve-make': '', onClick: () => make(S.open.filter((r) => !r.state && S.ticks.has(r.rowId))) }, t('mep.st.sl.make'))));
      if (S.open.length) kids.push(el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mep-open-csv': '', onClick: () => csv() }, t('mep.st.csv')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mep-open-bcf': '', onClick: () => bcf().catch((e) => ctx.status(String(e.message || e), true)) }, t('mep.st.bcf'))));
    }
    if (S.msg) kids.push(el('p', { className: 'bc-muted', 'data-mep-st-msg': '' }, S.msg));
    kids.push(el('p', { className: 'bc-muted' }, t('mep.st.aid.sl')));
    return el('div', { className: 'bc-clash bc-mep-struct', 'data-mep-struct': '' }, ...kids);
  }
  const api = { sources, node, soft, opens, state: S, reset() { S.soft = null; S.open = null; S.msg = ''; S.ticks.clear(); S.rules = null; }, refresh, make };
  if (typeof window !== 'undefined') window.bimcraftMepStruct = api;   // for tests
  return api;
}
