/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — layer names and file-format text; the words on screen are in export-setups-ui.js. */
/**
 * export-setups.js — named DWG / DXF export setups (MW.658): for each kind of line BimCraft writes (plan-cad.js CAD_LAYERS), the
 * layer name, colour (AutoCAD index), line weight and linetype an office wants; MW.707: also the text style and font file per kind
 * of text, the name written for a hatch pattern, the drawing's units and the coordinates (project origin, or shared survey
 * coordinates). DOM-free: bin/test-plan-cad.mjs runs it in Node.
 *
 *   defaultRows() → { kind: { name, color, lw, lt } }   what BimCraft writes with no setup
 *   cleanSetup({ name, layers, text, hatches, units, coords }) → the same, every part filled in; throws Error(key) on a bad value
 *   findSetup(list, name) → setup; throws an Error naming the setups there are
 *   surveyFrame(w, level) → { angle, dx, dy, moved }  plan mm → shared coordinates mm (see below); frameFor(setup, w, level) → it or null
 *   moveEntity(e, { angle, k, dx, dy })              an entity turned, scaled and moved
 *   applySetup(model, setup) → model                 setup null (the default) returns the very same model, so the file is byte for byte as before
 *   readSetups(w) / writeSetups(w, list)             the project's setups (property set CadCraft_ExportSetups on IfcProject)
 *   setupToJson(setup) / setupFromJson(text)         a small setup file to carry between projects
 *
 * A kind whose colour (or weight) differs from the default is written BY LAYER: the entities of that kind lose their own true colour
 * (or weight), so the layer's applies. Kinds given the same layer name share one layer, which takes the colour and weight of the first
 * of them in the table. Linked models' layers (LINK-…) and the white masking layer are not in the table and stay as they are.
 * A linetype other than the default is written by layer the same way. An older setup (no lt, text, hatches, units, coords) reads
 * with what BimCraft writes on its own.
 *
 * Shared coordinates: eastings and northings of the model's map conversion (turned to grid north; the grid's scale factor is not
 * applied to the geometry), and where the model has none, measured from the site's survey point. The hatch names change what a
 * pattern is called and make it a real HATCH; the lines it is drawn with stay BimCraft's own.
 */
import { CAD_LAYERS, KNOWN_DASH } from './plan-cad.js';
import { readMarkers, planToFile } from './coords.js';
import { fileToMap } from './ifc-geo.js';
import { ids } from './ifc-util.js';
import { parseRecord, recordError, readRecordPset } from './record-contract.js';

