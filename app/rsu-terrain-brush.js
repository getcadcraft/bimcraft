/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rsu-terrain-brush.js (MW.290): the "Shape with a brush" tool of the terrain's panel: raise, lower, flatten, smooth and slope the ground.
 * One click is one stroke (one undo step): densify under the brush once, change heights only (res-terrain-brush.js), store them as point
 * edits (res-terrain.js shapeTerrain), and the pad, paving and regions are joined again in that same change. Plan view; the model's tool row
 * is [data-mopts="brush"] (ui.inc). Called once by mountRes() beside mountRsuTerrain.
 */
import { readTerrain, readHardscape, shapeTerrain, shapedFaces, groundSurface0, TERRAIN_LIMITS, clampDetail } from './res-terrain.js';
import { brushStroke, densify, strokeCutFill, BRUSH_MODES } from './res-terrain-brush.js';
import { parseLen } from './model-units.js';

export function mountRsuTerrainBrush(ctx) {
  const { R, t, L, writer, toWorld, ensureTin } = ctx;
  const S = R.tr.brush = { mode: 'raise', r: 2000, amount: 250, falloff: 1, z: 0, z2: 1000, a: null, at: null, cut: 0, fill: 0, strokes: 0, bound: false };
  const FALLOFFS = { hard: 0, soft: 0.5, bell: 1 };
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
    await ensureTin();
    const w = writer(), trn = w && readTerrain(w);
    if (!trn) { ctx.A.host.status(t('res.err.noterrain'), true); return; }
    const at = (S.mode === 'slope' ? [S.a, p] : [p]).map((q) => { const m = toWorld(q); return { x: m[0], y: m[1] }; });
    S.a = null;
    const ground = groundSurface0(trn), sh = shapedFaces(trn) || { pts: trn.pts.map((q) => ({ x: q.x, y: q.y, z: q.z })), faces: trn.faces };
    const limit = Math.max(clampDetail(trn.detail || TERRAIN_LIMITS.points), sh.pts.length);
    // densify once at the start of the stroke: the surface under the brush gets points where triangles are coarser than the brush can use
    const spacing = Math.max(150, S.r / 6);
    let centres = at;   // a slope's strip runs between its two points: the brush is taken along it, every half radius
    if (S.mode === 'slope') { const [a0, b0] = at, n = Math.max(1, Math.ceil(Math.hypot(b0.x - a0.x, b0.y - a0.y) / (S.r / 2))); centres = Array.from({ length: n + 1 }, (_, k) => ({ x: a0.x + (b0.x - a0.x) * k / n, y: a0.y + (b0.y - a0.y) * k / n })); }
    const dn = densify(sh.pts, sh.faces, centres, S.r, spacing, limit);
    const opts = { mode: S.mode, at, r: S.r, amount: S.amount, falloff: S.falloff, fixed: lockedBy(w, trn, ground) };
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
  function escape() { if (ctx.A.S.tool === 'brush' && S.a) { S.a = null; return true; } return false; }
  function reset(name) { S.a = null; S.at = null; if (name === 'brush') { S.cut = 0; S.fill = 0; S.strokes = 0; ensureTin().then(() => { wireRow(); show(); }).catch(() => {}); } }
  return { brushMove: move, brushClick: click, brushOverlay: overlay, brushEscape: escape, brushReset: reset, brushState: S };
}
