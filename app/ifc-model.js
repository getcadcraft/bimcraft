/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-model.js — opens an IFC file with cc-ifc (./ifc/, our own engine; 0.4 I.11 — web-ifc until then) and turns it into what the viewer draws:
 * geometry merged into a few large batches (one per storey × colour, so a 50,000-element
 * model is a few hundred draw calls, not 50,000; a batch holds at most about BATCH_TRIS triangles, then another starts), storeys, element counts by class, and
 * properties on demand. No DOM and no three.js: bin/test-bimcraft.mjs runs this file in Node.
 *
 *   const ifc = await IfcModel.create(WebIFC);                  // WebIFC = import * as WebIFC from './ifc/api.js'
 *   const model = await ifc.load(bytes, (done, total) => …);   // one model open per IfcModel
 *   const props = await ifc.properties(expressID);
 *   const other = IfcModel.sharing(ifc);                        // a second model on the same engine (federation)
 *
 * Element KEYS: everything the viewer handles (triIds, element runs, selection, hide/isolate) is a key =
 * keyBase + expressID. The first model has keyBase 0 (key = expressID); a federated model k gets k × KEY_SPAN, so keys
 * from several models never collide (`keyOf`, `splitKey`). Each batch lists its elements' runs (`elems`): an element's
 * triangles and vertices are contiguous in a batch, because the engine streams one element at a time.
 *
 * Opening: the one pass over the file runs in a Worker (cc-ifc open-async.js; Node and pages without workers scan on
 * this thread), then `AdoptModel`. An engine without AdoptModel (web-ifc, for the oracle tests) uses OpenModel.
 * Geometry (0.11 PERF.8): in a second Worker (cc-ifc mesh-stream.js) when the page has one; the pieces come back placed in the world and are
 * copied into the same batches in the same order, so the model is the same as the page's own pass gives (that pass is the fallback: no
 * Worker, Node, `window.ccIfcGeoWorker = false`, or a worker that fails). `onPieces(pieces, keyBase)` sees each arriving group (the viewer's
 * progressive display, viewer3d.js preview).
 */
import { openIfcAsync } from './ifc/open-async.js';
import { exactRound } from './curves/ifc.js';
import { meshesInWorker, warmMeshWorker } from './ifc/mesh-stream.js';   // 0.11 PERF.8: the geometry pass in a Worker
import { t } from "./i18n.js";
import { lengthUnitMm } from './ifc-util.js';   // GH.3-A: lengths in Properties follow the display unit
import { weldMarkers } from './ifc-welds.js';   // 0.14: welds that are only a line get a marker
import { splitForExplode, roofElements } from './explode.js';   // 0.14 MW.346
import { readTrades } from './explode-trade.js';   // 0.16 MW.1563
import { makeSharer, placeShape } from './ifc/mesh-share.js';   // MW.962: repeated shapes kept once
import { instanceLimits, planInstances, instancedBatch } from './ifc-instances.js';

const OTHER = -1; // storey key for elements outside any storey
/** Triangles in one batch at most (an element is never split, so one bigger than this has a batch to itself): what the viewer does per batch — the
 * picking tree, edges, hide / isolate — stays in steps of a size a person does not notice. */
export const BATCH_TRIS = 500000;
/** Keys per model: expressIDs stay below 2^26 (67 M lines — far beyond a file a browser can open), up to 63 models. */
export const KEY_SPAN = 2 ** 26;
export const keyOf = (mi, id) => mi * KEY_SPAN + id;
export const splitKey = (key) => ({ mi: Math.floor(key / KEY_SPAN), id: key % KEY_SPAN });

export class IfcModel {
  constructor(WebIFC, api) {
    this.WebIFC = WebIFC;
    this.api = api;
    this.modelID = null;
  }

  /** `opts` go to IfcAPI.Init (cc-ifc: `{ manifold }`, else it imports 'manifold-3d' by name for openings). */
  static async create(WebIFC, wasmPath, opts) {
    const api = new WebIFC.IfcAPI();
    if (wasmPath) api.SetWasmPath(wasmPath, true);
    await api.Init(opts);
    return new IfcModel(WebIFC, api);
  }
  /** Another model on the same engine (one wasm, several open models). */
  static sharing(other) { return new IfcModel(other.WebIFC, other.api); }

  close() {
    if (this.modelID !== null) {
      try { this.api.CloseModel(this.modelID); } catch (e) { /* already closed */ }
      this.modelID = null;
    }
  }

