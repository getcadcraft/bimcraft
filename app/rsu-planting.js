/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rsu-planting.js: the Tree and Planting tools of the residential tools (MW.368; res-ui.js mounts it like rsu-terrain.js).
 * The model side is planting-model.js (DOM-free, tested by bin/test-bimcraft.mjs --planting); this file is the tool rows, the plan symbols,
 * the clicks, Properties and the plant list. mountRsuPlanting(ctx) → { plantingScene, plantingOverlay, plantingClick, plantingMove, plantingKey, plantingDbl,
 *   plantingReset, plantingProps, plantingPick, plantingRemove, plantingRefresh }
 */
import { placeTree, changeTree, placePlanting, changePlanting, releasePlanting, removeTrees, removePlantings, readTrees, readPlantings, plantList, plantListRows, MIX_DEFAULT, PLANTING_DEFAULTS } from './planting-model.js';
import { SHAPES, treeSpec, treePlan } from './tree-mesh.js';
import { parseLen } from './model-units.js';
import { el } from './ui-util.js';
import { tableCsv } from './ifc-qto.js';

const FORM_SHAPE = { columnar: 'column', conifer: 'cone', weeping: 'weeping', palm: 'column', rounded: 'round', broadleaf: 'oval', spreading: 'umbrella', upright: 'oval', multistem: 'round', mounded: 'round' };
const TOKEN = { tree: '--layer-green', shrub: '--layer-cyan' };

