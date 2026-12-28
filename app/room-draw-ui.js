/* SPDX-License-Identifier: Apache-2.0 */
/**
 * room-draw-ui.js — MW.265 on BimCraft's plan, through model-ui.js extend(). Three tools in the Draw bar's Rooms menu (spaces-ui.js),
 * the ops in room-draw.js and room-finish-walls.js:
 *   drawroom     drag from corner to corner (or click twice, or type the second corner), or click the corners of a polygon: walls, floor
 *                and room in one undo step. Row: Rectangle | Polygon, sizes to Inside faces | Wall centers, wall type, Floor on / off.
 *   joinrooms    click two rooms that share a wall: the shared stretch goes (after a question when doors or windows stand in it)
 *   finishwalls  click in a room: finish walls on every side; or Picked sides: click the sides, then Make. Row: type, sides, height.
 * Properties: a finish wall has Flip and Select the room's finish walls; a lined room has Select too.
 * MW.686: a room's Properties list its floor and ceiling (Keep linked; Make floor and ceiling); Draw a room has a Ceiling tick.
 * Test hook: window.bimcraftRoomDraw = { state }.
 */
import { drawRoom, joinRooms, planRoom, joinPlan, openingsIn } from './room-draw.js';
import { surfacesOf, makeSurfaces, keepLinked } from './room-link.js';   // MW.686
import { readDrawnFloors } from './model-floors.js';
import { addFinishWalls, flipFinishWall, finishWallsOf, finishPlan } from './room-finish-walls.js';
import { wallTypes, typeName, typeThickness, wallOutlines, wallType } from './model-walls.js';
import { readWallOpenings } from './wall-shape.js';
import { loopAt, area } from './model-rooms.js';
import { startFloor } from './floor-frame.js';
import { elementType } from './element-types.js';   // MW.686: the type's name beside a room's floor and ceiling
import { ModelWriter } from './model-write.js';
import { fmtLen, parseLen, parseTyped, fmtArea, isMetric, lenWhy } from './model-units.js';
import { unitFmt } from './object-units.js';   // 0.13 MU.3: an element's own units
import { askFirst } from './delete-guard-ui.js';
import { el } from './ui-util.js';

const TOOLS = ['drawroom', 'joinrooms', 'finishwalls'];
const ICON = { drawroom: ['wallrect', 'bi-bounding-box-circles'], joinrooms: ['walljoin', 'bi-union'], finishwalls: ['walloffset', 'bi-border-inner'] };
const LINING = 'generic-100@25';   // the thin lining the finish tool starts with
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

