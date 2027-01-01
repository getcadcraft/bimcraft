/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-drawn-data.js: what sheet-drawn.js and the sheet tables need, read from the model (MW.1507). No DOM.
 *   drawnInput(w, ed, input, { t, units }) adds to a sheet input (rsu-sheets.js setInput):
 *     input.sites, input.roofplans, input.buildups (views), input.rooms (for enlarged plans), input.ceilingLevels (level GlobalIds),
 *     input.noteSets, and in input.schedules (all placeOnly) the building data blocks 'bdata-*' and the tables 'buildup-floors|roofs|ceilings'.
 *   Nothing is invented: a block with no data in the model is left out.
 */
import { printable } from './party-private.js';   // MW.1639
import { snapshotModel, loopsOf } from './model-ops.js';
import { ids } from './ifc-util.js';
import { readLevels } from './model-levels.js';
import { loopAt } from './model-rooms.js';
import { readDrawnFloors } from './model-floors.js';
import { readAssemblies } from './wall-assemblies.js';
import { wallType, typeName } from './model-walls.js';
import { elementType } from './element-types.js';
import { readMaterials, normalizeLayer, STARTER_MATERIALS, EXTRA_MATERIALS } from './project-materials.js';
import { layerInputs, layerQuantities, layerSchedule } from './layer-quantities.js';
import { roofPlans, readDormers, dormerGeometry, faceAt } from './res-dormer.js';
import { readRoofPlanes, planeFrame } from './res-roofplane.js';
import { readRoofWindows } from './roof-window.js';
import { readSite, siteToPlan } from './model-site.js';
import { readConstraints } from './model-site-constraints.js';
import { readTrueNorth, readNoteSets } from './views-model.js';
import { readProjectInfo } from './project-info.js';
import { USE_PSET } from './load-takedown-read.js';
import { fmtLen, fmtArea, fmtPitch, isMetric } from './model-units.js';
import { siteView, roofView, buildupView } from './sheet-drawn.js';

const areaOf = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return Math.abs(a) / 2; };
const safe = (fn, or) => { try { return fn(); } catch (e) { console.error(e); return or; } };
const KINDS = ['wall', 'floor', 'roof', 'ceiling'];

