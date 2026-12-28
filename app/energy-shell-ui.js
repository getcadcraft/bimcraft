/* SPDX-License-Identifier: Apache-2.0 */
/**
 * energy-shell-ui.js — "Show the shell" (0.16): the surfaces the heating and cooling loads use, drawn over the 3D view, for the open model's
 * rooms and the linked models' rooms. Outlines from energy-shell.js; one overlay per kind and exposure; the model is ghosted while it is on.
 *
 *   setShellSource(host, sign, groups)   sign() → a cheap string that changes when what is drawn may have changed
 *                                        groups() → [{ key: '' (open model) | link id, name, m (placement) | null, api, mid, northDeg,
 *                                                      rooms: loads() rows, shell(roomId) → shellRoom(), uOf(element id) }]
 *   shellSwitch() → the checkbox and, while on, the card (legend, counts, areas, gaps)
 *   pickShellRoom(key, roomId) toggles "only this room"; a click on a surface calls onPick(key, roomId) (energy-bim-ui.js selects the row)
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { fmtM2, getDisplayUnits } from './model-units.js';
import { apply4, inv4 } from './ifc-util.js';
import { facingOf } from './energy-bim.js';
import { triangulate } from './profiles.js';

export const MAX_CORNERS = 200000, MAX_SHELL_ROOMS = 2000;
const PULL = 20;   // mm into the room, so the two rooms' sides of one wall are both seen
const COLORS = {
  'wall-outside': '#c2410c', 'wall-room': '#7c3aed', 'wall-ground': '#92400e', 'window-outside': '#0284c7', 'window-room': '#22d3ee', 'door-outside': '#15803d', 'door-room': '#84cc16',
  'roof-outside': '#dc2626', 'ceiling-room': '#64748b', 'ceiling-outside': '#64748b', 'floor-room': '#a16207', 'floor-outside': '#ca8a04', 'ground-ground': '#451a03',
};
const colorOf = (key) => COLORS[key] || '#6b7280';
const S = { on: false, host: null, sign: null, groups: null, seen: '', pick: null, drawn: [], keys: [], saved: null, timer: 0, card: null, box: null, onPick: null, run: 0, info: null, hover: null, listening: null };
export const SHELL = S;
export const onShellPick = (fn) => { S.onPick = fn; };
export function setShellSource(host, sign, groups) { S.host = host; S.sign = sign; S.groups = groups; }

const kindKey = (s) => s.kind + '-' + s.exposure;
const label = (key) => { const [k, x] = key.split('-'); return t('energy.shell.kind.' + k) + ', ' + t('energy.shell.beyond.' + x); };

/** A point of the gathered frame (mm, Z up) of model `a` → the open model's gathered frame, through the link's placement. */
function mapper(g, open) {
  const up = (v) => [v[0], -v[2], v[1]], down = (p) => [p[0], p[2], -p[1]];   // web-ifc's Y-up ↔ IFC's Z-up
  if (!g.m) return (p) => p;
  const mat = (x) => { try { return [...x.api.GetCoordinationMatrix(x.mid)]; } catch { return null; } };
  const Cl = mat(g), Co = mat(open), inv = Cl ? inv4(Cl) : null;
  return (p) => {
    let q = p.map((v) => v / 1000);
    if (inv) q = up(apply4(inv, ...down(q)));                    // the linked file's own coordinates (m)
    q = apply4(g.m, q[0] * 1000, q[1] * 1000, q[2] * 1000).map((v) => v / 1000);   // → the open file's
    if (Co) q = up(apply4(Co, ...down(q)));
    return q.map((v) => v * 1000);
  };
}
const turnDir = (m, n) => (m ? (() => { const v = [m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]]; const l = Math.hypot(...v) || 1; return v.map((x) => x / l); })() : n);

