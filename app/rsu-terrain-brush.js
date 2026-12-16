/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rsu-terrain-brush.js (MW.290): the "Shape with a brush" tool of the terrain's panel: raise, lower, flatten, smooth and slope the ground.
 * One click is one stroke (one undo step): densify under the brush once, change heights only (res-terrain-brush.js), store them as point
 * edits (res-terrain.js shapeTerrain), and the pad, paving and regions are joined again in that same change. Plan view; the model's tool row
 * is [data-mopts="brush"] (ui.inc). Called once by mountRes() beside mountRsuTerrain.
 * MW.626: a press that moves is a stroke along a path: the pointer's points are laid out as dabs a third of the radius apart, the amount per dab
 * is scaled so the middle of the path rises by `amount` as one click does, and the whole drag is ONE change with ONE cut and fill. The same
 * brush works in the 3D view (box "Brush in the 3D view"): the pointer's ray meets the ground, a circle lies on the ground, a drag is a path.
 * MW.626 (live): a drag is worked while it runs (res-terrain-live.js: dab by dab on a working copy of the ground) and, where the 3D view shows, drawn at once
 * (res-terrain-live-view.js: only the points under the brush are written into the mesh); the release stores that same result as ONE change.
 */
import { readTerrain, readHardscape, shapeTerrain, shapedFaces, groundSurface0, TERRAIN_LIMITS, clampDetail } from './res-terrain.js';
import { brushStroke, densify, strokeCutFill, dabsAlong, BRUSH_MODES } from './res-terrain-brush.js';
import { parseLen } from './model-units.js';
import { createLive } from './res-terrain-live.js';
import { createGroundPreview } from './res-terrain-live-view.js';