export const SETUP_PSET = 'CadCraft_ExportSetups';
export const LINEWEIGHTS = [0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100, 106, 120, 140, 158, 200, 211];   // 1/100 mm: the values DWG knows
export const kinds = () => Object.keys(CAD_LAYERS);   // a function: plan-cad.js and this module import each other
const MAX_SETUPS = 50;
const BAD_LAYER = /[<>/\\":;?*|=`\u0000-\u001f]/;
const BAD_FONT = /[<>/\\":*?|\u0000-\u001f]/;
const BAD_HATCH = /[<>/\\":;?*|=`,\s\u0000-\u001f]/;
const MAX_HATCHES = 100;
const fail = (key) => { throw Object.assign(new Error(key), { key }); };

/** The kinds of line that carry text, and the font BimCraft gives that text on its own. */
export const TEXT_KINDS = ['A-ANNO-TEXT', 'A-ANNO-DIMS', 'A-AREA-IDEN', 'A-GRID-IDEN', 'A-ANNO-SYMB', 'A-VIEW-TITL'];
const OWN_FONT = { 'A-ANNO-TEXT': 'arial.ttf', 'A-ANNO-DIMS': 'arial.ttf', 'A-AREA-IDEN': 'arial.ttf', 'A-GRID-IDEN': 'arialbd.ttf', 'A-ANNO-SYMB': 'arial.ttf', 'A-VIEW-TITL': 'arialbd.ttf' };
/** Units a setup can ask for: mm in one, and how the header and the dimension style say it. */
export const UNITS = {
  mm: { mm: 1, insunits: 4, metric: 1, lunits: 2, prec: 0, zin: 8 },
  cm: { mm: 10, insunits: 5, metric: 1, lunits: 2, prec: 1, zin: 8 },
  m: { mm: 1000, insunits: 6, metric: 1, lunits: 2, prec: 3, zin: 8 },
  in: { mm: 25.4, insunits: 1, metric: 0, lunits: 4, prec: 4, zin: 3 },
  ft: { mm: 304.8, insunits: 2, metric: 0, lunits: 2, prec: 4, zin: 8 },
};
export const COORDS = ['project', 'survey'];
export const linetypeNames = () => ['Continuous', ...Object.values(KNOWN_DASH)];
const ownLt = (kind) => CAD_LAYERS[kind].lt || 'Continuous';

export const defaultRows = () => Object.fromEntries(kinds().map((k) => [k, { name: k, color: CAD_LAYERS[k].color, lw: CAD_LAYERS[k].lw, lt: ownLt(k) }]));

export function cleanSetup(input) {
  const name = String(input?.name ?? '').trim();
  if (!name || name.length > 60) fail('cadset.err.name');
  const layers = defaultRows();
  for (const kind of kinds()) {
    const r = input?.layers?.[kind];
    if (!r) continue;
    const ln = String(r.name ?? '').trim(), color = Number(r.color), lw = Number(r.lw);
    if (!ln || ln.length > 255 || ln === '0' || BAD_LAYER.test(ln)) fail('cadset.err.layer');
    if (!Number.isInteger(color) || color < 1 || color > 255) fail('cadset.err.color');
    if (!LINEWEIGHTS.includes(lw)) fail('cadset.err.weight');
    const lt = r.lt ? linetypeNames().find((n) => n.toUpperCase() === String(r.lt).toUpperCase()) : ownLt(kind);
    if (!lt) fail('cadset.err.linetype');
    layers[kind] = { name: ln, color, lw, lt };
  }
  const text = {};
  for (const kind of TEXT_KINDS) {
    const style = String(input?.text?.[kind]?.style ?? '').trim(), font = String(input?.text?.[kind]?.font ?? '').trim();
    if (!style && !font) continue;
    if (!style || style.length > 255 || BAD_LAYER.test(style)) fail('cadset.err.style');
    if (font.length > 255 || BAD_FONT.test(font)) fail('cadset.err.font');
    text[kind] = { style, font };
  }
  const hatches = [];
  for (const h of input?.hatches || []) {
    const from = String(h?.from ?? '').trim().toUpperCase().replace(/\s+/g, '_'), to = String(h?.to ?? '').trim().toUpperCase();
    if (!from && !to) continue;
    if (!from || !to || from.length > 31 || to.length > 31 || BAD_HATCH.test(from) || BAD_HATCH.test(to) || to === 'SOLID' || hatches.some((x) => x.from === from)) fail('cadset.err.hatch');
    hatches.push({ from, to });
  }
  if (hatches.length > MAX_HATCHES) fail('cadset.err.hatch');
  const units = String(input?.units ?? ''), coords = String(input?.coords || 'project');
  if (units && !Object.hasOwn(UNITS, units)) fail('cadset.err.units');
  if (!COORDS.includes(coords)) fail('cadset.err.coords');
  return { name, layers, text, hatches, units, coords };
}

export function findSetup(list, name) {
  const want = String(name ?? '').trim().toLowerCase(), hit = list.find((s) => s.name.toLowerCase() === want);
  if (hit) return hit;
  throw new Error('No export setup "' + name + '". ' + (list.length ? 'Setups in this model: ' + list.map((s) => s.name).join(', ') + '.' : 'This model has no export setups.'));   // i18n-ignore: an assistant's and the command line's answer
}

export function surveyFrame(w, level) {
  const id = typeof level === 'number' ? level : w.productByGuid(level);
  if (id === null || id === undefined) return null;
  const M = w.storeyWorld(id), m = readMarkers(w.api, w.mid), base = m.survey?.at || [0, 0, 0];
  const shared = (p) => {
    const q = planToFile(M, p);
    if (m.georef?.kind === 'map') { const e = fileToMap(m.georef, q.map((v) => v / m.unitMm)); return [e[0] * 1000, e[1] * 1000]; }
    return [q[0] - base[0], q[1] - base[1]];
  };
  const a = shared([0, 0]), b = shared([1000, 0]);
  let angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  if (Math.abs(angle) < 1e-9) angle = 0;
  return { angle, dx: a[0], dy: a[1], moved: angle !== 0 || Math.hypot(a[0], a[1]) > 0.001 };
}
export const frameFor = (setup, w, level) => (setup?.coords === 'survey' && w && level !== null && level !== undefined ? surveyFrame(w, level) : null);

/** `e` turned by `angle` (radians) about the origin, scaled by k and moved by dx, dy (in the units after scaling). */
export function moveEntity(e, { angle = 0, k = 1, dx = 0, dy = 0 }) {
  const c = Math.cos(angle), s = Math.sin(angle), deg = angle;
  const vec = (p) => ({ ...p, x: (c * p.x - s * p.y) * k, y: (s * p.x + c * p.y) * k });
  const pt = (p) => (p ? { ...vec(p), x: (c * p.x - s * p.y) * k + dx, y: (s * p.x + c * p.y) * k + dy } : p);
  const o = { ...e };
  for (const key of ['start', 'end', 'center', 'insert', 'align', 'defPoint', 'textMid', 'xline1', 'xline2']) if (e[key]) o[key] = pt(e[key]);
  for (const key of ['control', 'fit']) if (e[key]) o[key] = e[key].map(pt);
  if (e.vertices) o.vertices = e.vertices.map(pt);
  if (e.radius !== undefined) o.radius = e.radius * k;
  if (e.height !== undefined) o.height = e.height * k;
  if (e.measurement !== undefined) o.measurement = e.measurement * k;
  if (e.type === 'ARC') { o.startAngle = e.startAngle + deg; o.endAngle = e.endAngle + deg; }
  if (e.type === 'TEXT') o.rotation = (e.rotation || 0) + deg;
  if (e.type === 'DIMENSION') { o.textRotation = (e.textRotation || 0) + deg; if (e.angle !== undefined) o.angle = e.angle + deg; }
  if (e.type === 'HATCH') {
    o.loops = e.loops.map((l) => ({ ...l, polyline: { ...l.polyline, vertices: l.polyline.vertices.map(pt) } }));
    if (e.solid === false) {
      o.angle = (e.angle || 0) + deg;
      o.scale = (e.scale || 1) * k;
      o.lines = e.lines.map((l) => ({ angle: l.angle + deg, base: pt(l.base), offset: vec(l.offset), dashes: l.dashes.map((d) => d * k) }));
    }
    const org = e.xdata?.CADCRAFT;
    if (org) o.xdata = { ...e.xdata, CADCRAFT: org.map(([code, v]) => { const m = /^CCHORG:([^,]+),(.+)$/.exec(v); if (!m) return [code, v]; const p = pt({ x: Number(m[1]), y: Number(m[2]) }); return [code, 'CCHORG:' + p.x + ',' + p.y]; }) };
  }
  return o;
}

export function applySetup(model, setup) {
  if (!setup) return model;
  const { layers: rows, text, units } = cleanSetup(setup);
  // layer names are not case-sensitive in DWG: the first kind that uses a name (table order) decides its spelling, colour and weight
  const byName = new Map();
  for (const kind of kinds()) { const k = rows[kind].name.toUpperCase(); if (!byName.has(k)) byName.set(k, { ...rows[kind], kind }); }
  const nameOf = (layer) => (rows[layer] ? byName.get(rows[layer].name.toUpperCase()).name : layer);
  const entity = (e) => {
    const r = rows[e.layer];
    if (!r) return e;
    const d = CAD_LAYERS[e.layer], out = { ...e, layer: nameOf(e.layer) };
    if (r.color !== d.color) out.color = { index: 256 };
    if (r.lw !== d.lw) out.lineweight = -1;
    if (r.lt !== ownLt(e.layer)) delete out.linetype;
    if (out.type === 'TEXT' && text[e.layer]) out.style = text[e.layer].style;
    return out;
  };
  const table = new Map();
  for (const l of model.tables.layers) {
    let next = l;
    if (rows[l.name]) {
      const m = byName.get(rows[l.name].name.toUpperCase());
      next = { ...l, name: m.name, color: { index: m.color }, lineweight: m.lw, linetype: m.lt };
    }
    const key = next.name.toUpperCase();
    if (!table.has(key) || rows[l.name]) table.set(key, next);
  }
  // the linetypes the layers name, where the drawing did not already define them
  const linetypes = [...(model.tables.linetypes || [])], have = new Set(linetypes.map((l) => l.name.toUpperCase()));
  for (const [dash, name] of Object.entries(KNOWN_DASH)) {
    if (have.has(name) || ![...table.values()].some((l) => l.linetype === name)) continue;
    const d = dash.split(',').map(Number);
    linetypes.push({ name, description: name, patternLength: d.reduce((a, v) => a + v, 0), elements: d.map((v, i) => ({ length: i % 2 ? -v : v })) });
  }
  // text styles: kinds given the same style name share it, with the font of the first of them (table order)
  const styles = [...(model.tables.styles || [])], made = new Set();
  for (const kind of TEXT_KINDS) {
    const x = text[kind];
    if (!x || made.has(x.style.toUpperCase())) continue;
    made.add(x.style.toUpperCase());
    const style = { name: x.style, font: x.font || OWN_FONT[kind], height: 0, widthFactor: 1 }, i = styles.findIndex((o) => o.name.toUpperCase() === x.style.toUpperCase());
    if (i < 0) styles.push(style); else styles[i] = style;
  }
  let header = model.header, dimstyles = model.tables.dimstyles;
  const dimStyle = text['A-ANNO-DIMS']?.style;
  if (dimStyle) dimstyles = dimstyles.map((d) => ({ ...d, vars: { ...d.vars, DIMTXSTY: dimStyle } }));
  let blocks = model.blocks.map((b) => {
    // a dimension's own block draws its text: it takes the dimension text's style too
    const own = dimStyle && /^\*D\d/.test(b.name);
    return { ...b, entities: (b.entities || []).map((e) => { const o = entity(e); return own && o.type === 'TEXT' ? { ...o, style: dimStyle } : o; }) };
  });
  const U = UNITS[units];
  if (U) {
    const k = (header.INSUNITS === 1 ? 25.4 : 1) / U.mm;
    blocks = blocks.map((b) => ({ ...b, entities: b.entities.map((e) => (k === 1 ? e : moveEntity(e, { k }))) }));
    const p = (q) => ({ ...q, x: q.x * k, y: q.y * k });
    header = { ...header, INSUNITS: U.insunits, MEASUREMENT: U.metric, LUNITS: U.lunits, LUPREC: U.prec, LTSCALE: header.LTSCALE * k,
      ...(header.EXTMIN ? { EXTMIN: p(header.EXTMIN), EXTMAX: p(header.EXTMAX) } : {}) };
    // 0.13 MU.2: the second unit's factor is per unit of the file, so it moves the other way
    dimstyles = dimstyles.map((d) => ({ ...d, vars: { ...d.vars, DIMSCALE: d.vars.DIMSCALE * k, DIMLUNIT: U.lunits, DIMDEC: U.prec, DIMZIN: U.zin, ...(d.vars.DIMALT ? { DIMALTF: d.vars.DIMALTF / k } : {}) } }));
  }
  return { ...model, header, tables: { ...model.tables, layers: [...table.values()], linetypes, styles, dimstyles }, blocks };
}

export function readSetups(w) {
  const project = w && ids(w.api, w.mid, 'IFCPROJECT')[0];
  const ps = project && readRecordPset(w, project, SETUP_PSET, 'setups');
  if (!ps) return [];
  const doc = parseRecord(ps.Library, 'setups', false);
  try { return doc.setups.map(cleanSetup); } catch (e) { throw recordError('setups', 'corrupt'); }
}
export function writeSetups(w, list) {
  const clean = list.map(cleanSetup);
  if (clean.length > MAX_SETUPS) fail('cadset.err.many');
  if (new Set(clean.map((s) => s.name.toLowerCase())).size !== clean.length) fail('cadset.err.dup');
  const project = ids(w.api, w.mid, 'IFCPROJECT')[0];
  if (!project) fail('cadset.err.noproject');
  w.upsertPset(project, SETUP_PSET, [['Library', 'IFCTEXT', JSON.stringify({ version: 1, setups: clean })]]);
}

const FILE_TYPE = 'bimcraft-export-setup';
export const setupToJson = (setup) => JSON.stringify({ type: FILE_TYPE, version: 1, ...cleanSetup(setup) }, null, 2) + '\n';
export function setupFromJson(text) {
  let v = null;
  try { v = JSON.parse(String(text).replace(/^﻿/, '')); } catch (e) { fail('cadset.err.file'); }
  if (v?.type !== FILE_TYPE || v.version !== 1) fail('cadset.err.file');
  return cleanSetup(v);
}