  /** `coordination`: the coordination matrix to keep (a reload after an edit: the model stays where it was in the scene). */
  async load(bytes, onProgress = () => {}, { keyBase = 0, coordination = null, transfer = false, onPieces = null, worker = true } = {}) {
    this.close();
    const { api, WebIFC } = this;
    const settings = coordination ? { COORDINATE_TO_ORIGIN: true, COORDINATION_MATRIX: [...coordination] } : { COORDINATE_TO_ORIGIN: true };
    if (worker && typeof api.SetCoordinationMatrix === 'function') warmMeshWorker();   // 0.11 PERF.8: the geometry worker starts while the file is scanned
    let modelID = -1;
    if (typeof api.AdoptModel === 'function') {
      try { modelID = api.AdoptModel(await openIfcAsync(bytes, { transfer }), settings); } catch (e) { modelID = -1; }
    } else modelID = api.OpenModel(bytes, settings);
    if (modelID < 0) throw new Error(t('ifc.open.failed'));
    this.modelID = modelID;

    const schema = api.GetModelSchema(modelID);
    const project = this.projectInfo();
    const { storeys, storeyOf, tree } = await this.spatial();

    const batches = new Map();   // "storey|r,g,b,a" → the accumulator being filled
    const filled = [];           // every accumulator, in the order they were started (a full one is followed by another: BATCH_TRIS)
    const typeCounts = new Map();
    const seen = new Set();
    const classOf = new Map();
    let triangles = 0;

    const classFor = (id) => {
      let cls = classOf.get(id);
      if (!cls) {
        cls = this.className(id);
        classOf.set(id, cls);
        seen.add(id);
        typeCounts.set(cls, (typeCounts.get(cls) || 0) + 1);
      }
      return cls;
    };
    const batchFor = (storey, space, c, id, tris) => {
      const key = storey + (space ? '|s|' : '|e|') + c.map((v) => v.toFixed(3)).join(',');
      let b = batches.get(key);
      // a full batch takes no new element; one already in it keeps all its triangles there
      if (!b || (b.idx.n / 3 + tris > BATCH_TRIS && b.runs.ids[b.runs.ids.length - 1] !== id)) {
        b = { storey, space, color: c, pos: new Grow(Float32Array), nrm: new Grow(Float32Array), idx: new Grow(Uint32Array), ids: new Grow(Uint32Array), vcount: 0, runs: { ids: [], t0: [], tn: [], v0: [], vn: [] } };   // 0.10 PERF.8: typed, not number arrays (8+ bytes a number, boxed)
        batches.set(key, b);
        filled.push(b);
      }
      return b;
    };
    // MW.962: each piece is noted as (shape, placement); the batches are made at the end, when it is known which shapes repeat
    const limits = instanceLimits();
    let records = limits ? [] : null;
    let share = makeSharer();
    let shapes = [];
    const note = (id, color, shape, m) => {
      records.push({ storey: storeyOf.get(id) ?? OTHER, space: classFor(id) === 'IfcSpace', color, id: keyBase + id, shape, m });
      triangles += shape.idx.length / 3;
    };
    const onMesh = (mesh, index, total) => {
      const id = mesh.expressID;
      const space = classFor(id) === 'IfcSpace';
      const storey = storeyOf.get(id) ?? OTHER;
      const placed = mesh.geometries;
      for (let i = 0; i < placed.size(); i++) {
        const pg = placed.get(i);
        const geom = api.GetGeometry(modelID, pg.geometryExpressID);
        const verts = api.GetVertexArray(geom.GetVertexData(), geom.GetVertexDataSize());
        const idx = api.GetIndexArray(geom.GetIndexData(), geom.GetIndexDataSize());
        const c = pg.color;
        if (records) {
          const sh = share(pg.geometryExpressID, verts, idx).shape;
          note(id, [c.x, c.y, c.z, c.w], sh, Float64Array.from(pg.flatTransformation));
          geom.delete();
          continue;
        }
        appendGeometry(batchFor(storey, space, [c.x, c.y, c.z, c.w], keyBase + id, idx.length / 3), verts, idx, pg.flatTransformation, keyBase + id);
        triangles += idx.length / 3;
        geom.delete();
      }
      if (index % 200 === 0) onProgress(index + 1, total);
    };
    // 0.11 PERF.8: the pass in a Worker; the pieces are placed there (appendGeometry's arithmetic) and copied into the batches here
    let inWorker = false;
    if (worker && typeof api.AdoptModel === 'function' && typeof api.SetCoordinationMatrix === 'function' && typeof api.file === 'function') {
      let lastIndex = -1;
      try {
        const r = await meshesInWorker(api.file(modelID), {
          settings, booleans: !!api.booleans, passes: [null, ['IFCSPACE']], share: !!records,
          onPieces: (pieces) => {
            if (this.modelID !== modelID) throw new Error('closed');   // another open started: stop this one
            for (const p of pieces) {
              if (records) {
                if (p.shape) shapes[p.sid] = p.shape;
                const sh = shapes[p.sid];
                note(p.id, p.color, sh, p.m);
                if (onPieces) { const w = placeShape(sh, p.m); p.pos = w.pos; p.nrm = w.nrm; p.idx = sh.idx; }   // the progressive display draws them placed
              } else {
                const space = classFor(p.id) === 'IfcSpace';
                appendPlaced(batchFor(storeyOf.get(p.id) ?? OTHER, space, p.color, keyBase + p.id, p.idx.length / 3), p.pos, p.nrm, p.idx, keyBase + p.id);
                triangles += p.idx.length / 3;
              }
              if (p.pass === 0 && p.index !== lastIndex) { lastIndex = p.index; if (p.index % 200 === 0) onProgress(p.index + 1, p.total); }
            }
            onPieces?.(pieces, keyBase);
          },
        });
        if (r && !r.cancelled) { api.SetCoordinationMatrix(modelID, r.C); inWorker = true; }
      } catch (e) { if (this.modelID !== modelID) throw e; }
      if (!inWorker) { batches.clear(); filled.length = 0; typeCounts.clear(); seen.clear(); classOf.clear(); triangles = 0; if (records) { records = []; share = makeSharer(); shapes = []; } }   // a pass that failed half way: the page does all of it
    }
    this.geometryIn = inWorker ? 'worker' : 'page';
    if (!inWorker) {
      // 0.10 PERF.8: in slices that give the page back (no one long task; the progress line paints), and each element's meshes are dropped from the
      // engine once copied into the batches. An engine without the Async calls (web-ifc, the oracle tests) streams in one go, as before.
      if (typeof api.StreamAllMeshesAsync === 'function') await api.StreamAllMeshesAsync(modelID, onMesh);
      else api.StreamAllMeshes(modelID, onMesh);
      // web-ifc's StreamAllMeshes leaves IfcSpace out: stream the spaces too (hidden in the viewer until Spaces is on; the
      // spaces schedule, 0.4 B10, measures them). Found 2026-10-12: before this the Spaces button had nothing to show.
      if (typeof api.StreamAllMeshesWithTypesAsync === 'function') await api.StreamAllMeshesWithTypesAsync(modelID, [WebIFC.IFCSPACE], (mesh) => onMesh(mesh, 1, 1));
      else api.StreamAllMeshesWithTypes(modelID, [WebIFC.IFCSPACE], (mesh) => onMesh(mesh, 1, 1));
    }

    let instanced = [];
    if (records) {
      const copies = planInstances(records, limits);
      const lists = new Map(), made = [];
      for (let i = 0; i < records.length; i++) {
        const r = records[i];
        records[i] = null;
        const nt = r.shape.idx.length / 3;
        if (!copies.has(r)) {
          const w = placeShape(r.shape, r.m);
          appendPlaced(batchFor(r.storey, r.space, r.color, r.id, nt), w.pos, w.nrm, r.shape.idx, r.id);
          continue;
        }
        copies.delete(r);
        const key = r.storey + '|' + r.color.map((v) => v.toFixed(3)).join(',');
        let l = lists.get(key);
        if (!l || (l.tris + nt > BATCH_TRIS && l.ids[l.ids.length - 1] !== r.id)) {
          l = { storey: r.storey, color: r.color, shapes: [], at: new Map(), shape: [], ids: [], m: [], tris: 0 };
          lists.set(key, l); made.push(l);
        }
        let si = l.at.get(r.shape);
        if (si === undefined) { si = l.shapes.push(r.shape) - 1; l.at.set(r.shape, si); }
        l.shape.push(si); l.ids.push(r.id); for (let k = 0; k < 16; k++) l.m.push(r.m[k]); l.tris += nt;
      }
      instanced = made.map(instancedBatch);
      records = null; shapes = [];
    }

    // 0.14: curve-only welds (IfcFastener) get marker meshes, kept apart from `batches` so nothing measures or exports them
    let welds = { batches: [], ids: [], noLine: [] };
    if (typeof api.file === 'function') {
      try { welds = await weldMarkers(api, modelID, { keyBase, drawn: classOf, storeyOf, recentre: !coordination && !filled.length && !instanced.length }); }
      catch (e) { console.warn('weld markers:', e); }   // i18n-ignore: a console note
      if (this.modelID !== modelID) throw new Error('closed');
      for (const id of welds.ids) classFor(id);   // listed, counted, hidden and picked like any element
    }

    const out = splitForExplode([...filled.map(finishBatch), ...instanced], classOf, keyBase, roofElements(api, WebIFC, modelID));   // 0.14 MW.346: the roof and the outer walls are batches of their own, so the exploded view can move them
    filled.length = 0; batches.clear();
    return {
      modelID,
      // FX.1388: volume and plan area from the element's true curves (null: nothing curved, or the model is closed)
      exactRound: (id) => { try { return exactRound(api.geometry(modelID), id); } catch (e) { return null; } },
      keyBase,
      schema,
      project,
      storeys,
      storeyOf,              // expressID → storey expressID (anything inside one, at any depth)
      classOf,               // expressID → class name, for every element with geometry
      tree,                  // web-ifc's spatial structure {expressID, type, children} (ifc-tree.js reads it)
      batches: out,
      // 0.16 MW.1563: every element's trade (explode-trade.js), read when the view is pulled apart by trade (null: the model is closed)
      readTrades: () => { try { return readTrades(api, WebIFC, modelID, classOf, keyBase, roofElements(api, WebIFC, modelID)); } catch (e) { return null; } },
      markers: welds.batches,   // weld marker meshes (ifc-welds.js): drawn and picked, never measured or exported
      welds: { drawn: welds.ids, noLine: welds.noLine },
      elements: [...seen].filter((id) => classOf.get(id) !== 'IfcSpace').length,   // spaces are rooms, not elements: counted apart
      spaces: [...seen].filter((id) => classOf.get(id) === 'IfcSpace').length,
      triangles,
      types: [...typeCounts.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })),
    };
  }

  /** Project name, description and the application that wrote the file (FILE_NAME header). */
  projectInfo() {
    const { api, WebIFC, modelID } = this;
    const info = { name: null, longName: null, phase: null, application: null, author: null, timestamp: null };
    const ids = api.GetLineIDsWithType(modelID, WebIFC.IFCPROJECT);
    if (ids.size() > 0) {
      const p = api.GetLine(modelID, ids.get(0));
      info.name = val(p.Name);
      info.longName = val(p.LongName);
      info.phase = val(p.Phase);
    }
    try {
      const h = api.GetHeaderLine(modelID, WebIFC.FILE_NAME);
      const a = h && h.arguments;
      if (a) {
        info.timestamp = val(a[1]);
        info.author = flat(a[2]);
        // preprocessor_version and originating_system; exporters fill one or both.
        const apps = [val(a[4]), val(a[5])].filter(Boolean);
        info.application = apps.length ? [...new Set(apps)].join(', ') : null;
      }
    } catch (e) { /* header is optional */ }
    return info;
  }

  /** Storeys in elevation order, and expressID → storey expressID for everything inside one. */
  async spatial() {
    const { api, modelID } = this;
    const storeyOf = new Map();
    const storeys = [];
    let tree = null;
    try { tree = await api.properties.getSpatialStructure(modelID, false); } catch (e) { tree = null; }
    const walk = (node, storey) => {
      if (!node) return;
      let here = storey;
      const isStorey = String(node.type).toUpperCase() === 'IFCBUILDINGSTOREY';
      if (isStorey) {
        here = node.expressID;
        const s = api.GetLine(modelID, node.expressID);
        storeys.push({ id: node.expressID, name: val(s.Name) || val(s.LongName) || 'Storey ' + node.expressID, elevation: num(s.Elevation) });
      }
      if (here !== null && !isStorey) storeyOf.set(node.expressID, here);
      for (const ch of node.children || []) walk(ch, here);
    };
    walk(tree, null);
    storeys.sort((a, b) => (a.elevation ?? 0) - (b.elevation ?? 0));
    return { storeys, storeyOf, tree };
  }

  /** "IfcWallStandardCase" — the entity's class name, from web-ifc's line object. */
  className(id) {
    try {
      const line = this.api.GetLine(this.modelID, id, false);
      if (line && line.constructor && /^Ifc/.test(line.constructor.name)) return line.constructor.name;
    } catch (e) { /* fall through */ }
    try { return pretty(this.api.GetNameFromTypeCode(this.api.GetLineType(this.modelID, id))); } catch (e) { return 'Unknown'; }
  }

  /** Everything the properties panel shows for one element. */
  async properties(id) {
    const { api, modelID } = this;
    const line = api.GetLine(modelID, id, false);
    const out = {
      id,
      cls: this.className(id),
      name: val(line.Name),
      guid: val(line.GlobalId),
      objectType: val(line.ObjectType),
      tag: val(line.Tag),
      description: val(line.Description),
      typeName: null,
      sets: [],
    };
    let sets = [];
    try { sets = await api.properties.getPropertySets(modelID, id, true); } catch (e) { sets = []; }
    const typeSets = [];
    try {
      const types = await api.properties.getTypeProperties(modelID, id, true);
      if (types && types[0]) {
        out.typeName = val(types[0].Name);
        for (const s of types[0].HasPropertySets || []) if (s) typeSets.push({ ...s, fromType: true });
      }
    } catch (e) { /* no type */ }
    for (const s of [...(sets || []), ...typeSets]) {
      const rows = [];
      const setName = val(s.Name) || 'Properties';
      for (const p of s.HasProperties || []) {
        if (!p) continue;
        const single = p.NominalValue !== undefined && p.NominalValue !== null && !Array.isArray(p.NominalValue);
        const at = { psetId: s.expressID, propId: p.expressID, fromType: !!s.fromType, setName, propName: val(p.Name) };
        // an empty single value that says its type ("Data type: IfcReal") can be filled in; an enumerated value with its list is picked from it
        const typed = !single && !p.NominalValue ? /^Data type: (Ifc[A-Za-z]+)/.exec(String(val(p.Description) ?? '')) : null;
        const choices = (p.EnumerationReference?.EnumerationValues || []).map((v) => String(val(v) ?? ''));
        const many = Array.isArray(p.EnumerationValues) && p.EnumerationValues.length > 1;
        rows.push({
          name: val(p.Name), value: fmt(p.NominalValue ?? p.EnumerationValues ?? p.ListValues), len: single && /LENGTHMEASURE$/.test(p.NominalValue.name || ''),
          // What ifc-edit.js needs to change this value.
          edit: single ? { ...at, valueType: p.NominalValue.name || null, ...(/^Data type: /.test(String(val(p.Description) ?? '')) ? { emptyType: true } : {}) }
            : typed ? { ...at, valueType: typed[1].toUpperCase(), emptyType: true }
              : choices.length && !many ? { ...at, valueType: String(p.EnumerationReference.EnumerationValues[0]?.name || 'IFCLABEL'), choices } : null,
        });
      }
      for (const q of s.Quantities || []) {
        if (!q) continue;
        const v = q.LengthValue ?? q.AreaValue ?? q.VolumeValue ?? q.CountValue ?? q.WeightValue ?? q.TimeValue;
        rows.push({ name: val(q.Name), value: fmt(v), edit: null, len: q.LengthValue !== undefined && q.LengthValue !== null });
      }
      if (rows.length) out.sets.push({ name: setName + (s.fromType ? ' (type)' : ''), fromType: !!s.fromType, rows });
    }
    out.sets.sort((a, b) => a.name.localeCompare(b.name));
    if (out.sets.some((s) => s.rows.some((r) => r.len))) { try { out.unitMm = lengthUnitMm(api, modelID); } catch (e) { out.unitMm = 1000; } }   // mm per file unit, for the rows marked `len`
    return out;
  }
}

