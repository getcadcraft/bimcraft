/* SPDX-License-Identifier: Apache-2.0 */
/**
 * unrolled-ui.js — Unrolled elevations (MW.762): the project browser's group, the dialog, the plan tool that draws a path, and the
 * view itself in the elevation editor (elev-edit-ui.js plug-in; the drawing and the rules: unrolled-model.js).
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { readColumns } from './model-columns.js';
import { fmtLen, parseLen, isMetric } from './model-units.js';
import { readLimits } from './model-site-limits.js';   // MW.577
import { bulgeThrough, arcPoints } from './model-arcs.js';
import { readBeams } from './model-beams.js';   // MW.870
import { cutInput } from './unrolled-cut.js';
import { readUnrolled, saveUnrolled, deleteUnrolled, unrolled, unrolledUnits, chainRun, isUnrolledKey, SPACING_METRIC, SPACING_IMPERIAL, DEPTH_DEFAULT } from './unrolled-model.js';
import { unitFmt } from './object-units.js';   // 0.13 MU.3: units per object

const TOOL = 'unpath';
const NS = 'http://www.w3.org/2000/svg';
const S = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v)); return n; };

export function mountUnrolled(modelUi) {
  let A = null, K = null;
  const P = { spec: null, pts: [], at: null, arc: false, mid: null, bar: null };   // the path being drawn
  const t = (...a) => A.t(...a);
  const W = () => { const ed = A.ed(); return ed ? new ModelWriter(ed.W, ed.api, ed.mid) : null; };
  const L = (mm) => fmtLen(mm, A.units());
  const icon = (c) => el('i', { className: 'bi ' + c, 'aria-hidden': 'true' });
  const list = () => { try { const w = W(); return w ? readUnrolled(w) : []; } catch (e) { console.error(e); return []; } };
  const viewOf = (key) => list().find((v) => 'unrolled:' + v.id === key) || null;
  const nameOf = (v) => v?.name || t('model.un.name');
  const columns = () => { try { return readColumns(W()); } catch (e) { return []; } };
  // MW.870: a cut view reads the model's shapes; an error there is logged and the walls still draw
  const cutOf = (v) => { if (!v.cut) return null; try { return cutInput(W()); } catch (e) { console.error(e); return null; } };
  const geometry = (v, snap) => unrolled(v, snap, { columns: columns(), units: A.units(), cut: cutOf(v) });
  const pickedBeam = () => { try { const keys = new Set(A.selectedKeys()), w = W(); return w && keys.size ? readBeams(w).find((b) => keys.has(A.kb() + b.id)) || null : null; } catch (e) { console.error(e); return null; } };
  const selectedWalls = () => { const keys = new Set(A.selectedKeys()); return (A.S.data?.walls || []).filter((w) => keys.has(A.kb() + w.id)); };

  function commit(op, label, verb) {
    let why = null;
    A.commit(op, { label, verb: verb || t('model.verb.changed'), onError: (e, w) => { why = w; } });
    if (why) A.host.status(why, true);
    return !why;
  }
  /** Save a view and open it. */
  function keep(spec, open = true) {
    const before = new Set(list().map((v) => v.id));
    if (!commit(saveUnrolled(spec), spec.name || t('model.un.name'), spec.id ? t('model.verb.changed') : t('model.un.made'))) return;
    const made = spec.id || list().find((v) => !before.has(v.id))?.id;
    window.bimcraftViews?.state?.open?.add('unrolled');
    window.bimcraftViews?.api?.render?.();
    if (open && made) window.bimcraftElevEdit?.open('unrolled:' + made);
  }

  // ---------------------------------------------------------------------------------------------------------------- dialog
  function dialog(view = null) {
    if (!A.ed()) { A.host.status(t('model.needs.ifc'), true); return; }
    if (!A.S.data) A.prepareWorkspace();
    const picked = selectedWalls(), beam = pickedBeam(), units = A.units();
    const field = (label, input) => el('label', { className: 'bc-dlg-field' }, el('span', {}, label), input);
    const name = el('input', { type: 'text', className: 'bc-input field-cc', 'data-un-name': '', maxLength: 60, value: view?.name || t('model.un.default', { n: list().length + 1 }) });
    const sources = [
      ...(view ? [['keep', t(view.beam ? 'model.un.src.keepbeam' : view.walls ? 'model.un.src.keepwalls' : 'model.un.src.keeppath')]] : []),
      ...(picked.length ? [['walls', t('model.un.src.walls', { n: picked.length })]] : []),
      ...(beam ? [['beam', t('model.un.src.beam')]] : []),
      ['draw', t('model.un.src.draw')],
    ];
    const source = el('select', { className: 'select-cc', 'data-un-source': '' }, ...sources.map(([v, s]) => el('option', { value: v }, s)));
    const side = el('select', { className: 'select-cc', 'data-un-side': '' }, el('option', { value: 'right' }, t('model.un.side.right')), el('option', { value: 'left' }, t('model.un.side.left')));
    side.value = view?.side || 'right';
    const rev = el('input', { type: 'checkbox', 'data-un-reverse': '' });
    rev.checked = !!view?.reverse;
    // MW.870: cut along the middle. A beam as the path is always cut.
    const cutBox = el('input', { type: 'checkbox', 'data-un-cut': '' });
    cutBox.checked = !!view?.cut;
    const cutNote = el('p', { className: 'bc-muted', 'data-un-cutnote': '' }, t('model.un.cut.note'));
    const isBeam = () => source.value === 'beam' || (source.value === 'keep' && !!view?.beam);
    const syncCut = () => { if (isBeam()) cutBox.checked = true; cutBox.disabled = isBeam(); cutNote.hidden = !cutBox.checked; };
    source.addEventListener('change', syncCut); cutBox.addEventListener('change', syncCut);
    syncCut();
    // MW.577: offered when the site has a flood record
    const flood = el('input', { type: 'checkbox', 'data-un-flood': '' });
    flood.checked = view?.flood !== false;
    let hasFlood = false; try { const w = W(); hasFlood = !!w && readLimits(w).floods.length > 0; } catch (e) { hasFlood = false; }
    const spacing = el('input', { type: 'text', className: 'bc-input field-cc bc-num', 'data-un-spacing': '', size: 10, value: L(view?.spacing || (isMetric(units) ? SPACING_METRIC : SPACING_IMPERIAL)) });
    const depth = el('input', { type: 'text', className: 'bc-input field-cc bc-num', 'data-un-depth': '', size: 10, value: L(view?.depth ?? DEPTH_DEFAULT) });
    const err = el('p', { className: 'bc-muted', role: 'alert', 'data-un-error': '' }, picked.length || view ? '' : t('model.un.hintselect'));
    const ok = el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', 'data-un-ok': '' }, t(view ? 'model.un.save' : 'model.un.create'));
    const form = el('form', {}, el('h2', { className: 'bc-h' }, t(view ? 'model.un.edit' : 'model.un.new')),
      field(t('model.un.viewname'), name), field(t('model.un.path'), source),
      el('label', { className: 'bc-dlg-field' }, el('span', {}, t('model.un.cut')), cutBox), cutNote, field(t('model.un.side'), side),
      el('label', { className: 'bc-dlg-field' }, el('span', {}, t('model.un.reverse')), rev), ...(hasFlood ? [el('label', { className: 'bc-dlg-field' }, el('span', {}, t('proj.floodline')), flood)] : []), field(t('model.un.spacing'), spacing), field(t('model.un.depth'), depth),
      el('p', { className: 'bc-muted' }, t('model.un.lede')), err,
      el('p', { className: 'bc-lib-actions' }, ok, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-un-cancel': '', onClick: () => dlg.close() }, t('model.gp.cancel'))));
    const dlg = el('dialog', { className: 'bc-dialog', 'data-un-dialog': '' }, form);
    dlg.addEventListener('close', () => dlg.remove());
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const sp = parseLen(spacing.value, units), dp = parseLen(depth.value, units);
      if (!(sp >= 100) || !(dp >= 0)) { err.textContent = t('model.un.err.numbers', { min: L(100) }); return; }
      const spec = { ...(view || {}), name: name.value, side: side.value, reverse: rev.checked, spacing: sp, depth: dp, flood: flood.checked, cut: cutBox.checked };
      if (source.value === 'walls' || source.value === 'draw') delete spec.beam;
      if (source.value === 'beam') { delete spec.walls; spec.beam = beam.guid; spec.pts = [[beam.a[0], beam.a[1], beam.bulge || 0], [beam.b[0], beam.b[1], 0]]; spec.level = A.S.data.levels.find((l) => l.id === beam.storey)?.guid || ''; }
      if (source.value === 'walls') {
        const run = chainRun(picked);
        if (!run) { err.textContent = t('model.err.un.run'); return; }
        delete spec.pts; spec.walls = run.map((r) => r.wall.guid); spec.level = '';
      }
      dlg.close();
      if (source.value === 'draw') startDraw(spec);
      else keep(spec);
    });
    A.root.append(dlg); dlg.showModal();
  }
  function askDelete(v) {
    const dlg = el('dialog', { className: 'bc-dialog', 'data-un-delete': '' }, el('form', { method: 'dialog' }, el('h2', { className: 'bc-h' }, t('model.un.delete')), el('p', {}, t('model.un.delete.ask', { name: nameOf(v) })),
      el('p', { className: 'bc-lib-actions' }, el('button', { type: 'submit', className: 'btn-line btn-danger btn-sm-cc', value: 'ok', 'data-un-delok': '' }, t('model.un.delete')), el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: '' }, t('model.gp.cancel')))));
    dlg.addEventListener('close', () => {
      const yes = dlg.returnValue === 'ok'; dlg.remove();
      if (!yes) return;
      if (window.bimcraftElevEdit?.state.key === 'unrolled:' + v.id) window.bimcraftElevEdit.close();
      if (commit(deleteUnrolled(v.id), nameOf(v), t('model.verb.deleted'))) window.bimcraftViews?.api?.render?.();
    });
    A.root.append(dlg); dlg.showModal();
  }

  // ------------------------------------------------------------------------------------------------------------- draw a path
  function startDraw(spec) {
    window.bimcraftElevEdit?.close();
    modelUi.show(true);
    if (!A.S.on) { A.host.status(t('model.needs.ifc'), true); return; }
    A.setTool(TOOL);
    Object.assign(P, { spec, pts: [], at: null, arc: false, mid: null });
    const arc = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-un-arc': '', 'aria-pressed': 'false', onClick: () => toggleArc() }, icon('bi-bezier2'), ' ' + t('model.un.arc'));
    P.bar = el('div', { className: 'bc-un-bar', 'data-un-bar': '', style: 'position:absolute;left:50%;transform:translateX(-50%);bottom:3.5rem;z-index:6;display:flex;gap:.4rem' }, arc,
      el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-un-finish': '', onClick: () => finish() }, icon('bi-check2'), ' ' + t('model.un.finish')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-un-stop': '', onClick: () => A.setTool('select') }, t('model.gp.cancel')));
    A.root.querySelector('[data-plan-wrap]')?.append(P.bar);
    say();
  }
  function say() {
    const h = A.root.querySelector('[data-model-hint]');
    if (h && A.S.tool === TOOL) h.textContent = t(!P.pts.length ? 'model.un.hint.first' : P.arc ? (P.mid ? 'model.un.hint.arcend' : 'model.un.hint.arcmid') : 'model.un.hint.next');
  }
  function toggleArc() { P.arc = !P.arc && P.pts.length > 0; P.mid = null; P.bar?.querySelector('[data-un-arc]')?.setAttribute('aria-pressed', String(P.arc)); say(); }
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= Math.max(5, A.pv().pxToMm(6));
  function addPoint(p) {
    const last = P.pts[P.pts.length - 1];
    if (last && near(last, p)) return;
    if (P.arc && last) {
      if (!P.mid) { P.mid = [p[0], p[1]]; say(); A.drawOverlay(); return; }
      last[2] = bulgeThrough(last, P.mid, p);
      P.mid = null;
    }
    P.pts.push([p[0], p[1], 0]);
    say(); A.drawOverlay();
  }
  function finish() {
    if (P.pts.length < 2) { A.host.status(t('model.err.un.path'), true); return; }
    const spec = { ...P.spec, pts: P.pts.map((q) => q.slice()), level: A.S.data?.levels.find((l) => l.id === A.S.level)?.guid || '' };
    delete spec.walls;
    A.setTool('select');
    keep(spec);
  }
  function overlay(o) {
    if (A.S.tool !== TOOL || !P.pts.length) return;
    const seg = (a, b) => o.dashed.push([a[0], a[1], b[0], b[1]]);
    const run = (a, b, bulge) => { const q = [a, ...arcPoints(a, b, bulge), b]; for (let i = 0; i + 1 < q.length; i++) seg(q[i], q[i + 1]); };
    for (let i = 0; i + 1 < P.pts.length; i++) run(P.pts[i], P.pts[i + 1], P.pts[i][2]);
    const last = P.pts[P.pts.length - 1];
    if (P.at) { if (P.mid) run(last, P.at, bulgeThrough(last, P.mid, P.at)); else seg(last, P.at); o.hud = { p: P.at, text: L(Math.hypot(P.at[0] - last[0], P.at[1] - last[1])) }; }
  }

  // ------------------------------------------------------------------------------------------------- the view (elevation editor)
  function frame(key, snap) {
    if (!isUnrolledKey(key)) return null;
    const v = viewOf(key);
    if (!v) return null;
    const U = geometry(v, snap);
    return { kind: 'unrolled', key, view: v, U, dir: [0, 0], right: [0, 0], o: [0, 0], base: 0, storey: null, items: () => ({ walls: U.walls, openings: U.openings, levels: U.levels, slabs: [], beams: [], columns: [], stairs: [] }) };
  }
  const here = () => (K?.R.F?.kind === 'unrolled' ? K.R.F : null);
  function draw({ g, fs, Y }) {
    const F = here();
    if (!F) return;
    const U = F.U, ln = S('g', { 'data-un-drawing': '', 'data-un-length': U.length, 'pointer-events': 'none' });
    for (const c of U.cuts || []) ln.append(cutShape(c, Y));   // MW.870
    if (U.lines.length) ln.append(S('path', { class: 'ev-ln', d: U.lines.map((l) => 'M' + l[0].toFixed(2) + ' ' + Y(l[1]).toFixed(2) + 'L' + l[2].toFixed(2) + ' ' + Y(l[3]).toFixed(2)).join('') }));
    for (const m of U.stations) {
      if (!m.text) continue;
      const y = Y(U.stationY - 260);
      const tx = S('text', { 'data-un-station': m.text, x: m.x, y, 'font-size': fs * 0.85, 'text-anchor': 'end', 'dominant-baseline': 'central', transform: 'rotate(-90 ' + m.x + ' ' + y + ')', 'font-weight': m.main ? '700' : '400' });
      tx.textContent = m.text;
      ln.append(tx);
    }
    for (const o of U.openings) {
      if (!o.mark) continue;
      const tx = S('text', { 'data-un-tag': o.mark, x: (o.x0 + o.x1) / 2, y: Y((o.y0 + o.y1) / 2), 'font-size': fs, 'text-anchor': 'middle', 'dominant-baseline': 'central' });
      tx.textContent = o.mark;
      ln.append(tx);
    }
    g.append(ln);
    queueMicrotask(tidy);   // after the editor and the other plug-ins have set up their bars
    const h2 = K.R.dlg?.querySelector('#bc-ev-h');
    const F2 = unitFmt(unrolledUnits(F.view, A.S.data?.ownUnits?.byGuid), A.units(), L);   // MU.3: the picked walls' own units
    if (h2) h2.textContent = t('model.un.title', { name: nameOf(F.view), length: U.ok ? F2(U.length) : '—' });
  }
  /** MW.870: one element's cut: paper under it, each material's fill and hatch, the outline. */
  function cutShape(c, Y) {
    const pt = (p) => p[0].toFixed(2) + ' ' + Y(p[1]).toFixed(2), poly = (list) => list.map((p) => 'M' + p.map(pt).join('L') + 'Z').join('');
    const node = S('g', { 'data-un-cut': c.cls, 'data-un-cutkey': c.guid });
    node.append(S('path', { fill: '#ffffff', 'fill-rule': 'evenodd', stroke: 'none', d: poly(c.loops) }));
    for (const l of c.layers) {
      if (l.fill !== 'none') node.append(S('path', { fill: l.color, 'fill-rule': 'evenodd', stroke: 'none', 'data-un-fill': l.materialId || '', d: poly(l.outline) }));
      let d = '';
      for (let i = 0; i + 3 < l.hatch.length; i += 4) d += 'M' + pt([l.hatch[i], l.hatch[i + 1]]) + 'L' + pt([l.hatch[i + 2], l.hatch[i + 3]]);
      if (d) node.append(S('path', { 'data-un-hatch': '', stroke: l.fillColor, fill: 'none', 'stroke-width': 0.6, 'vector-effect': 'non-scaling-stroke', d }));
    }
    node.append(S('path', { fill: 'none', stroke: '#111111', 'stroke-width': 1.6, 'vector-effect': 'non-scaling-stroke', 'data-un-outline': '', d: poly(c.loops) }));
    return node;
  }
  /** Only what works on an unrolled view stays in its bar: select, note, dimension, delete and back (the wall tools edit a plane, which this is not). */
  function tidy() {
    const d = K?.R.dlg;
    if (!d || !here()) return;
    const [bar, ...rest] = d.querySelectorAll(':scope > .bc-ev-bar');
    for (const n of bar?.children || []) if (!n.matches('[data-ev-tool="select"], [data-ev-tool="note"], [data-ev-tool="dim"], [data-ev-delete], [data-ev-close]')) n.hidden = true;
    for (let n = d.querySelector(':scope > .bc-ev-hintrow')?.nextElementSibling; n && !n.matches('.bc-ev-stage'); n = n.nextElementSibling) n.hidden = true;
  }
  function bounds(b) {
    const F = here();
    if (!F) return;
    const u = F.U.bounds, text = Math.max(1200, F.U.length / 14);
    b.x0 = u.x0 - 500; b.x1 = u.x1 + 500; b.y0 = Math.min(u.y0, F.U.stationY - text); b.y1 = u.y1 + 500;
  }
  /** Select picks a wall, door, window or level to read it; nothing is dragged in this view (it is changed in the plan). */
  function down(p, e) {
    if (!here() || K.R.tool !== 'select') return false;
    const q = (a) => e.target.closest?.('[' + a + ']')?.getAttribute(a);
    if (q('data-ev-dim') || q('data-ev-note')) return false;
    const op = q('data-ev-opening'), wall = q('data-ev-wall'), lv = q('data-ev-level');
    if (!op && !wall && !lv) return false;
    K.R.sel = op ? { opening: op } : wall ? { wall } : null;
    K.draw();
    return true;
  }
  const evHint = (tool) => (here() && tool === 'select' ? t(here().U.ok ? 'model.un.hint.view' : 'model.un.gone') : null);

  // ------------------------------------------------------------------------------------------------------------------ mount
  const EV = window.bimcraftElevEdit;
  if (EV?.plug) K = EV.plug({ frame, name: (key) => (isUnrolledKey(key) ? nameOf(viewOf(key)) : null), draw, bounds, down, hint: evHint, annotation: false });

  A = modelUi.extend({
    tools: [TOOL],
    hint: (name) => (name === TOOL ? 'model.un.hint.first' : null),
    typed: () => false,
    move(p, e) { if (A.S.tool === TOOL) P.at = A.snapAt(p, e).p.slice(0, 2); },
    click(p, e) { if (A.S.tool === TOOL) addPoint(A.snapAt(p, e).p.slice(0, 2)); },
    dbl() { if (A.S.tool === TOOL) finish(); },
    key(e, low) {
      if (A.S.tool !== TOOL) return false;
      if (e.key === 'Enter') { finish(); return true; }
      if (e.key === 'Backspace') { P.pts.pop(); P.mid = null; say(); A.drawOverlay(); return true; }
      if (low === 'a') { toggleArc(); return true; }
      return false;
    },
    overlay,
    escape() { if (A.S.tool !== TOOL) return false; A.setTool('select'); return true; },
    toolChanged(name) { if (name !== TOOL) { P.pts = []; P.mid = null; P.arc = false; P.bar?.remove(); P.bar = null; } },
    unrolledName: (id) => nameOf(list().find((v) => v.id === id)),
    browserGroups({ group, row, small, icon: ic }) {
      const btn = (v, attr, key, i, run) => el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', [attr]: v.id, title: t(key, { name: nameOf(v) }), 'aria-label': t(key, { name: nameOf(v) }), onClick: run }, ic(i));
      const rows = list().map((v) => row({ 'data-pb-unrolled': v.id, 'aria-current': A.ask('elevationKey') === 'unrolled:' + v.id ? 'true' : null }, nameOf(v), () => window.bimcraftElevEdit?.open('unrolled:' + v.id),
        btn(v, 'data-un-edit', 'model.un.settings', 'bi-sliders', () => dialog(v)),
        btn(v, 'data-un-plot', 'model.pb.plot', 'bi-printer', () => window.bimcraftViews?.api?.openSheet(null, { view: 'unrolled:' + v.id })),
        btn(v, 'data-un-del', 'model.un.deletename', 'bi-trash', () => askDelete(v))));
      return [group('unrolled', t('model.un.group'), rows.length, rows.length ? rows : [el('li', { className: 'bc-pb-tag' }, t('model.un.none'))], [small({ 'data-un-new': '' }, t('model.un.newbtn'), () => dialog(), 'bi-plus-lg')])];
    },
  });
  window.bimcraftUnrolled = { list, dialog, geometry: (id) => { const v = list().find((x) => x.id === id); return v ? geometry(v, A.S.data) : null; } };   // for tests
}
