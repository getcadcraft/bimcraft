/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drafting-ui.js — drafting lines and hatch regions on the plan (0.6 DC.117 (d), session `bim-views_PART_2`), through
 * model-ui.js extend(); mounted by views-ui.js, which says which view is shown (a floor plan, a ceiling plan or a callout).
 * Tools (the model bar's Annotate menu, ui.inc): Line [data-mtool="dline"] (two clicks a line, the next starts where it
 * ended), Polyline [dpoly] (clicks, Enter / double-click ends, a click on its first point closes it), Rectangle [drect] (two
 * corners), Hatch region [dhatch] (the outline's corners — Enter, a double-click or a click on the first corner closes it —, or
 * with "Fill a room" [data-dr-room] one click in a room fills its outline; pattern [data-dr-pattern], scale [data-dr-scale]),
 * Move [dmove] (from Properties: two points). Snaps as the Wall tool does (Shift = square), typed lengths in the Draw bar.
 * MW.236: Masking region [dmask] (corners as a hatch region; [data-dr-edge] draws its edge or not); Properties also has Send to back /
 * Bring to front [data-mp-drback / drfront] and Copy to a drafting view [data-mp-dvcopy]. In a drafting view 1 mm is long enough.
 * Each item is one undo step; Delete and Properties (pattern, scale, Move) through the plan's own selection.
 * IFC: drafting.js. Test hook: window.bimcraftDrafting = { state, api }.
 */
import { pageStep, turnPt, unturnPt, activeTurn } from './plan-turn.js';   // MW.246
import { arcPoints, arcThrough, arcFromRadius, readDrafting, addDrafting, changeDrafting, moveDrafting, removeDrafting, orderDrafting, draftingItem, PATTERNS } from './drafting.js';
import { loopAt } from './model-rooms.js';
import { ModelWriter } from './model-write.js';
import { fmtLen, parseTyped } from './model-units.js';

const TOOLS = ['dline', 'darc', 'dcircle', 'dpoly', 'drect', 'dhatch', 'dmask', 'dmove'];

