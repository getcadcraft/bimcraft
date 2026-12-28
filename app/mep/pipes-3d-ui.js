/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/pipes-3d-ui.js — draw and edit pipe and duct runs in the 3D view (FX.1078, request s-2730). Mounted by mep-ui.js, which hands over
 * the plan tool's own pieces (addPoint, finish, commit …): a run made here is the SAME object the plan tool makes.
 *
 * Draw (Pipe / Duct on, 3D view): free ports and run ends show as marks and the pointer snaps to them (screen distance, any height).
 * A click on a port starts the run with its size and system (addPoint → takeFromPort); each next click is a corner on the horizontal
 * plane at the run's height (a dashed square and a drop line show it, the tag at the pointer reads it). V (or the Vertical button)
 * turns the next leg vertical: the pointer sets its height, snapped to a port, a level or another run; a port higher or lower ends the
 * run on it and the vertical leg is added. Backspace takes back a corner, Enter or a double click ends, Esc drops the run.
 * Edit: a picked run shows grips at its corners and ends, a small square above each (height only) and one at the middle of each leg
 * (slides the leg, keeping the legs next to it square). Hold V while dragging a corner to move it in height. One undo step a drag.
 * Geometry: mep/pipes-3d.js (bin/test-bimcraft.mjs --pipes3d).
 */
import { rayZ, rayLineParam, rayHeight, landPoints, riserPoints, preview, moveVertex, slideDir, slideLeg, releaseEnds, pickNearest, nearestOnPolyline } from './pipes-3d.js';
import { changeRun, placeRun, addValve, moveValve, inlineFits, sectionOf, VALVE_KINDS, readRuns, systemLabel, runWordKey } from '../mep-model.js';
import { familyById } from './oem-families.js';
import { bearingsOf } from './bearings-model.js';
import { checkBearings } from './fittings-catalog.js';
import { readWalls } from '../model-walls.js';
import { readBeams } from '../model-beams.js';
import { snapPoint } from '../model-tools.js';
import { planConnect } from './connect-ports.js';
import { specOfMaterial } from './pipe-specs.js';
import { obstaclesFrom, toPlanOf } from './autoroute.js';
import { ModelWriter } from '../model-write.js';
import { mountAlternatives } from './route-alternatives-ui.js';
import { mountFittings, DRAG_TYPE } from './fittings-ui.js';   // FX.1357: fittings catalogue and parallel runs
import { INLINE } from './inline.js';
import { parallelRun, followLine } from './parallel-run.js';   // FX.1357: route alternatives as previews

const R10 = (x) => Math.round(x * 10) / 10;

