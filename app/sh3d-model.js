/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: IFC file data and developer errors; every word a person reads comes from lang/en.json (sh3d.*). */
/**
 * sh3d-model.js (MW.1346): a home design (sh3d-read.js sh3dToModel) built as ordinary BimCraft elements: storeys, walls (curved and
 * sloped), doors and windows in their walls, rooms, floors and ceilings, furniture and lights with the file's own shapes, groups,
 * saved views, plan dimensions and notes, true north. No DOM: the whole building is made in a model of its own and returned as IFC
 * text, which the app opens like any IFC.
 *
 *   await sh3dToIfc(home, { WebIFC, IfcModel, title, levelName(i), viewName(kind, i), now }) → { text, report }
 *     report = { counts: {…}, items: { key: [GlobalId…] }, issues: [{ key, n, guids }], top: { pos, dir, fov } | null }
 */
import { newBuilding } from './new-model.js';
import { IfcEditor } from './ifc-edit.js';
import { op, settleFor } from './model-ops.js';
import { readLevels } from './model-levels.js';
import { addWall, readWalls } from './model-walls.js';
import { setWallShapeIn, putOpening } from './wall-shape.js';
import { regenWalls } from './model-walls.js';
import { addOpening } from './model-openings.js';
import { addFloor, addCeiling, storeyLoops, syncDerived, readDerived } from './model-slabs.js';
import { addBound } from './room-bounds.js';
import { loopAt, labelPoint, inPoly, area as loopArea, perim } from './model-rooms.js';
import { wallGeom } from './model-arcs.js';
import { saveMaterial, readMaterials } from './project-materials.js';
import { savePlanAnnoIn } from './plan-annos.js';
import { writeViewsIn } from './views-bim.js';
import { makeGroup } from './model-groups.js';
import { northOfAngle } from './plan-turn.js';
import { ids, val } from './ifc-util.js';

const D2R = Math.PI / 180;
const LUMENS_AT_FULL = 1600;   // the file's light power 0–1 → lumens: power × 1600 (0.5 is a common 800 lm bulb)
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

