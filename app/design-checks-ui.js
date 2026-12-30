/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-checks-ui.js — the right panel's Design checks tab (0.12 DOME.22): BimCraft's own checks (design-checks.js over
 * design-read.js) and what add-ons provide (design-hook.js). It reads the model again when the tab is shown and, while it is
 * shown, after an edit, an undo or a change of units. It writes nothing; a finding's own button (an add-on's) may.
 *
 *   mountDesignChecks({ box, editor(), show(guids) → count, selected() → [GlobalId] (0.13 MW.100 Mark as), plan() → PlanView | null (the Living drawing), openClash(), openModelChecks(), openHelp(), status(text, bad),
 *     drawingShown(underlay) → false for a drawing hidden on the plan (Against the drawing leaves it out),
 *     edit(op, label) (writes to the model, one undo step), zoomAt([x, y, z] model mm) (the Beam bearing group's Show),
 *     rulesOn(), coverage() → { places, covers, review } | null (DOME.31: the picked places' packs, via the regulations add-on), openPlaces() → bool }) → { shown(), render(), result(), collect() → [finding] (for the Problems flag, design-problems.js), signature() }
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { LIMITS_KEY, roomAreaText, runDesignChecks, basisOf, cleanLimits, DESIGN_FIELDS, DESIGN_UNITS, DESIGN_START, FIXTURE_KINDS, fixtureTable, fixtureCount, fixtureCompare } from './design-checks.js';
import { readDesignInput, setFixtureText } from './design-read.js';
import { cleanBearing, BEARING_FIELDS } from './beam-bearing.js';
import { setBearingFigures } from './beam-bearing-read.js';
import { cleanOffDrawing, sideOf, OFF_FIELDS, OFF_START } from './off-drawing.js';
import { setOffDrawingFigures } from './off-drawing-read.js';
import { runLivingChecks } from './living-checks.js';   // 0.13 MW.100
import { designProviders, onDesignChange, designChanged, cleanBasis } from './design-hook.js';
import { coverageFindings } from './design-coverage.js';   // 0.12 DOME.31
import { groundWalls } from './ground-walls-ui.js';   // 0.15 MW.688
import { say } from './outside-words.js';   // 0.16 MW.1586: Outside the shell
import { setMeant } from './outside-shell-read.js';
import { getDisplayUnits, lenMark, fmtAreaMm2, parseLen } from './model-units.js';

export { LIMITS_KEY };
export const MARKS_KEY = 'bimcraft.livingmarks';   // 0.13 MW.100: { GlobalId: 'sink' | 'hob' | 'fridge' | 'bed' | 'none' }, kept where the limits are (this browser)
const MARK_ROLES = ['sink', 'hob', 'fridge', 'bed', 'none'];
const GROUPS = ['openings', 'rooms', 'stairs', 'edges', 'outsideshell', 'bearing', 'doorclear', 'ceilingterminals', 'offdrawing'];
/** The stair figures a regulations add-on's problems may already report, by its rule ids. */
const COVERED = { 'stair.riser.max': 'riser', 'stair.tread.min': 'tread', 'stair.width.min': 'width', 'stair.headroom.min': 'headroom' };

export function mountDesignChecks(ctx) {
  const { box } = ctx;
  if (!box) return null;
  const readRaw = () => { try { return JSON.parse(localStorage.getItem(LIMITS_KEY) || '{}') || {}; } catch (e) { return {}; } };
  const readMarks = () => { try { const m = JSON.parse(localStorage.getItem(MARKS_KEY) || '{}') || {}; return m && typeof m === 'object' ? m : {}; } catch (e) { return {}; } };
  const saveMarks = (m) => { try { localStorage.setItem(MARKS_KEY, JSON.stringify(m)); } catch (e) { /* this tab only */ } };
  let drawnId = null;
  const drawingCache = new Map();   // Against the drawing: a drawing's points are read once
  let cacheFor = null;
  const readInput = (ed) => {
    if (cacheFor !== ed.mid) { drawingCache.clear(); cacheFor = ed.mid; }
    return readDesignInput(ed, { t, drawingCache, drawingShown: (u) => (ctx.drawingShown ? ctx.drawingShown(u) : true) });
  };
  let raw = readRaw(), last = null, sig = '', timer = 0, openFine = new Set(['living']);
  const tip = (b, text) => {
    b.setAttribute('data-bs-toggle', 'tooltip'); b.setAttribute('data-bs-title', text);
    try { window.bootstrap?.Tooltip.getOrCreateInstance(b, { trigger: 'hover focus', container: 'body', animation: false }); } catch (e) { /* no tooltips here */ } // i18n-ignore: Bootstrap tooltip option, not a word
    return b;
  };
  // a tooltip still fading when it is disposed throws inside Bootstrap: hide it now, dispose it once the fade is over
  const dropTips = (node) => {
    for (const b of node.querySelectorAll('[data-bs-toggle="tooltip"]')) {
      const tt = window.bootstrap?.Tooltip.getInstance(b);
      if (!tt) continue;
      try { tt.disable(); tt.hide(); } catch (e) { /* gone */ }
      setTimeout(() => { try { tt.tip?.remove(); tt.dispose(); } catch (e) { /* gone */ } }, 600);
    }
  };
  const gw = groundWalls({ editor: () => ctx.editor(), selected: () => (ctx.selected ? ctx.selected() : []), limits: () => raw, redraw: () => designChanged(), show: (guids) => show(guids) });   // 0.15 MW.688
  const link = (label, title, hook, run) => tip(el('button', { type: 'button', className: 'btn-line btn-sm-cc', [hook]: '', onClick: run }, label), title);

  const counted = el('div', { 'data-design-results': '', 'aria-live': 'polite' });
  const limitBox = el('div', { className: 'bc-design-limits' });
  const bearingBox = el('div', { className: 'bc-design-limits', 'data-bearing-limits': '' });
  const offBox = el('div', { className: 'bc-design-limits', 'data-offdrawing-limits': '' });
  const limits = el('details', { className: 'bc-find-details bc-design-limitsec', 'data-design-limits': '' }, el('summary', { className: 'bc-h' }, t('dc.limits')), el('p', { className: 'bc-muted' }, t('dc.limits.help')), limitBox,
    el('h4', { className: 'bc-h' }, t('dc.group.bearing')), el('p', { className: 'bc-muted' }, t('dc.bearing.kept')), bearingBox,
    el('h4', { className: 'bc-h' }, t('dc.group.offdrawing')), el('p', { className: 'bc-muted' }, t('dc.offdrawing.kept')), offBox);
  box.replaceChildren(
    el('p', { 'data-design-intro': '' }, t('dc.intro')),
    el('div', { className: 'bc-design-links' },
      link(t('dc.open.clash'), t('dc.open.clash.tip'), 'data-design-open-clash', () => ctx.openClash()),
      link(t('dc.open.model'), t('dc.open.model.tip'), 'data-design-open-model', () => ctx.openModelChecks()),
      el('button', { type: 'button', className: 'bc-linkbtn', 'data-design-help': '', onClick: () => ctx.openHelp() }, t('dc.help'))),
    el('p', { className: 'bc-muted' }, t('dc.notcode')),
    counted, limits);

  // ---- the typed limits
  const unitOf = (k) => DESIGN_UNITS[k] || 'mm';
  const SQFT = 10.7639104167;   // ft2 per m2: an imperial model shows area boxes in ft2 and stores m2 (0.16 MW.1153)
  const areaImp = () => ['ftin', 'ft', 'in'].includes(getDisplayUnits());
  const showValue = (k, v) => (unitOf(k) === 'mm' ? lenMark(v, getDisplayUnits()) : unitOf(k) === 'm2' && areaImp() ? String(Number((v * SQFT).toPrecision(6))) : String(v));
  function drawLimits() {
    const c = cleanLimits(raw);
    limitBox.replaceChildren(...DESIGN_FIELDS.filter((k) => k !== 'people').map((k) => {   // People is typed in the Living group
      const typed = raw[k] !== undefined && raw[k] !== '';
      const input = el('input', { type: 'text', inputmode: unitOf(k) === 'mm' ? 'text' : 'decimal', className: 'form-control form-control-sm', 'data-design-limit': k, autocomplete: 'off',
        value: typed ? showValue(k, c.values[k]) : '', placeholder: showValue(k, DESIGN_START[k]) });
      const bad = el('small', { className: 'bc-muted', 'data-design-limit-from': k }, typed ? t('dc.limits.yours') : t('dc.limits.start'));
      input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') input.blur(); });
      input.addEventListener('change', () => {
        const s = input.value.trim();
        if (s === '') delete raw[k];
        else {
          let v = null;
          if (unitOf(k) === 'mm') { try { v = parseLen(s, getDisplayUnits()); } catch (e) { v = null; } } else { v = Number(s.replace(',', '.').replace(/^1\s*:\s*/, '')); if (unitOf(k) === 'm2' && areaImp() && Number.isFinite(v)) v = Number((v / SQFT).toPrecision(12)); }
          const next = cleanLimits({ [k]: Number.isFinite(v) ? v : 'x' }), p = next.problems.find((x) => x.field === k);
          if (p) { bad.textContent = t('dc.limits.bad', { lo: showValue(k, p.lo), hi: showValue(k, p.hi) }); input.classList.add('is-invalid'); return; }
          raw[k] = v;
        }
        try { localStorage.setItem(LIMITS_KEY, JSON.stringify(raw)); } catch (e) { /* this tab only */ }
        drawLimits(); render();
        limitBox.querySelector('[data-design-limit="' + k + '"]')?.focus({ preventScroll: true });
      });
      const label = say('dc.limit.' + String(k).replace(/[A-Z]/g, (ch) => '_' + ch.toLowerCase())) + (unitOf(k) === 'm2' ? (areaImp() ? ' (ft²)' : ' (m²)') : '');
      return el('label', { className: 'bc-design-limit' }, el('span', {}, label), input, bad);
    }), el('button', { type: 'button', className: 'bc-linkbtn', 'data-design-limits-reset': '', onClick: () => { raw = {}; try { localStorage.removeItem(LIMITS_KEY); } catch (e) { /* */ } resetBearing(); resetOff(); drawLimits(); render(); } }, t('dc.limits.reset')));
  }

  // ---- Against the drawing's figures: the project's, kept in the model (off-drawing-read.js)
  const writeOff = (changes) => {
    try { ctx.edit(setOffDrawingFigures(changes), t('dc.group.offdrawing')); } catch (e) { console.error(e); ctx.status(String(e.message || e), true); }
  };
  function resetOff() {
    const typed = last?.offRaw || {}, back = {};
    for (const k of OFF_FIELDS) if (typed[k] !== undefined) back[k] = 0;
    if (Object.keys(back).length) writeOff(back);
  }
  function drawOff(raw0) {
    const c = cleanOffDrawing(raw0);
    const shown = (k, v) => (k === 'share' ? String(v) : lenMark(v, getDisplayUnits()));
    offBox.replaceChildren(...OFF_FIELDS.map((k) => {
      const typed = c.from[k] === 'yours';
      const input = el('input', { type: 'text', inputmode: k === 'share' ? 'decimal' : 'text', className: 'form-control form-control-sm', 'data-offdrawing-limit': k, autocomplete: 'off', value: typed ? shown(k, c.values[k]) : '', placeholder: shown(k, OFF_START[k]) });
      const note = el('small', { className: 'bc-muted', 'data-offdrawing-limit-from': k }, typed ? t('dc.limits.yours') : t('dc.limits.start'));
      input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') input.blur(); });
      input.addEventListener('change', () => {
        const s = input.value.trim();
        let v = 0;
        if (s !== '') {
          if (k === 'share') v = Number(s.replace('%', '').trim().replace(',', '.')); else { try { v = parseLen(s, getDisplayUnits()); } catch (e) { v = NaN; } }
          const p = cleanOffDrawing({ [k]: Number.isFinite(v) && v !== 0 ? v : 'x' }).problems[0];
          if (p) { note.textContent = t('dc.limits.bad', { lo: shown(k, p.lo), hi: shown(k, p.hi) }); input.classList.add('is-invalid'); return; }
        }
        writeOff({ [k]: v });
        render();
        offBox.querySelector('[data-offdrawing-limit="' + k + '"]')?.focus({ preventScroll: true });
      });
      return el('label', { className: 'bc-design-limit' }, el('span', {}, t('dc.offdrawing.limit.' + k)), input, note);
    }));
  }

  // ---- Beam bearing's figures: the project's, kept in the model (beam-bearing-read.js)
  const imperialNow = () => ['ftin', 'ft', 'in'].includes(getDisplayUnits());
  const writeBearing = (changes) => {
    try { ctx.edit(setBearingFigures(changes), t('dc.group.bearing')); } catch (e) { console.error(e); ctx.status(String(e.message || e), true); }
  };
  function resetBearing() {
    const typed = last?.bearingRaw || {}, back = {};
    for (const k of BEARING_FIELDS) if (typed[k] !== undefined) back[k] = 0;
    if (Object.keys(back).length) writeBearing(back);
  }
  function drawBearing(raw0) {
    const imperial = imperialNow(), c = cleanBearing(raw0, imperial), start = cleanBearing({}, imperial).values;
    const shown = (k, v) => (k === 'concreteDiv' ? String(v) : lenMark(v, getDisplayUnits()));
    const rows = BEARING_FIELDS.map((k) => {
      const typed = c.from[k] === 'yours';
      const input = el('input', { type: 'text', inputmode: k === 'concreteDiv' ? 'decimal' : 'text', className: 'form-control form-control-sm', 'data-bearing-limit': k, autocomplete: 'off', value: typed ? shown(k, c.values[k]) : '', placeholder: shown(k, start[k]) });
      const note = el('small', { className: 'bc-muted', 'data-bearing-limit-from': k }, typed ? t('dc.limits.yours') : t('dc.limits.start'));
      input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') input.blur(); });
      input.addEventListener('change', () => {
        const s = input.value.trim();
        let v = 0;
        if (s !== '') {
          if (k === 'concreteDiv') v = Number(s.replace(',', '.')); else { try { v = parseLen(s, getDisplayUnits()); } catch (e) { v = NaN; } }
          const p = cleanBearing({ [k]: Number.isFinite(v) && v !== 0 ? v : 'x' }, imperial).problems[0];
          if (p) { note.textContent = t('dc.limits.bad', { lo: shown(k, p.lo), hi: shown(k, p.hi) }); input.classList.add('is-invalid'); return; }
        }
        writeBearing({ [k]: v });
        render();
        bearingBox.querySelector('[data-bearing-limit="' + k + '"]')?.focus({ preventScroll: true });
      });
      return el('label', { className: 'bc-design-limit' }, el('span', {}, t('dc.bearing.limit.' + k.replace(/[A-Z]/g, (ch) => '_' + ch.toLowerCase()))), input, note);
    });
    const on = el('input', { type: 'checkbox', className: 'form-check-input', 'data-bearing-on': '' });
    on.checked = !c.off;
    on.addEventListener('change', () => { writeBearing({ off: !on.checked }); render(); });
    bearingBox.replaceChildren(el('label', { className: 'bc-design-limit' }, el('span', {}, t('dc.bearing.on')), on), ...rows);
  }

  // ---- one finding
  const figText = (f) => {
    const u = getDisplayUnits();
    const v = f.unit === 'count' ? String(Math.round(f.value)) : f.unit === 'mm' ? lenMark(f.value, u) : f.unit === 'm2' ? fmtAreaMm2(f.value * 1e6, u, true) : '1 : ' + Number(f.value.toFixed(1));
    return say('dc.fig.' + String(f.id).replace(/[A-Z]/g, (ch) => '_' + ch.toLowerCase())) + ': ' + v;   // figure ids camelCase, keys snake_case
  };
  function show(guids, draw = null, id = null, zoomAt = null) {
    // 0.13 MW.100: a Living finding also draws what it measured on the plan (PlanView.livingDraw, the fit check's overlay); never part of the model
    const n = guids.length ? ctx.show(guids) : 0;
    if (n && zoomAt) ctx.zoomAt?.(zoomAt);
    if (draw || drawnId) { try { const pv = ctx.plan?.(); if (pv) { pv.livingDraw = draw || null; pv.render?.(); } } catch (e) { /* no plan open */ } drawnId = draw ? id : null; }
    if (draw) ctx.status(n ? t('dc.liv.drawn', { n }) : t('dc.liv.drawonly'));
    else ctx.status(n ? t('dc.shown', { n }) : t('dc.show.gone'), !n);
  }
  function card(f, source) {
    const guids = (f.guids || []).filter(Boolean);
    const onShow = () => {
      if (guids.length || !f.planStorey) show(guids, f.draw || null, f.id, f.zoomAt || null);
      if (f.planStorey) { ctx.level?.(f.planStorey); ctx.status(t('dc.fix.shown', { level: f.planName, n: guids.length })); }   // MW.1259: the level's plan
    };
    const showBtn = guids.length || f.draw || f.planStorey ? tip(el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-design-show': f.id, onClick: onShow }, t('dc.show')), t('dc.show.tip')) : null;
    const fix = f.fix ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-design-fix': f.id, onClick: async () => {
      try { await f.fix.run(); ctx.status(source === 'outsideshell' ? say('dc.shell.marked') : t('dc.fixed', { label: f.fix.label })); } catch (e) { ctx.status(String(e.message || e), true); }
      render();
    } }, f.fix.label) : null;
    return el('li', { className: 'bc-design-finding is-' + f.level, 'data-design-finding': f.id, 'data-level': f.level, 'data-source': source },
      el('p', { className: 'bc-design-head' }, el('span', { className: 'bc-design-level' }, t('dc.level.' + f.level)), ' ', el('strong', {}, f.title)),
      f.why ? el('p', { className: 'bc-muted' }, f.why) : null,
      el('p', { className: 'bc-muted bc-design-basis', 'data-design-basis': f.basis ? f.basis.kind : 'none' }, f.basis ? f.basis.text : t('dc.basis.none')),   // 0.14 MW.595
      f.figures?.length ? el('p', { className: 'bc-design-figs' }, f.figures.join('; ')) : null,
      showBtn || fix ? el('div', { className: 'bc-design-acts' }, showBtn, fix) : null);
  }
  function group(id, label, findings, extra = [], head = []) {
    const need = findings.filter((f) => f.level !== 'ok'), fine = findings.filter((f) => f.level === 'ok');
    const more = fine.length ? el('details', { className: 'bc-find-details', 'data-design-fine': id, open: openFine.has(id) }, el('summary', {}, t('dc.fine', { n: fine.length })), el('ul', { className: 'bc-design-list' }, fine.map((f) => card(f, id)))) : null;
    more?.addEventListener('toggle', () => { if (more.open) openFine.add(id); else openFine.delete(id); });
    const sendable = need.filter((f) => (f.guids || []).some(Boolean));
    const bcf = ctx.saveBcf && sendable.length ? el('div', { className: 'bc-design-acts' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-design-bcf': id, onClick: async () => {
      try {
        const got = await ctx.saveBcf(sendable.map((f) => ({ title: f.title, description: [f.why, (f.figures || []).join('; '), f.basis?.text].filter(Boolean).join('\n'), guids: f.guids.filter(Boolean) })), label);
        if (got) ctx.status(say('dc.shell.bcf.saved', got));
      } catch (e) { console.error(e); ctx.status(String(e.message || e), true); }
    } }, say('dc.shell.bcf'))) : null;
    return el('section', { className: 'bc-design-group', 'data-design-group': id },
      el('h3', { className: 'bc-h' }, label + (need.length ? ' (' + need.length + ')' : '')),
      ...head,
      need.length ? el('ul', { className: 'bc-design-list' }, need.map((f) => card(f, id))) : null,
      bcf, more, ...extra);
  }

  /** What a regulations add-on's own problems already report: 'guid|topic'. */
  function covered() {
    const out = new Set();
    if (!ctx.rulesOn()) return out;
    try {
      for (const p of window.ccProblems?.store?.list({ accepted: 'show' }) || []) {
        const topic = COVERED[p.code];
        if (topic && p.severity !== 'note') for (const a of p.about || []) out.add(a.id + '|' + topic);
      }
    } catch (e) { console.error(e); }
    return out;
  }
  /** 0.12 DOME.31: what the regulations add-on says about the picked places (null = no add-on). */
  const coverageNow = () => { try { return ctx.coverage ? ctx.coverage() : null; } catch (e) { return null; } };
  /** The buildings the add-ons call engineered (a provider's `engineered`), against the picked places' packs. */
  function coverageList(gots) {
    const eng = gots.flatMap((g) => (g && Array.isArray(g.engineered) ? g.engineered : []));
    if (!eng.length) return [];
    const openPlaces = () => { if (!(ctx.openPlaces && ctx.openPlaces())) throw new Error(t('dc.f.coverage.noplace.off')); };
    return coverageFindings(eng, coverageNow(), { t, openPlaces });
  }
  /** Which drawings are hidden can change with no edit (the tree, Hide, a view): part of the signature. */
  const drawingsShown = () => { try { return ctx.drawingShown && last?.drawings ? last.drawings.map((u) => (ctx.drawingShown(u) ? 1 : 0)).join('') : ''; } catch (e) { return ''; } };
  const signature = () => {
    const ed = ctx.editor(), f = ed?.api?.file?.(ed.mid);
    return [ed ? ed.mid : 'none', f ? f.version : 0, getDisplayUnits(), [...covered()].join(), designProviders().map((p) => p.id).join(), JSON.stringify(readRaw()), JSON.stringify(readMarks()), JSON.stringify(coverageNow()), gw.signature(), drawingsShown()].join('/');
  };

  /** 0.14 MW.595: what our own finding rests on, in words: our starting figure (or the person's own typed over it), or a method. */
  const coreBasis = (f) => {
    const b = f.basis || basisOf(f.kind, cleanLimits(readRaw()).from);
    return b.kind === 'ours' ? { kind: 'ours', text: t(b.yours ? 'dc.basis.yours' : 'dc.basis.ours') } : { kind: 'method', text: say('dc.basis.m.' + b.method) };
  };
  const coreFinding = (f) => {
    const vars = { ...f.vars };
    if (f.group === 'outsideshell') {   // 0.16 MW.1586
      const b = coreBasis(f), mark = f.kind !== 'shellnone';
      return { id: f.id, level: f.level, title: say('dc.f.' + f.kind + '.title', vars), why: say('dc.f.' + f.kind + '.why', vars), figures: f.figures.map(figText), guids: f.guids,
        basis: { kind: b.kind, text: mark ? b.text + ' ' + say('dc.basis.confirm') : b.text },
        ...(mark ? { fix: { label: say('dc.shell.meant'), run: () => ctx.edit(setMeant(f.guids, true), say('dc.shell.meant')) } } : {}) };
    }
    if (f.group === 'living') {   // 0.13 MW.100: the words of a leg, of what is missing and of a piece with no name
      if (vars.leg) vars.leg = t('dc.leg.' + vars.leg);
      if (vars.missingKeys) vars.missing = vars.missingKeys.map((k) => t('dc.role.' + k)).join(', ');
      if (f.kind === 'crossed' && !vars.piece) vars.piece = t('dc.liv.apiece');
      if (f.kind === 'walkpiece' && !vars.piece) vars.piece = t('dc.liv.itspiece');
    }
    if (f.kind === 'roomsmall') {   // 0.16 MW.1153: the limit in the model's area unit; a room with no name is "a room"
      vars.min = roomAreaText(vars.min || 0, areaImp());   // ft2 for an imperial model, else m2
      if (!vars.name) vars.name = t('dc.f.roomsmall.noname');
    }
    if (f.group === 'doorclear') {   // 0.16 MW.1041
      vars.what = t('dc.thing.' + vars.what);
      vars.reach = lenMark(f.figures[0]?.value || 0, getDisplayUnits());
    }
    if (f.group === 'ceilingterminals') {   // 0.16 MW.1471
      if (vars.side) vars.side = t('dc.ct.side.' + vars.side);
      if (f.figures[0]) vars.reach = lenMark(f.figures[0].value, getDisplayUnits());
    }
    if (f.group === 'offdrawing') {
      if (vars.dist !== undefined) vars.dist = lenMark(vars.dist, getDisplayUnits());
      if (f.out) vars.side = t('dc.gw.side.' + sideOf(f.out));
    }
    if (f.group === 'bearing') {
      if (f.out) vars.side = t('dc.gw.side.' + (Math.abs(f.out[0]) >= Math.abs(f.out[1]) ? (f.out[0] > 0 ? 'right' : 'left') : (f.out[1] > 0 ? 'top' : 'bottom')));
      if (vars.seat !== undefined) vars.seat = lenMark(vars.seat, getDisplayUnits());
      if (vars.need !== undefined) vars.need = lenMark(vars.need, getDisplayUnits());
      if (vars.on) vars.on = t('dc.bearing.on.' + vars.on);
    }
    return { id: f.id, level: f.level, title: t('dc.f.' + f.kind + '.title', vars), why: t('dc.f.' + f.kind + '.why', vars), figures: f.figures.map(figText), guids: f.guids, basis: coreBasis(f), ...(f.draw ? { draw: f.draw } : {}), ...(f.zoomAt ? { zoomAt: f.zoomAt } : {}) };
  };
  const groundFinding = (f) => coreFinding({ ...f, basis: basisOf(f.kind, cleanLimits(readRaw()).from) });
  function groundGroup(input, all) {
    const res = gw.run(input), list = (res.report?.findings || []).map(groundFinding), { head, body } = gw.content(res);
    all.push(...list);
    const see = el('details', { className: 'bc-find-details', 'data-design-notseen': 'ground' }, el('summary', {}, t('dc.notseen')), el('p', { className: 'bc-muted' }, t('dc.see.ground')));
    return group('ground', t('dc.group.ground'), list, [...body, see], head);
  }
  /** 0.13 MW.100: the Living group's findings over the model's pieces, with the person's marks and typed limits. */
  const livingNow = (input) => runLivingChecks({ rooms: input.rooms, pieces: input.pieces || [], marks: readMarks() }, cleanLimits(raw).values);
  // ---- MW.1259 Fixtures against a table: the person's table (kept in the model) against the fixtures the model holds
  let fixtureDraft = null;
  const fixtureNow = (input) => {
    const table = fixtureTable(input.fixtureText), found = fixtureCount(input.fixtures, readMarks());
    const res = fixtureCompare(table.rows, found, input.levels);
    const kindName = (k) => t('dc.fix.kind.' + k), levelText = (v) => v || t('dc.fix.all');
    const findings = res.lines.filter((l) => l.diff < 0).map((l) => ({
      id: 'fixshort:' + l.line, level: 'act', title: t('dc.f.fixshort.title', { kind: kindName(l.kind), level: levelText(l.level) }),
      why: t(l.noLevel ? 'dc.f.fixshort.nolevel' : 'dc.f.fixshort.why', { wanted: l.wanted, found: l.found, short: -l.diff, level: l.level }),
      figures: [], guids: l.guids, basis: { kind: 'yours', text: t('dc.fix.basis') }, ...(l.storey !== null ? { planStorey: l.storey, planName: l.level } : {}),
    }));
    return { table, res, findings, kindName, levelText };
  };
  function fixtureGroup(input, all) {
    const f = fixtureNow(input);
    all.push(...f.findings);
    const area = el('textarea', { className: 'form-control form-control-sm', rows: 5, 'data-fixture-text': '', spellcheck: false, 'aria-label': t('dc.fix.text'), placeholder: t('dc.fix.ph'), maxLength: 20000 });
    area.value = fixtureDraft ?? input.fixtureText;
    area.addEventListener('keydown', (e) => e.stopPropagation());
    area.addEventListener('input', () => { fixtureDraft = area.value; });
    const apply = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fixture-apply': '', onClick: () => {
      const text = area.value;
      fixtureDraft = null;
      if (text !== input.fixtureText) { try { ctx.edit(setFixtureText(text), t('dc.fix.title')); } catch (e) { console.error(e); ctx.status(String(e.message || e), true); return; } }
      render();
    } }, t('dc.fix.apply'));
    const row = (kind, level, wanted, found, diff, attrs) => el('tr', attrs, el('td', {}, f.kindName(kind)), el('td', {}, f.levelText(level)), el('td', { className: 'n' }, wanted), el('td', { className: 'n' }, String(found)), el('td', { className: 'n' }, diff));
    const signed = (n) => (n > 0 ? '+' : '') + n;
    const lines = [...f.res.lines.map((l) => row(l.kind, l.level, String(l.wanted), l.found, signed(l.diff), { 'data-fixture-line': String(l.line), 'data-diff': String(l.diff) })),
      ...(f.table.rows.length ? f.res.unnamed.map((u) => row(u.kind, u.level || t('dc.fix.nolevel'), t('dc.fix.notnamed'), u.found, '', { 'data-fixture-unnamed': u.kind, className: 'bc-muted' })) : [])];
    const head = [
      el('p', { className: 'bc-muted' }, t('dc.fix.intro', { kinds: FIXTURE_KINDS.map(f.kindName).join(', ') })),
      area, el('div', { className: 'bc-design-acts' }, apply),
      ...f.table.errors.map((e) => el('p', { className: 'bc-muted bc-fx-err', 'data-fixture-error': e.code }, t('dc.fix.err.' + e.code, { line: e.line, text: e.text }))),
      lines.length ? el('div', { className: 'bc-qto-wrap' }, el('table', { className: 'bc-qto-table bc-fix-table', 'data-fixture-result': '' },
        el('thead', {}, el('tr', {}, ['kind', 'level', 'wanted', 'found', 'diff'].map((c) => el('th', {}, t('dc.fix.col.' + c))))), el('tbody', {}, lines))) : null,
    ].filter(Boolean);
    return group('fixtures', t('dc.fix.title'), f.findings, [], head);
  }
  /** 0.12 DOME.23: every finding now (BimCraft's own, then the add-ons'), for the top bar's Problems flag. Reads the model; writes nothing. */
  function collect() {
    const ed = ctx.editor();
    if (!ed) return [];
    const all = [];
    try {
      const input = readInput(ed);
      input.covered = covered();
      all.push(...runDesignChecks(input, readRaw()).findings.map(coreFinding));
      try { all.push(...(gw.run(input).report?.findings || []).map(groundFinding)); } catch (e) { console.error(e); }   // 0.15 MW.688
      try { all.push(...fixtureNow(input).findings); } catch (e) { console.error(e); }   // MW.1259
      all.push(...runLivingChecks({ rooms: input.rooms, pieces: input.pieces || [], marks: readMarks() }, cleanLimits(readRaw()).values).findings.filter((f) => f.level !== 'ok').map(coreFinding));   // 0.13 MW.100: joins the Problems flag
    } catch (e) { console.error(e); }
    const gots = [];
    for (const p of designProviders()) {
      try { const got = p.check(); if (got) { gots.push(got); all.push(...(got.findings || []).map((f) => ({ ...f, figures: f.figures || [], basis: cleanBasis(f.basis) }))); } } catch (e) { console.error(e); }
    }
    try { all.push(...coverageList(gots)); } catch (e) { console.error(e); }
    return all;
  }

  function livingGroup(input, all) {
    const lr = livingNow(input), list = lr.findings.map(coreFinding);
    all.push(...list.filter((f) => f.level !== 'ok'));
    if (drawnId && !list.some((f) => f.id === drawnId)) { drawnId = null; try { const pv = ctx.plan?.(); if (pv) { pv.livingDraw = null; pv.render?.(); } } catch (e) { /* no plan */ } }
    const c = cleanLimits(raw), typed = raw.people !== undefined && raw.people !== '';
    const people = el('input', { type: 'text', inputmode: 'numeric', className: 'form-control form-control-sm', 'data-living-people': '', autocomplete: 'off', value: typed ? String(c.values.people) : '', placeholder: '0' });
    const bad = el('small', { className: 'bc-muted', 'data-living-people-note': '' });
    people.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') people.blur(); });
    people.addEventListener('change', () => {
      const s = people.value.trim();
      if (s === '') delete raw.people;
      else {
        const n = Number(s.replace(',', '.')), p = cleanLimits({ people: Number.isFinite(n) ? Math.round(n) : 'x' }).problems.find((x) => x.field === 'people');
        if (p) { bad.textContent = t('dc.limits.bad', { lo: p.lo, hi: p.hi }); people.classList.add('is-invalid'); return; }
        raw.people = Math.round(n);
      }
      try { localStorage.setItem(LIMITS_KEY, JSON.stringify(raw)); } catch (e) { /* this tab only */ }
      drawLimits(); render();
      box.querySelector('[data-living-people]')?.focus({ preventScroll: true });
    });
    const pick = el('select', { className: 'form-select form-select-sm', 'data-living-mark': '', 'aria-label': t('dc.liv.mark') },
      el('option', { value: '' }, t('dc.liv.mark.pick')), ...MARK_ROLES.map((r) => el('option', { value: r }, t('dc.role.' + r))), el('option', { value: '-' }, t('dc.role.clear')));
    pick.addEventListener('change', () => {
      const v = pick.value;
      if (!v) return;
      const sel = (ctx.selected ? ctx.selected() : []).filter(Boolean), pieceGuids = new Set((input.pieces || []).map((p) => p.guid));
      const mine = sel.filter((g) => pieceGuids.has(g));
      pick.value = '';
      if (!mine.length) { ctx.status(t('dc.liv.mark.none'), true); return; }
      const m = readMarks();
      for (const g of mine) { if (v === '-') delete m[g]; else m[g] = v; }
      saveMarks(m);
      ctx.status(v === '-' ? t('dc.liv.cleared', { n: mine.length }) : t('dc.liv.marked', { n: mine.length, role: t('dc.role.' + v) }));
      render();
    });
    const nm = Object.keys(readMarks()).length;
    const head = [
      el('p', { className: 'bc-muted', 'data-living-note': '' }, t('dc.liv.note')),
      el('div', { className: 'bc-design-living-head' },
        el('label', { className: 'bc-design-limit' }, el('span', {}, t('dc.liv.people')), people, bad),
        el('label', { className: 'bc-design-limit' }, el('span', {}, t('dc.liv.mark')), pick),
        nm ? el('small', { className: 'bc-muted', 'data-living-marks': String(nm) }, t('dc.liv.marks', { n: nm })) : null)];
    const see = el('details', { className: 'bc-find-details', 'data-design-notseen': 'living' }, el('summary', {}, t('dc.notseen')), el('p', { className: 'bc-muted' }, t('dc.see.living')));
    return group('living', t('dc.group.living'), list, [el('p', { className: 'bc-muted' }, t('dc.looked', { n: t('dc.n.living', { n: lr.counted.rooms, p: lr.counted.pieces }) })), see], head);
  }

  function render() {
    sig = signature();
    const ed = ctx.editor();
    dropTips(counted);
    limits.hidden = !ed;
    if (!ed) { last = null; counted.replaceChildren(el('p', { className: 'bc-muted', 'data-design-needs': '' }, t('dc.needs'))); return; }
    const groups = [], all = [];
    // BimCraft's own checks
    try {
      const cov = covered(), input = readInput(ed);
      input.covered = cov;
      const r = runDesignChecks(input, raw);
      last = r;
      r.drawings = input.offDrawing?.underlays || [];
      r.bearingRaw = input.bearing?.raw || {};
      drawBearing(r.bearingRaw);
      r.offRaw = input.offDrawing?.raw || {};
      drawOff(r.offRaw);
      const shaped = r.skipped.find((x) => x.kind === 'shapedwall')?.n || 0;
      const nOf = { openings: t('dc.n.openings', { n: r.counted.openings }), rooms: t('dc.n.rooms', { n: r.counted.rooms }), stairs: t('dc.n.stairs', { s: r.counted.stairs, r: r.counted.ramps }), edges: t('dc.n.edges', { n: r.counted.floors }), bearing: t('dc.n.bearing', { n: r.counted.beams }), doorclear: t('dc.n.doorclear', { d: r.counted.doors, n: r.counted.doorThings }), outsideshell: say('dc.n.outsideshell', { n: r.counted.shellParts }), ceilingterminals: t('dc.n.ceilingterminals', { n: r.counted.ceilingTerminals.terminals, c: r.counted.ceilingTerminals.ceilings, x: r.counted.ceilingTerminals.noCeiling }), offdrawing: t('dc.n.offdrawing', { w: r.offDrawing.counted.walls, c: r.offDrawing.counted.columns, l: r.offDrawing.counted.levels }) };
      for (const g of GROUPS) {
        const list = r.findings.filter((f) => f.group === g).map(coreFinding);
        all.push(...list);
        const see = el('details', { className: 'bc-find-details', 'data-design-notseen': g }, el('summary', {}, t('dc.notseen')), el('p', { className: 'bc-muted' }, g === 'outsideshell' ? say('dc.see.outsideshell') : t('dc.see.' + g, { shaped })));
        const note = g === 'stairs' && cov.size ? el('p', { className: 'bc-muted', 'data-design-regs': '' }, t('dc.regs.left', { n: cov.size })) : null;
        const off = g === 'bearing' && cleanBearing(r.bearingRaw).off;
        const free = g === 'bearing' && r.freeEnds.length ? el('p', { className: 'bc-muted', 'data-bearing-free': String(r.freeEnds.length) }, t('dc.bearing.free', { n: r.freeEnds.length, names: r.freeEnds.slice(0, 8).map((e) => e.name).join(', ') })) : null;
        const looked = el('p', { className: 'bc-muted', ...(off ? { 'data-bearing-off': '' } : {}), ...(g === 'offdrawing' ? { 'data-offdrawing-count': '' } : {}) }, off ? t('dc.bearing.off') : t('dc.looked', { n: nOf[g] }));
        const ct = g === 'ceilingterminals' ? r.counted.ceilingTerminals : null;   // 0.16 MW.1471
        const noGrid = ct?.noGrid ? el('p', { className: 'bc-muted', 'data-ct-nogrid': String(ct.noGrid) }, t('dc.ct.nogrid', { n: ct.noGrid })) : null;
        const notFlat = ct?.notFlat ? el('p', { className: 'bc-muted', 'data-ct-notflat': String(ct.notFlat) }, t('dc.ct.notflat', { n: ct.notFlat })) : null;
        const sk = g === 'offdrawing' ? r.offDrawing.skipped : null;
        const skipped = sk?.levels ? el('p', { className: 'bc-muted', 'data-offdrawing-skipped': String(sk.levels) }, t('dc.offdrawing.skipped', { n: sk.levels, e: sk.elements })) : null;
        const curved = sk?.curved ? el('p', { className: 'bc-muted', 'data-offdrawing-curved': String(sk.curved) }, t('dc.offdrawing.curved', { n: sk.curved })) : null;
        groups.push(group(g, g === 'outsideshell' ? say('dc.group.outsideshell') : t('dc.group.' + g), list, [looked, noGrid, notFlat, skipped, curved, free, note, see].filter(Boolean)));
      }
      try { groups.push(groundGroup(input, all)); } catch (e) { console.error(e); groups.push(el('p', { className: 'bc-muted', role: 'alert' }, t('dc.group.ground') + ': ' + t('dc.failed', { why: String(e.message || e) }))); }   // 0.15 MW.688
      groups.push(livingGroup(input, all));
      try { groups.push(fixtureGroup(input, all)); } catch (e) { console.error(e); }   // MW.1259
    } catch (e) {
      console.error(e);
      groups.push(el('p', { className: 'bc-muted', role: 'alert' }, t('dc.failed', { why: String(e.message || e) })));
    }
    // the add-ons' checks
    const gots = [];
    for (const p of designProviders()) {
      try {
        const got = p.check();
        if (!got) continue;
        gots.push(got);
        const list = (got.findings || []).map((f) => ({ ...f, figures: f.figures || [], basis: cleanBasis(f.basis) }));
        all.push(...list);
        groups.push(group(p.id, String(p.label || p.id), list, [
          got.note ? el('p', { className: 'bc-muted' }, got.note) : null,
          got.notSeen ? el('details', { className: 'bc-find-details', 'data-design-notseen': p.id }, el('summary', {}, t('dc.notseen')), el('p', { className: 'bc-muted' }, got.notSeen)) : null].filter(Boolean)));
      } catch (e) {
        console.error(e);
        groups.push(el('p', { className: 'bc-muted', role: 'alert' }, (p.label || p.id) + ': ' + t('dc.failed', { why: String(e.message || e) })));
      }
    }
    try {
      const cl = coverageList(gots);
      if (cl.length) {
        all.push(...cl);
        groups.push(group('coverage', t('dc.group.coverage'), cl, [el('p', { className: 'bc-muted' }, t('dc.coverage.note')),
          el('details', { className: 'bc-find-details', 'data-design-notseen': 'coverage' }, el('summary', {}, t('dc.notseen')), el('p', { className: 'bc-muted' }, t('dc.coverage.notseen')))]));
      }
    } catch (e) { console.error(e); }
    const act = all.filter((f) => f.level === 'act').length, look = all.filter((f) => f.level === 'look').length;
    counted.replaceChildren(el('p', { className: 'bc-design-count', 'data-design-count': '', 'data-act': String(act), 'data-look': String(look) }, act || look ? t('dc.count', { act, look }) : t('dc.none')), ...groups);
    sig = signature();   // the drawings just read are part of it
  }

  const visible = () => box.isConnected && box.getClientRects().length > 0;
  /** While the tab is on the screen: after an edit, an undo, another model or a change of units, read again. */
  function watch() {
    if (timer) return;
    timer = setInterval(() => {
      if (!visible()) { clearInterval(timer); timer = 0; return; }
      if (box.contains(box.ownerDocument.activeElement) && box.ownerDocument.activeElement.matches('input, textarea')) return;
      if (signature() !== sig) render();
    }, 700);
  }
  onDesignChange(() => { if (visible()) { render(); } else sig = ''; });
  window.addEventListener('bimcraft-units', () => { if (visible()) { drawLimits(); render(); } });
  const api = {
    shown() { raw = readRaw(); drawLimits(); render(); watch(); },
    render,
    collect,
    signature,
    result: () => last,
    selected: () => (ctx.selected ? ctx.selected() : []),   // test hook
    show: (guids) => show(guids),   // test hook: what a finding's Show button does
  };
  return api;
}
