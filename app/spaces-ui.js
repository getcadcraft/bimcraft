/* SPDX-License-Identifier: Apache-2.0 */
/**
 * spaces-ui.js — the Room, Room Separator, Tag Room, Area, Area Boundary, Tag Area, Shaft, Vertical Opening and Model Group tools
 * on the plan (0.10, session bk-tools-a-10), through model-ui.js `extend()`. A thin adapter: what the tools do is in spaces-ops.js
 * (ops, one undo step each) over room-bounds.js, slab-openings.js and model-groups.js; the geometry is spaces-geom.js.
 *
 * The buttons are added to the model bar here (a "Rooms" menu after the Walls menu, [data-space-tools]) and each has an options row
 * ([data-mopts=<tool>]); the ribbon layouts and the menu styles click these same buttons (workspace/engine.js, input-bimcraft.js):
 *   room       click in a closed room: it is picked (Properties: name, number, area, perimeter, volume); a name or number typed in the
 *              row first is given to it. Rooms are the ones the walls already make (model-slabs.js); nothing new is made here.
 *   roomsep    click two points (and on: a chain): a Room separator, a line that bounds rooms like a wall with no thickness
 *   tagroom    click in a room: a tag (number, name, area) where clicked; "Tag all untagged" does the level. Drag a picked tag.
 *   area       click inside the area boundaries of the chosen scheme: an area (name, number, type), measured from them
 *   areabound  draw area boundary lines, or pick walls (their centre line or the face on the side clicked)
 *   tagarea    as tagroom, for areas
 *   shaft      sketch an outline, choose the base and top level: every floor, ceiling and roof between them is cut; one thing
 *   vopening   sketch an outline: one floor, ceiling or roof (the row says which) is cut
 *   mgroup     with elements picked: they become a group (named in the row). Then: Place another, Add the picked, Ungroup.
 * Test hook: window.bimcraftSpaces = { state, read }.
 */
import { registerTagStore, previewOf } from './tag-arrange-ui.js';   // MW.1706
import { ModelWriter } from './model-write.js';
import { fmtLen, parseLen, fmtArea, isMetric, lenMark, lenWhy } from './model-units.js';
import { unitFmt, lenFor } from './object-units.js';   // 0.13 MU.3: an element's own units
import { loopAt } from './model-rooms.js';
import { el } from './ui-util.js';
import { spellable } from './spelling.js';   // MW.404: names are checked as you type, numbers and types are not
import { readBounds, readAreas, readTags, areaLoops, wallFaceLine, TAG_PAPER } from './room-bounds.js';
import { readAreaData, schemesOf, readFillChoices, areaSums } from './area-schemes.js';   // MW.1024
import { openAreaDialog, fillsOf, schemeChoices, schemeLabel } from './area-fill-ui.js';
import { setRoomUse, readTakedownSettings, USE_PSET } from './load-takedown-read.js';
import { onAnno } from './anno-scale-bim.js';
import { readShafts, hostsOf, cutsOf } from './slab-openings.js';
import { readGroups, describe, copyProblem } from './model-groups.js';
import { tagLines, tagSize, nextNumber, sideOf, polyProblem, absArea, overlapArea, sizeText, TAG_LINES, cleanTagLines } from './spaces-geom.js';
import { roomFormulaText, roomFormulaProblem, roomFormulaProps, ROOM_FORMULA_FIELDS, formulaOf, tagStyle, frameSegments, keepRoomProblems } from './tag-style.js';
import { roomPropsFor } from './tag-style-store.js';   // MW.564: a room tag line by formula
import { formulaWords } from './schedule-layouts.js';
import * as OP from './spaces-ops.js';
import { arrange, leaderStart } from './room-tag-place.js';   // MW.1283
import { levelItems } from './room-occupants.js';   // MW.1283
import { outlineSketch } from './outline-sketch.js';
import { outlineGrips } from './outline-grips.js';
import { removeCorner } from './model-floor-edit.js';
import { shaftProblem, reshapeShaft } from './outline-reshape.js';
import { outlineRedraw } from './outline-redraw.js';   // MW.1642
import { openedRooms } from './imported-host.js';   // #1993: the rooms of a model opened from another program (its IfcSpaces)
import { pointInRing } from './geom2d.js';
import { tagExample, tagLikePlan, tagLikeSpecs, nudge, clashes, boxOf } from './tag-like.js';   // MW.85

export const SPACE_TOOLS = ['room', 'roomsep', 'tagroom', 'area', 'areabound', 'tagarea', 'shaft', 'vopening', 'mgroup', 'taglike'];
const ICON = { room: ['room', 'bi-door-open'], roomsep: ['roomsep', 'bi-distribute-horizontal'], tagroom: ['roomtag', 'bi-tag'], area: ['area', 'bi-bounding-box'], areabound: ['areabound', 'bi-border-outer'],
  tagarea: ['areatag', 'bi-tags'], shaft: ['shaft', 'bi-box-arrow-down'], vopening: ['vertopen', 'bi-square'], mgroup: ['modelgroup', 'bi-collection'], taglike: ['roomtag', 'bi-tag-fill'] };

