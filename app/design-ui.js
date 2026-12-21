/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-ui.js — the Furnish room (0.8 EG.60) and Room program (0.8 EG.58) sections, session bim_PART_2: two <details> under Permit package in
 * the left panel (ui.inc data-eg60, data-eg58). The cores are furnish-model.js / furnish.js and program-mass.js (DOM-free, tools/bimcraft-test/
 * furnish-test.mjs and program-mass-test.mjs); every change is one undo step through IfcEditor.modelChange.
 *
 *   mountFurnish(host) → { render() } | null          mountFitCheck(host) → { render(), state } | null (0.13 MW.64)          mountProgram(host) → { render(), options() } | null
 *   host = { root, editor(), status(text, isError), download(name, data, type), fileName(), afterEdit() }
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { snapshotModel } from './model-ops.js';
import { KINDS } from './furnish.js';
import { levelRooms, furnishPlan, furnishOp, fitCheckRoom, fitWhatIfSteps, placedFurniture } from './furnish-model.js';
import { PIECES } from './furnish.js';
import { GENERIC_CLEAR, pieceRect } from './fit-check.js';
import { routeInRoom, widestRoute, frontOf } from './walk-route.js';   // 0.16 MW.1126
import { getDisplayUnits, localizeQuantities } from './model-units.js';   // GH.3-A: results in the picked unit
const Q = (s) => localizeQuantities(s, getDisplayUnits());
import { massingOptions, buildOption, civilMass, parseProgram } from './program-mass.js';

const sel = (attrs, opts, value) => { const s = el('select', { className: 'select-cc', ...attrs }, opts.map(([v, label]) => el('option', { value: String(v) }, label))); if (value !== undefined) s.value = String(value); return s; };
const label = (text, ctl) => el('label', { className: 'bc-4d-grouplabel' }, el('span', {}, text), ctl);
const num = (v) => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : NaN; };