/** Surfaces of one room as drawn: scene triangles and outline, with what the pointer card says. */
function drawable(g, map, row, shell) {
  const out = [], name = [row.name, row.longName].filter(Boolean).join(' ');
  const beyondName = (id) => { const r = id === null || id === undefined ? null : g.rooms.find((x) => x.id === id); return r ? [r.name, r.longName].filter(Boolean).join(' ') : ''; };
  const scene = (p) => S.host.place(map(p));
  for (const s of shell.surfaces) {
    const n = turnDir(g.m, s.n), pulled = (p) => scene(p.map((v, k) => v - s.n[k] * PULL));
    const tris = [], lines = [];
    let corners = 0;
    for (const loop of s.loops) {
      corners += loop.length;
      const u = Math.abs(s.n[2]) > 0.999 ? [1, 0, 0] : (() => { const x = -s.n[1], y = s.n[0], l = Math.hypot(x, y) || 1; return [x / l, y / l, 0]; })();
      const v = [s.n[1] * u[2] - s.n[2] * u[1], s.n[2] * u[0] - s.n[0] * u[2], s.n[0] * u[1] - s.n[1] * u[0]];
      const flat = loop.map((p) => [p[0] * u[0] + p[1] * u[1] + p[2] * u[2], p[0] * v[0] + p[1] * v[1] + p[2] * v[2]]);
      const t2 = triangulate([flat]), pts = loop.map(pulled);
      // the triangulation's points are the loop's own (a clockwise ring is reversed): matched back by place
      const at = t2.points.map((q) => pts[flat.findIndex((f) => f[0] === q[0] && f[1] === q[1])]);
      for (const [a, b, c] of t2.tris) if (at[a] && at[b] && at[c]) tris.push([at[a], at[b], at[c]]);
      for (let i = 0; i < pts.length; i++) lines.push([pts[i], pts[(i + 1) % pts.length]]);
    }
    out.push({ key: kindKey(s), group: g.key, room: s.room, name, kind: s.kind, exposure: s.exposure, beyond: beyondName(s.adj), area: s.area, facing: facingOf(n, g.northDeg), tilt: Math.round(Math.acos(Math.max(-1, Math.min(1, n[2]))) * 180 / Math.PI), u: g.uOf(s.element), tris, lines, corners });
  }
  for (const s of shell.areaOnly) {   // no flat face: a hatched mark at the element's middle
    const r = Math.min(600, Math.max(150, Math.sqrt(s.area) * 250)), at = s.at, lines = [], n = turnDir(g.m, s.n || [0, 1, 0]);
    for (let i = -2; i <= 2; i++) lines.push([scene([at[0] + i * r / 4 - r / 4, at[1], at[2] - r / 2]), scene([at[0] + i * r / 4 + r / 4, at[1], at[2] + r / 2])]);
    out.push({ key: s.kind + '-' + s.exposure, group: g.key, room: s.room, name, kind: s.kind, exposure: s.exposure, beyond: beyondName(s.adj), area: s.area, facing: facingOf(n, g.northDeg), tilt: null, u: g.uOf(s.element), tris: [], lines, corners: 4, areaOnly: true });
  }
  return out;
}

function ghost(on) {
  const v = S.host?.viewer?.();
  if (!v?.vis) return;
  if (on && !S.saved) { S.saved = v.vis.toJSON(); v.vis.isolate([], { ghost: true }); v.applyVisibility(); }
  else if (!on && S.saved) {
    if (v.vis.isolated && v.vis.isolated.size === 0 && v.vis.ghost) { v.vis.load(S.saved); v.applyVisibility(); }   // left alone if another tool changed what is shown since
    S.saved = null;
  }
}
function clearOverlays() {
  const v = S.host?.viewer?.();
  if (v?.setOverlay) for (const k of S.keys) v.setOverlay('eshell-' + k, null);
  S.keys = []; S.drawn = [];
  hideHover();
}
function paint() {
  const v = S.host?.viewer?.();
  if (!v?.setOverlay) return;
  for (const k of S.keys) v.setOverlay('eshell-' + k, null);
  const per = new Map();
  for (const d of S.drawn) { if (!per.has(d.key)) per.set(d.key, { faces: [], lines: [] }); const p = per.get(d.key); for (const t3 of d.tris) p.faces.push(new Float32Array(t3.flat())); p.lines.push(...d.lines); }
  // one array of triangles per overlay keeps the scene to a few objects
  S.keys = [...per.keys()];
  for (const [k, p] of per) {
    const all = new Float32Array(p.faces.length * 9);
    p.faces.forEach((f, i) => all.set(f, i * 9));
    v.setOverlay('eshell-' + k, { faces: all.length ? [all] : [], lines: p.lines, color: colorOf(k), opacity: 0.5 });
  }
  globalThis.bimcraftShell = { drawn: S.drawn, keys: S.keys, info: S.info, screen: screenPoints };   // tests
}

