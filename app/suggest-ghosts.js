/* SPDX-License-Identifier: Apache-2.0 */
/**
 * suggest-ghosts.js — MW.778: what an assistant that may only suggest proposes, drawn in the 3D view before the person accepts it. The `ghost`
 * adapter of assets/js/ai-suggest.js for BimCraft: added elements as see-through solids, removed and changed ones tinted in their own colors.
 *
 *   const ghosts = mountSuggestGhosts({ viewer(), editor(), model(), root })
 *   ghosts.begin(ctx)  → a capture (agents.js, the rollback preview): .after(ctx) while the change is in the model, .finish(ctx) once undone.
 *                        It leaves ctx.draft (what to draw) and ctx.diff (property rows) for the change set's item.
 *   ghosts.record(item, ctx) · show(items, { focus }) · clear() · focus(item) · sync()   (sync: after any edit, undo or rebuild)
 *
 * The drafts are their own group in the scene, never in the viewer's meshes: picking, measuring and exports do not see them, so a click selects
 * the real element behind. Geometry of added elements is copied while the preview is in the model; removed and changed ones are read again from the
 * model each time it is drawn. Only what the 3D view draws can be drawn (levels and grid lines have no solid): such an item is only listed.
 */
import * as THREE from 'three';
import { meshesOfView } from './batch-preview.js';
import { val } from './ifc-util.js';

const TOKEN = { added: '--layer-green', changed: '--layer-ochre', removed: '--layer-red' };
const FALLBACK = { added: '#17703A', changed: '#8A6200', removed: '#B3122E' };
const MAX_ROWS = 50;
let current = null;
/** The mounted adapter (null before a model view exists). */
export const suggestGhosts = () => current;

