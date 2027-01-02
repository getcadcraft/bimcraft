/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tempdims-ui.js — click-and-type dimensions on the plan (0.12.2 FX.729, FX.732; lane imtaar).
 *
 * Select one wall and its temporary dimensions appear: the distance to the nearest parallel wall on each side (and its length when the
 * plan's own length figures are switched off). A wall's length figure that the plan already shows is clickable too. Click a figure: a white
 * field opens on it, in the plan; type a length in the drawing's units, Enter sets it exactly (one undo step), Esc or a click elsewhere
 * leaves it. Nothing here edits by itself: each figure carries the call that does the work, so the numbers come from the same code as
 * the Properties fields (wall-square.js setLengthGrow / squareMove, model-grids.js gridSpacingMove), pins and locks refuse the same way.
 *
 * MW.1784: select one door or window and its distances along the wall appear (tempdims-elev.js alongWall, as in an elevation).
 *
 * Other modules add figures: registerTempDims(fn), fn(A) -> [{ id, a, b, off, text, value, apply(mm) }] (plan mm; `off` is how far from
 * a-b the line is drawn, along the left of a to b, in mm). The picked grid line does it (model-grids-ui.js).
 *
 * 0.13 MU.2: the drawing's second unit is written after each figure (`alt` says which); the field opens on the first unit alone.
 *
 * MW.276: elevations, sections and the 3D view have their own figures (tempdims-elev.js, drawn by tempdims-views-ui.js), typed in this
 * module's field (openAt). One switch per kind of view [data-tdim-switch] › Plan, Elevations and sections, 3D, kept in this browser.
 */
import { el } from './ui-util.js';
import { fmtLen, parseLen, lenWhy } from './model-units.js';
import { unitFmt } from './object-units.js';   // 0.13 MU.3: an element's own units
import { addAlt, altOf, withoutAlt, wordsIn } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
import { changeWallsBy, changeOpening } from './model-ops.js';
import { alongWall } from './tempdims-elev.js';
import { wallGeom } from './model-arcs.js';
import { openingType, openingTypeName } from './opening-types.js';
import { setLengthGrow, squareMove, lengthFrom, MEASURE_FROM } from './wall-square.js';

const providers = [];
/** Another module's temporary dimensions (see the header). */
export const registerTempDims = (fn) => { if (!providers.includes(fn)) providers.push(fn); };

/** MW.276: which kinds of view show the figures. All on until switched off. */
export const SWITCH_KEY = 'bimcraft.tdim', SWITCH_KINDS = ['plan', 'elev', 'd3'];
const switches = { plan: true, elev: true, d3: true }, switched = [];
try { const v = JSON.parse(globalThis.localStorage?.getItem(SWITCH_KEY) || '{}') || {}; for (const k of SWITCH_KINDS) if (typeof v[k] === 'boolean') switches[k] = v[k]; } catch (e) { /* none kept */ }
export const tempDimsShown = (kind) => switches[kind] !== false;
export const onTempDimsSwitch = (fn) => { switched.push(fn); };
export function setTempDimsShown(kind, on) {
  if (!SWITCH_KINDS.includes(kind)) return;
  switches[kind] = !!on;
  try { globalThis.localStorage?.setItem(SWITCH_KEY, JSON.stringify(switches)); } catch (e) { /* this visit only */ }
  for (const fn of switched) { try { fn(kind); } catch (e) { console.error(e); } }
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const unit = (v) => { const l = Math.hypot(v[0], v[1]); return l > 0 ? [v[0] / l, v[1] / l] : [1, 0]; };
const PARALLEL = Math.sin(1 * Math.PI / 180);

// the plan redraws often and the distances need the walls' joined outlines: worked out once per model snapshot and opening
const measured = new WeakMap();
function distancesOf(data, w, o) {
  let per = measured.get(data);
  if (!per) measured.set(data, per = new Map());
  if (!per.has(o.guid)) per.set(o.guid, alongWall(data, w, o));
  return per.get(o.guid);
}

/** MW.1784: the one picked door or window's distances along its wall, on the side the wall's own figures use. */
function openingItems(A) {
  if (A.S.tool !== 'select' || A.S.drag || !A.S.on || A.S.kind === 'rcp' || A.ask('elevationKey')) return [];
  const keys = A.selectedKeys(), data = A.S.data, pv = A.pv();
  if (keys.length !== 1 || !data || !pv) return [];
  const o = data.openings.find((x) => A.kb() + x.id === keys[0]);
  const w = o && A.wallsHere().find((x) => x.id === o.wall);
  if (!w) return [];
  const G = wallGeom(w), side = w.extSide === 'right' ? -1 : 1, px = pv.pxToMm(1);
  const at = (s) => G.at(s, side * w.t / 2);
  // a distance too short on screen to be drawn has no figure to click (Properties › From the start still reads it)
  return distancesOf(data, w, o).filter((d) => d.value >= 18 * px).map((d) => ({ id: d.id, a: at(d.s0), b: at(d.s1), off: side * 18 * px, text: fmtLen(d.value, A.units()), value: d.value, min: 0,
    apply: (mm) => {
      const offset = d.offset(mm);
      if (!d.fits(offset)) { A.host.status(A.t('model.err.nofit'), true); return; }
      A.commit(changeOpening(o.guid, { offset }), { label: o.name || openingTypeName(openingType(o.typeKey)), verb: A.t('model.verb.moved'), select: keys });
    } }));
}
registerTempDims(openingItems);

export function mountTempDims(modelUi) {
  let A = null;
  const R = { input: null, items: [] };
  const L = (mm) => fmtLen(mm, A.units());
  const dimAlt = () => altOf(null, A.S.data?.dimAlt, A.units());
  const t = (k, v) => A.t('tdim.' + k, v);
  const fromOf = () => (MEASURE_FROM.includes(A.S.wallFrom) ? A.S.wallFrom : 'center');

  /** The pinned / locked refusal comes from the operation itself (model layer): this only sends it. */
  const run = (op, key) => A.commit(op, { label: A.t('model.wall'), verb: A.t('model.verb.moved'), select: key ? [key] : undefined });

  /** The picked wall's temporary dimensions: the nearest parallel wall each side, and the length when the plan does not show it. */
  function wallItems() {
    if (!tempDimsShown('plan') || A.S.tool !== 'select' || A.S.drag || !A.S.on || A.S.kind === 'rcp' || A.ask('elevationKey')) return [];
    const w = A.gripWall?.();
    if (!w || w.bulge || !(w.len > 1)) return [];
    const all = A.wallsHere(), from = fromOf(), u = unit(sub(w.b, w.a)), n = [-u[1], u[0]], Lw = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const out = [], key = A.kb() + w.id, px = A.pv().pxToMm(1);
    if (!A.S.dims) {
      const side = w.extSide === 'right' ? -1 : 1, len = lengthFrom(all, w, from);
      out.push({ id: 'len', a: w.a, b: w.b, off: side * (w.t / 2 + 18 * px), text: unitFmt(w.ownUnits, A.units(), L)(len), units: w.ownUnits, value: len, min: 10, apply: (mm) => run(changeWallsBy(w.guid, (ws) => setLengthGrow(ws, w.guid, mm, from, 'start')), key) });
    }
    for (const s of [1, -1]) {
      let best = null;
      for (const x of all) {
        if (x.guid === w.guid || x.bulge || !(x.len > 1)) continue;
        const e = unit(sub(x.b, x.a));
        if (Math.abs(cross(u, e)) > PARALLEL) continue;
        const gap = s * dot(sub(x.a, w.a), n);
        if (gap <= 1) continue;
        const s0 = dot(sub(x.a, w.a), u), s1 = dot(sub(x.b, w.a), u), lo = Math.max(0, Math.min(s0, s1)), hi = Math.min(Lw, Math.max(s0, s1));
        if (hi - lo < 1) continue;
        if (!best || gap < best.gap) best = { x, gap, lo, hi };
      }
      if (!best) continue;
      const half = (w.t + best.x.t) / 2, value = from === 'inside' ? best.gap - half : from === 'outside' ? best.gap + half : best.gap;
      if (!(value > 0)) continue;
      const m = (best.lo + best.hi) / 2, start = [w.a[0] + u[0] * m + n[0] * s * (from === 'inside' ? w.t / 2 : from === 'outside' ? -w.t / 2 : 0), w.a[1] + u[1] * m + n[1] * s * (from === 'inside' ? w.t / 2 : from === 'outside' ? -w.t / 2 : 0)];
      const end = [start[0] + n[0] * s * value, start[1] + n[1] * s * value];
      const both = w.ownUnits === best.x.ownUnits ? w.ownUnits : undefined;   // MU.3: two walls, their units when the same
      out.push({ id: 'side' + s, a: start, b: end, off: 0, text: unitFmt(both, A.units(), L)(value), units: both, value, min: 1, apply: (mm) => run(changeWallsBy(w.guid, (ws) => squareMove(ws, w.guid, -s * (mm - value))), key) });
    }
    return addAlt(out, dimAlt());
  }
  /** The length figures the plan already draws (view.dims): the whole-wall one of each wall is clickable. */
  function shownItems() {
    const pv = A.pv();
    if (!tempDimsShown('plan') || !pv || A.S.tool !== 'select' || !A.S.on || A.S.kind === 'rcp' || A.ask('elevationKey')) return [];
    const out = [], all = A.wallsHere();
    for (const d of pv.scene?.dims || []) {
      if (!d.overall || !d.wall || d.offPx === undefined) continue;
      const w = all.find((x) => x.guid === d.wall);
      if (!w || w.bulge) continue;
      const value = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]), from = d.from || fromOf(), key = A.kb() + w.id;
      out.push({ id: 'shown:' + w.guid, a: d.a, b: d.b, off: d.offPx / pv.scale, text: d.text, alt: d.alt, units: d.units, value, min: 10, apply: (mm) => run(changeWallsBy(w.guid, (ws) => setLengthGrow(ws, w.guid, mm, from, 'start')), key), shown: true });
    }
    return out;
  }
  const extra = () => { const out = []; if (!tempDimsShown('plan')) return out; for (const fn of providers) { try { out.push(...(fn(A) || [])); } catch (e) { /* a provider that cannot answer shows nothing */ } } return addAlt(out, dimAlt()); };
  const items = () => { R.items = [...wallItems(), ...extra(), ...shownItems()]; return R.items; };

  /** Where the figure's text sits, in canvas pixels. */
  function labelAt(d) {
    const pv = A.pv(), len = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) || 1, nn = [-(d.b[1] - d.a[1]) / len, (d.b[0] - d.a[0]) / len];
    return pv.toScreen([(d.a[0] + d.b[0]) / 2 + nn[0] * d.off, (d.a[1] + d.b[1]) / 2 + nn[1] * d.off]);
  }
  const canvasRect = () => A.pv().canvas.getBoundingClientRect();
  /** A click on a figure: inside a band along its line (the text's length, 11 px each side), so a click on the wall beside it still picks the wall. */
  function hit(e) {
    if (!e || e.clientX === undefined || e.ctrlKey || e.metaKey || e.shiftKey) return null;
    const r = canvasRect(), pv = A.pv();
    let best = null;
    for (const d of items()) {
      const c = labelAt(d), a = pv.toScreen(d.a), b = pv.toScreen(d.b), len = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
      const dx = e.clientX - r.left - c.x, dy = e.clientY - r.top - c.y, along = Math.abs(dx * ux + dy * uy), across = Math.abs(-dx * uy + dy * ux);
      const words = wordsIn(d, (s) => s.length * 7.2 + 12, len);
      if (along <= words.length * 3.6 + 6 && across <= 11 && (!best || along + across < best.dist)) best = { d, dist: along + across, c };
    }
    return best;
  }

  function close() { const i = R.input; R.input = null; if (i) { i.dataset.done = '1'; i.remove(); } }
  function open(d) { const r = canvasRect(), c = labelAt(d); openAt(d, { x: r.left + c.x, y: r.top + c.y }); }
  /** The field on a figure at a screen point; `done` runs when it closes (Enter or Esc): the view takes the keys back. */
  function openAt(d, c, done = null) {
    close();
    const first = d.alt ? withoutAlt(d.text) : d.text;   // MU.2: what is typed is in this unit; the second one is not part of the value
    const input = el('input', { type: 'text', className: 'bc-input bc-num', value: first, 'data-tdim-input': d.id, 'aria-label': t('aria'), autocomplete: 'off', spellcheck: false });
    Object.assign(input.style, { position: 'fixed', zIndex: '60', width: '7.5rem', background: '#fff', color: '#111', border: '2px solid #1d4ed8', borderRadius: '3px', padding: '2px 6px', font: '600 13px system-ui, sans-serif', textAlign: 'center', boxShadow: '0 2px 8px rgba(0,0,0,.25)' });
    const W = 120, H = 28;
    input.style.left = Math.max(4, Math.min(window.innerWidth - W - 4, c.x - W / 2)) + 'px';
    input.style.top = Math.max(4, Math.min(window.innerHeight - H - 4, c.y - H / 2)) + 'px';
    const apply = () => {
      if (input.value === first) { close(); done?.(); return; }   // left as shown: the field holds a rounded figure, nothing moves
      const mm = parseLen(input.value, d.units || A.units());
      if (!Number.isFinite(mm)) { A.host.status(lenWhy(A.t), true); input.select(); return; }
      if (!(mm >= d.min)) { A.host.status(t('toosmall', { min: unitFmt(d.units, A.units(), L)(d.min) }), true); input.select(); return; }
      close();
      done?.();
      if (Math.abs(mm - d.value) < 0.05) return;   // the same figure: nothing to do
      d.apply(mm);
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); apply(); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); done?.(); A.drawOverlay(); }
    });
    input.addEventListener('blur', () => { if (!input.dataset.done) setTimeout(close, 0); });
    document.body.append(input);
    R.input = input;
    input.focus(); input.select();
    A.host.status(t((d.units || A.units()) === 'ftin' ? 'hint.inches' : 'hint'));   // FX.1169: in feet and inches a bare 1050 is 1050 inches (too tall for a wall): say so before the typing
  }

  // ---- MW.276: the switch, one button with three boxes (beside the plan's Dimensions button, and in the 3D view's toolbar) ----
  let menu = null;
  const closeMenu = () => { menu?.remove(); menu = null; document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', menuKey, true); };
  const outside = (e) => { if (menu && !menu.contains(e.target) && !e.target.closest?.('[data-tdim-switch]')) closeMenu(); };
  const menuKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); } };
  function openMenu(btn) {
    if (menu) { closeMenu(); return; }
    const box = (kind) => {
      const i = el('input', { type: 'checkbox', 'data-tdim-kind': kind });
      i.checked = tempDimsShown(kind);
      i.addEventListener('change', () => { close(); setTempDimsShown(kind, i.checked); A.drawOverlay(); });
      return el('label', { style: 'display:flex;gap:.5rem;align-items:center;margin:.15rem 0' }, i, el('span', {}, t('switch.' + kind)));   // i18n-ignore: CSS
    };
    menu = el('div', { 'data-tdim-menu': '', role: 'group', 'aria-label': t('switch') }, el('strong', {}, t('switch')), ...SWITCH_KINDS.map(box));
    Object.assign(menu.style, { position: 'fixed', zIndex: '70', background: 'var(--sheet-2, #fff)', color: 'var(--ink, #111)', border: '1px solid var(--line, #bbb)', borderRadius: '4px', padding: '.5rem .75rem', fontSize: '.8125rem', boxShadow: '0 4px 14px rgba(0,0,0,.22)', minWidth: '14rem' });
    document.body.append(menu);
    const b = btn.getBoundingClientRect(), m = menu.getBoundingClientRect();
    menu.style.left = Math.max(4, Math.min(window.innerWidth - m.width - 4, b.left)) + 'px';
    menu.style.top = (b.bottom + m.height + 4 > window.innerHeight ? Math.max(4, b.top - m.height - 4) : b.bottom + 4) + 'px';
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', menuKey, true);
  }
  function addSwitch() {
    const put = (after, cls) => {
      if (!after || after.parentElement.querySelector('[data-tdim-switch]')) return;
      const b = el('button', { type: 'button', className: cls, 'data-tdim-switch': '', title: t('switch'), 'aria-label': t('switch'), 'aria-haspopup': 'true' }, el('i', { className: 'bi bi-123', 'aria-hidden': 'true' }));
      b.addEventListener('click', () => openMenu(b));
      after.after(b);
    };
    const dims = A.root.querySelector('[data-model-dims]'), edges = A.root.querySelector('[data-toolbar] [data-toggle="edges"]');
    put(dims, dims?.className || 'bc-tool');
    put(edges, edges?.className || 'bc-tool');
  }

  A = modelUi.extend({
    overlay(o) { for (const d of wallItems().concat(extra())) o.dims.push({ a: d.a, b: d.b, off: d.off, text: d.text, alt: d.alt }); },
    selectClick(p, e) {
      if (!A.S.on || R.input) return false;
      const k = e && e.clientX !== undefined ? A.pv()?.hit(e.clientX, e.clientY) : null;
      if (typeof k === 'string' && k.startsWith('elevmark:')) return false;   // an elevation's mark opens its view (elev-edit-ui.js), even where a figure lies over it
      const h = hit(e);
      if (!h) return false;
      open(h.d);
      return true;
    },
    toolChanged() { close(); },
  });
  // for the tests: what is clickable now, with its place on screen
  addSwitch();
  if (typeof window !== 'undefined') window.bimcraftTempDims = { list: () => items().map((d) => { const c = labelAt(d), r = canvasRect(); return { id: d.id, text: d.text, value: d.value, x: r.left + c.x, y: r.top + c.y }; }), open: (id) => { const d = items().find((x) => x.id === id); if (d) open(d); return !!d; }, close };
  return { items, close, openAt, editing: () => !!R.input };
}
