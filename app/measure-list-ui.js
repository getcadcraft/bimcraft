/* SPDX-License-Identifier: Apache-2.0 */
/**
 * measure-list-ui.js — the Measurements list (MW.1702): the measurements Measure made, kept after the tool ends and saved with
 * the project (the property set CadCraft_Measurements on the IfcProject of the first model, one undo step a change), with
 * rows to show, rename, delete and copy, Copy as table and Save as CSV. The data and the table are measure-list.js.
 *
 *   mountMeasureList(ctx) → { keep(item), keepPlan(points, levelId), views(), drawn(), on(id), showing(), toggle(), open(), close(),
 *                             clearAll(), sync(), left(), reword(), planOverlay(o, level), state() }
 *
 * A record holds points in the file's own coordinates (m) and the GlobalId of the element under each end with that element's
 * box at the time (the "stamp"). A row whose element is gone or whose box moved by more than 2 mm says it was taken on an
 * earlier state of the model; its value stays. Nothing is measured again by itself.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { download } from './util.js';
import { val, ids, deleteLine, inv4, apply4 } from './ifc-util.js';
import { ModelWriter } from './model-write.js';
import { fromViewer, toViewer } from './ifc-place.js';
import { boundsOf } from './ifc-vis.js';
import { fmtLength, fmtArea, fmtVolume, distance } from './measure.js';
import { getDisplayUnits } from './model-units.js';
import * as L from './measure-list.js';

export const PSET = 'CadCraft_Measurements';

function projectDef(w) {
  const pid = ids(w.api, w.mid, 'IFCPROJECT')[0] ?? null;
  return pid === null ? { pid, d: null } : { pid, d: w.defNamed(pid, PSET) };
}
export function readList(api, mid) {
  const pid = ids(api, mid, 'IFCPROJECT')[0] ?? null;
  if (pid === null) return [];
  for (const rid of ids(api, mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = api.GetLine(mid, rid, false);
    if (!(r?.RelatedObjects || []).some((h) => h.value === pid)) continue;
    const d = r.RelatingPropertyDefinition?.value ? api.GetLine(mid, r.RelatingPropertyDefinition.value, false) : null;
    if (!d || val(d.Name) !== PSET) continue;
    return L.decodeRows((d.HasProperties || []).map((h) => { const p = api.GetLine(mid, h.value, false); return [String(val(p?.Name) || ''), val(p?.NominalValue)]; }));
  }
  return [];
}
export function writeListOp(list) {
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const { pid, d } = projectDef(w), rows = L.encodeList(list);
      if (pid === null) throw new Error('no IfcProject');   // i18n-ignore: a file with no project cannot be opened here
      if (!d) { w.relateDef(pid, w.pset(PSET, rows)); return { id: pid }; }
      const ps = w.touch(d.def);
      for (const h of ps.HasProperties || []) { if (w.api.GetLine(w.mid, h.value, false)) { w.touch(h.value); deleteLine(w.api, w.mid, h.value); } }
      ps.HasProperties = w.propLines(rows);
      w.write(ps);
      return { id: pid };
    });
  };
}

export function mountMeasureList(ctx) {
  const { ST, ui, status, models, entryOf, cur, um } = ctx;
  const S = { list: [], ed: null, key: '', unsaved: false, sel: new Set(), cursor: null, show: false, panel: null, cache: null, drawnOnce: false };
  const session = new WeakMap();   // editor → the list of a model that could not take it
  const home = () => (ST.mode === 'ifc' && models.length && models[0].editor?.mid != null && ST.viewer ? models[0] : null);
  const changeKey = (ed) => { const last = ed.changes[ed.changes.length - 1]; return ed.changes.length + ':' + ed.undone.length + ':' + (last?.serial ?? ''); };
  const batchIds = new WeakMap(); let batchSeq = 0;   // a rebuilt mesh is a new object: the view and its stamps are read again
  const idOf = (o) => { if (!batchIds.has(o)) batchIds.set(o, ++batchSeq); return batchIds.get(o); };
  const modelsKey = () => models.map((m) => [m.tag, m.editor?.changes.length ?? 0, m.editor?.undone.length ?? 0, ST.viewer.modelMatrix(m.mi).join(), (ST.viewer.layers.get(m.mi)?.batches || []).map(idOf).join()].join('/')).join(';');

  // ---- coordinates: viewer world ↔ the first file's own metres ----
  const coord = (m) => [...m.ifc.api.GetCoordinationMatrix(m.model.modelID)];
  const at4 = (M, p) => apply4(M, p[0], p[1], p[2]);
  const toFile = (v) => { const h = home(); return fromViewer(coord(h), at4(inv4(ST.viewer.modelMatrix(h.mi)), v)).map((x) => x / 1000); };
  const toView = (f) => { const h = home(); return at4(ST.viewer.modelMatrix(h.mi), toViewer(coord(h), f.map((x) => x * 1000))); };

  // ---- the elements under the ends ----
  const guidMaps = new WeakMap();
  function guidMap(m) {
    const other = (list) => list.filter((x) => x.label !== t('measure.list.h')).length;   // the list's own steps move no element
    const k = other(m.editor.changes) + ':' + other(m.editor.undone) + ':' + m.model.classOf.size;
    let c = guidMaps.get(m.editor);
    if (!c || c.k !== k || c.model !== m.model) {
      const map = new Map(), api = m.ifc.api, mid = m.model.modelID;
      for (const id of m.model.classOf.keys()) { try { const g = api.GetLine(mid, id, false)?.GlobalId?.value; if (g) map.set(g, id + (m.model.keyBase || 0)); } catch (e) { /* gone */ } }
      guidMaps.set(m.editor, (c = { k, map, model: m.model }));
    }
    return c.map;
  }
  /** The element's box in its own file's coordinates (m) → [x0, y0, z0, x1, y1, z1] | null. */
  function boxOf(key) {
    const m = entryOf(key), layer = m && ST.viewer.layers.get(m.mi);
    const bb = layer && boundsOf(layer.batches, [key]);
    if (!bb) return null;
    const C = coord(m), a = fromViewer(C, bb.min), b = fromViewer(C, bb.max);
    return [0, 1, 2].map((i) => Math.min(a[i], b[i]) / 1000).concat([0, 1, 2].map((i) => Math.max(a[i], b[i]) / 1000));
  }
  function endInfo(key) {
    const m = key === null || key === undefined ? null : entryOf(key);
    if (!m) return null;
    const api = m.ifc.api, mid = m.model.modelID, id = key - (m.model.keyBase || 0);
    let line = null;
    try { line = api.GetLine(mid, id, false); } catch (e) { return null; }
    if (!line?.GlobalId?.value) return null;
    const storey = m.model.storeyOf?.get(id), level = m.model.storeys?.find((s) => s.id === storey)?.name || '';
    return { g: line.GlobalId.value, m: m.name, box: boxOf(key), name: String(val(line.Name) || ''), level };
  }
  /** The key of the element an end was taken on: null = gone, undefined = its model is not open (nothing to say). A file saved
   *  under another name is found by the GlobalId. */
  const keyOfEnd = (e) => {
    if (!e?.g) return null;
    const named = models.find((m) => m.name === e.m);
    if (named) return guidMap(named).get(e.g) ?? null;
    for (const m of models) { const k = guidMap(m).get(e.g); if (k !== undefined) return k; }
    return models.length === 1 ? null : undefined;
  };
  const modelName = (e) => { const k = keyOfEnd(e); return (k !== null && k !== undefined && entryOf(k)?.name) || e?.m; };

  // ---- records → what is drawn ----
  function view(r) {
    const pts = r.p.map(toView), keys = (r.ends || []).map((e) => keyOfEnd(e));
    const stale = (r.ends || []).some((e, i) => e?.g && keys[i] !== undefined && (keys[i] === null || !L.stamped(e.box, boxOf(keys[i]))));
    const it = { id: r.id, rec: r, stale, kind: r.k === 'runends' ? 'distance' : r.k, value: r.v, delta: r.d, aKey: keys[0] ?? null, bKey: keys[1] ?? null };
    if (r.k === 'distance' || r.k === 'runends') { it.a = pts[0]; it.b = pts[1]; }
    if (r.k === 'runends') {
      it.runEnds = true; it.ends = [r.ea, r.eb];
      it.lines = ctx.runEndLines(r.ea, r.eb, it); it.text = it.lines.join(' · ');
    } else if (r.k === 'distance' || r.k === 'gap') {
      it.a = pts[0]; it.b = pts[1]; it.lines = ctx.measurementLines(it); it.text = it.lines.join(' · ');
    } else if (r.k === 'angle' || r.k === 'radius' || r.k === 'volume') {   // MW.1733
      it.pts = pts; it.a = pts[0]; it.center = pts[0]; it.dist = r.dist; it.shape = r.shape; it.name = r.el; it.cut = !!r.cut;
      it.lines = ctx.measurementLines(it); it.text = it.lines.join(' · ');
    }
    else if (r.k === 'area') {
      it.center = pts[0]; it.text = ctx.measurementText(it);
      const tris = new Float32Array(r.tris?.length || 0);
      for (let i = 0; i < tris.length; i += 3) tris.set(toView([r.tris[i], r.tris[i + 1], r.tris[i + 2]]), i);
      it.tris = tris;
    } else if (r.k === 'point') {
      const said = (r.u && r.u !== getDisplayUnits() && reworded(r, pts[0], keys[0])) || r;
      it.a = pts[0]; it.label = said.label; it.text = said.text; it.lines = said.lines; it.geo = said.geo;
    }
    else { it.a = pts[0]; it.b = pts[pts.length - 1]; it.chain = pts; it.text = t('measure.list.plan.text', { d: fmtLength(r.v) }); }
    return it;
  }
  /** A location's words carry units: made again by the Location code for the unit in use. → { label, text, lines, geo } | null (not yet). */
  const words2 = new Map();
  function reworded(r, at, key) {
    if (!r.geo || key === null) return null;   // a point cloud's location keeps the words it was made with
    const k = S.ed === null ? '' : getDisplayUnits() + '|' + r.id + '|' + r.p[0].join();
    if (!words2.has(k)) {
      words2.set(k, null);
      Promise.resolve(ctx.locatePoint({ point: at, key, quiet: true })).then((x) => { if (x) { words2.set(k, x); S.cache = null; refresh(); } }).catch((e) => console.error(e));
    }
    return words2.get(k);
  }
  function views() {
    sync();
    if (!home()) return [];
    const k = getDisplayUnits() + '|' + modelsKey();
    if (!S.cache || S.cache.list !== S.list || S.cache.k !== k) S.cache = { list: S.list, k, items: S.list.map(view) };
    return S.cache.items;
  }

  // ---- reading and writing ----
  function sync() {
    const h = home();
    if (!h) { if (S.ed) { S.ed = null; S.key = ''; S.list = []; S.sel.clear(); S.unsaved = false; } return; }
    const ed = h.editor;
    if (ed !== S.ed) {
      S.ed = ed; S.sel.clear(); S.cursor = null; S.unsaved = session.has(ed); S.key = changeKey(ed);
      S.list = session.get(ed) || safeRead(ed);
    } else if (S.key !== changeKey(ed)) {
      S.key = changeKey(ed);
      if (!S.unsaved) S.list = safeRead(ed);
    }
  }
  const safeRead = (ed) => { try { return readList(ed.api, ed.mid); } catch (e) { console.error(e); return []; } };
  function commit(next, verb) {
    const h = home();
    if (!h) return;
    const ed = h.editor;
    S.list = next; S.ed = ed;
    let saved = false;
    if (!h.link) {
      try { ed.modelChange(writeListOp(next), { label: t('measure.list.h'), verb: t('measure.list.verb.' + verb), keepLock: true }); saved = true; }
      catch (e) { console.error(e); }
    }
    S.unsaved = !saved;
    if (saved) session.delete(ed); else session.set(ed, next);
    S.key = changeKey(ed);
    if (saved) ctx.renderChanges();
    refresh();
  }
  const refresh = () => { render(); ctx.redrawMeasure(); };

  // ---- adding ----
  /** A measurement as the 3D tool made it (viewer points, without the exploded view's shift). */
  function keep(it) {
    sync();
    if (!home()) return;
    const k = it.runEnds ? 'runends' : it.kind;
    const rec = { k, name: '', ends: [] };
    if (k === 'distance' || k === 'runends') {
      Object.assign(rec, { v: it.value, d: it.delta, p: [toFile(it.a), toFile(it.b)], ends: [endInfo(it.aKey), endInfo(it.bKey)] });
      if (k === 'runends') {
        const strip = (e) => Object.fromEntries(['kind', 'ownerName', 'name', 'run', 'system', 'shape', 'w', 'h', 'point'].filter((n) => e[n] !== undefined).map((n) => [n, e[n]]));
        rec.ea = strip(it.ends[0]); rec.eb = strip(it.ends[1]);
      }
    } else if (k === 'gap') {   // MW.1733
      Object.assign(rec, { v: it.value, d: it.delta, p: [toFile(it.a), toFile(it.b)], ends: [endInfo(it.aKey), endInfo(it.bKey)] });
    } else if (k === 'angle') {
      Object.assign(rec, { v: it.value, dist: it.dist, p: it.pts.map(toFile), ends: [endInfo(it.aKey), endInfo(it.bKey)] });
    } else if (k === 'volume') {
      Object.assign(rec, { v: it.value, el: it.name, cut: it.cut, p: [toFile(it.center)], ends: [endInfo(it.aKey)] });
    } else if (k === 'radius') {
      Object.assign(rec, { v: it.value, shape: it.shape, p: it.pts.map(toFile), ends: [endInfo(it.aKey)] });
    } else if (k === 'area') {
      Object.assign(rec, { v: it.value, p: [toFile(it.center)], ends: [endInfo(it.aKey)] });
      if (it.tris.length <= L.MAX_TRIS * 9) {
        rec.tris = [];
        for (let i = 0; i < it.tris.length; i += 3) rec.tris.push(...toFile([it.tris[i], it.tris[i + 1], it.tris[i + 2]]));
      }
    } else Object.assign(rec, { u: getDisplayUnits(), p: [toFile(it.a)], ends: [endInfo(it.aKey)], label: it.label, text: it.text, lines: it.lines, geo: it.geo });
    commit(L.add(S.list, rec), 'added');
  }
  /** A finished chain of the plan's Measure: points in model mm of the model on the plan, on its level. */
  function keepPlan(points, level) {
    sync();
    const c = cur();
    if (!home() || !c || points.length < 2) return;
    const elev = level?.elevation || 0, C = coord(c), M = ST.viewer.modelMatrix(c.mi);
    const p = points.map((q) => toFile(at4(M, toViewer(C, [q[0], q[1], elev]))));
    let total = 0;
    for (let i = 0; i + 1 < p.length; i++) total += distance(p[i], p[i + 1]);
    const d = [0, 1, 2].map((i) => p[p.length - 1][i] - p[0][i]);
    commit(L.add(S.list, { k: 'plan', name: '', v: total, d, p, ends: [], lv: { guid: level?.guid || null, name: level?.name || '', elev: elev / 1000 } }), 'added');
  }

  // ---- showing ----
  const showing = () => !!S.panel || S.show;
  /** What the view draws: everything while the tool is on, the list is open or "Show in the view" is ticked. */
  const drawn = () => (ST.meas || showing() ? views() : []);
  const selected = (id) => S.sel.has(id);
  function select(id, { add = false, range = false } = {}) {
    if (range && S.cursor !== null) {
      const a = S.list.findIndex((r) => r.id === S.cursor), b = S.list.findIndex((r) => r.id === id);
      for (const r of S.list.slice(Math.min(a, b), Math.max(a, b) + 1)) S.sel.add(r.id);
    } else if (add) { if (S.sel.has(id)) S.sel.delete(id); else S.sel.add(id); } else { S.sel.clear(); S.sel.add(id); }
    S.cursor = id;
    const r = S.list.find((x) => x.id === id);
    if (r?.k === 'plan') showOnPlan(r);
    refresh();
    S.panel?.querySelector('[data-mlist-row="' + id + '"]')?.scrollIntoView({ block: 'nearest' });
  }
  const planApi = () => window.bimcraftPlanMeasure?.api;
  const levelOf = (lv) => planApi()?.S.data?.levels.find((l) => (lv.guid && l.guid === lv.guid) || l.name === lv.name) || null;
  function showOnPlan(r) {
    const A = planApi();
    if (!A?.S.on) return;
    const lv = levelOf(r.lv || {});
    if (lv && lv.id !== A.S.level) A.goLevel(lv.id);
    A.drawOverlay();
  }
  /** The plan's overlay: the selected plan rows of the level shown. */
  function planOverlay(o, level) {
    const c = cur();
    if (!c || !home() || level === null) return;
    for (const r of S.list) {
      if (r.k !== 'plan' || !S.sel.has(r.id) || levelOf(r.lv || {})?.id !== level) continue;
      const C = coord(c), M = inv4(ST.viewer.modelMatrix(c.mi));
      const pts = r.p.map((f) => fromViewer(C, at4(M, toView(f))));
      for (let i = 0; i + 1 < pts.length; i++) o.dims.push({ a: [pts[i][0], pts[i][1]], b: [pts[i + 1][0], pts[i + 1][1]], text: fmtLength(distance(r.p[i], r.p[i + 1])), offPx: 0 });
    }
  }
  function go(id) {
    const it = views().find((x) => x.id === id);
    if (!it) return;
    const shift = (p, key) => { const o = ST.viewer.shiftOfKey?.(key) || [0, 0, 0]; return [p[0] + o[0], p[1] + o[1], p[2] + o[2]]; };
    let pts = [];
    if (it.kind === 'plan') pts = it.chain;
    else if (it.kind === 'angle') pts = it.pts.map((p) => shift(p, it.aKey));
    else if (it.kind === 'radius') { const [c, q] = it.pts, m = c.map((v, i) => 2 * v - q[i]); pts = [shift(q, it.aKey), shift(m, it.aKey)]; }
    else if (it.kind === 'volume') pts = [shift(it.center, it.aKey)];
    else if (it.kind === 'area') { for (let i = 0; i < it.tris.length; i += 3) pts.push(shift([it.tris[i], it.tris[i + 1], it.tris[i + 2]], it.aKey)); if (!pts.length) pts = [shift(it.center, it.aKey)]; }
    else pts = [shift(it.a, it.aKey), ...(it.b ? [shift(it.b, it.bKey)] : [])];
    const min = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i])) - 0.4), max = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])) + 0.4);
    ST.viewer.frameBounds({ min, max });
  }

  // ---- changing and copying ----
  const rowNo = (id) => S.list.findIndex((r) => r.id === id) + 1;
  function removeIds(gone) {
    const i = S.list.findIndex((r) => gone.includes(r.id)), next = L.remove(S.list, gone);
    S.sel.clear();
    const at = next[Math.min(i, next.length - 1)];
    if (at) S.sel.add(at.id);
    S.cursor = at?.id ?? null;
    commit(next, 'deleted');
    status(t('measure.list.deleted'), false, true);
  }
  function clearAll() {
    sync();
    if (!S.list.length) return true;
    if (S.list.length > 5 && !window.confirm(t('measure.list.clear.ask', { n: S.list.length }))) return false;
    S.sel.clear(); S.cursor = null;
    commit([], 'cleared');
    status(t('measure.cleared'));
    return true;
  }
  const words = () => ({ head: Object.fromEntries(L.HEAD_KEYS.map((k) => [k, t('measure.list.col.' + k)])), kind: (k) => t('measure.list.kind.' + k) });
  const table = () => { const now = new Map(views().map((x) => [x.id, x])); return L.tableRows(S.list.map((r) => (r.k === 'point' ? { ...r, text: now.get(r.id)?.text || r.text } : r)), getDisplayUnits(), words(), S.sel.size > 1 ? S.sel : null); };
  const valueText = (it) => (it.kind === 'area' ? fmtArea(it.value) : it.kind === 'point' ? it.label : it.kind === 'volume' ? fmtVolume(it.value)
    : it.kind === 'angle' ? it.value.toFixed(1) + '°' : it.kind === 'radius' ? ctx.measurementText(it) : fmtLength(it.value));
  const copy = (text, said) => ctx.copyText(text).then(() => status(said, false, true), () => status(t('measure.list.copy.failed'), true));
  function copyRow(id) { const it = views().find((x) => x.id === id); if (it) copy(it.kind === 'point' && it.geo ? it.geo.text : valueText(it), it.kind === 'point' ? t('geo.copied') : t('measure.list.copied.value')); }
  const copyTable = () => { const tb = table(); copy(L.toTsv(tb), t('measure.list.copied.table', { n: tb.rows.length })); };
  const saveCsv = () => { const tb = table(); download('\ufeff' + L.toCsv(tb), t('measure.list.file') + '.csv', 'text/csv'); };

  // ---- the panel ----
  const icon = (c) => el('i', { className: 'bi ' + c, 'aria-hidden': 'true' });
  function button(attrs, label, child, fn) {
    const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc' + (attrs.ic ? ' bc-ic' : ''), ...(attrs.ic ? { title: label, 'aria-label': label } : {}) }, child || label);
    for (const [k, v] of Object.entries(attrs)) if (k.startsWith('data-')) b.setAttribute(k, v);
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(e); });
    return b;
  }
  function renameRow(id, holder) {
    const r = S.list.find((x) => x.id === id), inp = el('input', { type: 'text', className: 'bc-input', maxlength: '80', 'aria-label': t('measure.list.name') });
    inp.value = r.name || '';
    let over = false;
    const done = (ok) => { if (over) return; over = true; const nm = L.cleanName(inp.value); if (ok && nm !== (r.name || '')) commit(L.rename(S.list, id, nm), 'renamed'); else render(); };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); done(true); } else if (e.key === 'Escape') { e.preventDefault(); done(false); } });
    inp.addEventListener('click', (e) => e.stopPropagation());
    inp.addEventListener('blur', () => done(true));
    holder.replaceWith(inp); inp.focus(); inp.select();
  }
  function row(it, i) {
    const r = it.rec, id = it.id, on = selected(id);
    const head = el('div', { className: 'bc-mlist-head' }, el('span', { className: 'bc-mlist-n' }, String(i + 1)), el('span', { className: 'bc-mlist-kind' }, t('measure.list.kind.' + r.k)), el('strong', { className: 'bc-mlist-value' }, valueText(it)));
    const lines = [];
    if (r.d && (r.k === 'distance' || r.k === 'runends' || r.k === 'plan' || r.k === 'gap')) lines.push(t('measure.list.delta', { dx: fmtLength(r.d[0]), dy: fmtLength(r.d[1]), dz: fmtLength(r.d[2]) }));
    if (r.k === 'runends') lines.push(...it.lines.slice(1));
    else if (r.k === 'distance' || r.k === 'angle') lines.push(...it.lines.slice(1));   // MW.1733: the slope; the distance between the clicks
    else if (r.k === 'volume') { if (r.cut) lines.push(t('measure.volume.cut')); if (!r.ends?.[0]?.name && r.el) lines.push(r.el); }
    const [a, b] = r.ends || [];
    const named = [a?.name, b?.name].filter(Boolean), levels = [...new Set([r.lv?.name, a?.level, b?.level].filter(Boolean))];
    if (named.length || levels.length) lines.push([...(r.k === 'runends' ? [] : [named.join(' – ')]), levels.join(' / ')].filter(Boolean).join(' · '));
    if (models.length > 1) { const m = [...new Set((r.ends || []).map((e) => e && modelName(e)).filter(Boolean))]; if (m.length) lines.push(m.join(' – ')); }
    const nameBtn = button({ 'data-mlist-name': String(id) }, r.name || t('measure.list.noname'), null, () => renameRow(id, nameBtn));
    nameBtn.className = 'bc-mlist-name' + (r.name ? '' : ' is-empty');
    const tip = r.k === 'plan' ? r.p.slice(1).map((q, k) => (k + 1) + ': ' + fmtLength(distance(r.p[k], q))).join('\n') : '';
    const li = el('li', { className: 'bc-mlist-row' + (on ? ' is-sel' : ''), role: 'option', 'aria-selected': String(on), ...(tip ? { title: tip } : {}) },
      head, nameBtn, ...lines.map((x) => el('div', { className: 'bc-mlist-line' }, x)),
      it.stale ? el('div', { className: 'bc-mlist-stale' }, t('measure.list.stale')) : '',
      el('div', { className: 'bc-mlist-tools' },
        button({ 'data-mlist-go': String(id) }, t('measure.list.go'), null, () => { select(id); go(id); }),
        button({ ic: true, 'data-mlist-copy': String(id) }, t('measure.list.copy'), icon('bi-clipboard'), () => copyRow(id)),
        button({ ic: true, 'data-mlist-delete': String(id) }, t('measure.list.delete'), icon('bi-trash'), () => removeIds([id]))));
    li.setAttribute('data-mlist-row', String(id));
    li.addEventListener('click', (e) => {
      const again = S.sel.size === 1 && S.sel.has(id) && !e.ctrlKey && !e.metaKey && !e.shiftKey;
      select(id, { add: e.ctrlKey || e.metaKey, range: e.shiftKey });
      if (again) go(id);
      S.panel?.querySelector('[data-mlist]')?.focus();
    });
    return li;
  }
  function onKey(e) {
    if (e.target.closest('input')) return;
    const i = S.list.findIndex((r) => r.id === S.cursor);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const r = S.list[Math.max(0, Math.min(S.list.length - 1, i < 0 ? 0 : i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (r) select(r.id, { range: false });
    } else if (e.key === 'Delete' || e.key === 'Backspace') { if (S.sel.size) removeIds([...S.sel]); }
    else if (e.key === 'Enter' && S.cursor !== null && e.target.matches('[data-mlist]')) go(S.cursor);
    else return;
    e.preventDefault(); e.stopPropagation();
    S.panel?.querySelector('[data-mlist]')?.focus();
  }
  function place() {
    const panel = S.panel;
    if (!panel) return;
    const planWrap = ctx.root.querySelector('[data-plan-wrap]');
    const host = planWrap && !planWrap.hidden && ui.canvasWrap.closest('.bc-stage')?.classList.contains('is-plan-only') ? planWrap : ui.canvasWrap;
    if (panel.parentNode !== host) host.append(panel);
    // the Measure bar stands a little above the bottom of the view: the panel ends over its top edge
    const bar = host === ui.canvasWrap && !um.bar.hidden ? Math.max(0, host.getBoundingClientRect().bottom - um.bar.getBoundingClientRect().top) : 0;
    panel.style.bottom = bar ? (bar + 8) + 'px' : '';
    panel.style.maxHeight = 'min(60%, calc(100% - ' + (bar + 20) + 'px))';   // the ribbon lies over the top of the view
  }
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => place()) : null;
  function render() {
    const panel = S.panel;
    if (!panel) return;
    place();
    const body = panel.querySelector('.bc-views-body'), list = body.querySelector('[data-mlist]'), top = list?.scrollTop || 0, had = !!list && document.activeElement === list;
    const items = views();
    for (const id of [...S.sel]) if (!S.list.some((r) => r.id === id)) S.sel.delete(id);
    const ul = el('ul', { className: 'bc-mlist-rows', role: 'listbox', tabindex: '0', 'aria-multiselectable': 'true', 'aria-label': t('measure.list.h') }, ...items.map(row));
    ul.setAttribute('data-mlist', '');
    const box = el('input', { type: 'checkbox' });
    box.setAttribute('data-mlist-show', ''); box.checked = S.show;
    box.addEventListener('change', () => { S.show = box.checked; ctx.redrawMeasure(); });
    const some = items.length > 0;
    const bTable = button({ 'data-mlist-table': '' }, t(S.sel.size > 1 ? 'measure.list.table.sel' : 'measure.list.table'), null, copyTable);
    const bCsv = button({ 'data-mlist-csv': '' }, t('measure.list.csv'), null, saveCsv);
    const bClear = button({ 'data-mlist-clear': '' }, t('measure.list.clear'), null, clearAll);
    bClear.classList.add('btn-danger');
    for (const b of [bTable, bCsv, bClear]) b.disabled = !some;
    body.replaceChildren(
      some ? ul : el('p', { className: 'bc-views-note' }, t('measure.list.none')),
      el('p', { className: 'bc-views-note bc-mlist-stale', hidden: !S.unsaved }, t('measure.list.unsaved')),
      el('div', { className: 'bc-mlist-foot' }, bTable, bCsv, bClear),
      el('label', { className: 'bc-views-keep' }, box, ' ' + t('measure.list.show')));
    if (some) { ul.scrollTop = top; if (had) ul.focus(); }
  }
  const pressed = (on) => ctx.um.bar.querySelector('[data-measure-list]')?.setAttribute('aria-pressed', String(on));
  function open() {
    if (S.panel) return true;
    sync();
    if (!home()) { status(t('model.needs.ifc'), true); return false; }
    const close = button({ 'data-mlist-close': '' }, t('paint.close'), null, () => shut());
    S.panel = el('section', { className: 'bc-views bc-mlist', role: 'region', 'aria-labelledby': 'bc-mlist-h' },
      el('div', { className: 'bc-views-head' }, el('h2', { id: 'bc-mlist-h' }, t('measure.list.h')), close), el('div', { className: 'bc-views-body' }));
    S.panel.setAttribute('data-mlist-panel', '');
    S.panel.addEventListener('keydown', onKey);
    ui.canvasWrap.append(S.panel);
    for (const x of [ui.canvasWrap, um.bar, ctx.root.querySelector('[data-plan-wrap]')]) if (x) watch?.observe(x);
    pressed(true);
    refresh();
    S.panel.querySelector('[data-mlist]')?.focus();
    return true;
  }
  function shut() {
    if (!S.panel) return;
    watch?.disconnect();
    S.panel.remove(); S.panel = null; S.sel.clear();
    pressed(false);
    ctx.redrawMeasure();
  }
  const toggle = () => (S.panel ? shut() : open());
  /** The model is left (another stage): the panel goes, the drawing with it. */
  function left() { shut(); S.show = false; sync(); }

  // ---- picking in the view ----
  ui.canvasWrap.addEventListener('pointerdown', (e) => { S.down = [e.clientX, e.clientY]; }, true);
  ui.canvasWrap.addEventListener('pointerup', (e) => {
    if (!S.panel || ST.meas || e.button !== 0 || e.target !== ui.canvas || !S.down || Math.hypot(e.clientX - S.down[0], e.clientY - S.down[1]) > 4) return;
    const proj = (p, key) => { const o = ST.viewer.shiftOfKey?.(key) || [0, 0, 0]; return ST.viewer.project([p[0] + o[0], p[1] + o[1], p[2] + o[2]]); };
    const seg = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, f = Math.max(0, Math.min(1, ((e.clientX - a.x) * dx + (e.clientY - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a.x + f * dx - e.clientX, a.y + f * dy - e.clientY); };
    let best = null, d = 7;
    for (const it of views()) {
      const pts = it.kind === 'plan' ? it.chain.map((p) => proj(p, null)) : it.kind === 'distance' || it.kind === 'gap' ? [proj(it.a, it.aKey), proj(it.b, it.bKey)]
        : it.kind === 'radius' ? [proj(it.pts[0], it.aKey), proj(it.pts[1], it.aKey)] : it.kind === 'angle' ? [proj(it.pts[1], it.aKey), proj(it.pts[0], it.aKey), proj(it.pts[2], it.aKey)] : [proj(it.a || it.center, it.aKey)];
      if (pts.some((p) => !p)) continue;
      for (let i = 0; i < Math.max(1, pts.length - 1); i++) { const x = seg(pts[i], pts[i + 1] || pts[i]); if (x < d) { d = x; best = it.id; } }
    }
    if (best !== null) select(best);
  }, true);
  um.labels.addEventListener('click', (e) => { const x = e.target.closest('[data-measure-id]'); if (x && S.panel) select(Number(x.getAttribute('data-measure-id'))); });

  window.addEventListener('bimcraft-changes', () => {
    const had = S.list, ed = S.ed;
    sync();
    if (had !== S.list || ed !== S.ed || S.panel) { S.cache = null; if (S.panel && !home()) shut(); else { render(); ctx.redrawMeasure(); } }
  });
  const opener = el('button', { type: 'button', hidden: true, tabindex: '-1', 'aria-hidden': 'true' });
  opener.setAttribute('data-measure-list-open', '');
  opener.addEventListener('click', toggle);
  (ctx.root || document.body).append(opener);

  return {
    keep, keepPlan, views, drawn, showing, selected, open, close: shut, toggle, clearAll, sync, left, planOverlay,
    reword() { S.cache = null; render(); },
    state: () => ({ open: !!S.panel, unsaved: S.unsaved, selected: [...S.sel], rows: views().map((x) => ({ id: x.id, kind: x.rec.k, value: x.value, stale: x.stale, name: x.rec.name, text: x.text, p: x.rec.p })) }),
  };
}
