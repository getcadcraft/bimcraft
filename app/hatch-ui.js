/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hatch-ui.js — the Hatch tool (0.12 DOME.29, lane draw), through model-ui.js `extend()`: [data-mtool="hatch"]. Click where an access hatch goes in the ceiling (or floor,
 * by the "Cut in" list) of the level being worked on; options W and L (starting 22 x 30 in, ours, "not from a standard") and a pull-down ladder. The plan shows the preview in
 * the Wall tool's way (green outline while it lies wholly on a ceiling, nothing while it does not), a placed hatch is a plan symbol (rectangle and its diagonals), is picked
 * like any element, has Properties (size, ladder) and Delete removes it with its cut. The engine is hatch.js.
 */
import { HATCH_START, readHatches, hostFor, cornersOf, placeHatch, changeHatch, removeHatches } from './hatch.js';
import { hostsOf } from './slab-openings.js';
import { ModelWriter } from './model-write.js';
import { fmtLen, parseLen } from './model-units.js';

export function mountHatch(modelUi) {
  const R = { list: [], hosts: [], hover: null, o: { kind: 'ceiling', width: HATCH_START.width, length: HATCH_START.length, ladder: false } };
  let A = null;
  const t = (...a) => A.t(...a);
  const L = (mm) => fmtLen(mm, A.units());
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const level = () => A.S.data?.levels?.find((l) => l.id === A.S.level);
  function read() {
    if (!A.ed()) { R.list = []; R.hosts = []; return; }
    try { const w = W(); R.list = readHatches(w); R.hosts = R.list.length || A.S.tool === 'hatch' ? hostsOf(w) : []; } catch (e) { R.list = []; R.hosts = []; }
  }
  const bindRows = () => {
    const root = A.root, set = (sel, v) => { const i = root.querySelector(sel); if (i && document.activeElement !== i) i.value = v; };
    set('[data-hatch-host]', R.o.kind); set('[data-hatch-w]', L(R.o.width)); set('[data-hatch-l]', L(R.o.length));
    const lad = root.querySelector('[data-hatch-ladder]'); if (lad) lad.checked = !!R.o.ladder;
    if (root.querySelector('[data-mopts="hatch"]')?.dataset.hbound) return;
    const row = root.querySelector('[data-mopts="hatch"]'); if (!row) return;
    row.dataset.hbound = '1';
    row.querySelector('[data-hatch-host]')?.addEventListener('change', (e) => { R.o.kind = e.target.value === 'floor' ? 'floor' : 'ceiling'; });
    for (const [sel, key] of [['[data-hatch-w]', 'width'], ['[data-hatch-l]', 'length']]) {
      const i = row.querySelector(sel);
      i?.addEventListener('change', () => { const mm = parseLen(i.value, A.units()); if (mm >= 150 && mm <= 3000) R.o[key] = mm; else A.host.status(t('model.err.hatch.size'), true); i.value = L(R.o[key]); });
    }
    row.querySelector('[data-hatch-ladder]')?.addEventListener('change', (e) => { R.o.ladder = e.target.checked; });
  };
  const levelGuid = () => level()?.guid;
  /** The host (cached) this hatch would lie on, or null. */
  const hostAt = (p) => { const lv = level(); if (!lv) return null; try { return hostFor(null, { storey: lv.id, kind: R.o.kind, points: cornersOf(p[0], p[1], R.o.width, R.o.length, 0) }, R.hosts); } catch (e) { return null; } };
  const hint = () => { const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t('model.hint.hatch'); };
  const rectLines = (pts) => pts.map((q, i) => { const n = pts[(i + 1) % pts.length]; return [q[0], q[1], n[0], n[1]]; });
  A = modelUi.extend({
    tools: ['hatch'],
    hint: () => 'model.hint.hatch',
    typed: () => false,
    classes: /^IfcDoor$/,
    move(p) { R.hover = p; },
    click(p) {
      if (!level()) return;
      A.commit(placeHatch({ storey: levelGuid(), at: p, kind: R.o.kind, width: R.o.width, length: R.o.length, ladder: R.o.ladder }), { label: t(R.o.ladder ? 'model.hatch.ladder' : 'model.hatch'), verb: t('model.verb.placed') });   // a refusal reads as its own words (commit shows it)
    },
    toolChanged(name) { R.hover = null; if (name === 'hatch') { read(); hint(); } bindRows(); },
    refresh() { read(); bindRows(); },
    ownKeys(set, k) { for (const h of R.list) set.add(k + h.id); },
    overlay(o) {
      if (A.S.tool !== 'hatch' || !R.hover) return;
      const pts = cornersOf(R.hover[0], R.hover[1], R.o.width, R.o.length, 0), host = hostAt(R.hover);
      o.snap = { p: R.hover, kind: 'free' };
      if (host) o.walls.push(pts);
      for (const l of rectLines(pts)) o.lines.push(l);
      o.hud = { p: R.hover, text: host ? L(R.o.width) + ' x ' + L(R.o.length) : t('model.err.hatch.host') };
    },
    scene(sc) {
      const k = A.kb();
      for (const h of R.list.filter((x) => x.storey === A.S.level)) {
        const lines = rectLines(h.points), thin = [[h.points[0][0], h.points[0][1], h.points[2][0], h.points[2][1]], [h.points[1][0], h.points[1][1], h.points[3][0], h.points[3][1]]];
        sc.symbols.push({ key: k + h.id, lines, thin, dashed: [], poly: h.points, under: true });   // picked before the room and the ceiling or floor it is cut in
      }
    },
    pick(key) {
      const k = A.kb(), h = R.list.find((x) => k + x.id === key);
      return h ? { kind: 'hatch', guid: h.guid, label: t(h.ladder ? 'model.hatch.ladder' : 'model.hatch') } : null;
    },
    props(items, kit) {
      if (items.length !== 1 || items[0].kind !== 'hatch') return null;
      const h = R.list.find((x) => x.guid === items[0].guid);
      if (!h) return null;
      const run = (ch) => A.commit(changeHatch(h.guid, ch), kit.one(t('model.hatch')));
      kit.rows.push(kit.el('dt', {}, t('model.hatch.props.host')), kit.el('dd', { 'data-mp-hhost': '' }, t('model.hatch.host.' + (h.hostKind === 'floor' ? 'floor' : 'ceiling'))));
      kit.field(t('model.hatch.w'), kit.lenInput(h.width, 'data-mp-hw', (mm) => run({ width: mm }), { min: 150 }));
      kit.field(t('model.hatch.l'), kit.lenInput(h.length, 'data-mp-hl', (mm) => run({ length: mm }), { min: 150 }), kit.el('span', { className: 'bc-sub' }, ' ' + t('model.hatch.ours')));
      const box = kit.el('input', { type: 'checkbox', checked: !!h.ladder, 'data-mp-hladder': '' });
      box.addEventListener('change', () => run({ ladder: box.checked }));
      kit.field(t('model.hatch.ladder.opt'), kit.el('label', {}, box, ' ' + t('model.hatch.ladder.opt')));
      let v4 = true; try { v4 = !!W().v4; } catch (e) { v4 = true; }
      kit.rows.push(kit.el('dt', {}, t('model.hatch.props.ifc')), kit.el('dd', { 'data-mp-hifc': '' }, t(v4 ? 'model.hatch.props.ifc.v4' : 'model.hatch.props.ifc.v23')));
      return { title: t('model.hatch') };
    },
    remove(items) { const g = items.filter((x) => x.kind === 'hatch').map((x) => x.guid); return g.length ? removeHatches(g) : null; },
  });
  if (typeof window !== 'undefined') window.bimcraftHatch = { state: R };   // for tests
  return A;
}
