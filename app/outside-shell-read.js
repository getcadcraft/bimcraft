/* SPDX-License-Identifier: Apache-2.0 */
/**
 * outside-shell-read.js — the open model as outside-shell.js reads it (0.16 MW.1586). No DOM. Also the mark "Meant to stick out":
 * property set CadCraft_OutsideShell (MeantToStickOut) on the element, written to and read from the IFC file with the model.
 *   readShellInput(w, { walls, levels, outside, slabs, drawn, toWorld, t }) → shell (outside-shell.js's header)
 *   isMeant(w, id) · setMeant(guids, on) → op (one undo step)
 */
import { ids, val, apply4, inv4, productTriangles } from './ifc-util.js';
import { op } from './model-ops.js';
import { buildingOutlines, enclosingWalls, boundingWalls, wallsThrough, PLAN_CUT } from './model-walls.js';
import { readBeams, beamArcPoints } from './model-beams.js';
import { memberSpec } from './struct-types.js';
import { readFrame, layout, constructionOf } from './floor-frame.js';
import { say } from './outside-words.js';

export const SHELL_PSET = 'CadCraft_OutsideShell';
export const isMeant = (w, id) => { const v = w.readPset(id, SHELL_PSET)?.MeantToStickOut; return v === true || /^(\.?T\.?|true)$/i.test(String(v ?? '')); };
export function setMeant(guids, on) {
  const list = [...guids];
  return op((w) => {
    const done = [];
    for (const g of list) {
      const id = w.productByGuid(g);
      if (id === null || id === undefined) continue;
      w.upsertPset(id, SHELL_PSET, [['MeantToStickOut', 'IFCBOOLEAN', !!on]]);
      done.push(id);
    }
    return { id: done[0] ?? null, ids: done };
  });
}

const OPEN_AIR = /(^|[^\p{L}])(courtyard|light\s*-?\s*well|patio|terrace|terraza|terrasse|balcony|balc[oó]n|balcon|porch|deck|yard|garden|jard[ií]n|cour)(?![\p{L}])/iu;
const list = (w, cls) => { try { return ids(w.api, w.mid, cls); } catch (e) { return []; } };
const safe = (fn, dflt) => { try { return fn(); } catch (e) { console.error(e); return dflt; } };
const STEP = 500;   // mm between the points read along the top of a part

/** Points on a triangle no more than STEP apart. */
function fill3(a, b, c, out) {
  const n = Math.min(40, Math.max(1, Math.ceil(Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - a[0], c[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1])) / STEP)));
  for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) out.push([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * i / n + (c[k] - a[k]) * j / n));
}
/** Points on an upright prism's top: its outline and a grid inside it. */
function topsOf(poly, holes, z) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP));
    for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, z]);
  }
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const sx = Math.max(STEP, (x1 - x0) / 80), sy = Math.max(STEP, (y1 - y0) / 80);
  const ring = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  for (let x = x0 + sx / 2; x < x1; x += sx) for (let y = y0 + sy / 2; y < y1; y += sy) if (ring([x, y], poly) && !holes.some((h) => ring([x, y], h))) out.push([x, y, z]);
  return out;
}
/** A beam's footprint: its axis (a polyline) widened. One convex quad per piece, so a curve needs no mitre. */
function beamQuads(line, width) {
  const out = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const p = line[i], q = line[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
    if (L < 1e-6) continue;
    const nx = -dy / L * width / 2, ny = dx / L * width / 2;
    out.push({ outer: [[p[0] + nx, p[1] + ny], [q[0] + nx, q[1] + ny], [q[0] - nx, q[1] - ny], [p[0] - nx, p[1] - ny]] });
  }
  return out;
}

