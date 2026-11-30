/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-checks-ui.js — the right panel's Design checks tab (0.12 DOME.22): BimCraft's own checks (design-checks.js over
 * design-read.js) and what add-ons provide (design-hook.js). It reads the model again when the tab is shown and, while it is
 * shown, after an edit, an undo or a change of units. It writes nothing; a finding's own button (an add-on's) may.
 *
 *   mountDesignChecks({ box, editor(), show(guids) → count, openClash(), openModelChecks(), openHelp(), status(text, bad),
 *     rulesOn(), coverage() → { places, covers, review } | null (DOME.31: the picked places' packs, via the regulations add-on), openPlaces() → bool }) → { shown(), render(), result(), collect() → [finding] (for the Problems flag, design-problems.js), signature() }
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { runDesignChecks, cleanLimits, DESIGN_FIELDS, DESIGN_UNITS, DESIGN_START } from './design-checks.js';
import { readDesignInput } from './design-read.js';
import { designProviders, onDesignChange } from './design-hook.js';
import { coverageFindings } from './design-coverage.js';   // 0.12 DOME.31
import { getDisplayUnits, lenMark, fmtAreaMm2, parseLen } from './model-units.js';

export const LIMITS_KEY = 'bimcraft.designlimits';
const GROUPS = ['openings', 'rooms', 'stairs', 'edges'];
/** The stair figures a regulations add-on's problems may already report, by its rule ids. */
const COVERED = { 'stair.riser.max': 'riser', 'stair.tread.min': 'tread', 'stair.width.min': 'width' };

export function mountDesignChecks(ctx) {
  const { box } = ctx;
  if (!box) return null;
  const readRaw = () => { try { return JSON.parse(localStorage.getItem(LIMITS_KEY) || '{}') || {}; } catch (e) { return {}; } };
  let raw = readRaw(), last = null, sig = '', timer = 0, openFine = new Set();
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
  const link = (label, title, hook, run) => tip(el('button', { type: 'button', className: 'btn-line btn-sm-cc', [hook]: '', onClick: run }, label), title);

  const counted = el('div', { 'data-design-results': '', 'aria-live': 'polite' });
  const limitBox = el('div', { className: 'bc-design-limits' });
  const limits = el('details', { className: 'bc-find-details bc-design-limitsec', 'data-design-limits': '' }, el('summary', { className: 'bc-h' }, t('dc.limits')), el('p', { className: 'bc-muted' }, t('dc.limits.help')), limitBox);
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
  const showValue = (k, v) => (unitOf(k) === 'mm' ? lenMark(v, getDisplayUnits()) : String(v));
  function drawLimits() {
    const c = cleanLimits(raw);
    limitBox.replaceChildren(...DESIGN_FIELDS.map((k) => {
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
          if (unitOf(k) === 'mm') { try { v = parseLen(s, getDisplayUnits()); } catch (e) { v = null; } } else v = Number(s.replace(',', '.').replace(/^1\s*:\s*/, ''));
          const next = cleanLimits({ [k]: Number.isFinite(v) ? v : 'x' }), p = next.problems.find((x) => x.field === k);
          if (p) { bad.textContent = t('dc.limits.bad', { lo: showValue(k, p.lo), hi: showValue(k, p.hi) }); input.classList.add('is-invalid'); return; }
          raw[k] = v;
        }
        try { localStorage.setItem(LIMITS_KEY, JSON.stringify(raw)); } catch (e) { /* this tab only */ }
        drawLimits(); render();
        limitBox.querySelector('[data-design-limit="' + k + '"]')?.focus({ preventScroll: true });
      });
      const label = t('dc.limit.' + String(k).replace(/[A-Z]/g, (ch) => '_' + ch.toLowerCase())) + (unitOf(k) === 'm2' ? ' (m²)' : '');
      return el('label', { className: 'bc-design-limit' }, el('span', {}, label), input, bad);
    }), el('button', { type: 'button', className: 'bc-linkbtn', 'data-design-limits-reset': '', onClick: () => { raw = {}; try { localStorage.removeItem(LIMITS_KEY); } catch (e) { /* */ } drawLimits(); render(); } }, t('dc.limits.reset')));
  }

  // ---- one finding
  const figText = (f) => {
    const u = getDisplayUnits();
    const v = f.unit === 'count' ? String(Math.round(f.value)) : f.unit === 'mm' ? lenMark(f.value, u) : f.unit === 'm2' ? fmtAreaMm2(f.value * 1e6, u, true) : '1 : ' + Number(f.value.toFixed(1));
    return t('dc.fig.' + String(f.id).replace(/[A-Z]/g, (ch) => '_' + ch.toLowerCase())) + ': ' + v;   // figure ids camelCase, keys snake_case
  };
  function show(guids) {
    const n = ctx.show(guids);
    ctx.status(n ? t('dc.shown', { n }) : t('dc.show.gone'), !n);
  }
  function card(f, source) {
    const guids = (f.guids || []).filter(Boolean);
    const showBtn = guids.length ? tip(el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-design-show': f.id, onClick: () => show(guids) }, t('dc.show')), t('dc.show.tip')) : null;
    const fix = f.fix ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-design-fix': f.id, onClick: async () => {
      try { await f.fix.run(); ctx.status(t('dc.fixed', { label: f.fix.label })); } catch (e) { ctx.status(String(e.message || e), true); }
      render();
    } }, f.fix.label) : null;
    return el('li', { className: 'bc-design-finding is-' + f.level, 'data-design-finding': f.id, 'data-level': f.level, 'data-source': source },
      el('p', { className: 'bc-design-head' }, el('span', { className: 'bc-design-level' }, t('dc.level.' + f.level)), ' ', el('strong', {}, f.title)),
      f.why ? el('p', { className: 'bc-muted' }, f.why) : null,
      f.figures?.length ? el('p', { className: 'bc-design-figs' }, f.figures.join('; ')) : null,
      showBtn || fix ? el('div', { className: 'bc-design-acts' }, showBtn, fix) : null);
  }
  function group(id, label, findings, extra = []) {
    const need = findings.filter((f) => f.level !== 'ok'), fine = findings.filter((f) => f.level === 'ok');
    const more = fine.length ? el('details', { className: 'bc-find-details', 'data-design-fine': id, open: openFine.has(id) }, el('summary', {}, t('dc.fine', { n: fine.length })), el('ul', { className: 'bc-design-list' }, fine.map((f) => card(f, id)))) : null;
    more?.addEventListener('toggle', () => { if (more.open) openFine.add(id); else openFine.delete(id); });
    return el('section', { className: 'bc-design-group', 'data-design-group': id },
      el('h3', { className: 'bc-h' }, label + (need.length ? ' (' + need.length + ')' : '')),
      need.length ? el('ul', { className: 'bc-design-list' }, need.map((f) => card(f, id))) : null,
      more, ...extra);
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
  const signature = () => {
    const ed = ctx.editor(), f = ed?.api?.file?.(ed.mid);
    return [ed ? ed.mid : 'none', f ? f.version : 0, getDisplayUnits(), [...covered()].join(), designProviders().map((p) => p.id).join(), JSON.stringify(readRaw()), JSON.stringify(coverageNow())].join('/');
  };

  const coreFinding = (f) => { const vars = { ...f.vars }; return { id: f.id, level: f.level, title: t('dc.f.' + f.kind + '.title', vars), why: t('dc.f.' + f.kind + '.why', vars), figures: f.figures.map(figText), guids: f.guids }; };
  /** 0.12 DOME.23: every finding now (BimCraft's own, then the add-ons'), for the top bar's Problems flag. Reads the model; writes nothing. */
  function collect() {
    const ed = ctx.editor();
    if (!ed) return [];
    const all = [];
    try {
      const input = readDesignInput(ed, { t });
      input.covered = covered();
      all.push(...runDesignChecks(input, readRaw()).findings.map(coreFinding));
    } catch (e) { console.error(e); }
    const gots = [];
    for (const p of designProviders()) {
      try { const got = p.check(); if (got) { gots.push(got); all.push(...(got.findings || []).map((f) => ({ ...f, figures: f.figures || [] }))); } } catch (e) { console.error(e); }
    }
    try { all.push(...coverageList(gots)); } catch (e) { console.error(e); }
    return all;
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
      const cov = covered(), input = readDesignInput(ed, { t });
      input.covered = cov;
      const r = runDesignChecks(input, raw);
      last = r;
      const shaped = r.skipped.find((x) => x.kind === 'shapedwall')?.n || 0;
      const nOf = { openings: t('dc.n.openings', { n: r.counted.openings }), rooms: t('dc.n.rooms', { n: r.counted.rooms }), stairs: t('dc.n.stairs', { s: r.counted.stairs, r: r.counted.ramps }), edges: t('dc.n.edges', { n: r.counted.floors }) };
      for (const g of GROUPS) {
        const list = r.findings.filter((f) => f.group === g).map(coreFinding);
        all.push(...list);
        const see = el('details', { className: 'bc-find-details', 'data-design-notseen': g }, el('summary', {}, t('dc.notseen')), el('p', { className: 'bc-muted' }, t('dc.see.' + g, { shaped })));
        const note = g === 'stairs' && cov.size ? el('p', { className: 'bc-muted', 'data-design-regs': '' }, t('dc.regs.left', { n: cov.size })) : null;
        groups.push(group(g, t('dc.group.' + g), list, [el('p', { className: 'bc-muted' }, t('dc.looked', { n: nOf[g] })), note, see].filter(Boolean)));
      }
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
        const list = (got.findings || []).map((f) => ({ ...f, figures: f.figures || [] }));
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
  }

  const visible = () => box.isConnected && box.getClientRects().length > 0;
  /** While the tab is on the screen: after an edit, an undo, another model or a change of units, read again. */
  function watch() {
    if (timer) return;
    timer = setInterval(() => {
      if (!visible()) { clearInterval(timer); timer = 0; return; }
      if (box.contains(box.ownerDocument.activeElement) && box.ownerDocument.activeElement.matches('input')) return;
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
  };
  return api;
}
