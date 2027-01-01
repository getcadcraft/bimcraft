/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sweeps-ui.js — MW.374: the Profiles and Sweep panel, through model-ui.js extend(). Walls menu › Profiles and sweeps…
 *   Left: the project's profiles (our five starters and your own) and the Profile view, a small 2D editor: line, arc, rectangle, move,
 *   insertion point, snap, typed sizes. Right: Sweep a profile along a room (Round a room), picked walls (foot or top), a roof's eaves or
 *   verges, a floor's edge, or a path typed as points; stop at doors, offsets, flip, material; the sweeps already in the project.
 * Every change is ONE undo step (sweeps-model.js). A profile is kept by name in the file; a changed profile rebuilds every sweep that uses it.
 * The maths: profiles.js, sweeps.js. Test hook: window.bimcraftSweeps = { state, open, close, render }.
 */
import { el } from './ui-util.js';
import { fmtLen, parseLen, fmtArea } from './model-units.js';
import { ModelWriter } from './model-write.js';
import { readDerived } from './model-slabs.js';
import { readDrawnFloors } from './model-floors.js';
import { readModelLines, linePoints3, localOf } from './model-workplane.js';
import { cleanProfile, validateProfile, flattenLoop, profileText, profileFromText, profileFromLine, profileBounds, profileArea } from './profiles.js';
import { PRECAST_KINDS, precastFields, precastLoops, precastProfile } from './precast-shapes.js';   // MW.1081
import { allProfiles, readProfiles, saveProfilesOp, readSweeps, sweepRows, sweepRuns, addSweep, deleteSweep, trimsShown, setTrimsShown } from './sweeps-model.js';
import { planOutlines } from './sweeps.js';
import { addCove, changeCove, deleteCove, readCoves } from './coves.js';   // MW.878
import { DROP_MIN, KELVIN_MIN, KELVIN_MAX } from './coves-shape.js';
import { placeSofa, changeSofa, readSofas, sofaRows, sofaValues, sofaSize, MAX_SEATS, MODULE_KINDS } from './sofa.js';   // MW.878
import { removeFamilyElements } from './family-ops.js';
import { objectUnits, unitFmt, lenFor, unitKey } from './object-units.js';   // 0.13 MU.3: units per object

const CSS = `.bc-sw{position:fixed;top:64px;right:12px;width:min(1040px,96vw);max-height:calc(100vh - 90px);overflow:auto;z-index:60;background:var(--bs-body-bg,Canvas);color:var(--bs-body-color,CanvasText);border:1px solid var(--bs-border-color,#8886);border-radius:8px;box-shadow:0 8px 28px #0005;padding:10px 14px}
.bc-sw[hidden]{display:none}.bc-sw-head{display:flex;align-items:center;gap:8px}.bc-sw-head h2{font-size:1.05rem;margin:0;flex:1}
.bc-sw-cols{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:14px}@media(max-width:820px){.bc-sw-cols{grid-template-columns:1fr}}
.bc-sw h3{font-size:.92rem;margin:10px 0 4px}.bc-sw-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0}.bc-sw label{font-size:.82rem}
.bc-sw-svg{width:100%;height:290px;background:var(--bs-tertiary-bg,#8881);border:1px solid var(--bs-border-color,#8886);border-radius:6px;touch-action:none;cursor:crosshair}
.bc-sw-list{list-style:none;margin:0;padding:0;max-height:150px;overflow:auto;border:1px solid var(--bs-border-color,#8886);border-radius:6px}
.bc-sw-list li{padding:3px 8px;cursor:pointer;display:flex;gap:8px;justify-content:space-between}.bc-sw-list li[aria-selected=true]{background:var(--bs-primary-bg-subtle,#0d6efd33);font-weight:600}
.bc-sw-err{color:var(--bs-danger,#c00);margin:4px 0}.bc-sw-note{font-size:.8rem;opacity:.8;margin:4px 0}.bc-sw input[type=text],.bc-sw select,.bc-sw textarea{max-width:100%}
.bc-sw-lost{color:var(--bs-warning-text-emphasis,#a60)}`;

/** The sweeps as a schedule: length per profile and material; sweeps in other units are a line of their own, as in Walls by type (0.13 MU.3). Null when the project has none. */
export function sweepSchedule(w, { t, units, len }) {
  const own = objectUnits(w), rows = sweepRows(w, (id) => unitKey(own, units, id)), lenOf = lenFor(own, units, len);
  if (!rows.length) return null;
  const tot = rows.reduce((s, r) => s + r.length, 0), cnt = rows.reduce((s, r) => s + r.count, 0), ids = rows.flatMap((r) => r.ids);
  return { title: t('sweep.sch.title'), head: [t('sweep.profile'), t('sweep.material'), t('sweep.sch.count'), t('sweep.sch.length')], rows: rows.map((r) => [r.profile, r.material, String(r.count), lenOf(r.ids)(r.length)]),
    nums: rows.map((r) => [r.count, r.length]), ids: rows.map((r) => r.ids), total: [t('model.sch.count', { n: cnt }), '', String(cnt), lenOf(ids)(tot)], note: t('sweep.sch.note'), rule: 'sweeps' };
}