/** A short, stable name for a mesh (pieces with the same shape and colors share one type). */
function hashOf(mesh) {
  let a = 0x811c9dc5, b = 0x01000193;
  const eat = (n) => { a = Math.imul(a ^ n, 0x01000193) >>> 0; b = Math.imul(b ^ (n + 0x9e37), 0x85ebca6b) >>> 0; };
  for (const v of mesh.positions) eat(Math.round(v * 10) | 0);
  for (const i of mesh.indices) eat(i);
  for (const p of mesh.parts) eat(parseInt(p.color.slice(1), 16));
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

function itemOf(piece, ifcClass) {
  const { mesh, w, d } = piece, x = w / 2, y = d / 2;
  const parts = mesh.parts.map((p) => p.from + '-' + p.to + ' ' + p.color + (p.alpha < 1 ? '/' + p.alpha : '')).join(';');
  return {
    name: piece.name, uuid: 'sh3d-' + hashOf(mesh), version: '1', category: ifcClass === 'IfcLightFixture' ? 'electrical/lighting' : 'furniture', ifc: { class: ifcClass },
    body: { type: 'mesh', positions: mesh.positions, indices: mesh.indices },
    plan: { entities: [{ type: 'poly', closed: true, pts: [[-x, -y], [x, -y], [x, y], [-x, y]] }] },
    source_attrs: parts && parts.length <= 2000 ? { 'CC-RENDER-PARTS': parts } : {},
  };
}

/** w.place() keeps a journal of its own: join it to the run's so one Undo takes everything. */
function placeIn(w, item, opts) {
  const j = w.journal;
  w._psetIndex = null;
  const r = w.place(item, opts);
  for (const id of r.journal.created) j.created.push(id);
  for (const [id, line] of r.journal.before) if (!j.before.has(id) && !j.created.includes(id)) j.before.set(id, line);
  w.journal = j;
  return r;
}
const guidOfId = (w, id) => String(val(w.api.GetLine(w.mid, id, false).GlobalId));

/** Where a point sits along a wall: { s (mm from a), off (mm from the axis, + left), tan [x, y] }. */
function alongWall(wall, p) {
  if (!wall.bulge) {
    const u = [(wall.b[0] - wall.a[0]) / wall.len, (wall.b[1] - wall.a[1]) / wall.len], d = [p[0] - wall.a[0], p[1] - wall.a[1]];
    return { s: d[0] * u[0] + d[1] * u[1], off: -d[0] * u[1] + d[1] * u[0], tan: u };
  }
  const g = wallGeom(wall), N = 200;
  let best = null;
  for (let i = 0; i <= N; i++) {
    const s = (wall.len * i) / N, q = g.at(s, 0), dist = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (!best || dist < best.dist) best = { s, q, dist };
  }
  const T = g.tan(best.s);
  return { s: best.s, off: -(p[0] - best.q[0]) * T[1] + (p[1] - best.q[1]) * T[0], tan: T };
}

/** The wall a door or window stands in: its middle within half a thickness (and 25 mm) of the axis, turned along the wall. */
function hostOf(walls, piece) {
  const dir = [Math.cos(piece.rot * D2R), Math.sin(piece.rot * D2R)];
  let best = null;
  for (const wall of walls) {
    const at = alongWall(wall, [piece.x, piece.y]);
    if (at.s < 0 || at.s > wall.len) continue;
    const turn = Math.abs(dir[0] * at.tan[1] - dir[1] * at.tan[0]);
    if (turn > Math.sin((wall.bulge ? 20 : 10) * D2R)) continue;
    const reach = wall.t / 2 + 25;
    if (Math.abs(at.off) > reach) continue;
    if (!best || Math.abs(at.off) < Math.abs(best.at.off)) best = { wall, at };
  }
  return best;
}

/** The family that stands for a door or window of the file. */
function familyOf(piece) {
  const n = (piece.name + ' ' + piece.catalog).toLowerCase(), sashes = piece.sashes.length;
  if (piece.kind === 'door') {
    if (/garage/.test(n)) return 'door-garage';
    if (/slid|coulissant|schiebe/.test(n)) return 'door-sliding';
    if (/fold|accordion/.test(n)) return 'door-bifold';
    if (sashes >= 2) return /glaz|french|glass/.test(n) ? 'door-french' : 'door-double';
    return 'door-single';
  }
  if (/slid|coulissant|schiebe/.test(n)) return 'win-slider';
  return sashes ? 'win-casement' : 'win-fixed';
}

/** Hinge end ('a' = the end nearer the wall's start) and swing face, from the first sash, the mirroring and the turn. */
function swingOf(piece, at) {
  const sash = piece.sashes[0];
  if (!sash) return { hand: 'a', face: 'left' };
  const open = Math.abs(Math.sin(sash.end)) >= Math.abs(Math.sin(sash.start)) ? sash.end : sash.start;
  const L = sash.width * piece.w, mx = piece.mirrored ? -1 : 1;
  // in the piece's own plan axes (y down), then to north-up, then turned
  const hinge = [(sash.xAxis - 0.5) * piece.w * mx, (sash.yAxis - 0.5) * piece.d];
  const end = [hinge[0] + L * Math.cos(open) * mx, hinge[1] + L * Math.sin(open)];
  const c = Math.cos(piece.rot * D2R), s = Math.sin(piece.rot * D2R);
  const world = ([x, y]) => [x * c - -y * s, x * s + -y * c];
  const H = world(hinge), E = world(end), t = at.tan, n = [-t[1], t[0]];
  return { hand: H[0] * t[0] + H[1] * t[1] < 0 ? 'a' : 'b', face: (E[0] - H[0]) * n[0] + (E[1] - H[1]) * n[1] >= 0 ? 'left' : 'right' };
}

const RECT_CUT = /^\s*M\s*0[ ,]+0\s*(v\s*1\s*h\s*1\s*v\s*-1|h\s*1\s*v\s*1\s*h\s*-1|L\s*1[ ,]+0\s*(L\s*)?1[ ,]+1\s*(L\s*)?0[ ,]+1)\s*z?\s*$/i;

/** How much of a room's outline a found loop covers (0–1), from points spread over the outline. */
function samplesOf(poly) {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const out = [];
  for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) { const p = [x0 + ((i + 0.5) / 24) * (x1 - x0), y0 + ((j + 0.5) / 24) * (y1 - y0)]; if (inPoly(p[0], p[1], poly)) out.push(p); }
  return out.length ? out : [labelPoint(poly)];
}
const share = (pts, poly) => pts.reduce((n, p) => n + (inPoly(p[0], p[1], poly) ? 1 : 0), 0) / pts.length;
/** Is the edge of a room already along a wall? */
function onWall(walls, p, q) {
  const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  return walls.some((wall) => {
    const at = alongWall(wall, m);
    return at.s >= 0 && at.s <= wall.len && Math.abs(at.off) <= wall.t / 2 + 25 && Math.abs(((q[0] - p[0]) * at.tan[1] - (q[1] - p[1]) * at.tan[0]) / L) < 0.2;
  });
}