export function mountFurnish(host) {
  const box = host.root?.querySelector('[data-eg60]');
  if (!box) return null;
  const S = { level: '', room: '0', kind: '', plan: null };
  function render() {
    const ed = host.editor();
    if (!ed) { box.replaceChildren(el('p', { className: 'bc-muted' }, t('eg60.nomodel'))); return; }
    const levels = snapshotModel(ed).levels;
    if (!levels.find((l) => l.guid === S.level)) S.level = levels[0]?.guid || '';
    const rooms = S.level ? levelRooms(ed, S.level) : [];
    if (!rooms.find((r) => String(r.index) === S.room)) S.room = rooms[0] ? String(rooms[0].index) : '';
    const lv = sel({ 'data-eg60-level': '' }, levels.map((l) => [l.guid, l.name]), S.level);
    const rm = sel({ 'data-eg60-room': '' }, rooms.map((r) => [r.index, Q(t('eg60.room', { n: r.index + 1, area: Math.round(r.area / 1e4) / 100 }))]), S.room);
    const kd = sel({ 'data-eg60-kind': '' }, [['', t('eg60.kind.guess')], ...KINDS.map((k) => [k, t('eg60.kind.' + k)])], S.kind);
    lv.addEventListener('change', () => { S.level = lv.value; S.plan = null; render(); });
    rm.addEventListener('change', () => { S.room = rm.value; S.plan = null; render(); });
    kd.addEventListener('change', () => { S.kind = kd.value; S.plan = null; render(); });
    const rows = [el('p', { className: 'bc-muted' }, t('eg60.intro')), label(t('eg60.level'), lv), rooms.length ? label(t('eg60.roomlabel'), rm) : el('p', { className: 'bc-muted', 'data-eg60-none': '' }, t('eg60.norooms')), label(t('eg60.kind'), kd)];
    if (S.plan) {
      rows.push(el('p', { 'data-eg60-plan': '' }, t('eg60.plan', { n: S.plan.placements.length, kind: t('eg60.kind.' + S.plan.kind) }) + (S.plan.guessed ? ' ' + t('eg60.guessed') : '')));
      if (S.plan.skipped.length) rows.push(el('p', { className: 'bc-note' }, t('eg60.skipped', { list: S.plan.skipped.map((s) => t('fam.starter.' + s.family)).join(', ') })));
    }
    rows.push(el('div', { className: 'bc-find-row' },
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg60-preview': '', disabled: !rooms.length, onClick: () => { S.plan = furnishPlan(ed, { storey: S.level, room: Number(S.room), kind: S.kind || null }); render(); } }, t('eg60.preview')),
      el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-eg60-go': '', disabled: !rooms.length, onClick: () => go() }, t('eg60.go'))));
    box.replaceChildren(...rows);
  }
  function go() {
    const ed = host.editor();
    if (!ed) return;
    const plan = furnishPlan(ed, { storey: S.level, room: Number(S.room), kind: S.kind || null });
    if (plan.error || !plan.placements.length) { host.status(t('eg60.nothing'), true); S.plan = plan.error ? null : plan; render(); return; }
    try { ed.modelChange(furnishOp(S.level, plan.placements), { label: 'furnish', verb: t('eg60.verb') }); }
    catch (err) { host.status(err.key ? t(err.key, err.fill || {}) : String(err.message || err), true); return; }
    host.afterEdit();
    S.plan = plan;
    host.status(t('eg60.done', { n: plan.placements.length }));
    render();
  }
  window.addEventListener('bimcraft-units', () => { try { render(); } catch (e) { /* GH.3-A: the tab has nothing to show yet */ } });   // results follow the display unit
  return { render };
}

/**
 * 0.13 MW.64 Fit check: the section under Furnish a room. Measures the room around the furniture already placed (fit-check.js through
 * furnish-model.js fitCheckRoom) and answers "Will it fit?" for a piece typed in. Reads the model, never writes it: the zones and the ghost are
 * drawn on the plan while the section is open (PlanView.fitZones / fitGhost) and no undo step is made. The free depth wanted in front per kind
 * is kept per project name in localStorage. The failed rows go to the shared Problems as notes (nothing blocks).
 *   host = { root, editor(), status(), download(), fileName(), plan(): PlanView | null, select(ids), problems? }
 */
export function mountFitCheck(host) {
  const box = host.root?.querySelector('[data-mw64]');
  if (!box) return null;
  const det = host.root.querySelector('[data-mw64-details]');
  const S = { level: '', room: '0', walk: '800', res: null, wif: { w: '2000', d: '600', h: '2200', kind: 'fam-wardrobe' }, wifRes: null, clear: null, src: null, route: { from: 'd:0', to: '', width: null, fromPt: null, toPt: null, res: null, draw: null, sig: '' } };
  const ckey = () => 'bimcraft.fitclear.' + (host.fileName() || 'untitled');
  const loadClear = () => { if (S.clear && S.clearFor === ckey()) return S.clear; let c = {}; try { c = JSON.parse(localStorage.getItem(ckey()) || '{}') || {}; } catch (e) { c = {}; } S.clear = c; S.clearFor = ckey(); return c; };
  const saveClear = () => { try { localStorage.setItem(ckey(), JSON.stringify(S.clear)); } catch (e) { /* private window: this session only */ } };
  const mm = (v) => Q(Math.round(v) + ' mm');
  const walk = () => (num(S.walk) > 0 ? num(S.walk) : 800);
  const clearances = () => { const o = {}; for (const [k, v] of Object.entries(loadClear())) if (Number.isFinite(v)) o[k] = v; return o; };
  const pieceName = (row) => { const p = S.res?.pieces.find((x) => x.id === row.id); if (!p) return String(row.id); return p.label || (PIECES[p.family] ? t('fam.starter.' + p.family) : p.family); };
  const post = (list) => { try { S.src ||= (host.problems || window.ccProblems)?.source?.({ id: 'bimcraft.fitcheck', kind: 'engine', label: t('mw64.title') }); S.src?.set(list); } catch { /* the shell's Problems are not loaded */ } };
  const draw = () => {
    const pv = host.plan?.();
    if (!pv) return;
    const open = det?.open;
    pv.fitZones = open && S.res?.rows ? S.res.rows.filter((r) => r.zone && r.check !== 'way').map((r) => ({ poly: r.zone, ok: r.ok })) : null;
    pv.fitGhost = open && S.wifRes?.place?.rect ? S.wifRes.place.rect : null;
    pv.fitRoute = open && S.route.draw ? S.route.draw : null;   // 0.16 MW.1126
    if (!open && pv.pickPoint) pv.pickPoint = null;
    pv.render?.();
  };
  const run = () => {
    const ed = host.editor();
    if (!ed || !S.level) { S.res = null; return; }
    const r = fitCheckRoom(ed, { storey: S.level, room: Number(S.room), walk: walk(), clearances: clearances() });
    S.res = r.error ? null : r;
    if (S.res) post(S.res.problems.map((p) => ({ ...p, text: Q(t(p.msg.key, { ...p.msg.vars, piece: pieceName({ id: p.about[0].id }) })) })));
    else post([]);
  };
  const kindsHere = () => [...new Set((S.res?.pieces || []).filter((p) => !PIECES[p.family] || (PIECES[p.family].at !== 'free' && PIECES[p.family].at !== 'tuck')).map((p) => p.kind))];
  const rowText = (r) => {
    const c = t('mw64.check.' + r.check), piece = pieceName(r);
    if (r.check === 'door') return Q(t('mw64.row.door', { piece, check: c, door: r.door, got: mm(r.got) }));
    if (r.check === 'overlap') return Q(t('mw64.row.other', { piece, check: c, got: mm(r.got), other: pieceName({ id: r.other }) }));
    if (r.need > 0) return Q(t('mw64.row.need', { piece, check: c, need: mm(r.need), got: mm(r.got) }));
    return Q(t('mw64.row.depth', { piece, check: c, got: mm(r.got) }));
  };
  function zoomTo(r) {
    const pv = host.plan?.();
    const p = S.res?.pieces.find((x) => x.id === r.id);
    if (pv?.fit && r.at) { pv.fit({ x0: r.at[0] - 1800, y0: r.at[1] - 1800, x1: r.at[0] + 1800, y1: r.at[1] + 1800 }); pv.userMoved = true; }
    if (p) host.select?.(p.ids);
  }
  function csv() {
    if (!S.res) return;
    const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
    const lines = [t('mw64.csv.head'), ...S.res.rows.map((r) => [q(pieceName(r)), q(t('mw64.check.' + r.check)), r.need, r.got, t(r.ok ? 'mw64.yes' : 'mw64.no'), q(r.other ? pieceName({ id: r.other }) : r.door ? 'door ' + r.door : '')].join(','))];
    host.download((host.fileName() || 'model').replace(/\.ifc$/i, '') + '-fit-check.csv', lines.join('\r\n') + '\r\n', 'text/csv');
  }
  // FX.878: the search runs in slices (fit-check.js willItFitSteps) so the page stays alive; after half a second the app's busy card shows, and
  // the button is locked and marked busy from the first click, so a second press cannot start a second search.
  async function ask() {
    if (S.asking) return;
    const ed = host.editor(), w = num(S.wif.w), d = num(S.wif.d), h = num(S.wif.h);
    if (!ed || !(w > 0 && d > 0 && h > 0)) { S.wifRes = { need: true }; render(); return; }
    S.asking = true; S.wifRes = null; render();
    try {
      await new Promise((r) => setTimeout(r, 0));   // let the locked button paint before the work starts
      const g = fitWhatIfSteps(ed, { storey: S.level, room: Number(S.room), walk: walk(), clearances: clearances(), w, d, h, family: S.wif.kind === 'generic' ? null : S.wif.kind });
      const { busy } = await import('./app-busy.js');
      S.wifRes = await busy({ title: t('mw64.wif.busy'), delayMs: 500, stop: false }, async () => {
        let last = performance.now();
        for (let r = g.next(); ; r = g.next()) {
          if (r.done) return r.value;
          if (performance.now() - last > 40) { await new Promise((res) => setTimeout(res, 0)); last = performance.now(); }   // breathe: timers, paint and clicks get their turn
        }
      });
    } finally { S.asking = false; render(); }
  }
  function answer() {
    const a = S.wifRes;
    if (!a) return [];
    if (a.need) return [el('p', { className: 'bc-note', 'data-mw64-answer': 'need' }, t('mw64.wif.need'))];
    if (a.error) return [el('p', { className: 'bc-note', 'data-mw64-answer': 'error' }, t('eg60.norooms'))];
    const out = [], fr = a.rows?.find((x) => x.check === 'front');
    if (a.ok) out.push(el('p', { 'data-mw64-answer': 'yes' }, Q(t('mw64.wif.yes', { where: a.place.why, front: fr ? mm(fr.got) : '-', need: fr ? mm(fr.need) : '-' }))));
    else if (a.miss?.check === 'wall') out.push(el('p', { 'data-mw64-answer': 'no' }, Q(t('mw64.wif.nowall', { need: mm(a.miss.need), got: mm(a.miss.got) }))));
    else if (a.miss) {
      const m = a.miss, c = t('mw64.check.' + m.check);
      out.push(el('p', { 'data-mw64-answer': 'no' }, Q(t('mw64.wif.no', { miss: c + ': ' + (m.need > 0 ? t('mw64.miss.need', { need: mm(m.need), got: mm(m.got) }) : t('mw64.miss.depth', { got: mm(m.got) })) }))));
    }
    if (a.place) out.push(el('p', { className: 'bc-muted' }, t('mw64.wif.ghost')));
    const d = a.passesDoor;
    if (d?.none) out.push(el('p', { className: 'bc-muted', 'data-mw64-door': 'none' }, t('mw64.door.none')));
    else if (d) out.push(el('p', { 'data-mw64-door': d.ok ? d.how : 'no' }, Q(t(d.ok ? (d.how === 'upright' ? 'mw64.door.upright' : 'mw64.door.side') : 'mw64.door.no', { w: mm(d.w), h: mm(d.h), over: mm(d.over || 0) }))));
    out.push(el('p', { className: 'bc-muted', 'data-mw64-noplace': '' }, t('mw64.wif.noplace')));
    return out;
  }

  // ---- 0.16 MW.1126 Walking route: the shortest way on foot between two places, round the furniture (walk-route.js). A drawing and a text only: nothing is
  // saved, no undo step; it is cleared when the room or a piece changes (checked every second while it is on the plan).
  const RT = S.route;
  const rtWidth = () => (num(RT.width ?? S.walk) > 0 ? num(RT.width ?? S.walk) : walk());
  const rtPoint = (which) => {
    const v = RT[which], pt = RT[which + 'Pt'];
    if (v === 'pt') return pt;
    if (v?.startsWith('d:')) { const d = S.res?.doors?.[Number(v.slice(2))]; return d ? [d.x, d.y] : null; }
    if (v?.startsWith('p:')) { const p = S.res?.pieces.find((x) => String(x.id) === v.slice(2)); return p ? frontOf(p) : null; }
    return null;
  };
  const rtSig = (res) => JSON.stringify([res?.poly, res?.holes, (res?.pieces || []).map((p) => [p.id, Math.round(p.x), Math.round(p.y), Math.round(p.rot), Math.round(p.w), Math.round(p.d)])]);
  const rtName = (th) => (th === 'wall' ? t('mw1126.wall') : th === 'door' ? t('mw1126.door.word') : pieceName({ id: S.res?.pieces[th]?.id }));
  const rtClear = () => { RT.res = null; RT.draw = null; draw(); };
  function rtFind() {
    run();
    const res = S.res;
    RT.res = null; RT.draw = null;
    const A = rtPoint('from'), B = rtPoint('to');
    if (!res || !A || !B || (A[0] === B[0] && A[1] === B[1])) { RT.res = { why: 'need' }; draw(); return; }
    const room = { poly: res.poly, holes: res.holes || [] }, obs = res.pieces.map((p) => pieceRect(p)), width = rtWidth();
    let r = routeInRoom(room, obs, A, B, { width }), widest = null;
    if (!r.ok && r.why === 'no-way') { const wd = widestRoute(room, obs, A, B, { max: Math.max(2000, width) }); if (wd.ok) { widest = wd.width; r = wd.route; } }
    RT.sig = rtSig(res);
    if (!r.ok) { RT.res = { why: r.why === 'no-way' ? 'none' : r.why, r }; draw(); return; }
    const nar = r.narrow ? { at: r.narrow.at, label: Q(t('mw1126.mark', { width: mm(r.narrow.width) })) } : null;
    RT.res = { ok: widest === null, length: r.length, narrow: r.narrow, widest, width, path: r.path };
    RT.draw = { path: r.path, narrow: nar, ok: widest === null };
    draw();
  }
  const rtText = () => {
    const a = RT.res;
    if (!a) return null;
    if (a.why === 'need') return t('mw1126.need');
    if (a.why === 'none') return t('mw1126.noway.none');
    if (a.why === 'start-blocked') return t('mw1126.why.start');
    if (a.why === 'end-blocked') return t('mw1126.why.end');
    if (a.why) return Q(t('mw1126.why.limit', { n: 200 }));
    if (a.widest !== null) return Q(t('mw1126.noway', { width: mm(a.width), widest: mm(a.widest) }));
    if (!a.narrow) return Q(t('mw1126.ok.open', { length: mm(a.length) }));
    return Q(t('mw1126.ok', { length: mm(a.length), width: mm(a.narrow.width), a: rtName(a.narrow.a), b: rtName(a.narrow.b) }));
  };
  const rtPick = (which) => {
    const pv = host.plan?.();
    if (!pv) return;
    host.status?.(t('mw1126.clickwait', { which: t('mw1126.' + which) }));
    pv.pickPoint = (pt) => { RT[which + 'Pt'] = pt; RT[which] = 'pt'; render(); };
  };
  function rtBlock() {
    const doors = S.res?.doors || [], pieces = S.res?.pieces || [];
    const opts = (which) => [...doors.map((d, i) => ['d:' + i, t('mw1126.door', { n: i + 1 })]), ...pieces.map((p) => ['p:' + p.id, Q(t('mw1126.front', { piece: pieceName({ id: p.id }) }))]), ...(RT[which + 'Pt'] ? [['pt', t('mw1126.picked')]] : []), ['click', t('mw1126.click')]];
    if (!RT.to && (pieces[0] || doors[1])) RT.to = pieces[0] ? 'p:' + pieces[0].id : 'd:1';
    const mk = (which) => {
      const ctl = sel({ 'data-mw1126': which }, opts(which), RT[which] || undefined);
      ctl.addEventListener('change', () => { if (ctl.value === 'click') { rtPick(which); ctl.value = RT[which] || ''; } else { RT[which] = ctl.value; rtClear(); } });
      return label(t('mw1126.' + which), ctl);
    };
    const w = el('input', { className: 'bc-input', value: String(RT.width ?? S.walk), 'data-mw1126': 'width', 'aria-label': t('mw1126.width') });
    w.addEventListener('input', () => { RT.width = w.value; });
    const txt = rtText();
    return [el('p', { className: 'bc-h2' }, t('mw1126.title')), el('p', { className: 'bc-muted' }, t('mw1126.intro')), mk('from'), mk('to'), label(t('mw1126.width'), w),
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-mw1126-find': '', disabled: !S.res, onClick: () => { rtFind(); render(); } }, t('mw1126.find')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mw1126-clear': '', onClick: () => { rtClear(); render(); } }, t('mw1126.clear'))),
      ...(txt ? [el('p', { 'data-mw1126-answer': RT.res?.why ? 'no' : RT.res?.ok ? 'yes' : 'widest', 'data-mw1126-length': RT.res?.length ? String(Math.round(RT.res.length)) : '' }, txt), el('p', { className: 'bc-muted' }, t('mw1126.nonet'))] : [])];
  }
  setInterval(() => {
    try {
      if (!RT.res || !det?.open) return;
      const ed = host.editor();
      if (!ed || !S.res) return;
      const rm = levelRooms(ed, S.level)[Number(S.room)];   // a light read (no checks): the room's outline and the pieces in it
      if (!rm || rtSig({ poly: rm.poly, holes: rm.holes, pieces: placedFurniture(ed, S.level, rm) }) !== RT.sig) { rtClear(); run(); render(); }
    } catch (e) { /* the model is busy: look again next second */ }
  }, 1000);
  function render() {
    const ed = host.editor();
    if (!ed) { box.replaceChildren(el('p', { className: 'bc-muted' }, t('mw64.nomodel'))); draw(); return; }
    const levels = snapshotModel(ed).levels;
    if (!levels.find((l) => l.guid === S.level)) S.level = levels[0]?.guid || '';
    const rooms = S.level ? levelRooms(ed, S.level) : [];
    if (!rooms.find((r) => String(r.index) === S.room)) S.room = rooms[0] ? String(rooms[0].index) : '';
    const lv = sel({ 'data-mw64-level': '' }, levels.map((l) => [l.guid, l.name]), S.level);
    const rm = sel({ 'data-mw64-room': '' }, rooms.map((r) => [r.index, Q(t('eg60.room', { n: r.index + 1, area: Math.round(r.area / 1e4) / 100 }))]), S.room);
    lv.addEventListener('change', () => { S.level = lv.value; S.res = null; S.wifRes = null; render(); });
    rm.addEventListener('change', () => { S.room = rm.value; S.res = null; S.wifRes = null; render(); });
    const wk = el('input', { className: 'bc-input', value: S.walk, 'data-mw64-walk': '', 'aria-label': t('mw64.walk') });
    wk.addEventListener('change', () => { S.walk = wk.value; if (S.res) { run(); render(); } });
    const rows = [el('p', { className: 'bc-muted' }, t('mw64.intro')), label(t('eg60.level'), lv), rooms.length ? label(t('eg60.roomlabel'), rm) : el('p', { className: 'bc-muted' }, t('eg60.norooms')), label(t('mw64.walk'), wk)];
    if (S.res) {
      const c = loadClear(), kinds = kindsHere();
      if (kinds.length) {
        rows.push(el('p', { className: 'bc-h2' }, t('mw64.clear.title')));
        for (const k of kinds) {
          const base = PIECES[k] ? PIECES[k].clear : GENERIC_CLEAR, name = PIECES[k] ? t('fam.starter.' + k) : t('mw64.clear.generic');
          const inp = el('input', { className: 'bc-input', value: String(c[k] ?? base), 'data-mw64-clear': k, 'aria-label': name });
          inp.addEventListener('change', () => { const v = num(inp.value); if (v >= 0) S.clear[k] = v; else delete S.clear[k]; saveClear(); run(); render(); });
          rows.push(label(name, inp));
        }
      }
      if (!S.res.pieces.length) rows.push(el('p', { className: 'bc-muted', 'data-mw64-none': '' }, t('mw64.none')));
      else {
        const bad = S.res.rows.filter((r) => !r.ok).length;
        rows.push(el('p', { 'data-mw64-sum': bad ? 'bad' : 'ok' }, bad ? t('mw64.sum.bad', { bad, n: S.res.rows.length }) : t('mw64.sum.ok', { n: S.res.rows.length })));
        rows.push(el('ul', { className: 'bc-checks-res', 'data-mw64-rows': '' }, S.res.rows.map((r) => el('li', { className: r.ok ? '' : 'is-bad', 'data-mw64-row': r.check, 'data-mw64-ok': r.ok ? '1' : '0', 'data-mw64-piece': String(r.id), 'data-mw64-need': String(r.need), 'data-mw64-got': String(r.got) },
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: () => zoomTo(r) }, (r.ok ? '✓ ' : '✗ ') + rowText(r))))));
        rows.push(el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mw64-csv': '', onClick: () => csv() }, t('mw64.csv'))));
      }
    }
    rows.push(el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-mw64-run': '', disabled: !rooms.length, onClick: () => { run(); render(); } }, t('mw64.run'))));
    const f = (k, text) => { const i = el('input', { className: 'bc-input', value: S.wif[k], 'data-mw64-wif': k, 'aria-label': text }); i.addEventListener('input', () => { S.wif[k] = i.value; }); return label(text, i); };
    const kd = sel({ 'data-mw64-wif': 'kind' }, [['generic', t('mw64.clear.generic')], ...Object.keys(PIECES).filter((k) => PIECES[k].at !== 'free' && PIECES[k].at !== 'tuck').map((k) => [k, t('fam.starter.' + k)])], S.wif.kind);
    kd.addEventListener('change', () => { S.wif.kind = kd.value; });
    rows.push(el('p', { className: 'bc-h2' }, t('mw64.wif.title')), f('w', t('mw64.wif.w')), f('d', t('mw64.wif.d')), f('h', t('mw64.wif.h')), label(t('mw64.wif.kind'), kd),
      el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mw64-ask': '', disabled: !rooms.length || !!S.asking, 'aria-busy': S.asking ? 'true' : null, onClick: () => { ask(); } }, t('mw64.wif.go'))), ...answer(), ...rtBlock());
    box.replaceChildren(...rows);
    draw();
  }
  det?.addEventListener('toggle', () => { if (det.open) { render(); if (S.level && !S.res) { run(); render(); } } else draw(); });
  window.addEventListener('bimcraft-units', () => { try { if (det?.open) render(); } catch (e) { /* no tab yet */ } });
  return { render, run: () => { run(); render(); }, ask, route: rtFind, clearRoute: () => { rtClear(); render(); }, state: S, editor: () => host.editor() };
}

