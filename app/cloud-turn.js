/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cloud-turn.js — which way is up in a scan (0.14): a file written Y up (or lying on its side, or a little off level) is turned
 * before it is placed, so the plan is the real top view. Used by BimCraft's own point cloud bar (cloud-ui.js) and by the Point clouds
 * add-on's host (addons/pointcloud/host.js), so slices, snapping and Scan to BIM all see the same turned scan. The file is never changed.
 *
 *   turn = { up: 'z'|'y'|'-y'|'x'|'-x'|'-z', angle (degrees about the vertical, counter-clockwise from above), tiltX, tiltY (degrees) }
 *   normalizeTurn(t) → turn · isTurned(t) · turnKey(t) → string
 *   turnMatrix(t, min, max) → column-major 4 × 4, file coordinates → turned (Z up) coordinates, in the units of min / max.
 *       The up axis is swapped about the file's origin (the usual Y-up ↔ Z-up convention); the angle and the tilts then turn the scan
 *       about its own middle (min / max = the cloud's box), so it turns where it stands.
 *   loadTurn(name) / saveTurn(name, t)   remembered per file name (without its extension) in this browser
 *   turnControls({ t(key), onChange(turn) }) → { el, show(turn) }   the bar's controls (the only part that needs a page)
 */
export const UPS = ['z', 'y', '-y', 'x', '-x', '-z'];
export const NO_TURN = Object.freeze({ up: 'z', angle: 0, tiltX: 0, tiltY: 0 });
const KEY = 'cadcraft.cloudturn', KEEP = 40;
const wrap = (a) => { const v = ((Number(a) || 0) % 360 + 540) % 360 - 180; return Math.round((v === -180 ? 180 : v) * 100) / 100; };

export function normalizeTurn(t) {
  const tilt = (a) => Math.max(-45, Math.min(45, Math.round((Number(a) || 0) * 100) / 100));
  return { up: UPS.includes(t?.up) ? t.up : 'z', angle: wrap(t?.angle), tiltX: tilt(t?.tiltX), tiltY: tilt(t?.tiltY) };
}
export const isTurned = (t) => { const x = normalizeTurn(t); return x.up !== 'z' || !!x.angle || !!x.tiltX || !!x.tiltY; };
export const turnKey = (t) => { const x = normalizeTurn(t); return [x.up, x.angle, x.tiltX, x.tiltY].join(' '); };

// column-major 3 × 3 as rows of the result: R[row][col]
const mul3 = (a, b) => a.map((r) => [0, 1, 2].map((c) => r[0] * b[0][c] + r[1] * b[1][c] + r[2] * b[2][c]));
const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
// exact for quarter turns: no 6e-17 left in a matrix that carries state-plane numbers
const cs = (deg) => { const q = deg / 90; if (Number.isInteger(q)) { const k = ((q % 4) + 4) % 4; return [[1, 0, -1, 0][k], [0, 1, 0, -1][k]]; } const a = deg * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; };
const rx = (d) => { const [c, s] = cs(d); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
const ry = (d) => { const [c, s] = cs(d); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
const rz = (d) => { const [c, s] = cs(d); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
/** The file's up axis onto +Z. */
const UP = { z: I3, y: rx(90), '-y': rx(-90), x: ry(-90), '-x': ry(90), '-z': rx(180) };
const apply3 = (R, p) => [0, 1, 2].map((r) => R[r][0] * p[0] + R[r][1] * p[1] + R[r][2] * p[2]);

export function turnMatrix(turn, min = [0, 0, 0], max = [0, 0, 0]) {
  const t = normalizeTurn(turn), U = UP[t.up];
  const R = mul3(rz(t.angle), mul3(ry(t.tiltY), rx(t.tiltX)));
  const c = apply3(U, [0, 1, 2].map((k) => ((min[k] || 0) + (max[k] || 0)) / 2));   // the cloud's middle, up already swapped
  const d = apply3(R, c).map((v, k) => c[k] - v);
  const M = mul3(R, U);
  return [M[0][0], M[1][0], M[2][0], 0, M[0][1], M[1][1], M[2][1], 0, M[0][2], M[1][2], M[2][2], 0, d[0], d[1], d[2], 1];
}

const stem = (name) => String(name || '').replace(/\.(las|laz|e57|ply|obj|usdz|usdc|glb|pcd|ptx|pts|xyz)$/i, '').toLowerCase();
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
export function loadTurn(name) { return normalizeTurn(read()[stem(name)]); }
export function saveTurn(name, turn) {
  const all = read(), k = stem(name);
  delete all[k];
  if (isTurned(turn)) all[k] = normalizeTurn(turn);
  for (const old of Object.keys(all).slice(0, -KEEP)) delete all[old];
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* private window: this visit only */ }
}

export function turnControls({ t, onChange }) {
  const mk = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    n.append(...kids);
    return n;
  };
  let cur = { ...NO_TURN };
  const up = mk('select', { class: 'select-cc bc-select', 'data-cloud-up': '' });
  for (const u of UPS) up.append(mk('option', { value: u }, t('up.' + u.replace('-', 'neg-'))));   // the language keys cannot start a part with a hyphen
  const quarter = (d) => mk('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-cloud-turn': String(d), title: t(d > 0 ? 'ccw.title' : 'cw.title') }, t(d > 0 ? 'ccw' : 'cw'));
  const num = (key, field) => mk('label', {}, t(key), ' ', mk('input', { type: 'number', class: 'bc-input bc-num', step: '0.5', style: 'width:5.5em', ['data-cloud-' + field]: '' }), ' °');
  const angle = num('angle', 'angle'), tiltX = num('tiltx', 'tiltx'), tiltY = num('tilty', 'tilty');
  const reset = mk('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-cloud-turn-reset': '' }, t('reset'));
  const more = mk('details', { 'data-cloud-turn-more': '', style: 'display:inline-block' }, mk('summary', { class: 'btn-line btn-sm-cc' }, t('more')),
    mk('span', { style: 'display:inline-flex;flex-wrap:wrap;gap:.4rem;align-items:center;margin-top:.3rem' }, angle, tiltX, tiltY, reset));
  const el = mk('span', { class: 'bc-cloud-turn', 'data-cloud-orient': '', style: 'display:inline-flex;flex-wrap:wrap;gap:.4rem;align-items:center' },
    mk('label', {}, t('up'), ' ', up), quarter(90), quarter(-90), more);
  const show = (turn) => {
    cur = normalizeTurn(turn);
    up.value = cur.up;
    for (const [box, key] of [[angle, 'angle'], [tiltX, 'tiltX'], [tiltY, 'tiltY']]) box.querySelector('input').value = String(cur[key]);
  };
  const set = (part) => { show({ ...cur, ...part }); onChange({ ...cur }); };
  up.addEventListener('change', () => set({ up: up.value }));
  el.querySelectorAll('[data-cloud-turn]').forEach((b) => b.addEventListener('click', () => set({ angle: cur.angle + Number(b.getAttribute('data-cloud-turn')) })));
  for (const [box, key] of [[angle, 'angle'], [tiltX, 'tiltX'], [tiltY, 'tiltY']]) box.querySelector('input').addEventListener('change', (e) => set({ [key]: Number(String(e.target.value).replace(',', '.')) || 0 }));
  reset.addEventListener('click', () => set({ ...NO_TURN }));
  show(cur);
  return { el, show };
}
