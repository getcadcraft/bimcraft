/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hangers-ui.js — the "Hangers and duct supports" section of the Plant panel and what it does in the model (FX.855). makeHangers holds the actions the
 * commands and the panel share; mountHangers draws the section. Pipe supports of one run stay in supports-ui.js (FX.746): a shared hanger counts there
 * as a support of every run it carries (span check, automatic placement, pipe stress restraints).
 */
import { t } from './core.js';
import { withSlope } from './runs.js';
import { runLength } from './supports.js';
import { maxSpan, spanCheck } from './support-place.js';
import { makeDesign } from './design-store.js';
import { propsFor } from './span-material.js';
import { pipeSize } from '../../../mep/tables.js';
import { RHO, WET, ROD_PITCH, ROD_FUB, unitMass, given } from './hanger-calc.js';
import { ARRANGEMENTS, DEFAULT_PARTS, cleanDef, build, stationsFor, signature, marksFor } from './hanger-geom.js';
import { analyse, cleanSettings, SETTINGS } from './hanger-check.js';
import { writeHanger, readHangers, removeHangers, flagOrphan, setMark, geomKey } from './hanger-model.js';
import { sheetsOf, partsCsv, scheduleCsv, checkLines, stateText, kN } from './hanger-sheet.js';
import { sheetDwg, workbook, partsSheets, hangerScheduleSheets } from './support-export.js';   // FX.894: DWG and Excel

export const PARTS_DEFAULT = { arr: 'auto', top: '', floor: 0, gap: 100, side: 'left', ...DEFAULT_PARTS };

