/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-shape-ui.js — the wall Shape tools on the page (0.9 WT.6, session walls-09), through model-ui.js `extend()`. With ONE drawn wall
 * picked, Properties gets a Shape part (`[data-wshape]`, added under the wall's own rows):
 *   Attach top / Attach base   [data-ws-attachtop] / [data-ws-attachbase]  a roof, floor or ceiling of the model (none = its own height)
 *   Slant                      [data-ws-slant] none | single | double, angles [data-ws-slantl] [data-ws-slantr] (degrees from vertical,
 *                              + leans to the wall's left)
 *   Profile…                   [data-ws-profile] a dialog of along / height rows for the top line and the bottom line ([data-ws-prow]); Reset
 *   Openings                   each of the wall's openings (no door or window) with its offset, width, sill, height and Remove; Add opening
 * One undo step each. The plan shows a gap where an opening reaches the plan's cut. The ops are wall-shape.js. Test hook:
 * window.bimcraftWallShape = { bounds(keys), keyOf(id), readShape, readWallOpenings }.
 */
import { setWallBaseOnGround, readBaseOnGround, GROUND_STEP, setWallShape, readShape, attachChoices, readWallOpenings, addWallOpening, changeWallOpening, removeWallOpenings, planOutline } from './wall-shape.js';
import { ModelWriter } from './model-write.js';
import { wallPieces } from './model-plan.js';
import { openingFields } from './wall-opening-ui.js';   // MW.266: head, reveal, lintel, change
import { clearRun } from './model-openings.js';
import { wallPlanEdges } from './wall-plan-graphics.js';
import { fmtLen, parseLen, lenWhy } from './model-units.js';
import { el } from './ui-util.js';

export function mountWallShape(modelUi) {
  let A = null, cached = { data: null, list: [] };
  const t = (k, v) => A.t('wshape.' + k, v);
  const writer = () => { const ed = A.ed(); return ed ? new ModelWriter(ed.W, ed.api, ed.mid) : null; };
  const L = (mm) => fmtLen(mm, A.units());
  const openings = () => {
    if (cached.data !== A.S.data) { const w = writer(); cached = { data: A.S.data, list: w ? safe(() => readWallOpenings(w, A.S.data?.walls || undefined), []) : [] }; }
    return cached.list;
  };
  const meta = () => ({ label: A.t('model.wall'), verb: A.t('model.verb.changed'), select: A.selectedKeys() });
  const run = (opFn) => A.commit(opFn, meta());

  A = modelUi.extend({
    tools: [],
    wallProps: (w0, kit) => wallProps(w0, kit),
    // a gap in the plan where a wall opening reaches the cut (the doors' and windows' gaps are cut by model-ui.js already)
    // walls-shape-10: a slanted wall is drawn where the plan cuts it (its outline moved over by tan(angle) × the cut's height above its
    // base, a double slant narrower too); its outline at the floor goes with the thin lines of what lies below the cut. Joins, grips
    // and dimensions stay at the base.
    scene(scene) {
      const ops = openings();
      if (!scene.walls) return;
      const byGuid = new Map((A.S.data?.walls || []).map((w) => [w.guid, w]));
      const leaning = scene.walls.some((row) => byGuid.get(row.guid)?.shape?.slant);
      if (!ops.length && !leaning) return;
      const w = leaning ? writer() : null, shapeCache = {}, cutZ = scene.cutZ ?? 1200;
      let cut = false;
      for (const row of scene.walls) {
        const wall = byGuid.get(row.guid), mine = ops.filter((o) => o.wallGuid === row.guid);
        if (!wall) continue;
        const rel = mine.map((o) => ({ offset: o.offset, width: o.width, sill: o.sill, height: o.height, head: o.head }));
        if (w && wall.shape?.slant && row.poly?.length) {
          const base = A.S.outlines?.get(wall.guid) || row.poly, at = safe(() => planOutline(w, wall, base, cutZ, shapeCache), base);
          if (at !== base) {
            const doors = (A.S.data?.openings || []).filter((o) => o.wall === wall.id).map((o) => ({ offset: o.offset, width: o.width, sill: o.sill, height: o.height }));
            row.basePoly = base; row.poly = at; row.pieces = wallPieces(wall, at, [...doors, ...rel], cutZ);
            delete row.layers; delete row.boundaries;   // the layers are worked out at the floor: a leaning wall shows its envelope at the cut
            (scene.below ||= []).push({ key: row.key, segs: base.flatMap((p, i) => { const q = base[(i + 1) % base.length]; return [p[0], p[1], q[0], q[1]]; }) });
            cut = true;
            continue;
          }
        }
        if (!mine.length || !row.pieces?.length) continue;
        row.pieces = row.pieces.flatMap((p) => wallPieces(wall, p, rel, cutZ));
        cut = true;
      }
      if (cut) scene.wallEdges = wallPlanEdges(scene.walls);
    },
  });

  // ---- Properties: the Shape part under one picked wall's rows ----
  /** model-ui.js propsBlock calls this for ONE picked drawn wall, after its own rows (kit: rows, field, el, …). */
  function wallProps(w0, kit) {
    const wall = (A.S.data?.walls || []).find((x) => x.guid === w0.guid) || w0;
    const rows = kit.rows, F = kit.len || L, U = kit.units || A.units();   // 0.13 MU.3: the wall's own units
    const field = (label, ...kids) => rows.push(el('dt', {}, label), el('dd', {}, ...kids));
    rows.push(el('dt', { className: 'bc-mp-wide', 'data-wshape': '' }, el('strong', {}, t('title'))), el('dd', { className: 'bc-mp-wide' }));
    const sh = readShape(wall), w = writer(), choices = w ? safe(() => attachChoices(w, wall), []) : [];
    const sel = (attr, opts, value, onPick) => { const s = el('select', { className: 'bc-mb-select field-cc', [attr]: '' }, ...opts.map(([v, l]) => el('option', { value: v, selected: v === value }, l))); s.addEventListener('change', () => onPick(s.value)); return s; };
    field(t('attachtop'), sel('data-ws-attachtop', [['', t('own')], ...choices.filter((c) => c.top).map((c) => [c.guid, c.label])], sh.attachTop, (v) => run(setWallShape(wall.guid, { attachTop: v }))));
    field(t('attachbase'), sel('data-ws-attachbase', [['', t('own')], ...choices.filter((c) => c.base).map((c) => [c.guid, c.label])], sh.attachBase, (v) => run(setWallShape(wall.guid, { attachBase: v }))));
    // slant
    const kind = !sh.slant ? 'none' : sh.slant.length === 2 ? 'double' : 'single';
    const num = (attr, v) => { const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 5, value: Number.isFinite(v) ? String(Math.round(v * 100) / 100) : '', [attr]: '' }); return i; };
    const sl = num('data-ws-slantl', sh.slant?.[0]), sr = num('data-ws-slantr', sh.slant?.[1] ?? sh.slant?.[0]);
    const kindSel = sel('data-ws-slant', [['none', t('slant.none')], ['single', t('slant.single')], ['double', t('slant.double')]], kind, () => show());
    const show = () => { sl.hidden = kindSel.value === 'none'; sr.hidden = kindSel.value !== 'double'; if (kindSel.value === 'none' && sh.slant) apply(); };
    const apply = () => {
      if (kindSel.value === 'none') { run(setWallShape(wall.guid, { slant: null })); return; }
      const a = parseFloat(sl.value), b = parseFloat(sr.value);
      if (!Number.isFinite(a) || (kindSel.value === 'double' && !Number.isFinite(b))) { A.host.status(t('err.slant'), true); return; }
      run(setWallShape(wall.guid, { slant: kindSel.value === 'double' ? [a, b] : [a] }));
    };
    for (const i of [sl, sr]) { i.addEventListener('change', apply); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } }); }
    field(t('slant'), kindSel, ' ', sl, ' ', sr, el('span', { className: 'bc-sub' }, ' ' + t('slant.deg')));
    sl.hidden = kind === 'none'; sr.hidden = kind !== 'double';
    // profile
    const pb = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ws-profile': '' }, t(sh.profile ? 'profile.edit' : 'profile.add'));
    pb.addEventListener('click', () => profileDialog(wall, sh, F, U));
    field(t('profile'), pb, sh.profile ? el('span', { className: 'bc-sub' }, ' ' + t('profile.set')) : null);
    // MW.516: the underside follows the ground (stepped), kept right when the ground changes
    {
      const imperial = ['ftin', 'ft', 'in'].includes(A.units()), st = w ? safe(() => readBaseOnGround(w, wall), { onGround: false, step: GROUND_STEP }) : { onGround: false, step: GROUND_STEP };
      const stepMm = st.onGround ? st.step : (imperial ? 8 * 25.4 : GROUND_STEP);
      const cb = el('input', { type: 'checkbox', checked: st.onGround, 'data-ws-onground': '' }), si = el('input', { type: 'text', className: 'bc-input bc-num', size: 6, value: F(stepMm), 'data-ws-groundstep': '' });
      const go = () => { const mm = parseLen(si.value, U); if (!Number.isFinite(mm) || mm < 20) { A.host.status(t('err.step'), true); si.value = F(stepMm); return; } run(setWallBaseOnGround(wall.guid, { onGround: cb.checked, step: mm })); };
      cb.addEventListener('change', go); si.addEventListener('change', () => { if (cb.checked) go(); });
      field(t('onground'), cb, ' ', el('span', { className: 'bc-sub' }, t('onground.step') + ' '), si);
    }
    // openings
    const mine = openings().filter((o) => o.wallGuid === wall.guid);
    const list = el('ul', { className: 'bc-ws-openings', 'data-ws-openings': '' }, ...mine.map((o) => openingRow(wall, o, F, U)));
    const add = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ws-addopen': '' }, t('opening.add'));
    add.addEventListener('click', () => {
      const height = Math.min(2100, wall.height - 50), [s0, s1] = clearRun(A.S.data?.walls || [], wall, { sill: wall.baseOffset, height });
      const width = Math.min(900, s1 - s0 - 100), offset = Math.max(s0, Math.min(s1 - width, (wall.len - width) / 2));   // clear of joining walls
      run(addWallOpening({ wall: wall.guid, offset, width, height, sill: wall.baseOffset }));
    });
    rows.push(el('dt', { className: 'bc-mp-wide' }, t('openings')), el('dd', { className: 'bc-mp-wide' }, list, add));
  }
  const extraCtx = (fmt, units) => ({ t, units: () => units, fmt, run, say: (m, bad = false) => A.host.status(m, bad), change: (guid, kind) => window.bimcraftOpeningChange?.run(kind, guid) });
  function openingRow(wall, o, F, U) {
    // MW.1653: repeated from the host wall: shown, not edited here
    if (o.from) return el('li', { 'data-ws-opening': o.guid, 'data-ws-derived': '' }, t('opening.offset') + ' ' + F(o.offset) + ', ' + t('opening.width') + ' ' + F(o.width) + ', ' + t('opening.sill') + ' ' + F(o.sill) + ', ' + t('opening.height') + ' ' + F(o.height), el('div', { className: 'bc-muted' }, A.t('hostwall.opening')));
    const inp = (attr, v, key) => {
      const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 6, value: F(v), [attr]: '', 'aria-label': t('opening.' + key) });
      i.addEventListener('change', () => { const mm = parseLen(i.value, U); if (!Number.isFinite(mm)) { A.host.status(lenWhy(A.t), true); i.value = i.defaultValue; return; } run(changeWallOpening(o.guid, { [key]: mm })); });
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } });
      return el('label', { className: 'bc-mb-field' }, t('opening.' + key) + ' ', i);
    };
    const rm = el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'data-ws-rmopen': '' }, t('opening.remove'));
    rm.addEventListener('click', () => run(removeWallOpenings([o.guid])));
    return el('li', { 'data-ws-opening': o.guid }, inp('data-ws-ooff', o.offset, 'offset'), ' ', inp('data-ws-ow', o.width, 'width'), ' ', inp('data-ws-osill', o.sill, 'sill'), ' ', inp('data-ws-oh', o.height, 'height'), ' ', rm,
      el('div', { className: 'bc-ws-extras', 'data-oh-extras': '' }, ...openingFields(extraCtx(F, U), wall, o)));
  }
  function profileDialog(wall, sh, F, U) {
    const lines = { top: sh.profile?.top || [[0, wall.height], [wall.len, wall.height]], bottom: sh.profile?.bottom || null };
    const table = (key) => {
      const body = el('tbody', {});
      const addRow = (s, z) => {
        const tr = el('tr', { 'data-ws-prow': key }, el('td', {}, el('input', { type: 'text', className: 'bc-input bc-num', size: 8, value: F(s), 'data-ws-ps': '', 'aria-label': t('profile.along') })),
          el('td', {}, el('input', { type: 'text', className: 'bc-input bc-num', size: 8, value: F(z), 'data-ws-pz': '', 'aria-label': t('profile.height') })),
          el('td', {}, el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', onClick: () => tr.remove() }, t('profile.rowremove'))));
        body.append(tr);
      };
      for (const [s, z] of lines[key] || []) addRow(s, z);
      // a row left as shown keeps its exact value: two points of a step stand closer than the shown rounding
      for (const i of body.querySelectorAll('[data-ws-ps], [data-ws-pz]')) i.dataset.shown = i.value;
      let k = 0;
      for (const i of body.querySelectorAll('[data-ws-ps], [data-ws-pz]')) { i.dataset.mm = String(lines[key][k >> 1][k & 1]); k++; }
      const more = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ws-paddrow': key, onClick: () => addRow(wall.len, key === 'top' ? wall.height : 0) }, t('profile.rowadd'));
      return [el('h3', { className: 'bc-h' }, t('profile.' + key)), el('table', { className: 'bc-ws-ptable' }, el('thead', {}, el('tr', {}, el('th', {}, t('profile.along')), el('th', {}, t('profile.height')), el('th', {}))), body), more];
    };
    const read = (dlg, key) => {
      const out = [];
      for (const tr of dlg.querySelectorAll(`[data-ws-prow="${key}"]`)) {
        const exact = (i) => (i.dataset.shown === i.value ? Number(i.dataset.mm) : parseLen(i.value, U));
        const s = exact(tr.querySelector('[data-ws-ps]')), z = exact(tr.querySelector('[data-ws-pz]'));
        if (!Number.isFinite(s) || !Number.isFinite(z)) return undefined;
        out.push([s, z]);
      }
      out.sort((p, q) => p[0] - q[0]);
      return out.length >= 2 ? out : out.length ? undefined : null;
    };
    const say = el('p', { role: 'status', 'data-ws-psay': '' });
    const dlg = el('dialog', { className: 'bc-dialog bc-dialog-wide', 'aria-label': t('profile'), 'data-ws-pdialog': '' }, el('h2', {}, t('profile')), el('p', {}, t('profile.lede', { len: F(wall.len) })), ...table('top'), ...table('bottom'), say);
    const ok = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-ws-psave': '' }, t('profile.save'));
    const reset = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ws-preset': '' }, t('profile.reset'));
    const close = el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: () => dlg.close() }, A.t('dimension.close'));
    ok.addEventListener('click', () => {
      const top = read(dlg, 'top'), bottom = read(dlg, 'bottom');
      if (top === undefined || bottom === undefined) { say.textContent = t('err.profile'); return; }
      dlg.close(); run(setWallShape(wall.guid, { profile: top || bottom ? { top, bottom } : null }));
    });
    reset.addEventListener('click', () => { dlg.close(); run(setWallShape(wall.guid, { profile: null })); });
    dlg.append(el('p', {}, ok, ' ', reset, ' ', close));
    dlg.addEventListener('close', () => dlg.remove());
    A.root.append(dlg); dlg.showModal();
  }
  if (typeof window !== 'undefined') window.bimcraftWallShape = { bounds: (keys) => A.host.viewer?.()?.keyBounds?.(new Set(keys)) || null, keyOf: (id) => A.kb() + id, readShape, readWallOpenings: () => { const w = writer(); return w ? readWallOpenings(w) : []; } };
  return {};
}
function safe(fn, dflt) { try { return fn(); } catch (e) { return dflt; } }
