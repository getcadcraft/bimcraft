/* SPDX-License-Identifier: Apache-2.0 */
/**
 * opening-kinds-ui.js: the settings of a door's or window's kind (0.14 MW.221) in the Door and Window tools' options row and in
 * Properties, and the roof window in the plan: where it would go, placing it, its dashed outline, picking, changing and deleting.
 * mountOpeningKinds(modelUi) adds the extension; mui-openings.js asks it (roofHover, roofOverlay, roofPlace) when the Window tool
 * holds a roof window. The engine is opening-kinds.js and roof-window.js.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { fmtLen, parseLen, isMetric } from './model-units.js';
import { unitFmt } from './object-units.js';   // 0.13 MU.3: units per object
import { openingType, ROOF_WINDOW } from './opening-types.js';
import { hasGlass, BAR_WIDTH, PIVOT_OFFSET, BLADE_PITCH, PANELS, TRACK_BEYOND, GARAGE_WIDTHS } from './opening-kinds.js';
import { ModelWriter } from './model-write.js';
import { roofPlans, faceAt } from './res-dormer.js';
import { readRoofWindows, roofWindowGeometry, placeRoofWindow, changeRoofWindow, removeRoofWindows } from './roof-window.js';

/** The settings a kind shows: { k, label, kind: 'count' | 'len' | 'choice', start, min, max, options }. */
export function fieldsOf(type) {
  const out = [];
  if (!type) return out;
  if (type.pivot) out.push({ k: 'pivot', label: 'okind.pivot', kind: 'len', start: PIVOT_OFFSET, min: 20 });
  if (type.revolving) out.push({ k: 'wings', label: 'okind.wings', kind: 'choice', start: 4, options: [[3, '3'], [4, '4']] });
  if (type.louvred) {
    out.push({ k: 'blades', label: 'okind.blades', kind: 'count', start: 0, max: 60 }, { k: 'pitch', label: 'okind.pitch', kind: 'len', start: BLADE_PITCH, min: 30 });
    if (type.kind === 'window') out.push({ k: 'fill', label: 'okind.fill', kind: 'choice', start: 'glass', options: [['glass', 'okind.fill.glass'], ['solid', 'okind.fill.solid']] });
  }
  if (type.garage) out.push({ k: 'panels', label: 'okind.panels', kind: 'count', start: PANELS, min: 1, max: 8 }, { k: 'track', label: 'okind.track', kind: 'len', start: TRACK_BEYOND, min: 0 });
  if (hasGlass(type)) out.push({ k: 'barsAcross', label: 'okind.bars.across', kind: 'count', start: 0, max: 8 }, { k: 'barsUp', label: 'okind.bars.up', kind: 'count', start: 0, max: 8 }, { k: 'barWidth', label: 'okind.bars.width', kind: 'len', start: BAR_WIDTH, min: 5 });
  return out;
}

