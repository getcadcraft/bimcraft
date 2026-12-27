/* SPDX-License-Identifier: Apache-2.0 */
/**
 * portalframe-ui.js: Structure > Portal frame building (0.14 MW.393). A button beside Pipe rack in the Structure toolbar ([data-portal-frame], put there by struct-ui.js through
 * mountPortal(A)) opens the card [data-pf-dlg]: the buildings already in the file (Edit / Release / Delete) and the numbers (span, eave height, slope in degrees or "1 in n",
 * bays and bay spacing, steel or timber, frame, purlin, girt and brace sections, haunch, bracing in the end bays, footings, rafters or truss, where it stands and which way).
 * The card shows the counts and the ridge height as you type. Placing by two clicks on the plan shows a footprint there and the frames' outline in the 3D view. Place / Apply writes it through portalframe-bim.js: one IfcElementAssembly with every piece an ordinary element.
 * One undo step each. Test hook: window.bimcraftPortal = { open, state }.
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { fmtLen, parseLen } from './model-units.js';
import { unitFmt, assemblyUnits } from './object-units.js';   // 0.13 MU.3: units per object
import { familyRows } from './shapes/sections.js';
import { readPortals, placePortal, changePortal, releasePortal, removePortals, sectionSpec, startSections } from './portalframe-bim.js';
import { defaults, clean, build, outline, slopeFromText, RULE } from './portalframe.js';

const SECTION_FIELDS = ['colSection', 'rafterSection', 'purlinSection', 'girtSection', 'braceSection'];

export function mountPortal(A, MU = null) {
  const t = (...a) => A.t(...a);
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const L = (mm) => fmtLen(mm, A.units());
  const levelGuid = () => A.S.data.levels.find((l) => l.id === A.S.level)?.guid;
  const R = { state: null, open: null };
  const anchor = A.root.querySelector('[data-plant-rack]') || A.root.querySelector('[data-mtool="footing"]');
  if (!anchor || A.root.querySelector('[data-portal-frame]')) return R;
  const btn = el('button', { type: 'button', className: 'bc-tool', title: t('pf.dlg.title'), 'data-portal-frame': '' }, el('i', { className: 'bi bi-houses', 'aria-hidden': 'true' }), el('span', {}, t('pf.dlg.tool')));
  anchor.after(btn);

  function open() {
    const ed = A.ed();
    if (!ed || ed.mid == null || !A.S.data) { A.host.status(t('pf.dlg.nomodel'), true); return; }
    let list0 = [];
    try { list0 = readPortals(W()); } catch (e) { list0 = []; }
    const body = el('div', { className: 'bc-plant-body' });
    const dlg = el('dialog', { className: 'bc-dialog bc-dialog-wide', 'aria-labelledby': 'bc-pf-h', 'data-pf-dlg': '' },
      el('form', { method: 'dialog', noValidate: true }, el('h2', { className: 'bc-h', id: 'bc-pf-h' }, t('pf.dlg.title2')), body));
    dlg.addEventListener('close', () => dlg.remove());
    A.root.append(dlg);
    R.open = dlg;

    function list() {
      const rows = list0.map((p) => el('li', { 'data-pf-row': p.guid },
        el('span', {}, t('pf.dlg.row', { span: unitFmt(assemblyUnits(A.S.data?.ownUnits?.byGuid, p), A.units(), L)(p.rec.span), bays: p.rec.bays, n: p.parts.length })),
        el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', 'data-pf-edit': p.guid, onclick: () => form(p) }, t('pf.dlg.edit')),
        el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', 'data-pf-release': p.guid, onclick: () => { A.commit(releasePortal(p.guid), { label: t('pf.dlg.tool'), verb: t('pf.verb.released') }); dlg.close(); } }, t('pf.dlg.release')),
        el('button', { type: 'button', className: 'bc-btn btn-line btn-danger btn-sm-cc', 'data-pf-delete': p.guid, onclick: () => { A.commit(removePortals([p.guid]), { label: t('pf.dlg.tool'), verb: t('model.verb.deleted') }); dlg.close(); } }, t('pf.dlg.delete'))));
      body.replaceChildren(el('p', { className: 'bc-sub' }, t('pf.dlg.lede')), el('ul', { className: 'bc-plant-list' }, ...(rows.length ? rows : [el('li', {}, t('pf.dlg.none'))])),
        el('div', { className: 'bc-dlg-actions' }, el('button', { type: 'button', className: 'bc-btn btn-plot btn-sm-cc', 'data-pf-new': '', onclick: () => form(null) }, t('pf.dlg.new')),
          el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', onclick: () => dlg.close() }, t('pf.dlg.close'))));
    }

    function form(cur) {
      const rec = cur ? JSON.parse(JSON.stringify(cur.rec)) : defaults('steel');
      if (!cur) Object.assign(rec, startFor(rec.span, rec.material));
      R.state = rec;
      let edited = !!cur;   // the sections were typed over: do not replace them when the span changes
      // 0.13 MU.3: a building with units of its own is read and typed in them
      const units = assemblyUnits(A.S.data?.ownUnits?.byGuid, cur) || A.units(), F = unitFmt(units, A.units(), L);
      const out = el('div', { className: 'bc-plant-out', 'data-pf-out': '' });
      const applyBtn = el('button', { type: 'button', className: 'bc-btn btn-plot btn-sm-cc', 'data-pf-apply': '' }, t(cur ? 'pf.dlg.apply' : 'pf.dlg.place'));
      const field = (key, input) => el('label', { className: 'bc-dlg-field' }, t(key), input);
      const lenIn = (key, get, set, attr) => {
        const i = el('input', { type: 'text', className: 'bc-input', value: F(get()), 'data-pf-field': attr });
        i.addEventListener('change', () => { const v = parseLen(i.value, units); if (Number.isFinite(v)) set(v); i.value = F(get()); update(); });
        return field(key, i);
      };
      const numIn = (key, get, set, attr) => {
        const i = el('input', { type: 'text', className: 'bc-input', value: String(get()), 'data-pf-field': attr });
        i.addEventListener('change', () => { const v = Number(i.value); if (Number.isFinite(v)) set(v); i.value = String(get()); update(); });
        return field(key, i);
      };
      const slopeIn = () => {
        const i = el('input', { type: 'text', className: 'bc-input', value: String(Math.round(rec.slope * 1000) / 1000), 'data-pf-field': 'slope', title: t('pf.f.slope.hint') });
        i.addEventListener('change', () => { const v = slopeFromText(i.value); if (v !== null) rec.slope = v; i.value = String(Math.round(rec.slope * 1000) / 1000); update(); });
        return field('pf.f.slope', i);
      };
      const names = new Set();
      const secIn = (key, k) => {
        const i = el('input', { type: 'text', className: 'bc-input', value: rec[k], list: 'bc-pf-names-' + (rec.material), 'data-pf-field': k });
        i.addEventListener('change', () => { rec[k] = i.value.trim(); edited = true; update(); });
        return field(key, i);
      };
      const dl = el('datalist', { id: 'bc-pf-names-steel' }, ...['IPE', 'HEA', 'HEB', 'UB', 'UC', 'W', 'UPN', 'PFC', 'C', 'L'].flatMap((f) => familyRows(f).map((r) => (names.has(r.name) ? null : (names.add(r.name), el('option', { value: r.name }))))).filter(Boolean));
      const sel = (key, options, get, set, attr) => {
        const s = el('select', { className: 'bc-input', 'data-pf-field': attr }, ...options.map(([v, l]) => el('option', { value: v }, l)));
        s.value = String(get());
        s.addEventListener('change', () => { set(s.value); update(); });
        return field(key, s);
      };
      const chk = (key, k) => {
        const i = el('input', { type: 'checkbox', checked: !!rec[k], 'data-pf-field': k });
        i.addEventListener('change', () => { rec[k] = i.checked; update(); });
        return el('label', { className: 'bc-dlg-field bc-dlg-check' }, i, ' ', t(key));
      };
      const fillSections = () => { for (const k of SECTION_FIELDS) { const i = body.querySelector('[data-pf-field="' + k + '"]'); if (i) i.value = rec[k]; } };
      const clickBtn = el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', 'data-pf-click': '', title: t('pf.click.hint'), onclick: () => {
        for (const i of body.querySelectorAll('input[type="text"]')) i.dispatchEvent(new Event('change'));
        const r = clean(rec);
        if (r) { dlg.close(); pickOnPlan(r, cur); }
      } }, t('pf.click.button'));
      const startBtn = el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', 'data-pf-start': '', onclick: () => { Object.assign(rec, startFor(rec.span, rec.material)); edited = false; fillSections(); update(); } }, t('pf.dlg.start'));
      function update() {
        if (!edited) { Object.assign(rec, startFor(rec.span, rec.material)); fillSections(); }
        const r = clean(rec);
        if (!r) { out.textContent = t('pf.dlg.bad'); applyBtn.disabled = true; return; }
        let bad = null;
        try { for (const k of SECTION_FIELDS) sectionSpec(r[k], r.material, W()); } catch (e) { bad = e.key === 'portal.err.size' ? t('pf.prob.size') : t('pf.prob.section'); }
        const g = build(r);
        applyBtn.disabled = !!bad;
        out.replaceChildren(el('p', { 'data-pf-count': String(g.stats.members) }, t('pf.dlg.count', { n: g.stats.members, c: g.stats.columns, b: g.stats.beams, m: g.stats.braces, f: g.stats.frames, h: F(g.stats.ridge) })), ...(bad ? [el('p', { className: 'bc-err' }, bad)] : []));
      }
      applyBtn.addEventListener('click', () => {
        for (const i of body.querySelectorAll('input[type="text"]')) i.dispatchEvent(new Event('change'));
        const r = clean(rec);
        if (!r) return;
        const guid = levelGuid();
        if (!guid) { A.host.status(t('model.err.nolevel'), true); return; }
        A.commit(cur ? changePortal(cur.guid, r) : placePortal({ storey: guid, rec: r }), { label: t('pf.dlg.tool'), verb: t(cur ? 'model.verb.changed' : 'model.verb.placed') });
        dlg.close();
      });
      body.replaceChildren(
        el('p', { className: 'bc-sub' }, t('pf.dlg.level', { level: A.S.data.levels.find((l) => l.id === A.S.level)?.name || '' })), dl,
        el('div', { className: 'bc-plant-grid' },
          lenIn('pf.f.span', () => rec.span, (v) => { rec.span = v; }, 'span'), lenIn('pf.f.eave', () => rec.eave, (v) => { rec.eave = v; }, 'eave'), slopeIn(),
          numIn('pf.f.bays', () => rec.bays, (v) => { rec.bays = Math.round(v); }, 'bays'), lenIn('pf.f.bay', () => rec.bay, (v) => { rec.bay = v; }, 'bay'),
          sel('pf.f.material', [['steel', t('pf.material.steel')], ['timber', t('pf.material.timber')]], () => rec.material, (v) => { rec.material = v; Object.assign(rec, startFor(rec.span, v)); edited = false; const d = body.querySelector('[data-pf-field="material"]'); void d; fillSections(); }, 'material'),
          sel('pf.f.roof', [['rafter', t('pf.roof.rafter')], ['truss', t('pf.roof.truss')]], () => rec.roof, (v) => { rec.roof = v; }, 'roof'),
          sel('pf.f.chord', [['pitched', t('pf.chord.pitched')], ['flat', t('pf.chord.flat')]], () => rec.chord, (v) => { rec.chord = v; }, 'chord'),
          sel('pf.f.web', [['pratt', t('pf.web.pratt')], ['warren', t('pf.web.warren')]], () => rec.web, (v) => { rec.web = v; }, 'web'),
          lenIn('pf.f.trussdepth', () => rec.trussDepth, (v) => { rec.trussDepth = v; }, 'trussDepth'),
          secIn('pf.f.col', 'colSection'), secIn('pf.f.rafter', 'rafterSection'), lenIn('pf.f.haunch', () => rec.haunch, (v) => { rec.haunch = v; }, 'haunch'),
          secIn('pf.f.purlin', 'purlinSection'), lenIn('pf.f.purlinsp', () => rec.purlinSpacing, (v) => { rec.purlinSpacing = v; }, 'purlinSpacing'),
          secIn('pf.f.girt', 'girtSection'), lenIn('pf.f.girtsp', () => rec.girtSpacing, (v) => { rec.girtSpacing = v; }, 'girtSpacing'),
          secIn('pf.f.brace', 'braceSection'),
          lenIn('pf.f.origin.x', () => rec.origin[0], (v) => { rec.origin[0] = v; }, 'x'), lenIn('pf.f.origin.y', () => rec.origin[1], (v) => { rec.origin[1] = v; }, 'y'),
          numIn('pf.f.angle', () => rec.angle, (v) => { rec.angle = v; }, 'angle')),
        el('div', { className: 'bc-plant-grid' }, chk('pf.f.bracefirst', 'braceFirst'), chk('pf.f.bracelast', 'braceLast'), chk('pf.f.braceroof', 'braceRoof'), chk('pf.f.bracewalls', 'braceWalls'),
          chk('pf.f.footings', 'footings'), chk('pf.f.grid', 'grid'), chk('pf.f.levels', 'levels')),
        out, el('p', { className: 'bc-sub' }, t('pf.dlg.rule', { rule: t('pf.rule.' + rec.material) })), el('p', { className: 'bc-sub', 'data-pf-note': '' }, t('pf.dlg.note')),
        el('div', { className: 'bc-dlg-actions' }, el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', 'data-pf-back': '', onclick: list }, t('pf.dlg.back')), startBtn, ...(cur ? [] : [clickBtn]), applyBtn));
      update();
    }
    list();
    dlg.showModal();
  }
  /** Two clicks on the plan: the start corner, then the direction and length (bays = length / bay spacing; Alt keeps the bay count and the spacing follows). Esc cancels. */
  function pickOnPlan(rec0, cur) {
    const lvl = A.S.level;
    if (!MU?.ensurePlan?.(lvl)) { A.host.status(t('pf.click.noplan'), true); return; }
    const st = { a: null, b: null, rec: rec0 };
    const stop = () => { MU.setPlaceHook(null); window.removeEventListener('keydown', onKey, true); show3d(null); R.picking = null; };
    /** The live outline in the 3D view (frames, eaves, ridge) on the level being placed on; null clears it. */
    function show3d(r) {
      const v = A.host.view3d?.();
      if (!v) return;
      const z = A.S.data.levels.find((l) => l.id === lvl)?.elevation || 0;
      const lines = r && clean(r) ? outline(r).map(([x1, y1, z1, x2, y2, z2]) => [x1, y1, z1 + z, x2, y2, z2 + z]) : null;
      v.draw(lines ? { lines } : null);
      st.outline = lines ? lines.length : 0;
    }
    const onKey = (e) => { if (e.key === 'Escape') { stop(); A.host.status(t('pf.click.cancel')); } };
    window.addEventListener('keydown', onKey, true);
    R.picking = st;
    const pt = (p, e) => { try { const q = A.snapAt(p, e)?.p; if (q) return [q[0], q[1]]; } catch (x) { void x; } return [p[0], p[1]]; };
    /** The record for the pointer at q: direction, and bays or spacing from the length. */
    const fit = (q, e) => {
      const r = JSON.parse(JSON.stringify(rec0));
      r.origin = [st.a[0], st.a[1]];
      const dx = q[0] - st.a[0], dy = q[1] - st.a[1], len = Math.hypot(dx, dy);
      if (len < 1) return r;
      r.angle = Math.round(Math.atan2(dy, dx) * 180 / Math.PI * 100) / 100;
      if (e && e.altKey) r.bay = Math.min(15000, Math.max(1000, len / r.bays));
      else r.bays = Math.min(40, Math.max(1, Math.round(len / r.bay)));
      return r;
    };
    MU.setPlaceHook({
      move(p, e) {
        if (!st.a) { st.hover = pt(p, e); show3d({ ...rec0, origin: st.hover }); return; }
        st.b = pt(p, e); st.rec = fit(st.b, e); show3d(st.rec);
      },
      click(p, e) {
        const q = pt(p, e);
        if (!st.a) { st.a = q; st.b = q; A.host.status(t('pf.click.second')); return; }
        const r = clean(fit(q, e));
        if (!r) return;
        const guid = levelGuid();
        stop();
        if (!guid) { A.host.status(t('model.err.nolevel'), true); return; }
        A.commit(placePortal({ storey: guid, rec: r }), { label: t('pf.dlg.tool'), verb: t('model.verb.placed') });
      },
      overlay(o) {
        const q = st.a || st.hover;
        if (!q) return;
        const r = st.a ? st.rec : { ...rec0, origin: q };
        const c = Math.cos(r.angle * Math.PI / 180), s = Math.sin(r.angle * Math.PI / 180), len = r.bays * r.bay;
        const P = (x, y) => [r.origin[0] + x * c - y * s, r.origin[1] + x * s + y * c];
        o.walls.push([P(0, 0), P(len, 0), P(len, r.span), P(0, r.span)]);
        for (let i = 0; i <= r.bays; i++) o.walls.push([P(i * r.bay - 40, 0), P(i * r.bay + 40, 0), P(i * r.bay + 40, r.span), P(i * r.bay - 40, r.span)]);
        o.hud = { p: P(len / 2, r.span / 2), text: st.a ? t('pf.click.hud', { bays: r.bays, len: L(len), bay: L(r.bay) }) : t('pf.click.first') };
      },
    });
    A.host.status(t('pf.click.first'));
    void cur;
  }
  R.open = null;
  btn.addEventListener('click', open);
  R.openDialog = open;
  if (typeof window !== 'undefined') window.bimcraftPortal = R;
  return R;
}
/** The starting sections for a span (portalframe-bim.js startSections: a stated rule, nothing designed). */
function startFor(span, material) {
  const s = startSections(span, material);
  return { colSection: s.frame, rafterSection: s.frame, purlinSection: s.purlin, girtSection: s.purlin, braceSection: s.brace };
}
void RULE;