export function mountRsuTerrainBrush(ctx) {
  const { R, t, L, writer, toWorld, ensureTin } = ctx;
  const S = R.tr.brush = { mode: 'raise', r: 2000, amount: 250, falloff: 1, z: 0, z2: 1000, a: null, at: null, cut: 0, fill: 0, strokes: 0, bound: false };
  const FALLOFFS = { hard: 0, soft: 0.5, bell: 1 };
  const DAB = 1 / 3;   // dabs of a path lie this share of the radius apart; a raise or lower dab is scaled by it, so the middle of the path rises by `amount`, as one click does
  /** The tool's row (ui.inc): bind once. */
  function wireRow() {
    const row = (ctx.A.root || document).querySelector?.('[data-mopts="brush"]');
    if (!row || row.dataset.bound) return;
    row.dataset.bound = '1';
    const q = (k) => row.querySelector('[data-res-br' + k + ']');
    const len = (inp, key, min) => inp?.addEventListener('change', () => { const mm = parseLen(inp.value, ctx.A.units()); if (Number.isFinite(mm) && (min === undefined || mm >= min)) S[key] = mm; else ctx.A.host.status(t('model.err.length'), true); inp.value = L(S[key]); });
    q('mode')?.addEventListener('change', (e) => { if (BRUSH_MODES.includes(e.target.value)) { S.mode = e.target.value; S.a = null; show(); ctx.A.drawOverlay(); } });
    len(q('size'), 'r', 50); len(q('amount'), 'amount', 1);
    const z = q('z'), z2 = q('z2');
    z?.addEventListener('change', () => { const mm = parseLen(z.value, ctx.A.units()); if (Number.isFinite(mm)) S.z = mm; else ctx.A.host.status(t('model.err.length'), true); z.value = L(S.z); });
    z2?.addEventListener('change', () => { const mm = parseLen(z2.value, ctx.A.units()); if (Number.isFinite(mm)) S.z2 = mm; else ctx.A.host.status(t('model.err.length'), true); z2.value = L(S.z2); });
    q('falloff')?.addEventListener('change', (e) => { S.falloff = FALLOFFS[e.target.value] ?? 1; });
    row.querySelector('[data-res-brdone]')?.addEventListener('click', () => ctx.A.setTool('select'));
    const b3 = row.querySelector('[data-res-br3d]');
    b3?.addEventListener('change', () => { b3.checked = set3d(b3.checked); });
    S.row = row; show();
  }
  /** Show what the mode needs (the elevation for Flatten, two for Slope) and the running cut and fill. */
  function show() {
    const row = S.row;
    if (!row) return;
    const set = (k, v) => { const e = row.querySelector('[data-res-br' + k + ']'); if (e && e.value !== v) e.value = v; };
    set('mode', S.mode); set('size', L(S.r)); set('amount', L(S.amount)); set('z', L(S.z)); set('z2', L(S.z2));
    row.querySelector('[data-res-brzbox]')?.toggleAttribute('hidden', !(S.mode === 'flatten' || S.mode === 'slope'));
    row.querySelector('[data-res-brz2box]')?.toggleAttribute('hidden', S.mode !== 'slope');
    row.querySelector('[data-res-bramtbox]')?.toggleAttribute('hidden', S.mode !== 'raise' && S.mode !== 'lower');
    const out = row.querySelector('[data-res-brtotal]');
    if (out) out.textContent = t('res.br.total', { cut: S.cut.toFixed(2), fill: S.fill.toFixed(2) });
  }
  const finished = () => R.tr.fin || null;
  function move(p) {
    S.at = p;
    const f = finished(), q = toWorld(p);
    S.zAt = f ? f.elevationAt(q[0], q[1]) : null;
  }
  function overlay(o) {
    if (ctx.A.S.tool !== 'brush' || !S.at) return;
    const n = 48, c = S.at, rr = S.r;
    for (let i = 0; i < n; i++) { const a0 = i / n * 2 * Math.PI, a1 = (i + 1) / n * 2 * Math.PI; o.dashed.push([c[0] + rr * Math.cos(a0), c[1] + rr * Math.sin(a0), c[0] + rr * Math.cos(a1), c[1] + rr * Math.sin(a1)]); }
    if (S.mode === 'slope' && S.a) { o.points.push(S.a); o.lines.push([S.a[0], S.a[1], c[0], c[1]]); }
    if (S.pathPlan && S.pathPlan.length > 1) for (let i = 1; i < S.pathPlan.length; i++) o.lines.push([S.pathPlan[i - 1][0], S.pathPlan[i - 1][1], S.pathPlan[i][0], S.pathPlan[i][1]]);
    o.hud = { p: c, text: t('res.br.hud.' + S.mode, { z: S.zAt === null || S.zAt === undefined ? '–' : L(S.zAt) }) };
  }
  /** The points the stroke may not move: inside a building pad's grading (where the finished ground is not the ground) and under paving. */
  function lockedBy(w, trn, ground) {
    const fin = finished(), hard = readHardscape(w).map((h) => h.points).filter((P) => P.length >= 3);
    const inP = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; } return c; };
    return (i, pt) => {
      if (fin) { const g = ground.elevationAt(pt.x, pt.y), f = fin.elevationAt(pt.x, pt.y); if (g !== null && f !== null && Math.abs(f - g) > 0.5) return true; }
      return hard.some((P) => inP(pt.x, pt.y, P));
    };
  }
  async function click(p) {
    try { await stroke(p); } catch (e) { console.error(e); ctx.A.host.status(String(e?.message || e), true); }
  }
  async function stroke(p) {
    if (!R.terrain) { ctx.A.host.status(t('res.err.noterrain'), true); return; }
    if (S.mode === 'slope' && !S.a) { S.a = p; ctx.A.host.status(t('res.br.slope2')); return; }
    const at = (S.mode === 'slope' ? [S.a, p] : [p]).map((q) => { const m = toWorld(q); return { x: m[0], y: m[1] }; });
    S.a = null;
    await strokeWorld(at, false);
  }
  /** The stroke itself: `at` = the brush's centres in the ground's own coordinates (a click: one; a slope: its two ends; a path: the dabs). One change. */
  async function strokeWorld(at, path) {
    await ensureTin();
    const w = writer(), trn = w && readTerrain(w);
    if (!trn) { ctx.A.host.status(t('res.err.noterrain'), true); return; }
    const ground = groundSurface0(trn), sh = shapedFaces(trn) || { pts: trn.pts.map((q) => ({ x: q.x, y: q.y, z: q.z })), faces: trn.faces };
    const limit = Math.max(clampDetail(trn.detail || TERRAIN_LIMITS.points), sh.pts.length);
    // densify once at the start of the stroke: the surface under the brush gets points where triangles are coarser than the brush can use
    const spacing = Math.max(150, S.r / 6);
    let centres = at;   // a slope's strip runs between its two points: the brush is taken along it, every half radius
    if (S.mode === 'slope') { const [a0, b0] = at, n = Math.max(1, Math.ceil(Math.hypot(b0.x - a0.x, b0.y - a0.y) / (S.r / 2))); centres = Array.from({ length: n + 1 }, (_, k) => ({ x: a0.x + (b0.x - a0.x) * k / n, y: a0.y + (b0.y - a0.y) * k / n })); }
    const dn = densify(sh.pts, sh.faces, centres, S.r, spacing, limit);
    const opts = { mode: S.mode, at, r: S.r, amount: path && (S.mode === 'raise' || S.mode === 'lower') ? S.amount * Math.min(1, DAB / 1) : S.amount, falloff: S.falloff, fixed: lockedBy(w, trn, ground) };
    if (S.mode === 'flatten') opts.target = S.z;
    if (S.mode === 'slope') opts.target = [S.z, S.z2];
    const edits = brushStroke(dn.points, dn.faces, opts);
    if (!edits.length) { ctx.A.host.status(t('res.br.nothing')); return; }
    const after = dn.points.map((q) => q.z); for (const e of edits) after[e.i] = e.z;
    const v = strokeCutFill(dn.points, after, dn.faces, { changed: new Set(edits.map((e) => e.i)) });
    S.cut += v.cut / 1e9; S.fill += v.fill / 1e9; S.strokes++;
    const spec = { edits, added: dn.points.slice(sh.pts.length), faces: dn.added ? dn.faces : undefined };
    ctx.A.commit(shapeTerrain(trn.guid, spec), { label: t('res.br.label'), verb: t('model.verb.changed') });
    ctx.A.host.status(dn.capped ? t('res.br.capped', { n: limit.toLocaleString('en-US') }) : t('res.br.done', { cut: v.cut / 1e9 < 0.005 ? '0' : (v.cut / 1e9).toFixed(2), fill: (v.fill / 1e9).toFixed(2) }));
    show();
  }
  // ---- a drag: the stroke is worked while it runs (plan: toolDown / drag / up of the plan's extension hooks, mui-openings.js; a press that does not move is a click, click() takes it)
  const hideGround = (guid, on) => { try { return window.bimcraftSetVisible?.([guid], !on) || 0; } catch (e) { return 0; } };
  const settledNow = () => { const st = ctx.A.S; return !(st.busy || st.reloading || (st.queue && st.queue.length)); };
  const waitSettled = async () => { for (let i = 0; i < 300 && !settledNow(); i++) await new Promise((r) => setTimeout(r, 50)); };
  /** The working ground for the stroke now beginning: the same surface, limits and locks a click uses. */
  async function beginLive() {
    await ensureTin();
    const w = writer(), trn = w && readTerrain(w);
    if (!trn) return null;
    const ground = groundSurface0(trn), sh = shapedFaces(trn) || { pts: trn.pts.map((q) => ({ x: q.x, y: q.y, z: q.z })), faces: trn.faces };
    const limit = Math.max(clampDetail(trn.detail || TERRAIN_LIMITS.points), sh.pts.length);
    const o = { mode: S.mode, r: S.r, amount: S.mode === 'raise' || S.mode === 'lower' ? S.amount * DAB : S.amount, falloff: S.falloff, fixed: lockedBy(w, trn, ground), spacing: Math.max(150, S.r / 6), limit };
    if (S.mode === 'flatten') o.target = S.z;
    const live = createLive(sh.pts, sh.faces, o);
    live.trn = trn; live.cut0 = S.cut; live.fill0 = S.fill;
    return live;
  }
  /** The 3D canvas is on screen (Split, 3D alone): not merely there under a layout that hides it. */
  const shown3d = (c) => !!c && c.getBoundingClientRect().width > 0 && (c.checkVisibility ? c.checkVisibility({ checkVisibilityCSS: true }) : true) && !c.closest('[hidden]');
  function showLive() {
    const L = S.live, v = view3d();
    if (!L || S.pv || !v?.world || !v.scene || !shown3d(v.canvas)) return;   // no 3D view showing: the stroke is still worked, the plan shows its path
    S.pv = createGroundPreview({ scene: v.scene, render: v.render, world: v.world });
    S.pv.show(L);
    S.hidden = hideGround(L.trn.guid, true) > 0;
  }
  function liveDabs(list) {
    const L = S.live;
    if (!L || !list.length) return;
    const t0 = performance.now();
    const r = L.dab(list);
    showLive();
    S.pv?.update(L, r.touched, r.grew);
    (S.ms ||= []).push(performance.now() - t0);   // what one move of the stroke cost (tests read S.ms)
    const now = Date.now();
    if (now - (S.lastTotal || 0) > 120) {   // the running cut and fill of the stroke, a few times a second
      S.lastTotal = now;
      const v = L.cutFill(), out = S.row?.querySelector('[data-res-brtotal]');
      if (out) out.textContent = t('res.br.total', { cut: (S.cut + v.cut / 1e9).toFixed(2), fill: (S.fill + v.fill / 1e9).toFixed(2) });
    }
  }
  /** The dabs the path has reached: the series of dabsAlong up to the last whole one (the last stays open: the pointer is still moving). */
  function flushDabs(final) {
    if (!S.live) return;
    const all = dabsAlong(S.pathW, S.r * DAB), upto = final ? all.length : Math.max(0, all.length - 1);
    if (upto > S.done) { const part = all.slice(S.done, upto); S.done = upto; liveDabs(part); }
  }
  function strokeAdd(q) {
    const last = S.pathW[S.pathW.length - 1];
    if (last && Math.hypot(q.x - last.x, q.y - last.y) < S.r * DAB / 2) return;
    if (S.pathW.length >= 4000) return;
    S.pathW.push(q);
    if (!S.live && !S.starting && S.pathW.length >= 2) {
      S.starting = beginLive().then((L) => { S.live = L; S.starting = null; flushDabs(false); }).catch((e) => { S.starting = null; console.error(e); });
    } else flushDabs(false);
  }
  function dropLive() {
    const hid = S.hidden && S.live?.trn;
    S.pv?.dispose(); S.pv = null;
    if (hid) hideGround(S.live.trn.guid, false);
    S.live = null; S.hidden = false; S.starting = null; S.pathW = null; S.done = 0;
  }
  async function strokeEnd(q) {
    if (S.pathW && q) strokeAdd(q);
    if (S.starting) await S.starting;
    const L = S.live;
    if (!L) { dropLive(); return false; }
    try {
      flushDabs(true);
      const spec = L.spec();
      if (!spec.edits.length) { ctx.A.host.status(t('res.br.nothing')); return true; }
      const v = L.cutFill();
      S.cut += v.cut / 1e9; S.fill += v.fill / 1e9; S.strokes++;
      ctx.A.commit(shapeTerrain(L.trn.guid, spec), { label: t('res.br.label'), verb: t('model.verb.changed') });
      ctx.A.host.status(L.capped ? t('res.br.capped', { n: String(L.F.length) }) : t('res.br.done', { cut: v.cut / 1e9 < 0.005 ? '0' : (v.cut / 1e9).toFixed(2), fill: (v.fill / 1e9).toFixed(2) }));
      show();
      await waitSettled();
    } finally { dropLive(); }
    return true;
  }
  function strokeCancel() { dropLive(); show(); }
  function down(p) {
    if (ctx.A.S.tool !== 'brush' || S.mode === 'slope' || !R.terrain) return false;
    const q = toWorld(p);
    S.path = [{ x: q[0], y: q[1] }]; S.pathPlan = [p]; S.at = p;
    S.pathW = [{ x: q[0], y: q[1] }]; S.done = 0;
    ensureTin().catch(() => {});
    return true;
  }
  function drag(p) {
    S.at = p;
    if (!S.path) return;
    const q = toWorld(p), last = S.path[S.path.length - 1];
    if (Math.hypot(q[0] - last.x, q[1] - last.y) >= S.r * DAB / 2 && S.path.length < 4000) { S.path.push({ x: q[0], y: q[1] }); S.pathPlan.push(p); strokeAdd({ x: q[0], y: q[1] }); }
  }
  async function up(p, e, { moved, cancel }) {
    const path = S.path; S.path = null; S.pathPlan = null;
    if (!path || cancel || moved <= 4) { strokeCancel(); return; }
    const q = toWorld(p);
    try { await strokeEnd({ x: q[0], y: q[1] }); } catch (err) { console.error(err); ctx.A.host.status(String(err?.message || err), true); }
  }
  // ---- the same brush in the 3D view
  const V = { on: false, canvas: null, hit: null, drag: null, bound: null };
  const view3d = () => ctx.A.host.view3d?.() || null;
  /** Where the pointer's ray first meets the finished ground (the ground's own coordinates, z up), or null. */
  function groundHit(e) {
    const f = finished(), v = view3d();
    if (!f || !v) return null;
    const { o, d } = v.ray(e), L = Math.hypot(d[0], d[1], d[2]);
    if (!L) return null;
    const u = d.map((x) => x / L);
    let t0 = 0, prev = null;
    for (let step = 0; step < 6000; step++) {
      const x = o[0] + u[0] * t0, y = o[1] + u[1] * t0, z = o[2] + u[2] * t0, g = f.elevationAt(x, y);
      if (g !== null && g !== undefined) {
        if (z <= g) {
          let a = prev === null ? Math.max(0, t0 - 200) : prev, b = t0;
          for (let k = 0; k < 24; k++) { const m = (a + b) / 2, gm = f.elevationAt(o[0] + u[0] * m, o[1] + u[1] * m); if (gm !== null && o[2] + u[2] * m <= gm) b = m; else a = m; }
          const X = o[0] + u[0] * b, Y = o[1] + u[1] * b, Z = f.elevationAt(X, Y);
          return Z === null ? null : { x: X, y: Y, z: Z };
        }
        prev = t0;
      }
      t0 += 150;
      if (t0 > 2e6) break;
    }
    return null;
  }
  function drawCircle() {
    const v = view3d();
    if (!v) return;
    const f = finished(), dashed = [], n = 48, ring = V.hit && V.on ? V.hit : null;
    if (ring) {
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const a = i / n * 2 * Math.PI, x = ring.x + S.r * Math.cos(a), y = ring.y + S.r * Math.sin(a), g = f?.elevationAt(x, y), q = [x, y, (g ?? ring.z) + 30];
        if (prev) dashed.push([...prev, ...q]);
        prev = q;
      }
      if (V.drag && V.drag.length > 1) for (let i = 1; i < V.drag.length; i++) { const a = V.drag[i - 1], b = V.drag[i]; dashed.push([a.x, a.y, a.z + 40, b.x, b.y, b.z + 40]); }
    }
    v.draw(ring ? { dashed } : null);
  }
  function pointer3d(kind, e) {
    if (!V.on || (kind !== 'move' && e.button !== 0)) return;
    const hit = groundHit(e);
    if (kind === 'down') { if (!hit) return; V.drag = [hit]; V.hit = hit; S.pathW = [{ x: hit.x, y: hit.y }]; S.done = 0; ensureTin().catch(() => {}); V.canvas.setPointerCapture?.(e.pointerId); e.stopImmediatePropagation(); e.preventDefault(); drawCircle(); return; }
    if (kind === 'move') {
      if (hit) V.hit = hit;
      if (V.drag && hit) { e.stopImmediatePropagation(); const last = V.drag[V.drag.length - 1]; if (Math.hypot(hit.x - last.x, hit.y - last.y) >= S.r * DAB / 2 && V.drag.length < 4000) { V.drag.push(hit); strokeAdd({ x: hit.x, y: hit.y }); } }
      drawCircle(); return;
    }
    if (kind === 'up' && V.drag) {
      e.stopImmediatePropagation(); e.preventDefault();
      const path = V.drag; V.drag = null;
      if (hit) path.push(hit);
      if (path.length > 1) { strokeEnd(hit ? { x: hit.x, y: hit.y } : null).catch((err) => { console.error(err); ctx.A.host.status(String(err?.message || err), true); }).then(drawCircle); return; }
      strokeCancel();
      strokeWorld([{ x: path[0].x, y: path[0].y }], false).catch((err) => { console.error(err); ctx.A.host.status(String(err?.message || err), true); }).then(drawCircle);
    }
  }
  /** MW.626: the same choice on the 3D view itself, for a layout that shows the 3D view alone (the tool's row lies over the plan). */
  const chip = { el: null, ro: null };
  function syncChip() {
    const v = ctx.A.host.viewer?.(), c = v?.canvas, on = ctx.A.S.tool === 'brush' && !!R.terrain && shown3d(c);
    if (!on) { if (chip.el) chip.el.hidden = true; return; }
    if (!chip.el) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn-line btn-xs-cc bc-br3d-chip'; b.setAttribute('data-res-br3d-chip', ''); b.setAttribute('aria-pressed', 'false');
      b.textContent = t('res.br.3d'); b.title = t('res.tool.brush.title');
      b.addEventListener('click', () => { const b3 = S.row?.querySelector('[data-res-br3d]'); const now = set3d(!V.on); if (b3) b3.checked = now; syncChip(); });
      chip.el = b;
    }
    const host = c.parentElement;
    if (chip.el.parentElement !== host) host.appendChild(chip.el);
    chip.el.hidden = false; chip.el.setAttribute('aria-pressed', V.on ? 'true' : 'false');
    if (!chip.ro && typeof ResizeObserver === 'function') { chip.ro = new ResizeObserver(() => syncChip()); chip.ro.observe(c); }
  }
  /** The box "Brush in the 3D view" (ui.inc): listen on the 3D canvas while it is on and the Shape with a brush tool is open. */
  function set3d(on) {
    const v = ctx.A.host.viewer?.();
    if (on && (!v || !view3d())) { ctx.A.host.status(t('res.br.3d.need'), true); return false; }
    if (on === V.on) return V.on;
    if (V.canvas && V.bound) for (const [k, fn] of Object.entries(V.bound)) V.canvas.removeEventListener('pointer' + k, fn, true);
    V.bound = null; V.drag = null; V.hit = null;
    V.on = !!on;
    if (V.on) {
      V.canvas = v.canvas;
      ensureTin().catch(() => {});
      V.bound = { down: (e) => pointer3d('down', e), move: (e) => pointer3d('move', e), up: (e) => pointer3d('up', e) };
      for (const [k, fn] of Object.entries(V.bound)) V.canvas.addEventListener('pointer' + k, fn, true);
    } else view3d()?.draw(null);
    syncChip();
    return V.on;
  }
  function escape() { if (S.path || V.drag) { S.path = null; S.pathPlan = null; V.drag = null; strokeCancel(); return true; } if (ctx.A.S.tool === 'brush' && S.a) { S.a = null; return true; } return false; }
  function reset(name) { S.a = null; S.at = null; S.path = null; S.pathPlan = null; if (S.live || S.pv || S.starting) strokeCancel(); if (name !== 'brush') { const b3 = S.row?.querySelector('[data-res-br3d]'); if (b3) b3.checked = false; set3d(false); } if (name === 'brush') { syncChip(); const w3 = S.want3d; S.want3d = false; S.cut = 0; S.fill = 0; S.strokes = 0; ensureTin().then(() => { wireRow(); show(); syncChip(); if (w3) { const b3 = S.row?.querySelector('[data-res-br3d]'); const on = set3d(true); if (b3) b3.checked = on; } }).catch(() => {}); } }
  // MW.626: the right-click menu offers Shape ground on the ground (empty space in the plan, the ground itself in the 3D view); from the 3D view the brush starts there too
  window.bimcraftTerrainBrush = {
    state: S,
    rclick(where, key, kbase) {
      if (!R.terrain) return [];
      if (key !== null && key !== undefined) { let id = null; try { id = readTerrain(writer())?.id ?? null; } catch (e) { id = null; } if (where !== '3d' || id === null || (kbase || 0) + id !== key) return []; }
      S.want3d = where === '3d';
      return ['build.terrainbrush'];
    },
  };
  return { brushDown: down, brushDrag: drag, brushUp: up, brushSet3d: set3d, brushMove: move, brushClick: click, brushOverlay: overlay, brushEscape: escape, brushReset: reset, brushState: S };
}