export function drawnInput(w, ed, input, { t, units }, { roomsOnly = false, fromAbove = null } = {}) {
  const metric = isMetric(units), len = (mm) => fmtLen(mm, units), area = (mm2) => fmtArea(mm2, units);
  const snap = snapshotModel(ed);
  const levels = snap.levels.slice().sort((a, b) => a.elevation - b.elevation);
  const loops = new Map();
  const loopsAt = (id) => { if (!loops.has(id)) loops.set(id, safe(() => loopsOf(ed, id), { outlines: [], rooms: [], walls: [] })); return loops.get(id); };
  // the lowest level that has walls round something: its outer faces are the footprint
  const ground = levels.find((l) => loopsAt(l.id).outlines?.length) || levels[0];
  const footprint = ground ? (loopsAt(ground.id).outlines || []).map((o) => o.poly) : [];
  const derived = snap.derived || {};

  const roofs = safe(() => roofPlans(w), []), planes = safe(() => readRoofPlanes(w), []).filter((p) => p.points.length >= 3);

  // ---- the site plan
  input.sites = [];
  const site = safe(() => readSite(w), null);
  if (ground && site?.points?.length >= 3) {
    safe(() => {
      const map = (pts) => siteToPlan(w, ground.id, pts);
      const C = safe(() => readConstraints(w), { items: [], setbacks: [] });
      const lines = (C.items || []).map((it) => {
        const servitude = it.kind === 'servitude', pts = map(servitude ? it.poly : it.pts);
        const kind = servitude ? t('site.sc.kind.' + it.servitude) : it.derived ? t('site.sc.derived') : t('site.sc.bline');
        return { pts, closed: servitude || it.closed, dashed: !servitude, label: it.name || kind };
      }).filter((l) => l.pts.length >= 2);
      const M = w.storeyWorld(ground.id), tn = readTrueNorth(w, true).north;
      // true north (the model's world) written in the level's plan: the transpose of the storey's turn
      const north = [M[0] * tn[0] + M[1] * tn[1], M[4] * tn[0] + M[5] * tn[1]];
      input.sites.push(siteView({
        ref: site.guid, title: t('sdr.site'), metric, outline: map(site.points), footprint, eaves: roofs.map((r) => r.plan.eave).filter(Boolean),
        lines, setbacks: C.setbacks || [], north: Math.hypot(...north) > 1e-6 ? north : [0, 1],
      }, { len, setback: (s) => t('sdr.setback', { d: s }) }));
    });
  }

  // ---- the roof plan
  input.roofplans = [];
  safe(() => {
    const list = [], towers = safe(() => buildingsOf(w), new Map());
    const holes = roofHoles(w, roofs);
    for (const { plan, wallsLv } of roofs) {
      list.push({
        building: towers.get(wallsLv.id),
        eave: plan.eave,
        faces: (plan.faces || []).map((f) => ({ poly: f.poly, down: f.pitch > 0 && f.n ? [-f.n[0], -f.n[1]] : null, slope: fmtPitch(f.pitch, units) })),
        lines: (plan.lines || []).map((l) => ({ kind: l.kind, a: [l.a[0], l.a[1]], b: [l.b[0], l.b[1]] })),
        walls: (loopsAt(wallsLv.id).outlines || []).map((o) => o.poly),
        openings: holes.get(plan) || [],
      });
    }
    for (const p of planes) {
      const f = planeFrame(p.points);
      list.push({ building: towers.get(p.storey), eave: p.points, faces: [{ poly: p.points, down: p.pitch > 0 ? [-f.n[0], -f.n[1]] : null, slope: fmtPitch(p.pitch, units) }], lines: [], walls: [], openings: [] });
    }
    if (list.length) {
      const chimneys = safe(() => ids(w.api, w.mid, 'IFCCHIMNEY'), []);   // an imported model's own (IFC4)
      const segs = chimneys.length && fromAbove ? safe(() => fromAbove(chimneys), []) : [];
      // one plan of the project, or one for each building when several have roofs
      const groups = new Map();
      for (const r of list) { const k = r.building?.guid || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
      const several = groups.size > 1;
      for (const [guid, roofsOf] of groups) {
        const name = roofsOf[0].building?.name;
        input.roofplans.push(roofView({ ref: several && guid ? guid : 'project', title: t('sdr.roof') + (several && name ? ' - ' + name : ''), metric, roofs: roofsOf, segs: several ? [] : segs }, { line: (k) => t('sdr.line.' + k) }));
      }
    }
  });

  // ---- ceiling plans: only levels that have a ceiling
  input.ceilingLevels = (derived.ceilings || []).map((c) => levels.find((l) => l.id === c.storey)?.guid).filter(Boolean);
  input.levelNames = Object.fromEntries(levels.map((l) => [l.guid, l.name]));

  // ---- rooms, with their use
  input.rooms = [];
  const roomList = [];
  for (const sp of derived.spaces || []) safe(() => {
    const lv = levels.find((l) => l.id === sp.storey), loop = lv && loopAt(loopsAt(lv.id).rooms || [], sp.seed);
    if (!loop?.poly?.length) return;
    const use = String(w.readPset(sp.id, USE_PSET)?.OccupancyType || '').trim();
    const xs = loop.poly.map((p) => p[0]), ys = loop.poly.map((p) => p[1]);
    const r = { id: sp.guid, name: [sp.number, sp.name].filter(Boolean).join(' ') || t('sdr.room'), use, level: lv.guid, levelId: lv.id, area: areaOf(loop.poly), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
    roomList.push(r);
    input.rooms.push(r);
  });

  if (roomsOnly) return input;

  // ---- build-ups drawn: every one an element of the model uses
  const own = Object.fromEntries(KINDS.map((k) => [k, safe(() => readAssemblies(w, k), [])]));
  const used = { wall: new Set(), floor: new Set(), roof: new Set(), ceiling: new Set() };
  for (const x of snap.walls || []) if (x.typeKey) used.wall.add(x.typeKey);
  for (const x of derived.floors || []) if (x.typeKey) used.floor.add(x.typeKey);
  for (const x of safe(() => readDrawnFloors(w), [])) if (x.typeKey) used.floor.add(x.typeKey);
  for (const x of derived.ceilings || []) if (x.typeKey) used.ceiling.add(x.typeKey);
  for (const x of derived.roofs || []) if (x.typeKey) used.roof.add(x.typeKey);
  const names = new Map([...STARTER_MATERIALS, ...EXTRA_MATERIALS, ...safe(() => readMaterials(w), [])].map((m) => [m.id, m.name]));
  const layerName = (l) => (l.kind === 'cavity' ? t('materials.cavity') : names.get(l.materialId) || names.get(l.mat) || String(l.mat || ''));
  input.buildups = [];
  for (const kind of KINDS) {
    const list = [];
    for (const key of used[kind]) safe(() => {
      const ty = kind === 'wall' ? wallType(key, own.wall) : elementType(kind, key, own[kind]);
      if (!ty?.layers?.length) return;
      list.push({ key, name: kind === 'wall' ? typeName(ty) : ty.name || typeName(ty), layers: ty.layers });
    });
    list.sort((a, b) => a.name.localeCompare(b.name));
    for (const x of list) {
      input.buildups.push(buildupView({ ref: kind + ':' + x.key, title: x.name, kind, metric, layers: x.layers.map(normalizeLayer).map((l) => ({ name: layerName(l), t: Number(l.t) || 0, function: l.function || (l.mat === 'studs' ? 'structure' : '') })) },
        { len, total: (s) => t('sdr.total', { d: s }), side: (k) => t('sdr.side.' + k) }));
    }
  }

  // ---- build-up tables for floors, roofs and ceilings (walls have their assembly pages already)
  safe(() => {
    const li = layerInputs(w, snap, loopsAt);
    const rows = layerQuantities(snap, { ...li, t, units });
    for (const [kind, ref] of [['floor', 'buildup-floors'], ['roof', 'buildup-roofs'], ['ceiling', 'buildup-ceilings']]) {
      const mine = rows.filter((r) => r.element === kind);
      if (!mine.length) continue;
      const sc = layerSchedule(mine, { fmtLen: len, fmtArea: area, t, metric });
      input.schedules.push({ ref, ...sc, title: t('sdr.table.' + kind), placeOnly: true });
    }
  });

  // ---- building data
  const block = (ref, title, head, rows) => { if (rows.length) input.schedules.push({ ref: 'bdata-' + ref, title, head, rows, placeOnly: true }); };
  safe(() => {
    const info = readProjectInfo(w, { t: (k) => t(k) });
    const facts = [];
    for (const g of info.groups || []) for (const f of g.fields) if (f.value !== null && f.value !== '' && !g.foreign) facts.push([g.name + ': ' + f.name, f.value === true ? t('pi.yes') : f.value === false ? t('pi.no') : String(f.value)]);
    block('facts', t('sdr.bd.project'), [t('sdr.bd.item'), t('sdr.bd.value')], facts);
  });
  safe(() => {
    const all = readLevels(w).slice().sort((a, b) => a.elevation - b.elevation);
    const rows = all.map((l, i) => [l.name, len(l.elevation), len(all[i + 1] ? all[i + 1].elevation - l.elevation : l.height)]);
    if (all.length) { const top = all[all.length - 1]; rows.push([t('sdr.bd.height'), '', len(top.elevation + top.height - all[0].elevation)]); }
    block('levels', t('sdr.bd.levels'), [t('sdr.bd.level'), t('sdr.bd.elevation'), t('sdr.bd.storey')], rows);
  });
  safe(() => {
    const rows = [];
    let gross = 0, net = 0;
    for (const l of levels) {
      const g = (loopsAt(l.id).outlines || []).reduce((s, o) => s + areaOf(o.poly), 0), n = roomList.filter((r) => r.level === l.guid).reduce((s, r) => s + r.area, 0);
      if (!g && !n) continue;
      gross += g; net += n; rows.push([l.name, area(g), area(n)]);
    }
    if (rows.length > 1) rows.push([t('model.sch.total'), area(gross), area(net)]);
    block('areas', t('sdr.bd.areas'), [t('sdr.bd.level'), t('sdr.bd.gross'), t('sdr.bd.roomarea')], rows);
  });
  safe(() => {
    const by = new Map();
    for (const r of roomList) { const k = r.use || t('sdr.bd.nouse'); const g = by.get(k) || { n: 0, a: 0 }; g.n++; g.a += r.area; by.set(k, g); }
    block('uses', t('sdr.bd.uses'), [t('sdr.bd.use'), t('sdr.bd.rooms'), t('sdr.bd.roomarea')], [...by].sort((a, b) => a[0].localeCompare(b[0])).map(([k, g]) => [k, String(g.n), area(g.a)]));
  });
  safe(() => {
    if (!(site?.points?.length >= 3)) return;
    const plot = areaOf(site.points), built = footprint.reduce((s, p) => s + areaOf(p), 0);
    block('plot', t('sdr.bd.plot'), [t('sdr.bd.item'), t('sdr.bd.value')], [[t('sdr.bd.plotarea'), area(plot)], [t('sdr.bd.built'), area(built)], [t('sdr.bd.share'), (Math.round((built / plot) * 1000) / 10) + ' %']]);
  });
  input.noteSets = safe(() => readNoteSets(w).filter((s) => printable(w, s.privateTo)), []);   // MW.1639
  return input;
}

/** Level (express id) → its building { guid, name }. */
function buildingsOf(w) {
  const buildings = new Set(ids(w.api, w.mid, 'IFCBUILDING')), out = new Map();
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) {
    const r = w.api.GetLine(w.mid, rid, false), parent = r.RelatingObject?.value;
    if (!buildings.has(parent)) continue;
    const b = w.api.GetLine(w.mid, parent, false), info = { guid: b.GlobalId?.value || '', name: b.Name?.value || '' };
    for (const h of r.RelatedObjects || []) out.set(h.value, info);
  }
  return out;
}

/** Each roof plan's openings as plan outlines: dormer footprints and roof windows. */
function roofHoles(w, roofs) {
  const out = new Map(), add = (plan, p) => { if (!out.has(plan)) out.set(plan, []); out.get(plan).push(p); };
  const dormers = safe(() => readDormers(w), []), windows = safe(() => readRoofWindows(w), []);
  for (const { roof, plan } of roofs) {
    for (const d of dormers.filter((x) => x.roof === roof.guid)) safe(() => {
      const f = faceAt(plan, d.at), g = f && dormerGeometry(plan, f, d);
      if (g?.footprint?.length > 2) add(plan, g.footprint.map((p) => [p[0], p[1]]));
    });
    for (const x of windows.filter((v) => v.roof === roof.guid)) {
      const a = x.width / 2, b = x.height / 2;
      add(plan, [[x.at[0] - a, x.at[1] - b], [x.at[0] + a, x.at[1] - b], [x.at[0] + a, x.at[1] + b], [x.at[0] - a, x.at[1] + b]]);
    }
  }
  return out;
}