export function mountSpaces(modelUi) {
  const R = {
    bounds: [], areas: [], tags: [], shafts: [], groups: [], hosts: null,
    data: { uses: new Map() }, schemes: [], fill: new Map(), uses: new Map(), useList: [],   // MW.1024
    hover: null, chain: null,
    room: { name: '', number: '', use: '' },
    area: { scheme: 'gross', name: '', number: '', type: '', category: '' },
    bound: { scheme: 'gross', pick: 'draw' },
    tag: { paper: TAG_PAPER, lines: 'area' },   // lines (0.14 #2595): what a NEW room tag says after the name: area | size | both | none
    shaft: { base: '', top: '', baseOffset: 0, topOffset: 0 },
    vop: { cut: 'floor' },
    group: { name: '', placing: null },
    dragTag: null,
    keepMoved: false,   // MW.1283: Arrange room tags leaves a person's places alone
    like: { example: null, place: true, size: true, scope: 'view', replace: false, nudged: false, plan: null, bad: new Set() },   // MW.85
  };
  // 0.10 BK.10: a new tag starts at the building's tag height (Annotation sizes), when it has one
  onAnno((std) => { if (typeof std?.heights?.tag === 'number') R.tag.paper = std.heights.tag; });
  let A = null;
  const t = (k, v) => A.t('spaces.' + k, v);
  // Shaft and Vertical Opening are given like a floor's outline: the three ways, an arc edge, the check on finish (outline-sketch.js)
  const rd = outlineRedraw(modelUi);
  const sk = outlineSketch({ api: () => A, state: R, done: () => finishSketch(), cornersHint: '', rule: (pts) => rd.problem(A.S.tool, pts) });
  const sketching = () => A.S.tool === 'shaft' || A.S.tool === 'vopening';
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const L = (mm) => fmtLen(mm, A.units());
  const ownOf = (x) => (x && A.S.data?.ownUnits?.byGuid.get(x.guid)) || '';   // 0.13 MU.3: a room's or area's own units
  const lenOfTarget = (x) => unitFmt(ownOf(x), A.units(), L);
  const fmtVol = (mm3) => (isMetric(A.units()) ? (mm3 / 1e9).toFixed(2) + ' m³' : (mm3 / 28316846.592).toFixed(1) + ' ft³');
  const say = (k, v, err = false) => A.host.status(t(k, v), err);
  const level = () => A.S.data?.levels.find((l) => l.id === A.S.level) || null;
  const levelGuid = () => level()?.guid;
  const heightOf = (st) => { const ls = A.S.data?.levels || [], i = ls.findIndex((l) => l.id === st); return i < 0 ? 0 : (ls[i + 1] ? ls[i + 1].elevation - ls[i].elevation : ls[i].height); };
  const spaces = () => (A.S.data?.derived?.spaces || []).filter((x) => x.storey === A.S.level);
  // #1993: a model from another program has its rooms as IfcSpaces with no CadCraft_Room: their outlines are cut from their shapes (imported-host.js)
  const importedHere = () => { try { return openedRooms(A.host, A.S.level, new Set((A.S.data?.derived?.spaces || []).map((x) => x.id))); } catch (e) { console.error(e); return []; } };
  const importedEvery = () => { try { const made = new Set((A.S.data?.derived?.spaces || []).map((x) => x.id)); return (A.S.data?.levels || []).flatMap((l) => openedRooms(A.host, l.id, made)); } catch (e) { return []; } };
  const sname = (id) => schemeLabel(t, R.schemes, id);
  const catsOf = (id) => R.schemes.find((x) => x.id === id)?.categories || [];
  const catOptions = (id) => [['', t('cat.none')], ...catsOf(id).map((c) => [c.code, c.code + ' ' + c.name])];
  const importedAt = (p) => {
    const r = importedHere().filter((x) => pointInRing(p[0], p[1], x.poly) && !(x.holes || []).some((h) => pointInRing(p[0], p[1], h))).sort((a, b) => a.shapeArea - b.shapeArea)[0];
    return r ? { loop: { poly: r.poly, holes: r.holes, area: r.area, perimeter: r.perimeter }, sp: r } : null;
  };
  /** 0.14 (#2595): the outline of the room a tag names (a drawn room's loop, an imported room's cut), for the size line. */
  const polyOf = (target) => {
    if (!target || target.kind === 'area') return null;
    if (target.poly) return target.poly;
    const loop = target.seed && A.S.loops ? loopAt(A.S.loops.rooms, target.seed) : null;
    return loop ? loop.poly : null;
  };
  const sizeOf = (target) => sizeText(polyOf(target), (mm) => lenMark(mm, ownOf(target) || A.units()));
  const roomAt = (p) => {
    const loop = A.S.loops && loopAt(A.S.loops.rooms, p), sp = loop ? spaces().find((s) => loopAt(A.S.loops.rooms, s.seed) === loop) || null : null;
    if (sp) return { loop, sp };
    return importedAt(p) || (loop ? { loop, sp: null } : null);
  };
  const tagSpec = (x, extra = {}) => ({ target: x.guid, paper: R.tag.paper, lines: R.tag.lines, ...extra, ...(x.imported ? { anchor: x.seed, area: x.area } : {}) });
  const areaAt = (p, scheme) => { const loops = areaLoopsHere(scheme), loop = loopAt(loops, p); return loop ? { loop, area: R.areas.find((a) => a.storey === A.S.level && a.scheme === scheme && loopAt(loops, a.seed) === loop) || null } : null; };
  const loopCache = new Map();
  function areaLoopsHere(scheme) {
    const k = A.S.level + ':' + scheme;
    if (!loopCache.has(k)) { try { loopCache.set(k, areaLoops(W(), A.S.level, scheme, R.bounds)); } catch (e) { loopCache.set(k, []); } }
    return loopCache.get(k);
  }
  const hint = (key, v) => { const h = document.querySelector('[data-model-hint]'); if (h) h.textContent = t(key, v); };
  const hintNow = () => {
    const tool = A.S.tool;
    if (!SPACE_TOOLS.includes(tool)) return;
    if (sketching() && (sk.hintKey() || rd.hintText(tool))) { const h = document.querySelector('[data-model-hint]'); if (h) h.textContent = sk.hintKey() ? A.t(sk.hintKey()) : rd.hintText(tool); return; }
    hint(tool === 'mgroup' ? (R.group.placing ? 'hint.mgroup.place' : 'hint.mgroup') : tool === 'areabound' && R.bound.pick !== 'draw' ? 'hint.areabound.pick' : (tool === 'roomsep' || tool === 'areabound') && R.chain ? 'hint.line2' : 'hint.' + tool);
  };

  function read() {
    loopCache.clear(); R.hosts = null;
    if (!A.ed()) { R.bounds = []; R.areas = []; R.tags = []; R.shafts = []; R.groups = []; R.schemes = []; R.fill = new Map(); R.uses = new Map(); R.useList = []; return; }
    try { const w = W(); R.bounds = readBounds(w); R.areas = readAreas(w); R.tags = readTags(w); R.shafts = readShafts(w).filter((s) => !s.owner); R.groups = readGroups(w);
      R.data = readAreaData(w); R.schemes = schemesOf(w, R.data);   // MW.1024
      R.fill = readFillChoices(w, (A.S.data?.levels || []).map((l) => l.id));
      R.uses = new Map();
      for (const sp of [...(A.S.data?.derived?.spaces || []), ...importedEvery()]) { const u = String(w.readPset(sp.id, USE_PSET)?.OccupancyType || '').trim(); if (u) R.uses.set(sp.id, u); }
      R.useList = [...new Set([...R.uses.values(), ...Object.keys(readTakedownSettings(w).live)])].sort((a, b) => a.localeCompare(b));
      R.roomProps = new Map();   // MW.564: the properties a room tag formula reads, per room
      const used = new Set(), every = tagStyle().room.second;   // the project's second line for every room tag wins over the tag's own
      for (const tg of R.tags) {
        const lns = String(tg.kind === 'room' && every ? every : tg.lines);
        if (tg.kind !== 'room' || !lns.startsWith('f:')) continue;
        used.add(lns);
        if (!roomFormulaProps(lns).length) continue;
        const sp = (A.S.data?.derived?.spaces || []).find((x) => x.guid === tg.target);
        if (sp) R.roomProps.set(tg.target, roomPropsFor(w, [{ id: sp.id, guid: sp.guid }], lns).get(sp.guid) || {});
      }
      keepRoomProblems(used); }
    catch (e) { console.error(e); R.bounds = []; R.areas = []; R.tags = []; R.shafts = []; R.groups = []; }
  }
  const at = (p, e, from = null) => A.snapFrom(p, e, from).p;
  const meta = (label, verb, select) => ({ label: t(label), verb: A.t('model.verb.' + verb), ...(select ? { select } : {}) });

  // ------------------------------------------------------------------------------------------------ the buttons and their rows
  const row0 = document.querySelector('[data-wall-tools]') || document.querySelector('[data-modify-tools]');
  if (row0 && !document.querySelector('[data-space-tools]')) {
    const menu = el('div', { className: 'bc-mb-menu', role: 'group' });
    for (const name of SPACE_TOOLS) {
      const b = el('button', { type: 'button', className: 'bc-tool', 'data-mtool': name, 'aria-pressed': 'false' }, el('i', { className: 'bi ' + ICON[name][1], 'aria-hidden': 'true', 'data-ccic': ICON[name][0] }), el('span', {}, ''));
      b.addEventListener('click', () => { const d = menu.closest('details'); if (d) d.open = false; });
      menu.append(b);
    }
    const dlg = el('button', { type: 'button', className: 'bc-tool', 'data-sp-areamenu': '' }, el('i', { className: 'bi bi-palette', 'aria-hidden': 'true' }), el('span', {}, ''));   // MW.1024
    dlg.addEventListener('click', () => { const d = menu.closest('details'); if (d) d.open = false; openDialog(); });
    menu.append(dlg);
    const sum = el('summary', { className: 'bc-tool' }, el('i', { className: 'bi bi-door-open', 'aria-hidden': 'true', 'data-ccic': 'room' }), el('span', {}, ''));
    row0.after(el('details', { className: 'bc-mb-more', 'data-space-tools': '' }, sum, menu));
  }

  // ------------------------------------------------------------------------------------------------------------ doing things
  function clickRoom(p) {
    const hit = roomAt(p);
    if (!hit || !hit.sp) { say('room.open'); return; }   // advice: nothing is refused, there is just no closed room here
    const key = A.kb() + hit.sp.id, ch = {};
    if (R.room.name.trim()) ch.name = R.room.name.trim();
    if (R.room.number.trim()) ch.number = R.room.number.trim();
    if (R.room.use.trim() && R.room.use.trim() !== R.uses.get(hit.sp.id)) ch.use = R.room.use.trim();   // MW.1024
    const h = heightOf(hit.sp.storey);
    A.host.select([key]);
    if (hit.sp.imported && ch.use) A.commit(setRoomUse(hit.sp.guid, ch.use), meta('room', 'changed', [key]));
    if (Object.keys(ch).length && !hit.sp.imported) {   // #1993: a room from another program is picked and measured; its name stays the file's
      A.commit(OP.nameRoom(hit.sp.guid, ch), meta('room', 'changed', [key]));
      if (ch.number) { R.room.number = nextNumber(ch.number); syncRows(); }
    }
    say('room.picked', { name: [ch.number || hit.sp.number, ch.name || hit.sp.name].filter(Boolean).join(' '), area: fmtArea(hit.loop.area, A.units()), perimeter: lenOfTarget(hit.sp)(hit.loop.perimeter), volume: fmtVol(hit.loop.area * h) });
  }
  function clickLine(p, e, kind) {
    const q = at(p, e, R.chain);
    if (!R.chain) { R.chain = q; hintNow(); return; }
    const a = R.chain;
    if (Math.hypot(q[0] - a[0], q[1] - a[1]) < 1) return;
    R.chain = q;
    A.commit(OP.drawBounds({ storey: levelGuid(), kind, scheme: R.bound.scheme, lines: [{ a, b: q }] }), meta(kind === 'area' ? 'areabound' : 'separator', 'drew'));
  }
  function clickPickWall(p, e) {
    // the wall under the click, by its own line (a boundary already on it must not hide it)
    const walls = A.S.data?.walls || [], tol = A.pv().pxToMm(6);
    const dist = (x) => { const d = [x.b[0] - x.a[0], x.b[1] - x.a[1]], L2 = d[0] * d[0] + d[1] * d[1] || 1, u = Math.max(0, Math.min(1, ((p[0] - x.a[0]) * d[0] + (p[1] - x.a[1]) * d[1]) / L2)); return Math.hypot(p[0] - x.a[0] - d[0] * u, p[1] - x.a[1] - d[1] * u); };
    const wall = walls.filter((x) => x.storey === A.S.level && dist(x) <= x.t / 2 + tol).sort((x, y) => dist(x) - dist(y))[0] || null;
    if (!wall) { say('areabound.nowall'); return; }
    const face = R.bound.pick === 'face' ? sideOf(wall, p) : 'centre';
    if (R.bounds.some((b) => b.kind === 'area' && b.scheme === R.bound.scheme && b.wall === wall.guid && b.face === face)) { say('areabound.have'); return; }
    const [a, b] = wallFaceLine(walls, wall, face);
    A.commit(OP.drawBounds({ storey: levelGuid(), kind: 'area', scheme: R.bound.scheme, lines: [{ a, b, wall: wall.guid, face }] }), meta('areabound', 'added'));
  }
  function clickArea(p) {
    const hit = areaAt(p, R.area.scheme);
    if (hit?.area) { A.host.select([A.kb() + hit.area.id]); say('area.have', { name: hit.area.name }); return; }
    A.commit(OP.placeArea({ storey: levelGuid(), scheme: R.area.scheme, seed: p, name: R.area.name, number: R.area.number, type: catsOf(R.area.scheme).length ? '' : R.area.type, category: R.area.category }), meta('area', 'placed'));
    if (R.area.number.trim()) { R.area.number = nextNumber(R.area.number.trim()); syncRows(); }
    if (hit) say('area.placed', { area: fmtArea(hit.loop.area, A.units()), scheme: sname(R.area.scheme) }); else say('area.open', { scheme: sname(R.area.scheme) });
  }
  const schemesHere = () => [...new Set(R.areas.filter((a) => a.storey === A.S.level).map((a) => a.scheme))];
  function clickTag(p, kind) {
    const hit = kind === 'area' ? schemesHere().map((s) => areaAt(p, s)).filter((x) => x?.area).sort((a, b) => a.loop.area - b.loop.area)[0] : roomAt(p);
    const target = kind === 'area' ? hit?.area : hit?.sp;
    if (!target) { say(kind === 'area' ? 'tag.noarea' : 'room.open'); return; }
    const offset = [p[0] - target.seed[0], p[1] - target.seed[1]];
    const have = R.tags.find((x) => x.target === target.guid);
    if (have) { A.commit(OP.moveTag(have.guid, { offset, paper: R.tag.paper }), meta('tag.' + kind, 'moved', [A.kb() + have.id])); return; }
    A.commit(OP.placeTags([tagSpec(target, { offset })]), meta('tag.' + kind, 'placed'));
  }
  function tagAll(kind) {
    const tagged = new Set(R.tags.map((x) => x.target));
    const list = (kind === 'area' ? R.areas.filter((a) => a.storey === A.S.level && a.enclosed) : [...spaces(), ...importedHere()]).filter((x) => !tagged.has(x.guid));
    if (!list.length) { say('tag.none'); return; }
    let specs = list.map((x) => tagSpec(x));
    if (kind === 'room') {   // MW.1283: each new tag goes where it is clear of walls, furniture and the other tags
      try {
        const places = arrangeHere(list.map((x) => ({ x, tag: null })), R.tags.filter((g) => g.storey === A.S.level));
        specs = list.map((x, i) => tagSpec(x, places[i].failed ? {} : { offset: places[i].offset, leader: places[i].leader, auto: true }));
      } catch (e) { console.error(e); }
    }
    A.commit(OP.placeTags(specs), meta('tag.' + kind, 'placed'));
    say('tag.all', { n: list.length });
  }
  // ---- MW.1283: room tags placed clear (room-tag-place.js) ----
  const viewScale = () => A.viewRange?.()?.scale || 100;
  const roomRings = (sp) => {
    if (sp.imported) return [sp.poly, ...(sp.holes || [])];
    const loop = A.S.loops && loopAt(A.S.loops.rooms, sp.seed);
    return loop ? [loop.poly, ...(loop.holes || [])] : null;
  };
  /** The tag's symbol as the plan draws it now (its text depends on the view's scale). */
  function symbolOf(tag, sp, scale) {
    const loop = sp.imported ? null : A.S.loops && loopAt(A.S.loops.rooms, sp.seed);
    const area = loop ? loop.area : sp.area;
    return tagSymbol(tag, sp, scale, area > 0 ? fmtArea(area, A.units()) : '', '0', { area, perimeter: loop ? loop.perimeter : sp.perimeter });
  }
  /** The box round the text and its frame. */
  const extentOf = (sym) => (sym.lines || []).reduce((b, [x0, y0, x1, y1]) => [Math.min(b[0], x0, x1), Math.min(b[1], y0, y1), Math.max(b[2], x0, x1), Math.max(b[3], y0, y1)], sym.box.slice());
  /** want: [{ x: the room, tag: its tag or null }] · standing: the other tags of the level, which stay. → per want { failed, offset, leader, at } */
  function arrangeHere(want, standing) {
    const scale = viewScale(), here = [...spaces(), ...importedHere()];
    const items = want.map(({ x, tag }) => {
      const sym = symbolOf({ guid: tag?.guid || '-', kind: 'room', offset: [0, 0], paper: tag?.paper || R.tag.paper, lines: tag?.lines || R.tag.lines }, x, scale), b = extentOf(sym);
      return { id: x.guid, rings: roomRings(x) || [], label: x.seed, size: { w: b[2] - b[0], h: b[3] - b[1] }, current: tag ? [x.seed[0] + tag.offset[0], x.seed[1] + tag.offset[1]] : x.seed };
    });
    const others = standing.map((tag) => {
      const target = tag.kind === 'area' ? R.areas.find((a) => a.guid === tag.target) : here.find((s) => s.guid === tag.target);
      if (!target) return null;
      return extentOf(tag.kind === 'area' ? tagSymbol(tag, target, scale, target.enclosed ? fmtArea(target.area, A.units()) : '', '0') : symbolOf(tag, target, scale));
    }).filter(Boolean);
    const blockers = A.ed() ? levelItems(W(), A.S.level).map((i) => i.box) : [];
    const walls = (A.S.data?.walls || []).filter((w) => w.storey === A.S.level).map((w) => ({ a: w.a, b: w.b, t: w.t }));
    return arrange(items, { blockers, others, walls, rooms: here.map(roomRings).filter(Boolean) }).map((r, i) => {
      const seed = want[i].x.seed;
      return r.failed ? { failed: true } : { failed: false, at: r.at, offset: [r.at[0] - seed[0], r.at[1] - seed[1]], leader: r.leader ? [r.leader[0] - seed[0], r.leader[1] - seed[1]] : null };
    });
  }
  const handMoved = (tag) => !tag.auto && Math.hypot(tag.offset[0], tag.offset[1]) > 1;
  function arrangeRoomTags() {
    const here = [...spaces(), ...importedHere()], onLevel = R.tags.filter((g) => g.storey === A.S.level);
    const want = [], standing = [];
    for (const tag of onLevel) {
      const x = tag.kind === 'room' ? here.find((s) => s.guid === tag.target) : null;
      if (x && !(R.keepMoved && handMoved(tag))) want.push({ x, tag }); else standing.push(tag);
    }
    const total = onLevel.filter((g) => g.kind === 'room').length;
    if (!total) { say('arrange.none'); return; }
    const places = arrangeHere(want, standing);
    const changes = [], differs = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 1;
    let moved = 0, leaders = 0, failed = 0;
    want.forEach(({ tag }, i) => {
      const p = places[i];
      if (p.failed) { failed++; return; }
      const move = differs(p.offset, tag.offset), lead = !!p.leader !== !!tag.leader || (p.leader && differs(p.leader, tag.leader));
      if (move) moved++;
      if (p.leader) leaders++;
      if (move || lead) changes.push({ guid: tag.guid, offset: p.offset, leader: p.leader });
    });
    leaders += standing.filter((g) => g.kind === 'room' && g.leader).length;
    if (changes.length) A.commit(OP.arrangeTagsOp(changes), meta('tag.room', 'moved'));
    say('arrange.done', { n: total, moved, leaders, failed });
  }
  // ---- MW.85: Tag like this one (tag-like.js): the place and the size of one room or area tag copied onto the others of its kind on this level ----
  function likeCandidates(kind) {
    if (kind === 'area') return R.areas.filter((a) => a.storey === A.S.level && a.enclosed).map((a) => ({ guid: a.guid, kind: 'area', storey: a.storey, seed: a.seed, number: a.number, name: a.name, area: fmtArea(a.area, A.units()) }));
    return [...spaces(), ...importedHere()].map((x) => ({ guid: x.guid, kind: 'room', storey: A.S.level, seed: x.seed, number: x.number, name: x.name, area: x.area > 0 ? fmtArea(x.area, A.units()) : '', size: sizeOf(x), imported: !!x.imported, mm2: x.area }));
  }
  /** The plan of the operation as it stands now (null until an example is picked): new and replaced tags, clashes marked, Nudge applied when asked. */
  function likePlanNow() {
    const tag = R.tags.find((x) => x.guid === R.like.example && x.storey === A.S.level) || null;
    if (!tag || !A.ed()) { R.like.plan = null; R.like.bad = new Set(); return null; }
    const k = A.kb(), keys = new Set(A.selectedKeys()), scale = A.viewRange?.()?.scale || 100;
    const cands = likeCandidates(tag.kind), byGuid = new Map(cands.map((c) => [c.guid, c]));
    const selected = new Set([...spaces(), ...importedHere(), ...R.areas].filter((x) => keys.has(k + x.id)).map((x) => x.guid));
    let plan = tagLikePlan({ example: tagExample(tag), exampleGuid: tag.guid, parts: { place: R.like.place, size: R.like.size }, scope: R.like.scope, candidates: cands, tags: R.tags, selected, replace: R.like.replace, storey: A.S.level, defaultPaper: R.tag.paper });
    const moving = new Set(plan.items.map((i) => i.existing).filter(Boolean));
    const others = R.tags.filter((x) => x.storey === A.S.level && !moving.has(x.guid)).map((x) => {
      const c = byGuid.get(x.target) || likeCandidates(x.kind).find((y) => y.guid === x.target);
      return c ? boxOf({ seed: c.seed, offset: x.offset, paper: x.paper, lines: tagLines({ number: c.number, name: c.name }, { area: c.area || '', size: c.size || '', second: x.lines }) }, scale) : null;
    }).filter(Boolean);
    const walls = (A.S.data?.walls || []).filter((w) => w.storey === A.S.level).map((w) => ({ a: w.a, b: w.b, t: w.t }));
    let moved = 0, stuck = 0;
    if (R.like.nudged) { const n = nudge(plan.items, others, walls, scale); plan = { ...plan, items: n.items }; moved = n.moved; stuck = n.stuck; }
    R.like.plan = plan; R.like.cands = byGuid; R.like.bad = clashes(plan.items, others, walls, scale); R.like.moved = moved; R.like.stuck = stuck;
    return plan;
  }
  function clickLike(p) {
    const k = A.kb(), scale = A.viewRange?.()?.scale || 100;
    for (const tag of R.tags.filter((x) => x.storey === A.S.level)) {
      const target = tag.kind === 'area' ? R.areas.find((a) => a.guid === tag.target) : spaces().find((s) => s.guid === tag.target) || importedHere().find((s) => s.guid === tag.target);
      if (!target) continue;
      const sym = tagSymbol(tag, target, scale, '0', 0);
      if (p[0] >= sym.box[0] && p[0] <= sym.box[2] && p[1] >= sym.box[1] && p[1] <= sym.box[3]) {
        R.like.example = tag.guid; R.like.nudged = false; A.host.select([k + tag.id]); syncRows(); if (A.pv?.() && A.S.on) A.buildScene(); say('like.picked'); return;
      }
    }
    say('like.notag', null, true);
  }
  function likeApply() {
    const plan = likePlanNow();
    if (!plan) { say('like.pick', null, true); return; }
    if (!plan.items.length) { say('like.none'); return; }
    const sp = tagLikeSpecs(plan);
    sp.place = sp.place.map((x) => { const c = R.like.cands.get(x.target); return c?.imported ? { ...x, anchor: c.seed, area: c.mm2 } : x; });
    const kind = R.tags.find((x) => x.guid === R.like.example)?.kind || 'room';
    A.commit(OP.tagLikeOp(sp), meta('tag.' + kind, 'placed'));
    R.like.nudged = false;
    say('like.done', { n: plan.items.length });
  }
  const hosts = () => { if (!R.hosts) { try { R.hosts = hostsOf(W()); } catch (e) { console.error(e); R.hosts = []; } } return R.hosts; };
  function finishSketch() {
    const tool = A.S.tool, pts = sk.take();
    if (!pts) { hintNow(); return; }
    if (rd.active(tool)) { rd.finish(A, pts); return; }
    if (polyProblem(pts)) { say('err.outline', null, true); return; }
    if (tool === 'shaft') {
      const ls = A.S.data.levels, base = R.shaft.base || levelGuid(), top = R.shaft.top || (ls[ls.length - 1]?.guid);
      const spec = { kind: 'shaft', storey: levelGuid(), points: pts, base, top, baseOffset: R.shaft.baseOffset, topOffset: R.shaft.topOffset };
      let n = 0;
      try { n = cutsOf(W(), { ...spec, points: pts }, hosts(), ls).length; } catch (e) { n = 0; }
      A.commit(OP.placeShaft(spec), meta('shaft', 'placed'));
      say(n ? 'shaft.cuts' : 'shaft.nocut', { n });
      return;
    }
    // a vertical opening: the one floor, ceiling or roof of this level the sketch lies on most
    const want = R.vop.cut, lv = level();
    const cand = hosts().filter((h) => (want === 'floor' ? (h.kind === 'floor' || h.kind === 'drawnfloor') : h.kind === want) && (h.storey === lv.id || h.hostStorey === lv.id))
      .map((h) => ({ h, a: overlapArea(h.outline, pts) })).filter((x) => x.a > 1).sort((x, y) => y.a - x.a);
    if (!cand.length) { say('vopening.nohost', { what: t('cut.' + want) }); return; }
    A.commit(OP.placeShaft({ kind: 'vertical', storey: levelGuid(), points: pts, host: cand[0].h.guid }), meta('vopening', 'placed'));
    say(cand[0].a < absArea(pts) - 1 ? 'vopening.part' : 'vopening.cut', { what: t('cut.' + want), area: fmtArea(cand[0].a, A.units()) });
  }
  /** MW.1642: draw a shaft's or vertical opening's outline again; only the points change. */
  function redrawShaft(s) {
    const tool = s.kind === 'shaft' ? 'shaft' : 'vopening';
    // where it is picked: a shaft on any level it passes, an opening on its own; else go to the level it was drawn on
    const ls = A.S.data.levels, me = level(), b = ls.find((l) => l.guid === s.base), tp = ls.find((l) => l.guid === s.top);
    const passes = s.kind === 'shaft' && me && b && tp && me.elevation >= Math.min(b.elevation, tp.elevation) - 1 && me.elevation <= Math.max(b.elevation, tp.elevation) + 1;
    const own = ls.find((l) => l.guid === s.storey || l.id === s.storey)?.id;
    rd.start(A, {
      tool, guid: s.guid, key: A.kb() + s.id, points: s.points, levelId: passes ? A.S.level : own, hint: 'model.redraw.hint.' + tool,
      rule: (pts) => shaftProblem(pts, s.points), op: (pts) => reshapeShaft(s.guid, pts), label: () => t(tool),
      after: (pts) => {
        let n = 0;
        try { n = cutsOf(W(), { ...s, points: pts }, hosts(), ls).length; } catch (e) { return null; }
        return () => say(tool === 'shaft' ? 'shaft.reshaped' : 'vopening.reshaped', { n });
      },
    });
  }
  // ---- groups ----
  const keyGuid = () => {
    const k = A.kb(), m = new Map();
    for (const x of A.S.data?.walls || []) m.set(k + x.id, x.guid);
    return m;
  };
  /** GlobalIds of what is picked that a group can hold (walls, and what the other tools made: columns, drawn floors, …). */
  function pickedGuids() {
    const p = modelUi.pickedElements?.() || { walls: [], ext: [] };
    const byKey = keyGuid(), direct = A.selectedKeys().map((k) => byKey.get(k)).filter(Boolean);   // walls by their own keys, whatever else claims them
    return [...new Set([...direct, ...(p.walls || []), ...(p.ext || []).filter((q) => !['bound', 'area', 'tag', 'shaft'].includes(q.it.kind)).map((q) => q.it.guid).filter(Boolean)])];
  }
  const groupOfSelection = () => {
    const keys = A.selectedKeys(), k = A.kb();
    const gs = new Set(keys.map((key) => R.groups.find((g) => g.members.some((id) => k + id === key))).filter(Boolean));
    return gs.size === 1 ? [...gs][0] : null;
  };
  const membersKeys = (g) => g.members.map((id) => A.kb() + id);
  function makeGroupNow() {
    if (A.S.tool === 'mgroup' && R.group.keys?.length) A.host.select(R.group.keys);
    const guids = pickedGuids();
    if (!guids.length) { say('group.pickfirst'); return; }
    const before = new Set(R.groups.map((g) => g.guid));
    A.commit(OP.groupOp({ name: R.group.name, members: guids }), meta('group', 'made', A.selectedKeys()));
    const g = R.groups.find((x) => !before.has(x.guid));
    if (g) { say('group.made', { name: g.name, n: g.members.length }); R.group.name = ''; syncRows(); }
  }
  function placeGroupAt(p) {
    const g = R.groups.find((x) => x.guid === R.group.placing);
    if (!g) { R.group.placing = null; return; }
    A.commit(OP.placeInstanceOp({ group: g.guid, dx: p[0] - g.origin[0], dy: p[1] - g.origin[1] }), meta('group', 'placed'));
    say('group.placed', { name: g.name, n: R.groups.filter((x) => x.definition === g.definition).length });
  }

  // ------------------------------------------------------------------------------------------------------------ option rows
  const bar = document.querySelector('[data-mopts="wall"]')?.parentElement;
  const text = (attr, get, set, label, size = 10) => { const i = el('input', { type: 'text', className: 'bc-input', size, [attr]: '', 'aria-label': label }); spellable(i, /name/.test(attr) ? 'words' : 'code'); i.addEventListener('change', () => set(i.value)); i._get = get; return el('label', { className: 'bc-mb-field' }, el('span', {}, label + ' '), i); };
  const lenIn = (attr, get, set, label, { any = false } = {}) => {
    const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 6, [attr]: '', 'aria-label': label });
    i.addEventListener('change', () => { const mm = parseLen(i.value, A.units()); if (!Number.isFinite(mm) || (!any && mm < 0)) { A.host.status(lenWhy(A.t), true); syncRows(); return; } set(mm); syncRows(); });
    i._get = () => L(get());
    return el('label', { className: 'bc-mb-field' }, el('span', {}, label + ' '), i);
  };
  const sel = (attr, options, get, set, label) => { const s = el('select', { className: 'bc-mb-select field-cc', [attr]: '', 'aria-label': label }, ...options().map(([v, l]) => el('option', { value: v }, l))); s.addEventListener('change', () => { set(s.value); syncRows(); hintNow(); }); s._get = get; s._opts = options; return el('label', { className: 'bc-mb-field' }, el('span', {}, label + ' '), s); };
  const btn = (attr, label, fn) => { const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '' }, label); b.addEventListener('click', fn); return b; };
  const chk = (attr, key, get, set) => {
    const i = el('input', { type: 'checkbox', className: 'bc-check', [attr]: '' });
    i._sync = () => { i.checked = !!get(); };
    i.addEventListener('change', () => { set(i.checked); R.like.nudged = false; syncRows(); if (A.pv?.() && A.S.on) A.buildScene(); });
    return el('label', { className: 'bc-mb-field' }, i, el('span', {}, ' ' + t(key)));
  };
  // MW.564: the Tag Room bar's Formula choice: a box for the line (same formula language as a schedule), refused with the schedule's own reason
  let fxBox = null, fxNote = null;
  const tagFormulaLines = () => { const v = fxBox ? fxBox.value.trim() : ''; return v && !roomFormulaProblem(v, A.units()) ? 'f:' + v : 'area'; };
  function tagFormulaBox() {
    fxBox = el('input', { type: 'text', className: 'bc-input', size: 18, maxLength: 500, placeholder: 'area / 1.5', 'data-sp-tformula': '', 'aria-label': t('tag.formula.label'), title: t('tag.formula.fields', { fields: ROOM_FORMULA_FIELDS.join(', ') }) });
    fxNote = el('span', { className: 'bc-muted', 'data-sp-tformula-note': '', role: 'status' });
    fxBox.addEventListener('input', () => {
      const v = fxBox.value.trim(), bad = v ? roomFormulaProblem(v, A.units()) : { code: 'empty' };
      fxNote.textContent = bad ? formulaWords(bad, (k, a) => A.t(k, a)) : '';
      if (!bad) R.tag.lines = 'f:' + v;
    });
    fxBox._sync = () => { const on = R.tag.fxPending || String(R.tag.lines).startsWith('f:'); fxBox.parentElement.hidden = !on; if (on && !fxBox.value && String(R.tag.lines).startsWith('f:')) fxBox.value = R.tag.lines.slice(2); };
    return el('label', { className: 'bc-mb-field', hidden: true }, el('span', {}, t('tag.formula.label') + ' '), fxBox, fxNote);
  }
  const rows = {};
  function buildRows() {
    if (!bar || rows.room) return;   // built once (a layout may move the rows out of the bar: they are still these)
    const schemes = () => schemeChoices(R, t);
    const dlgBtn = () => btn('data-sp-areadlg', t('dlg.open'), () => openDialog());
    const levels = () => (A.S.data?.levels || []).map((l) => [l.guid, l.name]);
    const mk = (name, ...kids) => { rows[name] = el('div', { className: 'bc-modelbar-row', 'data-mopts': name, hidden: true }, ...kids); bar.append(rows[name]); };
    mk('room', text('data-sp-rname', () => R.room.name, (v) => { R.room.name = v; }, t('f.name'), 14), text('data-sp-rnum', () => R.room.number, (v) => { R.room.number = v; }, t('f.number'), 6), useBox(), dlgBtn());
    mk('roomsep');
    mk('tagroom', lenPaper('data-sp-paper'), sel('data-sp-tlines', () => [...TAG_LINES.map((v) => [v, t('tag.lines.' + v)]), ['@formula', t('tag.lines.formula')]], () => (String(R.tag.lines).startsWith('f:') || R.tag.fxPending ? '@formula' : R.tag.lines), (v) => { if (v === '@formula') { R.tag.fxPending = true; R.tag.lines = tagFormulaLines(); } else { R.tag.fxPending = false; R.tag.lines = cleanTagLines(v); } }, t('f.second')), tagFormulaBox(), btn('data-sp-tagall', t('tag.allbtn'), () => tagAll('room')), btn('data-sp-arrange', t('arrange.btn'), arrangeRoomTags), chk('data-sp-keep', 'arrange.keep', () => R.keepMoved, (v) => { R.keepMoved = v; }));
    mk('area', sel('data-sp-scheme', schemes, () => R.area.scheme, (v) => { R.area.scheme = v; R.area.category = ''; }, t('f.scheme')), sel('data-sp-acat', () => catOptions(R.area.scheme), () => R.area.category, (v) => { R.area.category = v; }, t('f.category')), text('data-sp-aname', () => R.area.name, (v) => { R.area.name = v; }, t('f.name'), 14),
      text('data-sp-anum', () => R.area.number, (v) => { R.area.number = v; }, t('f.number'), 6), text('data-sp-atype', () => R.area.type, (v) => { R.area.type = v; }, t('f.type'), 10), dlgBtn());
    mk('areabound', sel('data-sp-bscheme', schemes, () => R.bound.scheme, (v) => { R.bound.scheme = v; }, t('f.scheme')), dlgBtn(),
      sel('data-sp-pick', () => [['draw', t('pick.draw')], ['centre', t('pick.centre')], ['face', t('pick.face')]], () => R.bound.pick, (v) => { R.bound.pick = v; R.chain = null; }, t('f.pick')));
    mk('tagarea', lenPaper('data-sp-apaper'), btn('data-sp-atagall', t('tag.allbtn'), () => tagAll('area')));
    mk('taglike', chk('data-sp-lplace', 'like.place', () => R.like.place, (v) => { R.like.place = v; }), chk('data-sp-lsize', 'like.size', () => R.like.size, (v) => { R.like.size = v; }),
      sel('data-sp-lscope', () => [['view', t('like.scope.view')], ['selection', t('like.scope.selection')]], () => R.like.scope, (v) => { R.like.scope = v; R.like.nudged = false; if (A.pv?.() && A.S.on) A.buildScene(); }, t('like.scope')),
      chk('data-sp-lreplace', 'like.replace', () => R.like.replace, (v) => { R.like.replace = v; }),
      btn('data-sp-lnudge', t('like.nudge'), () => { R.like.nudged = true; syncRows(); A.buildScene(); }), btn('data-sp-lapply', t('like.apply'), likeApply),
      el('span', { className: 'bc-sub', 'data-sp-linfo': '' }, ''));
    mk('shaft', sel('data-sp-base', levels, () => R.shaft.base || levelGuid(), (v) => { R.shaft.base = v; }, t('f.base')), lenIn('data-sp-baseoff', () => R.shaft.baseOffset, (mm) => { R.shaft.baseOffset = mm; }, t('f.baseoff'), { any: true }),
      sel('data-sp-top', levels, () => R.shaft.top || (A.S.data?.levels.at(-1)?.guid), (v) => { R.shaft.top = v; }, t('f.top')), lenIn('data-sp-topoff', () => R.shaft.topOffset, (mm) => { R.shaft.topOffset = mm; }, t('f.topoff'), { any: true }));
    mk('vopening', sel('data-sp-cut', () => [['floor', t('cut.floor')], ['ceiling', t('cut.ceiling')], ['roof', t('cut.roof')]], () => R.vop.cut, (v) => { R.vop.cut = v; }, t('f.cut')));
    // the way to give the outline, Arc and Finish, at the end of each of the two rows
    for (const name of ['shaft', 'vopening']) rows[name].append(...sk.controls(() => { if (sketching()) { finishSketch(); A.drawOverlay(); } }));
    mk('mgroup', text('data-sp-gname', () => R.group.name, (v) => { R.group.name = v; const g = groupOfSelection(); if (g && v.trim()) { A.commit(OP.renameGroupOp(g.guid, v.trim()), meta('group', 'renamed', A.selectedKeys())); R.group.name = ''; } }, t('f.gname'), 14),
      btn('data-sp-gmake', t('group.makebtn'), makeGroupNow),
      btn('data-sp-gplace', t('group.placebtn'), () => { const g = groupOfSelection(); if (!g) { say('group.pickone'); return; } const why = groupWhy(g); if (why) { say(why.replace('spaces.', '')); return; } R.group.placing = g.guid; hintNow(); }),
      btn('data-sp-gadd', t('group.addbtn'), () => { const g = lastGroup(); const extra = pickedGuids(); if (!g || !extra.length) { say('group.pickone'); return; } A.commit(OP.addToGroupOp(g.guid, extra), meta('group', 'changed', A.selectedKeys())); }),
      btn('data-sp-gungroup', t('group.ungroupbtn'), () => { const g = groupOfSelection(); if (!g) { say('group.pickone'); return; } A.commit(OP.ungroupOp([g.guid]), meta('group', 'changed', A.selectedKeys())); say('group.ungrouped', { name: g.name }); }),
      el('span', { className: 'bc-sub', 'data-sp-ginfo': '' }, ''));
  }
  /** MW.1024: the Use box of the Room tool: the project's uses (the load takedown's list), or typed. */
  function useBox() {
    const i = el('input', { type: 'text', className: 'bc-input', size: 12, maxlength: '60', list: 'bc-sp-uses', 'data-sp-ruse': '', 'aria-label': t('f.use') });
    i.addEventListener('input', () => { R.room.use = i.value; });
    i._get = () => R.room.use;
    return el('label', { className: 'bc-mb-field' }, el('span', {}, t('f.use') + ' '), i, el('datalist', { id: 'bc-sp-uses' }));
  }
  const openDialog = () => { if (A.ed() && level()) openAreaDialog({ A, R, t, level, meta, read: () => { read(); syncRows(); } }); };
  function lenPaper(attr) {
    const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 5, [attr]: '', 'aria-label': t('f.paper') });
    i.addEventListener('change', () => { const v = Number(String(i.value).replace(',', '.').replace(/[^\d.]/g, '')); if (v >= 0.5 && v <= 50) R.tag.paper = v; else say('tag.paperrange'); syncRows(); });
    i._get = () => String(R.tag.paper);
    return el('label', { className: 'bc-mb-field' }, el('span', {}, t('f.paper') + ' '), i, el('span', {}, ' mm'));
  }
  function likeInfo() {
    const info = rows.taglike?.querySelector('[data-sp-linfo]');
    if (!info) return;
    if (A.S.tool !== 'taglike') return;
    const plan = likePlanNow(), tag = R.tags.find((x) => x.guid === R.like.example);
    if (!plan || !tag) { info.textContent = t('like.info.none'); return; }
    const n = plan.items.filter((i) => !i.existing).length, m = plan.items.length - n, bad = R.like.bad.size;
    info.textContent = t('like.info', { x: L(tag.offset[0]), y: L(tag.offset[1]), size: tag.paper, n, m, k: bad, left: plan.left }) + (R.like.nudged && R.like.stuck ? ' ' + t('like.stuck', { n: R.like.stuck }) : '');
  }
  let lastG = null;
  const lastGroup = () => R.groups.find((g) => g.guid === lastG) || null;
  function groupWhy(g) { try { return copyProblem(describe(W(), g.members)); } catch (e) { return 'spaces.group.why.other'; } }
  function syncRows() {
    buildRows();
    for (const r of Object.values(rows)) for (const c of r.querySelectorAll('input, select')) {
      if (c._opts) { const want = c._opts(); if (JSON.stringify(want) !== JSON.stringify([...c.options].map((o) => [o.value, o.textContent]))) c.replaceChildren(...want.map(([v, l]) => el('option', { value: v }, l))); }
      if (c._get && document.activeElement !== c) c.value = c._get() ?? '';
      if (c._sync) c._sync();
    }
    if (rows.area) {   // MW.1024: a scheme with a category list offers it; one without keeps the typed type
      const has = catsOf(R.area.scheme).length > 0, cat = rows.area.querySelector('[data-sp-acat]'), typ = rows.area.querySelector('[data-sp-atype]');
      if (cat) cat.parentElement.hidden = !has;
      if (typ) typ.parentElement.hidden = has;
    }
    const uses = document.getElementById('bc-sp-uses');
    if (uses) uses.replaceChildren(...R.useList.map((u) => el('option', { value: u })));
    likeInfo();
    const g = A.S.tool === 'mgroup' ? groupOfSelection() : null;
    if (g) lastG = g.guid;
    const info = rows.mgroup?.querySelector('[data-sp-ginfo]');
    if (info) info.textContent = g ? t('group.info', { name: g.name, n: g.members.length, k: R.groups.filter((x) => x.definition === g.definition).length }) : '';
  }

  // ------------------------------------------------------------------------------------------------------------- the plan
  const seg = (a, b) => [a[0], a[1], b[0], b[1]];
  const ring = (p) => p.map((q, i) => seg(q, p[(i + 1) % p.length]));
  function tagSymbol(tag, target, scale, areaText, key, facts = null) {
    const ts = tagStyle()[tag.kind === 'room' ? 'room' : 'area'], lns = tag.kind === 'room' && ts.second ? ts.second : tag.lines;   // MW.638: the project's room tag second line, when it sets one
    const formula = tag.kind === 'room' && String(lns).startsWith('f:') && facts ? roomFormulaText({ name: target.name, number: target.number, area: facts.area, perimeter: facts.perimeter, height: heightOf(A.S.level), props: R.roomProps?.get(target.guid), ownUnits: ownOf(target) }, lns, A.units()) : '';
    const lines = tagLines(target, { area: areaText, size: tag.kind === 'room' ? sizeOf(target) : '', second: lns, formula }), sz = tagSize(lines, tag.paper, scale || 100);
    const by = previewOf(key);   // MW.1706: tags dragged together
    const at0 = R.dragTag && R.dragTag.guid === tag.guid && R.dragTag.at ? R.dragTag.at : [target.seed[0] + tag.offset[0] + (by?.[0] || 0), target.seed[1] + tag.offset[1] + (by?.[1] || 0)];
    const y0 = at0[1] + (lines.length - 1) * sz.gap / 2;
    const frame = ts.shape !== 'none' ? frameSegments(ts.shape, at0[0], at0[1], sz.w / 2, sz.h / 2) : [];   // MW.638: the frame is part of the symbol, so sheets, PDF and DXF carry it
    const sym = { key, lines: frame, tagFrame: true, thin: [], printText: true, texts: lines.map((text, i) => ({ p: [at0[0], y0 - i * sz.gap], h: i === 0 ? sz.hgt : sz.hgt * 0.85, text })), box: [at0[0] - sz.w / 2, at0[1] - sz.h / 2, at0[0] + sz.w / 2, at0[1] + sz.h / 2], at: at0 };
    if (tag.leader) {   // MW.1283: a line from the tag's edge to a dot in its room
      const end = [target.seed[0] + tag.leader[0], target.seed[1] + tag.leader[1]], start = leaderStart(extentOf(sym), end), r = (scale || 100) * 0.4;
      if (start) { sym.lines = [...frame, [start[0], start[1], end[0], end[1]]]; sym.arcs = [{ c: end, r, a0: 0, a1: Math.PI * 2 }, { c: end, r: r / 2, a0: 0, a1: Math.PI * 2 }]; sym.leader = [start, end]; }
    }
    return sym;
  }
  function scene(sc) {
    if (sc.kind === 'rcp') return;
    const k = A.kb(), lv = A.S.level, scale = sc.scale || 100;
    const mine = SPACE_TOOLS.includes(A.S.tool);
    // boundary lines: separators long-dashed, area boundaries (shown while a room or area tool is in hand, or when picked) dotted
    const selKeys = new Set(A.selectedKeys());
    for (const b of R.bounds.filter((x) => x.storey === lv)) {
      if (b.kind === 'area' && !mine && !selKeys.has(k + b.id)) continue;
      sc.symbols.push({ key: k + b.id, lines: [], thin: [], dashed: [seg(b.a, b.b)], poly: [b.a, b.b, b.a], bound: b.kind });
    }
    // MW.1024: the color fill of this level's floor plan, and its legend
    const choice = R.fill.get(lv);
    if (choice) {
      const made = spaces().map((sp) => ({ use: R.uses.get(sp.id) || '', loop: A.S.loops && loopAt(A.S.loops.rooms, sp.seed) }));
      const opened = choice === 'use' ? importedHere().map((sp) => ({ use: R.uses.get(sp.id) || '', loop: { poly: sp.poly, holes: sp.holes, area: sp.area } })) : [];
      const areas = choice === 'use' ? [] : R.areas.filter((a) => a.storey === lv && a.enclosed && 'scheme:' + a.scheme === choice).map((a) => ({ ...a, loop: loopAt(areaLoopsHere(a.scheme), a.seed) })).filter((a) => a.loop);
      const f = fillsOf({ choice, t, fmtArea: (mm2) => fmtArea(mm2, A.units()), schemes: R.schemes, useColors: R.data.uses, allUses: R.useList, rooms: [...made, ...opened].filter((r) => r.loop), areas });
      sc.fills = f.fills; sc.fillLegend = f.legend;
    }
    // tags replace the plain label of the room they name
    const tagged = new Map(R.tags.filter((x) => x.storey === lv).map((x) => [x.target, x]));
    for (const sp of spaces()) {
      const tag = tagged.get(sp.guid);
      if (!tag) continue;
      const r = (sc.rooms || []).find((x) => x.key === k + sp.id), loop = A.S.loops && loopAt(A.S.loops.rooms, sp.seed);
      if (r) r.label = null;
      sc.symbols.push(tagSymbol(tag, sp, scale, loop ? fmtArea(loop.area, A.units()) : '', k + tag.id, loop ? { area: loop.area, perimeter: loop.perimeter } : null));
    }
    if (tagged.size) for (const sp of importedHere()) { const tag = tagged.get(sp.guid); if (tag) sc.symbols.push(tagSymbol(tag, sp, scale, sp.area > 0 ? fmtArea(sp.area, A.units()) : '', k + tag.id, { area: sp.area, perimeter: sp.perimeter })); }   // #1993
    for (const a of R.areas.filter((x) => x.storey === lv)) {
      const tag = tagged.get(a.guid), areaText = a.enclosed ? fmtArea(a.area, A.units()) : t('area.notenclosed');
      if (tag) sc.symbols.push(tagSymbol(tag, a, scale, areaText, k + tag.id));
      if (!mine && !selKeys.has(k + a.id)) continue;
      // while an area tool is in hand: the area itself can be picked (its outline) and an untagged one says what it is
      const loop = a.enclosed ? loopAt(areaLoopsHere(a.scheme), a.seed) : null;
      const sz = tagSize(['x'], 2, scale);
      sc.symbols.push({ key: k + a.id, lines: [], thin: [], roof: true, poly: loop ? loop.poly : [[a.seed[0] - 300, a.seed[1] - 300], [a.seed[0] + 300, a.seed[1] - 300], [a.seed[0] + 300, a.seed[1] + 300], [a.seed[0] - 300, a.seed[1] + 300]],
        texts: tag ? [] : [{ p: [a.seed[0], a.seed[1] - sz.gap * 2], h: sz.hgt, text: [a.number, a.name, areaText].filter(Boolean).join(' · ') }] });
    }
    // MW.85: the preview of Tag like this one: a dashed box and the text where each new tag would go, a cross on the ones that clash
    if (A.S.tool === 'taglike' && R.like.plan) {
      const sc2 = scale;
      R.like.plan.items.forEach((it, i) => {
        const b = boxOf(it, sc2), bad = R.like.bad.has(it.target), sz = tagSize(it.lines, it.paper, sc2), cx = it.seed[0] + it.offset[0], cy = it.seed[1] + it.offset[1];
        const y0 = cy + (it.lines.length - 1) * sz.gap / 2;
        sc.symbols.push({ key: -(900000 + i), lines: [], thin: bad ? [seg([b[0], b[1]], [b[2], b[3]]), seg([b[0], b[3]], [b[2], b[1]])] : [], dashed: ring([[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]),
          texts: it.lines.map((text, j) => ({ p: [cx, y0 - j * sz.gap], h: j === 0 ? sz.hgt : sz.hgt * 0.85, text })) });
      });
    }
    // shafts and vertical openings: their outline and a cross, on every level they cut (a shaft: every level in its range)
    const ls = A.S.data?.levels || [], me = ls.find((l) => l.id === lv);
    for (const s of R.shafts) {
      if (s.points.length < 3 || !me) continue;
      let here = s.storey === me.guid;
      if (s.kind === 'shaft') { const b = ls.find((l) => l.guid === s.base), tp = ls.find((l) => l.guid === s.top); here = !!(b && tp && me.elevation >= Math.min(b.elevation + s.baseOffset, tp.elevation + s.topOffset) - 1 && me.elevation <= Math.max(b.elevation + s.baseOffset, tp.elevation + s.topOffset) + 1); }
      if (!here) continue;
      const xs = s.points.map((q) => q[0]), ys = s.points.map((q) => q[1]), bx = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      const cross = s.points.length === 4 ? [seg(s.points[0], s.points[2]), seg(s.points[1], s.points[3])] : [[bx[0], bx[1], bx[2], bx[3]], [bx[0], bx[3], bx[2], bx[1]]];
      sc.symbols.push({ key: k + s.id, lines: ring(s.points), thin: s.kind === 'shaft' ? cross : [cross[0]], poly: s.points, shaft: s.kind });
    }
  }
  /** While Model Group is in hand a click is for elements: the lines, tags and outlines drawn here are shown but not picked. */
  function sceneFor(sc) {
    const n0 = sc.symbols.length;
    scene(sc);
    if (A.S.tool === 'mgroup') for (let i = n0; i < sc.symbols.length; i++) { delete sc.symbols[i].poly; delete sc.symbols[i].box; }
  }
  function overlay(o) {
    const tool = A.S.tool;
    if (!SPACE_TOOLS.includes(tool)) return;
    const h = R.hover;
    if (tool === 'room' || tool === 'tagroom') {
      const hit = h && roomAt(h);
      if (hit) { o.walls.push(hit.loop.poly); o.hud = { p: h, text: [hit.sp ? [hit.sp.number, hit.sp.name].filter(Boolean).join(' ') : '', fmtArea(hit.loop.area, A.units()), lenOfTarget(hit.sp)(hit.loop.perimeter), fmtVol(hit.loop.area * heightOf(A.S.level))].filter(Boolean).join('\n') }; }
    } else if (tool === 'area' || tool === 'tagarea') {
      const hit = h && (tool === 'area' ? areaAt(h, R.area.scheme) : schemesHere().map((s) => areaAt(h, s)).filter((x) => x?.area)[0]);
      if (hit) { o.walls.push(hit.loop.poly); o.hud = { p: h, text: [hit.area?.name || '', fmtArea(hit.loop.area, A.units())].filter(Boolean).join('\n') }; }
    } else if (tool === 'roomsep' || (tool === 'areabound' && R.bound.pick === 'draw')) {
      if (h) o.snap = { p: h, kind: 'free' };
      if (R.chain) { o.points.push(R.chain); if (h) { o.lines.push(seg(R.chain, h)); o.hud = { p: h, text: L(Math.hypot(h[0] - R.chain[0], h[1] - R.chain[1])) }; } }
    } else if (tool === 'shaft' || tool === 'vopening') {
      sk.overlay(o, h, L);
    } else if (tool === 'mgroup' && R.group.placing && h) {
      const g = R.groups.find((x) => x.guid === R.group.placing);
      if (g) { try { const d = describe(W(), g.members); if (d.box) { const dx = h[0] - g.origin[0], dy = h[1] - g.origin[1]; o.walls.push([[d.box[0] + dx, d.box[1] + dy], [d.box[2] + dx, d.box[1] + dy], [d.box[2] + dx, d.box[3] + dy], [d.box[0] + dx, d.box[3] + dy]]); } } catch (e) { /* nothing to show */ } }
    }
  }

  const tagHit = (p) => {
    const keys = A.selectedKeys(), k = A.kb();
    if (keys.length !== 1) return null;
    const tag = R.tags.find((x) => k + x.id === keys[0]);
    if (!tag) return null;
    const target = tag.kind === 'area' ? R.areas.find((a) => a.guid === tag.target) : spaces().find((s) => s.guid === tag.target) || importedHere().find((s) => s.guid === tag.target);
    if (!target) return null;
    if (!target) return null;
    const sym = tagSymbol(tag, target, A.viewRange?.()?.scale || 100, '0', 0);
    return p[0] >= sym.box[0] && p[0] <= sym.box[2] && p[1] >= sym.box[1] && p[1] <= sym.box[3] ? { tag, target, grab: [p[0] - sym.at[0], p[1] - sym.at[1]] } : null;
  };

  // MW.1706: the tags of this level as tag-arrange-ui.js lines them up: the drawn box (without the leader) and the drawn leader
  registerTagStore('spaces', () => {
    const k = A.kb(), lv = A.S.level, scale = viewScale(), here = [...spaces(), ...importedHere()], out = [];
    if (A.S.kind === 'rcp') return out;
    for (const tag of R.tags.filter((x) => x.storey === lv)) {
      const target = tag.kind === 'area' ? R.areas.find((a) => a.guid === tag.target) : here.find((s) => s.guid === tag.target);
      if (!target) continue;
      const sym = tag.kind === 'area' ? tagSymbol({ ...tag }, target, scale, target.enclosed ? fmtArea(target.area, A.units()) : t('area.notenclosed'), '0') : symbolOf(tag, target, scale);
      const b = extentOf({ ...sym, lines: sym.leader ? sym.lines.slice(0, -1) : sym.lines });
      out.push({
        key: k + tag.id, store: 'tag', guid: tag.guid, kind: tag.kind, leader: tag.leader, rings: tag.kind === 'room' ? roomRings(target) : null,
        pos: [target.seed[0] + tag.offset[0], target.seed[1] + tag.offset[1]],
        box: [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]],
        at: (by) => {
          if (!tag.leader) return null;
          const c = [sym.at[0] + by[0], sym.at[1] + by[1]], tip = [target.seed[0] + tag.leader[0], target.seed[1] + tag.leader[1]];
          const moved = [b[0] + by[0], b[1] + by[1], b[2] + by[0], b[3] + by[1]];
          return leaderStart(moved, tip) ? { from: c, tip } : null;
        },
      });
    }
    return out;
  });
  let extSelf = null;
  A = modelUi.extend(extSelf = {
    tools: SPACE_TOOLS,
    hint: (name) => 'spaces.hint.' + name,
    typed: () => false,
    classes: /^Ifc(VirtualElement|Annotation|Group|Space)$/,
    move(p, e) {
      const tool = A.S.tool;
      R.hover = tool === 'roomsep' || (tool === 'areabound' && R.bound.pick === 'draw') ? at(p, e, R.chain) : tool === 'shaft' || tool === 'vopening' ? at(p, e, R.pts.at(-1) || null) : p;
    },
    click(p, e) {
      const tool = A.S.tool;
      if (!level()) return;
      // a field of the row keeps the keyboard after a click on the plan (the canvas takes no focus): give it back, so Enter and Esc reach the tool
      { const f = document.activeElement; if (f && f !== document.body && f.closest?.('[data-mopts]')) f.blur(); }
      if (tool === 'room') clickRoom(p);
      else if (tool === 'roomsep') clickLine(p, e, 'room');
      else if (tool === 'areabound') { if (R.bound.pick === 'draw') clickLine(p, e, 'area'); else clickPickWall(p, e); }
      else if (tool === 'area') clickArea(p);
      else if (tool === 'tagroom') clickTag(p, 'room');
      else if (tool === 'tagarea') clickTag(p, 'area');
      else if (tool === 'taglike') clickLike(p);
      else if (tool === 'shaft' || tool === 'vopening') sk.click(p, at(p, e, R.pts.at(-1) || null)); else if (tool === 'mgroup') {
        if (R.group.placing) { placeGroupAt(p); return; }
        // a click picks the whole group the element is in (or adds / takes the element with Ctrl or Shift, to gather members)
        const key = e && e.clientX !== undefined ? A.pv().hit(e.clientX, e.clientY) : null;
        if (key === null) { A.host.select([]); syncRows(); return; }
        const g = R.groups.find((x) => x.members.some((id) => A.kb() + id === key));
        // what this tool picked last is kept here: a layout may clear the pick as the pointer goes down, before the click is heard
        const cur = new Set(A.selectedKeys().length ? A.selectedKeys() : R.group.keys || []);
        if (e && (e.ctrlKey || e.metaKey || e.shiftKey)) { if (cur.has(key)) cur.delete(key); else cur.add(key); R.group.keys = [...cur]; }
        else R.group.keys = g ? membersKeys(g) : [key];
        A.host.select(R.group.keys);
        { const keep = R.group.keys; setTimeout(() => { if (A.S.tool === 'mgroup' && R.group.keys === keep && A.selectedKeys().join() !== keep.join()) { A.host.select(keep); syncRows(); } }, 0); }   // a ribbon layout's own click picks one element after this: the gathered pick is put back
        syncRows();
      }
      hintNow();
    },
    dbl() { if (A.S.tool === 'shaft' || A.S.tool === 'vopening') finishSketch(); else if (R.chain) { R.chain = null; hintNow(); } },
    key(e) {
      const tool = A.S.tool;
      if ((tool === 'shaft' || tool === 'vopening') && e.key === 'Enter' && R.items.length) { finishSketch(); return true; }
      if ((tool === 'shaft' || tool === 'vopening') && e.key === 'Backspace' && sk.backspace()) { hintNow(); return true; }
      if ((tool === 'roomsep' || tool === 'areabound') && e.key === 'Enter' && R.chain) { R.chain = null; hintNow(); return true; }
      if (tool === 'mgroup' && e.key === 'Enter' && !R.group.placing) { makeGroupNow(); return true; }
      return false;
    },
    escape() {
      const tool = A.S.tool;
      if ((tool === 'shaft' || tool === 'vopening') && sk.dropArc()) { hintNow(); return true; }
      if (rd.active(tool)) { sk.clear(); rd.cancel(A); return true; }
      if ((tool === 'shaft' || tool === 'vopening') && R.items.length) { sk.clear(); hintNow(); return true; }
      if ((tool === 'roomsep' || tool === 'areabound') && R.chain) { R.chain = null; hintNow(); return true; }
      if (tool === 'mgroup' && R.group.placing) { R.group.placing = null; hintNow(); return true; }
      return false;
    },
    toolChanged(name) {
      sk.clear(); R.arcOn = false; R.chain = null; R.hover = null; R.group.placing = null;
      R.group.keys = null;
      if (SPACE_TOOLS.includes(name)) {
        const d = document.querySelector('[data-space-tools]'); if (d?.open) d.open = false;
        // Model Group with elements already picked: they become a group at once
        if (name === 'mgroup' && A.ed() && pickedGuids().length && !groupOfSelection()) makeGroupNow();
        hintNow();
      }
      syncRows();
      if (A.pv?.() && A.S.on) A.buildScene();   // area boundaries show only while one of these tools is in hand
    },
    refresh() {
      read(); syncRows();
      const kinds = A.root.querySelector('[data-msched-kind]');
      if (kinds && !kinds.querySelector('option[value="areas"]')) kinds.append(el('option', { value: 'areas', 'data-spaces': '' }, t('sched.areas')));
    },
    picked() { if (A.S.tool === 'mgroup') syncRows(); },
    scene: sceneFor, overlay,
    roomProps(d, kit) {
      const loop = kit.loop;
      if (loop) kit.rows.push(el('dt', {}, t('f.volume')), el('dd', { 'data-mp-rvol': '' }, fmtVol(loop.area * heightOf(d.storey))));
      const tag = R.tags.find((x) => x.target === d.guid);
      // MW.1024: the room's use, the one the load takedown reads and writes
      const id = d.id, use = el('input', { type: 'text', className: 'bc-input', value: R.uses.get(id) || '', maxlength: '60', list: 'bc-mp-uses', 'data-mp-ruse': '', 'aria-label': t('f.use') });
      use.addEventListener('change', () => A.commit(setRoomUse(d.guid, use.value), meta('room', 'changed', [A.kb() + id])));
      kit.rows.push(el('dt', {}, t('f.use')), el('dd', {}, use, el('datalist', { id: 'bc-mp-uses' }, ...R.useList.map((u) => el('option', { value: u })))));
      kit.rows.push(el('dt', {}, t('f.tag')), el('dd', {}, tag ? t('tag.has') : btn('data-mp-rtag', t('tag.addbtn'), () => A.commit(OP.placeTags([{ target: d.guid, paper: R.tag.paper }]), meta('tag.room', 'placed')))));
    },
    down(p) { const hit = tagHit(p); if (!hit) return false; R.dragTag = { guid: hit.tag.guid, grab: hit.grab, target: hit.target, at: null }; return true; },
    drag(p) { if (R.dragTag) { R.dragTag.at = [p[0] - R.dragTag.grab[0], p[1] - R.dragTag.grab[1]]; A.buildScene(); } },
    up(p, e, { moved, cancel }) {
      const d = R.dragTag; R.dragTag = null;
      if (!d) return;
      if (!d.at || !moved || cancel) { A.buildScene(); return; }
      const tag = R.tags.find((x) => x.guid === d.guid);
      A.commit(OP.moveTag(d.guid, { offset: [d.at[0] - d.target.seed[0], d.at[1] - d.target.seed[1]] }), meta('tag.' + (tag?.kind || 'room'), 'moved', A.selectedKeys()));
    },
    pick(key) {
      const k = A.kb();
      const b = R.bounds.find((x) => k + x.id === key);
      if (b) return { kind: 'bound', guid: b.guid, label: t(b.kind === 'area' ? 'areabound' : 'separator') };
      const a = R.areas.find((x) => k + x.id === key);
      if (a) return { kind: 'area', guid: a.guid, label: a.name || t('area') };
      const tg = R.tags.find((x) => k + x.id === key);
      if (tg) return { kind: 'tag', guid: tg.guid, label: t('tag.' + tg.kind) };
      const s = R.shafts.find((x) => k + x.id === key);
      if (s) return { kind: 'shaft', guid: s.guid, label: s.name || t(s.kind === 'shaft' ? 'shaft' : 'vopening') };
      return null;
    },
    props(items, kit) {
      const it = items[0], same = items.every((x) => x.kind === it.kind);
      if (!same) return null;
      const txt = (value, attr, fn) => { const i = el('input', { type: 'text', className: 'bc-input', value, [attr]: '' }); spellable(i, /name/.test(attr) ? 'words' : 'code'); i.addEventListener('change', () => { if (i.value.trim()) fn(i.value.trim()); else i.value = value; }); return i; };
      if (it.kind === 'bound') {
        const list = items.map((x) => R.bounds.find((b) => b.guid === x.guid)).filter(Boolean);
        if (!list.length) return null;
        const b = list[0];
        if (b.kind === 'area') kit.rows.push(el('dt', {}, t('f.scheme')), el('dd', {}, sname(b.scheme || 'gross')));
        kit.rows.push(el('dt', {}, t('f.length')), el('dd', { 'data-mp-blen': '' }, (kit.len || L)(list.reduce((s, x) => s + Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]), 0))));
        if (b.wall && b.wall !== '-') kit.rows.push(el('dt', {}, t('f.follows')), el('dd', {}, t('bound.follows.' + b.face)));
        return { title: items.length > 1 ? t('bound.many', { n: items.length }) : t(b.kind === 'area' ? 'areabound' : 'separator') };
      }
      if (items.length !== 1) return null;
      if (it.kind === 'area') {
        const a = R.areas.find((x) => x.guid === it.guid);
        if (!a) return null;
        const run = (ch) => A.commit(OP.changeAreaOp(a.guid, ch), kit.one(t('area')));
        kit.field(t('f.name'), txt(a.name, 'data-mp-aname', (v) => run({ name: v })));
        kit.field(t('f.number'), txt(a.number, 'data-mp-anum', (v) => run({ number: v })));
        if (catsOf(a.scheme).length) {   // MW.1024
          const known = catsOf(a.scheme).some((c) => c.code === a.category);
          kit.field(t('f.category'), kit.select(catOptions(a.scheme), known ? a.category : '', 'data-mp-acat', (v) => run({ category: v })));
        } else kit.field(t('f.type'), txt(a.type, 'data-mp-atype', (v) => run({ type: v })));
        kit.rows.push(el('dt', {}, t('f.scheme')), el('dd', { 'data-mp-ascheme': '' }, sname(a.scheme)), el('dt', {}, t('f.area')), el('dd', { 'data-mp-aarea': '' }, a.enclosed ? fmtArea(a.area, A.units()) : t('area.notenclosed')),
          el('dt', {}, t('f.perimeter')), el('dd', {}, a.enclosed ? (kit.len || L)(a.perimeter) : ''));
        if (!a.enclosed) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub', 'data-mp-aopen': '' }, t('area.open', { scheme: sname(a.scheme) })));
        if (!R.tags.some((x) => x.target === a.guid)) kit.field(t('f.tag'), kit.button(t('tag.addbtn'), 'data-mp-atag', () => A.commit(OP.placeTags([{ target: a.guid, paper: R.tag.paper }]), meta('tag.area', 'placed'))));
        return { title: t('area') };
      }
      if (it.kind === 'tag') {
        const tg = R.tags.find((x) => x.guid === it.guid);
        if (!tg) return null;
        const p = el('input', { type: 'text', className: 'bc-input bc-num', value: String(tg.paper), 'data-mp-tpaper': '', size: 5 });
        p.addEventListener('change', () => { const v = Number(String(p.value).replace(',', '.')); if (v >= 0.5 && v <= 50) A.commit(OP.moveTag(tg.guid, { paper: v }), kit.one(t('tag.' + tg.kind))); else { say('tag.paperrange'); p.value = String(tg.paper); } });
        kit.field(t('f.paper') + ' (mm)', p);
        if (tg.kind === 'room') {   // 0.14 (#2595): what follows the number and the name; one undo step
          const sl = el('select', { className: 'bc-input field-cc', 'data-mp-tlines': '', title: t('tag.lines.title') }, ...TAG_LINES.map((v) => el('option', { value: v }, t('tag.lines.' + v))));
          const FX = '@formula', curF = formulaOf(cleanTagLines(tg.lines));   // MW.564: Formula = a worked-out line, the schedule's formula language
          sl.append(el('option', { value: FX }, t('tag.lines.formula')));
          sl.value = curF !== null ? FX : cleanTagLines(tg.lines);
          const fx = el('input', { type: 'text', className: 'bc-input', value: curF || '', maxLength: 500, placeholder: 'area / 1.5', 'data-mp-tformula': '', hidden: curF === null, 'aria-label': t('tag.formula.label'), title: t('tag.formula.fields', { fields: ROOM_FORMULA_FIELDS.join(', ') }) });
          const msg = el('span', { className: 'bc-muted', 'data-mp-tformula-note': '', role: 'status' });
          const trySave = () => {
            const bad = fx.value.trim() ? roomFormulaProblem(fx.value, A.units()) : { code: 'empty' };
            if (bad) { msg.textContent = formulaWords(bad, (k, v) => A.t(k, v)); return; }
            msg.textContent = ''; A.commit(OP.moveTag(tg.guid, { lines: 'f:' + fx.value.trim() }), kit.one(t('tag.' + tg.kind)));
          };
          sl.addEventListener('change', () => { if (sl.value === FX) { fx.hidden = false; fx.focus(); if (fx.value.trim()) trySave(); return; } A.commit(OP.moveTag(tg.guid, { lines: sl.value }), kit.one(t('tag.' + tg.kind))); });
          fx.addEventListener('change', trySave);
          kit.field(t('f.second'), sl);
          kit.field(t('tag.formula.label'), el('span', {}, fx, msg));
        }
        kit.rows.push(el('dt', {}, t('f.says')), el('dd', { 'data-mp-ttext': '' }, tg.text.split('\n').join(' · ')));
        kit.field('', kit.button(t('tag.centre'), 'data-mp-tcentre', () => A.commit(OP.moveTag(tg.guid, { offset: [0, 0] }), kit.one(t('tag.' + tg.kind)))));
        return { title: t('tag.' + tg.kind) };
      }
      if (it.kind === 'shaft') {
        const s = R.shafts.find((x) => x.guid === it.guid);
        if (!s) return null;
        const run = (ch) => A.commit(OP.changeShaftOp(s.guid, ch), kit.one(t(s.kind === 'shaft' ? 'shaft' : 'vopening')));
        const ls = (A.S.data?.levels || []).map((l) => [l.guid, l.name]);
        kit.field(t('f.name'), txt(s.name, 'data-mp-sname', (v) => run({ name: v })));
        if (s.kind === 'shaft') {
          kit.field(t('f.base'), kit.select(ls, s.base, 'data-mp-sbase', (v) => run({ base: v })));
          kit.field(t('f.baseoff'), kit.lenInput(s.baseOffset, 'data-mp-sbaseoff', (mm) => run({ baseOffset: mm }), { any: true }));
          kit.field(t('f.top'), kit.select(ls, s.top, 'data-mp-stop', (v) => run({ top: v })));
          kit.field(t('f.topoff'), kit.lenInput(s.topOffset, 'data-mp-stopoff', (mm) => run({ topOffset: mm }), { any: true }));
        }
        kit.rows.push(el('dt', {}, t('f.outline')), el('dd', { 'data-mp-sarea': '' }, fmtArea(absArea(s.points), A.units())), el('dt', {}, t('f.cuts')), el('dd', { 'data-mp-scuts': '' }, t('shaft.cutsn', { n: new Set(s.openings.map((o) => o.host)).size })),
          el('dt', {}, t('f.deducted')), el('dd', { 'data-mp-sded': '' }, fmtArea(s.openings.reduce((x, o) => x + o.area, 0), A.units())));
        kit.field('', kit.button(A.t('model.ce.redraw'), 'data-mp-olredraw', () => redrawShaft(s)));
        return { title: t(s.kind === 'shaft' ? 'shaft' : 'vopening') };
      }
      return null;
    },
    remove(items) {
      const of = (kind) => items.filter((x) => x.kind === kind).map((x) => x.guid);
      const ops = [of('bound').length && OP.removeBounds(of('bound')), of('area').length && OP.removeAreas(of('area')), of('tag').length && OP.removeTags(of('tag')), of('shaft').length && OP.removeShaftsOp(of('shaft'))].filter(Boolean);
      return (ed) => { let r = null; for (const o of ops) { const r2 = o(ed); r = r ? { ...r2, journal: A.mergeJournals(r.journal, r2.journal) } : r2; } return r || { id: null, ids: [] }; };
    },
    schedules() {
      const lv = new Map((A.S.data?.levels || []).map((l) => [l.id, l.name]));
      const list = R.areas.slice().sort((a, b) => a.scheme.localeCompare(b.scheme) || String(lv.get(a.storey)).localeCompare(String(lv.get(b.storey))) || a.number.localeCompare(b.number, undefined, { numeric: true }));
      const total = list.reduce((s, a) => s + a.area, 0);
      R.schedList = list;
      const sum = areaSums(list, R.schemes, (A.S.data?.levels || []).map((l) => ({ id: l.id, name: l.name })));
      const cats = list.some((a) => catsOf(a.scheme).length);   // MW.1024: the Category column only when a scheme has a list
      const row = (a) => [sname(a.scheme), a.number, a.name, a.type, lv.get(a.storey) || '', a.enclosed ? fmtArea(a.area, A.units()) : t('area.notenclosed'), a.enclosed ? lenFor(A.S.data?.ownUnits, A.units(), L)(a.id)(a.perimeter) : '', ...(cats ? [catsOf(a.scheme).some((c) => c.code === a.category) ? a.category : ''] : [])];
      const sumRow = (x) => [sname(x.scheme), '', t('sum.' + x.kind, { code: x.code, name: x.name || (x.kind === 'category' ? t('cat.none') : '') }).replace(/\s+/g, ' ').trim(), '', x.level === null ? t('sum.all') : lv.get(x.level) || '', fmtArea(x.area, A.units()), '', x.code];
      return { areas: { title: t('sched.areas'), head: [t('f.scheme'), t('f.number'), t('f.name'), t('f.type'), t('sched.level'), t('f.area'), t('f.perimeter'), ...(cats ? [t('f.category')] : [])],
        rows: [...list.map(row), ...sum.map(sumRow)],
        nums: [...list.map((a) => [a.area, a.perimeter]), ...sum.map((x) => [x.area, 0])], total: [t('sched.total'), '', '', '', '', fmtArea(total, A.units()), '', ...(cats ? [''] : [])], note: t('sched.areas.note') } };
    },
    scheduleKeys: (name, i) => (name === 'areas' && R.schedList?.[i] ? [A.kb() + R.schedList[i].id] : []),
  });
  // In the ribbon layouts the plan's own key handler is off (model-ui.js: ws-active) and the layout's Esc ends the tool. These tools
  // need Enter (finish), Backspace (one corner back) and a first Esc that drops only what is half drawn, there as in classic.
  const X = () => extSelf;
  window.addEventListener('keydown', (e) => {
    if (!A.S.on || !A.root.classList.contains('ws-active') || !SPACE_TOOLS.includes(A.S.tool) || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable="true"], dialog') || document.querySelector('dialog[open]')) return;
    const did = e.key === 'Escape' ? X().escape() : (e.key === 'Enter' || e.key === 'Backspace') ? X().key(e) : false;
    if (did) { e.preventDefault(); e.stopImmediatePropagation(); A.drawOverlay(); }
  }, true);
  // the words on the buttons, the CadCraft icon set (DU.1) when it is loaded
  { const b = document.querySelector('[data-sp-areamenu]'); if (b) { b.title = t('dlg.title'); const sp = b.querySelector('span'); if (sp) sp.textContent = t('dlg.open'); } }
  const sum = document.querySelector('[data-space-tools] > summary');
  if (sum) { sum.title = t('menu.title'); const sp = sum.querySelector('span'); if (sp) sp.textContent = t('menu'); }
  for (const name of SPACE_TOOLS) { const b = document.querySelector(`[data-mtool="${name}"]`); if (b) { b.title = t('tool.' + name + '.title'); const sp = b.querySelector('span'); if (sp) sp.textContent = t('tool.' + name); } }
  const icons = () => { const set = globalThis.ccIconSet; if (!set?.node) return; for (const i of document.querySelectorAll('[data-space-tools] i[data-ccic]')) { const n = set.node(i.dataset.ccic); if (n) { n.dataset.ccic = i.dataset.ccic; i.replaceWith(n); } } };
  icons(); globalThis.addEventListener?.('cc-icon-set', icons);
  buildRows();
  // grips on a picked shaft (on every level it passes) or vertical opening: what it cuts is cut again in the same step
  outlineGrips(modelUi).add({
    find(api, key) {
      if (api.S.kind === 'rcp') return null;
      const k = api.kb(), ls = api.S.data?.levels || [], me = ls.find((l) => l.id === api.S.level);
      const s = R.shafts.find((x) => k + x.id === key);
      if (!s || !me || s.points.length < 3) return null;
      if (s.kind !== 'shaft') return s.storey === me.guid ? s : null;
      const b = ls.find((l) => l.guid === s.base), tp = ls.find((l) => l.guid === s.top);
      if (!b || !tp) return null;
      const z0 = b.elevation + s.baseOffset, z1 = tp.elevation + s.topOffset;
      return me.elevation >= Math.min(z0, z1) - 1 && me.elevation <= Math.max(z0, z1) + 1 ? s : null;
    },
    problem: (next, s) => shaftProblem(next, s.points),
    remove: removeCorner,
    few: 'model.err.ol.corners',
    op: (s, pts) => reshapeShaft(s.guid, pts),
    label: (tr, s) => tr(s.kind === 'shaft' ? 'spaces.shaft' : 'spaces.vopening'),
    after(api, s, pts) {
      let n = 0;
      try { n = cutsOf(W(), { ...s, points: pts }, hosts(), api.S.data.levels).length; } catch (e) { return null; }
      return () => say(s.kind === 'shaft' ? 'shaft.reshaped' : 'vopening.reshaped', { n });
    },
  });
  if (typeof window !== 'undefined') window.bimcraftSpaces = { state: R, read: () => { read(); return R; }, openDialog, tagAll, arrangeRoomTags, symbolOf, extentOf, makeGroupNow, finishSketch };
  return { state: R };
}