export function mountRsuPlanting(ctx) {
  const { R, t, L, writer, ensureTin, toWorld, inv4m } = ctx;
  const S0 = { height: 8000, crown: 5000, shape: 'round', trunkClear: 0, trunkDia: 0, leaf: true, seed: 1, species: '', speciesName: '', kind: 'tree' };
  R.pl = { tree: { ...S0, at: null }, plant: { ...PLANTING_DEFAULTS, mode: 'area', pts: null, at: null, mix: MIX_DEFAULT.map((m) => ({ ...m })) }, species: [], speciesLoaded: false };
  const rowOf = (name) => (ctx.A.root || document).querySelector?.('[data-mopts="' + name + '"]');
  const mm = (v) => parseLen(v, ctx.A.units());
  const toPlan = (x, y) => { const w = writer(); const M = w ? w.storeyWorld(ctx.A.S.level) : null; if (!M) return [x, y]; const q = ctx.apply4m(inv4m(M), x, y, 0); return [q[0], q[1]]; };
  const status = (s, err) => ctx.A.host.status(s, !!err);

  // ---- species (the shared plant list: plants/plants.js) ----
  async function loadSpecies() {
    if (R.pl.speciesLoaded) return;
    R.pl.speciesLoaded = true;
    try {
      const P = await import('./plants/plants.js');
      const bundled = P.readPlants(await (await fetch(new URL('./plants/plants-seed.json', import.meta.url))).json()).library.species;
      let sp = bundled;
      try { const { loadPlants } = await import('./plants/plants-live.js'); sp = (await loadPlants({ seed: bundled })).species; } catch (e) { sp = bundled; }
      R.pl.species = sp.filter((s) => ['tree', 'shrub', 'hedge'].includes(s.type)).map((s) => ({
        key: s.key, name: P.displayName(s, 'en'), kind: s.type === 'tree' ? 'tree' : 'shrub', width: Math.round(s.size.mature.s * 1000), height: Math.round(s.size.mature.h * 1000),
        shape: s.type === 'tree' ? (FORM_SHAPE[s.form] || 'round') : 'round', leaf: s.foliage !== 'deciduous' || true })).sort((a, b) => a.name.localeCompare(b.name));
    } catch (e) { R.pl.species = []; }
    rebuildRows();
  }
  const speciesBy = (key) => R.pl.species.find((s) => s.key === key) || null;
  const kindName = (kind) => t(kind === 'shrub' ? 'trp.kind.shrub' : 'trp.kind.tree');
  const speciesOptions = (cur) => [el('option', { value: 'tree', selected: cur === 'tree' }, t('trp.plain.tree')), el('option', { value: 'shrub', selected: cur === 'shrub' }, t('trp.plain.shrub')), ...R.pl.species.map((s) => el('option', { value: s.key, selected: s.key === cur }, s.name))];

  // ---- small controls ----
  const lenBox = (value, attr, on, { min = 100, F = L, units = '' } = {}) => {   // F, units (0.13 MU.3): a picked planting's own
    const i = el('input', { type: 'text', className: 'bc-input bc-num', size: '7', value: F(value), [attr]: '' });
    i.addEventListener('change', () => { const v = units ? parseLen(i.value, units) : mm(i.value); if (!Number.isFinite(v) || v < min) { status(t('model.err.length'), true); i.value = F(value); return; } on(v); });
    return i;
  };
  const numBox = (value, attr, on, { min = 0, max = 1e9, int = false } = {}) => {
    const i = el('input', { type: 'text', className: 'bc-input bc-num', size: '5', value: String(value), [attr]: '' });
    i.addEventListener('change', () => { let v = Number(String(i.value).replace(',', '.')); if (!Number.isFinite(v) || v < min || v > max) { status(t('trp.err.number', { min, max }), true); i.value = String(value); return; } if (int) v = Math.round(v); on(v); });
    return i;
  };
  const selBox = (opts, value, attr, on) => { const s = el('select', { className: 'bc-mb-select field-cc', [attr]: '' }, ...opts.map(([v, label]) => el('option', { value: v, selected: v === value }, label))); s.addEventListener('change', () => on(s.value)); return s; };
  const labelled = (text, ctl) => el('label', {}, el('span', {}, text + ' '), ctl);
  const shapeOpts = () => SHAPES.map((s) => [s, t('trp.shape.' + s)]);

  /** The mix table: species or a plain Tree / Shrub, share, size range. mix = array (changed in place), onChange() after any edit. */
  function mixEditor(mix, onChange, attr, own = {}) {
    const box = el('div', { className: 'bc-pl-mix', [attr]: '' });
    const draw = () => {
      box.replaceChildren(el('div', { className: 'bc-sub' }, t('trp.mix.title')));
      mix.forEach((m, i) => {
        const sp = el('select', { className: 'bc-mb-select field-cc', 'data-pl-mixsp': String(i), 'aria-label': t('trp.mix.species') }, ...speciesOptions(m.key));
        sp.addEventListener('change', () => {
          const s = speciesBy(sp.value), plain = sp.value === 'tree' || sp.value === 'shrub';
          Object.assign(m, plain ? { key: sp.value, name: '', kind: sp.value, shape: '', leaf: true, height: 0, minWidth: sp.value === 'tree' ? 3000 : 1000, maxWidth: sp.value === 'tree' ? 4000 : 1600 }
            : { key: s.key, name: s.name, kind: s.kind, shape: s.shape, leaf: s.leaf, height: s.height, minWidth: Math.round(s.width * 0.9), maxWidth: s.width });
          draw(); onChange();
        });
        const share = numBox(m.share, 'data-pl-mixshare', (v) => { m.share = v; onChange(); }, { min: 0, max: 1000 });
        const lo = lenBox(m.minWidth, 'data-pl-mixmin', (v) => { m.minWidth = v; if (m.maxWidth < v) m.maxWidth = v; draw(); onChange(); }, { min: 200, ...own });
        const hi = lenBox(m.maxWidth, 'data-pl-mixmax', (v) => { m.maxWidth = Math.max(v, m.minWidth); draw(); onChange(); }, { min: 200, ...own });
        const del = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-pl-mixdel': String(i), title: t('trp.mix.remove') }, t('trp.mix.remove'));
        del.addEventListener('click', () => { if (mix.length > 1) { mix.splice(i, 1); draw(); onChange(); } });
        box.append(el('div', { className: 'bc-modelbar-row', 'data-pl-mixrow': String(i) }, sp, labelled(t('trp.mix.share'), share), labelled(t('trp.mix.min'), lo), labelled(t('trp.mix.max'), hi), del));
      });
      const add = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-pl-mixadd': '' }, t('trp.mix.add'));
      add.addEventListener('click', () => { if (mix.length < 12) { mix.push({ key: 'tree', kind: 'tree', share: 10, minWidth: 3000, maxWidth: 4000 }); draw(); onChange(); } });
      box.append(add);
    };
    draw();
    return box;
  }

  // ---- the plant list ----
  function listPanel() {
    const w = writer(); const box = el('div', { className: 'bc-pl-list', 'data-pl-list': '', 'aria-live': 'polite' });
    if (!w) return box;
    const list = plantList(w, R.trees || undefined);
    box.append(el('div', { className: 'bc-sub' }, t('trp.list.title', { n: list.total })));
    if (!list.rows.length) { box.append(el('div', { className: 'bc-sub' }, t('trp.list.none'))); return box; }
    const tab = el('table', { className: 'cc-table' }, el('thead', {}, el('tr', {}, ...[t('trp.list.plant'), t('trp.list.count'), t('trp.list.planted'), t('trp.list.single')].map((h) => el('th', {}, h)))),
      el('tbody', {}, ...list.rows.map((r) => el('tr', { 'data-pl-key': r.key }, el('td', {}, r.name || kindName(r.kind)), el('td', {}, String(r.count)), el('td', {}, String(r.planted)), el('td', {}, String(r.single))))));
    const csv = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-pl-csv': '' }, t('trp.list.csv'));
    csv.addEventListener('click', () => {
      const head = [t('trp.list.plant'), t('trp.list.key'), t('trp.list.count'), t('trp.list.planted'), t('trp.list.single')];
      const base = String(ctx.A.host.fileName?.() || 'model').replace(/\.ifc$/i, '');
      ctx.A.host.download(base + ' plant list.csv', tableCsv(head, plantListRows(list, (r) => kindName(r.kind))), 'text/csv');   // i18n-ignore: a file name
    });
    box.append(tab, csv);
    return box;
  }
  function refreshList() { for (const name of ['tree', 'planting']) { const row = rowOf(name), old = row?.querySelector('[data-pl-list]'); if (old) old.replaceWith(listPanel()); } }

  // ---- the two tool rows (ui.inc holds the empty rows) ----
  function treeRow() {
    const row = rowOf('tree'); if (!row) return;
    const tt = R.pl.tree;
    row.replaceChildren(
      labelled(t('trp.f.species'), (() => { const s = el('select', { className: 'bc-mb-select field-cc', 'data-pl-species': '' }, ...speciesOptions(tt.species || tt.kind)); s.addEventListener('change', () => {
        const sp = speciesBy(s.value);
        if (sp) Object.assign(tt, { species: sp.key, speciesName: sp.name, kind: sp.kind, shape: sp.shape, leaf: sp.leaf, height: sp.height, crown: sp.width });
        else Object.assign(tt, { species: '', speciesName: '', kind: s.value, ...(s.value === 'shrub' ? { height: 1200, crown: 1500 } : { height: 8000, crown: 5000 }) });
        treeRow();
      }); return s; })()),
      labelled(t('trp.f.shape'), selBox(shapeOpts(), tt.shape, 'data-pl-shape', (v) => { tt.shape = v; })),
      labelled(t('trp.f.height'), lenBox(tt.height, 'data-pl-height', (v) => { tt.height = v; treeRow(); })),
      labelled(t('trp.f.crown'), lenBox(tt.crown, 'data-pl-crown', (v) => { tt.crown = v; treeRow(); })),
      labelled(t('trp.f.trunkclear'), lenBox(tt.trunkClear || treeSpec({ height: tt.height / 1000 }).trunkClear * 1000, 'data-pl-trunkclear', (v) => { tt.trunkClear = v; }, { min: 0 })),
      labelled(t('trp.f.trunkdia'), lenBox(tt.trunkDia || treeSpec({ height: tt.height / 1000 }).trunkDia * 1000, 'data-pl-trunkdia', (v) => { tt.trunkDia = v; }, { min: 20 })),
      (() => { const c = el('input', { type: 'checkbox', checked: tt.leaf, 'data-pl-leaf': '' }); c.addEventListener('change', () => { tt.leaf = c.checked; }); return el('label', {}, c, ' ' + t('trp.f.leaf')); })(),
      labelled(t('trp.f.seed'), numBox(tt.seed, 'data-pl-seed', (v) => { tt.seed = v; }, { int: true, min: 0, max: 1e9 })),
      el('span', { className: 'bc-sub' }, t('trp.hint.place')),
      listPanel());
  }
  function plantingRow() {
    const row = rowOf('planting'); if (!row) return;
    const p = R.pl.plant;
    row.replaceChildren(
      labelled(t('planting.f.mode'), selBox([['area', t('planting.mode.area')], ['line', t('planting.mode.line')]], p.mode, 'data-pl-mode', (v) => { p.mode = v; p.pts = null; })),
      labelled(t('planting.f.spacing'), lenBox(p.spacing, 'data-pl-spacing', (v) => { p.spacing = v; p.count = 0; plantingRow(); }, { min: 300 })),
      labelled(t('planting.f.count'), numBox(p.count || '', 'data-pl-count', (v) => { p.count = v; }, { int: true, min: 0, max: 5000 })),
      labelled(t('planting.f.regularity'), numBox(p.regularity, 'data-pl-regularity', (v) => { p.regularity = v; }, { min: 0, max: 1 })),
      labelled(t('planting.f.sizevar'), numBox(p.sizeVar, 'data-pl-sizevar', (v) => { p.sizeVar = v; }, { min: 0, max: 1 })),
      labelled(t('planting.f.seed'), numBox(p.seed, 'data-pl-pseed', (v) => { p.seed = v; }, { int: true, min: 0, max: 1e9 })),
      labelled(t('planting.f.margin'), lenBox(p.margin, 'data-pl-margin', (v) => { p.margin = v; }, { min: 0 })),
      mixEditor(p.mix, () => {}, 'data-pl-mixbox'),
      el('span', { className: 'bc-sub' }, t('planting.hint.side')),
      listPanel());
  }
  function rebuildRows() { treeRow(); plantingRow(); }
  let wired = false;
  function wire() { if (wired) return; wired = true; loadSpecies(); rebuildRows(); }

  // ---- drawing ----
  const specOfTool = () => { const tt = R.pl.tree; return { height: tt.height / 1000, crown: tt.crown / 1000, shape: tt.shape, leaf: tt.leaf, ...(tt.trunkClear ? { trunkClear: tt.trunkClear / 1000 } : {}), ...(tt.trunkDia ? { trunkDia: tt.trunkDia / 1000 } : {}) }; };
  function plantingClick(p, e, snap) {
    const tool = ctx.A.S.tool;
    if (tool === 'tree') {
      wire();
      const q = toWorld(p), tt = R.pl.tree;
      ensureTin().then(() => ctx.A.commit(placeTree({ x: q[0], y: q[1], spec: specOfTool(), seed: tt.seed, species: tt.species || tt.kind, speciesName: tt.speciesName, kind: tt.kind, name: tt.speciesName || '' }), { label: tt.speciesName || kindName(tt.kind), verb: t('model.verb.placed') })).catch((er) => status(String(er.message || er), true));
      return true;
    }
    if (tool === 'planting') {
      wire();
      const pl = R.pl.plant, pts = pl.pts || (pl.pts = []), s = snap(p, e, pts).p;
      if (pl.mode === 'area' && pts.length >= 3 && Math.hypot(s[0] - pts[0][0], s[1] - pts[0][1]) <= ctx.A.pv().pxToMm(10)) { finishPlanting(); return true; }
      pts.push(s);
      return true;
    }
    return false;
  }
  function finishPlanting() {
    const pl = R.pl.plant, pts = pl.pts; pl.pts = null;
    const need = pl.mode === 'line' ? 2 : 3;
    if (!pts || pts.length < need) { status(t(pl.mode === 'line' ? 'trp.err.line' : 'trp.err.area'), true); return; }
    const world = pts.map((q) => { const m = toWorld(q); return [m[0], m[1]]; });
    const spec = { mode: pl.mode, points: world, mix: pl.mix.map((m) => ({ ...m })), spacing: pl.spacing, count: pl.count, regularity: pl.regularity, sizeVar: pl.sizeVar, seed: pl.seed, margin: pl.margin, offset: pl.offset };
    ensureTin().then(() => ctx.A.commit(placePlanting(spec), { label: t('planting.name'), verb: t('model.verb.placed') })).catch((er) => status(String(er.message || er), true));
  }
  function plantingMove(p, e, snap) { const tool = ctx.A.S.tool; if (tool === 'tree') R.pl.tree.at = p; if (tool === 'planting') R.pl.plant.at = snap(p, e, R.pl.plant.pts || []); }
  function plantingDbl() { const pl = R.pl.plant; if (ctx.A.S.tool === 'planting' && pl.pts) { pl.pts.pop(); finishPlanting(); return true; } return false; }
  function plantingKey(e) { if (e.key === 'Enter' && ctx.A.S.tool === 'planting' && R.pl.plant.pts) { finishPlanting(); ctx.A.drawOverlay(); return true; } return false; }
  function plantingEscape() { if (R.pl.plant.pts) { R.pl.plant.pts = null; return true; } return false; }
  function plantingReset(name) { R.pl.plant.pts = null; R.pl.tree.at = null; if (name === 'tree' || name === 'planting') { wire(); ensureTin().catch(() => {}); refreshList(); } }
  function plantingRefresh(w) { R.trees = w ? readTrees(w) : []; R.plantings = w ? readPlantings(w) : []; R.treeKeys = null; refreshList(); }

  // ---- the plan ----
  const ground = () => { const g = ctx.groundLevel(); return g && ctx.A.S.level === g.id; };
  function plantingScene(scene) {
    if (!ground()) return;
    const k = ctx.A.kb();
    for (const tr of R.trees || []) {
      const c = toPlan(tr.x, tr.y), r = tr.spec.crown * 500, ring = treePlan(tr.spec, 16).ring.map(([x, y]) => [c[0] + x * 1000, c[1] + y * 1000]), d = Math.max(60, tr.spec.trunkDia * 500);   // mm
      scene.symbols.push({ key: k + tr.id, arcs: [{ c, r, a0: 0, a1: Math.PI * 2 }, { c, r: d, a0: 0, a1: Math.PI * 2 }], thin: [[c[0] - d, c[1], c[0] + d, c[1]], [c[0], c[1] - d, c[0], c[1] + d]], poly: ring, color: TOKEN[tr.kind] });
    }
    for (const pl of R.plantings || []) {
      const P = (pl.rec.points || []).map(([x, y]) => toPlan(x, y));
      if (P.length < 2) continue;
      const segs = P.slice(1).map((q, i) => [P[i][0], P[i][1], q[0], q[1]]);
      if (pl.rec.mode !== 'line') segs.push([P[P.length - 1][0], P[P.length - 1][1], P[0][0], P[0][1]]);
      scene.symbols.push({ key: k + pl.id, dashed: segs, ...(pl.rec.mode !== 'line' ? { poly: P, roof: true } : { lines: [], pickLines: true }), color: TOKEN.tree });
    }
  }
  function plantingOverlay(o) {
    const tool = ctx.A.S.tool;
    if (tool === 'tree' && R.pl.tree.at) {
      const c = R.pl.tree.at, r = R.pl.tree.crown / 2;
      o.symbols = o.symbols || [];
      o.symbols.push({ arcs: [{ c, r, a0: 0, a1: Math.PI * 2 }], thin: [[c[0] - 100, c[1], c[0] + 100, c[1]], [c[0], c[1] - 100, c[0], c[1] + 100]] });
      o.hud = { p: c, text: (R.pl.tree.speciesName || kindName(R.pl.tree.kind)) + ' ' + L(R.pl.tree.height) + ' / ' + L(R.pl.tree.crown) };
    }
    if (tool === 'planting') {
      const pl = R.pl.plant, pts = pl.pts || [];
      if (pl.at) o.snap = pl.at;
      for (const q of pts) o.points.push(q);
      const all = pl.at ? [...pts, pl.at.p] : pts;
      for (let i = 0; i + 1 < all.length; i++) o.lines.push([all[i][0], all[i][1], all[i + 1][0], all[i + 1][1]]);
      if (pl.mode === 'area' && all.length >= 3) o.dashed.push([all[all.length - 1][0], all[all.length - 1][1], all[0][0], all[0][1]]);
      if (pl.at) o.hud = { p: pl.at.p, text: t('planting.hud.' + pl.mode) };
    }
  }

  // ---- picking, Properties, delete ----
  function plantingPick(key) {
    const k = ctx.A.kb();
    if (!R.treeKeys) { R.treeKeys = new Map(); for (const tr of R.trees || []) R.treeKeys.set(k + tr.id, { kind: 'tree', guid: tr.guid, label: tr.name || kindName(tr.kind) }); for (const pl of R.plantings || []) R.treeKeys.set(k + pl.id, { kind: 'planting', guid: pl.guid, label: pl.name || t('planting.name') }); }
    return R.treeKeys.get(key) || null;
  }
  const treeOwnKeys = (set, k) => { for (const tr of R.trees || []) set.add(k + tr.id); for (const pl of R.plantings || []) set.add(k + pl.id); };
  function plantingProps(items, kit) {
    const it = items[0], w = writer();
    if (it.kind === 'tree' && items.length === 1) {
      const tr = (R.trees || []).find((x) => x.guid === it.guid); if (!tr) return null;
      const run = (ch) => ensureTin().then(() => ctx.A.commit(changeTree(tr.guid, ch), kit.one(tr.name || kindName(tr.kind))));
      kit.rows.push(el('dt', {}, t('trp.f.species')), el('dd', { 'data-mp-trspecies': '' }, tr.speciesName || kindName(tr.kind)));
      kit.field(t('trp.f.shape'), kit.select(SHAPES.map((s) => [s, t('trp.shape.' + s)]), tr.spec.shape, 'data-mp-trshape', (v) => run({ shape: v })));
      kit.field(t('trp.f.height'), kit.lenInput(tr.spec.height * 1000, 'data-mp-trheight', (v) => run({ height: v / 1000 }), { min: 500 }));
      kit.field(t('trp.f.crown'), kit.lenInput(tr.spec.crown * 1000, 'data-mp-trcrown', (v) => run({ crown: v / 1000 }), { min: 200 }));
      kit.field(t('trp.f.trunkclear'), kit.lenInput(tr.spec.trunkClear * 1000, 'data-mp-trclear', (v) => run({ trunkClear: v / 1000 }), { allowZero: true }));
      kit.field(t('trp.f.trunkdia'), kit.lenInput(tr.spec.trunkDia * 1000, 'data-mp-trdia', (v) => run({ trunkDia: v / 1000 }), { min: 20 }));
      const c = el('input', { type: 'checkbox', checked: tr.spec.leaf, 'data-mp-trleaf': '' }); c.addEventListener('change', () => run({ leaf: c.checked }));
      kit.field(t('trp.f.leaf'), el('label', {}, c, ' ' + t('trp.f.leaf')));
      kit.field(t('trp.f.x'), kit.lenInput(tr.x, 'data-mp-trx', (v) => run({ x: v }), { any: true }));
      kit.field(t('trp.f.y'), kit.lenInput(tr.y, 'data-mp-try', (v) => run({ y: v }), { any: true }));
      if (tr.planting) {
        kit.rows.push(el('dt', {}, t('trp.f.planting')), el('dd', { 'data-mp-trpin': '' }, tr.pinned ? t('trp.pinned') : t('trp.loose')));
        const pl = (R.plantings || []).find((x) => x.guid === tr.planting);
        if (pl) kit.field(t('trp.f.planting'), kit.button(t('trp.select.planting'), 'data-mp-trselpl', () => ctx.A.host.select([ctx.A.kb() + pl.id])));
      }
      return { title: tr.name || kindName(tr.kind) };
    }
    if (it.kind === 'planting' && items.length === 1) {
      const pl = (R.plantings || []).find((x) => x.guid === it.guid); if (!pl) return null;
      const rec = pl.rec, run = (ch) => ensureTin().then(() => ctx.A.commit(changePlanting(pl.guid, ch), kit.one(pl.name || t('planting.name')))).catch((er) => status(String(er.message || er), true));
      const mine = (R.trees || []).filter((x) => x.planting === pl.guid);
      kit.rows.push(el('dt', {}, t('planting.f.count')), el('dd', { 'data-mp-plcount': '' }, String(mine.length) + (mine.some((x) => x.pinned) ? ' ' + t('planting.pinned.n', { n: mine.filter((x) => x.pinned).length }) : '')));
      kit.field(t('planting.f.spacing'), kit.lenInput(rec.spacing, 'data-mp-plspacing', (v) => run({ spacing: v, count: 0 }), { min: 300 }));
      kit.field(t('planting.f.count'), el('input', { type: 'text', className: 'bc-input bc-num', size: '5', value: rec.count ? String(rec.count) : '', 'data-mp-plcountin': '' }));
      const ci = kit.rows[kit.rows.length - 1]?.querySelector?.('[data-mp-plcountin]'); ci?.addEventListener('change', () => { const n = Math.round(Number(ci.value)); if (Number.isFinite(n) && n >= 0 && n <= 5000) run({ count: n }); else { status(t('trp.err.number', { min: 0, max: 5000 }), true); ci.value = rec.count ? String(rec.count) : ''; } });
      const nb = (label, attr, key, min, max, int) => kit.field(label, (() => { const i = el('input', { type: 'text', className: 'bc-input bc-num', size: '5', value: String(rec[key]), [attr]: '' }); i.addEventListener('change', () => { let v = Number(i.value); if (!Number.isFinite(v) || v < min || v > max) { status(t('trp.err.number', { min, max }), true); i.value = String(rec[key]); return; } if (int) v = Math.round(v); run({ [key]: v }); }); return i; })());
      nb(t('planting.f.regularity'), 'data-mp-plreg', 'regularity', 0, 1, false);
      nb(t('planting.f.sizevar'), 'data-mp-plvar', 'sizeVar', 0, 1, false);
      nb(t('planting.f.seed'), 'data-mp-plseed', 'seed', 0, 1e9, true);
      kit.field(t('planting.f.margin'), kit.lenInput(rec.margin, 'data-mp-plmargin', (v) => run({ margin: v }), { allowZero: true }));
      const mix = rec.mix.map((m) => ({ ...m }));
      kit.field(t('trp.mix.title'), mixEditor(mix, () => run({ mix: mix.map((m) => ({ ...m })) }), 'data-mp-plmix', { F: kit.len || L, units: kit.units }));
      kit.rows.push(el('dt', {}, t('trp.list.title', { n: mine.length })), el('dd', { 'data-mp-plspecies': '' }, Object.entries(mine.reduce((a, x) => { const k2 = x.speciesName || kindName(x.kind); a[k2] = (a[k2] || 0) + 1; return a; }, {})).map(([k2, n]) => k2 + ' ' + n).join(', ')));
      kit.field(t('planting.f.release'), kit.button(t('planting.release'), 'data-mp-plrelease', () => ctx.A.commit(releasePlanting(pl.guid), { label: t('planting.name'), verb: t('model.verb.changed') })), el('span', { className: 'bc-sub' }, ' ' + t('planting.release.note')));
      return { title: pl.name || t('planting.name') };
    }
    return null;
  }
  function plantingRemove(items) {
    const of = (kind) => items.filter((x) => x.kind === kind).map((x) => x.guid), trees = of('tree'), pls = of('planting');
    return [pls.length && removePlantings(pls), trees.length && removeTrees(trees)].filter(Boolean);
  }
  return { plantingScene, plantingOverlay, plantingClick, plantingMove, plantingKey, plantingDbl, plantingEscape, plantingReset, plantingProps, plantingPick, plantingRemove, plantingRefresh, treeOwnKeys, wire };
}