export function mountSweeps(modelUi) {
  let A = null, box = null, body = null;
  const R = { open: false, draft: null, orig: null, tool: 'line', loop: 0, sel: null, seg: null, snap: 5, view: null, err: '', note: '', rect: [], mode: 'room', where: 'foot', profileId: '', host: '', face: 'outside', stop: true, up: '', out: '', flip: false, material: '', path: '', closed: false, drag: null, first: null };
  const t = (k, v) => A.t(k, v);
  const SO = { shape: 'L', seats: '2', armL: true, armR: false, ottoman: false, edit: {} };   // MW.878: the sofa block's own state
  const CV = { mode: 'room', host: '', drop: '', strip: true, on: true, k: '3000', b: '80', edit: {} };   // MW.878: the cove block's own state
  const W = () => (A.ed() ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  const U = () => A.units();
  const len = (mm) => fmtLen(mm, U());
  const errText = (e) => (e?.key ? t(e.key, e.fill) : String(e?.message || e));
  const mkDraft = (p) => JSON.parse(JSON.stringify({ id: p.id, name: p.name, loops: p.loops, insert: p.insert, face: p.face || 'left', builtin: !!p.builtin }));
  const newId = (list) => { let n = list.length + 1, id; do { id = 'p-' + (n++) + '-' + Math.random().toString(36).slice(2, 6); } while (list.some((p) => p.id === id)); return id; };
  const fit = () => {
    const p = R.draft, pts = p.loops.flat().map((q) => [q.x, q.y]).concat([p.insert]);
    const x0 = Math.min(...pts.map((q) => q[0]), 0), x1 = Math.max(...pts.map((q) => q[0]), 20), y0 = Math.min(...pts.map((q) => q[1]), 0), y1 = Math.max(...pts.map((q) => q[1]), 20);
    const m = Math.max(x1 - x0, y1 - y0, 40) * 0.18;
    R.view = { x: x0 - m, y: y0 - m, w: x1 - x0 + 2 * m, h: y1 - y0 + 2 * m };
    const k = R.view.w / R.view.h, ar = 360 / 290;   // keep the picture's own proportion
    if (k < ar) { const w = R.view.h * ar; R.view.x -= (w - R.view.w) / 2; R.view.w = w; } else { const h = R.view.w / ar; R.view.y -= (h - R.view.h) / 2; R.view.h = h; }
  };
  const select = (p) => { R.draft = mkDraft(p); R.orig = JSON.stringify(R.draft); R.loop = 0; R.sel = null; R.seg = null; R.first = null; fit(); };
  const snapV = (v) => (R.snap > 0 ? Math.round(v / R.snap) * R.snap : Math.round(v * 100) / 100);
  const btn = (label, fn, attrs = {}) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: fn, ...attrs }, label);
  const field = (label, ctl) => el('label', { className: 'bc-sw-field' }, label + ' ', ctl);
  const input = (value, onChange, attrs = {}) => { const i = el('input', { type: 'text', className: 'bc-input', value: value ?? '', autocomplete: 'off', size: 8, ...attrs }); i.addEventListener('keydown', (e) => e.stopPropagation()); i.addEventListener('change', () => onChange(i.value)); return i; };
  const pick = (options, value, onChange, attrs = {}) => { const s = el('select', { className: 'bc-mb-select field-cc', ...attrs }, options.map(([v, text]) => el('option', { value: v }, text))); s.value = value; s.addEventListener('change', () => onChange(s.value)); return s; };

  // ---- the profile view
  function svgView() {
    const p = R.draft, V = R.view, NS = 'http://www.w3.org/2000/svg';
    const S = (tag, a = {}, kids = []) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); n.append(...kids); return n; };
    const svg = S('svg', { class: 'bc-sw-svg', 'data-sw-view': '', viewBox: `${V.x} ${-(V.y + V.h)} ${V.w} ${V.h}`, preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': t('sweep.view') });
    const px = V.w / 360, sw = 1.4 * px;
    // grid every 10 / 100 mm that is wide enough on screen
    const step = [1, 5, 10, 50, 100, 500].find((s) => s / px >= 12) || 500;
    for (let x = Math.ceil(V.x / step) * step; x < V.x + V.w; x += step) svg.append(S('line', { x1: x, x2: x, y1: -V.y, y2: -(V.y + V.h), stroke: x === 0 ? '#e55' : '#8884', 'stroke-width': x === 0 ? sw : sw * 0.5 }));
    for (let y = Math.ceil(V.y / step) * step; y < V.y + V.h; y += step) svg.append(S('line', { x1: V.x, x2: V.x + V.w, y1: -y, y2: -y, stroke: y === 0 ? '#5a5' : '#8884', 'stroke-width': y === 0 ? sw : sw * 0.5 }));
    p.loops.forEach((l, li) => {
      if (!l.length) return;
      const flat = flattenLoop(l);
      if (l.length >= 3) svg.append(S('polygon', { points: flat.map((q) => q[0] + ',' + -q[1]).join(' '), fill: li === 0 ? '#4a90d955' : 'none', stroke: li === R.loop ? '#06c' : '#68a', 'stroke-width': sw * 1.4 }));
      else svg.append(S('polyline', { points: flat.map((q) => q[0] + ',' + -q[1]).join(' '), fill: 'none', stroke: '#06c', 'stroke-width': sw * 1.4 }));
      l.forEach((q, i) => svg.append(S('circle', { cx: q.x, cy: -q.y, r: (R.sel && R.sel.loop === li && R.sel.i === i ? 5 : 3.2) * px, fill: R.sel && R.sel.loop === li && R.sel.i === i ? '#f80' : '#06c', 'data-sw-pt': li + ':' + i })));
      if (R.seg && R.seg.loop === li && l.length > 1 && l[R.seg.i]) { const a = l[R.seg.i], b = l[(R.seg.i + 1) % l.length]; svg.append(S('line', { x1: a.x, y1: -a.y, x2: b.x, y2: -b.y, stroke: '#f80', 'stroke-width': sw * 2.4, 'stroke-dasharray': `${4 * px} ${3 * px}` })); }
    });
    const ix = p.insert[0], iy = -p.insert[1], r = 7 * px;
    svg.append(S('path', { d: `M${ix - r} ${iy}H${ix + r}M${ix} ${iy - r}V${iy + r}`, stroke: '#d0d', 'stroke-width': sw * 1.6, fill: 'none', 'data-sw-insert': '' }), S('circle', { cx: ix, cy: iy, r: r * 0.55, fill: 'none', stroke: '#d0d', 'stroke-width': sw }));
    const at = (e) => { const b = svg.getBoundingClientRect(), k = Math.min(b.width / V.w, b.height / V.h), ox = b.left + (b.width - V.w * k) / 2, oy = b.top + (b.height - V.h * k) / 2; return [V.x + (e.clientX - ox) / k, -(-(V.y + V.h) + (e.clientY - oy) / k)]; };
    const near = (pt) => { let best = null; p.loops.forEach((l, li) => l.forEach((q, i) => { const d = Math.hypot(q.x - pt[0], q.y - pt[1]); if (d <= 9 * px && (!best || d < best.d)) best = { loop: li, i, d }; })); return best; };
    const nearSeg = (pt) => { let best = null; p.loops.forEach((l, li) => l.forEach((a, i) => { const b = l[(i + 1) % l.length]; const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy; if (!L2) return; const tt = Math.max(0, Math.min(1, ((pt[0] - a.x) * dx + (pt[1] - a.y) * dy) / L2)); const d = Math.hypot(a.x + dx * tt - pt[0], a.y + dy * tt - pt[1]); if (d <= 9 * px && (!best || d < best.d)) best = { loop: li, i, d }; })); return best; };
    svg.addEventListener('pointerdown', (e) => {
      const raw = at(e), pt = [snapV(raw[0]), snapV(raw[1])];
      R.err = '';
      if (R.tool === 'line') { const l = p.loops[R.loop] || (p.loops[R.loop] = []); l.push({ x: pt[0], y: pt[1] }); R.sel = { loop: R.loop, i: l.length - 1 }; }
      else if (R.tool === 'rect') { if (!R.first) R.first = pt; else { const a = R.first; R.first = null; if (a[0] !== pt[0] && a[1] !== pt[1]) p.loops[R.loop] = [{ x: Math.min(a[0], pt[0]), y: Math.min(a[1], pt[1]) }, { x: Math.max(a[0], pt[0]), y: Math.min(a[1], pt[1]) }, { x: Math.max(a[0], pt[0]), y: Math.max(a[1], pt[1]) }, { x: Math.min(a[0], pt[0]), y: Math.max(a[1], pt[1]) }]; } }
      else if (R.tool === 'move') { const n = near(raw); R.sel = n ? { loop: n.loop, i: n.i } : null; if (n) { R.loop = n.loop; R.drag = true; svg.setPointerCapture?.(e.pointerId); } }
      else if (R.tool === 'arc') { const n = nearSeg(raw); R.seg = n ? { loop: n.loop, i: n.i } : null; if (n) R.loop = n.loop; }
      else if (R.tool === 'insert') { const n = near(raw); p.insert = n ? [p.loops[n.loop][n.i].x, p.loops[n.loop][n.i].y] : pt; }
      render();
    });
    svg.addEventListener('pointermove', (e) => {
      if (!R.drag || !R.sel) return;
      const raw = at(e), q = p.loops[R.sel.loop][R.sel.i];
      q.x = snapV(raw[0]); q.y = snapV(raw[1]);
      const keep = body.querySelector('[data-sw-view]'); if (keep) keep.replaceWith(svgView());
    });
    const up = () => { if (R.drag) { R.drag = false; render(); } };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    return svg;
  }

  function profileSide(D) {
    const p = R.draft, own = D.profiles, out = [];
    out.push(el('h3', {}, t('sweep.profiles')));
    out.push(el('ul', { className: 'bc-sw-list', role: 'listbox', 'aria-label': t('sweep.profiles'), 'data-sw-profiles': '' }, D.profiles.map((q) => el('li', { role: 'option', 'aria-selected': String(p.id === q.id), 'data-sw-profile': q.id, onClick: () => { select(q); R.err = ''; R.note = ''; render(); } },
      el('span', {}, q.name), el('span', { className: 'bc-sw-note' }, q.builtin ? t('sweep.starter') : '')))));
    out.push(el('div', { className: 'bc-sw-row' },
      btn(t('sweep.new'), () => { const q = { id: newId(own), name: t('sweep.newname'), loops: [[]], insert: [0, 0], face: 'left' }; R.draft = mkDraft(q); R.orig = ''; R.loop = 0; R.sel = null; R.seg = null; R.first = null; R.tool = 'line'; R.view = { x: -25, y: -15, w: 161, h: 130 }; R.err = ''; render(); }, { 'data-sw-new': '' }),
      btn(t('sweep.copy'), () => { R.draft = mkDraft({ ...p, id: newId(own), name: p.name + ' ' + t('sweep.copysuffix'), builtin: false }); R.orig = ''; R.sel = null; R.seg = null; render(); }, { 'data-sw-copy': '' }),
      btn(t('sweep.delete'), () => deleteProfile(D), { 'data-sw-delprofile': '' }),
      btn(t('sweep.tofile'), () => toFile(D), { 'data-sw-tofile': '' }),
      btn(t('sweep.fromfile'), () => fromFile(), { 'data-sw-fromfile': '' }),
      D.lines.some((l) => l.closed) ? pick(D.lines.filter((l) => l.closed).map((l) => [l.guid, t('sweep.lineof', { n: D.lines.indexOf(l) + 1 })]), R.line && D.lines.some((l) => l.guid === R.line && l.closed) ? R.line : D.lines.find((l) => l.closed).guid, (v) => { R.line = v; }, { 'data-sw-line': '', 'aria-label': t('sweep.fromline') }) : null,
      btn(t('sweep.fromline'), () => fromLine(D), { 'data-sw-fromline': '', title: t('sweep.fromline.title') }),
      btn(t('sweep.precast'), () => { R.pc = R.pc ? null : precastOpen('doubletee'); R.err = ''; render(); }, { 'data-sw-precast-open': '', title: t('sweep.precast.title') })));
    if (R.pc) out.push(precastBlock(D));
    out.push(el('h3', {}, t('sweep.view')));
    out.push(el('div', { className: 'bc-sw-row' },
      field(t('sweep.name'), input(p.name, (v) => { p.name = v; }, { 'data-sw-name': '', size: 18 })),
      pick([['line', t('sweep.tool.line')], ['rect', t('sweep.tool.rect')], ['arc', t('sweep.tool.arc')], ['move', t('sweep.tool.move')], ['insert', t('sweep.tool.insert')]], R.tool, (v) => { R.tool = v; R.first = null; render(); }, { 'data-sw-tool': '', 'aria-label': t('sweep.tool') }),
      pick([['0', t('sweep.snap.off')], ['1', len(1)], ['5', len(5)], ['10', len(10)]], String(R.snap), (v) => { R.snap = Number(v); render(); }, { 'data-sw-snap': '', 'aria-label': t('sweep.snap') })));
    out.push(svgView());
    const l = p.loops[R.loop] || [];
    const sel = R.sel && p.loops[R.sel.loop]?.[R.sel.i];
    const num = (label, v, set, attr) => field(label, input(len(v), (txt) => { const mm = parseLen(txt, U()); if (Number.isFinite(mm)) { set(Math.round(mm * 1000) / 1000); R.err = ''; } else R.err = t('sweep.err.number'); render(); }, { [attr]: '', size: 7 }));
    out.push(el('div', { className: 'bc-sw-row' },
      sel ? num('X', sel.x, (v) => { sel.x = v; }, 'data-sw-x') : null, sel ? num('Y', sel.y, (v) => { sel.y = v; }, 'data-sw-y') : null,
      sel ? btn(t('sweep.delpoint'), () => { p.loops[R.sel.loop].splice(R.sel.i, 1); R.sel = null; R.seg = null; render(); }, { 'data-sw-delpoint': '' }) : null,
      R.seg && p.loops[R.seg.loop]?.[R.seg.i] ? field(t('sweep.arc'), input(String(Math.round(4 * Math.atan(p.loops[R.seg.loop][R.seg.i].bulge || 0) * 180 / Math.PI * 100) / 100), (txt) => {
        const deg = Number(String(txt).replace(',', '.')), q = p.loops[R.seg.loop][R.seg.i];
        if (!Number.isFinite(deg)) R.err = t('sweep.err.number');
        else { R.err = ''; const d = Math.max(-359, Math.min(359, deg)); if (Math.abs(d) < 0.01) delete q.bulge; else q.bulge = Math.tan(d * Math.PI / 720); }
        render();
      }, { 'data-sw-arc': '', size: 6 })) : null));
    out.push(el('div', { className: 'bc-sw-row' },
      field(t('sweep.rectw'), input('', () => {}, { 'data-sw-rw': '', size: 6 })), field(t('sweep.recth'), input('', () => {}, { 'data-sw-rh': '', size: 6 })),
      btn(t('sweep.rectmake'), () => { const w0 = parseLen(body.querySelector('[data-sw-rw]').value, U()), h0 = parseLen(body.querySelector('[data-sw-rh]').value, U()); if (!(w0 > 0 && h0 > 0)) { R.err = t('sweep.err.number'); render(); return; } p.loops[R.loop] = [{ x: 0, y: 0 }, { x: w0, y: 0 }, { x: w0, y: h0 }, { x: 0, y: h0 }]; R.err = ''; fit(); render(); }, { 'data-sw-rectmake': '' }),
      btn(t('sweep.newhole'), () => { p.loops.push([]); R.loop = p.loops.length - 1; R.tool = 'line'; render(); }, { 'data-sw-newhole': '' }),
      btn(t('sweep.clearloop'), () => { if (R.loop === 0) p.loops[0] = []; else p.loops.splice(R.loop, 1); R.loop = 0; R.sel = null; R.seg = null; render(); }, { 'data-sw-clearloop': '' }),
      btn(t('sweep.fit'), () => { fit(); render(); })));
    out.push(el('p', { className: 'bc-sw-note' }, t('sweep.view.help', { n: l.length, x: len(p.insert[0]), y: len(p.insert[1]) })));
    const dirty = JSON.stringify(R.draft) !== R.orig;
    out.push(el('div', { className: 'bc-sw-row' }, btn(t('sweep.save'), () => saveProfile(D), { 'data-sw-saveprofile': '' }), dirty ? el('span', { className: 'bc-sw-note' }, t('sweep.unsaved')) : null));
    out.push(el('p', { className: 'bc-sw-note' }, t('sweep.save.note')));
    return out;
  }

  // ---- MW.1081: Precast shape… (sizes typed, a ready profile added in one undo step)
  const pcDims = (p) => { const b = profileBounds(p); return { w: Math.round(b.x1 - b.x0), d: Math.round(b.y1 - b.y0) }; };
  function precastOpen(kind, keep) {
    const text = {}, exact = {};   // exact: a start value kept as it is until the person types over it (a feet-and-inches box would round it)
    for (const f of precastFields(kind)) { text[f.id] = f.id === 'cores' ? String(f.start) : len(f.start); exact[f.id] = f.start; }
    return { kind, text, exact, name: '', named: false, ...(keep || {}) };
  }
  function precastRead() {
    const C = R.pc, sizes = {}; let bad = false;
    for (const f of precastFields(C.kind)) { const v = C.exact[f.id] !== undefined ? C.exact[f.id] : f.id === 'cores' ? Number(C.text[f.id]) : parseLen(C.text[f.id], U()); if (Number.isFinite(v)) sizes[f.id] = Math.round(v * 1000) / 1000; else { sizes[f.id] = NaN; bad = true; } }
    const p = precastProfile(C.kind, sizes, 'x');
    let why = '';
    if (!p) { why = precastLoops(C.kind, sizes).errors[0] || 'range'; }
    return { sizes, p, why: bad && !p ? 'range' : why };
  }
  function precastBlock(D) {
    const C = R.pc, r = precastRead(), NS = 'http://www.w3.org/2000/svg';
    const dims = r.p ? pcDims(r.p) : null;
    if (!C.named) C.name = dims ? t('sweep.precast.name', { kind: t('sweep.precast.k.' + C.kind), w: dims.w, d: dims.d }) : '';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'bc-sw-svg'); svg.setAttribute('data-sw-precast-view', ''); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', t('sweep.precast.head'));
    if (r.p) {
      const b = profileBounds(r.p), m = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.06;
      svg.setAttribute('viewBox', `${b.x0 - m} ${-(b.y1 + m)} ${b.x1 - b.x0 + 2 * m} ${b.y1 - b.y0 + 2 * m}`); svg.setAttribute('preserveAspectRatio', 'xMidYMid meet'); svg.style.height = '120px';
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', r.p.loops.map((l) => 'M' + flattenLoop(l).map((q) => q[0] + ' ' + -q[1]).join('L') + 'Z').join(''));
      path.setAttribute('fill-rule', 'evenodd'); path.setAttribute('fill', '#4a90d9aa'); path.setAttribute('stroke', '#06c'); path.setAttribute('vector-effect', 'non-scaling-stroke'); path.setAttribute('stroke-width', '1.5');
      svg.append(path);
    }
    const fields = precastFields(C.kind).map((f) => field(t('sweep.precast.f.' + f.id), input(C.text[f.id], (v) => { C.text[f.id] = v; delete C.exact[f.id]; render(); }, { 'data-sw-pc-f': f.id, size: 7 })));
    const ok = !!r.p && !!C.name.trim();
    return el('div', { className: 'bc-sw-pc', 'data-sw-precast': '' },
      el('h3', {}, t('sweep.precast.head')),
      el('div', { className: 'bc-sw-row' }, field(t('sweep.precast.kind'), pick(PRECAST_KINDS.map((k) => [k, t('sweep.precast.k.' + k)]), C.kind, (v) => { R.pc = precastOpen(v, { named: C.named, name: C.name }); render(); }, { 'data-sw-pc-kind': '' }))),
      el('div', { className: 'bc-sw-row' }, ...fields),
      svg,
      el('p', { className: 'bc-sw-note', 'data-sw-pc-area': '' }, r.p ? t('sweep.precast.area', { area: fmtArea(profileArea(cleanProfile(r.p)), U()) }) : t('sweep.precast.err.' + (r.why || 'range'))),
      el('div', { className: 'bc-sw-row' },
        field(t('sweep.name'), input(C.name, (v) => { C.name = v; C.named = true; render(); }, { 'data-sw-pc-name': '', size: 22 })),
        btn(t('sweep.precast.add'), () => precastAdd(D), { 'data-sw-pc-add': '', ...(ok ? {} : { disabled: true }) }),
        btn(t('sweep.precast.cancel'), () => { R.pc = null; render(); }, { 'data-sw-pc-cancel': '' })),
      el('p', { className: 'bc-sw-note' }, t('sweep.precast.note')));
  }
  function precastAdd(D) {
    const r = precastRead();
    if (!r.p || !R.pc.name.trim()) return;
    const have = readProfiles(D.w), q = cleanProfile({ ...r.p, name: R.pc.name.trim(), id: newId(have.concat(D.profiles)) });
    const v = validateProfile(q);
    if (!v.ok) { R.err = t('sweep.err.' + v.errors[0], { name: q.name }); render(); return; }
    R.draft = mkDraft(q); R.orig = JSON.stringify(R.draft); R.loop = 0; R.sel = null; R.seg = null; R.first = null; fit();
    R.pc = null;
    run(saveProfilesOp(have.concat([q])), t('sweep.precast'), t('sweep.precast.done', { name: q.name }));
  }

  // ---- profile actions
  function run(op, label, okNote) {
    R.err = ''; R.note = '';
    let failed = false;
    A.commit(op, { label, verb: t('model.verb.changed'), onError: (e) => { failed = true; R.err = errText(e); render(); } });
    if (!failed) R.note = okNote || '';
    setTimeout(render, 0);
  }
  function saveProfile(D) {
    const p = cleanProfile({ ...R.draft, loops: R.draft.loops.filter((l) => l.length) });
    const v = validateProfile(p);
    if (!v.ok) { R.err = t('sweep.err.' + v.errors[0], { name: p.name }); render(); return; }
    const list = readProfiles(D.w).filter((q) => q.id !== p.id).concat([p]);
    R.draft = mkDraft(p); R.orig = JSON.stringify(R.draft);
    run(saveProfilesOp(list), t('sweep.save'), t('sweep.saved', { name: p.name }));
  }
  function deleteProfile(D) {
    const p = R.draft;
    if (D.profiles.find((q) => q.id === p.id)?.builtin) { R.err = t('sweep.err.starter'); render(); return; }
    const list = readProfiles(D.w).filter((q) => q.id !== p.id);
    if (list.length === readProfiles(D.w).length) { select(D.profiles[0]); render(); return; }
    run(saveProfilesOp(list), t('sweep.delete'), t('sweep.deleted', { name: p.name }));
    if (!R.err) setTimeout(() => { const w = W(); if (w && !readProfiles(w).some((q) => q.id === p.id)) { select(allProfiles(w)[0]); render(); } }, 50);
  }
  function toFile(D) {
    const mine = readProfiles(D.w);
    const text = profileText(mine.length ? mine : [cleanProfile(R.draft)]);
    const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: 'profiles.cadcraft-profiles.json' });
    document.body.append(a); a.click(); a.remove();
    R.note = t('sweep.filewritten'); render();
  }
  function fromFile() {
    const f = el('input', { type: 'file', accept: '.json,application/json' });
    f.addEventListener('change', async () => {
      const file = f.files?.[0]; if (!file) return;
      const r = profileFromText(await file.text());
      if (!r.profiles.length) { R.err = t('sweep.err.file'); render(); return; }
      const D = read(), have = readProfiles(D.w), list = have.slice();
      for (const p of r.profiles) { const q = { ...p }; if (list.some((x) => x.id === q.id) || D.profiles.some((x) => x.id === q.id && x.builtin)) q.id = newId(list.concat(D.profiles)); list.push(q); }
      run(saveProfilesOp(list), t('sweep.fromfile'), t('sweep.loaded', { n: r.profiles.length }));
    });
    f.click();
  }
  function fromLine(D) {
    const l = D.lines.find((x) => x.guid === (R.line || '') && x.closed) || D.lines.find((x) => x.closed);
    if (!l) { R.err = t('sweep.err.noline'); render(); return; }
    const q = profileFromLine(l.pts, t('sweep.newname'));
    if (!q || !validateProfile({ ...q, name: 'x' }).ok) { R.err = t('sweep.err.cross', { name: '' }); render(); return; }
    q.id = newId(D.profiles);
    R.draft = mkDraft(q); R.orig = ''; R.loop = 0; R.sel = null; fit(); R.err = ''; R.note = t('sweep.fromline.done'); render();
  }

  // ---- the sweep side
  function read() {
    const w = W();
    if (!w) return null;
    const D = readDerived(w);
    let lines = []; try { lines = readModelLines(w); } catch (e) { lines = []; }
    return { w, profiles: allProfiles(w), spaces: D.spaces, roofs: D.roofs, floors: readDrawnFloors(w), sweeps: readSweeps(w), levels: A.S.data?.levels || [], lines };
  }
  const hostChoices = (D) => {
    const lv = (id) => D.levels.find((l) => l.id === id)?.name || '';
    if (R.mode === 'room') return D.spaces.map((s) => [s.guid, ((s.number ? s.number + ' ' : '') + (s.name || '')).trim() + (lv(s.storey) ? ' · ' + lv(s.storey) : '')]);
    if (R.mode === 'roof') return D.roofs.map((r, i) => [r.guid, t('sweep.roofn', { n: i + 1 }) + (lv(r.storey) ? ' · ' + lv(r.storey) : '')]);
    if (R.mode === 'floor') return D.floors.map((f, i) => [f.guid, t('sweep.floorn', { n: i + 1 }) + (lv(f.storey) ? ' · ' + lv(f.storey) : '')]);
    return [];
  };
  const parsePath = () => String(R.path || '').split(/[;\n]+/).map((s) => s.trim()).filter(Boolean).map((s) => s.split(/\s*,\s*|\s+/).map((v) => parseLen(v, U())));
  function doSweep(D) {
    R.err = ''; R.note = '';
    const profile = D.profiles.find((p) => p.id === (R.profileId || D.profiles[0]?.id));
    if (!profile) { R.err = t('sweep.err.few'); render(); return; }
    const lvGuid = D.levels.find((l) => l.id === A.S.level)?.guid;
    const spec = { mode: R.mode, where: R.where, profile, stop: R.stop, up: R.up === '' ? 0 : parseLen(R.up, U()), out: R.out === '' ? 0 : parseLen(R.out, U()), flip: R.flip, material: R.material };
    if (!Number.isFinite(spec.up) || !Number.isFinite(spec.out)) { R.err = t('sweep.err.number'); render(); return; }
    if (R.mode === 'walls') {
      const picked = new Set(modelUi.wallsPicked?.() || []), walls = A.wallsHere().filter((w) => picked.has(w.guid));
      if (!walls.length) { R.err = t('sweep.err.nowalls'); render(); return; }
      spec.hosts = walls.map((w) => ({ guid: w.guid, side: (R.face === 'left' ? 'L' : R.face === 'right' ? 'R' : (R.face === 'outside') === (w.extSide !== 'right') ? 'L' : 'R') }));
    } else if (R.mode === 'path') {
      const ml = R.pathLine ? D.lines.find((l) => l.guid === R.pathLine) : null;
      let pts = parsePath();
      if (ml) { const Lc = localOf(D.w, ml.storey); pts = linePoints3(ml).map((p) => Lc.P(p)); spec.closed = !!ml.closed; spec.storey = D.levels.find((l) => l.id === ml.storey)?.guid; }
      if (pts.length < 2 || pts.some((q) => q.length < 2 || q.some((v) => !Number.isFinite(v)))) { R.err = t('sweep.err.path'); render(); return; }
      spec.points = pts; spec.closed = ml ? !!ml.closed : R.closed; spec.storey = spec.storey || lvGuid;
    } else {
      spec.host = R.host || hostChoices(D)[0]?.[0] || '';
      if (!spec.host) { R.err = t('sweep.err.nohost'); render(); return; }
    }
    run(addSweep(spec), t('sweep.tool'), t('sweep.done', { name: profile.name }));
  }
  // ---- MW.878: a ceiling cove with a light strip, in one step
  function doCove(D) {
    R.err = ''; R.note = '';
    const drop = CV.drop === '' ? 250 : parseLen(CV.drop, U()), k = Number(CV.k), b = Number(CV.b);   // untouched: the 250 mm shown in the person's own units
    if (!Number.isFinite(drop) || drop < DROP_MIN) { R.err = t('cove.err.drop', { min: DROP_MIN }); render(); return; }
    if (!Number.isFinite(k) || !Number.isFinite(b)) { R.err = t('sweep.err.number'); render(); return; }
    const spec = { mode: CV.mode, drop, strip: CV.strip ? { on: CV.on, kelvin: k, brightness: b } : false };
    if (CV.mode === 'walls') {
      const picked = new Set(modelUi.wallsPicked?.() || []), walls = A.wallsHere().filter((w) => picked.has(w.guid));
      if (!walls.length) { R.err = t('sweep.err.nowalls'); render(); return; }
      spec.hosts = walls.map((w) => ({ guid: w.guid, side: w.extSide === 'right' ? 'L' : 'R' }));   // the inside face, as the sweep panel's Inside
    } else {
      const rooms = D.spaces.map((s) => s.guid);
      spec.host = CV.host && rooms.includes(CV.host) ? CV.host : rooms[0] || '';
      if (!spec.host) { R.err = t('sweep.err.nohost'); render(); return; }
    }
    run(addCove(spec), t('cove.title'), '');
    setTimeout(() => { try { const c = readCoves(W()).slice(-1)[0]; if (c && !R.err) { R.note = t('cove.made', { len: len(c.length) }); render(); } } catch (e) { /* none */ } }, 30);
  }
  function coveBlock(D) {
    const lv = (id) => D.levels.find((l) => l.id === id)?.name || '';
    const rooms = D.spaces.map((s) => [s.guid, ((s.number ? s.number + ' ' : '') + (s.name || '')).trim() + (lv(s.storey) ? ' · ' + lv(s.storey) : '')]);
    const out = [el('h3', { 'data-cv-title': '' }, t('cove.title'))];
    out.push(el('div', { className: 'bc-sw-row' },
      pick([['room', t('cove.room')], ['walls', t('cove.walls')]], CV.mode, (v) => { CV.mode = v; render(); }, { 'data-cv-mode': '' }),
      CV.mode === 'room' && rooms.length ? pick(rooms, CV.host && rooms.some((x) => x[0] === CV.host) ? CV.host : rooms[0][0], (v) => { CV.host = v; }, { 'data-cv-host': '' }) : null,
      CV.mode === 'walls' ? el('span', { className: 'bc-sw-note', 'data-cv-picked': '' }, t('sweep.picked', { n: (modelUi.wallsPicked?.() || []).length })) : null,
      field(t('cove.drop'), input(CV.drop === '' ? len(250) : CV.drop, (v) => { CV.drop = v; }, { 'data-cv-drop': '', size: 9 }))));
    out.push(el('div', { className: 'bc-sw-row' },
      el('label', {}, el('input', { type: 'checkbox', checked: CV.strip, 'data-cv-strip': '', onChange: (e) => { CV.strip = e.target.checked; render(); } }), ' ' + t('cove.strip')),
      CV.strip ? el('label', {}, el('input', { type: 'checkbox', checked: CV.on, 'data-cv-on': '', onChange: (e) => { CV.on = e.target.checked; } }), ' ' + t('cove.on')) : null,
      CV.strip ? field(t('cove.kelvin'), input(CV.k, (v) => { CV.k = v; }, { 'data-cv-kelvin': '', size: 6, title: KELVIN_MIN + ' – ' + KELVIN_MAX })) : null,
      CV.strip ? field(t('cove.brightness'), input(CV.b, (v) => { CV.b = v; }, { 'data-cv-brightness': '', size: 5 })) : null,
      btn(t('cove.make'), () => doCove(D), { 'data-cv-make': '', className: 'btn-cc btn-sm-cc' })));
    out.push(el('p', { className: 'bc-sw-note' }, t('cove.note')));
    out.push(el('h4', {}, t('cove.in')));
    const list = readCoves(D.w), own = objectUnits(D.w).byGuid;
    if (!list.length) out.push(el('p', { className: 'bc-sw-note' }, t('cove.none')));
    else out.push(el('ul', { className: 'bc-sw-list', 'data-cv-list': '' }, list.map((c) => {
      const E = CV.edit[c.group] ||= {};
      const s = c.strip?.strip, units = own.get(c.cove.guid) || U(), F = unitFmt(units, U(), len), FS = unitFmt(own.get(c.strip?.guid), U(), len);   // MU.3: a cove reads, and is typed, in its units
      return el('li', { 'data-cv-item': c.group },
        el('span', {}, t('cove.item', { drop: F(c.drop) }) + ' · ' + F(c.length) + (c.state === 'lost' ? ' · ' + t('sweep.lost') : '') + ' · ' + (s ? t('cove.strip.item', { len: FS(c.stripLength), k: s.kelvin, b: s.brightness }) + (s.on ? '' : ' · off') : t('cove.nostrip'))),
        el('span', {},
          input(E.drop ?? F(c.drop), (v) => { E.drop = v; }, { 'data-cv-edrop': c.group, size: 7, 'aria-label': t('cove.drop') }), ' ',
          s ? input(E.k ?? s.kelvin, (v) => { E.k = v; }, { 'data-cv-ekelvin': c.group, size: 5, 'aria-label': t('cove.kelvin') }) : null, ' ',
          s ? input(E.b ?? s.brightness, (v) => { E.b = v; }, { 'data-cv-ebrightness': c.group, size: 4, 'aria-label': t('cove.brightness') }) : null, ' ',
          s ? el('label', {}, el('input', { type: 'checkbox', checked: E.on ?? s.on, 'data-cv-eon': c.group, onChange: (e) => { E.on = e.target.checked; } }), ' ' + t('cove.on')) : null, ' ',
          btn(t('cove.apply'), () => {
            const drop = E.drop !== undefined ? parseLen(E.drop, units) : undefined, ch = {};
            if (drop !== undefined) ch.drop = drop;
            if (s) ch.strip = { on: E.on ?? s.on, kelvin: Number(E.k ?? s.kelvin), brightness: Number(E.b ?? s.brightness) };
            delete CV.edit[c.group];
            run(changeCove(c.group, ch), t('cove.title'), t('cove.applied'));
          }, { 'data-cv-apply': c.group }), ' ',
          btn(t('sweep.remove'), () => run(deleteCove(c.group), t('sweep.remove'), t('sweep.removed')), { 'data-cv-remove': c.group })));
    })));
    return out;
  }
  // ---- MW.878: a sofa made of modules (sofa.js), one placed family
  function sofaSpec(o) { return { shape: o.shape, seats: Number(o.seats), armL: o.armL, armR: o.armR, ottoman: o.ottoman }; }
  function doSofa(D) {
    R.err = ''; R.note = '';
    const sp = D.spaces.find((x) => x.guid === CV.host) || D.spaces[0];
    const lv = sp ? D.levels.find((l) => l.id === sp.storey) : D.levels.find((l) => l.id === A.S.level);
    if (!lv) { R.err = t('sweep.err.nohost'); render(); return; }
    const spec = sofaSpec(SO), seed = sp?.seed || [0, 0];
    let d = 0;
    try { d = sofaSizeOf(spec).d; } catch (e) { R.err = errText(e); render(); return; }
    run(placeSofa({ ...spec, storey: lv.guid, x: seed[0], y: seed[1] - d / 2 }), t('sofa.title'), t('sofa.placed'));
  }
  const sofaSizeOf = (spec) => sofaSize(sofaValues(spec));
  function sofaBlock(D) {
    const out = [el('h3', { 'data-so-title': '' }, t('sofa.title'))];
    out.push(el('div', { className: 'bc-sw-row' },
      pick([['row', t('sofa.shape.row')], ['L', t('sofa.shape.L')]], SO.shape, (v) => { SO.shape = v; }, { 'data-so-shape': '', 'aria-label': t('sofa.shape') }),
      field(t('sofa.seats'), input(SO.seats, (v) => { SO.seats = v; }, { 'data-so-seats': '', size: 3, title: '1 – ' + MAX_SEATS })),
      el('label', {}, el('input', { type: 'checkbox', checked: SO.armL, 'data-so-arml': '', onChange: (e) => { SO.armL = e.target.checked; } }), ' ' + t('sofa.armL')),
      el('label', {}, el('input', { type: 'checkbox', checked: SO.armR, 'data-so-armr': '', onChange: (e) => { SO.armR = e.target.checked; } }), ' ' + t('sofa.armR')),
      el('label', {}, el('input', { type: 'checkbox', checked: SO.ottoman, 'data-so-ottoman': '', onChange: (e) => { SO.ottoman = e.target.checked; } }), ' ' + t('sofa.ottoman')),
      btn(t('sofa.place'), () => doSofa(D), { 'data-so-place': '', className: 'btn-cc btn-sm-cc' })));
    out.push(el('p', { className: 'bc-sw-note' }, t('sofa.note')));
    const list = readSofas(D.w), own = objectUnits(D.w).byGuid;
    if (!list.length) out.push(el('p', { className: 'bc-sw-note' }, t('sofa.none')));
    else out.push(el('ul', { className: 'bc-sw-list', 'data-so-list': '' }, list.map((s) => {
      const E = SO.edit[s.guid] ||= {};
      const m = s.modules, desc = MODULE_KINDS.filter((k) => m[k]).map((k) => m[k] + ' ' + t('sofa.kind.' + k)).join(', ');
      const F = unitFmt(own.get(s.guid), U(), len);   // MU.3: a sofa picked and given units reads in them
      return el('li', { 'data-so-item': s.guid },
        el('span', {}, t('sofa.item', { shape: t('sofa.shape.' + s.shape), n: m.total, w: F(s.w), d: F(s.d) }) + ' · ' + desc),
        el('span', {},
          field(t('sofa.seats'), input(E.seats ?? m.seat, (v) => { E.seats = v; }, { 'data-so-eseats': s.guid, size: 3 })),
          el('label', {}, el('input', { type: 'checkbox', checked: E.ottoman ?? !!m.ottoman, 'data-so-eottoman': s.guid, onChange: (e) => { E.ottoman = e.target.checked; } }), ' ' + t('sofa.ottoman')), ' ',
          btn(t('cove.apply'), () => {
            const spec = { shape: s.shape, seats: Number(E.seats ?? m.seat), armL: !!m.armL, armR: !!m.armR, ottoman: E.ottoman ?? !!m.ottoman };
            delete SO.edit[s.guid];
            run(changeSofa([s.guid], spec), t('sofa.title'), t('sofa.changed'));
          }, { 'data-so-apply': s.guid }), ' ',
          btn(t('sweep.remove'), () => run(removeFamilyElements([s.guid]), t('sweep.remove'), t('sweep.removed')), { 'data-so-remove': s.guid })));
    })));
    return out;
  }
  function sweepSide(D) {
    const out = [...coveBlock(D), ...sofaBlock(D), el('h3', {}, t('sweep.sweep'))];
    if (!R.profileId || !D.profiles.some((p) => p.id === R.profileId)) R.profileId = D.profiles[0]?.id || '';
    const modes = [['room', t('sweep.mode.room')], ['walls', t('sweep.mode.walls')], ['roof', t('sweep.mode.roof')], ['floor', t('sweep.mode.floor')], ['path', t('sweep.mode.path')]];
    const whereOf = (m) => (m === 'roof' ? [['eave', t('sweep.where.eave')], ['rake', t('sweep.where.rake')]] : m === 'floor' ? [['top', t('sweep.where.floortop')], ['bottom', t('sweep.where.floorbottom')]] : m === 'path' ? [] : [['foot', t('sweep.where.foot')], ['top', t('sweep.where.top')]]);
    out.push(el('div', { className: 'bc-sw-row' }, field(t('sweep.profile'), pick(D.profiles.map((p) => [p.id, p.name]), R.profileId, (v) => { R.profileId = v; }, { 'data-sw-useprofile': '' })),
      field(t('sweep.along'), pick(modes, R.mode, (v) => { R.mode = v; R.where = whereOf(v)[0]?.[0] || ''; R.stop = R.where === 'foot'; R.host = ''; render(); }, { 'data-sw-mode': '' }))));
    const w = whereOf(R.mode);
    if (!w.some((x) => x[0] === R.where)) R.where = w[0]?.[0] || '';
    const hc = hostChoices(D);
    out.push(el('div', { className: 'bc-sw-row' },
      w.length ? field(t('sweep.where'), pick(w, R.where, (v) => { R.where = v; R.stop = v === 'foot'; render(); }, { 'data-sw-where': '' })) : null,
      hc.length ? field(t('sweep.host'), pick(hc, R.host && hc.some((x) => x[0] === R.host) ? R.host : hc[0][0], (v) => { R.host = v; }, { 'data-sw-host': '' })) : (['room', 'roof', 'floor'].includes(R.mode) ? el('span', { className: 'bc-sw-note' }, t('sweep.nohosts.' + R.mode)) : null),
      R.mode === 'walls' ? field(t('sweep.face'), pick([['outside', t('sweep.face.outside')], ['inside', t('sweep.face.inside')], ['left', t('sweep.face.left')], ['right', t('sweep.face.right')]], R.face, (v) => { R.face = v; }, { 'data-sw-face': '' })) : null));
    if (R.mode === 'walls') out.push(el('p', { className: 'bc-sw-note', 'data-sw-picked': '' }, t('sweep.picked', { n: (modelUi.wallsPicked?.() || []).length })));
    if (R.mode === 'path' && D.lines.length) out.push(field(t('sweep.pathline'), pick([['', t('sweep.pathtyped')], ...D.lines.map((l, i) => [l.guid, t('sweep.lineof', { n: i + 1 })])], R.pathLine || '', (v) => { R.pathLine = v; }, { 'data-sw-pathline': '' })));
    if (R.mode === 'path') out.push(field(t('sweep.path'), el('textarea', { rows: 3, cols: 28, 'data-sw-path': '', placeholder: t('sweep.path.ph'), value: R.path, onInput: (e) => { R.path = e.target.value; } })), el('label', {}, el('input', { type: 'checkbox', checked: R.closed, 'data-sw-closed': '', onChange: (e) => { R.closed = e.target.checked; } }), ' ' + t('sweep.closed')));
    out.push(el('div', { className: 'bc-sw-row' },
      el('label', {}, el('input', { type: 'checkbox', checked: R.stop, 'data-sw-stop': '', onChange: (e) => { R.stop = e.target.checked; } }), ' ' + t('sweep.stop')),
      el('label', {}, el('input', { type: 'checkbox', checked: R.flip, 'data-sw-flip': '', onChange: (e) => { R.flip = e.target.checked; } }), ' ' + t('sweep.flip'))));
    out.push(el('div', { className: 'bc-sw-row' }, field(t('sweep.up'), input(R.up, (v) => { R.up = v; }, { 'data-sw-up': '', size: 7 })), field(t('sweep.out'), input(R.out, (v) => { R.out = v; }, { 'data-sw-out': '', size: 7 })), field(t('sweep.material'), input(R.material, (v) => { R.material = v; }, { 'data-sw-material': '', size: 12 }))));
    out.push(el('div', { className: 'bc-sw-row' }, btn(t('sweep.do'), () => doSweep(D), { 'data-sw-do': '', className: 'btn-cc btn-sm-cc' })));
    out.push(el('p', { className: 'bc-sw-note' }, t('sweep.note')));
    out.push(el('h3', {}, t('sweep.in')));
    const own = objectUnits(D.w);   // MU.3
    if (!D.sweeps.length) out.push(el('p', { className: 'bc-sw-note' }, t('sweep.none')));
    else {
      out.push(el('ul', { className: 'bc-sw-list', 'data-sw-sweeps': '' }, D.sweeps.map((s) => el('li', { 'data-sw-sweep': s.guid },
        el('span', {}, (s.profile?.name || s.profileId) + ' · ' + t('sweep.mode.' + s.mode) + (s.material ? ' · ' + s.material : '')),
        el('span', { className: s.state === 'lost' ? 'bc-sw-lost' : '' }, unitFmt(own.byGuid.get(s.guid), U(), len)(s.length) + (s.state === 'lost' ? ' · ' + t('sweep.lost') : ''), ' ',
          btn(t('sweep.remove'), () => run(deleteSweep(s.guid), t('sweep.remove'), t('sweep.removed')), { 'data-sw-remove': s.guid }))))));
      const rows = sweepRows(D.w, (id) => unitKey(own, U(), id)), lenOf = lenFor(own, U(), len);
      out.push(el('p', { className: 'bc-sw-note', 'data-sw-totals': '' }, rows.map((r) => r.profile + (r.material ? ' (' + r.material + ')' : '') + ': ' + lenOf(r.ids)(r.length)).join(' · ')));
    }
    return out;
  }

  let rendering = false;
  function render() {
    if (!box || !R.open) return;
    if (rendering) { setTimeout(render, 0); return; }   // a field that loses focus in the middle of a redraw asks for another: after this one
    rendering = true;
    try { draw(); } finally { rendering = false; }
  }
  function draw() {
    const D = read();
    if (!D) return;
    if (!R.draft) select(D.profiles[0]);
    const parts = [el('div', { className: 'bc-sw-cols' }, el('div', {}, ...profileSide({ ...D, profiles: D.profiles })), el('div', {}, ...sweepSide(D)))];
    body.replaceChildren(...parts, ...[R.err ? el('p', { className: 'bc-sw-err', role: 'alert', 'data-sw-err': '' }, R.err) : null, R.note ? el('p', { className: 'bc-sw-note', role: 'status', 'data-sw-note': '' }, R.note) : null].filter(Boolean));
  }
  function show(on) {
    if (on && !A.ed()) return;
    if (on && !box) {
      const st = el('style', {}); st.textContent = CSS; document.head.append(st);
      body = el('div', { className: 'bc-sw-body' });
      box = el('section', { className: 'bc-sw', 'data-sweeps': '', 'aria-label': t('sweep.title'), hidden: true },
        el('div', { className: 'bc-sw-head' }, el('h2', {}, t('sweep.title')), el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sw-close': '', 'aria-label': t('sweep.close'), onClick: () => show(false) }, '×')), body);
      box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); show(false); } });
      (A.root || document.body).append(box);
    }
    R.open = !!on;
    if (box) box.hidden = !on;
    if (on) { R.err = ''; R.note = ''; render(); }
  }

  /** A sweep's outline on the plan, as flat [x1, y1, x2, y2…]: kept while the sweep's own key stays the same. */
  const planCache = new Map();
  const outlineSegs = (w, s) => {
    const ck = s.guid + ':' + s.key + ':' + s.state;
    let c = planCache.get(ck);
    if (!c) {
      c = { segs: [], z: 0 };
      try {
        const runs = sweepRuns(w, s);
        if (!runs.lost) {
          c.z = runs.band[0];
          const ring = (pts, closed) => { for (let i = 0; i + (closed ? 0 : 1) < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; c.segs.push(a[0], a[1], b[0], b[1]); } };
          for (const o of planOutlines(s.profile, runs.pieces, { out: s.out, flip: s.flip })) { if (o.closed) { ring(o.outer, true); ring(o.inner, true); } else ring(o.poly, true); }
        }
      } catch (e) { console.error(e); }
      if (planCache.size > 200) planCache.delete(planCache.keys().next().value);
      planCache.set(ck, c);
    }
    return c;
  };

  // MW.624: Show trims, a tick beside the view's other switches; the plan's own setting, kept in the file, one undo step
  let tbar = null, tbox = null, queued = false;
  const showNow = () => { try { const ed = A.ed(); return ed ? trimsShown(new ModelWriter(ed.W, ed.api, ed.mid), A.annoKey()) : true; } catch (e) { return true; } };
  function syncTrims() {
    queued = false;
    if (!A?.S) return;
    if (!tbar?.isConnected) {
      const host = A.root.querySelector('[data-st-bar]') || A.root.querySelector('[data-ao-bar]') || A.root.querySelector('[data-co-chip]') || A.root.querySelector('[data-model-viewkind]')?.closest('label');
      if (!host) return;
      tbox = el('input', { type: 'checkbox', 'data-sw-showtrims': '' });
      tbox.addEventListener('change', () => { const on = tbox.checked; A.commit(setTrimsShown(A.annoKey(), on), { label: t('sweep.showtrims.label'), verb: t('sweep.showtrims.verb') }); syncTrims(); });
      tbar = el('label', { className: 'bc-ao', 'data-sw-trimsbar': '', title: t('sweep.showtrims.tip') }, tbox, ' ' + t('sweep.showtrims'));
      host.after(tbar);
    }
    tbox.checked = showNow();
    tbar.hidden = !A.S.on || A.S.kind === 'rcp' || !!A.ask('elevationKey');
  }
  const later = () => { if (queued) return; queued = true; queueMicrotask(syncTrims); };

  A = modelUi.extend({
    /** The plan shows a sweep's outline: thin, below the cut plane when it lies under it (a skirting), else as what is above (a cornice). */
    scene(sc) {
      try {
        const ed = A.ed();
        if (!ed || ed.mid == null || !A.S.data || sc.draftingView) return;   // MW.878: a ceiling plan shows the sweeps above its cut too (what is below it is not drawn there)
        const w = new ModelWriter(ed.W, ed.api, ed.mid), list = readSweeps(w, A.S.level);
        later();
        if (list.length && !trimsShown(w, A.annoKey())) return;   // MW.624: Show trims is off in this plan view
        for (const s of list) {
          if (!s.profile) continue;
          const c = outlineSegs(w, s);
          if (!c.segs.length) continue;
          if (sc.kind === 'rcp') { if (c.z >= (sc.cutZ ?? 1200)) sc.below.push({ key: -2, segs: c.segs }); continue; }   // MW.878: a ceiling plan draws what lies above its cut as its solid thin lines
          (c.z < (sc.cutZ ?? 1200) ? sc.below : (sc.above ||= [])).push({ key: -2, segs: c.segs });
        }
      } catch (e) { console.error(e); }
    },
    refresh() { try { render(); } catch (e) { console.error(e); } later(); },
    settled() { if (R.open) setTimeout(() => { try { render(); } catch (e) { console.error(e); } }, 0); },
    /** The sweeps as a schedule: length per profile and material (only when the project has a sweep). */
    schedules() {
      const out = {};
      try {
        const w = W(); if (!w) return {};
        const sweeps = sweepSchedule(w, { t, units: U(), len });
        if (sweeps) out.sweeps = sweeps;
        // MW.878: the modules of the modular sofas, counted by kind
        const sr = sofaRows(w);
        if (sr.length) {
          const n = sr.reduce((a, r) => a + r.count, 0);
          out.sofas = { title: t('sofa.sch.title'), head: [t('sofa.sch.kind'), t('sweep.sch.count')], rows: sr.map((r) => [t('sofa.kind.' + r.kind), String(r.count)]), nums: sr.map((r) => [r.count]),
            ids: readSofas(w).map((x) => x.id), total: [t('model.sch.count', { n }), String(n)], note: t('sofa.sch.note'), rule: 'sofas' };
        }
      } catch (e) { return out; }
      return out;
    },
  });
  A.root.addEventListener('bc-elev-view', later);   // MW.624: an elevation or section opened or closed
  if (typeof window !== 'undefined') window.bimcraftSweeps = { state: R, open: () => show(true), close: () => show(false), render, read: () => read(), select: (id) => { const D = read(); const p = D.profiles.find((q) => q.id === id); if (p) { select(p); render(); } }, bounds: () => profileBounds(cleanProfile(R.draft)) };
  return { state: R, open: () => show(true), close: () => show(false) };
}