export function mountOpeningKinds(modelUi) {
  let A = null, cache = null;
  const U = () => A.units();
  const L = (mm) => fmtLen(mm, U());

  /** The input of one setting: `value` shown, set(v) on a good change. `units`: the picked opening's own (MU.3), else the drawing's. */
  function input(f, value, attr, set, units = U()) {
    if (f.kind === 'choice') {
      const s = el('select', { className: 'bc-mb-select field-cc', [attr]: f.k, 'aria-label': t(f.label) }, ...f.options.map(([v, k]) => el('option', { value: String(v), selected: String(v) === String(value ?? f.start) }, /^okind\./.test(k) ? t(k) : k)));
      s.addEventListener('change', () => set(typeof f.start === 'number' ? Number(s.value) : s.value));
      return s;
    }
    const v = value ?? f.start;
    const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 5, value: f.kind === 'len' ? unitFmt(units, U(), L)(v) : String(v), [attr]: f.k, 'aria-label': t(f.label) });
    i.addEventListener('change', () => {
      const n = f.kind === 'len' ? parseLen(i.value, units) : Number(i.value.trim() === '' ? NaN : i.value);
      if (!Number.isFinite(n) || n < (f.min ?? 0) || n > (f.max ?? 1e5) || (f.kind === 'count' && !Number.isInteger(n))) { A.host.status(t('model.err.length'), true); i.value = i.defaultValue; return; }
      i.defaultValue = i.value;
      set(n);
    });
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } });
    return i;
  }

  // ---------------------------------------------------------------------------------------- the tools' options row
  function toolRow(kind) {
    const row = A.root.querySelector(`[data-mopts="${kind}"]`), o = A.S.open[kind];
    if (!row || !o) return;
    let box = row.querySelector('[data-okind-row]');
    if (!box) {
      box = el('span', { className: 'bc-okind', 'data-okind-row': kind });
      box.style.display = 'contents';
      row.append(box);
      // the Type list's own handler runs first (it is on the list itself), then this one redraws for the new kind
      row.addEventListener('change', (e) => { if (e.target.matches('[data-model-otype]')) { toolRow(kind); if (o.typeKey === ROOF_WINDOW.key) A.host.status(t('roofwin.hint')); } else if (e.target.matches('[data-model-ow]')) toolRow(kind); });
    }
    const type = o.lib ? null : openingType(o.typeKey), kids = [];
    const roof = !!type?.roof;
    for (const sel of ['[data-model-osill]', '[data-model-osize]']) { const x = row.querySelector(sel); if (x) x.closest('label').hidden = roof; }
    for (const sel of ['[data-model-opv]', '[data-model-flip]']) { const x = row.querySelector(sel); if (x && roof) x.hidden = true; else if (x && sel === '[data-model-opv]') x.hidden = false; }
    if (type?.garage) {
      const m = isMetric(U()) ? 0 : 1, which = Object.entries(GARAGE_WIDTHS).find(([, w]) => Math.abs(o.width - w[m]) < 1)?.[0] || 'free';
      const s = el('select', { className: 'bc-mb-select field-cc', 'data-okind-garage': '', 'aria-label': t('okind.garage.size'), title: t('okind.garage.note') },
        ...['single', 'double', 'free'].map((k) => el('option', { value: k, selected: k === which }, t('okind.garage.' + k))));
      s.addEventListener('change', () => {
        if (s.value === 'free') return;
        o.width = GARAGE_WIDTHS[s.value][m];
        const w = row.querySelector('[data-model-ow]'); if (w) w.value = L(o.width);
        A.drawOverlay();
      });
      kids.push(el('label', {}, el('span', {}, t('okind.garage.size')), ' ', s));
    }
    for (const f of fieldsOf(type)) {
      if (f.k === 'barWidth' && !(o.detail?.barsAcross || o.detail?.barsUp)) continue;
      kids.push(el('label', {}, el('span', {}, t(f.label)), ' ', input(f, o.detail?.[f.k], 'data-okind', (v) => { o.detail = { ...(o.detail || {}), [f.k]: v }; if (f.k.startsWith('bars')) toolRow(kind); A.drawOverlay(); })));
    }
    box.replaceChildren(...kids);
  }

  // ---------------------------------------------------------------------------------------- roof windows in the plan
  /** The roofs seen from the level shown (the level that carries them, or the level whose walls they stand on) and their windows. */
  function here() {
    const e = A?.ed();
    if (!e || !A.S.data) return { plans: [], windows: [] };
    if (cache?.data !== A.S.data || cache.level !== A.S.level) {
      let plans = [], windows = [];
      try {
        const w = new ModelWriter(e.W, e.api, e.mid), lv = A.S.data.levels.find((l) => l.id === A.S.level);
        plans = roofPlans(w).filter((p) => p.roof.storey === A.S.level || p.wallsLv.guid === lv?.guid);
        windows = readRoofWindows(w).map((x) => {
          const rp = plans.find((p) => p.roof.guid === x.roof);
          if (!rp) return null;
          const G = roofWindowGeometry(rp.plan, rp.roof.thickness, x);
          return { ...x, quad: G.error ? null : G.quad };
        }).filter(Boolean);
      } catch (err) { console.error(err); }
      cache = { data: A.S.data, level: A.S.level, plans, windows };
    }
    return cache;
  }
  const segs = (q) => q.map((p, i) => [p[0], p[1], q[(i + 1) % q.length][0], q[(i + 1) % q.length][1]]);
  const byKey = (key) => here().windows.find((x) => A.kb() + x.id === key) || null;

  const ext = {
    toolChanged(name) { if (name === 'door' || name === 'window') toolRow(name); },
    refresh() { cache = null; if (A.S.tool === 'door' || A.S.tool === 'window') toolRow(A.S.tool); },
    // 0.14 MW.221: asked by mui-openings.js while the Window tool holds a roof window
    roofHover(p) {
      const o = A.S.open.window;
      for (const rp of here().plans) {
        if (!faceAt(rp.plan, p)) continue;
        const G = roofWindowGeometry(rp.plan, rp.roof.thickness, { at: p, width: o.width, height: o.height });
        return { roof: rp.roof.guid, at: p, G, ok: !G.error };
      }
      return { roof: '', at: p, G: { error: 'roofwin.err.noface' }, ok: false };
    },
    roofOverlay(h, o) {
      if (h.G.error) { o.hud = { p: h.at, text: t(h.G.error) }; return; }
      o.walls.push(h.G.quad);
      const s = A.S.open.window;
      o.hud = { p: h.at, text: t('model.ot.win-roof') + '  ' + L(s.width) + ' × ' + L(s.height) };
    },
    roofPlace(h) {
      const o = A.S.open.window;
      if (!h.ok) { A.host.status(t(h.G.error), true); return; }
      A.commit(placeRoofWindow({ roof: h.roof, at: h.at, width: o.width, height: o.height, detail: o.detail }), { label: t('model.ot.win-roof'), verb: t('model.verb.placed') });
    },
    scene(scene) {
      if (A.S.kind === 'rcp') return;
      // overhead: dashed, with the line across it that says which way is up the slope
      for (const x of here().windows) if (x.quad) {
        const q = x.quad, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], bottom = mid(q[0], q[1]);
        scene.symbols.push({ key: A.kb() + x.id, dashed: segs(q), thin: [[q[3][0], q[3][1], ...bottom], [q[2][0], q[2][1], ...bottom]], poly: q, roof: true });
      }
    },
    ownKeys(set, k) { for (const x of here().windows) set.add(k + x.id); },
    pick(key) { const x = byKey(key); return x ? { kind: 'roofwin', guid: x.guid, label: t('model.ot.win-roof'), x } : null; },
    props(list, kit) {
      if (!list.every((q) => q.kind === 'roofwin') || list.length !== 1) return null;
      const x = list[0].x, run = (ch) => A.commit(changeRoofWindow(x.guid, ch), { label: t('model.ot.win-roof'), verb: t('model.verb.changed'), select: kit.keys });
      kit.field(t('model.ot.width'), kit.lenInput(x.width, 'data-mp-rww', (mm) => run({ width: mm }), { min: 300 }));
      kit.field(t('model.ot.height'), kit.lenInput(x.height, 'data-mp-rwh', (mm) => run({ height: mm }), { min: 300 }));
      for (const f of fieldsOf(ROOF_WINDOW)) kit.field(t(f.label), input(f, x.detail?.[f.k], 'data-mp-okind', (v) => run({ detail: { [f.k]: v } }), kit.units));
      kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub' }, t('okind.copy.note')));
      return { title: t('model.ot.win-roof') };
    },
    remove: (list) => removeRoofWindows(list.map((q) => q.guid)),
    openingProps(o, kit) {
      if (o.library) return;
      const type = openingType(o.typeKey), fields = fieldsOf(type);
      if (!fields.length) return;
      kit.rows.push(el('dt', { className: 'bc-mp-wide bc-mp-head', 'data-mp-okind-head': '' }, t('okind.title')), el('dd', { className: 'bc-mp-wide' }, ''));
      for (const f of fields) kit.field(t(f.label), input(f, o.detail?.[f.k] ?? (type.garage && !o.detail && f.k === 'panels' ? 1 : undefined), 'data-mp-okind', (v) => kit.run({ detail: { [f.k]: v } }), kit.units));
    },
  };
  A = modelUi.extend(ext);
  return { ext };
}
