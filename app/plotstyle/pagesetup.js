/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pagesetup.js — named page setups (0.12 ORS3.1). DOM-free: bin/test-pagesetup.mjs runs it in Node.
 *
 * A page setup is a named set of plot choices, kept in the drawing: paper, orientation, what to plot, scale, offset, plot style table
 * and pen width. The drawing holds the list in doc.meta.pageSetups = { setups, papers, model }; each sheet names the one it uses in
 * layout.pageSetup, the model in meta.pageSetups.model. PLOT starts from the current one; PAGESETUP makes, changes, deletes,
 * copies and sets them.
 *
 *   setup = { name, paper: key | '' , w, h (mm, the paper long side first), orient: 'landscape' | 'portrait',
 *             area: 'layout' | 'extents' | 'display' | 'window', window?: {minX,minY,maxX,maxY},
 *             scale: null (fit) | n (1:n in model units), center: bool, ox, oy (mm, the offset when not centred),
 *             style: plot style table name ('' = none chosen), pen: mm, fromFile?: true }
 *   paper definition (a person's own, with margins, mm) = { name, w, h, margins: {left,bottom,right,top} }  key 'cust:<name>'
 *
 *   FILES. Each sheet's page setup goes to the file as the sheet's own plot settings (DXF LAYOUT AcDbPlotSettings group, DWG LAYOUT
 *   plot settings), the named ones as PLOTSETTINGS objects in the ACAD_PLOTSETTINGS dictionary, so other programs read them. CadCraft's
 *   own copy rides in the plot style block (plotstyle.js payload) so nothing is lost when the other program's fields are narrower.
 *   setupToFile(setup, ctx) → record in the DWG reader's field names; setupFromFile(rec, ctx) → setup | null.
 *
 *   cleanPageSetups(obj) · cleanSetup(obj) · listSetups(ps) · findSetup(ps, name) · upsertSetup(ps, setup, replaceName?)
 *   removeSetup(ps, name) · copySetups(ps, other, names) · paperDefs(ps) · paperFor(ps, setup) · addPaper(ps, def) · removePaper(ps, name)
 *   cleanPaper(def) · setupFromState(state) · setupsFromFile(layoutRaws, named, ctx) · rawFromDxf(get) · recFromDwgPaper(p)
 */
import { PAPERS, paperByKey, matchPaper, sOf, nOf } from './sheets.js';

export const MAX_SETUPS = 200, MAX_PAPERS = 100;
export const AREAS = Object.freeze(['layout', 'extents', 'display', 'window']);
export const PEN_LIST = Object.freeze([0.13, 0.18, 0.25, 0.35, 0.5, 0.7]);
const NAME_RE = /^[^\u0000-\u001f<>:"/\\|?*]{1,64}$/;
const num = (v, d = 0) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);
const r3 = (v) => Math.round(v * 1000) / 1000;

export const DEFAULT_MARGIN = 5;   // mm round a model plot (plot.js MARGIN)

// ---------------------------------------------------------------------------
// Cleaning (untrusted: a file or a drawing)

export function cleanPaper(d) {
  if (!d || typeof d !== 'object') return null;
  const name = String(d.name ?? '').trim();
  const w = num(d.w, NaN), h = num(d.h, NaN);
  if (!NAME_RE.test(name) || !(w >= 10 && w <= 20000 && h >= 10 && h <= 20000)) return null;
  const m = d.margins && typeof d.margins === 'object' ? d.margins : {};
  const mg = (k) => { const v = num(m[k], 0); return v >= 0 && v < Math.min(w, h) / 2 ? r3(v) : 0; };
  return { name, w: r3(Math.max(w, h)), h: r3(Math.min(w, h)), margins: { left: mg('left'), bottom: mg('bottom'), right: mg('right'), top: mg('top') } };
}

export function cleanSetup(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const name = String(o.name ?? '').trim();
  if (!NAME_RE.test(name)) return null;
  const w = num(o.w, NaN), h = num(o.h, NaN);
  const key = typeof o.paper === 'string' && (paperByKey(o.paper) || /^cust:/.test(o.paper)) ? o.paper : '';
  const std = paperByKey(key);
  const mm = std ? [std.w * (std.unit === 'in' ? 25.4 : 1), std.h * (std.unit === 'in' ? 25.4 : 1)] : null;
  const W = mm ? mm[0] : w, H = mm ? mm[1] : h;
  if (!(W >= 10 && W <= 20000 && H >= 10 && H <= 20000)) return null;
  const area = AREAS.includes(o.area) ? o.area : 'extents';
  const win = o.window && [o.window.minX, o.window.minY, o.window.maxX, o.window.maxY].every(Number.isFinite) && o.window.maxX > o.window.minX && o.window.maxY > o.window.minY
    ? { minX: o.window.minX, minY: o.window.minY, maxX: o.window.maxX, maxY: o.window.maxY } : null;
  const scale = Number.isFinite(o.scale) && o.scale > 0 && o.scale < 1e9 ? o.scale : null;
  const style = typeof o.style === 'string' && NAME_RE.test(o.style.trim()) ? o.style.trim() : '';
  const pen = Number.isFinite(o.pen) && o.pen >= 0.01 && o.pen <= 5 ? r3(o.pen) : 0.25;
  return { name, paper: key, w: r3(Math.max(W, H)), h: r3(Math.min(W, H)), orient: o.orient === 'portrait' ? 'portrait' : 'landscape', area: area === 'window' && !win ? 'extents' : area,
    ...(win ? { window: win } : {}), scale, center: o.center !== false, ox: r3(num(o.ox)), oy: r3(num(o.oy)), style, pen, ...(scale && o.tile ? { tile: true, overlap: Number.isFinite(o.overlap) && o.overlap >= 0 && o.overlap <= 100 ? r3(o.overlap) : 10, ...(o.skipEmpty ? { skipEmpty: true } : {}) } : {}), ...(o.blockProps ? { blockProps: true } : {}), ...(o.fromFile ? { fromFile: true } : {}) };   // MW.834: block attributes as PDF properties; MW.61: tile over pages keeps with the scale
}

export function cleanPageSetups(obj) {
  const out = { setups: [], papers: [], model: '' };
  if (!obj || typeof obj !== 'object') return out;
  for (const p of Array.isArray(obj.papers) ? obj.papers.slice(0, MAX_PAPERS) : []) {
    const c = cleanPaper(p);
    if (c && !out.papers.some((x) => x.name.toLowerCase() === c.name.toLowerCase())) out.papers.push(c);
  }
  for (const s of Array.isArray(obj.setups) ? obj.setups.slice(0, MAX_SETUPS) : []) {
    const c = cleanSetup(s);
    if (c && !out.setups.some((x) => x.name.toLowerCase() === c.name.toLowerCase())) out.setups.push(c);
  }
  const m = typeof obj.model === 'string' ? obj.model.trim() : '';
  out.model = out.setups.some((x) => x.name === m) ? m : '';
  return out;
}

export const emptyPs = () => ({ setups: [], papers: [], model: '' });
export const isEmptyPs = (ps) => !ps || (!ps.setups?.length && !ps.papers?.length);
export const listSetups = (ps) => (Array.isArray(ps?.setups) ? ps.setups : []);
export const findSetup = (ps, name) => { const n = String(name || '').trim().toLowerCase(); return n ? listSetups(ps).find((s) => s.name.toLowerCase() === n) || null : null; };

/** A new list with `setup` added, or put in place of the one named `replaceName` (a rename keeps its place). { ok, ps, error? } */
export function upsertSetup(ps, setup, replaceName = null) {
  const c = cleanSetup(setup);
  if (!c) return { ok: false, error: 'bad' };
  const cur = { ...emptyPs(), ...(ps || {}) };
  const setups = [...listSetups(cur)];
  const at = replaceName ? setups.findIndex((s) => s.name.toLowerCase() === String(replaceName).toLowerCase()) : -1;
  const clash = setups.findIndex((s, i) => i !== at && s.name.toLowerCase() === c.name.toLowerCase());
  if (clash >= 0) return { ok: false, error: 'taken' };
  if (at >= 0) setups[at] = c; else { if (setups.length >= MAX_SETUPS) return { ok: false, error: 'many' }; setups.push(c); }
  const model = cur.model && replaceName && cur.model.toLowerCase() === String(replaceName).toLowerCase() ? c.name : cur.model;
  return { ok: true, ps: { ...cur, setups, model }, setup: c };
}

export function removeSetup(ps, name) {
  const cur = { ...emptyPs(), ...(ps || {}) };
  const n = String(name || '').toLowerCase();
  return { ...cur, setups: listSetups(cur).filter((s) => s.name.toLowerCase() !== n), model: cur.model && cur.model.toLowerCase() === n ? '' : cur.model };
}

/** Setups (and their custom papers) of another drawing's list, added here; a name already here gets "(2)". → { ps, added: [name] } */
export function copySetups(ps, other, names = null) {
  let cur = { ...emptyPs(), ...(ps || {}) };
  const added = [];
  const want = names ? new Set(names.map((n) => String(n).toLowerCase())) : null;
  for (const s of listSetups(other)) {
    if (want && !want.has(s.name.toLowerCase())) continue;
    let name = s.name, k = 2;
    while (findSetup(cur, name)) name = s.name.slice(0, 58) + ' (' + k++ + ')';
    const key = /^cust:(.*)$/.exec(s.paper || '');
    if (key) {   // its own paper comes too, unless one of that name is here
      const pd = (other.papers || []).find((p) => p.name.toLowerCase() === key[1].toLowerCase());
      if (pd && !(cur.papers || []).some((p) => p.name.toLowerCase() === pd.name.toLowerCase())) cur = { ...cur, papers: [...(cur.papers || []), pd] };
    }
    const r = upsertSetup(cur, { ...s, name });
    if (!r.ok) continue;
    cur = r.ps; added.push(name);
  }
  return { ps: cur, added };
}

// ---------------------------------------------------------------------------
// Papers

/** Every paper a person can choose: the standard ones, then their own: [{ key, label, w, h, unit, margins?, custom? }]. */
export function paperDefs(ps) {
  return [...PAPERS, ...(ps?.papers || []).map((p) => ({ key: 'cust:' + p.name, label: p.name + ' (' + p.w + ' × ' + p.h + ' mm)', w: p.w, h: p.h, unit: 'mm', margins: p.margins, custom: true }))];
}

export function addPaper(ps, def) {
  const c = cleanPaper(def);
  if (!c) return { ok: false, error: 'bad' };
  const cur = { ...emptyPs(), ...(ps || {}) };
  if (PAPERS.some((p) => p.label?.toLowerCase?.() === c.name.toLowerCase()) || (cur.papers || []).some((p) => p.name.toLowerCase() === c.name.toLowerCase())) return { ok: false, error: 'taken' };
  if ((cur.papers || []).length >= MAX_PAPERS) return { ok: false, error: 'many' };
  return { ok: true, ps: { ...cur, papers: [...(cur.papers || []), c] }, paper: c };
}

export function removePaper(ps, name) {
  const cur = { ...emptyPs(), ...(ps || {}) };
  const n = String(name || '').toLowerCase();
  return { ...cur, papers: (cur.papers || []).filter((p) => p.name.toLowerCase() !== n) };
}

/** The paper a setup plots on, as plot.js's modelSheet takes it: { key, unit: 'mm', w, h (orientation applied), x0, y0, margins (mm) }. */
export function paperFor(ps, setup) {
  const def = setup.paper ? paperDefs(ps).find((p) => p.key === setup.paper) : null;
  const k = def?.unit === 'in' ? 25.4 : 1;
  const a = def ? def.w * k : setup.w, b = def ? def.h * k : setup.h;
  const long = Math.max(a, b), short = Math.min(a, b), land = setup.orient !== 'portrait';
  const mg = def?.margins || { left: DEFAULT_MARGIN, bottom: DEFAULT_MARGIN, right: DEFAULT_MARGIN, top: DEFAULT_MARGIN };
  const m = land ? mg : { left: mg.bottom, bottom: mg.right, right: mg.top, top: mg.left };   // turned a quarter: the margins turn with the paper
  return { key: setup.paper || '', unit: 'mm', w: land ? long : short, h: land ? short : long, x0: 0, y0: 0, margins: { ...m } };
}

/** What plot.js's modelSheet takes for a setup (apart from the area): { paper, n, margins, offset }. */
export function sheetOptions(ps, setup) {
  const p = paperFor(ps, setup);
  return { paper: p, n: setup.scale || null, margins: p.margins, offset: setup.center ? null : { x: setup.ox || 0, y: setup.oy || 0 } };
}

/** A setup from the plot dialog's choices: { paperKey, paperW?, paperH?, orient, area, window, scale, center, ox, oy, style, pen }. */
export function setupFromState(name, st, ps) {
  const def = st.paper ? paperDefs(ps).find((p) => p.key === st.paper) : null;
  const k = def?.unit === 'in' ? 25.4 : 1;
  return cleanSetup({ name, paper: def ? def.key : '', w: def ? def.w * k : st.w, h: def ? def.h * k : st.h, orient: st.orient, area: st.area, window: st.window,
    scale: st.scale ? +st.scale : null, center: st.center !== false, ox: st.ox, oy: st.oy, style: st.style, pen: +st.pen || 0.25, tile: !!st.tile, overlap: st.overlap, skipEmpty: !!st.skipEmpty, blockProps: !!st.blockProps });
}

// ---------------------------------------------------------------------------
// Files

const AREA_TYPE = { display: 0, extents: 1, window: 4, layout: 5 };   // the plot area type of a plot settings record (0 display, 1 extents, 2 limits, 3 view, 4 window, 5 layout)
const FLAG_CENTER = 4, FLAG_STDSCALE = 16, FLAG_PLOTSTYLES = 32, FLAG_LINEWEIGHTS = 128, FLAG_UPDATE = 1024, FLAG_MODEL = 1024, FLAG_VPFIRST = 512;

/**
 * A setup as a plot settings record (the DWG reader's field names, millimetres), what the DWG writer and the DXF writer both take.
 * ctx: { doc, styleSheetName (fn), pageSetupName }. Landscape = rotation 1 on a paper whose width is the short side.
 */
export function setupToFile(setup, ctx = {}) {
  const std = setup.paper ? paperByKey(setup.paper) : null;
  const k = std?.unit === 'in' ? 25.4 : 1;
  const long = std ? std.w * k : setup.w, short = std ? std.h * k : setup.h;
  const s = setup.scale && ctx.doc ? sOf(ctx.doc, 'mm', setup.scale) : setup.scale ? 1 / setup.scale : null;   // mm of paper per model unit
  const fit = !setup.scale || setup.area === 'layout';
  const mg = paperFor(ctx.ps, { ...setup, orient: 'portrait' }).margins;   // unrotated paper margins
  const layoutArea = setup.area === 'layout';
  const flags = FLAG_UPDATE | FLAG_PLOTSTYLES | FLAG_LINEWEIGHTS | (setup.center ? FLAG_CENTER : 0) | (fit && !layoutArea ? FLAG_STDSCALE : 0);
  return {
    pageSetupName: ctx.pageSetupName ?? setup.name, printer: 'none_device', flags,
    margins: { left: mg.left, bottom: mg.bottom, right: mg.right, top: mg.top },
    paperWidth: short, paperHeight: long, paperSize: (std ? std.media || std.key.toUpperCase().replace(/-/g, '_') : 'User') + '_(' + short.toFixed(2) + '_x_' + long.toFixed(2) + '_MM)',
    origin: { x: setup.center ? 0 : setup.ox || 0, y: setup.center ? 0 : setup.oy || 0 },
    paperUnits: 1, rotation: setup.orient === 'portrait' ? 0 : 1, plotType: AREA_TYPE[setup.area] ?? 1,
    windowMin: { x: setup.window?.minX ?? 0, y: setup.window?.minY ?? 0 }, windowMax: { x: setup.window?.maxX ?? 0, y: setup.window?.maxY ?? 0 },
    realWorldUnits: 1, drawingUnits: fit || !(s > 0) ? 1 : 1 / s, scaleType: layoutArea ? 16 : 0, scaleFactor: fit || !(s > 0) ? 1 : s,
    styleSheet: setup.style && ctx.styleSheetName ? ctx.styleSheetName(setup.style) : '',
  };
}

/** A setup from another program's plot settings record (the DWG reader's field names), or null when it says nothing usable. */
export function setupFromFile(rec, ctx = {}) {
  if (!rec) return null;
  let w = num(rec.paperWidth), h = num(rec.paperHeight);
  const units = rec.paperUnits === 0 ? 25.4 : rec.paperUnits === 2 ? 0 : 1;
  if (!units || !(w > 0 && h > 0)) return null;
  w *= units; h *= units;
  const rot = num(rec.rotation);
  const landscape = (rot % 2 ? h : w) >= (rot % 2 ? w : h);
  const std = matchPaper(Math.max(w, h), Math.min(w, h), 'mm', /full[\s_]*bleed/i.test(String(rec.paperSize || '')));   // AutoCAD's ISO_full_bleed_A1_(…): the sheet with no margin
  const type = num(rec.plotType);
  const area = type === 1 ? 'extents' : type === 4 ? 'window' : type === 0 ? 'display' : type === 5 ? 'layout' : 'extents';
  const flags = num(rec.flags);
  const center = !!(flags & FLAG_CENTER);
  let scale = null;
  const fitFlag = !!(flags & FLAG_STDSCALE) && num(rec.scaleType) === 0;
  if (!fitFlag && area !== 'layout') {
    const rw = num(rec.realWorldUnits), du = num(rec.drawingUnits);
    const sPaper = rw > 0 && du > 0 ? rw / du : num(rec.scaleType) === 16 ? 1 : num(rec.scaleFactor);   // paper units per drawing unit
    if (sPaper > 0) { const nn = ctx.doc ? nOf(ctx.doc, 'mm', sPaper * units) : 1 / (sPaper * units); scale = Math.round(nn * 1e6) / 1e6; }
  }
  const wmin = rec.windowMin || {}, wmax = rec.windowMax || {};
  const win = type === 4 && num(wmax.x) > num(wmin.x) && num(wmax.y) > num(wmin.y) ? { minX: num(wmin.x), minY: num(wmin.y), maxX: num(wmax.x), maxY: num(wmax.y) } : null;
  const ss = String(rec.styleSheet || '').trim().replace(/\.(ctb|stb)$/i, '');
  return cleanSetup({ name: ctx.name || String(rec.pageSetupName || '').trim() || 'Imported', paper: std?.key || '', w: Math.max(w, h), h: Math.min(w, h), orient: landscape ? 'landscape' : 'portrait', area, window: win,
    scale, center, ox: num(rec.origin?.x) * units, oy: num(rec.origin?.y) * units, style: ss, pen: 0.25, fromFile: true });
}

/** A DXF LAYOUT / PLOTSETTINGS group list's plot fields as a record (groups 1 2 4 40-49 70 72 73 74 75 7 140-143), via `get(code)`. */
export function rawFromDxf(get, num2 = num) {
  return {
    pageSetupName: String(get(1) ?? ''), printer: String(get(2) ?? ''), paperSize: String(get(4) ?? ''), flags: num2(get(70)),
    margins: { left: num2(get(40)), bottom: num2(get(41)), right: num2(get(42)), top: num2(get(43)) },
    paperWidth: num2(get(44)), paperHeight: num2(get(45)), origin: { x: num2(get(46)), y: num2(get(47)) },
    paperUnits: get(72) === undefined ? 1 : num2(get(72)), rotation: num2(get(73)), plotType: num2(get(74)),
    windowMin: { x: num2(get(48)), y: num2(get(49)) }, windowMax: { x: num2(get(140)), y: num2(get(141)) },
    realWorldUnits: num2(get(142), 1), drawingUnits: num2(get(143), 1), scaleType: num2(get(75)), scaleFactor: 0, styleSheet: String(get(7) ?? '').trim().slice(0, 64),
  };
}

/** A DWG model layout's `paper` (dwg/read.js) as a record. */
export function recFromDwgPaper(p) {
  if (!p) return null;
  return { pageSetupName: p.pageSetupName, printer: p.printer, flags: p.flags, margins: p.margins, paperWidth: p.w, paperHeight: p.h, origin: p.origin, paperUnits: p.units,
    rotation: p.rotation, plotType: p.plotType, windowMin: p.windowMin, windowMax: p.windowMax, realWorldUnits: p.realWorldUnits, drawingUnits: p.drawingUnits,
    scaleType: p.scaleType, scaleFactor: p.scaleFactor, styleSheet: p.styleSheet };
}

const isDefaultRec = (rec) => !rec || ((num(rec.plotType) === 5 || num(rec.plotType) === 0) && !String(rec.pageSetupName || '').trim()
  && Math.abs(num(rec.origin?.x)) < 1e-9 && Math.abs(num(rec.origin?.y)) < 1e-9 && (Math.abs(num(rec.scaleFactor, 1) - 1) < 1e-9 || !(num(rec.scaleFactor) > 0)) && (num(rec.scaleType) === 16 || num(rec.scaleType) === 0));

/**
 * What a file's plot settings make of page setups. `layouts` = [{ name, rec }] (paper space sheets, then the model with name 'Model'),
 * `named` = [{ name, rec }] (the PLOTSETTINGS objects). → { setups, layoutSetups: { layout name: setup name }, model }.
 * A sheet whose plot settings say nothing beyond "plot the layout" gets none, so a plain file gains no clutter.
 */
export function setupsFromFile(layouts, named, ctx = {}) {
  const out = { setups: [], layoutSetups: {}, model: '' };
  const add = (name, rec) => {
    const s = setupFromFile(rec, { ...ctx, name });
    if (!s) return null;
    const same = out.setups.find((x) => x.name === s.name);
    if (same) { const a = JSON.stringify({ ...same, name: 0 }), b = JSON.stringify({ ...s, name: 0 }); if (a === b) return same.name; s.name = s.name.slice(0, 58) + ' (2)'; }
    if (out.setups.length < MAX_SETUPS) out.setups.push(s);
    return s.name;
  };
  for (const n of named || []) if (String(n.name || '').trim()) add(String(n.name).trim(), n.rec);
  for (const l of layouts || []) {
    const rec = l.rec;
    const nm = String(rec?.pageSetupName || '').trim();
    if (!nm && isDefaultRec(rec)) continue;
    const got = add(nm || l.name, rec);
    if (!got) continue;
    if (/^model$/i.test(l.name)) out.model = got; else out.layoutSetups[l.name] = got;
  }
  return out;
}

// ---------------------------------------------------------------------------
// The drawing's side: which setup is current where (one undo step each)

export const currentName = (doc) => String((doc.layout ? doc.layout.pageSetup : doc.meta?.pageSetups?.model) || '');
export const currentSetup = (doc) => findSetup(doc.meta?.pageSetups, currentName(doc));

/** Keep a new list with the drawing (inside doc.change). Sheets whose setup is gone lose it. */
export function storeList(doc, ps) {
  const clean = cleanPageSetups(ps);
  if (isEmptyPs(clean)) doc.setMeta({ pageSetups: undefined }); else doc.setMeta({ pageSetups: clean });
  if (doc.layouts.some((l) => l.pageSetup && !findSetup(clean, l.pageSetup))) doc.setLayouts(doc.layouts.map((l) => { if (!l.pageSetup || findSetup(clean, l.pageSetup)) return l; const { pageSetup, ...rest } = l; void pageSetup; return rest; }));
}

/** Make `name` ('' = none) the current setup of the open sheet or the model, and give that sheet or the model the setup's plot style table (and a sheet the setup's paper). */
export function assignCurrent(doc, name) {
  const ps = doc.meta?.pageSetups, setup = findSetup(ps, name);
  if (name && !setup) return false;
  if (doc.layout) {
    const lay = doc.layout;
    // as AutoCAD: the sheet takes the setup's paper (its own corner x0, y0 stays)
    const pp = setup ? paperFor(ps, setup) : null;
    const paper = pp ? { ...(pp.key ? { key: pp.key } : {}), unit: 'mm', w: pp.w, h: pp.h, x0: lay.paper?.x0 || 0, y0: lay.paper?.y0 || 0 } : null;
    doc.setLayouts(doc.layouts.map((l) => { if (l !== lay) return l; const { pageSetup, ...rest } = l; void pageSetup; return { ...rest, ...(setup ? { pageSetup: setup.name } : {}), ...(setup?.style ? { plotStyle: setup.style } : {}), ...(paper ? { paper } : {}) }; }));
  } else {
    doc.setMeta({ pageSetups: { ...(ps || emptyPs()), model: setup ? setup.name : '' }, ...(setup?.style ? { plotStyles: { tables: doc.meta.plotStyles?.tables || [], model: setup.style } } : {}) });
  }
  return true;
}

// ---------------------------------------------------------------------------
// For the writers (dwg-save.js builds the model both the DWG and the DXF writer take)

/**
 * What a sheet (or the model, name null) adds to its LAYOUT's plot settings: { paper, plotFlags } or null when its page setup says
 * nothing. A sheet keeps its own paper and size (they belong to its viewports); the model takes the setup's paper too.
 */
export function layoutPlotFields(doc, name, { styleSheetName } = {}) {
  const ps = doc?.meta?.pageSetups;
  if (!ps || isEmptyPs(ps)) return null;
  const sheet = name ? (doc.layouts || []).find((l) => l.name === name) : null;
  const sname = name ? sheet?.pageSetup : ps.model;
  const setup = findSetup(ps, sname);
  if (!setup) return null;
  const rec = setupToFile(setup, { doc, ps, styleSheetName, pageSetupName: setup.name });
  const paper = { pageSetup: setup.name, plotType: rec.plotType, origin: rec.origin, windowMin: rec.windowMin, windowMax: rec.windowMax, realWorldUnits: rec.realWorldUnits,
    drawingUnits: rec.drawingUnits, scaleType: rec.scaleType, scale: rec.scaleFactor, ...(rec.styleSheet ? { styleSheet: rec.styleSheet } : {}) };
  if (name ? sheet?.plotStyle : doc.meta?.plotStyles?.model) delete paper.styleSheet;   // the sheet's (or the model's) own choice of plot style table is the one the file names
  if (!name) Object.assign(paper, { name: rec.paperSize, w: rec.paperWidth, h: rec.paperHeight, units: rec.paperUnits, rotation: rec.rotation, left: rec.margins.left, bottom: rec.margins.bottom, right: rec.margins.right, top: rec.margins.top });
  // 1024 marks the "Model" page setup (kModelType): on a layout AutoCAD treated it as the Model and left
  // the paper out of place. A layout gets 512 (viewports first), as the layouts AutoCAD makes.
  return { paper, plotFlags: name ? (rec.flags & ~FLAG_MODEL) | FLAG_VPFIRST : rec.flags };
}

/** The named setups as plot settings records, for the PLOTSETTINGS objects: [{ name, plot }]. */
export function namedForFile(doc, { styleSheetName } = {}) {
  const ps = doc?.meta?.pageSetups;
  return listSetups(ps).map((s) => ({ name: s.name, plot: setupToFile(s, { doc, ps, styleSheetName }) }));
}
