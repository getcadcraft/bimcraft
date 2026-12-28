/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rsu-terrain-edit.js (MW.1535): in the Terrain tool, a boundary a person draws and survey points edited one by one; in the ground's Properties,
 * the ground type made of layers, the volume of each layer and the form the ground is saved as. The ops are in res-terrain.js
 * (setBoundary, editPoint, setGroundType, setGroundForm). Mounted by mountRsuTerrain(), which hands over its plan ↔ world helpers.
 * The tool row ([data-mopts="terrain"], ui.inc) gets a "Work on" choice: spot elevations (as before), boundary, survey points.
 */
import { editPoints, groundLines, groundAt, setBoundary, editPoint, setGroundType, setGroundForm, groundPoints, groundType, boundaryProblem, outsideBoundary, readTypes } from './res-terrain.js';
import { readSite, siteToPlan } from './model-site.js';
import { readMaterials } from './project-materials.js';
import { parseLen } from './model-units.js';
import { el } from './ui-util.js';
import { copyGround, pasteOnGround, copied } from './slab-points.js';   // MW.1655
import { shapeWords } from './shape-words.js';

const MARKS = 5000;

export function mountRsuTerrainEdit(ctx, H) {
  shapeWords();
  const { R, t, L, writer } = ctx;
  const S = R.tr.edit = { mode: 'spots', by: 'corners', pts: null, at: null, sel: null, grab: null, drag: null, cache: null };
  const active = () => ctx.A.S.tool === 'terrain' && S.mode !== 'spots';
  const say = (s, bad) => ctx.A.host.status(s, bad);
  const elevation = () => ctx.A.level()?.elevation || 0;
  const commit = (op, label) => H.ensureTin().then(() => ctx.A.commit(op, { label, verb: t('model.verb.changed'), reselect: () => null }));
  const field = () => (ctx.A.root || document).querySelector('[data-res-trz]');

  // ---- the tool row ----
  function wireRow() {
    const row = (ctx.A.root || document).querySelector?.('[data-mopts="terrain"]');
    if (!row) return;
    if (!row.querySelector('[data-res-trmode]')) {
      const mode = el('select', { className: 'bc-mb-select field-cc', 'data-res-trmode': '', 'aria-label': t('res.tr.work') }, ...['spots', 'boundary', 'points'].map((v) => el('option', { value: v }, t('res.tr.work.' + v))));
      mode.addEventListener('change', () => setMode(mode.value));
      const by = el('select', { className: 'bc-mb-select field-cc', 'data-res-trby': '', 'aria-label': t('res.bnd.by') }, el('option', { value: 'corners' }, t('res.bnd.corners')), el('option', { value: 'rect' }, t('res.bnd.rect')));
      by.addEventListener('change', () => { S.by = by.value; S.pts = null; ctx.A.drawOverlay(); });
      const site = el('button', { type: 'button', className: 'bc-tool', 'data-res-trsite': '' }, t('res.bnd.site'));
      site.addEventListener('click', () => fromSite());
      const off = el('button', { type: 'button', className: 'bc-tool', 'data-res-trbndoff': '' }, t('res.bnd.remove'));
      off.addEventListener('click', () => { if (R.terrain?.boundary?.length) commit(setBoundary(R.terrain.guid, null), t('res.bnd.remove')); else say(t('res.bnd.none')); });
      row.append(mode, el('span', { 'data-res-trbndbox': '', className: 'bc-mb-group' }, by, site, off), el('span', { 'data-res-trptsbox': '', className: 'bc-sub' }, t('res.pt.row')));
      field()?.addEventListener('change', () => { const mm = parseLen(field().value, ctx.A.units()); if (S.mode === 'points' && S.sel !== null && Number.isFinite(mm)) commit(editPoint(R.terrain.guid, { kind: 'height', i: S.sel, z: mm + elevation() }), t('res.pt.height')); });
    }
    row.querySelector('[data-res-trmode]').value = S.mode;
    row.querySelector('[data-res-trby]').value = S.by;
    row.querySelector('[data-res-trbndbox]').hidden = S.mode !== 'boundary';
    row.querySelector('[data-res-trptsbox]').hidden = S.mode !== 'points';
  }
  function setMode(mode) {
    S.mode = mode; S.pts = null; S.sel = null; S.grab = null; S.drag = null;
    wireRow();
    if (mode !== 'spots') { R.tr.spots = []; say(t('res.hint.tr.' + mode)); }
    ctx.A.drawOverlay();
  }
  /** From the ground's Properties: take the Terrain tool in this mode. */
  function open(mode) { ctx.A.setTool('terrain'); H.ensureTin().then(() => setMode(mode)); }

  // ---- boundary ----
  /** A boundary drawn on the level shown (plan mm): checked, what falls outside it said, then applied. */
  async function apply(plan) {
    await H.ensureTin();
    if (!R.terrain) { say(t('res.err.noterrain'), true); return; }
    const ring = plan.map((p) => { const q = H.toWorld(p); return [Math.round(q[0] / 10) * 10, Math.round(q[1] / 10) * 10]; }), w = writer();   // to 10 mm
    const bad = boundaryProblem(w, ring);
    if (bad) { say(t('res.err.bnd.' + bad), true); return; }
    const o = outsideBoundary(w, ring);
    if ((o.pads || o.paving || o.regions) && !window.confirm(t('res.bnd.outside', o))) return;
    commit(setBoundary(R.terrain.guid, ring), t('res.bnd.title'));
  }
  function fromSite() {
    const w = writer(), site = w && readSite(w);
    if (!site || site.points.length < 3) { say(t('res.bnd.nosite'), true); return; }
    apply(siteToPlan(w, ctx.A.S.level, site.points));
  }
  function finish() {
    const pts = S.pts;
    S.pts = null;
    if (!pts || pts.length < 3) { say(t('res.err.bnd.few'), true); return; }
    apply(pts);
  }

  // ---- points ----
  /** The ground's points in the plan of the level shown, worked out once per ground and level (not per pointer move). */
  function points() {
    const trn = R.terrain;
    if (!trn) return [];
    const key = trn.key + '/' + ctx.A.S.level + '/' + trn.guid;
    if (S.cache?.key !== key) S.cache = { key, list: groundPoints(trn).map((p) => ({ i: p.i, p: H.toPlan(p.x, p.y), z: p.z })) };
    return S.cache.list;
  }
  function near(p) {
    let best = null, d = ctx.A.pv().pxToMm(9);
    for (const q of points()) { const e = Math.hypot(q.p[0] - p[0], q.p[1] - p[1]); if (e <= d) { d = e; best = q; } }
    return best;
  }
  function select(q) {
    S.sel = q.i;
    R.tr.z = q.z - elevation();
    const f = field();
    if (f) f.value = L(R.tr.z);
    say(t('res.pt.picked', { z: L(R.tr.z) }));
    ctx.A.drawOverlay();
  }
  function addAt(p) {
    const q = H.toWorld(p), z = R.tr.z + elevation();
    S.sel = null;
    const guid = R.terrain.guid;
    H.ensureTin().then(() => ctx.A.commit(editPoint(guid, { kind: 'add', x: q[0], y: q[1], z }), { label: t('res.pt.add'), verb: t('model.verb.changed'), reselect: () => null }));
  }

  // ---- MW.1655: copy and paste of shape points ----
  function copyPoints(trn, w) {
    const list = groundPoints(trn);
    if (list.length > 5000) { say(t('shape.err.copymany'), true); return; }
    const at = new Map(list.map((p, k) => [p.i, k]));
    const lines = groundLines(w, trn).map(([a, b]) => [at.get(a), at.get(b)]).filter(([a, b]) => a !== undefined && b !== undefined);
    const set = copyGround(list, lines);
    if (set) say(t('shape.copied', { n: set.points.length }));
  }
  function pasteAt(p) {
    const set = copied();
    if (!set) { say(t('shape.err.nothing'), true); setMode('spots'); return; }
    const q = H.toWorld(p), guid = R.terrain.guid;
    H.ensureTin().then(() => {
      const z = groundAt(writer(), q[0], q[1]);
      if (z === null) { say(t('res.err.pt.off'), true); return; }
      const g = pasteOnGround(set, [q[0], q[1]], z);
      setMode('spots');
      ctx.A.commit(editPoints(guid, g), { label: t('shape.paste'), verb: t('model.verb.changed'), reselect: () => null });
      const left = g.points.filter((x) => groundAt(writer(), x.x, x.y) === null).length;
      setTimeout(() => say([t('shape.pasted', { n: g.points.length - left }), left ? t('shape.paste.left', { n: left }) : '', set.from === 'floor' ? t('shape.paste.zero') : ''].filter(Boolean).join(' ')), 400);
    });
  }

  // ---- the plan's hooks: each returns true when the terrain tool's mode took it ----
  function click(p, e, snap) {
    if (!active()) return false;
    if (!R.terrain) { say(t('res.err.noterrain'), true); return true; }
    if (S.mode === 'paste') { pasteAt(p); return true; }
    if (S.mode === 'points') { const q = near(p); if (q) select(q); else addAt(p); return true; }
    const pts = S.pts || (S.pts = []);
    const q = snap(p, e, pts).p;
    if (S.by === 'rect') {
      if (!pts.length) { pts.push(q); return true; }
      const a = pts[0];
      S.pts = null;
      apply([a, [q[0], a[1]], q, [a[0], q[1]]]);
      return true;
    }
    if (pts.length >= 3 && Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) <= ctx.A.pv().pxToMm(10)) { finish(); return true; }
    pts.push(q);
    return true;
  }
  function down(p) {
    if (!active() || S.mode !== 'points' || !R.terrain) return false;
    const q = near(p);
    if (!q) return false;
    S.grab = q; S.drag = null;
    select(q);
    return true;
  }
  function drag(p) { if (S.grab) S.drag = p; }
  function up(p, e, { moved, cancel }) {
    const g = S.grab;
    S.grab = null; S.drag = null;
    if (!g || cancel || moved <= 4) return;
    const q = H.toWorld(p);
    S.sel = null;
    commit(editPoint(R.terrain.guid, { kind: 'move', i: g.i, x: q[0], y: q[1] }), t('res.pt.move'));
  }
  function key(e) {
    if (!active()) return false;
    if (e.key === 'Enter' && S.mode === 'boundary' && S.pts) { finish(); ctx.A.drawOverlay(); return true; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && S.mode === 'points') {
      if (S.sel !== null && R.terrain) { const i = S.sel; S.sel = null; commit(editPoint(R.terrain.guid, { kind: 'remove', i }), t('res.pt.remove')); } else say(t('res.pt.pick'));
      return true;   // never the ground itself while its points are being edited
    }
    return false;
  }
  function dbl() { if (active() && S.mode === 'boundary' && S.pts) { S.pts.pop(); finish(); } }
  function escape() {
    if (!active()) return false;
    if (S.pts) { S.pts = null; return true; }
    if (S.sel !== null) { S.sel = null; return true; }
    return false;
  }
  function toolChanged(name) { S.pts = null; S.sel = null; S.grab = null; if (name === 'terrain') H.ensureTin().then(wireRow).catch(() => {}); }
  function move(p) { S.at = p; }
  /** → true when the overlay is this module's (the spot heights are not drawn then). */
  function overlay(o) {
    if (!active()) return false;
    if (S.mode === 'paste') { if (S.at) o.hud = { p: S.at, text: t('shape.paste') }; return true; }
    if (S.mode === 'boundary') {
      const pts = S.pts || [];
      for (const q of pts) o.points.push(q);
      if (S.at && pts.length) {
        const all = S.by === 'rect' ? [pts[0], [S.at[0], pts[0][1]], S.at, [pts[0][0], S.at[1]], pts[0]] : [...pts, S.at];
        for (let i = 0; i + 1 < all.length; i++) o.lines.push([all[i][0], all[i][1], all[i + 1][0], all[i + 1][1]]);
      }
      if (S.at) o.hud = { p: S.at, text: t('res.bnd.title') };
      return true;
    }
    const all = points(), at = S.at, far = ctx.A.pv().pxToMm(120), r = ctx.A.pv().pxToMm(6);
    let shown = all;
    if (all.length > MARKS) {   // all of those in view, up to MARKS; above that only the ones near the pointer
      const pv = ctx.A.pv(), box = pv.canvas?.getBoundingClientRect();
      shown = box ? all.filter((q) => { const s = pv.toScreen(q.p); return s.x >= 0 && s.y >= 0 && s.x <= box.width && s.y <= box.height; }) : all;
      if (shown.length > MARKS) shown = at ? shown.filter((q) => Math.abs(q.p[0] - at[0]) < far && Math.abs(q.p[1] - at[1]) < far) : [];
    }
    for (const q of shown) o.points.push(q.p);
    const sel = S.sel === null ? null : all.find((q) => q.i === S.sel);
    if (sel) {
      const p = S.drag || sel.p;
      o.lines.push([p[0] - r, p[1] - r, p[0] + r, p[1] + r], [p[0] - r, p[1] + r, p[0] + r, p[1] - r]);
      o.hud = { p, text: t('res.pt.hud', { z: L(sel.z - elevation()) }) };
    } else if (at) o.hud = { p: at, text: t('res.pt.hud.add', { z: L(R.tr.z) }) };
    return true;
  }

  // ---- Properties of the ground ----
  function props(trn, kit, w) {
    const type = groundType(w, trn), types = readTypes(w);
    if (!types.some((x) => x.name === type.name)) types.push(type);
    const save = (next, was = type.name) => commit(setGroundType(trn.guid, next, was), t('res.type.title'));
    const copy = () => ({ name: type.name, layers: type.layers.map((l) => ({ ...l })) });
    kit.rows.push(el('dt', {}, t('res.tr.area')), el('dd', { 'data-mp-trarea': '' }, (trn.area || 0).toFixed(1) + ' m²'));   // i18n-ignore: unit
    kit.field(t('res.bnd.title'), kit.button(t(trn.boundary.length ? 'res.bnd.edit' : 'res.bnd.draw'), 'data-mp-trbnd', () => open('boundary')));
    if (trn.boundary.length) kit.field('', kit.button(t('res.bnd.remove'), 'data-mp-trbndoff', () => commit(setBoundary(trn.guid, null), t('res.bnd.remove'))));
    kit.field(t('res.pt.title'), kit.button(t('res.pt.edit'), 'data-mp-trpts', () => open('points')));
    kit.field(t('shape.points'), el('span', {},
      kit.button(t('shape.copy'), 'data-mp-shapecopy', () => copyPoints(trn, writer())), ' ',
      kit.button(t('shape.paste'), 'data-mp-shapepaste', () => { if (!copied()) { say(t('shape.err.nothing'), true); return; } ctx.A.setTool('terrain'); H.ensureTin().then(() => { S.mode = 'paste'; R.tr.spots = []; say(t('shape.hint.paste')); ctx.A.drawOverlay(); }); })));
    kit.field(t('res.type.title'), kit.select([...types.map((x) => [x.name, x.name]), ['', t('res.type.new')]], type.name, 'data-mp-trtype', (v) => {
      if (v) { save(types.find((x) => x.name === v), v); return; }
      let n = 2;
      while (types.some((x) => x.name === t('res.type.n', { n }))) n++;
      save({ ...copy(), name: t('res.type.n', { n }) }, t('res.type.n', { n }));
    }));
    const text = (value, attr, done, aria, n = '') => { const i = el('input', { type: 'text', className: 'bc-input', value, [attr]: String(n), maxlength: '60', 'aria-label': aria }); i.addEventListener('change', () => { if (i.value.trim()) done(i.value.trim()); else i.value = i.defaultValue; }); return i; };
    kit.field(t('res.type.name'), text(type.name, 'data-mp-trtypename', (v) => {
      if (types.some((x) => x.name === v)) { say(t('res.type.taken'), true); return; }
      save({ ...copy(), name: v });
    }, t('res.type.name')));
    let materials = [];
    try { materials = readMaterials(w); } catch (e) { materials = []; }
    type.layers.forEach((l, i) => {
      const n = i + 1, last = i === type.layers.length - 1;
      const change = (patch) => { const next = copy(); Object.assign(next.layers[i], patch); save(next); };
      const swap = (j) => { const next = copy(); [next.layers[i], next.layers[j]] = [next.layers[j], next.layers[i]]; const bottom = next.layers[next.layers.length - 1]; next.layers.forEach((x) => { if (x !== bottom && !(x.t > 0)) x.t = bottom.t || 300; }); save(next); };
      const thick = el('input', { type: 'text', className: 'bc-input bc-num', value: l.t > 0 ? L(l.t) : '', placeholder: last ? t('res.type.rest') : '', 'data-mp-lyt': String(i), 'aria-label': t('res.type.thickness', { n }) });
      thick.addEventListener('change', () => {
        if (last && !thick.value.trim()) { change({ t: null }); return; }
        const mm = parseLen(thick.value, ctx.A.units());
        if (mm > 0) change({ t: mm }); else { say(t('res.err.type.thick'), true); thick.value = thick.defaultValue; }
      });
      const mat = el('select', { className: 'bc-mb-select field-cc', 'data-mp-lym': String(i), 'aria-label': t('res.type.material', { n }) }, el('option', { value: '' }, t('res.type.nomaterial')), ...materials.map((m) => el('option', { value: m.id }, m.name)));
      mat.value = l.material;
      mat.addEventListener('change', () => change({ material: mat.value }));
      const b = (label, title, attr, fn, off) => { const x = el('button', { type: 'button', className: 'btn-line btn-xs-cc', title, 'aria-label': title, [attr]: String(i) }, label); x.disabled = !!off; x.addEventListener('click', fn); return x; };
      kit.rows.push(el('dt', {}, t('res.type.layer', { n })), el('dd', { 'data-mp-layer': String(i) },
        text(l.name, 'data-mp-lyn', (v) => change({ name: v }), t('res.type.layername', { n }), i), thick, mat,
        b('↑', t('res.type.up'), 'data-mp-lyup', () => swap(i - 1), !i),
        b('↓', t('res.type.down'), 'data-mp-lydown', () => swap(i + 1), last),
        b('×', t('res.type.remove'), 'data-mp-lyx', () => { const next = copy(); next.layers.splice(i, 1); save(next); }, type.layers.length < 2)));
    });
    kit.field('', kit.button(t('res.type.add'), 'data-mp-lyadd', () => {
      const next = copy(), n = next.layers.length + 1;
      next.layers.splice(next.layers.length - 1, 0, { name: t('res.type.layer', { n }), material: '', t: 300 });
      save(next);
    }));
    const vols = trn.layerVolumes;
    type.layers.forEach((l, i) => kit.rows.push(el('dt', {}, t('res.type.vol', { name: l.name })), el('dd', { 'data-mp-lyvol': String(i) }, (vols[i] ?? 0).toFixed(1) + ' m³')));   // i18n-ignore: unit
    kit.rows.push(el('dt', {}, t('res.type.total')), el('dd', { 'data-mp-trvol': '' }, vols.reduce((a, v) => a + v, 0).toFixed(1) + ' m³'));   // i18n-ignore: unit
    kit.field(t('res.form.title'), kit.select([['element', t('res.form.element')], ['slab', t('res.form.slab')]], trn.form, 'data-mp-trform', (v) => commit(setGroundForm(trn.guid, v), t('res.form.title'))));
    kit.rows.push(el('dt', {}, ''), el('dd', {}, el('span', { className: 'bc-sub' }, t('res.tr.designer'))));
  }
  return { click, down, drag, up, key, dbl, escape, move, overlay, toolChanged, props, open, wireRow, active };
}