/** Work the outlines out (a few rooms per turn of the event loop) and draw them. */
async function redraw() {
  if (!S.on) return;
  const run = ++S.run;
  let groups = [];
  try { groups = S.groups(); } catch (e) { console.error(e); }
  if (S.pick && !groups.some((g) => g.key === S.pick.key && g.rooms.some((r) => r.id === S.pick.id))) S.pick = null;
  const e = S.host.editor?.();
  const open = e ? { api: e.api, mid: e.mid } : null;
  const todo = [];
  for (const g of groups) for (const r of g.rooms) todo.push([g, r]);
  const info = { working: true, done: 0, total: Math.min(todo.length, MAX_SHELL_ROOMS), limited: false, per: {}, areaOnly: 0, gaps: 0, gapArea: 0, rooms: 0, cut: Math.max(0, todo.length - MAX_SHELL_ROOMS), failed: '' };
  S.info = info;
  const maps = new Map(), made = [];
  let corners = 0, slice = performance.now();
  for (const [g, r] of todo.slice(0, MAX_SHELL_ROOMS)) {
    try {
      if (!maps.has(g.key)) maps.set(g.key, mapper(g, open || g));
      const shell = g.shell(r.id);
      if (shell) {
        const d = drawable(g, maps.get(g.key), r, shell);
        corners += d.reduce((s, x) => s + x.corners, 0);
        made.push({ g: g.key, id: r.id, d, open: shell.open + shell.links });
      }
    } catch (e) { console.error(e); info.failed = String(e?.message || e).slice(0, 200); }
    info.done++;
    if (performance.now() - slice > 40) { card(); await new Promise((ok) => setTimeout(ok, 0)); if (run !== S.run || !S.on) return; slice = performance.now(); }
  }
  info.limited = corners > MAX_CORNERS;
  const shown = made.filter((x) => (S.pick ? x.g === S.pick.key && x.id === S.pick.id : !info.limited));
  S.drawn = shown.flatMap((x) => x.d);
  info.rooms = shown.length;
  for (const d of S.drawn) { const p = info.per[d.key] || (info.per[d.key] = { n: 0, area: 0 }); p.n++; p.area += d.area; if (d.areaOnly) info.areaOnly++; }
  for (const x of shown) if (x.open > 0.01) { info.gaps++; info.gapArea += x.open; }
  info.working = false;
  paint();
  card();
}

// ---------------------------------------------------------------- the card (the switch and its legend, in the loads panel)
function fill(box) {
  const i = S.info;
  if (!S.on || !i) { box.replaceChildren(); return; }
  const out = [el('p', { className: 'bc-muted' }, t('energy.shell.hint'))];
  if (i.working) out.push(el('p', { role: 'status', 'data-shell-working': '' }, t('energy.shell.working', { n: i.done, of: i.total })));
  else {
    if (i.limited) out.push(el('p', { className: 'fa-warn', 'data-shell-limit': '' }, t('energy.shell.limit', { n: MAX_CORNERS.toLocaleString('en-US') })));
    if (i.cut) out.push(el('p', { className: 'fa-warn' }, t('energy.shell.cut', { n: MAX_SHELL_ROOMS, more: i.cut })));
    out.push(el('ul', { className: 'as-log', 'data-shell-legend': '' }, ...Object.entries(i.per).sort().map(([k, p]) => el('li', { 'data-shell-kind': k },
      el('span', { style: 'display:inline-block;width:.8em;height:.8em;margin-right:.35em;background:' + colorOf(k), 'data-shell-swatch': colorOf(k) }), t('energy.shell.line', { what: label(k), n: p.n, area: fmtM2(p.area, getDisplayUnits()) })))));
    out.push(el('p', { className: 'bc-muted', 'data-shell-rooms': '' }, t('energy.shell.rooms', { n: i.rooms })));
    if (i.areaOnly) out.push(el('p', { className: 'fa-warn', 'data-shell-areaonly': '' }, t('energy.shell.areaonly', { n: i.areaOnly })));
    if (i.gaps) out.push(el('p', { className: 'fa-warn', 'data-shell-gaps': '' }, t('energy.shell.gaps', { n: i.gaps, area: fmtM2(i.gapArea, getDisplayUnits()) })));
    if (i.failed) out.push(el('p', { className: 'fa-warn' }, t('day.failed', { why: i.failed })));
  }
  box.replaceChildren(...out);
}
function card() { for (const b of document.querySelectorAll('[data-shell-card]')) fill(b); }
export function shellSwitch() {
  const box = el('input', { type: 'checkbox', 'data-shell-on': '', onchange: (ev) => setShell(ev.target.checked) });
  box.checked = S.on;
  const legend = el('div', { 'data-shell-card': '' });
  fill(legend);
  return el('div', { 'data-shell': '' }, el('label', {}, box, ' ', el('span', {}, t('energy.shell.show'))), legend);
}

