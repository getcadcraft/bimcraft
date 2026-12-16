/* SPDX-License-Identifier: Apache-2.0 */
/**
 * batch-preview.js — MW.768: a batch an assistant plans, shown to the person before anything changes (ifc_batch `preview: true`).
 *
 *   const plan = mountBatchPreview(host)
 *   host = { editor(), unitMm(), three() → { viewer, matrix, coordination } | null, need3d(), keyOf(guid), root, status(text), apply({ steps, label }) }
 *   plan.propose(args, dry)   dry(inspect) runs the dry run of args.steps; keeps the steps, draws them, shows the card → the dry run's answer
 *
 * The overlay is drawn over the model (made: the elements of the scratch copy; changed and removed: the elements of the open model):
 * nothing of the model, its undo list, what is hidden or how it is colored is touched. Only the card's Apply runs the steps, and only
 * while the model is as it was at the preview. No assistant tool presses it.
 */
import { t } from './i18n.js';
import { ids } from './ifc-util.js';
import { fmtLength, fmtArea } from './measure.js';

const KINDS = ['made', 'changed', 'removed'];
const TOKEN = { made: '--layer-green', changed: '--layer-ochre', removed: '--layer-red' };
const NOT_DRAWN = /^Ifc(Space|OpeningElement)$/i;
const val = (v) => (v && typeof v === 'object' ? v.value : v);

/** Wall quantities of a model (Qto_WallBaseQuantities): Map GlobalId → { length: m, area: m² (net side area) }. */
export function wallQuantities(api, mid, unitMm) {
  const out = new Map();
  const line = (id) => { try { return api.GetLine(mid, id, false); } catch { return null; } };
  for (const rid of ids(api, mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = line(rid);
    const q = r && line(val(r.RelatingPropertyDefinition));
    if (!q?.Quantities || val(q.Name) !== 'Qto_WallBaseQuantities') continue;
    const row = {};
    for (const h of q.Quantities) {
      const p = line(h.value), name = val(p?.Name);
      if (name === 'Length') row.length = Number(val(p.LengthValue)) * unitMm / 1000;
      else if (name === 'NetSideArea' || (name === 'GrossSideArea' && row.area === undefined)) row.area = Number(val(p.AreaValue));
    }
    for (const o of r.RelatedObjects || []) { const g = val(line(o.value)?.GlobalId); if (g) out.set(g, row); }
  }
  return out;
}

/** Totals of the walls in a list of the diff's rows: { walls, length, area, unmeasured }. */
export function wallTotals(rows, quantities) {
  const out = { walls: 0, length: 0, area: 0, unmeasured: 0 };
  for (const x of rows) {
    if (!/^IfcWall/i.test(x.kind)) continue;
    out.walls++;
    const q = quantities.get(x.guid);
    if (!q || !Number.isFinite(q.length) || !Number.isFinite(q.area)) { out.unmeasured++; continue; }
    out.length += q.length; out.area += q.area;
  }
  return out;
}

const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const push = (out, m, x, y, z) => out.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);

/** The triangles of one element of an engine model, placed by the 4 × 4 `m`, added to `out` (x, y, z per corner). */
function meshOf(api, mid, id, m, out) {
  let fm = null;
  try { fm = api.GetFlatMesh(mid, id); } catch { return; }
  for (let g = 0; g < fm.geometries.size(); g++) {
    const pg = fm.geometries.get(g);
    const geom = api.GetGeometry(mid, pg.geometryExpressID);
    const v = api.GetVertexArray(geom.GetVertexData(), geom.GetVertexDataSize());
    const ix = api.GetIndexArray(geom.GetIndexData(), geom.GetIndexDataSize());
    const M = mul(m, pg.flatTransformation);
    for (const i of ix) push(out, M, v[i * 6], v[i * 6 + 1], v[i * 6 + 2]);
    geom.delete();
  }
  fm.delete?.();
}