const compound = (deg) => {
  const sign = deg < 0 ? -1 : 1; let a = Math.abs(deg);
  const d = Math.floor(a); a = (a - d) * 60; const m = Math.floor(a); a = (a - m) * 60; const s = Math.floor(a);
  return [sign * d, sign * m, sign * s, sign * Math.min(999999, Math.round((a - s) * 1e6))];
};

/** Everything, inside one op run. */
function build(w, home, o, out) {
  const { counts, items, note } = out;
  const add = (key, g) => (items[key] ||= []).push(g);
  const levels = readLevels(w).sort((a, b) => a.elevation - b.elevation);
  const planes = levels.map((l) => l.id);
  counts.storeys = levels.length;

  // materials for the file's plain colors, made once each
  const made = new Set(readMaterials(w).map((m) => m.id));
  const material = (hex) => {
    const id = 'material-sh3d-' + hex.slice(1);
    if (!made.has(id)) { saveMaterial(w, { id, name: o.colorName(hex), category: 'Paint', color: hex, fill: 'none', fillColor: hex, defaultThickness: 1 }); made.add(id); }
    return id;
  };
  const colorElement = (id, hex) => {
    w.upsertPset(id, 'CadCraft_Render', [['Material', 'IFCLABEL', material(hex)]]);
    const style = w.surfaceStyle(o.colorName(hex), rgb(hex));
    for (const item of w.bodyItemsOf(id)) w.styleItem(item, style);
  };

  // ---- walls ----
  const wallIds = [];
  for (const x of home.walls) {
    const t = Math.min(2000, Math.max(2, Math.round(x.t * 10) / 10));
    const typeKey = Math.abs(t - 100) < 0.05 ? 'generic-100' : Math.abs(t - 200) < 0.05 ? 'generic-200' : 'generic-200@' + t;
    const height = Math.max(x.height, x.heightEnd);
    let r;
    try { r = addWall(w, { storey: planes[x.level], a: x.a, b: x.b, bulge: x.bulge, typeKey, height }); } catch (e) { note('badwall'); wallIds.push(null); continue; }
    wallIds.push(r);
    counts.walls++; add('walls', r.guid);
    if (x.bulge) { counts.curved++; add('curved', r.guid); }
  }
  settleFor(w, planes);
  for (let i = 0; i < home.walls.length; i++) {
    const x = home.walls[i], r = wallIds[i];
    if (!r) continue;
    if (Math.abs(x.heightEnd - x.height) > 1) {
      const wall = readWalls(w).find((q) => q.guid === r.guid);
      try {
        if (x.bulge) throw new Error('arc');
        setWallShapeIn(w, wall, { profile: { top: [[0, x.height], [wall.len, x.heightEnd]] } });
        regenWalls(w, wall.storey, [r.guid]);
        counts.sloped++; add('sloped', r.guid);
      } catch (e) { note('slope', r.guid); }
    }
    // the wall's own left side (walking from its start) is its +Y face
    const rows = [];
    if (x.left) rows.push(['Material Y+', 'IFCLABEL', material(x.left)]);
    if (x.right) rows.push(['Material Y-', 'IFCLABEL', material(x.right)]);
    if (x.top) rows.push(['Material Z+', 'IFCLABEL', material(x.top)]);
    if (rows.length) w.upsertPset(r.id, 'CadCraft_Render', rows);
  }

  // ---- doors and windows ----
  const guidOfPiece = new Array(home.pieces.length).fill(null);
  const walls = readWalls(w);
  const free = [];
  home.pieces.forEach((piece, i) => {
    if (piece.kind !== 'door' && piece.kind !== 'window') return;
    const host = hostOf(walls.filter((x) => x.storey === planes[piece.level]), piece);
    if (!host) { free.push(i); return; }
    const { wall, at } = host;
    const width = piece.w, sill = Math.max(0, piece.z);
    let height = piece.h;
    if (sill + height > wall.height) { if (sill + height > wall.height + 5) note('clipped', wall.guid); height = wall.height - sill; }
    const offset = Math.max(0, Math.min(wall.len - width, at.s - width / 2));
    if (height < 50 || width > wall.len) { free.push(i); return; }
    try {
      if (piece.cutShape && !RECT_CUT.test(piece.cutShape)) {   // our families cannot stand for it: a plain opening with the file's shape in it
        const g = val(w.guid());
        putOpening(w, wall, { offset, width, height, sill: sill + wall.baseOffset }, g);
        regenWalls(w, wall.storey, [wall.guid]);
        const r = placeIn(w, itemOf(piece, piece.kind === 'door' ? 'IfcDoor' : 'IfcWindow'), { storey: planes[piece.level], x: piece.x, y: piece.y, z: piece.z, rot: piece.rot });
        guidOfPiece[i] = guidOfId(w, r.id);
        note('owncut', guidOfPiece[i]);
      } else {
        const typeKey = familyOf(piece), swing = swingOf(piece, at);
        const door = piece.kind === 'door';
        if (door && sill > 50) note('doorsill', wall.guid);
        const r = addOpening(w, { wall: wall.guid, typeKey, offset, width, height, sill, hand: swing.hand, face: swing.face });
        regenWalls(w, wall.storey, [wall.guid]);
        guidOfPiece[i] = r.guid;
        const line = w.touch(r.id);
        line.Name = w.L(piece.name); w.write(line);
      }
      counts[piece.kind === 'door' ? 'doors' : 'windows']++;
      add(piece.kind === 'door' ? 'doors' : 'windows', guidOfPiece[i]);
    } catch (e) { free.push(i); }
  });

  // ---- rooms, floors, ceilings ----
  settleFor(w, planes);
  const roomIds = [];
  home.levels.forEach((level, li) => {
    const storey = planes[li], mine = home.rooms.filter((r) => r.level === li);
    const here = readWalls(w).filter((x) => x.storey === storey);
    if (mine.length) {
      const L = storeyLoops(w, storey);
      for (const room of mine) {
        const pts = samplesOf(room.poly);
        if (L.rooms.some((l) => share(pts, l.poly) > 0.8 && Math.abs(Math.abs(loopArea(l.poly)) - Math.abs(loopArea(room.poly))) < 0.15 * Math.abs(loopArea(room.poly)))) continue;
        let n = 0;
        room.poly.forEach((p, i) => {
          const q = room.poly[(i + 1) % room.poly.length];
          if (Math.hypot(q[0] - p[0], q[1] - p[1]) >= 10 && !onWall(here, p, q)) { try { addBound(w, { storey, a: p, b: q }); n++; } catch (e) { /* too short */ } }
        });
        if (n) note('bounds', null, n);
      }
    }
    syncDerived(w, storey);
    const L = storeyLoops(w, storey);
    const spaces = readDerived(w).spaces.filter((x) => x.storey === storey).map((sp) => ({ sp, loop: loopAt(L.rooms, sp.seed) })).filter((x) => x.loop);
    const taken = new Set();
    for (const room of mine) {
      const pts = samplesOf(room.poly);
      let best = null;
      for (const s of spaces) {
        if (taken.has(s.sp.id)) continue;
        const f = share(pts, s.loop.poly);
        if (f > 0.3 && (!best || f > best.f)) best = { s, f };
      }
      if (best) {
        taken.add(best.s.sp.id);
        const g = guidOfId(w, best.s.sp.id);
        if (room.name) { const line = w.touch(best.s.sp.id); line.LongName = w.L(room.name); w.write(line); }
        roomIds.push({ room, guid: g });
        counts.rooms++; add('rooms', g);
      } else note('roomlost');
    }
    if (spaces.length > taken.size) note('extrarooms', null, spaces.length - taken.size);

    for (const room of mine) {
      const poly = loopArea(room.poly) < 0 ? [...room.poly].reverse() : room.poly;
      const loop = () => ({ poly, holes: [], area: Math.abs(loopArea(poly)), perimeter: perim(poly) });
      const seed = labelPoint(poly);
      if (room.floorVisible) {
        try {
          const f = addFloor(w, { storey, seed, loop: loop(), thickness: Math.max(10, level.floorThickness), kind: 'wood' });
          if (room.floorColor) colorElement(f.id, room.floorColor);
          add('floors', f.guid);
        } catch (e) { note('floor'); }
      }
      if (room.ceilingVisible) {
        try {
          const c = addCeiling(w, { storey, mode: 'outline', points: poly, height: level.height - 12.7 });
          if (room.ceilingColor) colorElement(c.id, room.ceilingColor);
          add('ceilings', c.guid);
        } catch (e) { note('ceiling'); }
      }
    }
  });

  // ---- furniture and lights (and doors and windows that stand in no wall) ----
  home.pieces.forEach((piece, i) => {
    const opening = piece.kind === 'door' || piece.kind === 'window';
    if (opening && !free.includes(i)) return;
    const cls = piece.kind === 'light' ? 'IfcLightFixture' : piece.kind === 'door' ? 'IfcDoor' : piece.kind === 'window' ? 'IfcWindow' : 'IfcFurniture';
    let r;
    try { r = placeIn(w, itemOf(piece, cls), { storey: planes[piece.level], x: piece.x, y: piece.y, z: piece.z, rot: piece.rot }); } catch (e) { note('badpiece'); return; }
    const g = guidOfPiece[i] = guidOfId(w, r.id);
    if (piece.reason) note('model-' + piece.reason, g);
    if (opening) { note('nowall', g); counts[piece.kind === 'door' ? 'doors' : 'windows']++; add(piece.kind === 'door' ? 'doors' : 'windows', g); }
    else if (piece.kind === 'light') {
      counts.lights++; add('lights', g);
      const src = piece.sources.length ? piece.sources : [{ fx: 0.5, fy: 0.5, fz: 0, color: null }];
      const lumens = Math.max(1, Math.round((piece.power * LUMENS_AT_FULL) / src.length));
      const c = Math.cos(piece.rot * D2R), s = Math.sin(piece.rot * D2R);
      src.forEach((q, k) => {
        // the source as an offset from the middle of the piece: mm along the model's east, north and up
        const lx = (q.fx - 0.5) * piece.w * (piece.mirrored ? -1 : 1), ly = (0.5 - q.fy) * piece.d, dz = (q.fz - 0.5) * piece.h;
        const dx = lx * c - ly * s, dy = lx * s + ly * c;
        let id = r.id;
        if (k) {   // each further source is a small lamp of its own where it sits
          const dot = { ...piece, name: piece.name + ' ' + (k + 1), w: 30, d: 30, h: 30, mesh: { positions: [-15, -15, 0, 15, -15, 0, 0, 15, 0, 0, 0, 30], indices: [0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3], parts: [] } };
          const lamp = placeIn(w, itemOf(dot, 'IfcLightFixture'), { storey: planes[piece.level], x: piece.x + dx, y: piece.y + dy, z: piece.z + q.fz * piece.h - 15, rot: piece.rot });
          id = lamp.id; add('lights', guidOfId(w, id));
        }
        w.upsertPset(id, 'CadCraft_Light', [['Kind', 'IFCLABEL', 'point'], ['Lumens', 'IFCREAL', lumens], ...(q.color ? [['Color', 'IFCLABEL', q.color]] : []), ['On', 'IFCBOOLEAN', piece.power > 0],
          ...(k ? [] : [['Offset', 'IFCLABEL', [dx, dy, dz].map((v) => Math.round(v)).join(' ')]])]);
      });
    } else { counts.furniture++; add('furniture', g); }
  });

  // ---- groups ----
  home.groups.forEach((group, gi) => {
    const members = home.pieces.map((p, i) => (p.group === gi ? guidOfPiece[i] : null)).filter(Boolean);
    if (!members.length) return;
    w.byGuid(members[0]);   // the writer's GlobalId list knows only the tools' own classes: tell it about the pieces
    for (const g of members) w.noteGuid(g, w.productByGuid(g));
    try { makeGroup(w, { name: group.name || o.viewName('group', gi), members }); counts.groups++; } catch (e) { note('group'); if (o.debug) console.error(e); }
  });

  // ---- plan dimensions and notes ----
  const guidOfLevel = (li) => levels[li].guid;
  for (const d of home.dimensions) {
    const level = guidOfLevel(d.level);
    try { savePlanAnnoIn(w, { kind: 'dim', view: 'plan:' + level, level, refs: [{ k: 'p', p: d.a }, { k: 'p', p: d.b }], axis: 'aligned', offset: d.offset }); counts.dimensions++; } catch (e) { note('dimension'); }
  }
  for (const l of home.labels) {
    const level = guidOfLevel(l.level);
    try { savePlanAnnoIn(w, { kind: 'text', view: 'plan:' + level, level, p: l.p, text: l.text.slice(0, 2000), rot: l.rot }); counts.labels++; } catch (e) { note('label'); }
  }

  // ---- views ----
  const views = [], used = new Set();
  const named = (base) => { let n = base || o.viewName('stored', views.length); for (let k = 2; used.has(n); k++) n = base + ' ' + k; used.add(n); return n; };
  for (const c of home.cameras) {
    const view = { pos: c.pos.map((v) => v / 1000), dir: c.dir, fov: c.fov };
    if (c.kind === 'top') out.top = view;
    else views.push({ name: named(c.kind === 'observer' ? o.viewName('observer') : c.name), ...view });
  }
  if (views.length) { writeViewsIn(w, { views }); counts.views = views.length; }

  // ---- north and the place on the earth ----
  if (home.north !== null) {
    const n = northOfAngle(home.north);
    for (const id of ids(w.api, w.mid, 'IFCGEOMETRICREPRESENTATIONCONTEXT')) {
      const c = w.api.GetLine(w.mid, id, false);
      if (!c.TrueNorth && !c.CoordinateSpaceDimension) continue;
      const t = w.touch(id); t.TrueNorth = w.H(w.dir(n[0], n[1])); w.write(t);
    }
  }
  if (home.lat !== null && Math.abs(home.lat) <= 90 && Math.abs(home.lon) <= 180) {
    for (const id of ids(w.api, w.mid, 'IFCSITE')) {
      const s = w.touch(id);
      s.RefLatitude = compound(home.lat).map((v) => w.T('IFCINTEGER', v)); s.RefLongitude = compound(home.lon).map((v) => w.T('IFCINTEGER', v));
      w.write(s);
    }
  }
  for (const [key, n] of home.issues) if (!key.startsWith('model-')) note(key, null, n);
}

