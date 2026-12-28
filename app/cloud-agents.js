/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * cloud-agents.js — the open point cloud and the pipe size catalogue as assistant tools (0.17, /suggest s-3347 and s-3345). The apps contain no AI:
 * the person's own assistant asks, and it reads a SMALL part of a cloud at a time (a box, a section, a fit), never the whole of it. The engine is
 * cloud-measure.js; runs are then drawn with mep_run_add (place-agents.js), in the spec pipe_catalog_add put in the model.
 *
 *   cloudTools(env) → [tool definitions]   env = { ed(), apply(label, op), level(nameOrGuid) → { id, guid, name }, cloud(levelId) → frame | null }
 *     cloud(levelId) is cloud-slice-ui.js `frame`: { cloud: { pos, n, M, rgb, cls }, crop, name, unit }.
 *
 *   cloud_info         read   the open cloud: points, its extent in a level's plan, colors, classes
 *   cloud_region       read   the points in a box (thinned)
 *   cloud_section      read   a section of a box, seen along x, y or z
 *   cloud_fit_pipe     read   a cylinder fitted to the points in a box: center line, diameter, how good, the catalogue sizes near it
 *   cloud_fit_plane    read   a flat face fitted to the points in a box
 *   cloud_check_runs   read   how far the scanned surface lies from the modeled pipe and round duct runs of a level
 *   pipe_catalog_list  read   the built-in pipe specs (with their sources) and the specs in the model
 *   pipe_catalog_add   edit   puts a built-in spec into the model, one undo step
 */
import { ToolError } from './host.js';
import { selectBox, thin, boundsOf, section, fitPipe, fitPlane, runDeviation } from './cloud-measure.js';
import { STARTER_SPECS, starterSpec } from './mep/pipe-specs-data.js';
import { cleanSpec, modelSpecs, systemSpecs, specMaterial } from './mep/pipe-specs.js';
import { saveSpecs, syncMepData } from './mep/pipe-specs-model.js';
import { pipeSize } from './mep/pipes.js';
import { readRuns } from './mep-model.js';
import { ModelWriter } from './model-write.js';

const obj = (properties, required = [], description) => ({ type: 'object', ...(description ? { description } : {}), properties, required, additionalProperties: false });
const num = (description, min, max) => ({ type: 'number', description, minimum: min, maximum: max });
const XYZ = (description) => ({ type: 'array', description, items: { type: 'number', minimum: -1e9, maximum: 1e9 }, minItems: 3, maxItems: 3 });
const LEVEL = { type: 'string', maxLength: 255, description: 'A level by its name or GlobalId (default: the level at elevation 0, else the lowest). Coordinates are millimeters in that level\'s plan, z above the level.' };
const BOX = { level: LEVEL, min: XYZ('Lower corner [x, y, z] of the box, mm.'), max: XYZ('Upper corner [x, y, z] of the box, mm.') };
const OUT = { type: 'object' };
const r1 = (v) => Math.round(v * 10) / 10;

/** Every catalogue size with its outside diameter, from the specs in the model and the built-in ones. */
function catalogueSizes(inModel) {
  const out = [];
  for (const s of inModel) for (const z of s.sizes) out.push({ material: specMaterial(s.id), spec: s.name, size: z.name, odMm: z.od });
  for (const raw of STARTER_SPECS) {
    if (inModel.some((s) => s.builtin === raw.builtin)) continue;
    const c = cleanSpec(starterSpec(raw.builtin));
    for (const z of c.spec?.sizes || []) out.push({ starter: raw.builtin, spec: c.spec.name, size: z.name, odMm: z.od });
  }
  return out;
}