/** The triangles the 3D view draws for the elements `keys`, where it draws them. */
export function meshesOfView(viewer, keys, out) {
  for (const L of viewer.layers.values()) {
    for (const b of L.batches) {
      const E = b.elems, sh = viewer.shifts?.get(b) || [0, 0, 0];
      for (let r = 0; r < E.ids.length; r++) {
        if (!keys.has(E.ids[r])) continue;
        const m = mul(L.group.matrix.elements, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, sh[0], sh[1], sh[2], 1]);
        for (let i = E.t0[r] * 3, end = (E.t0[r] + E.tn[r]) * 3; i < end; i++) { const n = b.indices[i] * 3; push(out, m, b.positions[n], b.positions[n + 1], b.positions[n + 2]); }
      }
    }
  }
}

export function mountBatchPreview(host) {
  let pending = null, overlay = null, card = null, watch = 0;

  const colorOf = (kind) => getComputedStyle(host.root).getPropertyValue(TOKEN[kind]).trim() || { made: '#17703A', changed: '#8A6200', removed: '#B3122E' }[kind];

  function unpaint() {
    if (!overlay) return;
    overlay.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    overlay.group.removeFromParent();
    overlay.viewer.render();
    overlay = null;
  }

  async function paint(plan) {
    unpaint();
    const three = host.three();
    if (!three) return;
    host.need3d();
    const THREE = await import('three');
    if (pending !== plan) return;
    const { viewer } = three, group = new THREE.Group(), box = new THREE.Box3();
    group.name = 'batch-preview';
    for (const kind of KINDS) {
      const pos = plan.meshes[kind];
      if (!pos.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.computeBoundingBox();
      box.union(geo.boundingBox);
      const color = new THREE.Color(colorOf(kind));
      // drawn over everything (no depth test): a change behind a wall or under the roof is seen too
      const faces = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, depthTest: false }));
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), new THREE.LineBasicMaterial({ color, depthTest: false }));
      faces.renderOrder = 11; edges.renderOrder = 12;
      faces.name = kind;
      group.add(faces, edges);
    }
    viewer.scene.add(group);
    overlay = { group, viewer };
    if (!box.isEmpty()) {
      if (!viewer.box.isEmpty()) box.union(viewer.box);
      viewer.frameBounds({ min: box.min.toArray(), max: box.max.toArray() });
    }
    viewer.render();
  }

  function close() {
    pending = null;
    clearInterval(watch);
    unpaint();
    card?.remove();
    card = null;
  }

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const reason = (x) => { const d = x.why ?? x.detail; return Array.isArray(d) ? d.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join('; ') : typeof d === 'string' ? d : JSON.stringify(d); };

  function show(plan) {
    card?.remove();
    card = el('section', 'bc-batchplan');
    card.dataset.batchPlan = '';
    card.setAttribute('aria-label', t('batchplan.title'));
    card.append(el('h3', '', t('batchplan.title')));
    if (plan.label) card.append(el('p', 'bc-batchplan-label', plan.label));
    const legend = el('ul', 'bc-batchplan-legend');
    for (const kind of KINDS) {
      const li = el('li'); li.dataset.kind = kind;
      const sw = el('span', 'bc-batchplan-swatch'); sw.style.background = 'var(' + TOKEN[kind] + ')'; sw.setAttribute('aria-hidden', 'true');
      li.append(sw, el('span', '', t('batchplan.' + kind)), el('b', '', String(plan.counts[kind])));
      legend.append(li);
    }
    card.append(legend);
    for (const kind of ['made', 'removed']) {
      const q = plan.walls[kind];
      if (!q.walls) continue;
      const p = el('p', '', t('batchplan.walls.' + kind, { n: q.walls, length: fmtLength(q.length), area: fmtArea(q.area) }));
      p.dataset.walls = kind;
      card.append(p);
      if (q.unmeasured) card.append(el('p', 'bc-batchplan-note', t('batchplan.walls.unmeasured', { n: q.unmeasured })));
    }
    const list = (rows, key) => {
      if (!rows.length) return;
      const d = el('div', 'bc-batchplan-' + key);
      d.append(el('h4', '', t('batchplan.' + key, { n: rows.length })));
      const ul = el('ul');
      for (const x of rows.slice(0, 20)) ul.append(el('li', '', t('batchplan.step', { n: x.step, tool: x.tool }) + ' ' + reason(x)));
      d.append(ul);
      card.append(d);
    };
    list(plan.refused, 'refused');
    list(plan.warnings, 'warnings');
    const say = el('p', 'bc-batchplan-say', t(plan.refused.length ? 'batchplan.blocked' : 'batchplan.wait'));
    say.setAttribute('role', 'status');
    const row = el('div', 'bc-batchplan-buttons');
    const apply = el('button', 'btn-plot btn-sm-cc', t('batchplan.apply'));
    const discard = el('button', 'btn-line btn-danger btn-sm-cc', t('batchplan.discard'));
    apply.type = discard.type = 'button';
    apply.dataset.batchApply = ''; discard.dataset.batchDiscard = '';
    apply.disabled = plan.refused.length > 0 || !(plan.counts.made + plan.counts.changed + plan.counts.removed + plan.counts.remade + plan.warnings.length);
    // isTrusted: a person's click or key, not a script's el.click()
    discard.addEventListener('click', (e) => { if (!e.isTrusted) return; close(); host.status(t('batchplan.discarded')); });
    apply.addEventListener('click', async (e) => {
      if (!e.isTrusted || pending !== plan) return;
      const fail = (text) => { say.textContent = text; say.classList.add('is-bad'); apply.disabled = true; discard.disabled = false; };
      if (!unchanged(plan)) { fail(t('batchplan.stale')); return; }
      apply.disabled = discard.disabled = true;
      unpaint();
      try {
        await host.apply({ steps: plan.steps, label: plan.label });
        if (pending === plan) close();
        host.status(t('batchplan.applied'));
      } catch (err) {
        fail(t('batchplan.failed', { why: String(err?.message || err) }));
      }
    });
    row.append(apply, discard);
    card.append(say, row);
    const panel = host.root.querySelector('.bc-right'), banner = panel?.querySelector('[data-assist-banner]');
    if (banner) banner.after(card); else (panel || host.root).prepend(card);
    // the side panel can be closed or hidden by the layout: the plan must still be seen, so it floats over the window then
    if (!card.getClientRects().length) { card.classList.add('is-floating'); host.root.append(card); }
    card.scrollIntoView({ block: 'nearest' });
  }

  const stamp = (e) => ({ e, n: e.changes.length, top: e.changes[e.changes.length - 1]?.serial || 0, v: e.api.file?.(e.mid)?.version });
  const unchanged = (plan) => { const e = host.editor(); if (e !== plan.at.e) return false; const s = stamp(e); return s.n === plan.at.n && s.top === plan.at.top && s.v === plan.at.v; };

  async function propose(args, dry) {
    const e = host.editor();
    if (!e) throw new Error('No IFC model is open in BimCraft.');   // i18n-ignore: read by the assistant
    const steps = structuredClone(args.steps), label = String(args.label || '').slice(0, 100);
    const three = host.three(), unit = host.unitMm();
    const got = { meshes: { made: [], changed: [], removed: [] }, walls: null, diff: null };
    let before = new Map();
    const result = await dry({
      before: (api, mid) => { before = wallQuantities(api, mid, unit); },
      after: (api, mid, d) => {
        got.diff = d;
        const after = wallQuantities(api, mid, unit);
        got.walls = { made: wallTotals(d.made, after), removed: wallTotals(d.removed, before) };
        if (!three) return;
        const m = mul(three.matrix, three.coordination);
        const byGuid = new Map();
        for (const id of ids(api, mid, 'IFCPRODUCT', true)) byGuid.set(val(api.GetLine(mid, id, false)?.GlobalId), id);
        for (const x of d.made) if (!NOT_DRAWN.test(x.kind) && byGuid.has(x.guid)) meshOf(api, mid, byGuid.get(x.guid), m, got.meshes.made);
      },
    });
    if (three) {
      for (const kind of ['changed', 'removed']) {
        const keys = new Set(got.diff[kind].filter((x) => !NOT_DRAWN.test(x.kind)).map((x) => host.keyOf(x.guid)).filter(Boolean));
        meshesOfView(three.viewer, keys, got.meshes[kind]);
      }
    }
    close();
    const plan = pending = { steps, label, at: stamp(e), counts: result.counts, refused: result.refused, warnings: result.warnings, walls: got.walls, meshes: got.meshes };
    show(plan);
    await paint(plan);
    // another file opened: the plan and its overlay belong to the model that is gone
    watch = setInterval(() => { if (pending && host.editor() !== pending.at.e) close(); }, 500);
    return result;
  }

  return { propose, close, get pending() { return pending; } };
}