export function mountSuggestGhosts(host) {
  const drafts = new Map();   // item id → { editor, added: number[], changedNew: number[], changed: Set<guid>, removed: Set<guid> }
  let pending = [], focused = null, group = null, drawnAt = null;

  const guidOf = (ed, model, key) => { try { return val(ed.api.GetLine(ed.mid, key - (model.keyBase || 0), false)?.GlobalId) || null; } catch (e) { return null; } };
  const layer = () => { const v = host.viewer(), m = host.model(); if (!v || !m) return null; return [...v.layers.values()].find((L) => L.model === m) || null; };

  /** Every element the 3D view draws for the open model: GlobalId → { key, sig: [corners, Σx, Σy, Σz, Σ(x²+y²+z²), color] }. */
  function drawn() {
    const out = new Map(), L = layer(), ed = host.editor(), model = host.model();
    if (!L || !ed) return out;
    const byKey = new Map();
    for (const b of L.batches) {
      if (b.space) continue;
      const E = b.elems, P = b.positions, color = b.color.join(',');
      for (let r = 0; r < E.ids.length; r++) {
        let s = byKey.get(E.ids[r]);
        if (!s) byKey.set(E.ids[r], s = [0, 0, 0, 0, 0, '']);
        for (let v = E.v0[r] * 3, end = (E.v0[r] + E.vn[r]) * 3; v < end; v += 3) { s[0]++; s[1] += P[v]; s[2] += P[v + 1]; s[3] += P[v + 2]; s[4] += P[v] * P[v] + P[v + 1] * P[v + 1] + P[v + 2] * P[v + 2]; }
        if (!s[5].includes(color)) s[5] += color + ';';
      }
    }
    for (const [key, sig] of byKey) { const g = guidOf(ed, model, key); if (g) out.set(g, { key, sig }); }
    return out;
  }
  const same = (a, b) => a[0] === b[0] && a[5].length === b[5].length && [1, 2, 3, 4].every((i) => Math.abs(a[i] - b[i]) <= 1e-5 * Math.max(1, Math.abs(a[i])));
  const trianglesOf = (keys) => { const out = [], v = host.viewer(); if (v && keys.size) meshesOfView(v, keys, out); return out; };

  // ---- property rows: the element's name, the property, what it was and what it would be ----
  const idOf = (ed, guid) => { try { for (const id of productIdsOf(ed)) if (val(ed.api.GetLine(ed.mid, id, false)?.GlobalId) === guid) return id; } catch (e) { /* none */ } return null; };
  const productIdsOf = (ed) => host.products(ed);
  const nameOf = (ed, id) => { try { const l = ed.api.GetLine(ed.mid, id, false); return String(val(l?.Name) || val(l?.GlobalId) || '#' + id); } catch (e) { return '#' + id; } };

  function begin(rows = []) {
    const ed = host.editor(), model = host.model();
    if (!ed || !model) return null;
    const before = drawn(), n = ed.changes.length;
    let added = [], changedNew = [], changed = new Set(), removed = new Set(), diff = [];
    return {
      /** While the change is in the model. */
      after() {
        if (host.editor() !== ed) return;
        const now = drawn(), made = new Set(), moved = new Set();
        for (const [g, x] of now) { const was = before.get(g); if (!was) made.add(g); else if (!same(was.sig, x.sig)) moved.add(g); }
        for (const g of before.keys()) if (!now.has(g)) removed.add(g);
        // an element drawn again under a new GlobalId exactly as it was (a roof plane after a new wall) is no change
        for (const g of [...made]) {
          const twin = [...removed].find((r) => same(before.get(r).sig, now.get(g).sig));
          if (twin) { made.delete(g); removed.delete(twin); }
        }
        added = trianglesOf(new Set([...made].map((g) => now.get(g).key)));
        changedNew = trianglesOf(new Set([...moved].map((g) => now.get(g).key)));
        changed = moved;
        this.counts = { added: made.size, changed: moved.size, removed: removed.size };
        diff = ed.changes.slice(n).filter((c) => c.kind === 'attr' || c.kind === 'prop').slice(0, MAX_ROWS).map((c) => ({ id: c.id, property: c.kind === 'attr' ? c.attr : c.propName, old: c.old, value: c.value }));
      },
      /** Once the preview is undone. */
      finish(ctx) {
        const given = rows.map((r) => ({ id: idOf(ed, r.guid), property: r.property, old: r.old, value: r.value })).filter((r) => r.id);
        if (given.length) diff = given.slice(0, MAX_ROWS);
        ctx.diff = diff.map((d) => ({ element: nameOf(ed, d.id), property: d.property, old: d.old, value: d.value }));
        // a change of name or property only moves no solid: the element is tinted all the same
        for (const d of diff) { const g = (() => { try { return val(ed.api.GetLine(ed.mid, d.id, false)?.GlobalId); } catch (e) { return null; } })(); if (g) changed.add(g); }
        ctx.draft = { editor: ed, added, changedNew, changed, removed, counts: this.counts || { added: 0, changed: 0, removed: 0 } };
      },
    };
  }

  function record(item, ctx) {   // ai-suggest.js, as the item is made
    const d = ctx && ctx.draft;
    if (!d) return;
    drafts.set(item.id, d);
    const s = item.summary, c = d.counts;
    if (s && !s.known) Object.assign(s, { added: c.added, changed: Math.max(c.changed, d.changed.size), removed: c.removed, known: !!(c.added || c.changed || c.removed || d.changed.size) });
  }

  function unpaint() {
    if (!group) return;
    group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    group.removeFromParent();
    group = null;
  }
  const colorOf = (kind) => (host.root && getComputedStyle(host.root).getPropertyValue(TOKEN[kind]).trim()) || FALLBACK[kind];
  function solid(into, kind, positions, strong) {
    if (!positions.length) return;
    const viewer = host.viewer(), color = new THREE.Color(colorOf(kind));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    // over everything (no depth test): a door inside its wall or a change under the roof is seen too
    const faces = new THREE.Mesh(geo, viewer.clipped(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: strong ? 0.6 : 0.32, side: THREE.DoubleSide, depthWrite: false, depthTest: false })));
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), viewer.clipped(new THREE.LineBasicMaterial({ color, depthTest: false })));
    faces.renderOrder = 13; edges.renderOrder = 14;
    faces.raycast = () => {}; edges.raycast = () => {};
    faces.userData.kind = kind;
    into.add(faces, edges);
  }

  function paint(frame = false) {
    unpaint();
    const viewer = host.viewer(), ed = host.editor();
    drawnAt = ed;
    if (!viewer) return;
    group = new THREE.Group();
    group.name = 'suggest-ghosts';
    let index = null;
    const keysOf = (guids) => { if (!guids.size) return new Set(); index ||= drawn(); return new Set([...guids].map((g) => index.get(g)?.key).filter((k) => k !== undefined)); };
    const box = new THREE.Box3(), focusBox = new THREE.Box3();
    for (const item of pending) {
      const d = drafts.get(item.id);
      if (!d || d.editor !== ed) continue;
      const g = new THREE.Group();
      g.userData.item = item.id;
      const on = item.id === focused;
      solid(g, 'removed', trianglesOf(keysOf(d.removed)), on);
      solid(g, 'changed', trianglesOf(keysOf(d.changed)), on);
      solid(g, 'changed', d.changedNew, on);
      solid(g, 'added', d.added, on);
      for (const m of g.children) if (m.isMesh) { box.union(m.geometry.boundingBox); if (on) focusBox.union(m.geometry.boundingBox); }
      group.add(g);
    }
    viewer.scene.add(group);
    // the camera moves only when asked for one item, or when a draft lies outside all there is to look at (the first walls of a new building)
    const target = frame && !focusBox.isEmpty() ? focusBox : !box.isEmpty() && (viewer.box.isEmpty() || !viewer.box.clone().expandByScalar(1).containsBox(box)) ? box.clone().union(viewer.box) : null;
    if (target) viewer.frameBounds({ min: target.min.toArray(), max: target.max.toArray() });
    viewer.render();
  }

  function clear() {
    pending = []; focused = null; drafts.clear();
    if (group) { unpaint(); host.viewer()?.render(); }
  }

  current = {
    begin, record, clear,
    show(items, { focus } = {}) {
      pending = items;
      const keep = new Set(items.map((i) => i.id));
      for (const id of [...drafts.keys()]) if (!keep.has(id)) drafts.delete(id);
      const frame = !!focus && focus !== focused;
      focused = focus || null;
      paint(frame);
    },
    focus(item) { focused = item?.id || null; paint(true); },
    sync() { if (drawnAt && host.editor() !== drawnAt) { if (group) { unpaint(); host.viewer()?.render(); } return; } if (pending.length) paint(false); },
    /** For tests: what is drawn, per item and color. */
    state: () => (group ? group.children.map((g) => ({ item: g.userData.item, meshes: g.children.filter((m) => m.isMesh).map((m) => ({ kind: m.userData.kind, triangles: m.geometry.getAttribute('position').count / 3 })) })) : []),
  };
  if (typeof window !== 'undefined') window.bimcraftSuggestGhosts = current;   // for tests and the console
  return current;
}
