/* SPDX-License-Identifier: Apache-2.0 */
/**
 * site-roads-ui.js — the site file's streets and paths shown round the building (0.14 MW.585): center lines and flat surfaces of their width in the floor
 * plans and in 3D, a context layer that can be hidden or removed (the Site tool's row). Nothing is written to the IFC model; the layer is kept in this
 * browser under the project's GlobalId, so the same file opened here again shows it. Geometry: site-roads.js.
 *
 *   mountSiteRoads(modelUi) → { place(items, { storey level id, attribution }) → count, draw(), state() }
 */
import { roadRecord, readRecord, roadRings, roadTriangles } from './site-roads.js';
import { apply4 } from './ifc-util.js';

const KEY = 'bc.siteRoads.';
const SURFACE = '#8a9099', CENTER = '#4b5563';

export function mountSiteRoads(modelUi) {
  let A = null;
  const mem = new Map();   // project GlobalId → record | null (also the fallback when the browser will not keep it)
  let drawn = '';          // what the 3D view holds now, so a refresh does not rebuild it
  function projectKey() {
    const ed = A.ed();
    if (!ed) return '';
    try {
      const v = ed.api.GetLineIDsWithType(ed.mid, ed.W.IFCPROJECT);
      const id = v.size ? v.get(0) : v[0];
      return String(ed.api.GetLine(ed.mid, id, false).GlobalId.value || '');
    } catch (e) { return ''; }
  }
  function record() {
    const k = projectKey();
    if (!k) return null;
    if (!mem.has(k)) { let r = null; try { r = readRecord(localStorage.getItem(KEY + k) || ''); } catch (e) { /* no storage */ } mem.set(k, r); }
    return mem.get(k);
  }
  /** Keep the record (or forget it); → false when the browser could not keep it for next time. */
  function keep(r) {
    const k = projectKey();
    if (!k) return false;
    mem.set(k, r);
    try { if (r) localStorage.setItem(KEY + k, JSON.stringify(r)); else localStorage.removeItem(KEY + k); } catch (e) { return false; }
    return true;
  }
  function draw3d() {
    const v = A.host.viewer?.();
    if (!v?.setOverlay) return;
    const r = record(), view = r && !r.hidden ? A.host.view3d?.() : null;
    if (!view) {
      if (drawn) { v.setOverlay('site-roads', null); v.setOverlay('site-roads-lines', null); drawn = ''; }
      return;
    }
    const at = (p, up) => { const q = apply4(r.M, p[0], p[1], up); return view.world([q[0], q[1], q[2]]); };
    const key = JSON.stringify([projectKey(), r.roads.length, r.roads[0].line[0], at([0, 0], 0)]);
    if (key === drawn && v.overlays?.has('site-roads')) return;   // a viewer made anew holds no overlay yet
    drawn = key;
    const tri = [];
    for (const ring of roadRings(r)) for (const p of roadTriangles(ring)) tri.push(...at(p, 20));   // 20 mm over the level, so the surface does not fight a slab drawn at it
    v.setOverlay('site-roads', { faces: [new Float32Array(tri)], color: SURFACE, opacity: 0.6 });
    const lines = [];
    for (const road of r.roads) for (let i = 0; i + 1 < road.line.length; i++) lines.push([at(road.line[i], 30), at(road.line[i + 1], 30)]);
    v.setOverlay('site-roads-lines', { lines, color: CENTER });
  }
  function bindRow() {
    const root = A.root, row = root.querySelector('[data-site-roads]');
    if (!row) return;
    const cb = row.querySelector('[data-site-roads-show]');
    if (!row.dataset.bound) {
      row.dataset.bound = '1';
      cb.addEventListener('change', () => { const r = record(); if (r) { keep({ ...r, hidden: !cb.checked }); redraw(); } });
      row.querySelector('[data-site-roads-remove]').addEventListener('click', () => { keep(null); redraw(); A.host.status(A.t('model.siteroads.removed')); });
    }
    const r = record();
    row.hidden = !r;
    if (r) { cb.checked = !r.hidden; row.querySelector('[data-site-roads-credit]').textContent = r.credit ? A.t('model.sitectx.attr', { a: r.credit }) : ''; }
  }
  function draw() { try { bindRow(); draw3d(); } catch (e) { console.error(e); } }
  function redraw() { draw(); if (A.S.on && A.S.data) A.buildScene(); }
  /** The plan's part of the scene (model-planview.js draws scene.siteRoads): floor plans on screen only. */
  function scene(sc) {
    if (sc.full || sc.kind === 'rcp' || sc.draftingView) return;
    const r = record();
    if (!r || r.hidden) return;
    sc.siteRoads = { rings: roadRings(r), lines: r.roads.map((x) => x.line), credit: r.credit ? A.t('model.sitectx.attr', { a: r.credit }) : '' };
  }
  function place(items, { level, attribution } = {}) {
    const r = roadRecord(items, { M: level === undefined || level === null ? null : A.storeyMatrix(level), attribution });
    if (!r) return 0;
    const kept = keep(r);
    drawn = '';
    redraw();
    if (!kept) A.host.status(A.t('model.siteroads.session'), true);
    return r.roads.length;
  }
  const api = { place, draw, state: () => record() };
  A = modelUi.extend({ refresh() { draw(); }, toolChanged() { draw(); }, scene });
  if (typeof window !== 'undefined') window.bimcraftSiteRoads = api;   // for tests
  return api;
}