/** A growing typed array (doubling): the batches' vertex and index data without a boxed number per value (0.10 PERF.8). */
class Grow {
  constructor(Type) { this.T = Type; this.a = new Type(1024); this.n = 0; }
  need(k) { if (this.n + k > this.a.length) { const b = new this.T(Math.max(this.a.length * 2, this.n + k)); b.set(this.a.subarray(0, this.n)); this.a = b; } }
  push3(x, y, z) { this.need(3); const a = this.a, n = this.n; a[n] = x; a[n + 1] = y; a[n + 2] = z; this.n = n + 3; }
  fill(v, k) { this.need(k); this.a.fill(v, this.n, this.n + k); this.n += k; }
  done() { return this.a.slice(0, this.n); }
}

function appendGeometry(b, verts, idx, m, id) {
  // verts: x,y,z,nx,ny,nz per vertex; m: column-major 4×4 placement. `id` is the element's key.
  const base = b.vcount;
  const r = b.runs, last = r.ids.length - 1;
  if (last >= 0 && r.ids[last] === id) { r.tn[last] += idx.length / 3; r.vn[last] += verts.length / 6; }
  else { r.ids.push(id); r.t0.push(b.idx.n / 3); r.tn.push(idx.length / 3); r.v0.push(base); r.vn.push(verts.length / 6); }
  for (let i = 0; i < verts.length; i += 6) {
    const x = verts[i], y = verts[i + 1], z = verts[i + 2];
    b.pos.push3(
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14],
    );
    const nx = verts[i + 3], ny = verts[i + 4], nz = verts[i + 5];
    let tx = m[0] * nx + m[4] * ny + m[8] * nz;
    let ty = m[1] * nx + m[5] * ny + m[9] * nz;
    let tz = m[2] * nx + m[6] * ny + m[10] * nz;
    const l = Math.hypot(tx, ty, tz) || 1;
    b.nrm.push3(tx / l, ty / l, tz / l);
  }
  b.idx.need(idx.length);
  for (let i = 0, a = b.idx.a, n = b.idx.n; i < idx.length; i++) a[n + i] = base + idx[i];
  b.idx.n += idx.length;
  b.ids.fill(id, idx.length / 3);
  b.vcount += verts.length / 6;
}