export function mountPipes3d(K) {
  const { A, R, t } = K;
  const P = { vert: false, res: null, ev: null, lastClick: null, tag: null, on: false, drawn: false, conn: false, a: null, plan: null };
  const ALT = mountAlternatives({ doc: A.root.ownerDocument, t, L: (mm) => K.L(mm), view: () => view(), level: () => E(), onPick: (alt) => { if (P.plan && alt) { P.plan.points = alt.points.map((q) => q.slice()); P.plan.bends = alt.bends; P.plan.length = alt.length; host().status(t('mep.alt.found', { n: P.alts?.length || 1 })); overlay({ plan: P.plan }); } } });
  // FX.1357: the Fittings panel (catalogue of valid fittings; a parallel run of the picked run)
  const levelOf = (s) => (A.S.data?.levels || []).find((l) => l.guid === s || l.id === s)?.guid || s;
  /** Draw a run; a refusal of the layout check (a leg too short for its fittings) comes back as its words for the panel. */
  function drawRun(spec) {
    let err = null; const H = host(), st = H.status;
    H.status = (m, bad) => { if (bad) err = m; return st.call(H, m, bad); };
    try { K.commit(placeRun({ ...spec, kind: 'pipe', ends: [null, null] }), { label: t('mep.run.pipe'), verb: t('model.verb.drew') }); } finally { H.status = st; }
    return err;
  }
  /** The one wall or beam picked: { kind, a, b, width, name, storey } (level plan mm), for a run that follows it. */
  function pickedRef() {
    let keys = [];
    try { keys = A.selectedKeys() || []; } catch { return null; }
    if (!keys.length) return null;
    const ids = new Set(keys.map((k) => k - A.kb())), ed = A.ed();
    if (!ed) return null;
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    for (const [kind, read] of [['wall', readWalls], ['beam', readBeams]]) {
      let list = []; try { list = read(w); } catch { /* none of them */ }
      const x = list.find((q) => ids.has(q.id));
      if (x) return { kind, a: x.a, b: x.b, width: kind === 'wall' ? x.t : x.width, name: x.name || x.mark || (kind === 'wall' ? x.typeName : x.section) || '', storey: x.storey };
    }
    return null;
  }
  /** Every pipe run of the model that runs in a direction its system does not allow (mep/fittings-catalog.js checkBearings). */
  function bearingFaults() {
    const ed = A.ed();
    if (!ed) return [];
    try {
      const w = new ModelWriter(ed.W, ed.api, ed.mid), choice = new Map(), out = [];
      for (const r of readRuns(w)) {
        if (r.kind !== 'pipe') continue;
        if (!choice.has(r.system)) choice.set(r.system, bearingsOf(w, r.system));
        for (const f of checkBearings(r.points, { runs: choice.get(r.system).runs, wye: r.junction === 'wye' })) out.push({ ...f, guid: r.guid, name: (r.line || systemLabel('pipe', r.system)) + ' ' + r.size });
      }
      return out;
    } catch (e) { console.error(e); return []; }
  }
  // FX.1357: the Fittings panel (catalogue of valid fittings; a parallel run of the picked run; a run along a picked wall or beam)
  const FIT = mountFittings({ doc: A.root.ownerDocument, t, L: (mm) => K.L(mm), opts: () => K.opts(), picked: () => pickedRun(), pickedRef, bearingFaults,
    chips: () => (tool() === 'pipe' ? [{ id: 'branch', label: t('mep.drop.branch') }, ...Object.keys(VALVE_KINDS).filter((k) => INLINE[k]?.on === 'pipe').map((k) => ({ id: k, label: t('mep.valve.' + k) }))] : []),
    onCatalog: (on) => {
      const r = pickedRun();
      if (!r || r.kind !== 'pipe') return t('mep.par.none');
      let err = null; const H = host(), st = H.status;
      H.status = (m, bad) => { if (bad) err = m; return st.call(H, m, bad); };
      try { K.commit(changeRun(r.guid, { catalogue: on, catalogueSet: true }), { label: t('mep.run.pipe'), verb: t('model.verb.changed'), reselect: K.partKeys(r.guid) }); } finally { H.status = st; }
      return err;
    },
    onParallel: ({ spacing, side, dz }) => {
      const r = pickedRun();
      if (!r || r.kind !== 'pipe') return t('mep.par.none');
      return drawRun({ storey: levelOf(r.storey), system: r.system, mat: r.mat, cls: r.cls, size: r.size, slope: r.slope, points: parallelRun(r.points, { spacing, side, dz }), insulation: r.insulation || 0 });
    },
    onFollow: ({ gap, side, z }) => {
      const ref = pickedRef(), o = K.opts();
      if (!ref) return t('mep.follow.none');
      const od = sectionOf({ kind: 'pipe', mat: o.mat, cls: o.cls, size: o.size })?.od || 60;
      const pts = followLine(ref.a, ref.b, { width: ref.width, od, gap, side, z });
      if (!pts) return t('mep.follow.none');
      return drawRun({ storey: levelOf(ref.storey), system: o.system, mat: o.mat, cls: o.cls, size: o.size, points: pts, insulation: o.insulation || 0 });
    } });
  let G = null;           // the picked run's grips: { run, D, off, list, drag }
  let vHeld = false;      // V is down (a drag's height mode)
  const E = () => K.elevOf(A.S.level);
  const host = () => A.host;
  const view = () => (typeof host().view3d === 'function' ? host().view3d() : null);
  const tool = () => A.S.tool;
  // active: the Pipe or Duct tool is on AND a model is open and indexed (A.S.data). Nothing below runs otherwise: the 3D view stays untouched.
  const ready = () => !!(A.S.on && A.S.data && A.S.level);
  const mine = () => (tool() === 'pipe' || tool() === 'duct') && ready();

  // ---- the tag at the pointer ----
  function showTag(text, e) {
    if (!text || !e || e.clientX === undefined) { if (P.tag) P.tag.hidden = true; return; }
    if (!P.tag) {
      P.tag = A.root.ownerDocument.createElement('div'); P.tag.setAttribute('data-pipe3d-tag', ''); P.tag.setAttribute('aria-hidden', 'true');
      P.tag.style.cssText = 'position:fixed;z-index:60;pointer-events:none;padding:1px 6px;border-radius:3px;font:12px/1.4 system-ui,sans-serif;background:var(--ink,#1d232b);color:var(--sheet,#fff);white-space:pre;';
      A.root.ownerDocument.body.appendChild(P.tag);
    }
    P.tag.hidden = false; P.tag.textContent = text; P.tag.style.left = (e.clientX + 14) + 'px'; P.tag.style.top = (e.clientY + 16) + 'px';
  }

  // ---- what the pointer can snap to ----
  /** Candidate 3D points, in the level's plan mm with z above the level. cat 0 = a port, 1 = a run's end or corner. */
  function cands(skipGuid) {
    const kind = K.kindNow(), e0 = E(), list = [];
    const eq = K.EQ();
    for (const q of eq?.ports3d?.(kind) || []) list.push({ cat: 0, p: [q.port.at[0], q.port.at[1], q.port.at[2]], snapPort: { d: 0, eq: q.eq, port: q.port }, free: q.free, name: q.port.name, sys: q.port.system, what: 'port' });
    for (const q of K.portsHere(kind)) list.push({ cat: 0, p: [q.p[0], q.p[1], q.z], snapRun: { port: q, z: q.z, kind: 'end' }, free: true, name: q.key || '', sys: q.system, what: 'port' });
    for (const r of R.runs) {
      if (r.kind !== kind || r.guid === skipGuid || !K.visible(r)) continue;
      const dz = K.elevOf(r.storey) - e0;
      for (const v of r.verts) list.push({ cat: 1, p: [v[0], v[1], v[2] + dz], snapRun: { r, z: v[2] + dz, kind: 'end' }, sys: r.system, what: 'run' });
    }
    return list;
  }
  const lines = (skipGuid) => R.runs.filter((r) => r.kind === K.kindNow() && r.guid !== skipGuid && K.visible(r)).map((r) => ({ r, pl: r.verts.map((v) => [v[0], v[1], v[2] + K.elevOf(r.storey) - E()]) }));
  const levelHeights = () => (A.S.data?.levels || []).map((l) => l.elevation - E());
  const tol = (e) => (e?.pointerType === 'touch' ? 22 : 14);
  const free2d = (xy) => { try { const r = snapPoint(xy, A.snapCtx(), { tol: 250 }); return r.kind === 'free' || r.kind === 'on' ? { p: xy, kind: 'free' } : r; } catch { return { p: xy, kind: 'free' }; } };

  /** What the pointer is on: { mode: 'land' | 'corner' | 'riser' | 'none', p, z, snapPort, snapRun, name } (heights above the level). */
  function resolve(e, skipGuid = null, vertical = false, anchor = null, mine = null) {
    const V = view();
    if (!V || !e) return { mode: 'none' };
    const ray = V.ray(e), px = [e.clientX, e.clientY], tl = tol(e), e0 = E();
    const proj = (p) => V.project([p[0], p[1], e0 + p[2]]);
    const cs = cands(skipGuid);
    for (const cat of [0, 1]) {
      const hit = pickNearest(cs.filter((c) => c.cat === cat), proj, px, tl);
      if (hit) { const c = hit.cand, why = mine === '*' ? null : K.misfit(c.sys, c.what, mine || K.opts().system, !mine && !R.pts.length); if (why) return { mode: 'refused', p: c.p.slice(), text: why, tagName: c.snapPort ? K.EQ().portWords(c.snapPort.port) : '' }; return { mode: 'land', p: c.p.slice(), snapPort: c.snapPort || null, snapRun: c.snapRun || null, name: c.snapPort ? c.name : '', words: c.snapPort ? K.EQ().portWords(c.snapPort.port) : c.snapRun?.port ? K.fixWords(c.snapRun.port) : '', kind: 'end' }; }
    }
    const seg = lines(skipGuid).map(({ r, pl }) => ({ r, hit: nearestOnPolyline(pl, proj, px, tl) })).filter((x) => x.hit).sort((a, b) => a.hit.d - b.hit.d)[0];
    if (seg) { const why = mine === '*' ? null : K.misfit(seg.r.system, 'run', mine || K.opts().system, false); if (why) return { mode: 'refused', p: seg.hit.p.slice(), text: why }; }
    if (seg) return { mode: 'land', p: seg.hit.p.slice(), snapPort: null, snapRun: { r: seg.r, z: seg.hit.p[2], kind: 'mid' }, kind: 'mid' };
    const last = anchor || (R.pts.length ? R.pts[R.pts.length - 1] : null);
    if (vertical && last) {
      const z0 = rayHeight(ray, last[0], last[1]);
      if (z0 === null) return { mode: 'none' };
      let z = R10(z0 - e0), name = '';
      const hs = [...levelHeights().map((h) => [h, 'level']), ...cs.map((c) => [c.p[2], 'port'])];
      let bd = 10;   // px
      for (const [h, what] of hs) { const s = proj([last[0], last[1], h]); if (!s) continue; const d = Math.abs(s.y - px[1]); if (d < bd) { bd = d; z = h; name = what; } }
      return { mode: 'riser', z, p: [last[0], last[1], z], name };
    }
    const h = last ? last[2] : K.opts().z;
    const xy = rayZ(ray, e0 + h);
    if (!xy) return { mode: 'none' };
    const s = free2d(xy);
    return { mode: 'corner', p: [Math.round(s.p[0]), Math.round(s.p[1]), h], kind: s.kind };
  }

  // ---- drawing ----
  /** Take what this tool drew off the 3D view (only if it drew something). */
  function clearDraw() { if (P.drawn) { P.drawn = false; try { view()?.draw(null); } catch { /* no 3D view */ } } }
  function overlay(extra = {}) {
    if (!mine()) { clearDraw(); return; }
    const V = view();
    if (!V) return;
    P.drawn = true;
    const e0 = E(), up = (q) => [q[0], q[1], q[2] + e0];
    const o = { lines: [], dashed: [], marks: [] };
    for (let i = 0; i + 1 < R.pts.length; i++) o.lines.push([...up(R.pts[i]), ...up(R.pts[i + 1])]);
    for (const q of R.pts) o.marks.push([q[0], q[1], q[2] + e0, 60]);
    if (mine()) for (const c of cands()) if (c.free !== false && c.cat === 0) o.marks.push([c.p[0], c.p[1], c.p[2] + e0, 70]);
    const res = extra.res;
    if (res && res.mode !== 'none') {
      const last = R.pts.at(-1);
      if (res.mode === 'corner') {
        for (const [a, b] of preview(R.pts, 'corner', res.p)) o.dashed.push([...up(a), ...up(b)]);
        if (!last) o.marks.push([res.p[0], res.p[1], res.p[2] + e0, 90]);
      } else if (res.mode === 'riser') for (const [a, b] of preview(R.pts, 'riser', res.z)) o.dashed.push([...up(a), ...up(b)]);
      else if (res.mode === 'land') for (const [a, b] of preview(R.pts, 'land', res.p)) o.dashed.push([...up(a), ...up(b)]);
      o.marks.push([res.p[0], res.p[1], res.p[2] + e0, 130]);
      // the height: a square on the plane at the point's height and a line down to the level's floor
      const h = res.p[2] + e0, s = 450, [x, y] = res.p;
      o.dashed.push([x - s, y - s, h, x + s, y - s, h], [x + s, y - s, h, x + s, y + s, h], [x + s, y + s, h, x - s, y + s, h], [x - s, y + s, h, x - s, y - s, h]);
      if (res.p[2] > 1) o.dashed.push([x, y, e0, x, y, h]);
    }
    for (const l of extra.legs || []) o.lines.push(l);
    const pl = extra.plan || P.plan;
    if (pl) for (let i = 0; i + 1 < pl.points.length; i++) { const a = pl.points[i], b = pl.points[i + 1]; o.dashed.push([a[0], a[1], a[2] + e0, b[0], b[1], b[2] + e0]); }
    if (P.conn && P.a) o.marks.push([P.a.port.at[0], P.a.port.at[1], P.a.port.at[2] + e0, 140]);
    V.draw(o);
  }
  function tagText(res) {
    if (!res || res.mode === 'none') return '';
    if (res.mode === 'refused') return [res.tagName, res.text].filter(Boolean).join('\n');
    const bits = [t('mep.p3.height', { z: K.L(res.p[2]) })];
    if (res.words) bits.push(res.words);
    else if (res.snapPort) bits.push(t('mep.p3.snap.port', { name: res.name || res.snapPort.port.name }));
    else if (res.kind === 'end') bits.push(t('mep.p3.snap.end'));
    else if (res.kind === 'mid') bits.push(t('mep.p3.snap.mid'));
    else if (res.mode === 'riser' && res.name === 'level') bits.push(t('mep.p3.snap.level'));
    else if (res.mode === 'riser' && res.name === 'port') bits.push(t('mep.p3.snap.port', { name: '' }).replace(/:\s*$/, ''));
    return bits.join('  ');
  }
  const useRes = (res) => { R.snapPort = res?.snapPort || null; R.snapRun = res?.snapRun || null; };
  const in3d = {
    move(_, e) {
      P.ev = e || P.ev;
      if (!mine() || R.pts.length === 0 && !e) return;
      let res = resolve(e, null, P.vert && R.pts.length > 0, null, P.conn ? '*' : null);
      if (P.conn) res = connectHover(res);
      P.res = res;
      if (res.mode === 'none') { showTag('', null); overlay({}); return; }
      R.hover = [Math.round(res.p[0]), Math.round(res.p[1])];
      useRes(res);   // a refused thing is not snapped to (useRes takes nothing from it)
      showTag(tagText(res), e);
      overlay({ res });
    },
    click(_, e) { P.ev = e || P.ev; clickAt(e); },
    refuse(why, e) { P.ev = e || P.ev; clickAt(e); },   // looking along the floor: a vertical leg and a snap still work
  };
  function clickAt(e) {
    if (!mine() || !e) return;
    let res = resolve(e, null, P.vert && R.pts.length > 0, null, P.conn ? '*' : null);
    if (P.conn) { connectClick(connectHover(res)); return; }
    if (res.mode === 'refused') { host().status(t('mep.fit.refused', { why: res.text }), true); return; }   // nothing is drawn or joined there
    if (res.mode === 'none') { host().status(t('model.pick3d.err.level'), true); return; }
    const now = Date.now(), last = R.pts.at(-1);
    if (R.pts.length >= 2 && P.lastClick && now - P.lastClick.t < 500 && last && Math.hypot(res.p[0] - last[0], res.p[1] - last[1]) < 2 && Math.abs(res.p[2] - last[2]) < 2) { K.finish(); P.vert = false; reset(); return; }
    P.lastClick = { t: now };
    if (res.mode === 'riser') {
      const add = riserPoints(R.pts, res.z);
      if (!add.length) return;
      R.pts.push(...add); K.opts().z = res.z; P.vert = false; syncButton();
      host().status(t('mep.p3.vertical.off'));
    } else {
      useRes(res.mode === 'land' ? res : null);
      if (R.pts.length && res.mode === 'corner' && last && Math.hypot(res.p[0] - last[0], res.p[1] - last[1]) < 1) return;
      K.addPoint([res.p[0], res.p[1]]);
      if (R.pts.length) K.hint2();
    }
    replane(); P.res = null; overlay({});
    if (!R.pts.length) { P.vert = false; syncButton(); reset(); }
  }
  // ---- Connect two ports: pick a free port, then another; a square route is proposed (Enter draws it, Esc refuses) ----
  const freePort = (res) => res?.snapPort && res.snapPort.port.kind === K.kindNow() && K.EQ()?.ports3d?.(K.kindNow()).some((q) => q.port === res.snapPort.port && q.free);
  /** Connect mode: a free port of the right kind; once one is picked, a port whose system does not fit it is refused with the same words as everywhere else. */
  function connectHover(res) {
    if (!(res && res.mode === 'land' && freePort(res) && !(P.a && P.a.eq.guid === res.snapPort.eq.guid))) return { mode: 'none' };
    const why = P.a ? K.whyNot(res.snapPort.port.system, P.a.port.system) : null;
    return why ? { mode: 'refused', p: res.p, text: why, tagName: res.words } : res;
  }
  function setConnect(on) {
    P.conn = !!on; P.a = null; P.plan = null; P.alts = null; ALT.hide();
    for (const b of document.querySelectorAll('[data-mep-conn]')) b.setAttribute('aria-pressed', P.conn ? 'true' : 'false');
    if (on) { R.pts = []; R.ends = [null, null]; P.vert = false; syncButton(); }
    host().status(t(on ? 'mep.p3.conn.on' : 'mep.p3.conn.off'));
    overlay({});
  }
  function obstaclesFor(w, storey, skipIds) {
    try {
      const ifc = host().ifc?.(), model = host().model?.();
      if (!ifc || !model?.batches) return [];
      const toPlan = toPlanOf(ifc.api.GetCoordinationMatrix(model.modelID), w.storeyWorld(storey));
      return obstaclesFrom(model.batches, model.classOf, toPlan, { skip: (id) => skipIds.has(id) });
    } catch { return []; }
  }
  /** The other runs of the level as boxes (a leg and the half of its outside size), the soft obstacles the clash-free route keeps off. */
  function serviceBoxes(storey) {
    const out = [];
    for (const r of R.runs) {
      if (!r.verts || r.verts.length < 2 || (storey && r.storey && r.storey !== storey)) continue;
      const h = (r.sec?.od || r.sec?.w || 60) / 2;
      for (let i = 1; i < r.verts.length; i++) { const a = r.verts[i - 1], b = r.verts[i]; out.push({ min: [Math.min(a[0], b[0]) - h, Math.min(a[1], b[1]) - h, Math.min(a[2], b[2]) - h], max: [Math.max(a[0], b[0]) + h, Math.max(a[1], b[1]) + h, Math.max(a[2], b[2]) + h] }); }
    }
    return out;
  }
  function connectClick(res) {
    if (res.mode === 'refused') { host().status(t('mep.fit.refused', { why: res.text }), true); return; }
    if (res.mode === 'none') { host().status(t('mep.p3.conn.pick'), true); return; }
    const sp = res.snapPort;
    if (P.plan) { P.plan = null; P.a = null; }   // a click after a proposal starts another pair
    if (!P.a) { P.a = { eq: sp.eq, port: sp.port }; host().status(t('mep.p3.conn.second', { name: sp.port.name })); overlay({ res }); return; }
    const ed = A.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid);
    const skip = new Set([P.a.eq.id, sp.eq.id]);
    const plan = planConnect(w, { a: { eq: P.a.eq.guid, port: P.a.port.name }, b: { eq: sp.eq.guid, port: sp.port.name }, obstacles: obstaclesFor(w, sp.eq.storey, skip), insulation: K.kindNow() === 'pipe' ? specOfMaterial(P.a.port.mat || R.pipe.mat)?.insulation || 0 : 0, floor: 0, ceiling: A.level()?.height > 0 ? A.level().height : undefined, alternatives: true, services: serviceBoxes(sp.eq.storey) });
    if (!plan.ok && plan.error === 'mep.fit') { host().status(t('mep.fit.refused', { why: K.whyNot(plan.b, plan.a) }), true); P.a = null; overlay({}); return; }
    if (!plan.ok) { host().status(t('mep.p3.conn.fail', { why: t(/^mep\./.test(plan.error) ? plan.error : 'mep.ar.why.' + plan.error) }), true); P.a = null; overlay({}); return; }
    P.plan = { ...plan, portA: P.a.port, portB: sp.port };
    host().status(t('mep.p3.conn.found', { bends: plan.bends, len: K.L(plan.length) }));
    overlay({ plan: P.plan });
    P.alts = plan.alts?.ok && plan.alts.alternatives.length > 1 ? plan.alts.alternatives : null;   // FX.1357: more than one valid route: previews and a list to switch
    if (P.alts) ALT.show(P.alts, plan.size || 60);
  }
  function acceptConnect() {
    const pl = P.plan;
    if (!pl) return false;
    P.alts = null; ALT.hide();
    K.takeFromPort(pl.portA);
    R.pts = pl.points.map((q) => q.slice()); R.ends = pl.ends.slice();
    P.plan = null; P.a = null;
    K.finish();
    setConnect(false);
    return true;
  }
  function reset() { showTag('', null); P.res = null; overlay({}); replane(); }
  function replane() { if (mine()) { try { host().pointer3d?.(E() + (R.pts.length ? R.pts.at(-1)[2] : K.opts().z), in3d); } catch { /* no 3D view */ } } }
  function syncButton() { for (const b of document.querySelectorAll('[data-mep-vert]')) b.setAttribute('aria-pressed', P.vert ? 'true' : 'false'); }
  function setVertical(on) {
    if (on && !R.pts.length) { host().status(t('mep.p3.vertical.first'), true); return; }
    P.vert = !!on; syncButton();
    host().status(t(P.vert ? 'mep.p3.vertical.on' : 'mep.p3.vertical.off'));
    if (P.ev) in3d.move(null, P.ev);
  }
  // the ribbon layouts show the tool's options in a copy of the bar: one listener on the page catches the buttons of every copy
  function bindButton() {
    syncButton();
    for (const b of document.querySelectorAll('[data-mep-conn]')) b.setAttribute('aria-pressed', P.conn ? 'true' : 'false');
  }
  // ---- a chip of the Fittings panel dropped on a pipe: a valve goes in there (the pipe is split), a branch starts from it (the tee follows) ----
  /** The pipe run under the page point → { run, s (mm along it), p (level mm) } | null, on the 3D view or the plan. */
  function pipeUnder(e) {
    const V = view(), over = e.target, px = [e.clientX, e.clientY];
    let proj = null;
    if (V?.canvas && over === V.canvas) proj = (q) => V.project([q[0], q[1], E() + q[2]]);
    else { const pv = A.pv?.(); if (!pv?.canvas || over !== pv.canvas) return null; const r = pv.canvas.getBoundingClientRect(); proj = (q) => { const s = pv.toScreen([q[0], q[1]]); return { x: r.left + s.x, y: r.top + s.y }; }; }
    let best = null;
    for (const { r, pl } of R.runs.filter((x) => x.kind === 'pipe' && K.visible(x)).map((x) => ({ r: x, pl: x.verts.map((v) => [v[0], v[1], v[2] + K.elevOf(x.storey) - E()]) }))) {
      const hit = nearestOnPolyline(pl, proj, px, 14);
      if (!hit || (best && hit.d >= best.hit.d)) continue;
      best = { r, hit, pl };
    }
    if (!best) return null;
    let s = 0;
    for (let i = 0; i < best.hit.i; i++) s += Math.hypot(best.pl[i + 1][0] - best.pl[i][0], best.pl[i + 1][1] - best.pl[i][1], best.pl[i + 1][2] - best.pl[i][2]);
    const a = best.pl[best.hit.i], p = best.hit.p;
    s += Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]);
    return { run: best.r, s: Math.round(s * 10) / 10, p };
  }
  function dropOn(e) {
    const id = e.dataTransfer?.getData(DRAG_TYPE);
    if (!id) return;
    e.preventDefault(); e.stopPropagation();
    const hit = pipeUnder(e);
    if (!hit) { host().status(t('mep.err.nopipe'), true); return; }
    if (id === 'branch') {
      if (tool() !== 'pipe' || R.pts.length) return;
      R.snapPort = null; R.snapRun = { r: hit.run, z: hit.p[2], kind: 'mid' };
      K.addPoint([Math.round(hit.p[0]), Math.round(hit.p[1])]); replane(); overlay({});
      host().status(t('mep.drop.branch.started'));
      return;
    }
    if (!VALVE_KINDS[id] || INLINE[id]?.on !== 'pipe') return;
    if (!inlineFits(hit.run, { kind: id })) { host().status(t('mep.err.valve'), true); return; }
    K.commit(addValve(hit.run.guid, hit.s, id), { label: t('mep.valve.' + id), verb: t('model.verb.placed'), reselect: K.partKeys(hit.run.guid) });
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes(DRAG_TYPE)) { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; } }, true);
    document.addEventListener('drop', dropOn, true);
    document.addEventListener('click', (e) => {
      const b = e.target?.closest?.('[data-mep-fit]');
      if (b) { FIT.toggle(); for (const x of document.querySelectorAll('[data-mep-fit]')) x.setAttribute('aria-pressed', FIT.on() ? 'true' : 'false'); return; }
      const b2 = e.target?.closest?.('[data-mep-vert], [data-mep-conn]');
      if (!b2 || !mine()) return;
      if (b2.hasAttribute('data-mep-conn')) setConnect(!P.conn); else setVertical(!P.vert);
    });
  }

  // ---- editing a picked run ----
  const clearGrips = () => { if (G) { G = null; try { host().grips3d?.(null); } catch { /* none */ } } };
  function pickedRun() {
    let keys = [];
    try { keys = A.selectedKeys() || []; } catch { return null; }
    if (!keys.length) return null;
    const rs = new Set(keys.map((k) => K.runOfKey(k)?.guid));
    if (rs.size !== 1 || rs.has(undefined)) return null;
    return R.runs.find((r) => r.guid === [...rs][0]) || null;
  }
  function syncGrips() {
    if (typeof host().grips3d !== 'function') return;
    if (!ready()) { clearGrips(); return; }
    const r = !mine() || !R.pts.length ? pickedRun() : null;
    if (!r || !A.S.on || r.points.length < 2) { clearGrips(); return; }
    // positions as the pipe is (its fall applied): D = points + off
    const same = r.verts.length === r.points.length;
    const off = r.points.map((q, i) => (same ? r.verts[i][2] - q[2] : 0));
    const D = r.points.map((q, i) => [q[0], q[1], q[2] + off[i]]);
    const e1 = K.elevOf(r.storey), up = (q) => [q[0], q[1], q[2] + e1];
    const list = [];
    D.forEach((q, i) => list.push({ k: 'v', i, p: up(q), kind: 'corner' }));
    D.forEach((q, i) => list.push({ k: 'h', i, p: [q[0], q[1], q[2] + e1 + 320], kind: 'face' }));
    for (let i = 0; i + 1 < D.length; i++) list.push({ k: 's', i, p: up([(D[i][0] + D[i + 1][0]) / 2, (D[i][1] + D[i + 1][1]) / 2, (D[i][2] + D[i + 1][2]) / 2]), kind: 'edge' });
    // s-3355: a grip under each valve or damper of the run (beside a riser): drag it along the run
    (r.valves || []).forEach((v, i) => {
      const a = alongD(D, v.s);
      if (a) list.push({ k: 'i', i, p: [a.p[0] + (a.riser ? 320 : 0), a.p[1], a.p[2] + e1 - (a.riser ? 0 : 320)], kind: 'face' });
    });
    G = { guid: r.guid, e1, D, off, list, drag: null };
    const ok = host().grips3d(list.map((g) => ({ p: g.p, kind: g.kind })), {
      start: (i) => { G.drag = { i, pts: null, ends: null, snap: null, note: '' }; },
      move: (i, ray, e) => { if (G?.drag) dragTo(i, ray, e); },
      end: (i) => endDrag(i),
    });
    if (ok === false) G = null;
  }
  const Dpts = () => G.D.map((q) => q.slice());
  /** The point `s` mm along the corners `D` → { p, riser (that leg is vertical) } | null. */
  function alongD(D, s) {
    for (let k = 0, left = s; k + 1 < D.length; k++) {
      const a = D[k], b = D[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (left <= L || k + 2 === D.length) { const f = L ? Math.min(1, left / L) : 0; return { p: a.map((x, j) => x + (b[j] - x) * f), riser: Math.abs(b[2] - a[2]) > 0.7 * L }; }
      left -= L;
    }
    return null;
  }
  const inlineName = (v) => (v.fam ? familyById(v.fam)?.name || t('mep.oem.gone') : t('mep.valve.' + v.kind));
  /** s-3355: the valve grip being dragged: the place on the run under the pointer, in 10 mm steps. */
  function dragInline(g, ray, e) {
    const V = view(), run = R.runs.find((r) => r.guid === G.guid);
    if (!V || !e || !run?.valves[g.i]) return;
    const D = G.D, e1 = G.e1;
    const hit = nearestOnPolyline(D.map((q) => [q[0], q[1], q[2] + e1]), (q) => V.project(q), [e.clientX, e.clientY], 1e9);
    if (!hit) return;
    // the leg by the screen, the place on it by the pointer's ray (a screen fraction is off under perspective)
    const at = D[hit.i], to = D[hit.i + 1], L = Math.hypot(to[0] - at[0], to[1] - at[1], to[2] - at[2]);
    if (!(L > 0)) return;
    const u = [(to[0] - at[0]) / L, (to[1] - at[1]) / L, (to[2] - at[2]) / L], q = rayLineParam(ray, [at[0], at[1], at[2] + e1], u);
    if (q === null) return;
    const along = Math.max(0, Math.min(L, q));
    let s = along;
    for (let k = 0; k < hit.i; k++) s += Math.hypot(D[k + 1][0] - D[k][0], D[k + 1][1] - D[k][1], D[k + 1][2] - D[k][2]);
    G.drag.s = Math.round(s / 10) * 10;
    V.draw({ lines: [], dashed: [], marks: [[at[0] + u[0] * along, at[1] + u[1] * along, at[2] + e1 + u[2] * along, 160]] });
    showTag(t('mep.valve.at', { kind: inlineName(run.valves[g.i]), at: K.L(G.drag.s) }), e);
  }
  function dragTo(i, ray, e) {
    const g = G.list[i], dr = G.drag, e1 = G.e1;
    dr.refused = null;
    if (g.k === 'i') { dragInline(g, ray, e); return; }
    const D0 = Dpts();
    let nd = D0, snap = null;
    if (g.k === 'v' || g.k === 'h') {
      const q = D0[g.i];
      const heightOnly = g.k === 'h' || vHeld || P.vert;
      if (heightOnly) {
        const t0 = rayLineParam(ray, [q[0], q[1], 0], [0, 0, 1]);
        if (t0 === null) return;
        let z = t0 - e1;
        const V = view();
        if (V && e) {   // snap the height to a level, a port or a corner within a few pixels
          const proj = (p) => V.project([p[0], p[1], e1 + p[2]]), py = e.clientY;
          let bd = 10;
          for (const h of [...levelHeights().map((x) => x + E() - e1), ...cands(G.guid).map((c) => c.p[2] + E() - e1)]) { const s = proj([q[0], q[1], h]); if (s && Math.abs(s.y - py) < bd) { bd = Math.abs(s.y - py); z = h; } }
        }
        nd = moveVertex(D0, g.i, [q[0], q[1], R10(z)]);
      } else {
        const runSys = R.runs.find((r) => r.guid === G.guid)?.system;
        const res = e ? resolve(e, G.guid, false, q, runSys || '*') : { mode: 'none' };
        dr.refused = res.mode === 'refused' ? res.text : null;   // a system that does not fit: not snapped to, and the drop is refused
        let to;
        if (res.mode === 'land') { to = [res.p[0], res.p[1], res.p[2] + E() - e1]; snap = res; }
        else { const xy = rayZ(ray, q[2] + e1); if (!xy) return; const s = free2d(xy); to = [Math.round(s.p[0]), Math.round(s.p[1]), q[2]]; }
        nd = moveVertex(D0, g.i, to);
      }
    } else {   // a leg: slide it
      const a = D0[g.i], b = D0[g.i + 1], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      const dir = slideDir(D0, g.i);
      if (dir) { const t0 = rayLineParam(ray, [mid[0], mid[1], mid[2] + e1], dir); if (t0 === null) return; nd = slideLeg(D0, g.i, dir, t0); }
      else { const xy = rayZ(ray, mid[2] + e1); if (!xy) return; nd = D0.map((q, k) => (k === g.i || k === g.i + 1 ? [q[0] + xy[0] - mid[0], q[1] + xy[1] - mid[1], q[2]] : q)); }
    }
    dr.pts = nd; dr.snap = snap;
    const lines = [];
    for (let k = 0; k + 1 < nd.length; k++) lines.push([nd[k][0], nd[k][1], nd[k][2] + e1, nd[k + 1][0], nd[k + 1][1], nd[k + 1][2] + e1]);
    const V = view();
    V?.draw({ lines: [], dashed: lines, marks: nd.map((q) => [q[0], q[1], q[2] + e1, 70]).concat(snap ? [[snap.p[0], snap.p[1], snap.p[2] + E(), 130]] : []) });
    const moved = g.k === 'v' || g.k === 'h' ? nd[g.i] : [(nd[g.i][0] + nd[g.i + 1][0]) / 2, (nd[g.i][1] + nd[g.i + 1][1]) / 2, (nd[g.i][2] + nd[g.i + 1][2]) / 2];
    showTag(t('mep.p3.height', { z: K.L(moved[2]) }) + (snap?.words ? '  ' + snap.words : snap?.snapPort ? '  ' + t('mep.p3.snap.port', { name: snap.name || snap.snapPort.port.name }) : '') + (dr.refused ? '\n' + dr.refused : ''), e);
  }
  function endDrag(i) {
    const dr = G?.drag, g = G?.list[i], run = G && R.runs.find((r) => r.guid === G.guid);
    showTag('', null); view()?.draw(null);
    if (G) G.drag = null;
    if (g?.k === 'i') {
      const v = run?.valves[g.i];
      if (v && Number.isFinite(dr?.s) && Math.abs(dr.s - v.s) >= 1) K.commit(moveValve(run.guid, g.i, dr.s), { label: inlineName(v), verb: t('model.verb.changed'), reselect: K.partKeys(run.guid) });
      return;
    }
    if (!dr?.pts || !run || !g) return;
    if (dr.refused) { host().status(t('mep.fit.refused', { why: dr.refused }), true); return; }   // dropped on a system that does not fit: nothing changes
    const old = run.points, off = G.off;
    const pts = dr.pts.map((q, k) => [R10(q[0]), R10(q[1]), R10(q[2] - off[k])]);
    if (pts.every((q, k) => Math.hypot(q[0] - old[k][0], q[1] - old[k][1], q[2] - old[k][2]) < 1)) return;
    let { ends, released } = releaseEnds(run.ends || [null, null], pts, old.map((q) => q));
    const k = g.k === 'v' && (g.i === 0 || g.i === pts.length - 1) ? (g.i ? 1 : 0) : -1;
    if (k >= 0 && dr.snap?.snapPort) { ends = ends.slice(); ends[k] = { eq: dr.snap.snapPort.eq.guid, port: dr.snap.snapPort.port.name }; released = released.filter((x) => x !== k); }
    K.commit(changeRun(run.guid, { points: pts, ends }), { label: t(runWordKey(run)), verb: t('model.verb.changed'), reselect: K.partKeys(run.guid) });
    if (released.length) A.host.status(t('mep.p3.released'));
  }

  // ---- hooks for mep-ui.js ----
  const keyState = (down) => (e) => { if (e.key === 'v' || e.key === 'V') { const tg = e.target; if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) return; vHeld = down; } };
  if (typeof window !== 'undefined') { window.addEventListener('keydown', keyState(true), true); window.addEventListener('keyup', keyState(false), true); window.addEventListener('blur', () => { vHeld = false; }); }
  // The ribbon layouts switch model-ui's letter keys off (the layout's own command line takes them): V and C reach this tool through its own listener there
  const keyApi = (e) => {
    if (!mine()) return false;
    if (P.plan && P.alts && ALT.on()) {   // FX.1357: 1 to 5 or Tab switches the route that Enter will draw
      if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) return ALT.pick(Number(e.key) - 1) || true;
      if (e.key === 'Tab') return ALT.step(e.shiftKey ? -1 : 1) || true;
    }
    if (P.plan && e.key === 'Enter') return acceptConnect();
    if ((e.key === 'c' || e.key === 'C') && !e.ctrlKey && !e.metaKey && !e.altKey && !R.pts.length) { setConnect(!P.conn); return true; }
    if ((e.key === 'v' || e.key === 'V') && !e.ctrlKey && !e.metaKey && !e.altKey) { if (P.conn) return true; setVertical(!P.vert); return true; }
    return false;
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', (e) => {
      if (!A.S.on || (!A.root.classList.contains('ws-active') && !P.alts) || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.shiftKey) return;
      if (!['v', 'V', 'c', 'C'].includes(e.key) && !(P.alts && (/^[1-9]$/.test(e.key) || e.key === 'Tab'))) return;
      const tg = e.target;
      if (tg?.closest?.('input, textarea, select, [contenteditable="true"], dialog, [data-help-panel], [data-app-settings]') || document.querySelector('dialog[open]')) return;
      if (keyApi(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  }
  return {
    state: P,
    /** the tool changed: take or give back the 3D pointer */
    toolChanged(name) {
      if (name !== 'pipe') { FIT.hide(); for (const x of document.querySelectorAll('[data-mep-fit]')) x.setAttribute('aria-pressed', 'false'); }
      if (P.conn) setConnect(false);
      P.vert = false; syncButton(); P.res = null;
      const on = name === 'pipe' || name === 'duct';
      // the Modify commands clear the pointer on every tool change; take it after them
      setTimeout(() => {
        if (mine()) { replane(); P.on = true; }
        else if (P.on) { P.on = false; clearDraw(); showTag('', null); }
        syncGrips();
      }, 0);
      if (!on) clearDraw();
    },
    refresh() { bindButton(); if (mine() && !R.pts.length) replane(); syncGrips(); },
    picked() { syncGrips(); FIT.refresh(); },
    key(e) { return keyApi(e); },
    escape() { const had = !!(P.plan || P.a); P.plan = null; P.a = null; P.alts = null; ALT.hide(); P.vert = false; syncButton(); reset(); if (had) host().status(t('mep.p3.conn.refused')); return had; },
    redraw() { replane(); if (mine() && P.ev) in3d.move(null, P.ev); },
    // test hooks
    resolve, cands, gripList: () => G?.list || null, dragTo: (i, ray, e) => { if (G) { G.drag = { i }; dragTo(i, ray, e); } }, endDrag,
  };
}
