/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rsu-electrical.js: res-ui.js's 10 bindings for this topic, moved out of mountRes() unchanged (0.11 PERF.78, perf-finish-11 bimcraft: one module per panel section; no behaviour change).
 * mountRsuElectrical(ctx) is called once by mountRes(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountRes() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { GROUPS as EL_GROUPS, SYMBOLS as EL_SYMBOLS } from './res-elec-symbols.js';
import { el } from './ui-util.js';
import { parseLen, isMetric, lenWhy } from './model-units.js';
import { unitFmt } from './object-units.js';   // 0.13 MU.3: units per object
import { DEVICES, wallSpot, placeDevice, symbolPlan, symbolScale, isSwitch, changeDevice, isBoard, isLight, deviceSchedule, circuitSchedule } from './res-elec.js';
import { loadedLinks, linkWallsAt } from './link-source.js';   // 0.12 FX.481 (/suggest #1990): wall devices on the walls of a loaded linked model
import { ModelWriter } from './model-write.js';
import { panelSpaces } from './elec-panel-space.js';
import { bottomOf, heightForBottom } from './res-elec.js';
import { readElecSettings } from './elec-circuits.js';
import { apply4 } from './ifc-util.js';
import { readCircuits, checkCircuits, panelSchedule } from './elec-circuits.js';   // 0.12 FX.480 (/suggest #1991): the panel schedule, from the circuits

export function mountRsuElectrical(ctx) {
  const { R, t, L, levelGuid } = ctx;

  // ---- electrical (RC.6) ----
  function bindElecRow() {
    const root = ctx.A.root, ks = root.querySelector('[data-res-elkind]');
    if (!ks) return;
    if (!ks.dataset.bound) {
      ks.dataset.bound = '1';
      ks.replaceChildren(...EL_GROUPS.map((g) => el('optgroup', { label: t('res.el.group.' + g) }, ...EL_SYMBOLS.filter((x) => x.group === g).map((x) => el('option', { value: x.key }, t('res.el.kind.' + x.key))))));
      ks.addEventListener('change', () => { R.el.kind = ks.value; R.el.height = null; const hi = root.querySelector('[data-res-elheight]'); if (hi) hi.value = ''; ctx.A.drawOverlay(); });
      root.querySelector('[data-res-elcircuit]')?.addEventListener('change', (e) => { R.el.circuit = e.target.value.trim().slice(0, 20); });
      const hi = root.querySelector('[data-res-elheight]');
      hi?.addEventListener('change', () => { const v = hi.value.trim(); if (!v) { R.el.height = null; return; } const mm = parseLen(v, ctx.A.units()); if (mm > 0) R.el.height = mm; else ctx.A.host.status(lenWhy(t), true); hi.value = R.el.height ? L(R.el.height) : ''; });
      root.querySelector('[data-res-eldone]')?.addEventListener('click', () => endLink());
    }
    // FX.481: which walls a wall device may sit on (this model's, and those of the loaded linked models); shown only while a link is loaded
    {
      const links = loadedLinks(), row = ks.closest('label')?.parentElement || ks.parentElement;
      let box = root.querySelector('[data-res-elhostbox]');
      if (!links.length) { box?.remove(); R.el.hostFrom = 'all'; }
      else if (row) {
        const opts = [['all', t('res.el.host.all')], ['model', t('res.el.host.model')], ...links.map((l) => [l.id, t('res.el.host.link', { name: l.name })])];
        if (!opts.some(([v]) => v === R.el.hostFrom)) R.el.hostFrom = 'all';
        const key = opts.map((o) => o.join('=')).join('|');
        if (!box) { box = el('label', { 'data-res-elhostbox': '' }, el('span', { className: 'visually-hidden' }, t('res.el.host')), el('select', { className: 'bc-mb-select field-cc', 'data-res-elhost': '', 'aria-label': t('res.el.host'), title: t('res.el.host') })); row.append(box); box.querySelector('select').addEventListener('change', (e) => { R.el.hostFrom = e.target.value; R.el.farKey = ''; ctx.A.drawOverlay(); }); }
        const sel = box.querySelector('select');
        if (sel.dataset.key !== key) { sel.dataset.key = key; sel.replaceChildren(...opts.map(([v, text]) => el('option', { value: v }, text))); }
        sel.value = R.el.hostFrom || 'all';
      }
    }
    ks.value = R.el.kind;
    const hi = root.querySelector('[data-res-elheight]');
    if (hi && document.activeElement !== hi) { hi.value = R.el.height ? L(R.el.height) : ''; hi.placeholder = DEVICES[R.el.kind].mount === 'ceiling' ? t('res.el.height.ceiling') : L(DEVICES[R.el.kind].height[isMetric(ctx.A.units()) ? 'mm' : 'ftin']); }
  }
  const elWalls = () => ctx.A.wallsHere().map((w) => ({ guid: w.guid, a: w.a, b: w.b, t: w.t }));
  /** FX.481: the walls of the loaded linked models at this level, in its plan axes (read once per level, link set and placement). */
  function elFarWalls() {
    const from = R.el.hostFrom || 'all';
    if (from === 'model') return [];
    const links = loadedLinks();
    if (!links.length) return [];
    const ed = ctx.A.ed?.(), level = ctx.A.S.level;
    if (!ed || !level) return [];
    const key = level + '|' + from + '|' + links.map((l) => l.id + ':' + l.w.mid + ':' + l.m.map((v) => Math.round(v * 1e4)).join(',')).join('|');
    if (R.el.farKey !== key) { R.el.farKey = key; try { R.el.far = linkWallsAt(new ModelWriter(ed.W, ed.api, ed.mid), level, from === 'all' ? 'links' : from); } catch (e) { R.el.far = []; } }
    return R.el.far || [];
  }
  function elSpot(p) {
    const D = DEVICES[R.el.kind];
    if (D.mount !== 'wall') return { at: p, angle: Math.PI / 2 };
    const reach = Math.max(600, ctx.A.pv().pxToMm(30)), from = R.el.hostFrom || 'all';
    const far = elFarWalls(), s1 = from === 'all' || from === 'model' ? wallSpot(elWalls(), p, reach) : null, s2 = far.length ? wallSpot(far, p, reach) : null;
    if (s1 && (!s2 || s1.dist <= s2.dist)) return s1;   // a wall of this model wins a tie
    return s2 ? { ...s2, hostWall: far.find((x) => x.guid === s2.wall) } : null;
  }
  function elClick(p) {
    const sp = elSpot(p);
    if (!sp) { ctx.A.host.status(t('res.err.elwall'), true); return; }
    ctx.A.commit(placeDevice({ level: levelGuid(), kind: R.el.kind, units: ctx.A.units(), circuit: R.el.circuit, height: R.el.height ?? undefined, ...sp }), { label: t('res.el.kind.' + R.el.kind), verb: t('model.verb.placed') });
  }
  function elOverlay(o) {
    if (ctx.A.S.tool === 'ellink') {
      const sw = R.devs.find((d) => d.guid === R.el.link);
      if (sw && R.el.at) o.hud = { p: R.el.at, text: t('res.el.hud.link', { tag: sw.tag }) };
      return;
    }
    if (ctx.A.S.tool !== 'electrical' || !R.el.at) return;
    const sp = elSpot(R.el.at);
    if (!sp) { o.hud = { p: R.el.at, text: t('res.el.hud.wall') }; return; }
    const sym = symbolPlan(R.el.kind, sp.at, sp.angle, symbolScale(ctx.A.units()));
    if (sym) o.symbols.push({ key: null, lines: sym.lines, arcs: sym.arcs, thin: sym.thin });
    o.hud = { p: sp.at, text: t('res.el.kind.' + R.el.kind) };
  }
  function elScene(scene) {
    const k = ctx.A.kb(), sc = symbolScale(ctx.A.units());
    const here = R.devs.filter((d) => d.storey === ctx.A.S.level);
    const byGuid = new Map(here.map((d) => [d.guid, d]));
    for (const d of here) {
      const sym = symbolPlan(d.kind, d.at, d.angle, sc);
      if (!sym) continue;
      scene.symbols.push({ key: k + d.id, lines: sym.lines, arcs: sym.arcs, thin: sym.thin, poly: sym.poly });
      // the tag beside it, on the room side
      const f = [Math.cos(d.angle), Math.sin(d.angle)];
      const at = DEVICES[d.kind].mount === 'wall' ? [d.at[0] + f[0] * 7 * sc, d.at[1] + f[1] * 7 * sc] : [d.at[0] + 4.5 * sc, d.at[1] + 4.5 * sc];
      scene.rooms.push({ key: k + d.id, at, label: [d.tag] });
      // switch legs: a curved dashed line to each light it switches
      if (isSwitch(d.kind)) for (const g of d.controls) {
        const lt = byGuid.get(g);
        if (!lt) continue;
        const a = d.at, b = lt.at, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], L2 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const c = [m[0] - (b[1] - a[1]) / L2 * L2 * 0.2, m[1] + (b[0] - a[0]) / L2 * L2 * 0.2];
        const pts = [];
        for (let i = 0; i <= 16; i++) { const u = i / 16; pts.push([(1 - u) * (1 - u) * a[0] + 2 * u * (1 - u) * c[0] + u * u * b[0], (1 - u) * (1 - u) * a[1] + 2 * u * (1 - u) * c[1] + u * u * b[1]]); }
        scene.symbols.push({ key: null, dashed: pts.slice(1).map((q, i) => [pts[i][0], pts[i][1], q[0], q[1]]) });
      }
    }
    // the space around each panel: dashed outlines, never picked; the working space has a diagonal so the two read apart
    for (const s of R.spaces || []) {
      if (s.storey !== ctx.A.S.level || s.off) continue;
      const ring = (p) => p.map((q, i) => [q[0], q[1], p[(i + 1) % p.length][0], p[(i + 1) % p.length][1]]);
      const w4 = s.work.poly;
      scene.symbols.push({ key: null, dashed: [...ring(w4), [w4[0][0], w4[0][1], w4[2][0], w4[2][1]], ...ring(s.dedicated.poly)] });
    }
  }
  /** The two spaces of each panel as faint boxes in 3D while the Electrical tool is in the hand. */
  function elBoxes() {
    const v = ctx.A.host.view3d?.();
    if (!v?.boxes) return;
    const tool = ctx.A.S.tool, ed = ctx.A.ed?.();
    if ((tool !== 'electrical' && tool !== 'ellink') || !ed || ed.mid == null) { v.boxes(null); return; }
    const w = new ModelWriter(ed.W, ed.api, ed.mid), list = [];
    for (const s of panelSpaces(w)) {
      if (s.off) continue;
      const M = w.storeyWorld(s.storey);
      for (const [box, color] of [[s.work, 0xf5a623], [s.dedicated, 0x3b82f6]]) {
        const at = (z) => box.poly.map((p) => apply4(M, p[0], p[1], z));
        list.push({ color, c: [...at(box.z0), ...at(box.z1)] });
      }
    }
    v.boxes(list);
  }
  /** A panel's own fields: the bottom edge, its own working depth and whether it has spaces at all. */
  function boardFields(d, kit, run) {
    kit.field(t('eps.prop.bottom'), kit.lenInput(bottomOf(d), 'data-mp-elbottom', (mm) => run({ height: heightForBottom(d.kind, mm) }), { allowZero: true }));
    const ed = ctx.A.ed?.();
    const project = ed ? readElecSettings(new ModelWriter(ed.W, ed.api, ed.mid)).workDepth : 0;
    const F = kit.len || L, U = kit.units || ctx.A.units();   // 0.13 MU.3: the panel's own units
    const dp = el('input', { type: 'text', className: 'bc-input bc-num', value: d.workDepth > 0 ? F(d.workDepth) : '', placeholder: project ? F(project) : '', 'data-mp-elworkdepth': '', 'aria-label': t('eps.prop.depth') });
    dp.addEventListener('change', () => {
      const v = dp.value.trim();
      if (!v) return run({ workDepth: 0 });
      const mm = parseLen(v, U);
      if (mm >= 300 && mm <= 5000) run({ workDepth: mm }); else { ctx.A.host.status(t('eps.err.depth', { min: F(300), max: F(5000) }), true); dp.value = d.workDepth > 0 ? F(d.workDepth) : ''; }
    });
    kit.field(t('eps.prop.depth'), dp);
    const off = el('input', { type: 'text', className: 'bc-input', value: d.spaceOff, maxLength: 120, placeholder: t('eps.prop.off.eg'), 'data-mp-elspaceoff': '', 'aria-label': t('eps.prop.off') });
    off.addEventListener('change', () => run({ spaceOff: off.value }));
    kit.field(t('eps.prop.off'), off);
  }
  /** MW.1299: a device's Emergency load tick; a panel's Standby supply tick (all its circuits have it). The tick is the person's: nothing is guessed. */
  function outageFields(d, kit, run) {
    const tick = (on, attr, label, fn) => {
      const i = el('input', { type: 'checkbox', checked: on, [attr]: '', 'aria-label': label });
      i.addEventListener('change', () => fn(i.checked));
      kit.field(label, i);
    };
    if (!isBoard(d.kind)) { tick(d.emergency, 'data-mp-elemergency', t('elc.out.emergency'), (on) => run({ emergency: on })); return; }
    tick(d.standby, 'data-mp-elstandby', t('elc.out.standby'), (on) => run(on && !d.standbyKind ? { standby: true, standbyKind: t('elc.out.battery') } : { standby: on }));
    const k = el('input', { type: 'text', className: 'bc-input', value: d.standbyKind, maxLength: 60, placeholder: t('elc.out.battery'), 'data-mp-elstandbykind': '', 'aria-label': t('elc.out.standby.kind') });
    k.addEventListener('change', () => run({ standbyKind: k.value }));
    kit.field(t('elc.out.standby.kind'), k);
  }
  function endLink() { R.el.link = null; ctx.A.setTool('select'); }
  /** MW.1294: the picked devices onto the walls of one linked model (elec-seat-ui.js); off with the reason while it cannot run. */
  function seatField(kit) {
    const b = kit.button(t('elseat.open'), 'data-mp-elseat', () => ctx.seatUi?.open());
    const why = loadedLinks().length ? '' : t('elseat.why.link');
    b.disabled = !!why; b.title = why || t('elseat.tip');
    kit.field('', b);
  }
  function elProps(items, kit) {
    const devs = items.map((x) => R.devs.find((d) => d.guid === x.guid)).filter(Boolean);
    if (!devs.length) return null;
    const d = devs[0];
    if (devs.length > 1) {
      const ci = el('input', { type: 'text', className: 'bc-input', value: devs.every((x) => x.circuit === d.circuit) ? d.circuit : '', maxLength: 20, 'data-mp-elcircuit': '' });
      ci.addEventListener('change', () => { const ops = devs.map((x) => changeDevice(x.guid, { circuit: ci.value })); ctx.A.commit((ed) => { let r = null; for (const o of ops) { const r2 = o(ed); r = r ? { ...r2, journal: ctx.A.mergeJournals(r.journal, r2.journal) } : r2; } return r; }, { label: t('res.el.devices', { n: devs.length }), verb: t('model.verb.changed') }); });
      kit.field(t('res.el.sch.circuit'), ci);
      seatField(kit);
      return { title: t('res.el.devices', { n: devs.length }) };
    }
    const title = d.tag + ' · ' + t('res.el.kind.' + d.kind);   // i18n-ignore: tag and name
    const run = (ch) => ctx.A.commit(changeDevice(d.guid, ch), { ...kit.one(title), reselect: () => { const x = R.devs.find((y) => y.guid === d.guid); return x ? [ctx.A.kb() + x.id] : null; } });
    const tg = el('input', { type: 'text', className: 'bc-input', value: d.tag, maxLength: 20, 'data-mp-eltag': '' });
    tg.addEventListener('change', () => { if (tg.value.trim()) run({ tag: tg.value }); });
    kit.field(t('res.el.sch.tag'), tg);
    const ci = el('input', { type: 'text', className: 'bc-input', value: d.circuit, maxLength: 20, 'data-mp-elcircuit': '' });
    ci.addEventListener('change', () => run({ circuit: ci.value }));
    kit.field(t('res.el.sch.circuit'), ci);
    if (!isBoard(d.kind)) {
      const ld = el('input', { type: 'text', className: 'bc-input bc-num', value: String(Math.round(d.load)), 'data-mp-elload': '' });
      ld.addEventListener('change', () => { const v = Number(ld.value); if (v >= 0) run({ load: v }); else ld.value = ld.defaultValue; });
      kit.field(t('res.el.load'), ld, el('span', { className: 'bc-sub' }, ' W'));   // i18n-ignore: watts
    }
    kit.field(DEVICES[d.kind].mount === 'ceiling' ? t('res.el.height.at') : t('res.el.height'), kit.lenInput(d.height, 'data-mp-elheight', (mm) => run({ height: mm }), { min: 50 }));
    if (isBoard(d.kind)) boardFields(d, kit, run);
    kit.field(t('res.el.room'), el('span', { 'data-mp-elroom': '' }, d.room || t('res.el.room.none')));   // 0.10 BK.22 (bk-r3-types-10): the room it stands in (room-lookup.js keeps it up to date)
    if (isSwitch(d.kind)) {
      const tags = d.controls.map((g) => R.devs.find((x) => x.guid === g)?.tag).filter(Boolean);
      kit.field(t('res.el.controls'), el('span', { 'data-mp-elcontrols': '' }, tags.length ? tags.join(', ') : t('res.el.controls.none')));
      kit.field('', kit.button(t('res.el.link'), 'data-mp-ellink', () => { R.el.link = d.guid; ctx.A.setTool('ellink'); ctx.A.host.status(t('res.el.link.status', { tag: d.tag })); }));
    }
    if (isLight(d.kind)) {
      const by = R.devs.filter((x) => x.controls.includes(d.guid)).map((x) => x.tag);
      kit.field(t('res.el.switchedby'), el('span', { 'data-mp-elby': '' }, by.length ? by.join(', ') : t('res.el.controls.none')));
    }
    if (DEVICES[d.kind].mount === 'wall') seatField(kit);
    outageFields(d, kit, run);
    return { title };
  }
  function elSchedules() {
    if (!ctx.A.S.on || !R.devs.length) return {};
    const own = ctx.A.S.data?.ownUnits, lenOf = (d) => unitFmt(own?.byGuid.get(d.guid), ctx.A.units(), L);   // MU.3: each device's height in its own units
    const out = { devices: deviceSchedule(R.devs, ctx.A.S.data?.levels || [], { fmtLen: L, lenOf, t }), circuits: circuitSchedule(R.devs, { units: ctx.A.units(), t }) };
    const ps = elPanelSchedule();
    if (ps) out.panels = ps;
    return out;
  }
  /** FX.480: every panel's schedule in one table (the number reads "P1-3"), worked out from the circuits; null while the model has no circuit. */
  function elPanelSchedule() {
    try {
      const ed = ctx.A.ed?.();
      if (!ed) return null;
      const w = new ModelWriter(ed.W, ed.api, ed.mid);
      if (!readCircuits(w, R.devs).length) return null;
      const chk = checkCircuits(w, { units: ctx.A.units(), t });
      const rows = [], keys = [];
      let head = null, watts = 0, n = 0;
      for (const b of R.devs.filter((d) => isBoard(d.kind))) {
        const s = panelSchedule(w, b.guid, { units: ctx.A.units(), t, check: chk });
        head = s.head;
        s.rows.forEach((r, i) => { rows.push([b.tag + '-' + r[0], ...r.slice(1)]); keys.push(chk.circuits.find((c) => c.guid === s.keys[i])?.devices.map((d) => d.guid) || []); });
        watts += Number(s.total[7]) || 0; n += Number(s.total[6]) || 0;
      }
      if (!head || !rows.length) return null;
      return { head, rows, keys, total: [t('model.sch.total'), String(rows.length), '', '', '', '', String(n), String(Math.round(watts)), '', '', '', '', ''] };
    } catch (e) { return null; }
  }
  function elScheduleKeys(kind, i) {
    const k = ctx.A.kb();
    if (kind === 'devices') { const d = R.devs[i]; return d ? [k + d.id] : []; }
    if (kind === 'panels') { const g = elPanelSchedule()?.keys[i] || []; return R.devs.filter((d) => g.includes(d.guid)).map((d) => k + d.id); }   // FX.480: a circuit's row picks its devices
    const sc = circuitSchedule(R.devs, { units: ctx.A.units(), t }), row = sc.rows[i];
    if (!row) return [];
    const c = row[0] === t('res.el.nocircuit') ? '' : row[0];
    return R.devs.filter((d) => !isBoard(d.kind) && d.circuit === c).map((d) => k + d.id);
  }

  return { bindElecRow, elClick, elOverlay, elScene, elBoxes, endLink, elProps, elSchedules, elScheduleKeys };
}