export function mountRoomDraw(modelUi) {
  let A = null;
  const R = { shape: 'rect', mode: 'inside', typeKey: '', floor: true, ceiling: false, pts: [], at: null, press: null, first: null,
    finType: LINING, finSides: 'all', finHeight: 0, finRoom: null, picked: new Set() };
  const t = (k, v) => A.t('roomdraw.' + k, v);
  const tool = () => A.S.tool;
  const writer = () => { const ed = A.ed(); return new ModelWriter(ed.W, ed.api, ed.mid); };
  const L = (mm) => fmtLen(mm, A.units());
  const lenOf = (guid) => unitFmt(A.S.data?.ownUnits?.byGuid.get(guid), A.units(), L);
  const say = (k, v, err = false) => A.host.status(t(k, v), err);
  const reset = () => { R.pts = []; R.press = null; R.first = null; R.finRoom = null; R.picked = new Set(); };
  const level = () => A.level();
  const typeKey = () => (R.typeKey && A.projectWallType(R.typeKey) ? R.typeKey : A.S.wall.typeKey);
  const spaces = () => (A.S.data?.derived?.spaces || []).filter((x) => x.storey === A.S.level);
  /** The room under p: its outline and the space the walls made. */
  function roomAt(p) {
    const loop = A.S.loops && loopAt(A.S.loops.rooms, p), sp = loop && spaces().find((s) => loopAt(A.S.loops.rooms, s.seed) === loop);
    return sp ? { loop, sp } : null;
  }
  const point = (p, e) => A.snapAt(p, e || {}).p;

  // ------------------------------------------------------------------------------------------------------- draw a room
  const rectOf = (a, b) => [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]];
  function floorSpec(wanted = R.floor) {
    if (!wanted) return null;
    const f = A.S.slab.floor, start = startFloor(f.cons, isMetric(A.units()));
    return { kind: f.kind, thickness: f.cons === 'beamblock' ? start.thickness : f.thickness, frame: start.frame, typeKey: modelUi.ask?.('newElementType', 'floor') || '' };
  }
  /** MW.686: a ceiling as the Ceiling tool would place it (its height until one was typed: a foot under the level above). */
  function ceilingSpec(wanted = R.ceiling, storey = level()) {
    if (!wanted) return null;
    const c = A.S.slab.ceiling, lv = A.S.data.levels, i = lv.findIndex((l) => l.id === storey?.id);
    const height = c.height ?? Math.max(2000, (lv[i + 1] ? lv[i + 1].elevation - lv[i].elevation : lv[i]?.height || 2743.2) - 304.8);
    return { height, thickness: c.thickness, typeKey: modelUi.ask?.('newElementType', 'ceiling') || '' };
  }
  function make(points) {
    const key = typeKey(), above = A.levelAbove();
    try { planRoom(points, { mode: R.mode, t: typeThickness(A.projectWallType(key)), walls: A.wallsHere() }); } catch (e) { A.host.status(A.t(e.key || 'roomdraw.err.small'), true); return false; }
    A.commit(drawRoom({ storey: level().guid, points, mode: R.mode, typeKey: key, floor: floorSpec(), ceiling: ceilingSpec(), ...A.drawTop(above) }), { label: t('tool.drawroom'), verb: A.t('model.verb.drew'), select: [] });
    R.pts = []; hintNow();
    return true;
  }
  function drawClick(q) {
    if (R.shape === 'rect') {
      if (!R.pts.length) { R.pts = [q]; hintNow(); return; }
      if (Math.abs(q[0] - R.pts[0][0]) < 100 || Math.abs(q[1] - R.pts[0][1]) < 100) { say('err.small', null, true); return; }
      make(rectOf(R.pts[0], q));
      return;
    }
    if (R.pts.length >= 3 && dist(q, R.pts[0]) < A.pv().pxToMm(10)) { finishPolygon(); return; }
    if (R.pts.length && dist(q, R.pts[R.pts.length - 1]) < 1) return;
    R.pts.push(q); hintNow();
  }
  function finishPolygon() { if (R.pts.length >= 3) make(R.pts.slice()); }

  // --------------------------------------------------------------------------------------------------------- join rooms
  async function joinClick(p) {
    const hit = roomAt(p);
    if (!hit) { say('err.noroom', null, true); return; }
    if (!R.first) { R.first = hit.sp.guid; hintNow(); return; }
    if (hit.sp.guid === R.first) { say('err.same', null, true); return; }
    const a = spaces().find((s) => s.guid === R.first), loopA = a && loopAt(A.S.loops.rooms, a.seed);
    if (!loopA) { reset(); hintNow(); return; }
    const plan = joinPlan(loopA, hit.loop, A.wallsHere());
    if (!plan.length) { say('err.nowall', null, true); return; }
    const go = { storey: level().guid, a: a.guid, b: hit.sp.guid }, keep = a.name;
    const stand = openingsIn(plan, [...(A.S.data.openings || []), ...readWallOpenings(writer(), A.S.data.walls)]);
    reset(); hintNow();
    if (stand.length) {
      const names = stand.map((o) => [o.name || A.t('model.opening'), o.mark].filter(Boolean).join(' ') + ' (' + lenOf(o.guid)(o.width) + ' x ' + lenOf(o.guid)(o.height) + ')');
      if (!(await askFirst({ title: t('ask.title'), lines: [t('ask.lead', { n: stand.length }), ...names], yes: t('ask.yes') }))) return;
    }
    A.commit(joinRooms(go), { label: t('tool.joinrooms'), verb: A.t('model.verb.joined'), select: [] });
    say('joined', { name: keep });
  }

  // ------------------------------------------------------------------------------------------------------- finish walls
  function sideAt(loop, p) {
    let best = null;
    loop.poly.forEach((a, i) => {
      const b = loop.poly[(i + 1) % loop.poly.length], l = dist(a, b) || 1, s = Math.max(0, Math.min(l, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l));
      const d = dist(p, [a[0] + (b[0] - a[0]) * s / l, a[1] + (b[1] - a[1]) * s / l]);
      if (!best || d < best.d) best = { i, d };
    });
    return best?.i ?? 0;
  }
  function lineRoom(sp, sides) {
    A.commit(addFinishWalls({ storey: level().guid, room: sp.guid, sides, typeKey: A.projectWallType(R.finType) ? R.finType : LINING, height: R.finHeight }),
      { label: t('tool.finishwalls'), verb: A.t('model.verb.drew'), select: [] });
  }
  function finishClick(p) {
    const hit = roomAt(p);
    if (!hit) { say('err.noroom', null, true); return; }
    if (R.finSides === 'all') { lineRoom(hit.sp, null); return; }
    if (R.finRoom !== hit.sp.guid) { R.finRoom = hit.sp.guid; R.picked = new Set(); }
    const i = sideAt(hit.loop, p);
    if (R.picked.has(i)) R.picked.delete(i); else R.picked.add(i);
    hintNow();
  }
  function makePicked() {
    const sp = spaces().find((s) => s.guid === R.finRoom);
    if (!sp || !R.picked.size) { say('err.pickside', null, true); return; }
    lineRoom(sp, [...R.picked]);
    R.finRoom = null; R.picked = new Set(); hintNow();
  }

  // ------------------------------------------------------------------------------------------------------- the plan side
  function hintKey() {
    const n = R.pts.length;
    if (tool() === 'drawroom') return R.shape === 'rect' ? (n ? 'hint.rect2' : 'hint.rect') : (n >= 3 ? 'hint.poly3' : 'hint.poly');
    if (tool() === 'joinrooms') return R.first ? 'hint.join2' : 'hint.join';
    return R.finSides === 'all' ? 'hint.finish' : 'hint.sides';
  }
  function hintNow() { const h = A.root.querySelector('[data-model-hint]'); if (h && TOOLS.includes(tool())) h.textContent = t(hintKey()); }
  function overlay(o) {
    if (!TOOLS.includes(tool())) return;
    const p = R.at;
    if (tool() === 'drawroom') {
      const first = R.press?.from || R.pts[0];
      for (const q of R.pts) o.points.push(q);
      if (!p || !first) return;
      const pts = R.shape === 'rect' ? rectOf(first, p) : [...R.pts, p];
      if (pts.length < 3) { o.dashed.push([...pts[0], ...pts[1]]); o.hud = { p, text: L(dist(pts[0], pts[1])) }; return; }
      try {
        const th = typeThickness(A.projectWallType(typeKey()));
        const plan = planRoom(pts, { mode: R.mode, t: th, walls: A.wallsHere() });
        for (const poly of wallOutlines(plan.segs.map((s, i) => ({ key: 'n' + i, a: s.a, b: s.b, t: th }))).values()) o.walls.push(poly);
        const x = Math.abs(p[0] - first[0]), y = Math.abs(p[1] - first[1]);
        o.hud = { p, text: R.shape === 'rect' ? L(x) + ' x ' + L(y) + '\n' + fmtArea(x * y, A.units()) : fmtArea(Math.abs(area(pts)), A.units()) };
      } catch (e) { o.hud = { p, text: A.t(e.key || 'roomdraw.err.small') }; }
      return;
    }
    if (tool() === 'joinrooms') {
      const a = R.first && spaces().find((s) => s.guid === R.first), loop = a && loopAt(A.S.loops.rooms, a.seed);
      if (loop) o.walls.push(loop.poly);
      const hit = p && roomAt(p);
      if (hit && hit.sp.guid !== R.first) { o.walls.push(hit.loop.poly); o.hud = { p, text: [hit.sp.number, hit.sp.name].filter(Boolean).join(' ') }; }
      return;
    }
    const sp = R.finSides === 'pick' && R.finRoom ? spaces().find((s) => s.guid === R.finRoom) : null;
    const hit = p && roomAt(p), loop = sp ? loopAt(A.S.loops.rooms, sp.seed) : hit?.loop;
    if (!loop) return;
    const th = typeThickness(A.projectWallType(R.finType) || wallType(LINING));
    const sides = R.finSides === 'all' ? null : [...R.picked, ...(hit && hit.loop === loop ? [sideAt(loop, p)] : [])];
    for (const f of finishPlan(loop.poly, A.wallsHere(), th, sides)) {
      if (R.finSides === 'pick' && !R.picked.has(f.side)) o.dashed.push([...f.a, ...f.b]);
      else for (const poly of wallOutlines([{ key: 'f', a: f.a, b: f.b, t: th }]).values()) o.walls.push(poly);
    }
  }

  // ------------------------------------------------------------------------------------------------------- Properties
  function selectRoomLinings(room) {
    const list = finishWallsOf(writer(), room);
    A.host.select(list.map((x) => A.kb() + x.id));
    say('selected', { n: list.length });
  }
  function wallProps(w, k) {
    const f = finishWallsOf(writer(), null, [w])[0];
    if (!f) return;
    k.field(t('prop.finishof'), k.el('span', {}, f.roomName));
    k.field('', k.button(t('prop.flip'), 'data-mp-finflip', () => A.commit(flipFinishWall(w.guid), k.one(k.title))));
    k.field('', k.button(t('prop.selectall'), 'data-mp-finselect', () => selectRoomLinings(f.room)));
  }
  /** MW.686: the room's floor and ceiling, each with what holds it, and the button that makes the ones it lacks. */
  function linkProps(d, kit) {
    const w = writer(), storey = A.S.data.levels.find((l) => l.id === d.storey);
    const has = surfacesOf(A.S.data.derived, A.loopsOf(d.storey), d, readDrawnFloors(w, d.storey));
    const verb = (v) => ({ label: A.t('model.room'), verb: A.t('model.verb.' + v), select: A.selectedKeys() });
    for (const kind of ['floor', 'ceiling']) {
      const { state, el: x } = has[kind];
      const type = x?.typeKey ? elementType(kind, x.typeKey, w)?.name : '';
      const name = !x ? '' : [kind === 'ceiling' ? t('link.ceiling', { h: lenOf(x.guid)(x.height ?? 0) }) : t('link.floor', { t: lenOf(x.guid)(x.thickness) }), type].filter(Boolean).join(', ');
      const dd = kit.el('dd', { ['data-mp-link' + kind]: state }, kit.el('div', {}, x ? name + ' · ' + t('link.state.' + state) : t('link.state.none')));
      if (state === 'linked' || state === 'held') {
        const box = kit.el('input', { type: 'checkbox', checked: state === 'linked', ['data-mp-keep' + kind]: '' });
        box.addEventListener('change', () => A.commit(keepLinked({ guid: d.guid, kind, on: box.checked }), verb('changed')));
        dd.append(kit.el('label', {}, box, ' ' + t('link.keep')), kit.el('div', { className: 'bc-muted' }, t(state === 'linked' ? 'link.note.linked' : 'link.note.held')));
      }
      const dt = kit.el('dt', {}, t('link.prop.' + kind)); dt.style.alignSelf = 'start';   // the value runs to several lines
      kit.rows.push(dt, dd);
    }
    if (has.floor.state === 'none' || has.ceiling.state === 'none') {
      const what = has.floor.state !== 'none' ? 'ceiling' : has.ceiling.state !== 'none' ? 'floor' : 'both';
      kit.rows.push(kit.el('dt', {}), kit.el('dd', {}, kit.button(t('link.make.' + what), 'data-mp-makelinked',
        () => A.commit(makeSurfaces({ guid: d.guid, floor: floorSpec(true), ceiling: ceilingSpec(true, storey) }), verb('placed')))));
    }
  }
  function roomProps(d, kit) {
    linkProps(d, kit);
    const list = finishWallsOf(writer(), d.guid);
    if (list.length) kit.rows.push(kit.el('dt', {}, t('tool.finishwalls')), kit.el('dd', {}, kit.button(t('prop.selectn', { n: list.length }), 'data-mp-roomfin', () => selectRoomLinings(d.guid))));
  }

  A = modelUi.extend({
    tools: TOOLS,
    hint: (name) => 'roomdraw.' + ({ drawroom: R.shape === 'rect' ? 'hint.rect' : 'hint.poly', joinrooms: 'hint.join', finishwalls: R.finSides === 'all' ? 'hint.finish' : 'hint.sides' })[name],
    toolDown(p, e) { if (tool() !== 'drawroom' || R.shape !== 'rect' || !level()) return false; const q = point(p, e); R.press = { from: R.pts[0] || q }; R.at = q; return true; },
    drag(p, e) { R.at = point(p, e); },
    up(p, e, { moved, cancel }) {
      const press = R.press; R.press = null;
      if (!press || cancel || moved <= 4) return;   // a click: click() takes it
      const q = point(p, e);
      if (Math.abs(q[0] - press.from[0]) < 100 || Math.abs(q[1] - press.from[1]) < 100) { say('err.small', null, true); return; }
      make(rectOf(press.from, q));
    },
    move(p, e) { R.at = tool() === 'drawroom' ? point(p, e) : p; },
    click(p, e) {
      if (!level()) return;
      { const f = document.activeElement; if (f && f !== document.body && f.closest?.('[data-mopts]')) f.blur(); }
      if (tool() === 'drawroom') drawClick(point(p, e));
      else if (tool() === 'joinrooms') joinClick(p);
      else if (tool() === 'finishwalls') finishClick(p);
    },
    typed(name, text) {
      if (name !== 'drawroom') return false;
      if (text === undefined) return true;
      const v = parseTyped(text, A.units(), { math: true }), last = R.pts[R.pts.length - 1];
      if (!v || (v.kind !== 'abs' && !last)) { A.host.status(A.t(v ? 'model.typed.first' : 'model.err.typed'), true); return false; }
      if (v.kind === 'abs') drawClick([v.x, v.y]);
      else if (v.kind === 'rel') drawClick([last[0] + v.dx, last[1] + v.dy]);
      else if (v.kind === 'polar') drawClick([last[0] + v.len * Math.cos(v.angle * Math.PI / 180), last[1] + v.len * Math.sin(v.angle * Math.PI / 180)]);
      else { A.host.status(A.t('model.err.typed'), true); return false; }
      return true;
    },
    dbl() { if (tool() === 'drawroom' && R.shape === 'poly') finishPolygon(); },
    key(e) {
      if (e.key !== 'Enter') return false;
      if (tool() === 'drawroom' && R.shape === 'poly' && R.pts.length >= 3) { finishPolygon(); return true; }
      if (tool() === 'finishwalls' && R.finSides === 'pick' && R.picked.size) { makePicked(); return true; }
      return false;
    },
    escape() { if (!TOOLS.includes(tool()) || !(R.pts.length || R.first || R.finRoom)) return false; reset(); hintNow(); return true; },
    toolChanged(name) { reset(); if (TOOLS.includes(name)) { const d = A.root.querySelector('[data-space-tools]'); if (d?.open) d.open = false; fillRows(); hintNow(); } },
    refresh() { fillRows(); },
    overlay,
    wallProps,
    roomProps,
  });

  // ------------------------------------------------------------------------------------------------ the buttons and rows
  const menu = A.root.querySelector('[data-space-tools] .bc-mb-menu') || document.querySelector('[data-space-tools] .bc-mb-menu');
  const buttons = TOOLS.map((name) => {
    const b = el('button', { type: 'button', className: 'bc-tool', 'data-mtool': name, 'aria-pressed': 'false', title: t('tool.' + name + '.title') }, el('i', { className: 'bi ' + ICON[name][1], 'aria-hidden': 'true' }), el('span', {}, t('tool.' + name)));
    b.addEventListener('click', () => { const d = menu?.closest('details'); if (d) d.open = false; });
    return b;
  });
  menu?.prepend(...buttons);
  modelUi.extend({ tools: [] });   // the new buttons join the tool buttons (extend() collects them)

  const field = (label, control) => el('label', { className: 'bc-mb-field' }, el('span', {}, label + ' '), control);
  const select = (attr, label, options, value, onSet) => {
    const s = el('select', { className: 'bc-mb-select field-cc', [attr]: '', 'aria-label': label }, ...options.map(([v, l]) => el('option', { value: v }, l)));
    s.value = value; s.addEventListener('change', () => { onSet(s.value); hintNow(); A.drawOverlay(); });
    return s;
  };
  const shapeSel = select('data-rd-shape', t('f.shape'), [['rect', t('shape.rect')], ['poly', t('shape.poly')]], R.shape, (v) => { R.shape = v; R.pts = []; });
  const modeSel = select('data-rd-mode', t('f.sizes'), [['inside', t('sizes.inside')], ['center', t('sizes.center')]], R.mode, (v) => { R.mode = v; });
  const typeSel = select('data-rd-type', A.t('model.wall.type'), [], '', (v) => { R.typeKey = v; });
  const floorBox = el('input', { type: 'checkbox', checked: true, 'data-rd-floor': '' });
  floorBox.addEventListener('change', () => { R.floor = floorBox.checked; });
  const ceilBox = el('input', { type: 'checkbox', 'data-rd-ceiling': '' });   // MW.686
  ceilBox.addEventListener('change', () => { R.ceiling = ceilBox.checked; });
  const finType = select('data-rf-type', A.t('model.wall.type'), [], '', (v) => { R.finType = v; });
  const finSides = select('data-rf-sides', t('f.sides'), [['all', t('sides.all')], ['pick', t('sides.pick')]], R.finSides, (v) => { R.finSides = v; R.finRoom = null; R.picked = new Set(); makeBtn.hidden = v !== 'pick'; });
  const height = el('input', { type: 'text', className: 'bc-input bc-num', size: 7, placeholder: t('height.room'), 'data-rf-height': '', 'aria-label': t('f.height') });
  height.addEventListener('change', () => {
    const s = height.value.trim(), mm = s ? parseLen(s, A.units()) : 0;
    if (s && !(mm >= 100)) { A.host.status(lenWhy(A.t), true); height.value = R.finHeight ? L(R.finHeight) : ''; return; }
    R.finHeight = mm;
  });
  const makeBtn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rf-make': '', hidden: true }, t('make'));
  makeBtn.addEventListener('click', makePicked);
  const row = (name, ...kids) => el('div', { className: 'bc-modelbar-row', 'data-mopts': name, hidden: true }, ...kids);
  const bar = document.querySelector('[data-mopts="wall"]')?.parentElement;
  bar?.append(row('drawroom', field(t('f.shape'), shapeSel), field(t('f.sizes'), modeSel), field(A.t('model.wall.type'), typeSel), el('label', { className: 'bc-mb-field' }, floorBox, ' ' + t('f.floor')), el('label', { className: 'bc-mb-field' }, ceilBox, ' ' + t('f.ceiling'))),
    row('finishwalls', field(A.t('model.wall.type'), finType), field(t('f.sides'), finSides), field(t('f.height'), height), makeBtn));
  /** The two wall type lists: the file's types, as the Wall tool lists them (the finish list has the thin lining first). */
  function fillRows() {
    if (!A.ed()) return;
    let types;
    try { types = wallTypes(writer()); } catch (e) { return; }
    const opt = (x) => [x.key, typeName(x) + ' (' + L(typeThickness(x)) + ')'];
    for (const [s, list, value] of [[typeSel, types.map(opt), typeKey()], [finType, [[LINING, t('lining', { t: L(25) })], ...types.map(opt)], R.finType]]) {
      const sig = list.map((x) => x.join(':')).join('|');
      if (s.dataset.signature !== sig) { s.dataset.signature = sig; s.replaceChildren(...list.map(([v, l]) => el('option', { value: v }, l))); }
      if (document.activeElement !== s) s.value = value;
    }
  }
  if (typeof window !== 'undefined') window.bimcraftRoomDraw = { state: R };   // for tests
  return { state: R };
}