export function makeHangers(api, say, problemsSource = null) {
  const hasWrite = () => typeof api.model?.write === 'function' && typeof api.model?.read === 'function' && !!api.model.current?.();
  const stored = (k, d) => { try { const v = api.storage.get(k); return v === undefined || v === null ? d : v; } catch { return d; } };
  /** Every pipe and duct run, with what a hanger needs of it. Cable trays and conduits are drawn as ducts of their own systems. */
  const runs = () => {
    let raw = [];
    try { raw = typeof api.mep?.runs === 'function' ? api.mep.runs() : []; } catch { return []; }
    return raw.map((r) => {
      if (!r || !Array.isArray(r.points) || r.points.length < 2) return null;
      const points = withSlope(r.points.map((q) => [Number(q[0]), Number(q[1]), Number(q[2]) || 0]), Number(r.slope) || 0);
      if (points.length < 2) return null;
      const base = { guid: String(r.guid), storey: r.storey || '', kind: r.kind === 'duct' ? 'duct' : 'pipe', system: String(r.system || ''), mat: String(r.mat || ''), cls: String(r.cls || ''), size: String(r.size || ''), points,
        insulation: Math.max(0, Number(r.insulation) || 0), valves: Array.isArray(r.valves) ? r.valves : [] };
      if (base.kind === 'duct') return { ...base, shape: r.shape || 'rect', w: Number(r.w) || 0, h: Number(r.shape === 'round' ? r.w : r.h) || 0, flex: !!r.flex, carrier: r.system === 'tray' || r.system === 'conduit' };
      const ps = pipeSize(base.mat, base.cls, base.size);
      return { ...base, od: ps ? ps.od * 25.4 : 60, wall: ps ? ps.wall * 25.4 : 0 };
    }).filter(Boolean);
  };
  const names = (rs = runs()) => new Map(rs.map((r, i) => [r.guid, r.kind === 'pipe'
    ? t('hg.run.pipe', { n: i + 1, size: r.size, mat: r.mat, system: r.system })
    : t('hg.run.duct', { n: i + 1, size: r.shape === 'round' ? 'Ø' + Math.round(r.w) : Math.round(r.w) + ' x ' + Math.round(r.h), system: r.system })]));
  const list = () => { if (!hasWrite()) return []; try { return api.model.read((w) => readHangers(w)) || []; } catch { return []; } };
  const D = makeDesign(api);   // FX.894 (iii): the hanger limits and parts live in the model file; the browser's copy is the old home and the fallback
  const plain = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const settings = () => cleanSettings(D.get('hg', stored('hanger-settings', {})));
  const parts = () => { const p = plain(D.get('parts', stored('hanger-parts', {}))); return { ...PARTS_DEFAULT, ...p, channel: { ...DEFAULT_PARTS.channel, ...plain(p.channel) }, rod: { ...DEFAULT_PARTS.rod, ...plain(p.rod) } }; };
  const levelTop = (storey) => { try { const l = api.model.levels?.().find((x) => x.guid === storey); return l && l.height > 0 ? l.height : 3500; } catch { return 3500; } };
  const sig = () => JSON.stringify(runs().map((r) => [r.guid, r.points, r.size, r.shape, r.w, r.h, r.insulation]));
  let lastRuns = null, banners = [];
  const ST = () => (typeof window !== 'undefined' ? window.ccStale : null);

  const C = {
    hasWrite, runs, names, list, settings, parts,
    open: new Set(), ticked: new Set(),
    saveSettings(patch) { const v = { ...plain(D.get('hg', stored('hanger-settings', {}))), ...patch }; if (!hasWrite()) api.storage.set('hanger-settings', v); return D.set('hg', v, t('hg.write.settings')); },
    saveParts(patch) { const v = { ...parts(), ...patch }; if (!hasWrite()) api.storage.set('hanger-parts', v); return D.set('parts', v, t('hg.write.parts')); },
    levelTop,
    analyse(rs = runs(), supports = C.supports()) { return analyse({ runs: rs, hangers: list().filter((h) => !h.orphan), supports, settings: settings() }); },
    /** The pipe supports of FX.746 (given by main.js): they take their share of a run's weight too. */
    supports: () => [],
    /** The hangers as supports of each run they carry: [{ guid, run, s, type, params, hanger: true }]. */
    stations() {
      const byGuid = new Map(runs().map((r) => [r.guid, r])), out = [];
      for (const h of list()) {
        if (h.orphan) continue;
        const g = build(h.def, byGuid);
        if (g.ok) for (const s of g.services) out.push({ guid: 'hanger:' + h.guid + ':' + s.guid, run: s.guid, s: s.s, type: h.def.arr === 'wall' || h.def.arr === 'floor' ? 'sliding' : 'hanger', params: {}, hanger: true });
      }
      return out;
    },
    /** The longest spacing a run allows (mm), or null when the person has to type it. Steel pipe: the beam formula of the pipe supports, capped by their own largest spacing. */
    spanOf(run, S = settings(), steelSpan = {}) {
      if (run.kind === 'duct') return given(S.ductSpacing);
      const cap = given(S.maxSpacing);
      // FX.894 (ii): steel, copper and plastic pipe take the beam formula (copper and plastic with their own values, span-material.js); any other material takes the typed spacing only
      const mp = propsFor(run.mat, steelSpan.over);
      if (!mp || !(run.wall > 0)) return cap;
      const contents = S.contents === '' ? (WET.includes(run.system) ? RHO.water : 0) : S.contents;
      const m = unitMass(run, { ...S, kgm: {} });
      const other = mp.group !== 'steel';
      const L = maxSpan({ od: run.od, wall: run.wall, contentsRho: contents, insulation: m.parts.insulation, ...(other ? { rho: mp.rho, E: mp.Eeff, Sh: mp.Sh } : {}) }, steelSpan).L;
      return cap ? Math.min(cap, L) : L;
    },
    steelSpan: () => ({}),
    /** A definition for a station, from the panel's parts. Throws with the reason when it cannot stand there. */
    defFor(station, rs, arr = null) {
      const P = parts(), byGuid = new Map(rs.map((r) => [r.guid, r])), anchor = byGuid.get(station.run);
      if (!anchor) throw new Error(t('hg.err.norun'));
      let a = arr || P.arr;
      if (a === 'auto') a = station.runs.length === 1 && anchor.kind === 'pipe' ? 'rod' : 'trapeze';
      const def = cleanDef({ ...P, arr: a, run: station.run, s: station.s, runs: station.runs, top: given(P.top) ?? levelTop(anchor.storey), floor: Number(P.floor) || 0 });
      if (a === 'wall') {
        const probe = build({ ...def, arr: 'trapeze', top: 1e8 }, byGuid);
        if (!probe.ok) throw new Error(t('hg.err.' + probe.error));
        const gap = Math.max(0, Number(P.gap) || 0);
        def.wallV = P.side === 'right' ? Math.min(...probe.services.map((s) => s.v - s.hw)) - gap : Math.max(...probe.services.map((s) => s.v + s.hw)) + gap;
      }
      const g = build(def, byGuid);
      if (!g.ok) throw new Error(t('hg.err.' + g.error));
      if (g.missing.length) throw new Error(t('hg.err.notacross', { names: g.missing.map((x) => names(rs).get(x) || x).join(', ') }));
      return { def, geom: g };
    },
    /** Give every hanger its mark (hangers made alike share one). Inside a write. */
    remark(w, rs) {
      const byGuid = new Map(rs.map((r) => [r.guid, r]));
      const all = readHangers(w).map((h) => ({ ...h, geom: build(h.def, byGuid) })).filter((h) => h.geom.ok).sort((a, b) => (a.def.run < b.def.run ? -1 : a.def.run > b.def.run ? 1 : a.def.s - b.def.s));
      for (const m of marksFor(all.map((h) => ({ ...h, sig: signature(h.geom, h.def) })))) if (m.mark !== m.def.mark) setMark(w, m, m.mark);
    },
    /** Add hangers (one undo step). items: [{ def, geom }] → guids. */
    async add(items) {
      if (!hasWrite()) throw new Error(t('need.write'));
      if (!items.length) throw new Error(t('hg.err.nothing'));
      const rs = runs();
      const r = await api.model.write(t('hg.write', { n: items.length }), (w) => { const g = items.map((x) => writeHanger(w, x).guid); C.remark(w, rs); return g; });
      lastRuns = sig();
      C.check(); C.changed();
      return r.value || [];
    },
    /** One hanger at distance s along the first run, carrying all the given runs. */
    async addAt(guids, s, arr = null) {
      const rs = runs(), anchor = rs.find((r) => r.guid === guids[0]);
      if (!anchor) throw new Error(t('hg.err.pick'));
      if (!(s >= 0) || s > runLength(anchor.points) + 1) throw new Error(t('sup.err.past', { len: Math.round(runLength(anchor.points)) }));
      return C.add([C.defFor({ run: anchor.guid, s, runs: guids }, rs, arr)]);
    },
    /** Hangers along the given runs, shared where they run side by side. → { added, skipped: [names], refused: [reasons] } */
    async place(guids, arr = null) {
      const rs = runs(), S = settings(), chosen = rs.filter((r) => guids.includes(r.guid));
      if (!chosen.length) throw new Error(t('hg.err.pick'));
      const steel = C.steelSpan();
      const { stations, skipped } = stationsFor(chosen, { spanOf: (r) => C.spanOf(r, S, steel), width: S.width });
      const have = C.stations(), items = [], refused = new Set();
      const near = (st) => { const byGuid = new Map(rs.map((r) => [r.guid, r])); const g = build(cleanDef({ arr: 'trapeze', run: st.run, s: st.s, runs: st.runs, top: 1e8 }), byGuid); return g.ok && g.services.every((sv) => have.some((h) => h.run === sv.guid && Math.abs(h.s - sv.s) < 300)); };
      for (const st of stations) {
        if (near(st)) continue;
        try { items.push(C.defFor(st, rs, arr)); } catch (e) { refused.add(e.message); }
      }
      if (items.length) await C.add(items);
      return { added: items.length, skipped: skipped.map((g) => names(rs).get(g)), refused: [...refused] };
    },
    async remove(guids) {
      if (!hasWrite()) throw new Error(t('need.write'));
      const rs = runs();
      await api.model.write(t('hg.remove', { n: guids.length }), (w) => { removeHangers(w, readHangers(w).filter((h) => guids.includes(h.guid))); C.remark(w, rs); });
      C.check(); C.changed();
    },
    /** Rebuild every hanger on the runs as they are now (one undo step, only when something differs). → { moved, orphans } */
    async update() {
      const out = { moved: 0, orphans: 0 };
      if (!hasWrite()) throw new Error(t('need.write'));
      const have = list();
      if (!have.length) return out;
      const rs = runs(), byGuid = new Map(rs.map((r) => [r.guid, r]));
      const plan = have.map((h) => ({ h, g: build(h.def, byGuid) }));
      const todo = plan.filter(({ h, g }) => (g.ok ? h.orphan || h.geomKey !== geomKey(g, h.def) : !h.orphan));
      out.orphans = plan.filter((x) => !x.g.ok).length;
      lastRuns = sig();
      if (todo.length) {
        await api.model.write(t('hg.update'), (w) => {
          for (const { h, g } of todo) {
            const now = readHangers(w).find((x) => x.guid === h.guid);
            if (!now) continue;
            if (!g.ok) { flagOrphan(w, now.id, true); continue; }
            removeHangers(w, [now]);
            writeHanger(w, { def: now.def, geom: g, guid: h.guid });
          }
          C.remark(w, rs);
        });
        out.moved = todo.filter((x) => x.g.ok).length;
      }
      C.check(); C.changed();
      return out;
    },
    /** The panel's channel, rod and anchor choices on every hanger (one undo step). */
    async applyParts() {
      if (!hasWrite()) throw new Error(t('need.write'));
      const P = parts(), rs = runs(), byGuid = new Map(rs.map((r) => [r.guid, r]));
      let n = 0;
      await api.model.write(t('hg.apply'), (w) => {
        n = 0;
        for (const h of readHangers(w)) {
          const def = cleanDef({ ...h.def, channel: P.channel, rod: P.rod, anchors: P.anchors, plateA: P.plateA, plateN: P.plateN });
          const g = build(def, byGuid);
          if (!g.ok) continue;
          removeHangers(w, [h]); writeHanger(w, { def, geom: g, guid: h.guid }); n++;
        }
        C.remark(w, rs);
      });
      C.check(); C.changed();
      return n;
    },
    /** Hangers over a limit or lost, and gaps over the spacing on the runs they carry → Problems. */
    check() {
      const out = [];
      if (!hasWrite()) return out;
      const have = list(), rs = runs(), nm = names(rs);
      if (have.length) {
        for (const h of C.analyse(rs)) {
          const mark = h.def.mark || h.guid.slice(0, 6);
          if (!h.geom.ok) out.push({ id: 'hg:' + h.guid, code: 'hanger.lost', severity: 'warning', text: t('hg.problem.lost', { mark, why: t('hg.err.' + h.geom.error) }), about: [{ kind: 'support', id: h.guid, label: mark }] });
          else if (h.check.state === 'over') out.push({ id: 'hg:' + h.guid, code: 'hanger.over', severity: 'error', text: t('hg.problem.over', { mark, util: Math.round(h.check.util * 100) }), about: [{ kind: 'support', id: h.guid, label: mark }] });
        }
        for (const h of have) if (h.orphan) out.push({ id: 'hgo:' + h.guid, code: 'hanger.lost', severity: 'warning', text: t('hg.problem.lost', { mark: h.def.mark, why: t('hg.err.past') }), about: [{ kind: 'support', id: h.guid, label: h.def.mark }] });
        const stations = C.stations(), S = settings(), steel = C.steelSpan();
        for (const run of rs) {
          const mine = stations.filter((x) => x.run === run.guid), span = mine.length ? C.spanOf(run, S, steel) : null;
          if (!span) continue;
          spanCheck(run, [...mine, ...C.supports().filter((x) => x.run === run.guid)], span).forEach((g, i) => out.push({ id: 'hgs:' + run.guid + ':' + i, code: 'hanger.span', severity: 'warning', text: t('sup.problem.span', { run: nm.get(run.guid), s0: Math.round(g.s0), s1: Math.round(g.s1), gap: Math.round(g.gap), span: Math.round(g.span) }), about: [{ kind: 'run', id: run.guid, label: nm.get(run.guid) }] }));
        }
      }
      try { problemsSource?.set(out); } catch { /* no Problems here */ }
      return out;
    },
    drawings() {
      const rs = runs(), a = C.analyse(rs), nm = names(rs);
      const o = { names: nm, project: (api.model.current()?.name || '').replace(/\.[^.]+$/, ''), date: new Date().toISOString().slice(0, 10), settings: settings() };
      return { n: a.filter((h) => h.geom.ok).length, sheets: sheetsOf(a, o), parts: partsCsv(a), schedule: scheduleCsv(a, o), xl: [...partsSheets(a), ...hangerScheduleSheets(a, o)] };
    },
    changed() { try { C.refreshView?.(); } catch { /* panel gone */ } C.refreshStale(); },
    // --- out of date (FX.894 iv; SG-2463's window.ccStale, dev builds with the "whatcan" flag; absent = nothing is marked) ---
    /** Everything the hanger drawings, the lists and the report come from: the runs, the hangers and their definitions, the limits and the parts. */
    designInputs() { return { runs: runs().map((r) => [r.guid, r.points, r.size, r.shape, r.w, r.h, r.insulation, r.mat, r.cls]), hangers: list().map((h) => [h.guid, h.def, h.orphan]), settings: settings(), parts: parts() }; },
    markMade(key) { const S = ST(); if (S) { S.mark('plant.' + key, C.designInputs()); C.refreshStale(); } },
    /** A notice that shows while what was made under `key` no longer matches the model; its button makes it again. → element or null */
    staleBanner(key, text, button, regenerate) { const S = ST(); if (!S) return null; const b = S.banner('plant.' + key, { inputs: () => C.designInputs(), text, button, regenerate }); banners.push(b); return b; },
    resetBanners() { banners = []; },
    refreshStale() { for (const b of banners) { try { b.refresh(); } catch { /* gone */ } } },
    runsChanged() { const s = sig(), was = lastRuns; lastRuns = s; return was !== s; },
  };
  return C;
}