export function cloudTools(env) {
  const E = () => { const ed = env.ed(); if (!ed) throw new ToolError('not_open', 'No IFC model is open in BimCraft.', { next: ['Open a model, then call this tool again.'] }); return ed; };
  const W = () => { const ed = E(); return new ModelWriter(ed.W, ed.api, ed.mid); };
  const levelOf = (ref) => { try { return env.level(E(), ref); } catch (e) { if (e instanceof ToolError) throw e; throw new ToolError('not_found', String(e.message || e), { next: ['Use model_describe for the level names.'] }); } };
  const got = (ref) => {
    const l = levelOf(ref), f = env.cloud?.(l.id);
    if (!f || !(f.cloud?.n > 0)) throw new ToolError('not_found', 'No point cloud is open in the BimCraft window.', { next: ['Ask the person to open the point cloud (PLY, E57, LAS, LAZ, PCD, XYZ) in BimCraft, then call this tool again.'] });
    return { ...f, level: l };
  };
  const box = (a) => {
    if (a.min.some((v, k) => !(a.max[k] > v))) throw new ToolError('invalid_argument', 'Each value of max must be greater than the one of min.', { next: [] });
    const f = got(a.level), sel = selectBox(f.cloud, { min: a.min, max: a.max }, f.crop);
    if (!sel.total) throw new ToolError('not_found', 'No points of the cloud are inside that box on level ' + f.level.name + '.', { next: ['Call cloud_info for the extent of the cloud, then use a box inside it.'] });
    return { f, sel };
  };
  return [
    {
      name: 'cloud_info', group: 'read', untrusted: true, title: 'The open point cloud',
      description: 'The point cloud open in the window: how many points, its extent in a level\'s plan (mm, z above the level), whether it has colors and classes, and whether the person has cropped it. Look here first, then read small boxes with cloud_region, cloud_section or the fit tools.',
      inputSchema: obj({ level: LEVEL }), outputSchema: OUT,
      run: (a) => {
        const f = got(a.level), c = f.cloud, step = Math.max(1, Math.floor(c.n / 200000)), M = c.M;
        const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < c.n; i += step) {
          const x = c.pos[i * 3], y = c.pos[i * 3 + 1], z = c.pos[i * 3 + 2];
          for (let k = 0; k < 3; k++) { const v = M[k] * x + M[4 + k] * y + M[8 + k] * z + M[12 + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
        }
        return { name: f.name, points: c.n, level: f.level.name, min: min.map((v) => Math.floor(v * 10) / 10), max: max.map((v) => Math.ceil(v * 10) / 10), extentFrom: step === 1 ? 'every point' : 'every ' + step + 'th point', colors: !!c.rgb, classes: !!c.cls, cropped: !!f.crop };
      },
    },
    {
      name: 'cloud_region', group: 'read', untrusted: true, title: 'Points inside a box',
      description: 'The points of the open cloud inside a box, evenly thinned to at most `limit`, as [x, y, z] in the level\'s plan (mm), with how many there are in the box and their bounds. With colors: true, each point\'s color as RRGGBB.',
      inputSchema: obj({ ...BOX, limit: { type: 'integer', description: 'Most points to return (default 500).', minimum: 1, maximum: 1200 }, colors: { type: 'boolean', description: 'Also each point\'s color.' } }, ['min', 'max']), outputSchema: OUT,
      run: (a) => {
        const { f, sel } = box(a), s = thin(sel, a.limit || 500), points = [];
        for (let i = 0; i < s.idx.length; i++) points.push([r1(s.xyz[i * 3]), r1(s.xyz[i * 3 + 1]), r1(s.xyz[i * 3 + 2])]);
        const b = boundsOf(sel.xyz), rgb = a.colors && f.cloud.rgb;
        return { level: f.level.name, total: sel.total, returned: points.length, min: b.min.map((v) => Math.floor(v * 10) / 10), max: b.max.map((v) => Math.ceil(v * 10) / 10), points,
          ...(rgb ? { colors: Array.from(s.idx, (i) => [0, 1, 2].map((k) => (rgb[i * 3 + k] >> 8).toString(16).padStart(2, '0')).join('')) } : {}) };
      },
    },
    {
      name: 'cloud_section', group: 'read', untrusted: true, title: 'Section of the point cloud',
      description: 'A section of the open cloud: the points in a box seen along one axis, one point per grid cell, as [u, v] in mm (axis z, a plan: [x, y]; axis y, an elevation: [x, z]; axis x: [y, z]). Make the box thin along the axis for a cut.',
      inputSchema: obj({ ...BOX, axis: { type: 'string', enum: ['x', 'y', 'z'], description: 'The direction looked along (default z).' }, cellMm: num('Grid cell, mm (default 10; made larger when there would be too many points).', 1, 1000) }, ['min', 'max']), outputSchema: OUT,
      run: (a) => {
        const { f, sel } = box(a), axis = a.axis || 'z', s = section(sel, { axis, cell: a.cellMm || 10, max: 2500 });
        return { level: f.level.name, axis, total: sel.total, cellMm: r1(s.cell), points: s.points };
      },
    },
    {
      name: 'cloud_fit_pipe', group: 'read', untrusted: true, title: 'Fit a pipe to the points in a box',
      description: 'Fits one straight cylinder to the points in a box: center line (from, to), outside diameter, rms error, the share of points on it, how much of the circle the scan saw, and a confidence of high, medium or low by a fixed rule. Put ONE straight piece in the box, without the wall behind it where you can. The diameter is of the surface scanned, which includes any insulation. It is a measurement to confirm, not an identification: it cannot tell material or standard. Draw the run with mep_run_add.',
      inputSchema: obj({ ...BOX, axis: { type: 'string', enum: ['auto', 'x', 'y', 'z'], description: 'The pipe\'s direction if known (default auto).' }, toleranceMm: num('How far a point may lie from the cylinder and still count (default 4).', 0.5, 50), minDiameterMm: num('Smallest diameter looked for (default 8).', 1, 5000), maxDiameterMm: num('Largest diameter looked for (default 1600).', 1, 5000) }, ['min', 'max']), outputSchema: OUT,
      run: (a) => {
        const { f, sel } = box(a);
        const r = fitPipe(sel, { axis: a.axis || 'auto', tolMm: a.toleranceMm || 4, minDiameter: a.minDiameterMm || 8, maxDiameter: a.maxDiameterMm || 1600 });
        if (!r) throw new ToolError('failed', 'No cylinder could be fitted to the ' + sel.total + ' points in that box.', { next: ['Use a box with one straight piece of pipe and fewer other surfaces, or raise toleranceMm.'] });
        const w = W(); syncMepData(w);
        const near = catalogueSizes(modelSpecs()).map((s) => ({ ...s, differenceMm: r1(Math.abs(s.odMm - r.diameter)) })).filter((s) => s.differenceMm <= Math.max(3, r.diameter * 0.04)).sort((x, y) => x.differenceMm - y.differenceMm).slice(0, 6);
        return { level: f.level.name, status: 'measured', pointsInBox: sel.total, ...r, nearSizes: near };
      },
    },
    {
      name: 'cloud_fit_plane', group: 'read', untrusted: true, title: 'Fit a flat face to the points in a box',
      description: 'Fits the flat face holding the most points in a box (a wall, floor, ceiling or duct side): a point on it, its normal, rms error, the share of points on it and its size in two directions. A measurement to confirm.',
      inputSchema: obj({ ...BOX, toleranceMm: num('How far a point may lie from the face and still count (default 10).', 1, 200) }, ['min', 'max']), outputSchema: OUT,
      run: (a) => {
        const { f, sel } = box(a), r = fitPlane(sel, { tolMm: a.toleranceMm || 10 });
        if (!r) throw new ToolError('failed', 'No flat face could be fitted to the ' + sel.total + ' points in that box.', { next: ['Use a larger box, or raise toleranceMm.'] });
        return { level: f.level.name, status: 'measured', pointsInBox: sel.total, ...r };
      },
    },
    {
      name: 'cloud_check_runs', group: 'read', untrusted: true, title: 'Check pipe runs against the scan',
      description: 'How far the scanned surface lies from the surface of each modeled pipe and round duct run on a level (insulation counted), per straight leg: points near it, median (positive is outside the modeled surface), 95th percentile and the share within tolerance. A leg with no points near it was not seen by the scan or is in the wrong place. Rectangular ducts are not checked.',
      inputSchema: obj({ level: LEVEL, run: { type: 'string', minLength: 1, maxLength: 64, description: 'One run\'s GlobalId (default: every run on the level).' }, toleranceMm: num('A point this close counts as on the run (default 20).', 1, 200), searchMm: num('How far from the modeled surface points are looked for (default 100).', 10, 1000) }), outputSchema: OUT,
      run: (a) => {
        const f = got(a.level), runs = readRuns(W()).filter((x) => x.storey === f.level.id && (!a.run || x.guid === a.run));
        if (!runs.length) throw new ToolError('not_found', a.run ? 'No run ' + a.run + ' on level ' + f.level.name + '.' : 'No pipe or duct runs on level ' + f.level.name + '.', { next: [] });
        const out = [], skipped = [];
        for (const r of runs.slice(0, 40)) {
          let od = null;
          if (r.kind === 'duct') od = r.shape === 'round' ? r.w : null;
          else { const p = pipeSize(r.mat, r.cls, r.size); od = p ? p.od * 25.4 : null; }
          if (!od) { skipped.push({ run: r.guid, why: r.kind === 'duct' ? 'rectangular duct' : 'size not known' }); continue; }
          const d = runDeviation(f.cloud, r.points, od + 2 * (r.insulation || 0), { searchMm: a.searchMm || 100, tolMm: a.toleranceMm || 20, crop: f.crop });
          out.push({ run: r.guid, kind: r.kind, system: r.system, size: r.size || null, outerMm: r1(od + 2 * (r.insulation || 0)), ...d, segments: d.segments.slice(0, 40) });
        }
        return { level: f.level.name, totalRuns: runs.length, checked: out.length, runs: out, skipped };
      },
    },
    {
      name: 'pipe_catalog_list', group: 'read', title: 'Pipe size specs',
      description: 'The built-in pipe specs (inch and metric/EN tables: sizes, walls, and where a table gives them, fitting lengths) with the pages each was taken from, and the specs already in the model with the material key to draw with. Give `starter` for one built-in spec\'s sizes. The designer is responsible for confirming values.',
      inputSchema: obj({ starter: { type: 'string', maxLength: 40, description: 'A built-in spec\'s key, for its sizes.' } }), outputSchema: OUT,
      run: (a) => {
        if (a.starter) {
          const raw = starterSpec(a.starter), c = raw && cleanSpec(raw);
          if (!c?.spec) throw new ToolError('not_found', 'No built-in spec "' + a.starter + '".', { next: ['Call pipe_catalog_list without starter for the keys.'] });
          const s = c.spec;
          return { starter: s.builtin, name: s.name, standard: s.standard, material: s.material, joint: s.joint, note: s.note, source: s.source, sizes: s.sizes.map((z) => ({ name: z.name, dn: z.dn, odMm: z.od, wallMm: z.wall, ...(z.e90 ? { elbow90CenterToEndMm: z.e90 } : {}), ...(z.teeRun ? { teeCenterToEndMm: [z.teeRun, z.teeBranch] } : {}) })), reducers: (s.pairs || []).map((p) => ({ from: p.from, to: p.to, lengthMm: p.length })) };
        }
        let inModel = [];
        if (env.ed()) { syncMepData(W()); inModel = modelSpecs().map((s) => ({ material: specMaterial(s.id), name: s.name, sizes: s.sizes.map((z) => z.name) })); }
        return { starters: STARTER_SPECS.map((s) => ({ starter: s.builtin, name: s.name, region: s.region, joint: s.joint, sizes: s.sizes.length })), inModel };
      },
    },
    {
      name: 'pipe_catalog_add', group: 'edit', rollbackPreview: true, title: 'Put a pipe spec into the model',
      description: 'Puts one built-in pipe spec (pipe_catalog_list) into the model, one undo step, and returns the material key to give mep_run_add. A spec the model already has is left as it is. The designer is responsible for confirming values.',
      inputSchema: obj({ starter: { type: 'string', minLength: 1, maxLength: 40, description: 'The built-in spec\'s key.' } }, ['starter']), outputSchema: OUT,
      run: async (a) => {
        const raw = starterSpec(a.starter), c = raw && cleanSpec(raw);
        if (!c?.spec) throw new ToolError('not_found', 'No built-in spec "' + a.starter + '".', { next: ['Call pipe_catalog_list for the keys.'] });
        const w = W(); syncMepData(w);
        const have = modelSpecs(), was = have.find((s) => s.builtin === a.starter);
        if (was) return { material: specMaterial(was.id), name: was.name, added: false, sizes: was.sizes.map((z) => z.name) };
        let id = c.spec.id;
        for (let n = 2; have.some((s) => s.id === id); n++) id = c.spec.id + '-' + n;
        try { await env.apply('add the pipe spec ' + c.spec.name, saveSpecs([...have, { ...c.spec, id }], systemSpecs())); }
        catch (e) { throw new ToolError(e?.key ? 'invalid_argument' : 'failed', String(e?.key || e?.message || e), { next: [] }); }
        return { material: specMaterial(id), name: c.spec.name, added: true, sizes: c.spec.sizes.map((z) => z.name) };
      },
    },
  ];
}