export function setShell(on) {
  if (!!on === S.on) return;
  S.on = !!on;
  for (const b of document.querySelectorAll('[data-shell-on]')) b.checked = S.on;
  if (S.on) {
    ghost(true); listen();
    S.seen = S.sign?.() || '';
    S.editor = S.host?.editor?.() || null;   // another model (New, Open): the shell goes
    if (!S.timer) S.timer = setInterval(tick, 600);
    redraw();
  } else off();
}
function off() {
  S.on = false; S.run++; S.pick = null; S.info = null;
  clearInterval(S.timer); S.timer = 0;
  clearOverlays(); ghost(false); card();
  for (const b of document.querySelectorAll('[data-shell-on]')) b.checked = false;
  globalThis.bimcraftShell = { drawn: [], keys: [], info: null, screen: () => [] };
}
/** The model, the links or the loads changed: draw again. Nothing left to draw (New, unloaded): the switch goes off. */
function tick() {
  if (!S.on) return;
  if ((S.host?.editor?.() || null) !== S.editor) { off(); return; }
  const now = S.sign?.() ?? '';
  if (now === S.seen) return;
  S.seen = now;
  if (!now) { off(); return; }
  redraw();
}
export function shellChanged() { tick(); }
export function pickShellRoom(key, id) {
  S.pick = S.pick && S.pick.key === key && S.pick.id === id ? null : { key, id };
  if (S.on) redraw();
  return !!S.pick;
}

// ---------------------------------------------------------------- pointing and clicking (in screen space, on the drawn triangles)
function project(v) {
  const V = v.camera.position.constructor, r = v.canvas.getBoundingClientRect();
  v.camera.updateMatrixWorld();
  return (p) => { const q = new V(p[0], p[1], p[2]).project(v.camera); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height, q.z]; };
}
function screenPoints() {   // tests: the middle of each drawn surface on the screen
  const v = S.host?.viewer?.();
  if (!v) return [];
  const P = project(v);
  return S.drawn.map((d) => { const t3 = d.tris.slice().sort((a, b) => triArea(b) - triArea(a))[0]; if (!t3) return null; const c = [0, 1, 2].map((k) => (t3[0][k] + t3[1][k] + t3[2][k]) / 3); const [x, y] = P(c); return { ...d, tris: undefined, lines: undefined, x, y }; }).filter(Boolean);
}
const triArea = ([a, b, c]) => { const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]); return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; };
function surfaceAt(x, y) {
  const v = S.host?.viewer?.();
  if (!v || !S.drawn.length) return null;
  const P = project(v);
  let best = null;
  for (const d of S.drawn) for (const t3 of d.tris) {
    const a = P(t3[0]), b = P(t3[1]), c = P(t3[2]);
    const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(den) < 1e-9) continue;
    const l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den, l3 = 1 - l1 - l2;
    if (l1 < 0 || l2 < 0 || l3 < 0) continue;
    const z = l1 * a[2] + l2 * b[2] + l3 * c[2];
    if (z > -1 && z < 1 && (!best || z < best.z)) best = { d, z };
  }
  return best?.d || null;
}
function hideHover() { S.hover?.remove(); S.hover = null; }
function showHover(d, ev) {
  if (!S.hover) { S.hover = el('div', { className: 'bc-scale-card', 'data-shell-hover': '', role: 'status', style: 'position:fixed;z-index:60;pointer-events:none;max-width:22rem;padding:.4rem .6rem;background:var(--sheet,#fff);color:var(--ink,#111);border:1px solid var(--line,#999);border-radius:4px;font-size:.85rem' }); document.body.append(S.hover); }
  S.hover.textContent = t('energy.shell.card', { room: d.name, what: t('energy.shell.kind.' + d.kind), beyond: d.beyond || t('energy.shell.beyond.' + d.exposure), area: fmtM2(d.area, getDisplayUnits()), facing: d.facing || '—', tilt: d.tilt === null ? '—' : d.tilt, u: d.u === null ? '—' : Math.round(d.u * 1000) / 1000 });
  S.hover.style.left = Math.min(ev.clientX + 14, innerWidth - 360) + 'px'; S.hover.style.top = ev.clientY + 14 + 'px';
}
function listen() {
  const cv = S.host?.viewer?.()?.canvas;
  if (!cv || S.listening === cv) return;
  S.listening = cv;
  let last = 0, down = null;
  cv.addEventListener('pointermove', (ev) => {
    if (!S.on) return;
    const now = performance.now(); if (now - last < 80 || ev.buttons) return; last = now;
    const d = surfaceAt(ev.clientX, ev.clientY);
    if (d) showHover(d, ev); else hideHover();
  });
  cv.addEventListener('pointerleave', hideHover);
  cv.addEventListener('pointerdown', (ev) => { down = [ev.clientX, ev.clientY]; });
  cv.addEventListener('pointerup', (ev) => {
    if (!S.on || ev.button !== 0 || !down || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 4) return;
    const d = surfaceAt(ev.clientX, ev.clientY);
    if (d) { hideHover(); S.onPick?.(d.group, d.room); }
  });
}