export async function sh3dToIfc(home, { WebIFC, IfcModel, title = 'Home', levelName = (i) => 'Level ' + (i + 1), viewName = (k, i) => (k === 'observer' ? 'Observer' : 'View ' + (i + 1)), colorName = (h) => 'Color ' + h, now = new Date(), debug = false } = {}) {
  const used = new Set();
  const levels = home.levels.map((l, i) => {
    let n = l.name || levelName(i);
    for (let k = 2; used.has(n); k++) n = (l.name || levelName(i)) + ' ' + k;
    used.add(n);
    return { name: n, elevation: l.elevation, height: Math.max(10, l.height) };
  });
  const blank = newBuilding({ name: title, levels, now });
  const engine = await IfcModel.create(WebIFC, null);
  await engine.load(new TextEncoder().encode(blank), () => {}, { worker: false });
  const ed = new IfcEditor(WebIFC, engine);
  const issues = new Map();
  const out = {
    counts: { storeys: 0, walls: 0, curved: 0, sloped: 0, doors: 0, windows: 0, rooms: 0, furniture: 0, lights: 0, groups: 0, dimensions: 0, labels: 0, views: 0 },
    items: {}, top: null,
    note(key, guid = null, n = 1) { const x = issues.get(key) || { key, n: 0, guids: [] }; x.n += n; if (guid) x.guids.push(guid); issues.set(key, x); },
  };
  try {
    ed.modelChange(op((w) => { build(w, home, { viewName, colorName, debug }, out); return { id: null, ids: [], made: new Map() }; }), { label: 'sh3d', verb: null });
    const saved = ed.save();
    const text = typeof saved === 'string' ? saved : new TextDecoder().decode(saved);
    // a model without its shape is counted once: the piece's note carries the element
    for (const [key, n] of home.issues) if (key.startsWith('model-') && !issues.has(key)) out.note(key, null, n);
    return { text, report: { counts: out.counts, items: out.items, issues: [...issues.values()], top: out.top, north: home.north } };
  } finally { try { engine.close(); } catch (e) { /* gone */ } }
}