export function readShellInput(w, { walls, levels, outside, slabs = [], drawn = new Map(), rooms = [], toWorld, t = (k) => k }) {
  const so = safe(() => w.storeyOf(), new Map());
  const world2 = (st, p) => { const q = toWorld(st, p); return [q[0], q[1]]; };
  const textOf = (id, key) => String(val(w.api.GetLine(w.mid, id, false)?.[key]) || '');
  const guidOf = (id) => textOf(id, 'GlobalId');
  const wallName = (guid) => safe(() => { const id = w.productByGuid(guid); return (id === null || id === undefined ? '' : textOf(id, 'Name')) || say('dc.shell.word.wall'); }, say('dc.shell.word.wall'));
  // ---- the levels' outlines
  const storeys = levels.map((lv) => {
    const here = [...walls.filter((x) => x.storey === lv.id), ...(levels.length > 1 ? wallsThrough(walls, levels, lv.id, PLAN_CUT) : [])];
    const closed = safe(() => { const o = boundingWalls(here).filter((x) => outside.has(x.guid)); return o.length ? enclosingWalls(o) : []; }, []);
    const loops = closed.length ? safe(() => buildingOutlines(closed).map((o) => o.poly.map((p) => world2(lv.id, p))), []) : [];
    const holes = rooms.filter((r) => r.storey === lv.id && OPEN_AIR.test((r.labels || []).filter(Boolean).join(' '))).map((r) => r.poly.map((p) => world2(lv.id, p)));
    const segs = [];
    for (const x of closed) if (!x.bulge) segs.push({ guid: x.guid, name: '', a: world2(x.storey, x.a), b: world2(x.storey, x.b), t: x.t });
    return { id: lv.id, name: lv.name, elev: safe(() => toWorld(lv.id, [0, 0])[2], lv.elevation), loops, holes, walls: segs, hasWalls: here.length > 0 };
  });
  const have = new Set(storeys.map((s) => s.id));

  // ---- what is a part of what
  const parentOf = new Map(), childrenOf = new Map();
  for (const rid of list(w, 'IFCRELAGGREGATES')) safe(() => {
    const r = w.api.GetLine(w.mid, rid, false), whole = r?.RelatingObject?.value, parts = (r?.RelatedObjects || []).map((h) => h.value);
    for (const p of parts) parentOf.set(p, whole);
    childrenOf.set(whole, parts);
  }, null);
  const typeCode = (n) => w.api.GetTypeCodeFromName(n);
  const lineType = (id) => w.api.GetLine(w.mid, id, false)?.type;
  const SKIP_WHOLES = ['IFCROOF', 'IFCCURTAINWALL', 'IFCSTAIR', 'IFCRAILING', 'IFCRAMP', 'IFCWINDOW', 'IFCDOOR'].map(typeCode);
  /** A roof's own parts, a stair's, a curtain wall's, a window canopy's and roof framing: not ours to check. */
  const leftAlone = (id) => {
    for (let x = id, n = 0; x !== undefined && x !== null && n < 8; x = parentOf.get(x), n++) {
      if (x !== id && SKIP_WHOLES.includes(lineType(x))) return true;
      if (safe(() => !!w.readPset(x, 'CadCraft_Sunshade'), false)) return true;
      if (x !== id && safe(() => String(w.readPset(x, 'CadCraft_Framing')?.Kind || '') === 'roof', false)) return true;
    }
    return false;
  };
  // the storey of an element, else of the whole it is a part of
  const storeyFor = (id) => { for (let x = id, n = 0; x !== undefined && x !== null && n < 8; x = parentOf.get(x), n++) { const st = so.get(x); if (st !== undefined && have.has(st)) return st; } return null; };

  const Ci = safe(() => inv4([...w.api.GetCoordinationMatrix(w.mid)]), null);
  const triangles = (id) => safe(() => {
    const m = productTriangles(w.api, w.mid, id, w.unitMm, Ci), P = m.positions, I = m.indices, out = [];
    for (let i = 0; i + 2 < I.length; i += 3) out.push([0, 1, 2].map((k) => { const v = I[i + k] * 3; return [P[v] * w.unitMm, P[v + 1] * w.unitMm, P[v + 2] * w.unitMm]; }));
    return out;
  }, []);
  /** An element read from its shape: the plan projection of its faces, and points on them. */
  const fromMesh = (id) => {
    const tris = triangles(id);
    let flat = tris.filter(([a, b, c]) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 100);
    if (!flat.length) return null;
    const polys = flat.length > 3000 ? [{ outer: hull(flat.flat()) }] : flat.map(([a, b, c]) => ({ outer: [[a[0], a[1]], [b[0], b[1]], [c[0], c[1]]] }));
    const tops = [];
    if (flat.length > 3000) flat = flat.slice(0, 3000);
    for (const [a, b, c] of flat) fill3(a, b, c, tops);
    return { polys, tops };
  };

  const items = [];
  const push = (id, kind, extra) => {
    const storey = extra.storey ?? storeyFor(id);
    if (storey === null || storey === undefined || !have.has(storey)) return;
    items.push({ guid: guidOf(id), kind, meant: isMeant(w, id), typeName: '', ...extra, storey });
  };
  const nameFor = (id, word) => (textOf(id, 'Name') || word) + ' (' + (storeys.find((s) => s.id === storeyFor(id))?.name || '') + ')';

  // ---- beams drawn here, then every other beam and member from its shape
  const ours = new Set();
  for (const b of safe(() => readBeams(w), [])) safe(() => {
    ours.add(b.id);
    if (!b.storey || !have.has(b.storey) || leftAlone(b.id)) return;
    const width = safe(() => memberSpec(b, w).width, b.width) || b.width || 100;
    const axis = beamArcPoints(b.a, b.b, b.bulge).map((p) => world2(b.storey, p));
    const z = toWorld(b.storey, [0, 0])[2] + b.top, len = axis.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - axis[i - 1][0], p[1] - axis[i - 1][1]) : 0), 0) || 1;
    const tops = [];
    let done = 0;
    for (let i = 0; i + 1 < axis.length; i++) {
      const p = axis[i], q = axis[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(L / STEP));
      const nx = L ? -(q[1] - p[1]) / L * width / 2 : 0, ny = L ? (q[0] - p[0]) / L * width / 2 : 0;
      for (let k = 0; k <= n; k++) {
        const x = p[0] + (q[0] - p[0]) * k / n, y = p[1] + (q[1] - p[1]) * k / n, zz = z + (b.endRise || 0) * (done + L * k / n) / len;
        for (const side of [-1, 0, 1]) tops.push([x + nx * side, y + ny * side, zz]);
      }
      done += L;
    }
    push(b.id, 'beam', { storey: b.storey, name: nameFor(b.id, say('dc.shell.word.beam')), typeName: b.typeName, polys: beamQuads(axis, width), lines: [axis], tops });
  }, null);
  for (const [cls, kind] of [['IFCBEAM', 'beam'], ['IFCBEAMSTANDARDCASE', 'beam'], ['IFCMEMBER', 'member'], ['IFCMEMBERSTANDARDCASE', 'member']]) {
    for (const id of list(w, cls)) safe(() => {
      if (ours.has(id) || leftAlone(id)) return;
      ours.add(id);
      const line = w.api.GetLine(w.mid, id, false);
      if (kind === 'member' && /^(RAFTER|PURLIN)$/.test(String(val(line.PredefinedType) || ''))) return;
      const m = fromMesh(id);
      if (!m) return;
      push(id, kind, { name: nameFor(id, say('dc.shell.word.' + kind)), typeName: String(val(line.ObjectType) || ''), ...m });
    }, null);
  }

  // ---- floors and ceilings: the upright ones as design-read.js read them, the rest from their shapes
  const bySlab = new Map();
  for (const s of slabs) { if (!bySlab.has(s.id)) bySlab.set(s.id, []); bySlab.get(s.id).push(s); }
  for (const [id, prisms] of bySlab) safe(() => {
    if (leftAlone(id)) return;
    const s = prisms[0], d = drawn.get(id), tops = prisms.flatMap((p) => topsOf(p.poly, p.holes, p.z1));
    push(id, s.kind, { name: s.name, storey: s.storey ?? storeyFor(id), floorUse: d?.use, polys: prisms.map((p) => ({ outer: p.poly, holes: p.holes })), tops });
    // joists and rim members solid inside the floor (floor-frame.js), reported against their floor
    const fr = d?.frame || safe(() => readFrame(w, id), null);
    if (d && fr && constructionOf(fr) === 'framed' && fr.joists3d) {
      const it = items[items.length - 1];
      if (it?.guid !== s.guid) return;
      const st = d.storey;
      for (const j of layout(d.points, d.openings.map((o) => o.points), fr).joists) it.polys.push(...beamQuads([world2(st, j.a), world2(st, j.b)], fr.width));
    }
  }, null);
  for (const [cls, kind] of [['IFCSLAB', 'floor'], ['IFCSLABSTANDARDCASE', 'floor'], ['IFCSLABELEMENTEDCASE', 'floor'], ['IFCCOVERING', 'ceiling']]) {
    for (const id of list(w, cls)) safe(() => {
      if (bySlab.has(id) || leftAlone(id)) return;
      const type = String(val(w.api.GetLine(w.mid, id, false).PredefinedType) || ''), d = drawn.get(id);
      if (kind === 'floor' && (type === 'ROOF' || d?.use === 'roof')) return;
      if (kind === 'ceiling' && type !== 'CEILING' && !w.readPset(id, 'CadCraft_Ceiling')) return;
      const m = fromMesh(id);
      if (m) push(id, kind, { name: nameFor(id, t(kind === 'ceiling' ? 'dc.word.ceiling' : 'dc.word.floor')), floorUse: d?.use, ...m });
    }, null);
  }

  // ---- the roof: the faces of every roof, its slabs and glazing, and flat roofs drawn as floors
  const roofIds = new Set();
  for (const id of list(w, 'IFCROOF')) { roofIds.add(id); for (const c of childrenOf.get(id) || []) if ([typeCode('IFCSLAB'), typeCode('IFCPLATE')].includes(lineType(c))) roofIds.add(c); }
  for (const id of list(w, 'IFCSLAB')) if (safe(() => String(val(w.api.GetLine(w.mid, id, false).PredefinedType) || '') === 'ROOF', false) || drawn.get(id)?.use === 'roof') roofIds.add(id);
  const roof = [];
  for (const id of roofIds) for (const tri of triangles(id)) roof.push(tri.flat());

  return { storeys, items, roof };
}

/** The convex hull of plan points, anticlockwise (for a mesh too fine to take face by face). */
function hull(pts) {
  const s = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list0) => { const h = []; for (const p of list0) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 1e-6) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(s), ...half(s.reverse())].map((p) => [p[0], p[1]]);
}