export function mountDrafting(modelUi, views) {
  const D = { items: [], pts: [], at: null, pattern: 'diagonal', scale: 1, scaleSet: false, edge: true, room: false, move: null, reselect: null };
  let A = null;
  const t = (...a) => A.t(...a);
  const W = () => (A.ed() ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  const L = (mm) => fmtLen(mm, A.units());
  const levelGuid = () => A.S.data?.levels.find((l) => l.id === A.S.level)?.guid || null;
  const closeTol = () => A.pv()?.pxToMm(10) || 150;
  const fine = () => String(views.viewKey() || '').startsWith('drafting:');   // MW.236: a detail is drawn small
  const shortest = () => (fine() ? 1 : 10);
  // MW.236: until a scale is typed, a pattern in a drafting view is spaced for the view's scale (on paper as in a 1:50 plan)
  const patternScale = () => (D.scaleSet || !fine() ? D.scale : Math.min(50, Math.max(0.1, (A.viewRange?.()?.scale || 50) / 50)));
  const roomOn = () => D.room && !fine();
  const nameOf = (d) => t(d.kind === 'arc' ? 'model.dr.arc' : d.kind === 'circle' ? 'model.dr.circle' : d.kind === 'hatch' ? 'model.dr.hatch' : d.kind === 'mask' ? 'model.dr.mask' : 'model.dr.line');

  // ---- the options row (ui.inc [data-mopts="dhatch"]) ----
  const $ = (s) => A.root.querySelector(s);
  function bindRow() {
    const pat = $('[data-dr-pattern]'), sc = $('[data-dr-scale]'), room = $('[data-dr-room]');
    if (pat && !pat.dataset.bound) { pat.dataset.bound = '1'; pat.addEventListener('change', () => { D.pattern = pat.value; }); }
    if (sc && !sc.dataset.bound) { sc.dataset.bound = '1'; sc.addEventListener('change', () => { const v = Number(String(sc.value).replace(',', '.')); if (Number.isFinite(v) && v > 0) { D.scale = Math.min(50, Math.max(0.1, v)); D.scaleSet = true; } sc.value = String(patternScale()); }); }
    const edge = $('[data-dr-edge]');
    if (edge && !edge.dataset.bound) { edge.dataset.bound = '1'; edge.addEventListener('change', () => { D.edge = edge.checked; }); }
    if (edge) edge.checked = D.edge;
    if (room) room.closest('label').hidden = fine();
    if (room && !room.dataset.bound) { room.dataset.bound = '1'; room.addEventListener('change', () => { D.room = room.checked; D.pts = []; A.drawOverlay(); }); }
    if (pat) pat.value = D.pattern;
    if (sc) sc.value = String(patternScale());
    if (room) room.checked = D.room;
  }

  // ---- making ----
  function commit(spec, label) {
    const view = views.viewKey(), level = levelGuid();
    if (!view || !level) return;
    A.commit(addDrafting({ ...spec, view, level }), { label, verb: t('model.verb.drew') });
  }
  const snap = (p, e) => A.snapFrom(p, e, D.pts[D.pts.length - 1] || null).p;
  function finish(close = false) {
    const tool = A.S.tool, pts = D.pts.slice();
    D.pts = [];
    if (tool === 'dpoly' && pts.length >= 2) commit({ kind: 'lines', pts, closed: close && pts.length >= 3 }, t('model.dr.line'));
    else if (tool === 'dhatch' && pts.length >= 3) commit({ kind: 'hatch', pts, pattern: D.pattern, scale: patternScale() }, t('model.dr.hatch'));
    else if (tool === 'dmask' && pts.length >= 3) commit({ kind: 'mask', pts, edge: D.edge }, t('model.dr.mask'));
    else if ((tool === 'dhatch' || tool === 'dmask') && pts.length) A.host.status(t('model.err.dr.area'), true);
    A.drawOverlay();
  }
  function point(q) {
    const tool = A.S.tool;
    if (tool === 'dline') {
      if (!D.pts.length) { D.pts = [q]; return; }
      const a = D.pts[0];
      if (Math.hypot(q[0] - a[0], q[1] - a[1]) < shortest()) return;
      commit({ kind: 'lines', pts: [a, q] }, t('model.dr.line'));
      D.pts = [q];   // the next line starts where this one ended
      return;
    }
    if (tool === 'darc') {   // MW.562: start, end, then a point on the arc (or a typed radius, see typed())
      const l = D.pts[D.pts.length - 1];
      if (l && Math.hypot(q[0] - l[0], q[1] - l[1]) < shortest()) return;
      if (D.pts.length < 2) { D.pts.push(q); return; }
      const a = arcThrough(D.pts[0], q, D.pts[1]);
      if (!a) { A.host.status(t('model.err.dr.short'), true); return; }
      D.pts = [];
      commit({ kind: 'arc', center: a.c, radius: a.r, a0: a.a0, a1: a.a1 }, t('model.dr.arc'));
      return;
    }
    if (tool === 'dcircle') {
      if (!D.pts.length) { D.pts = [q]; return; }
      const c = D.pts[0], r = Math.hypot(q[0] - c[0], q[1] - c[1]);
      if (r < shortest() / 2) return;
      D.pts = [];
      commit({ kind: 'circle', center: c, radius: r }, t('model.dr.circle'));
      return;
    }
    if (tool === 'drect') {
      if (!D.pts.length) { D.pts = [q]; return; }
      const a = D.pts[0];
      D.pts = [];
      const r = pageBox(a, q);
      if (r.w < shortest() || r.h < shortest()) { A.host.status(t('model.err.dr.short'), true); return; }
      commit({ kind: 'lines', pts: r.pts, closed: true }, t('model.dr.rect'));
      return;
    }
    if (tool === 'dpoly' || tool === 'dhatch' || tool === 'dmask') {
      const f = D.pts[0];
      if (f && D.pts.length >= 3 && Math.hypot(q[0] - f[0], q[1] - f[1]) <= closeTol()) { finish(true); return; }
      const l = D.pts[D.pts.length - 1];
      if (l && Math.hypot(q[0] - l[0], q[1] - l[1]) < (fine() ? 0.5 : 1)) return;
      D.pts.push(q);
    }
  }
  // MW.246: a rectangle is square with the page, also in a turned view: its four corners (plan mm) and its page width and height
  function pageBox(a, q) {
    const T = activeTurn(), u = turnPt(a, T), v = turnPt(q, T);
    return { pts: [a, unturnPt([v[0], u[1]], T), q, unturnPt([u[0], v[1]], T)], w: Math.abs(v[0] - u[0]), h: Math.abs(v[1] - u[1]) };
  }
  function fillRoom(p) {
    let loops = null;
    try { loops = A.loopsOf(A.S.level); } catch (e) { loops = null; }
    const lp = loops && (loopAt(loops.rooms, p) || loopAt(loops.outlines, p));
    if (!lp) { A.host.status(t('model.err.noroom'), true); return; }
    commit({ kind: 'hatch', pts: lp.poly, holes: lp.holes || [], pattern: D.pattern, scale: patternScale() }, t('model.dr.hatch'));
  }

  // ---- the plan scene: this view's drafting ----
  function addScene(scene) {
    const key = views.viewKey(), r = A.viewRange?.();
    if (!key || [...(r?.hiddenClasses || [])].some((c) => c.toLowerCase() === 'ifcannotation')) return;
    const k = A.kb();
    scene.drafting = [...(scene.drafting || []), ...D.items.filter((d) => d.view === key).map((d) => draftingItem(d, k + d.id))];   // BK.104: kept what an earlier extension put there (site constraints)
  }
  function overlay(o) {
    const tool = A.S.tool;
    if (!TOOLS.includes(tool)) return;
    const at = D.at;
    if (at) o.snap = { p: at, kind: 'free' };
    if (tool === 'dmove') {
      if (D.move?.a && at) { o.points.push(D.move.a); o.dashed.push([D.move.a[0], D.move.a[1], at[0], at[1]]); o.hud = { p: at, text: L(Math.hypot(at[0] - D.move.a[0], at[1] - D.move.a[1])) }; }
      return;
    }
    if (tool === 'dhatch' && roomOn()) return;
    if (tool === 'dcircle' || tool === 'darc') {
      for (const q of D.pts) o.points.push(q);
      const strip = (pp) => { for (let i = 1; i < pp.length; i++) o.lines.push([pp[i - 1][0], pp[i - 1][1], pp[i][0], pp[i][1]]); };
      if (tool === 'dcircle' && D.pts.length && at) { const r = Math.hypot(at[0] - D.pts[0][0], at[1] - D.pts[0][1]); if (r > 0) { strip(arcPoints(D.pts[0], r, 0, 360)); o.dashed.push([D.pts[0][0], D.pts[0][1], at[0], at[1]]); o.hud = { p: at, text: t('model.dr.radius') + ' ' + L(r) }; } }
      else if (tool === 'darc' && D.pts.length === 1 && at) o.dashed.push([D.pts[0][0], D.pts[0][1], at[0], at[1]]);
      else if (tool === 'darc' && D.pts.length === 2 && at) { const a = arcThrough(D.pts[0], at, D.pts[1]); if (a) { strip(arcPoints(a.c, a.r, a.a0, a.a1)); o.hud = { p: at, text: t('model.dr.radius') + ' ' + L(a.r) }; } else o.dashed.push([D.pts[0][0], D.pts[0][1], D.pts[1][0], D.pts[1][1]]); }
      return;
    }
    for (const q of D.pts) o.points.push(q);
    const pts = at ? [...D.pts, at] : D.pts;
    if (tool === 'drect' && D.pts.length && at) { const r = pageBox(D.pts[0], at); for (let i = 0; i < 4; i++) o.lines.push([...r.pts[i], ...r.pts[(i + 1) % 4]]); o.hud = { p: at, text: L(r.w) + ' × ' + L(r.h) }; return; }   // i18n-ignore: width × height
    for (let i = 1; i < pts.length; i++) o.lines.push([pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]]);
    if ((tool === 'dhatch' || tool === 'dmask') && pts.length >= 3) o.dashed.push([pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]]);
    if (D.pts.length && at) { const l = D.pts[D.pts.length - 1]; o.hud = { p: at, text: L(Math.hypot(at[0] - l[0], at[1] - l[1])) }; }
  }

  /** Drafting has no 3D shape, so the reload after a change drops it from the pick: pick it again once the model is back. */
  function reselectLater(ks) {
    D.reselect = ks;
    const go = (n) => setTimeout(() => {
      if (D.reselect !== ks) return;
      if ((A.S.busy || A.S.reloading || A.S.queue?.length) && n < 600) { go(n + 1); return; }
      D.reselect = null;
      const have = new Set(D.items.map((d) => A.kb() + d.id));
      A.host.select(ks.filter((k) => have.has(k)));
    }, 50);
    go(0);
  }
  const change = (op, meta) => { const ks = A.selectedKeys(); A.commit(op, meta); reselectLater(ks); };

  // ---- Properties ----
  function props(items, kit) {
    const list = items.map((x) => D.items.find((d) => d.guid === x.guid)).filter(Boolean);
    if (!list.length) return null;
    const guids = list.map((d) => d.guid), hatches = list.filter((d) => d.kind === 'hatch');
    const title = list.length === 1 ? nameOf(list[0]) : t('model.dr.many', { n: list.length });
    const one = kit.one(title);
    const masks = list.filter((d) => d.kind === 'mask');
    if (masks.length === list.length) {
      const edge = kit.el('input', { type: 'checkbox', checked: masks.every((d) => d.edge), 'data-mp-dredge': '' });
      edge.addEventListener('change', () => change(changeDrafting(guids, { edge: edge.checked }), one));
      kit.field('', kit.el('label', {}, edge, ' ' + t('model.dr.edge')));
    }
    if (hatches.length === list.length) {
      const same = hatches.every((d) => d.pattern === hatches[0].pattern);
      kit.field(t('model.dr.pattern'), kit.select(PATTERNS.map((p) => [p.key, t('model.dr.pat.' + p.key)]), same ? hatches[0].pattern : '', 'data-mp-drpat', (v) => change(changeDrafting(guids, { pattern: v }), one)));
      const sc = kit.el('input', { type: 'text', className: 'bc-input bc-num', value: String(hatches[0].scale), 'data-mp-drscale': '', size: 5 });
      sc.addEventListener('change', () => { const v = Number(String(sc.value).replace(',', '.')); if (Number.isFinite(v) && v > 0) change(changeDrafting(guids, { scale: v }), one); else { A.host.status(t('model.err.dr.scale'), true); sc.value = sc.defaultValue; } });
      kit.field(t('model.dr.scale'), sc);
    }
    kit.field(t('model.dr.view'), kit.el('span', {}, views.viewName(list[0].view)));
    kit.field(t('model.dr.move'), kit.button(t('model.dr.move.go'), 'data-mp-drmove', () => { D.move = { guids, a: null }; A.setTool('dmove'); D.move = { guids, a: null }; }));
    kit.field(t('model.dr.order'), kit.el('span', { className: 'bc-lib-actions' }, kit.button(t('model.dr.back'), 'data-mp-drback', () => change(orderDrafting(guids, 'back'), one)), kit.button(t('model.dr.front'), 'data-mp-drfront', () => change(orderDrafting(guids, 'front'), one))));
    kit.field('', kit.button(t('model.dv.copy'), 'data-mp-dvcopy', () => views.copyToDrafting?.()));
    return { title };
  }

  A = modelUi.extend({
    tools: TOOLS,
    draftingViews: true,   // MW.236: these work on a page with no model
    hint: (name) => (name === 'dhatch' && roomOn() ? 'model.hint.dhatchroom' : name === 'dmove' && D.move?.a ? 'model.hint.dmove2' : 'model.hint.' + name),
    typed: (name, text) => {
      if (text === undefined) return name !== 'dmove';
      if (name === 'dcircle' && D.pts.length === 1) {   // a number is a radius; d200 / Ø200 is a diameter
        const dia = /^\s*(?:d|ø|Ø)\s*(.+)$/i.exec(text), n = parseTyped(dia ? dia[1] : text, A.units());
        if (!n || n.kind !== 'len' || !(n.len > 0)) { A.host.status(t('model.err.typed'), true); return false; }
        const c = D.pts[0], r = dia ? n.len / 2 : n.len;
        D.pts = [];
        commit({ kind: 'circle', center: c, radius: r }, t('model.dr.circle'));
        A.drawOverlay();
        return true;
      }
      if (name === 'darc' && D.pts.length === 2) {   // a typed radius: the arc bulges to the pointer's side of the chord
        const n = parseTyped(text, A.units());
        if (!n || n.kind !== 'len' || !(n.len > 0)) { A.host.status(t('model.err.typed'), true); return false; }
        const [p0, p1] = D.pts, a = arcFromRadius(p0, p1, n.len, D.at || [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 + 1]);
        if (!a) { A.host.status(t('model.err.dr.short'), true); return false; }
        D.pts = [];
        commit({ kind: 'arc', center: a.c, radius: a.r, a0: a.a0, a1: a.a1 }, t('model.dr.arc'));
        A.drawOverlay();
        return true;
      }
      const v = parseTyped(text, A.units());
      if (!v) { A.host.status(t('model.err.typed'), true); return false; }
      const last = D.pts[D.pts.length - 1] || null;
      let q = null;
      const along = v.kind === 'len' ? A.trackAlong?.(v.len) : null;   // 0.12 (#1976): a length along the tracking line, from its acquired point
      if (along) q = along;
      else if (v.kind === 'abs') q = [v.x, v.y];
      else if (!last) { A.host.status(t('model.typed.first'), true); return false; }
      else if (v.kind === 'rel') { const d = pageStep([v.dx, v.dy]); q = [last[0] + d[0], last[1] + d[1]]; }   // MW.246
      else if (v.kind === 'polar') { const d = pageStep([v.len * Math.cos(v.angle * Math.PI / 180), v.len * Math.sin(v.angle * Math.PI / 180)]); q = [last[0] + d[0], last[1] + d[1]]; }
      else { const to = D.at || [last[0] + 1, last[1]], d = Math.hypot(to[0] - last[0], to[1] - last[1]) || 1; q = [last[0] + (to[0] - last[0]) / d * v.len, last[1] + (to[1] - last[1]) / d * v.len]; }
      point(q);
      A.drawOverlay();
      return true;
    },
    move(p, e) { D.at = A.S.tool === 'dhatch' && roomOn() ? p.slice() : snap(p, e); },
    click(p, e) {
      const tool = A.S.tool;
      if (tool === 'dmove') {
        const q = A.snapFrom(p, e, D.move?.a || null).p;
        if (!D.move?.guids?.length) { A.setTool('select'); return; }
        if (!D.move.a) { D.move.a = q; const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t('model.hint.dmove2'); return; }
        const { guids, a } = D.move;
        D.move = null;
        A.setTool('select');
        const k = A.kb(), keys = D.items.filter((d) => guids.includes(d.guid)).map((d) => k + d.id);
        A.commit(moveDrafting(guids, q[0] - a[0], q[1] - a[1]), { label: guids.length === 1 ? t('model.dr.item') : t('model.dr.many', { n: guids.length }), verb: t('model.verb.moved') });
        reselectLater(keys);
        return;
      }
      if (tool === 'dhatch' && roomOn()) { fillRoom(p); return; }
      point(snap(p, e));
    },
    dbl() { if (A.S.tool === 'dpoly' || A.S.tool === 'dhatch' || A.S.tool === 'dmask') { if (D.pts.length > 1 && Math.hypot(D.pts[D.pts.length - 1][0] - D.pts[D.pts.length - 2][0], D.pts[D.pts.length - 1][1] - D.pts[D.pts.length - 2][1]) < closeTol()) D.pts.pop(); finish(A.S.tool !== 'dpoly'); } },
    key(e) {
      if (!TOOLS.includes(A.S.tool)) return false;
      if (e.key === 'Enter' && D.pts.length) { if (A.S.tool === 'dline') { D.pts = []; A.drawOverlay(); } else finish(A.S.tool !== 'dpoly'); return true; }
      if (e.key === 'Backspace' && D.pts.length) { D.pts.pop(); A.drawOverlay(); return true; }
      return false;
    },
    escape() { if (!TOOLS.includes(A.S.tool)) return false; if (D.pts.length) { D.pts = []; return true; } if (A.S.tool === 'dmove') { D.move = null; A.setTool('select'); return true; } return false; },
    toolChanged(name) { D.pts = []; D.at = null; if (name !== 'dmove') D.move = null; bindRow(); const m = A.root.querySelector('[data-annot-tools]'); if (m?.open && TOOLS.includes(name)) m.open = false; },
    overlay,
    scene: (scene) => addScene(scene),
    classes: /^IfcAnnotation$/,
    pick(key) {
      const k = A.kb(), d = D.items.find((x) => k + x.id === key);
      return d ? { kind: 'drafting', guid: d.guid, label: nameOf(d) } : null;
    },
    props: (items, kit) => (items.every((x) => x.kind === 'drafting') ? props(items, kit) : null),
    remove(items) { return removeDrafting(items.filter((x) => x.kind === 'drafting').map((x) => x.guid)); },
    refresh() { const w = W(); try { D.items = w ? readDrafting(w) : []; } catch (e) { D.items = []; } },
  });
  const api = { state: D, items: () => D.items };
  if (typeof window !== 'undefined') window.bimcraftDrafting = { state: D, api };   // for tests
  return api;
}