const SAMPLE = 'Office, 20, 25\nLobby, 1, 100, ground\nMeeting room, 2, 30';
export function mountProgram(host) {
  const box = host.root?.querySelector('[data-eg58]');
  if (!box) return null;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('bimcraft.program') || '{}') || {}; } catch (e) { saved = {}; }
  const S = { text: saved.text || SAMPLE, width: saved.width || '40', depth: saved.depth || '30', cap: saved.cap || '', eff: saved.eff || '80', result: null, pick: '' };
  const keep = () => { try { localStorage.setItem('bimcraft.program', JSON.stringify({ text: S.text, width: S.width, depth: S.depth, cap: S.cap, eff: S.eff })); } catch (e) { /* private window */ } };
  const compute = () => {
    const w = num(S.width), d = num(S.depth);
    if (!(w > 0 && d > 0)) { S.result = { options: [], notes: [t('eg58.badenv')] }; return; }
    S.result = massingOptions({ program: parseProgram(S.text), envelope: [[0, 0], [w * 1000, 0], [w * 1000, d * 1000], [0, d * 1000]], heightCap: num(S.cap) > 0 ? num(S.cap) * 1000 : 0, efficiency: num(S.eff) / 100 || undefined });
    if (!S.result.options.find((o) => o.key === S.pick)) S.pick = S.result.options[0]?.key || '';
  };
  function render() {
    const field = (k, text, ta = false) => { const i = el(ta ? 'textarea' : 'input', { className: 'bc-input', rows: 4, value: S[k], 'data-eg58-field': k, 'aria-label': text }); if (ta) i.textContent = S[k]; i.addEventListener('input', () => { S[k] = i.value; keep(); }); return label(text, i); };
    const r = S.result;
    const rows = [el('p', { className: 'bc-muted' }, t('eg58.intro')), field('text', t('eg58.program'), true), el('p', { className: 'bc-muted' }, t('eg58.format')),
      field('width', t('eg58.width')), field('depth', t('eg58.depth')), field('cap', t('eg58.cap')), field('eff', t('eg58.eff')),
      el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg58-find': '', onClick: () => { compute(); render(); } }, t('eg58.find')))];
    if (r) {
      if (r.totals) rows.push(el('p', { 'data-eg58-sum': '' }, Q(t('eg58.sum', { net: Math.round(r.totals.net), gross: Math.round(r.totals.gross), rooms: r.totals.rooms }))));
      if (r.options.length) {
        const radios = r.options.map((o) => { const inp = el('input', { type: 'radio', name: 'eg58-pick', value: o.key, 'data-eg58-option': o.key }); inp.checked = o.key === S.pick; inp.addEventListener('change', () => { S.pick = o.key; }); return el('li', {}, el('label', {}, inp, ' ' + o.name + ' — ' + Q(t('eg58.optrow', { foot: o.footprint_m2, gross: o.gross_m2, cov: Math.round(o.coverage * 100) })))); });
        rows.push(el('ul', { className: 'bc-checks-res', 'data-eg58-options': '' }, radios));
        rows.push(el('div', { className: 'bc-find-row' },
          el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-eg58-build': '', onClick: () => build() }, t('eg58.build')),
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg58-save': '', onClick: () => save() }, t('eg58.save'))));
      }
      for (const n of r.notes || []) rows.push(el('p', { className: 'bc-muted' }, n));
    }
    box.replaceChildren(...rows);
  }
  function build() {
    const ed = host.editor(), o = S.result?.options.find((x) => x.key === S.pick);
    if (!ed || !o) { host.status(t('eg58.nomodel'), true); return; }
    try { ed.modelChange(buildOption(o), { label: 'massing', verb: t('eg58.verb') }); }
    catch (err) { host.status(err.key ? t(err.key, err.fill || {}) : String(err.message || err), true); return; }
    host.afterEdit();
    host.status(t('eg58.done', { name: o.name }));
  }
  function save() {
    if (!S.result?.options.length) return;
    const body = { format: 'cadcraft-massing-options', version: 1, units: 'mm', program: parseProgram(S.text), masses: S.result.options.map((o) => ({ key: o.key, ...civilMass(o, { unitPerMm: 1 }) })) };
    host.download((host.fileName() || 'model').replace(/\.ifc$/i, '') + '-massing-options.json', JSON.stringify(body, null, 1), 'application/json');
  }
  // Startup perf (2026-11-05, "apps start slowly since 0.8.1"): the first massing search took ~215 ms at page load (a 295 ms long task) for a tab
  // nobody had opened. It now runs the first time the tab is on screen (or something asks for the options or the state).
  let ready = false;
  const ensure = () => { if (ready) return; ready = true; compute(); render(); };
  if (typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver((list) => { if (list.some((x) => x.isIntersecting)) { io.disconnect(); ensure(); } });
    io.observe(box);
  } else setTimeout(ensure, 3000);
  window.addEventListener('bimcraft-units', () => { if (!ready) return; try { render(); } catch (e) { /* GH.3-A: the tab has nothing to show yet */ } });   // results follow the display unit
  return { render: () => { ensure(); render(); }, options: () => { ensure(); return S.result?.options || []; }, get state() { ensure(); return S; } };
}
