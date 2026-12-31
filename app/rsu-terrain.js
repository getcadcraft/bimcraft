/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rsu-terrain.js: res-ui.js's 17 bindings for this topic, moved out of mountRes() unchanged (0.11 PERF.78, perf-finish-11 bimcraft: one module per panel section; no behaviour change).
 * mountRsuTerrain(ctx) is called once by mountRes(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountRes() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { loadTin, placeTerrain, replaceTerrainSurface, TERRAIN_LIMITS, clampDetail, groundCell, thinToGrid, drawingContours, readLandXmlSurfaces, parsePointText, autoOffset, toModel, readTerrain, groundPoints, existingSurface, finishedSurface, landXml, placeHardscape, changeTerrain, changePad, changeHardscape, HARD_KINDS } from './res-terrain.js';
import { placeRegion, changeRegion, rgQuantities, REGION_KINDS, REGION_TOKENS, REGION_COLOURS } from './res-terrain-regions.js';   // 0.13 FX.719 P2
import { isMetric, parseLen, lenWhy } from './model-units.js';
import { el } from './ui-util.js';
import { labelPoint } from './model-rooms.js';
import { mountRsuTerrainEdit } from './rsu-terrain-edit.js';   // MW.1535: boundary, points, ground type, slab
import { readMaterials } from './project-materials.js';
import { shapeWords } from './shape-words.js';   // MW.1655

export function mountRsuTerrain(ctx) {
  const { R, t, L, writer, levelGuid, inv4m } = ctx;
  shapeWords();

  /** The ground level (the one at elevation 0, else the lowest): the plan the terrain draws on. */
  const groundLevel = () => { const L2 = ctx.A.S.data?.levels || []; return L2.find((l) => Math.abs(l.elevation) < 1) || L2[0] || null; };
  const storeyM = (storey) => { const w = writer(); return w ? w.storeyWorld(storey) : null; };
  /** Plan of the level shown ↔ world (the site's) mm. */
  const toWorld = (p) => { const M = storeyM(ctx.A.S.level); return M ? ctx.apply4m(M, p[0], p[1], 0) : [p[0], p[1], 0]; };
  const toPlan = (x, y) => { const M = storeyM(ctx.A.S.level); if (!M) return [x, y]; const q = ctx.apply4m(inv4m(M), x, y, 0); return [q[0], q[1]]; };
  function buildingCentre() {
    const ws = ctx.A.wallsHere();
    if (!ws.length) return [0, 0];
    let x = 0, y = 0;
    for (const w of ws) { x += w.a[0] + w.b[0]; y += w.a[1] + w.b[1]; }
    const c = toWorld([x / ws.length / 2, y / ws.length / 2]);
    return [c[0], c[1]];
  }
  // ---- 0.13 FX.719 P1: Ground detail (remembered in localStorage), the cloud formats the file route reads ----
  const CLOUD_RE = /\.(las|laz|e57|ply|pcd|pts|xyz)$/i;
  const DETAIL_KEY = 'bc-terrain-detail';
  R.tr.detail = (() => { try { const v = Number(localStorage.getItem(DETAIL_KEY)); return TERRAIN_LIMITS.choices.includes(v) ? v : TERRAIN_LIMITS.points; } catch (e) { return TERRAIN_LIMITS.points; } })();
  const detailLabel = (n) => t(n >= TERRAIN_LIMITS.max ? 'res.tr.detail.slow' : 'res.tr.detail.n', { n: n.toLocaleString('en-US') });
  /** The Terrain tool's row (ui.inc): the Ground detail select goes in before the file is picked, and the file chooser takes the cloud formats. */
  function wireRow() {
    const row = (ctx.A.root || document).querySelector?.('[data-mopts="terrain"]');
    if (!row || row.querySelector('[data-res-trdetail]')) return;
    const fi = row.querySelector('[data-res-trfile]');
    if (fi) fi.accept = '.csv,.txt,.xyz,.pts,.pnezd,.dxf,.dwg,.las,.laz,.e57,.ply,.pcd,.tif,.tiff,.asc,.xml,.landxml,.ifc';
    const sel = el('select', { className: 'bc-mb-select field-cc', 'data-res-trdetail': '', 'aria-label': t('res.tr.detail'), title: t('res.tr.detail.title') }, ...TERRAIN_LIMITS.choices.map((n) => el('option', { value: String(n) }, detailLabel(n))));
    sel.value = String(R.tr.detail);
    sel.addEventListener('change', () => { R.tr.detail = clampDetail(sel.value); try { localStorage.setItem(DETAIL_KEY, String(R.tr.detail)); } catch (e) { /* private window */ } });
    row.prepend(el('label', {}, el('span', {}, t('res.tr.detail') + ' '), sel));
  }
  /** The Region tool's row (ui.inc): its kind and depth set what the next region drawn is. */
  function wireRegionRow() {
    const row = (ctx.A.root || document).querySelector?.('[data-mopts="region"]');
    if (!row || row.dataset.bound) return;
    row.dataset.bound = '1';
    const kind = row.querySelector('[data-res-rgkind]'), depth = row.querySelector('[data-res-rgdepth]');
    kind?.addEventListener('change', () => { R.tr.region.kind = kind.value; });
    depth?.addEventListener('change', () => { const mm = parseLen(depth.value, ctx.A.units()); if (mm > 0) R.tr.region.depth = mm; else ctx.A.host.status(lenWhy(t), true); depth.value = L(R.tr.region.depth); });
    if (kind) kind.value = R.tr.region.kind;
    if (depth) depth.value = L(R.tr.region.depth);
  }
  async function ensureTin() { wireRow(); wireRegionRow(); if (!R.tr.tinReady) { await loadTin(); R.tr.tinReady = true; } }
  function makeFromSpots() {
    if (R.tr.spots.length < 3) { ctx.A.host.status(t('res.err.spots'), true); return; }
    ensureTin().then(() => {
      const pts = R.tr.spots.map((q) => ({ x: q.x, y: q.y, z: q.z }));
      R.tr.spots = [];
      ctx.A.commit(placeTerrain({ source: 'sketch', points: pts, interval: isMetric(ctx.A.units()) ? 500 : 304.8 }), { label: t('res.terrain'), verb: t('model.verb.placed') });
    }).catch((e) => ctx.A.host.status(String(e.message || e), true));
  }
  /** Survey points from a file: points text, DXF / DWG contours, LAS / LAZ, GeoTIFF / ASCII grid. → { points (source units), lines, unit } */
  async function readGroundFile(f) {
    const name = f.name.toLowerCase();
    if (CLOUD_RE.test(name)) {   // LAS / LAZ / E57 / PLY / PCD / PTS / XYZ through pointcloud.js (a .xyz that is a plain points list falls through to the list reader)
      try {
        const PC = await import('./pointcloud.js');
        const info = await PC.readCloudInfo(f);
        const cloud = await PC.loadCloud(f, info, { budget: 400000 });
        const classed = !!(cloud.cls && cloud.classCounts?.get(2));
        const pts = [];
        for (let i = 0; i < cloud.n; i++) { if (classed && cloud.cls[i] !== 2) continue; pts.push({ x: cloud.pos[3 * i] + cloud.origin[0], y: cloud.pos[3 * i + 1] + cloud.origin[1], z: cloud.pos[3 * i + 2] + cloud.origin[2] }); }
        const unit = cloud.unit || R.tr.unit;
        const gc = groundCell(pts, R.tr.detail, ctx.UNIT_MM[unit]);   // the lowest point in each cell (ground): about sqrt(area / detail), 0.05 m to 1 m
        return { cellM: gc.m, points: thinToGrid(pts, gc.cell), lines: [], unit, zUnit: cloud.zUnit || unit, crs: info.crs || null, source: /\.(las|laz)$/.test(name) ? 'las' : 'cloud', cloudRead: cloud.n, unclassified: !classed };
      } catch (e) { if (!/\.(xyz|pts)$/.test(name)) throw e; }
    }
    if (/\.(tif|tiff|asc)$/.test(name)) {
      const RS = await import('./raster.js');
      const src = await RS.openRaster([f]);
      const step = Math.max(1, Math.ceil(Math.sqrt(src.width * src.height / 15000)));
      const grid = await RS.readWindow(src, { step });
      const TR = await import('./terrain.js');
      const unit = src.xyUnit || src.zUnit || R.tr.unit;
      return { points: TR.gridPoints(grid, src, { fn: (x, y) => [x, y] }), lines: [], unit, zUnit: src.zUnit || unit, crs: src.crs || null };
    }
    if (/\.(dxf|dwg)$/.test(name)) {
      let model;
      if (name.endsWith('.dwg')) { const D = await import('./dwg/read.js'); model = D.readDwg(new Uint8Array(await f.arrayBuffer())); }
      else { const D = await import('./dxf-model.js'); model = D.readDxfModel(await f.text()); }
      const r = drawingContours(model);
      // 0.10 BK.8 (units on import): the drawing's own $INSUNITS when it states one this tool reads (it was ignored); else asked first
      const said = { 2: 'ft', 4: 'mm', 6: 'm', 21: 'ftUS' }[model.header?.INSUNITS | 0] || null;
      const unit = await groundUnit(f, name.endsWith('.dwg') ? 'DWG' : 'DXF', said);
      return unit ? { points: r.points, lines: r.lines, unit } : null;
    }
    if (/\.ifc$/.test(name)) {   // 0.13 FX.720: CivilCraft's IFC ground (or another BimCraft terrain), read in a second model, its own triangles kept
      const e = ctx.A.ed();
      if (!e) throw new Error(t('eg58.nomodel'));
      const RI = await import('./res-terrain-ifc.js');
      const ifc = RI.readIfcSurfaces(e.api, new Uint8Array(await f.arrayBuffer()));
      if (!ifc.surfaces.length) throw new Error(t('res.ifc.none', { file: f.name }) + (ifc.notes.length ? ' ' + ifc.notes.join(' ') : ''));
      const i = ifc.surfaces.length > 1 ? await chooseSurface(ifc.surfaces) : 0;
      if (i < 0) return null;
      const sf = ifc.surfaces[i];
      return { points: sf.pts, lines: [], faces: sf.faces, unit: 'mm', source: 'ifc', notes: ifc.notes, surface: sf.name };
    }
    if (/\.(xml|landxml)$/.test(name)) {   // 0.6 DF.24: CivilCraft's LandXML surfaces, their own triangles kept
      const lx = readLandXmlSurfaces(await f.text());
      const i = lx.surfaces.length > 1 ? await chooseSurface(lx.surfaces) : 0;
      if (i < 0) return null;
      const sf = lx.surfaces[i];
      return { points: sf.pts, lines: [], faces: sf.faces.length ? sf.faces : null, unit: lx.unit, source: 'landxml', notes: lx.notes, surface: sf.name };
    }
    const unit = await groundUnit(f, t('res.tr.pointsfile'), null);   // a list of points states no unit: asked first (it was read in the Units list's unit, feet unless changed)
    return unit ? { points: parsePointText(await f.text()), lines: [], unit } : null;
  }
  /** 0.10 BK.8: the unit of a ground file. Stated by the file: used and said. Else the shell's one dialog (remembered per file), with this tool's units as its choices. → unit | null (not answered) */
  async function groundUnit(f, format, said) {
    const IU = window.ccImportUnits, id = (u) => (u === 'ftUS' ? 'usft' : u), back = (u) => (u === 'usft' ? 'ftUS' : u);
    if (!IU) return said || R.tr.unit;
    const a = await IU.resolve({ file: f, format, stated: said ? id(said) : null, choices: Object.keys(ctx.UNIT_MM).map(id), suggest: id(R.tr.unit), say: (s) => { R.tr.unitSaid = s; ctx.A.host.status(s); } });
    return a ? back(a.unit) : null;
  }
  /** A LandXML file with several surfaces: which one is the ground (0.6 DF.24). → its index, or −1 (Cancel). */
  function chooseSurface(list) {
    return new Promise((done) => {
      const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-lx-h', 'data-res-lxdialog': '' },
        el('form', { method: 'dialog' },
          el('h2', { className: 'bc-h', id: 'bc-lx-h' }, t('res.lx.choose')),
          el('p', { className: 'bc-lib-actions' }, ...list.map((sf, i) => el('button', { type: 'submit', className: i ? 'btn-line btn-sm-cc' : 'btn-plot btn-sm-cc', value: String(i), 'data-res-lxpick': String(i) }, t('res.lx.option', { name: sf.name, n: sf.pts.length }))),
            el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('model.gp.cancel')))));
      dlg.addEventListener('close', () => { const v = dlg.returnValue; dlg.remove(); done(v === 'cancel' || v === '' ? -1 : Number(v)); });
      ctx.A.root.append(dlg);
      dlg.showModal();
    });
  }
  /** 0.8 D8.9 item 3: the file's own system against the model's (georef-ui.js decideFile); "Reproject into the model's system" moves the points through proj4. → r | null (cancelled) */
  async function inModelSystem(f, r) {
    const e = ctx.A.ed();
    if (!e) return r;
    const [{ readGeoref }, P, C, GU, GC] = await Promise.all([import('./ifc-geo.js'), import('./crs-pick.js'), import('./crs.js'), import('./georef-ui.js'), import('./georef-cloud.js')]);
    if (!C.catalogLoaded()) await C.loadCatalog();
    let g = null;
    try { g = readGeoref(e.api, e.mid); } catch (err) { g = null; }
    const ms = g ? P.modelSystem(g.crs) : null;
    if (!ms || ms.crs.unit === 'deg') return r;   // the model has no system chosen: the file keeps its own, as before
    const box = GC.boxOf(GC.pointsXY([...r.points, ...r.lines.flat()]));
    const d = await GU.decideFile({ file: f, fileCrs: r.crs || null, modelCrs: ms.crs, box, say: (...a) => ctx.A.host.status(...a), near: g.kind === 'site' ? [g.lon, g.lat] : null });
    if (!d) return null;
    if (d.problems?.length) GU.sendProblems(d.problems);
    if (d.action !== 'reproject') return r;
    const out = await GU.reprojectGround({ r, from: d.from, modelCrs: ms.crs, file: f, say: (...a) => ctx.A.host.status(...a) });
    if (!out) return null;
    if (out.refused) return r;
    GU.sendProblems([...d.problems, ...out.problems]);
    ctx.A.host.status(t('georef.file.done', { n: out.r.points.length.toLocaleString('en-US'), file: f.name, from: d.from.name, to: ms.crs.name }), false, true);
    return out.r;
  }
  /** The sentence after a ground was made: what was kept of what was read, and how far the left-out points sit from it. */
  /** A writer only while the model is really open: between the old model closing and the new one opening the editor has no model id (a new ModelWriter then throws). */
  const liveWriter = () => { try { const e = ctx.A.ed(); return e && e.mid != null ? writer() : null; } catch (err) { return null; } };
  function thinNote() {
    const w = liveWriter(), trn = w && readTerrain(w);
    if (!trn || !trn.read) return '';
    if (trn.kept >= trn.read) return t('res.tr.kept.all', { n: trn.kept.toLocaleString('en-US') });
    return t('res.tr.thinned', { kept: trn.kept.toLocaleString('en-US'), read: trn.read.toLocaleString('en-US'), rms: L(trn.thinRms), max: L(trn.thinMax) });
  }
  /** The state after a change has been applied (the commit queue is empty). */
  const settled = () => new Promise((done) => { const tick = () => { const S = ctx.A.S; if (S && !S.busy && !S.reloading && !(S.queue || []).length && ctx.A.ed()?.mid != null) done(); else setTimeout(tick, 30); }; setTimeout(tick, 0); });
  async function groundFromFile(f) {
    try {
      await ensureTin();
      ctx.A.host.status(t('res.tr.reading', { name: f.name }));
      R.tr.unitSaid = '';
      let r = await readGroundFile(f);
      if (!r) { ctx.A.host.status(R.tr.unitSaid || ''); return; }
      r = await inModelSystem(f, r);   // 0.8 D8.9 item 3: a file in another system than the model's is offered the model's
      if (!r) { ctx.A.host.status(''); return; }
      await makeGround(f, r);
    } catch (e) { console.error(e); ctx.A.host.status(t('res.err.readground', { why: e.message || e }), true); }
  }
  /** The unit, datum and offset steps, then the terrain: r = { points, lines, unit, source?, faces?, … } (source units). → the terrain's thinning numbers */
  async function makeGround(f, r, opt = {}) {
    {
      const all = [...r.points, ...r.lines.flat()];
      if (all.length < 3) { ctx.A.host.status(t('res.err.nosurvey'), true); return; }
      const k = ctx.UNIT_MM[r.unit] || 1;
      const offset = autoOffset(all, k, buildingCentre());
      // the datum: the ground near the building sits 8" under the first floor
      const c = buildingCentre(), near = all.filter((p) => Math.hypot(p.x * k - offset[0] - c[0], p.y * k - offset[1] - c[1]) < 10000).map((p) => p.z).sort((a, b) => a - b);
      const zs = near.length ? near : all.map((p) => p.z).sort((a, b) => a - b);
      const datum = zs[Math.floor(zs.length / 2)] + 200 / k;
      const pts = toModel(r.points, { unitMm: k, offset, datum }), lines = r.lines.map((l) => toModel(l, { unitMm: k, offset, datum }));
      const detail = clampDetail(opt.detail ?? R.tr.detail);
      const spec = { source: r.source || (/\.(las|laz)$/i.test(f.name) ? 'las' : /\.(tif|tiff|asc)$/i.test(f.name) ? 'grid' : /\.(dxf|dwg)$/i.test(f.name) ? 'contours' : 'points'), points: pts, lines, faces: r.faces || null, datum, offset, unit: r.unit, detail, interval: isMetric(ctx.A.units()) ? 500 : 304.8 };
      if (opt.baseMode === 'thickness' && opt.thickness > 0) { spec.baseMode = 'thickness'; spec.thickness = opt.thickness; }
      if (R.terrain && opt.replace === undefined && !window.confirm(t('res.tr.replace.ask'))) { ctx.A.host.status(''); return null; }
      const replace = !!R.terrain && opt.replace !== false;
      if (R.terrain && !replace) { ctx.A.host.status(t('res.err.terrainthere'), true); return null; }
      ctx.A.commit(replace ? replaceTerrainSurface(R.terrain.guid, spec) : placeTerrain(spec), { label: t('res.terrain'), verb: t(replace ? 'model.verb.changed' : 'model.verb.placed') });
      await settled();
      const note = thinNote();
      if (r.source === 'landxml') ctx.A.host.status(t('res.lx.done', { name: r.surface, n: r.points.length }) + (r.notes?.length ? ' ' + r.notes.join(' ') : '') + ' ' + note, false, true);
      else ctx.A.host.status([r.unclassified ? t('res.tr.unclassified') : '', r.cellM ? t('res.tr.cell', { cell: r.cellM < 1 ? (Math.round(r.cellM * 100) / 100) + ' m' : '1 m' }) : '', note].filter(Boolean).join(' '), false, true);
      const w = liveWriter(), trn = w && readTerrain(w);
      return trn ? { read: trn.read, kept: trn.kept, rms: trn.thinRms, max: trn.thinMax, replaced: replace } : null;
    }
  }
  function exportLandXml() {
    const w = writer(), trn = w && readTerrain(w);
    if (!trn || !R.tr.tinReady) { ctx.A.host.status(t('res.err.noterrain'), true); return; }
    const ex = existingSurface(trn), fin = finishedSurface(w, trn);
    const base = String(ctx.A.host.fileName?.() || 'model').replace(/\.ifc$/i, '');
    ctx.A.host.download(base + ' terrain.xml', landXml([{ name: t('res.tr.existing'), surface: ex }, { name: t('res.tr.finished'), surface: fin }], { name: base, unit: isMetric(ctx.A.units()) ? 'm' : 'ft' }), 'application/xml');   // i18n-ignore: a file name
    ctx.A.host.status(t('res.tr.xmldone'));
  }
  const TE = mountRsuTerrainEdit(ctx, { toWorld, toPlan, ensureTin });
  function terrainScene(scene) {
    const g = groundLevel();
    if (!R.terrain || !g || ctx.A.S.level !== g.id) return;
    const k = ctx.A.kb();
    if (R.tr.contours) {
      const thin = [], lines = [];
      for (const c of R.tr.contours) {
        const P = c.pts.map((q) => toPlan(q.x, q.y));
        const major = Math.abs(Math.round(c.z / (R.terrain.interval * 5)) * R.terrain.interval * 5 - c.z) < 1;
        for (let i = 0; i + 1 < P.length; i++) (major ? lines : thin).push([P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]]);
      }
      scene.symbols.unshift({ key: null, thin, lines });
    }
    if (R.terrain.boundary?.length) { const P = R.terrain.boundary.map(([x, y]) => toPlan(x, y)); scene.symbols.push({ key: null, dashed: ctx.pp(P), poly: P, roof: true }); }   // MW.1535
    for (const pd of R.pads) if (pd.shape) scene.symbols.push({ key: k + pd.id, dashed: ctx.pp(pd.shape.poly.map(([x, y]) => toPlan(x, y))), poly: pd.shape.poly.map(([x, y]) => toPlan(x, y)), roof: true });
    for (const h of R.hards) if (h.points.length >= 3) scene.symbols.push({ key: k + h.id, lines: ctx.pp(h.points), poly: h.points, roof: true });
    // 0.13 FX.719 P2: terrain regions: a dashed outline in the colour of their kind (the plan view has no tint fill for symbols)
    for (const rg of R.regions) if (rg.points.length >= 3) { const P = rg.points.map(([x, y]) => toPlan(x, y)); scene.symbols.push({ key: k + rg.id, dashed: ctx.pp(P), poly: P, roof: true, color: REGION_TOKENS[rg.kind] }); }
  }
  function terrainOverlay(o) {
    if (ctx.A.S.tool === 'terrain' && !TE.overlay(o)) {
      for (const q of R.tr.spots) { const p = toPlan(q.x, q.y); o.points.push(p); }
      if (R.tr.at) o.hud = { p: R.tr.at, text: t('res.tr.hud.spot', { z: L(R.tr.z), n: R.tr.spots.length }) };
    }
    if (ctx.A.S.tool === 'paving') {
      const hd = R.tr.hard, pts = hd.pts || [];
      if (hd.at) o.snap = hd.at;
      for (const q of pts) o.points.push(q);
      const all = hd.at ? [...pts, hd.at.p] : pts;
      for (let i = 0; i + 1 < all.length; i++) o.lines.push([all[i][0], all[i][1], all[i + 1][0], all[i + 1][1]]);
      if (all.length >= 3) o.dashed.push([all[all.length - 1][0], all[all.length - 1][1], all[0][0], all[0][1]]);
      if (hd.at) o.hud = { p: hd.at.p, text: t('res.hard.' + hd.kind) };
    }
    if (ctx.A.S.tool === 'region') {
      const rd = R.tr.region, pts = rd.pts || [];
      if (rd.at) o.snap = rd.at;
      for (const q of pts) o.points.push(q);
      const all = rd.at ? [...pts, rd.at.p] : pts;
      for (let i = 0; i + 1 < all.length; i++) o.lines.push([all[i][0], all[i][1], all[i + 1][0], all[i + 1][1]]);
      if (all.length >= 3) o.dashed.push([all[all.length - 1][0], all[all.length - 1][1], all[0][0], all[0][1]]);
      if (rd.at) o.hud = { p: rd.at.p, text: t('res.rg.kind.' + rd.kind) };
    }
    if (ctx.A.S.tool === 'pad' && R.tr.padHover) { o.walls.push(R.tr.padHover); o.hud = { p: labelPoint(R.tr.padHover), text: t('res.pad.hud') }; }
  }
  function finishPaving() {
    const pts = R.tr.hard.pts;
    R.tr.hard.pts = null;
    if (!pts || pts.length < 3) { ctx.A.host.status(t('res.err.hardscape'), true); return; }
    ensureTin().then(() => ctx.A.commit(placeHardscape({ level: levelGuid(), points: pts, kind: R.tr.hard.kind }), { label: t('res.hard.' + R.tr.hard.kind), verb: t('model.verb.placed') }));
  }
  function finishRegion() {
    const pts = R.tr.region.pts;
    R.tr.region.pts = null;
    if (!pts || pts.length < 3) { ctx.A.host.status(t('res.err.region'), true); return; }
    const world = pts.map((q) => { const m = toWorld(q); return [m[0], m[1]]; });   // regions are kept in the site's own millimetres
    const { kind, depth } = R.tr.region;
    ensureTin().then(() => ctx.A.commit(placeRegion({ points: world, kind, depth }), { label: t('res.rg.name.' + kind), verb: t('model.verb.placed') }));
  }
  function terrainProps(items, kit) {
    const len = kit.len || L;   // 0.13 MU.3: the picked element's own units
    const it = items[0], w = writer();
    if (it.kind === 'terrain') {
      const trn = R.terrain;
      if (!trn) return null;
      const run = (ch) => ensureTin().then(() => ctx.A.commit(changeTerrain(trn.guid, ch), { ...kit.one(t('res.terrain')), reselect: () => (R.terrain ? [ctx.A.kb() + R.terrain.id] : null) }));
      kit.rows.push(el('dt', {}, t('res.tr.source')), el('dd', { 'data-mp-trsource': '' }, t('res.tr.src.' + trn.source)), el('dt', {}, t('res.tr.points')), el('dd', { 'data-mp-trnpts': '' }, String(groundPoints(trn).length)));
      if (trn.read) kit.rows.push(el('dt', {}, t('res.tr.read')), el('dd', { 'data-mp-trread': '' }, trn.kept >= trn.read ? t('res.tr.kept.all', { n: trn.kept.toLocaleString('en-US') }) : t('res.tr.thinned', { kept: trn.kept.toLocaleString('en-US'), read: trn.read.toLocaleString('en-US'), rms: len(trn.thinRms), max: len(trn.thinMax) })));
      kit.field(t('res.tr.body'), kit.select([['below', t('res.tr.body.below')], ['thickness', t('res.tr.body.thick')]], trn.baseMode, 'data-mp-trbody', (v) => run(v === 'thickness' ? { baseMode: v, thickness: trn.thickness > 0 ? trn.thickness : 300 } : { baseMode: v })));
      if (trn.baseMode === 'thickness') kit.field(t('res.tr.thickness'), kit.lenInput(trn.thickness, 'data-mp-trthick', (mm) => run({ thickness: mm }), { min: 10 }));
      else kit.field(t('res.tr.depth'), kit.lenInput(trn.baseDepth, 'data-mp-trdepth', (mm) => run({ baseDepth: mm }), { allowZero: true }));
      kit.field(t('res.tr.interval'), kit.lenInput(trn.interval, 'data-mp-trint', (mm) => run({ interval: mm }), { min: 10 }));
      kit.field(t('res.tr.raise'), kit.lenInput(0, 'data-mp-trraise', (mm) => run({ raise: mm }), { any: true }), el('span', { className: 'bc-sub' }, ' ' + t('res.tr.raise.note')));
      kit.rows.push(el('dt', {}, t('res.tr.cut')), el('dd', { 'data-mp-trcut': '' }, (trn.cut || 0).toFixed(1) + ' m³'), el('dt', {}, t('res.tr.fill')), el('dd', {}, (trn.fill || 0).toFixed(1) + ' m³'));   // i18n-ignore: unit
      kit.field(t('res.br.tool'), kit.button(t('res.tool.brush'), 'data-mp-trbrush', () => { ctx.A.setTool('brush'); ctx.A.host.status(t('res.hint.brush')); }), el('span', { className: 'bc-sub' }, ' ' + t('res.br.panel.note')));   // MW.290
      kit.field(t('res.tr.civil'), kit.button(t('res.tr.xml'), 'data-mp-trxml', () => exportLandXml()));
      TE.props(trn, kit, w);
      return { title: t('res.terrain') };
    }
    if (it.kind === 'pad') {
      const pd = R.pads.find((x) => x.guid === it.guid);
      if (!pd) return null;
      const run = (ch) => ensureTin().then(() => ctx.A.commit(changePad(pd.guid, ch), kit.one(t('res.pad'))));
      kit.field(t('res.pad.margin'), kit.lenInput(pd.margin, 'data-mp-padmargin', (mm) => run({ margin: mm }), { allowZero: true }));
      kit.field(t('res.pad.depth'), kit.lenInput(pd.depth, 'data-mp-paddepth', (mm) => run({ depth: mm }), { any: true }));
      const sl = el('input', { type: 'text', className: 'bc-input bc-num', value: pd.slope + ':1', 'data-mp-padslope': '' });
      sl.addEventListener('change', () => { const v = Number(String(sl.value).replace(/:1$/, '')); if (v >= 0.1 && v <= 100) run({ slope: v }); else { ctx.A.host.status(t('res.err.padslope'), true); sl.value = sl.defaultValue; } });
      kit.field(t('res.pad.slope'), sl);
      const ps = w?.readPset(pd.id, 'CadCraft_Pad') || {};
      kit.rows.push(el('dt', {}, t('res.tr.cut')), el('dd', { 'data-mp-padcut': '' }, Number(ps.Cut || 0).toFixed(1) + ' m³'), el('dt', {}, t('res.tr.fill')), el('dd', {}, Number(ps.Fill || 0).toFixed(1) + ' m³'));   // i18n-ignore: unit
      return { title: t('res.pad') };
    }
    if (it.kind === 'paving') {
      const h = R.hards.find((x) => x.guid === it.guid);
      if (!h) return null;
      const run = (ch) => ensureTin().then(() => ctx.A.commit(changeHardscape(h.guid, ch), kit.one(t('res.hard.' + h.kind))));
      kit.field(t('res.hard.kind'), kit.select(HARD_KINDS.map((x) => [x, t('res.hard.' + x)]), h.kind, 'data-mp-hdkind', (v) => run({ kind: v })));
      kit.field(t('model.prop.thickness'), kit.lenInput(h.thickness, 'data-mp-hdthick', (mm) => run({ thickness: mm }), { min: 10 }));
      return { title: t('res.hard.' + h.kind) };
    }
    if (it.kind === 'region') {
      const rg = R.regions.find((x) => x.guid === it.guid);
      if (!rg) return null;
      const run = (ch) => ensureTin().then(() => ctx.A.commit(changeRegion(rg.guid, ch), kit.one(rg.name || t('res.rg.name.' + rg.kind))));
      const nm = el('input', { type: 'text', className: 'bc-input', value: rg.name, 'data-mp-rgname': '', maxlength: '80' });
      nm.addEventListener('change', () => { if (nm.value.trim()) run({ name: nm.value }); });
      kit.field(t('res.rg.name'), nm);
      kit.field(t('res.rg.kind'), kit.select(REGION_KINDS.map((x) => [x, t('res.rg.kind.' + x)]), rg.kind, 'data-mp-rgkind', (v) => run({ kind: v })));
      kit.field(t('res.rg.depth'), kit.lenInput(rg.depth, 'data-mp-rgdepth', (mm) => run({ depth: mm }), { min: 10 }));
      // MW.1655: the height above (or below) the ground, the material and a color of its own
      kit.field(t('res.rg.lift'), kit.lenInput(rg.lift, 'data-mp-rglift', (mm) => run({ lift: mm }), { any: true }));
      let materials = [];
      try { materials = readMaterials(w); } catch (e) { materials = []; }
      const names = materials.map((m) => m.name);
      if (rg.material && !names.includes(rg.material)) names.push(rg.material);
      kit.field(t('res.rg.material'), kit.select([['', t('res.rg.nomaterial')], ...names.map((n) => [n, n])], rg.material, 'data-mp-rgmaterial', (v) => run({ material: v })));
      const col = el('input', { type: 'color', value: rg.colour, 'data-mp-rgcolor': '', 'aria-label': t('res.rg.color') });
      col.addEventListener('change', () => run({ colour: col.value }));
      kit.field(t('res.rg.color'), col, ' ', kit.button(t('res.rg.color.kind'), 'data-mp-rgcolorkind', () => run({ colour: REGION_COLOURS[rg.kind] })));
      const q = rgQuantities(w, rg);
      kit.rows.push(el('dt', {}, t('res.rg.area')), el('dd', { 'data-mp-rgarea': '' }, q.area.toFixed(2) + ' m²'), el('dt', {}, t('res.rg.area3d')), el('dd', { 'data-mp-rgarea3d': '' }, q.area3d === null ? '' : q.area3d.toFixed(2) + ' m²'), el('dt', {}, t('res.rg.volume')), el('dd', { 'data-mp-rgvol': '' }, q.volume.toFixed(2) + ' m³'));   // i18n-ignore: units
      return { title: rg.name || t('res.rg.name.' + rg.kind) };
    }
    return null;
  }

  // CONTRACT A->B (SITE-SPEC section 4): the page hook the Point clouds add-on's host calls. STUB until P1 lands.
  window.ccBimTerrain = {
    /**
     * fromPoints({ points: [{x, y, z}] (the unit's own, file coordinates), unit ('m' | 'mm' | 'ft' | 'ftUS'), crs, detail, baseMode, thickness (mm),
     * source, replace (true | false | undefined = ask), name }) → Promise<{ read, kept, rms, max, replaced }>: the same unit, system, datum and
     * offset steps as a file, then placeTerrain, or replaceTerrainSurface (pads, paving and regions kept) after asking when there is a terrain.
     */
    async fromPoints(o = {}) {
      await ensureTin();
      let r = { points: (o.points || []).map((p) => ({ x: p.x, y: p.y, z: p.z })), lines: [], unit: o.unit || 'm', crs: o.crs || null, source: o.source || 'cloud' };
      if (r.points.length < 3) throw new Error(t('res.err.nosurvey'));
      const f = { name: o.name || t('res.tr.cloudname'), size: 0 };
      r = await inModelSystem(f, r);
      if (!r) return null;
      return makeGround(f, r, o);
    },
  };

  return { terrainEdit: TE, groundLevel, toWorld, ensureTin, makeFromSpots, groundFromFile, exportLandXml, terrainScene, terrainOverlay, finishPaving, finishRegion, terrainProps };
}