/** A piece already placed in the world (mesh-stream.js: the same arithmetic as appendGeometry, done in the worker): copied in, same runs. */
function appendPlaced(b, pos, nrm, idx, id) {
  const base = b.vcount, nv = pos.length / 3;
  const r = b.runs, last = r.ids.length - 1;
  if (last >= 0 && r.ids[last] === id) { r.tn[last] += idx.length / 3; r.vn[last] += nv; }
  else { r.ids.push(id); r.t0.push(b.idx.n / 3); r.tn.push(idx.length / 3); r.v0.push(base); r.vn.push(nv); }
  b.pos.need(pos.length); b.pos.a.set(pos, b.pos.n); b.pos.n += pos.length;
  b.nrm.need(nrm.length); b.nrm.a.set(nrm, b.nrm.n); b.nrm.n += nrm.length;
  b.idx.need(idx.length);
  for (let i = 0, a = b.idx.a, n = b.idx.n; i < idx.length; i++) a[n + i] = base + idx[i];
  b.idx.n += idx.length;
  b.ids.fill(id, idx.length / 3);
  b.vcount += nv;
}

function finishBatch(b) {
  return {
    storey: b.storey,
    space: b.space,          // IfcSpace volumes: hidden by default in the viewer
    color: b.color,
    positions: b.pos.done(),
    normals: b.nrm.done(),
    indices: b.idx.done(),
    triIds: b.ids.done(),   // element key per triangle (faceIndex → element)
    // one run per element: its triangles [t0, t0 + tn) and vertices [v0, v0 + vn) in this batch
    elems: { ids: Uint32Array.from(b.runs.ids), t0: Uint32Array.from(b.runs.t0), tn: Uint32Array.from(b.runs.tn), v0: Uint32Array.from(b.runs.v0), vn: Uint32Array.from(b.runs.vn) },
  };
}

function val(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'object' && 'value' in v) return v.value === '' ? null : v.value;
  return v;
}
function num(v) { const n = Number(val(v)); return Number.isFinite(n) ? n : null; }
function flat(v) {
  if (Array.isArray(v)) return v.map(val).filter(Boolean).join(', ') || null;
  return val(v);
}
function fmt(v) {
  if (Array.isArray(v)) return v.map(fmt).join(', ');
  const x = val(v);
  if (x === null || x === undefined) return '';
  if (typeof x === 'number') return Number.isInteger(x) ? String(x) : String(Math.round(x * 10000) / 10000);
  if (x === true || x === '.T.' || x === 'T' || x === 'true') return 'Yes';
  if (x === false || x === '.F.' || x === 'F' || x === 'false') return 'No';
  return String(x);
}
function pretty(code) {
  return typeof code === 'string' ? code.replace(/^IFC/, 'Ifc') : 'Unknown';
}
