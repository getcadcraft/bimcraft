/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-sketch-ui.js — relations and dimensions on the family editor's sketch (MW.1536; family-sketch.js does the maths).
 * A row of tools above the sketch [data-fe-sktool="dist|radius|angle|align|eqspace|equal|horizontal|vertical|parallel|perpendicular|
 * coincident|tangent|guide"], marks on the sketch (a padlock is clicked to lock or free), and the list of relations below it
 * [data-fe-cons]: value or parameter [data-fe-conval], padlock [data-fe-conlock], shows only [data-fe-conshow], delete [data-fe-condel].
 */
import { el } from './ui-util.js';
import { evaluateFamily, readFamily, arcPoints } from './family-model.js';
import { parse, evaluate, literal, formatNumber } from './expr.js';
import * as K from './family-sketch.js';

export const SKETCH_TOOLS = ['dist', 'angle', 'radius', 'align', 'eqspace', 'equal', 'horizontal', 'vertical', 'parallel', 'perpendicular', 'coincident', 'tangent', 'guide'];
const GLYPH = { horizontal: '—', vertical: '|', parallel: '∥', perpendicular: '⊥', coincident: '●', tangent: '○', equal: '=' };
const r8 = (x) => Math.round(x * 1e6) / 1e6;

/** The reference planes' offsets at these values. */
function planesAt(fam, env) {
  return (fam.planes || []).map((p) => { const ps = parse(p.offset, null); let at = 0; try { if (ps.ok) at = evaluate(ps.ast, env, {}); } catch (e) { at = 0; } return { name: p.name, axis: p.axis, at }; });
}
/** A solid's numbers written into the recipe's typed points (formulas stay as they are). */
function written(raw, pts) {
  return raw.profile.map((p, i) => {
    const q = [literal(p[0]) === null ? p[0] : formatNumber(r8(pts[i][0])), literal(p[1]) === null ? p[1] : formatNumber(r8(pts[i][1]))];
    if (pts[i][2]) q.push(pts[i][2]);
    return q;
  });
}
/** After any change: every sketch with relations keeps its last solved points and guides in the recipe. */
export function settle(fam, values, ctx) {
  if (!fam.solids?.some(K.hasSketch)) return fam;
  const ev = evaluateFamily(fam, values, ctx);
  if (!ev.ok) return fam;
  return { ...fam, solids: fam.solids.map((s) => {
    const e = ev.solids.get(s.id) || ev.voids.get(s.id);
    if (!K.hasSketch(s) || !e || e.failed || !e.profile) return s;
    return { ...s, profile: written(s, e.line || e.profile), ...(e.guides ? { guides: e.guides } : {}) };
  }) };
}

export function sketchRelations({ t, L, E, sketch, evalCtx, change, say, redraw }) {
  const U = { tool: '', picks: [], sel: '', offer: null, guideFrom: null, note: '' };
  const bar = el('div', { className: 'bc-fe-row', role: 'toolbar', 'data-fe-sktools': '' });
  const hint = el('p', { className: 'bc-muted', 'data-fe-sknote': '', 'aria-live': 'polite' });
  const list = el('div', { 'data-fe-cons': '' });
  for (const k of SKETCH_TOOLS) {
    const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fe-sktool': k, 'aria-pressed': 'false', title: t('fam.sk.tool.' + k + '.title') }, t('fam.sk.tool.' + k));
    b.addEventListener('click', () => { setTool(U.tool === k ? '' : k); redraw(); });
    bar.append(b);
  }
  const done = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-fe-skdone': '', hidden: true }, t('fam.sk.done'));
  done.addEventListener('click', () => finish());
  bar.append(done);

  function setTool(k) {
    U.tool = k; U.picks = []; U.guideFrom = null; U.offer = null;
    for (const b of bar.querySelectorAll('[data-fe-sktool]')) b.setAttribute('aria-pressed', b.dataset.feSktool === k ? 'true' : 'false');
    note();
  }
  function note() {
    done.hidden = !(U.tool === 'eqspace' && U.picks.length >= 3) && !(U.tool === 'dist' && U.picks.length === 1);
    hint.textContent = U.tool ? t('fam.sk.how.' + U.tool) : U.note;
  }

  const raw = () => E.fam.solids.find((x) => x.id === E.sel);
  /** The picked solid as it stands: { raw, solid (guides as solved), state, failed } or null. */
  function current() {
    const s = raw();
    if (!s || (s.op !== 'extrude' && s.op !== 'revolve')) return null;
    const ev = evaluateFamily(E.fam, E.values, evalCtx());
    const e = ev.ok ? ev.solids.get(s.id) || ev.voids.get(s.id) : null;
    if (!e) return null;
    const env = {};
    for (const [k, v] of Object.entries(ev.values)) if (typeof v === 'number') env[k] = v;
    const planes = planesAt(E.fam, env);
    for (const p of planes) env[p.name] = p.at;
    return {
      raw: s, solid: e.guides ? { ...s, guides: e.guides } : s, failed: e.failed || [],
      state: { pts: (e.line || e.profile).map((p) => [p[0], p[1], p[2] || 0]), lit: s.profile.map((p) => [literal(p[0]) !== null, literal(p[1]) !== null]), planes, env },
    };
  }
  /** The solid with these relations (and points) as one editor step. */
  function commit(solid, pts) {
    const s = raw();
    const q = { ...s, profile: written(s, pts) };
    if (solid.cons?.length) q.cons = solid.cons; else delete q.cons;
    if (solid.guides?.length) q.guides = solid.guides; else delete q.guides;
    const read = readFamily({ ...E.fam, solids: E.fam.solids.map((x) => (x.id === s.id ? q : x)), sizes: undefined });
    return change({ ok: read.ok, fam: read.family, error: read.errors[0] });
  }

  // ---------------------------------------------------------------------------------------------- adding and changing
  const nameList = (c, ids, env) => K.conNames(c, ids, env);
  function refused(r, env, con) {
    const names = nameList(r.cons || [], r.with || [], env);
    const key = r.why === 'implied' ? 'fam.sk.refused.implied' : 'fam.sk.refused.conflict';
    say(t(names ? key : key + '.none', { names }));
    U.offer = con && K.VALUED.includes(con.t) ? con : null;
    render();
  }
  function add(type, refs) {
    const cur = current();
    if (!cur) return false;
    const con = K.makeCon(cur.solid, cur.state, type, refs);
    if (!con) { say(t('fam.sk.cannot')); return false; }
    const first = !cur.solid.cons?.length;
    const r = K.tryCon(cur.solid, cur.state, con);
    if (!r.ok) { refused(r, cur.state.env, r.con || con); return false; }
    U.sel = r.id; U.offer = null;
    U.note = first && r.solid.cons.length > 1 ? t('fam.sk.levelled') : '';
    if (!commit(r.solid, r.state.pts)) return false;
    note();
    if (K.VALUED.includes(type)) list.querySelector('[data-fe-conval="' + r.id + '"]')?.focus();
    return true;
  }
  function patch(id, what) {
    const cur = current();
    const old = cur?.solid.cons?.find((c) => c.id === id);
    if (!old) return false;
    const c = { ...old, ...what };
    for (const k of ['locked', 'show']) if (!c[k]) delete c[k];
    if (!c.show && K.VALUED.includes(c.t) && c.val === undefined) c.val = r8(K.measure(cur.solid, cur.state, c) ?? 0);
    const r = K.tryCon(cur.solid, cur.state, c, { replace: id });
    if (!r.ok) { refused(r, cur.state.env, null); return false; }
    say('');
    return commit(r.solid, r.state.pts);
  }
  function setValue(id, text) {
    const src = String(text).trim();
    if (!src) return false;
    const cur = current();
    let val = literal(src);
    if (val === null) {
      const p = parse(src, [...Object.keys(cur.state.env)]);
      if (!p.ok) { say(t('fam.err.unknown', { where: t('fam.sk.value'), why: p.error })); render(); return false; }
      val = src;
    }
    return patch(id, { val, show: false });
  }
  function remove(id) {
    const cur = current();
    if (!cur) return;
    U.sel = ''; U.offer = null;
    commit({ ...cur.solid, cons: (cur.solid.cons || []).filter((c) => c.id !== id) }, cur.state.pts);
  }
  function removeGuide(i) {
    const cur = current();
    const x = K.removeGuide(cur.solid, i);
    if (commit({ ...cur.solid, guides: x.guides, cons: x.cons }, cur.state.pts) && x.gone.length) say(t('fam.sk.gone', { names: x.gone.map((c) => K.conName(c)).join(', ') }));
  }
  function finish() {
    if (U.tool === 'eqspace' && U.picks.length >= 3) { const p = U.picks.slice(); setTool(''); add('eqspace', p); }
    else if (U.tool === 'dist' && U.picks.length === 1) { const p = U.picks.slice(); setTool(''); add('dist', p); }
    redraw();
  }

  // ---------------------------------------------------------------------------------------------- the list
  const REF = (q) => {
    if (q === 'au' || q === 'av') return t('fam.sk.ref.' + q);
    if (q.startsWith('pl:')) return t('fam.sk.ref.plane', { name: q.slice(3) });
    const g = /^g(\d+)([ab]?)$/.exec(q);
    if (g) return t(g[2] ? 'fam.sk.ref.guideend' : 'fam.sk.ref.guide', { n: Number(g[1]) + 1 });
    return t(q[0] === 'v' ? 'fam.sk.ref.point' : 'fam.sk.ref.edge', { n: Number(q.slice(1)) + 1 });
  };
  function render() {
    const cur = current();
    bar.hidden = !cur; hint.hidden = !cur; list.hidden = !cur;
    note();
    if (!cur) { list.replaceChildren(); return; }
    const cons = cur.solid.cons || [], out = [];
    if (cur.failed.length) out.push(el('p', { className: 'bc-input-err', role: 'alert', 'data-fe-skfailed': '' }, t('fam.sk.failed', { solid: cur.raw.name || cur.raw.id, what: nameList(cons, cur.failed, cur.state.env) })));
    if (U.offer) {
      const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fe-conasshow': '' }, t('fam.sk.asshow'));
      b.addEventListener('click', () => { const c = U.offer; U.offer = null; const now = current(); const r = K.tryCon(now.solid, now.state, { t: c.t, r: c.r, sign: c.sign, dirs: c.dirs, show: true }); if (r.ok) { say(''); commit(r.solid, now.state.pts); } });
      out.push(el('p', {}, b));
    }
    const rows = cons.map((c) => {
      const valued = K.VALUED.includes(c.t);
      const measured = valued ? K.measure(cur.solid, cur.state, c) : null;
      const name = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fe-conpick': c.id, 'aria-pressed': U.sel === c.id ? 'true' : 'false' }, t('fam.sk.t.' + c.t));
      name.addEventListener('click', () => { U.sel = U.sel === c.id ? '' : c.id; render(); redraw(); });
      let value = null;
      if (valued) {
        const i = el('input', { type: 'text', className: 'bc-input', size: 8, 'data-fe-conval': c.id, 'aria-label': t('fam.sk.valueof', { name: t('fam.sk.t.' + c.t) }), value: c.show ? '' : String(c.val), disabled: !!c.show });
        i.addEventListener('change', () => { if (!setValue(c.id, i.value)) i.value = String(c.val ?? ''); });
        value = i;
      }
      const lock = c.t === 'dist' || c.t === 'radius' || c.t === 'angle' || c.t === 'align'
        ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fe-conlock': c.id, 'aria-pressed': c.locked ? 'true' : 'false', title: t(c.locked ? 'fam.sk.unlock' : 'fam.sk.lock'), 'aria-label': t(c.locked ? 'fam.sk.unlock' : 'fam.sk.lock'), disabled: !!c.show }, el('i', { className: 'bi ' + (c.locked ? 'bi-lock-fill' : 'bi-unlock'), 'aria-hidden': 'true' }))
        : null;
      lock?.addEventListener('click', () => patch(c.id, { locked: !c.locked }));
      let shows = null;
      if (valued) {
        const cb = el('input', { type: 'checkbox', 'data-fe-conshow': c.id });
        cb.checked = !!c.show;
        cb.addEventListener('change', () => patch(c.id, cb.checked ? { show: true, locked: false, val: undefined } : { show: false, val: r8(measured ?? 0) }));
        shows = el('label', { className: 'bc-muted' }, cb, ' ' + t('fam.sk.showsonly'));
      }
      const del = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fe-condel': c.id, title: t('fam.sk.delete'), 'aria-label': t('fam.sk.delete') }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }));
      del.addEventListener('click', () => remove(c.id));
      return el('tr', { 'data-fe-con': c.id }, el('td', {}, name), el('td', { className: 'bc-muted' }, c.r.map(REF).join(' · ')),
        el('td', {}, value, measured === null ? null : el('span', { className: 'bc-muted', 'data-fe-conmeasure': c.id }, ' ' + (c.t === 'angle' ? r8(Math.round(measured * 100) / 100) + '°' : L(measured)))),
        el('td', {}, lock), el('td', {}, shows), el('td', {}, del));
    });
    for (const [i] of (cur.solid.guides || []).entries()) {
      const del = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fe-guidedel': String(i), title: t('fam.sk.delete'), 'aria-label': t('fam.sk.delete') }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }));
      del.addEventListener('click', () => removeGuide(i));
      rows.push(el('tr', { 'data-fe-guide': String(i) }, el('td', {}, REF('g' + i)), el('td', {}), el('td', {}), el('td', {}), el('td', {}), el('td', {}, del)));
    }
    if (rows.length) out.push(el('table', {}, el('tbody', {}, ...rows)), el('p', { className: 'bc-muted', 'data-fe-skdisclaim': '' }, t('fam.sk.responsible')));
    list.replaceChildren(...out);
  }

  // ---------------------------------------------------------------------------------------------- on the sketch
  /** Every thing that can be picked, in screen coordinates: { ref, kind, d(x, y) }. */
  function pickables(cur, V) {
    const out = [], P = cur.state.pts, n = P.length, S = (p) => V.S(p[0], p[1]);
    const dseg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)); return Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy); };
    const point = (ref, at) => { const s = S(at); out.push({ ref, rank: 0, at: s, d: (x, y) => Math.hypot(x - s[0], y - s[1]), tol: 8 }); };
    const line = (ref, path, rank, tol) => { const s = path.map(S); out.push({ ref, rank, path: s, tol, at: s[Math.floor((s.length - 1) / 2)].map((v, i) => (v + s[Math.ceil((s.length - 1) / 2)][i]) / 2), d: (x, y) => Math.min(...s.slice(1).map((b, i) => dseg(x, y, s[i], b))) }); };
    P.forEach((p, i) => point('v' + i, p));
    P.forEach((p, i) => { if (cur.solid.thin && i === n - 1) return; const q = P[(i + 1) % n]; line('s' + i, p[2] ? [p, ...arcPoints([p[0], p[1]], [q[0], q[1]], p[2]), q] : [p, q], 1, 6); });
    (cur.solid.guides || []).forEach((g, i) => { point('g' + i + 'a', [g[0], g[1]]); point('g' + i + 'b', [g[2], g[3]]); line('g' + i, [[g[0], g[1]], [g[2], g[3]]], 1, 6); });
    const [x0, y1] = V.W(0, 0), [x1, y0] = V.W(V.r.width, V.r.height);
    for (const p of K.planeLines(cur.solid, cur.state.planes)) line('pl:' + p.name, p.axis === 'u' ? [[p.at, y0], [p.at, y1]] : [[x0, p.at], [x1, p.at]], 2, 6);
    line('au', [[0, y0], [0, y1]], 3, 5); line('av', [[x0, 0], [x1, 0]], 3, 5);
    return out;
  }
  const pickAt = (cur, V, x, y) => pickables(cur, V).filter((p) => !U.picks.includes(p.ref) && p.d(x, y) <= p.tol).sort((a, b) => a.rank - b.rank || a.d(x, y) - b.d(x, y))[0] || null;

  const NEEDS = { dist: 2, angle: 2, radius: 1, align: 2, equal: 2, parallel: 2, perpendicular: 2, coincident: 2, tangent: 2 };
  /** A press on the sketch: true when a tool or a mark took it. */
  function down(x, y, world) {
    const cur = current();
    if (!cur) return false;
    if (!U.tool) {
      const m = (E.sk?.marks || []).find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
      if (!m) return false;
      U.sel = m.id;
      if (m.lock) { const c = cur.solid.cons.find((k) => k.id === m.id); patch(m.id, { locked: !c.locked }); } else { render(); redraw(); }
      return true;
    }
    if (U.tool === 'guide') {
      if (!U.guideFrom) { U.guideFrom = world; note(); redraw(); return true; }
      const a = U.guideFrom, b = world;
      U.guideFrom = null;
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1) return true;
      const guides = [...(cur.solid.guides || []), [a[0], a[1], b[0], b[1]]].slice(0, K.SK_LIMITS.guides);
      const cons = (cur.solid.cons || []).slice(), g = 'g' + (guides.length - 1);
      if (cons.length && (Math.abs(a[0] - b[0]) < 1e-9 || Math.abs(a[1] - b[1]) < 1e-9)) {
        let k = 1; while (cons.some((c) => c.id === 'c' + k)) k++;
        cons.push({ id: 'c' + k, t: Math.abs(a[0] - b[0]) < 1e-9 ? 'vertical' : 'horizontal', r: [g] });
      }
      setTool('');
      commit({ ...cur.solid, guides, cons }, cur.state.pts);
      return true;
    }
    const hit = pickAt(cur, E.sk.V, x, y);
    if (!hit) { if (U.tool === 'dist' && U.picks.length === 1) finish(); return true; }
    U.picks.push(hit.ref);
    say('');
    const type = U.tool;
    if (type === 'dist' && U.picks.length === 1 && K.kindOfRef(cur.solid, cur.state, hit.ref) === 'R') { setTool(''); add('radius', [hit.ref]); }
    else if (NEEDS[type] && U.picks.length >= NEEDS[type]) { const p = U.picks.slice(); setTool(''); add(type, p); }
    else note();
    redraw();
    return true;
  }

  /** Planes, guides, marks and picks over the outline; returns which points are held (both coordinates). */
  function draw(g, V, tok) {
    const cur = current();
    E.sk.marks = [];
    if (!cur) return null;
    const { solid, state } = cur, S = (p) => V.S(p[0], p[1]);
    const ink = tok('--ink', '#111'), action = tok('--action', '#1d4ed8'), sheet = tok('--sheet', '#fff'), green = tok('--layer-green', '#2a7'), red = tok('--layer-red', '#c33');
    g.save();
    g.setLineDash([8, 3, 2, 3]); g.strokeStyle = green; g.lineWidth = 1; g.fillStyle = green;
    for (const p of K.planeLines(solid, state.planes)) {
      g.beginPath();
      if (p.axis === 'u') { const [sx] = V.S(p.at, 0); g.moveTo(sx, 0); g.lineTo(sx, V.r.height); g.fillText(p.name, sx + 3, 26); } else { const [, sy] = V.S(0, p.at); g.moveTo(0, sy); g.lineTo(V.r.width, sy); g.fillText(p.name, 6, sy - 3); }
      g.stroke();
    }
    g.setLineDash([5, 4]); g.strokeStyle = action;
    for (const q of solid.guides || []) { g.beginPath(); g.moveTo(...S([q[0], q[1]])); g.lineTo(...S([q[2], q[3]])); g.stroke(); }
    g.setLineDash([]);
    const things = pickables(cur, V), of = (ref) => things.find((x) => x.ref === ref);
    // what is picked, and what the chosen relation touches
    const lit = [...U.picks, ...((solid.cons || []).find((c) => c.id === U.sel)?.r || [])];
    g.strokeStyle = red; g.lineWidth = 3;
    for (const ref of lit) { const x = of(ref); if (!x) continue; g.beginPath(); if (x.path) x.path.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); else g.arc(x.at[0], x.at[1], 7, 0, 7); g.stroke(); }
    if (U.guideFrom) { const s = S(U.guideFrom); g.beginPath(); g.arc(s[0], s[1], 4, 0, 7); g.stroke(); }
    // marks: each relation's glyph or value beside what it holds, stacked when two would cover each other
    const taken = [];
    const mark = (c, at, text, lock) => {
      const w = g.measureText(text).width + 6, h = 14;
      let x = at[0] - w / 2, y = at[1] + 4;
      x = Math.max(1, Math.min(V.r.width - w - 1, x));
      while (taken.some((q) => x < q.x + q.w && x + w > q.x && y < q.y + q.h && y + h > q.y)) y += h + 1;
      y = Math.min(y, V.r.height - h - 1);
      taken.push({ x, y, w, h });
      g.fillStyle = sheet; g.fillRect(x, y, w, h);
      g.fillStyle = cur.failed.includes(c.id) || U.sel === c.id ? red : ink;
      g.fillText(text, x + 3, y + 11);
      E.sk.marks.push({ id: c.id, x, y, w, h, lock: !!lock });
    };
    const padlock = (c, at) => {
      const x = at[0] + 4, y = at[1] - 16;
      g.strokeStyle = cur.failed.includes(c.id) ? red : ink; g.fillStyle = c.locked ? ink : sheet; g.lineWidth = 1.2;
      g.beginPath(); g.arc(x + 5, y + 5, 3, Math.PI, c.locked ? 2 * Math.PI : 1.8 * Math.PI); g.stroke();
      g.fillRect(x + 1, y + 5, 8, 7); g.strokeRect(x + 1, y + 5, 8, 7);
      E.sk.marks.push({ id: c.id, x, y, w: 11, h: 13, lock: true });
    };
    for (const c of solid.cons || []) {
      const at = c.r.map((q) => of(q)?.at);
      if (at.some((a) => !a)) continue;
      const mid = [at.reduce((s, a) => s + a[0], 0) / at.length, at.reduce((s, a) => s + a[1], 0) / at.length];
      if (K.VALUED.includes(c.t)) {
        const m = K.measure(solid, state, c);
        const now = m === null ? '' : String(Math.round(m * 100) / 100) + (c.t === 'angle' ? '°' : '');
        const text = c.show ? '(' + now + ')' : (typeof c.val === 'string' ? c.val + ' = ' : c.t === 'radius' ? 'R ' : '') + now;
        const where = c.t === 'dist' && at.length === 1 ? at[0] : mid;
        g.strokeStyle = ink; g.lineWidth = 0.7;
        if (at.length === 2 && c.t === 'dist') { g.beginPath(); g.moveTo(...at[0]); g.lineTo(...at[1]); g.stroke(); }
        mark(c, where, text);
        if (!c.show) padlock(c, where);
      } else if (c.t === 'eqspace') {
        for (let i = 1; i < at.length; i++) mark(c, [(at[i - 1][0] + at[i][0]) / 2, (at[i - 1][1] + at[i][1]) / 2], t('fam.sk.eq'));
      } else if (c.t === 'align') padlock(c, at[0]);
      else mark(c, at[0], GLYPH[c.t] || '?');
    }
    g.restore();
    const inf = K.info(solid, state);
    return state.pts.map((p, i) => inf.fixed.has('p|' + i + 'x') && inf.fixed.has('p|' + i + 'y'));
  }
  /** Guides and planes belong in the view. */
  function extent(us, vs) {
    const cur = current();
    if (!cur) return;
    for (const g of cur.solid.guides || []) { us.push(g[0], g[2]); vs.push(g[1], g[3]); }
    for (const p of K.planeLines(cur.solid, cur.state.planes)) (p.axis === 'u' ? us : vs).push(p.at);
  }
  /** A point dragged with relations: the points as they allow, or the words saying what holds it. */
  function drag(ref, to) {
    const cur = current();
    if (!cur) return null;
    const r = K.drag(cur.solid, cur.state, ref, to);
    if (!r.ok) { say(t('fam.sk.held', { names: nameList(cur.solid.cons || [], r.held, cur.state.env) })); return null; }
    const s = cur.raw;
    const q = { ...s, profile: written(s, r.pts), ...(r.guides.length ? { guides: r.guides } : {}) };
    return { ...E.fam, solids: E.fam.solids.map((x) => (x.id === s.id ? q : x)) };
  }
  function key(e) {
    if (e.key === 'Escape' && U.tool) { e.preventDefault(); e.stopPropagation(); setTool(''); redraw(); return true; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && U.sel && !e.target.closest('input, textarea, select')) { e.preventDefault(); e.stopPropagation(); remove(U.sel); return true; }
    return false;
  }
  const active = () => !!(raw()?.cons?.length || raw()?.guides?.length);
  /** Where a pickable thing is on the sketch (tests click there). */
  const spot = (ref) => { const cur = current(); const x = cur && pickables(cur, E.sk.V).find((p) => p.ref === ref); return x ? x.at : null; };
  return { bar, hint, list, render, draw, down, drag, extent, key, active, spot, current, add, patch, setValue, remove, get tool() { return U.tool; }, get sel() { return U.sel; }, unselect() { U.sel = ''; } };
}