/** The section. el(tag, attrs, …kids), section(title, body) and download come from main.js. */
export function mountHangers(ctx) {
  const { el, section, C, say, download } = ctx;
  const msg = el('div', { class: 'plant-hg-out', 'aria-live': 'polite', 'data-plant-hg-out': '' });
  const tell = (text) => { msg.replaceChildren(el('p', {}, text)); say(text); };
  const guard = (fn) => async () => { try { await fn(); } catch (e) { tell(e.message); } };
  const button = (label, attr, fn) => el('button', { type: 'button', class: 'btn-line btn-sm-cc', [attr]: '', on: { click: guard(fn) } }, label);
  const row = (...kids) => el('div', { style: 'display:flex;gap:0.25rem;flex-wrap:wrap;margin:0.25rem 0;align-items:flex-end' }, ...kids);
  const label = (text, input) => el('label', { style: 'display:flex;flex-direction:column;font-size:0.75rem;max-width:11rem' }, text, input);
  const fold = (key, title, ...kids) => {
    const d = el('details', { 'data-plant-hg-fold': key }, el('summary', {}, title), ...kids);
    d.open = C.open.has(key);
    d.addEventListener('toggle', () => { if (d.open) C.open.add(key); else C.open.delete(key); });
    return d;
  };
  /** A number box bound to a setting ('s') or a part value ('p', with a path such as channel.h). Blank stays blank: "not given". */
  const field = (src, path, text, extra = {}) => {
    const [a, b] = path.split('.'), obj = src === 's' ? C.settings() : C.parts(), val = b ? obj[a][b] : obj[a];
    const input = el('input', { type: extra.type || 'number', step: 'any', name: 'hg-' + path.replace('.', '-'), 'aria-label': text, value: val === undefined || val === null ? '' : String(val), placeholder: extra.ph || '', style: 'width:' + (extra.w || '6rem') });
    input.addEventListener('change', () => {
      const v = input.value.trim() === '' ? '' : extra.type === 'text' ? input.value : Number(input.value);
      if (src === 's') C.saveSettings({ [a]: v }); else if (b) C.saveParts({ [a]: { ...C.parts()[a], [b]: v } }); else C.saveParts({ [a]: v });
      C.check(); refresh();
    });
    return label(text, input);
  };
  const choice = (src, path, text, options) => {
    const [a, b] = path.split('.'), obj = src === 's' ? C.settings() : C.parts(), val = b ? obj[a][b] : obj[a];
    const sel = el('select', { name: 'hg-' + path.replace('.', '-'), class: 'select-cc', 'aria-label': text }, ...options.map(([v, name]) => el('option', { value: v }, name)));
    sel.value = String(val);
    sel.addEventListener('change', () => { const v = sel.value; if (src === 's') C.saveSettings({ [a]: v }); else if (b) C.saveParts({ [a]: { ...C.parts()[a], [b]: v } }); else C.saveParts({ [a]: v }); C.check(); refresh(); });
    return label(text, sel);
  };
  const tick = (checked, text, name, fn) => { const box = el('input', { type: 'checkbox', name }); box.checked = checked; box.addEventListener('change', () => fn(box.checked)); return el('label', { style: 'display:flex;gap:0.25rem;font-size:0.75rem;align-items:flex-start' }, box, el('span', {}, text)); };

  const runHost = el('div', { 'data-plant-hg-runs': '' }), tableHost = el('div', { 'data-plant-hg-tablehost': '' }), detail = el('div', { 'data-plant-hg-detail': '' });
  let picked = null;
  const buildRuns = () => {
    const rs = C.runs(), nm = C.names(rs), S = C.settings();
    if (!rs.length) return [el('p', {}, t('hg.noruns'))];
    return rs.map((r) => {
      const m = unitMass(r, S), weight = m.kgm === null ? t('hg.run.needs', { what: m.missing.map((x) => t('hg.miss.' + x)).join('; ') }) : t(m.override ? 'hg.run.kgm.own' : 'hg.run.kgm', { kgm: m.kgm.toFixed(2) });
      const own = el('input', { type: 'number', step: 'any', name: 'hg-kgm', 'data-run': r.guid, placeholder: t('hg.run.own'), 'aria-label': t('hg.run.own') + ' ' + nm.get(r.guid), value: S.kgm[r.guid] ? String(S.kgm[r.guid]) : '', style: 'width:6rem' });
      own.addEventListener('change', () => { const kgm = { ...C.settings().kgm }; if (given(own.value)) kgm[r.guid] = Number(own.value); else delete kgm[r.guid]; C.saveSettings({ kgm }); C.check(); refresh(); });
      return el('div', { style: 'display:flex;gap:0.25rem;align-items:center;justify-content:space-between;margin:0.125rem 0', 'data-hg-run': r.guid },
        tick(C.ticked.has(r.guid), nm.get(r.guid) + ' — ' + weight, 'hg-run', (on) => { if (on) C.ticked.add(r.guid); else C.ticked.delete(r.guid); }), own);
    });
  };
  const buildTable = () => {
    const rs = C.runs(), nm = C.names(rs), a = C.analyse(rs), lost = C.list().filter((h) => h.orphan);
    if (!a.length && !lost.length) return [el('p', {}, t('hg.empty'))];
    const rows = [...a, ...lost.map((h) => ({ ...h, geom: { ok: false, error: 'past', services: [] }, check: null }))].sort((x, y) => (x.def.mark || '').localeCompare(y.def.mark || '', 'en', { numeric: true }));
    return [el('table', { class: 'plant-table', 'data-plant-hg-table': '', style: 'width:100%;font-size:0.75rem;border-collapse:collapse;margin:0.5rem 0' },
      el('thead', {}, el('tr', {}, ...['hg.col.mark', 'hg.col.arr', 'hg.col.carries', 'hg.col.load', 'hg.col.result', ''].map((k) => el('th', { style: 'text-align:left;padding:0.125rem 0.25rem' }, k ? t(k) : '')))),
      el('tbody', {}, ...rows.map((h) => el('tr', { 'data-hg-guid': h.guid, 'data-hg-state': h.check?.state || 'lost' },
        el('td', {}, el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-hg-show': h.guid, 'aria-label': t('hg.show', { mark: h.def.mark }), on: { click: () => { picked = h.guid; showDetail(); } } }, h.def.mark || '?')),
        el('td', {}, t('hg.arr.' + h.def.arr)), el('td', {}, h.geom.services.map((s) => nm.get(s.guid)?.split(':')[0] || '?').join(', ')),
        el('td', {}, h.check ? kN(h.check.total) + ' kN' : ''), el('td', {}, stateText(h)),
        el('td', {}, el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'aria-label': t('btn.remove'), 'data-hg-remove': h.guid, on: { click: guard(async () => { await C.remove([h.guid]); }) } }, '×'))))))];
  };
  function showDetail() {
    const h = picked && C.analyse().find((x) => x.guid === picked);
    if (!h || !h.check) { detail.replaceChildren(); return; }
    detail.replaceChildren(el('h4', {}, t('hg.detail', { mark: h.def.mark, arr: t('hg.arr.' + h.def.arr) })), el('ul', { 'data-plant-hg-lines': '' }, ...checkLines(h.check, h.def).map((x) => el('li', {}, x))));
  }
  function refresh() { runHost.replaceChildren(...buildRuns()); tableHost.replaceChildren(...buildTable()); showDetail(); }
  C.refreshView = refresh;
  const ticked = () => { const order = C.runs().map((r) => r.guid); return order.filter((g) => C.ticked.has(g)); };
  const along = el('input', { type: 'number', step: 'any', name: 'hg-s', placeholder: t('hg.s'), 'aria-label': t('hg.s'), style: 'width:7rem' });
  const files = (fn, key) => guard(async () => { const d = C.drawings(); if (!d.n) throw new Error(t('hg.empty')); await fn(d); if (key) C.markMade(key); });
  C.resetBanners();
  const staleTimer = setInterval(() => { if (!tableHost.isConnected && tableHost.dataset.seen) { clearInterval(staleTimer); return; } if (tableHost.isConnected) tableHost.dataset.seen = '1'; C.refreshStale(); }, 1500);
  const drawStale = C.staleBanner('hgdrawings', t('hg.stale.drawings'), t('hg.stale.drawings.go'), async () => { files((d) => { d.sheets.forEach((s, i) => setTimeout(() => download('hanger-' + s.mark + '.svg', s.svg, 'image/svg+xml'), i * 250)); tell(t('hg.draw.done', { n: d.sheets.length })); }, 'hgdrawings')(); });
  const partsStale = C.staleBanner('hgparts', t('hg.stale.parts'), t('hg.stale.parts.go'), async () => { files((d) => download('hanger-parts.csv', '\ufeff' + d.parts, 'text/csv'), 'hgparts')(); });
  const schedStale = C.staleBanner('hgschedule', t('hg.stale.schedule'), t('hg.stale.schedule.go'), async () => { files((d) => download('hanger-schedule.csv', '\ufeff' + d.schedule, 'text/csv'), 'hgschedule')(); });
  const rodSizes = Object.keys(ROD_PITCH).map((x) => [x, x]), classes = Object.keys(ROD_FUB).map((x) => [x, x]);
  const S = C.settings(), P = C.parts();

  refresh();
  const body = [
    el('p', {}, t('hg.intro')),
    runHost,
    row(choice('p', 'arr', t('hg.arr'), ['auto', ...ARRANGEMENTS].map((a) => [a, t('hg.arr.' + a)])), along,
      button(t('hg.add'), 'data-plant-hg-add', async () => { const g = ticked(); if (!g.length) throw new Error(t('hg.err.pick')); if (along.value === '') throw new Error(t('hg.err.s')); await C.addAt(g, Number(along.value)); tell(t('hg.added')); })),
    row(button(t('hg.place'), 'data-plant-hg-place', async () => {
      const r = await C.place(ticked());
      const extra = [r.skipped.length ? t('hg.place.skipped', { names: r.skipped.join(', ') }) : '', ...r.refused].filter(Boolean).join(' ');
      tell(t('hg.placed', { n: r.added }) + (extra ? ' ' + extra : ''));
    }), button(t('hg.check'), 'data-plant-hg-check', async () => { const p = C.check(); refresh(); tell(p.length ? t('hg.check.found', { n: p.length, first: p[0].text }) : t('hg.check.clean')); })),
    msg,
    tableHost, detail,
    row(button(t('hg.update'), 'data-plant-hg-update', async () => { const r = await C.update(); tell(t('hg.updated', { moved: r.moved, orphans: r.orphans })); }),
      button(t('hg.apply'), 'data-plant-hg-apply', async () => { tell(t('hg.applied', { n: await C.applyParts() })); })),
    fold('where', t('hg.fold.where'), row(field('p', 'top', t('hg.top'), { ph: t('hg.top.ph') }), field('p', 'floor', t('hg.floor')), field('p', 'clear', t('hg.clear')), field('p', 'inset', t('hg.inset'))),
      row(field('p', 'gap', t('hg.gap')), choice('p', 'side', t('hg.side'), [['left', t('hg.side.left')], ['right', t('hg.side.right')]]))),
    fold('parts', t('hg.fold.parts'), el('p', { class: 'plant-note' }, t('hg.parts.note')),
      row(field('p', 'channel.name', t('hg.ch.name'), { type: 'text', w: '9rem' }), field('p', 'channel.h', t('hg.ch.h'), { w: '4.5rem' }), field('p', 'channel.b', t('hg.ch.b'), { w: '4.5rem' }), field('p', 'channel.c', t('hg.ch.c'), { w: '4.5rem' }), field('p', 'channel.t', t('hg.ch.t'), { w: '4.5rem' })),
      row(field('p', 'channel.I', t('hg.ch.I'), { ph: t('hg.gross') }), field('p', 'channel.W', t('hg.ch.W'), { ph: t('hg.gross') }), field('p', 'channel.kgm', t('hg.ch.kgm'), { ph: t('hg.gross') })),
      row(choice('p', 'rod.size', t('hg.rod.size'), rodSizes), choice('p', 'rod.cls', t('hg.rod.cls'), classes), field('p', 'anchors', t('hg.anchors')), field('p', 'plateA', t('hg.plateA')), field('p', 'plateN', t('hg.plateN'))),
      tick(P.rod.cut !== false, t('hg.rod.cut'), 'hg-rod-cut', (on) => { C.saveParts({ rod: { ...C.parts().rod, cut: on } }); C.check(); refresh(); })),
    fold('weights', t('hg.fold.weights'), el('p', { class: 'plant-note' }, t('hg.weights.note')),
      row(field('s', 'contents', t('hg.set.contents'), { ph: t('hg.set.contents.ph') }), field('s', 'insRho', t('hg.set.insRho')), field('s', 'sheetT', t('hg.set.sheetT')), field('s', 'sheetRho', t('hg.set.sheetRho')), field('s', 'sheetExtra', t('hg.set.sheetExtra'))),
      row(field('s', 'rhoPvc', t('hg.set.rhoPvc')), field('s', 'rhoPex', t('hg.set.rhoPex')), field('s', 'valveKg', t('hg.set.valveKg')),
        choice('s', 'method', t('hg.set.method'), [['auto', t('hg.method.auto')], ['tributary', t('hg.method.tributary')], ['continuous', t('hg.method.continuous')]])),
      tick(S.held, t('hg.set.held'), 'hg-held', (on) => { C.saveSettings({ held: on }); C.check(); refresh(); })),
    fold('limits', t('hg.fold.limits'), el('p', { class: 'plant-note' }, t('hg.limits.note')),
      row(field('s', 'maxSpacing', t('hg.set.maxSpacing')), field('s', 'ductSpacing', t('hg.set.ductSpacing')), field('s', 'width', t('hg.set.width'))),
      row(field('s', 'fy', t('hg.set.fy')), field('s', 'deflRatio', t('hg.set.deflRatio')), field('s', 'gammaG', t('hg.set.gammaG')), field('s', 'gammaM0', t('hg.set.gammaM0')), field('s', 'gammaM2', t('hg.set.gammaM2'))),
      row(field('s', 'anchorName', t('hg.set.anchorName'), { type: 'text', w: '9rem' }), field('s', 'anchorN', t('hg.set.anchorN')), field('s', 'anchorV', t('hg.set.anchorV')), field('s', 'connCap', t('hg.set.connCap')), field('s', 'clampCap', t('hg.set.clampCap'))),
      row(choice('s', 'curve', t('hg.set.curve'), ['a0', 'a', 'b', 'c', 'd'].map((x) => [x, x])), field('s', 'K', t('hg.set.K')))),
    el('h4', {}, t('sup.draw.title')),
    row(el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-hg-svg': '', on: { click: files((d) => { d.sheets.forEach((s, i) => setTimeout(() => download('hanger-' + s.mark + '.svg', s.svg, 'image/svg+xml'), i * 250)); tell(t('hg.draw.done', { n: d.sheets.length })); }, 'hgdrawings') } }, t('sup.draw.svg')),
      el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-hg-dxf': '', on: { click: files((d) => { d.sheets.forEach((s, i) => setTimeout(() => download('hanger-' + s.mark + '.dxf', s.dxf, 'application/dxf'), i * 250)); tell(t('hg.draw.done', { n: d.sheets.length })); }, 'hgdrawings') } }, t('sup.draw.dxf')),
      el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-hg-dwg': '', on: { click: files(async (d) => { for (const [i, s] of d.sheets.entries()) { const f = await sheetDwg(s); setTimeout(() => download('hanger-' + s.mark + '.' + f.ext, f.bytes, f.mime), i * 250); } tell(t('hg.draw.done', { n: d.sheets.length })); }, 'hgdrawings') } }, t('hg.draw.dwg')),
      el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-hg-xlsx': '', on: { click: files(async (d) => { download('hanger-parts-and-schedule.xlsx', await workbook(d.xl, { title: 'Hangers' }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); tell(t('hg.draw.xlsx.done', { n: d.n })); }, 'hgparts') } }, t('hg.draw.xlsx')),
      el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-hg-parts': '', on: { click: files((d) => download('hanger-parts.csv', '﻿' + d.parts, 'text/csv'), 'hgparts') } }, t('hg.draw.parts')),
      el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-hg-csv': '', on: { click: files((d) => download('hanger-schedule.csv', '﻿' + d.schedule, 'text/csv'), 'hgschedule') } }, t('hg.draw.schedule'))),
    drawStale, partsStale, schedStale,
    el('p', { class: 'plant-note' }, t('hg.note')),
  ];
  return section(t('sec.hangers'), body);
}
export { SETTINGS };
