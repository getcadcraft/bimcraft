/* SPDX-License-Identifier: Apache-2.0 */
/**
 * whatcan-bimcraft.js — BimCraft's end of the "What can I do here?" bubble (SG-2463; manifest "whatcan": "whatcan-bimcraft.js"; shell: assets/js/app-whatcan.js).
 * Dev build only. It says what is selected and which modes are on, and registers the entries of BimCraft's own building-services tools (HVAC and piping:
 * the MEP tools of the model bar, the clash check, the MEP calculators) and of the Plant add-on's pipe tools (supports, stress, isometric). It changes nothing in
 * BimCraft: every entry runs a tool that already exists, through the command registry (window.ccInput.run) or by pressing the tool's own button.
 * The Pool and Fluid power entries live in those add-ons' own source (tools/pool, tools/fluidpower), registered through the same window.ccWhatCan.
 */
const W = window.ccWhatCan;
const T = (k, v) => (window.ccShellT ? window.ccShellT(k, v) : k);

// IFC class words (ccState.selection.kinds: lower case, no "Ifc") → the kinds the entries ask for
const KIND = { pipesegment: 'pipe', pipefitting: 'pipe', ductsegment: 'duct', ductfitting: 'duct', flowsegment: 'pipe', flowfitting: 'pipe', flowterminal: 'terminal', airterminal: 'terminal',
  flowcontroller: 'valve', valve: 'valve', pump: 'equipment', fan: 'equipment', boiler: 'equipment', chiller: 'equipment', unitaryequipment: 'equipment', tank: 'equipment', filter: 'equipment', discreteaccessory: 'support' };
const state = () => { try { return window.ccState.get(); } catch { return { selection: { ids: [], count: 0, kinds: [] }, document: false, mode: '' }; } };
// The selection: BimCraft publishes it into ccState only under a workspace layout, so the viewer's own selection is read (window.bimcraftMep, the MEP panel's page hook) and the
// MEP runs it belongs to give the kinds pipe and duct; anything else is "object" (or the IFC class words when ccState has them).
const host = () => { try { return window.bimcraftMep.api.host; } catch { return null; } };
const keys = () => { try { return [...(host().viewer().selection || [])]; } catch { return []; } };
const selection = () => {
  const ks = keys();
  if (!ks.length) { const s = state().selection || {}; return s.count ? (s.kinds && s.kinds.length ? s.kinds : ['object']).map((raw) => ({ kind: KIND[raw] || raw, ifc: raw, count: s.count })) : []; }
  const M = window.bimcraftMep, base = M.api.kb(), runs = (M.state && M.state.runs) || [];
  const seen = new Map();
  for (const k of ks.slice(0, 5000)) {
    const id = k - base;
    const run = runs.find((r) => r.id === id || (r.parts || []).includes(id));
    const kind = run ? run.kind : 'object';
    const o = seen.get(kind) || { kind, count: 0 }; o.count++; seen.set(kind, o);
  }
  return [...seen.values()];
};
const hasModel = () => !!state().document || !!(window.bimcraftLive && window.bimcraftLive.editor);
const addonOn = (id) => { try { return (window.ccAddons.list() || []).some((a) => a.id === id && a.state === 'active'); } catch { return false; } };

// run a command of the app's registry (the model bar's tools, the menus), or press its button
const why = (id) => { try { return window.ccInput && window.ccInput.why ? window.ccInput.why(id) : ''; } catch { return ''; } };
const tool = (id, selector) => () => { const click = () => { const b = selector && document.querySelector(selector); if (b) b.click(); }; if (window.ccInput && window.ccInput.run) return Promise.resolve(window.ccInput.run(id)).then((done) => { if (!done) click(); }); return click(); };
const press = (selector) => () => { const b = document.querySelector(selector); if (b) { b.click(); try { b.scrollIntoView({ block: 'nearest' }); } catch { /* none */ } } };
const needModel = () => (hasModel() ? null : { missing: T('shell.whatcan.bim.nomodel'), offer: { label: T('shell.whatcan.bim.new'), run: () => { const b = document.querySelector('.bc-left [data-new]'); if (b) b.click(); } } });
const showTab = (key) => { const b = document.querySelector('[data-rtab="' + key + '"]') || document.getElementById('bc-tab-' + key); if (b) b.click(); return !!b; };
const openClash = () => { const d = document.querySelector('[data-clash-details]'); if (d) { d.open = true; try { d.scrollIntoView({ block: 'nearest' }); } catch { /* none */ } } };

function connect() {
  W.setAdapter({
    selection,
    modules: () => ['mep'],   // BimCraft's MEP tools are part of the app, not an add-on
    onChange: (fn) => { let last = keys().join(); const id = setInterval(() => { const now = keys().join(); if (now !== last) { last = now; fn(); } }, 400); return () => clearInterval(id); },   // the viewer has no selection event of its own
  });
  const pipe = (c) => W.hasKind(c, 'pipe'), duct = (c) => W.hasKind(c, 'duct');
  const any = (c) => pipe(c) || duct(c) || W.hasKind(c, ['equipment', 'terminal', 'valve']);
  const draw = (id, sel) => ({ needs: () => needModel() || (why(id) ? { missing: why(id), offer: null } : null), run: tool(id, sel) });
  const mep = [
    { id: 'bim.mep.duct', module: 'mep', group: T('shell.whatcan.e.bim.mep.duct.group'), label: T('shell.whatcan.e.bim.mep.duct.label'), desc: T('shell.whatcan.e.bim.mep.duct.desc'), keywords: T('shell.whatcan.e.bim.mep.duct.keywords'), when: (c) => !c.selection.length || duct(c), ...draw('mep.duct', '[data-mtool="duct"]') },
    { id: 'bim.mep.tray', module: 'mep', group: T('shell.whatcan.e.bim.mep.duct.group'), label: T('shell.whatcan.e.bim.mep.tray.label'), desc: T('shell.whatcan.e.bim.mep.tray.desc'), keywords: T('shell.whatcan.e.bim.mep.tray.keywords'), when: (c) => !c.selection.length || duct(c), ...draw('draw.tray', '[data-mep-tray]') },
    { id: 'bim.mep.size', module: 'mep', acts: true, group: T('shell.whatcan.e.bim.mep.size.group'), label: T('shell.whatcan.e.bim.mep.size.label'), desc: T('shell.whatcan.e.bim.mep.size.desc'), keywords: T('shell.whatcan.e.bim.mep.size.keywords'),
      when: duct, needs: () => needModel() || ((document.querySelector('[data-mep-flow]') || { value: '' }).value.trim() ? null : { missing: T('shell.whatcan.e.bim.mep.size.missing'), offer: { label: T('shell.whatcan.e.bim.mep.size.offer'), run: () => { tool('mep.duct', '[data-mtool="duct"]')(); setTimeout(() => { const f = document.querySelector('[data-mep-flow]'); if (f) f.focus(); }, 120); } } }), run: press('[data-mep-sizeit]') },
    { id: 'bim.mep.ductcut', module: 'mep', acts: true, group: T('shell.whatcan.e.bim.mep.ductcut.group'), label: T('shell.whatcan.e.bim.mep.ductcut.label'), desc: T('shell.whatcan.e.bim.mep.ductcut.desc'), when: duct, needs: needModel, run: press('[data-mep-ductcut]') },
    { id: 'bim.mep.route', module: 'mep', group: T('shell.whatcan.e.bim.mep.route.group'), label: T('shell.whatcan.e.bim.mep.route.label'), desc: T('shell.whatcan.e.bim.mep.route.desc'), keywords: T('shell.whatcan.e.bim.mep.route.keywords'),
      when: (c) => !c.selection.length || duct(c) || W.hasKind(c, ['terminal', 'equipment']),
      needs: () => needModel() || (document.querySelector('[data-ar-empty]') ? { missing: T('shell.whatcan.e.bim.mep.route.missing'), offer: { label: T('shell.whatcan.e.bim.mep.route.offer'), run: tool('mep.equipment', '[data-mtool="equip"]') } } : null),
      run: () => { openClash(); setTimeout(() => { const r = document.querySelector('[data-mep-route]'); if (r) r.scrollIntoView({ block: 'nearest' }); }, 100); } },
    { id: 'bim.mep.lineset', module: 'mep', group: T('shell.whatcan.e.bim.mep.lineset.group'), label: T('shell.whatcan.e.bim.mep.lineset.label'), desc: T('shell.whatcan.e.bim.mep.lineset.desc'), keywords: T('shell.whatcan.e.bim.mep.lineset.keywords'), when: (c) => !c.selection.length || W.hasKind(c, 'equipment'), needs: needModel, run: press('[data-hv-lineset]') },
    { id: 'bim.mep.pipe', module: 'mep', group: T('shell.whatcan.e.bim.mep.pipe.group'), label: T('shell.whatcan.e.bim.mep.pipe.label'), desc: T('shell.whatcan.e.bim.mep.pipe.desc'), keywords: T('shell.whatcan.e.bim.mep.pipe.keywords'), when: (c) => !c.selection.length || pipe(c), ...draw('mep.pipe', '[data-mtool="pipe"]') },
    { id: 'bim.mep.valve', module: 'mep', group: T('shell.whatcan.e.bim.mep.valve.group'), label: T('shell.whatcan.e.bim.mep.valve.label'), desc: T('shell.whatcan.e.bim.mep.valve.desc'), when: pipe, ...draw('mep.valve', '[data-mtool="valve"]') },
    { id: 'bim.mep.weld', module: 'mep', group: T('shell.whatcan.e.bim.mep.weld.group'), label: T('shell.whatcan.e.bim.mep.weld.label'), desc: T('shell.whatcan.e.bim.mep.weld.desc'), when: pipe, ...draw('mep.weld', '[data-mtool="weld"]') },
    { id: 'bim.mep.specs', module: 'mep', group: T('shell.whatcan.e.bim.mep.specs.group'), label: T('shell.whatcan.e.bim.mep.specs.label'), desc: T('shell.whatcan.e.bim.mep.specs.desc'), when: (c) => !c.selection.length || pipe(c), needs: needModel, run: press('[data-pspec-open]') },
    { id: 'bim.mep.equip', module: 'mep', group: T('shell.whatcan.e.bim.mep.equip.group'), label: T('shell.whatcan.e.bim.mep.equip.label'), desc: T('shell.whatcan.e.bim.mep.equip.desc'), when: (c) => !c.selection.length || W.hasKind(c, 'equipment'), ...draw('mep.equipment', '[data-mtool="equip"]') },
    { id: 'bim.mep.check', module: 'mep', group: T('shell.whatcan.e.bim.mep.check.group'), label: T('shell.whatcan.e.bim.mep.check.label'), desc: T('shell.whatcan.e.bim.mep.check.desc'), keywords: T('shell.whatcan.e.bim.mep.check.keywords'), when: () => true, needs: needModel, run: press('[data-mep-check]') },
    { id: 'bim.mep.loose', module: 'mep', group: T('shell.whatcan.e.bim.mep.loose.group'), label: T('shell.whatcan.e.bim.mep.loose.label'), desc: T('shell.whatcan.e.bim.mep.loose.desc'), keywords: T('shell.whatcan.e.bim.mep.loose.keywords'), when: () => true, needs: needModel, run: () => { press('[data-mep-check]')(); press('[data-mep-loose-remove]')(); } },
    { id: 'bim.mep.calc', module: 'mep', group: T('shell.whatcan.e.bim.mep.calc.group'), label: T('shell.whatcan.e.bim.mep.calc.label'), desc: T('shell.whatcan.e.bim.mep.calc.desc'), keywords: T('shell.whatcan.e.bim.mep.calc.keywords'), when: () => true, needs: needModel, run: () => showTab('calc') },
    { id: 'bim.mep.clash', module: 'mep', group: T('shell.whatcan.e.bim.mep.clash.group'), label: T('shell.whatcan.e.bim.mep.clash.label'), desc: T('shell.whatcan.e.bim.mep.clash.desc'), keywords: T('shell.whatcan.e.bim.mep.clash.keywords'), when: () => true, needs: needModel, run: openClash },
  ];
  W.register(mep, { moduleLabel: T('shell.whatcan.module.hvac_and_piping') });

  // Plant add-on (pipes, supports, stress, isometric): shown while the add-on is on; runs its own commands through the add-on host
  const cmd = (name) => () => window.ccAddons && window.ccAddons.runCommand && window.ccAddons.runCommand('plant:' + name);
  const hook = () => globalThis.ccPlantHook || null;
  const supportsCount = () => { try { const h = hook(); return h ? h.supports().length : -1; } catch { return -1; } };
  const supOffer = { label: T('shell.whatcan.e.bim.mep.clash.label2'), run: cmd('place-supports') };
  // FX.809/810: the rack tool is the Pipe rack dialog (Structure > More > Pipe rack), not a part of the Plant tab
  const openRack = () => { const R = window.bimcraftRack; if (R && typeof R.openDialog === 'function') { R.openDialog(); return; } const b = document.querySelector('[data-plant-rack]'); if (b) b.click(); };
  const plant = [
    { id: 'plant.supports', module: 'plant', acts: true, group: T('shell.whatcan.e.plant.supports.group'), label: T('shell.whatcan.e.plant.supports.label'), desc: T('shell.whatcan.e.plant.supports.desc'), keywords: T('shell.whatcan.e.plant.supports.keywords'),
      when: pipe, needs: () => needModel(), run: cmd('place-supports') },
    { id: 'plant.stress', module: 'plant', acts: true, group: T('shell.whatcan.e.plant.stress.group'), label: T('shell.whatcan.e.plant.stress.label'), desc: T('shell.whatcan.e.plant.stress.desc'), keywords: T('shell.whatcan.e.plant.stress.keywords'),
      when: pipe, needs: (c) => needModel() || (supportsCount() === 0 ? { missing: T('shell.whatcan.e.plant.stress.missing'), offer: supOffer } : null),
      run: () => { showTab('plant'); setTimeout(() => { const s = document.querySelector('[data-plant-engineering] [data-calc-pick]'); if (s && [...s.options].some((o) => o.value === 'pipestress')) { s.value = 'pipestress'; s.dispatchEvent(new Event('change', { bubbles: true })); try { s.scrollIntoView({ block: 'nearest' }); s.focus(); } catch { /* none */ } } }, 150); } },
    { id: 'plant.iso', module: 'plant', acts: true, group: T('shell.whatcan.e.plant.iso.group'), label: T('shell.whatcan.e.plant.iso.label'), desc: T('shell.whatcan.e.plant.iso.desc'), keywords: T('shell.whatcan.e.plant.iso.keywords'), when: pipe, needs: needModel, run: cmd('iso-svg') },
    { id: 'plant.iso.dxf', module: 'plant', acts: true, group: T('shell.whatcan.e.plant.iso.dxf.group'), label: T('shell.whatcan.e.plant.iso.dxf.label'), desc: T('shell.whatcan.e.plant.iso.dxf.desc'), when: pipe, needs: needModel, run: cmd('iso-dxf') },
    { id: 'plant.supports.check', module: 'plant', acts: true, group: T('shell.whatcan.e.plant.supports.check.group'), label: T('shell.whatcan.e.plant.supports.check.label'), desc: T('shell.whatcan.e.plant.supports.check.desc'), when: pipe,
      needs: () => needModel() || (supportsCount() === 0 ? { missing: T('shell.whatcan.e.plant.supports.check.missing'), offer: supOffer } : null), run: cmd('check-supports') },
    { id: 'plant.supports.loads', module: 'plant', acts: true, group: T('shell.whatcan.e.plant.supports.loads.group'), label: T('shell.whatcan.e.plant.supports.loads.label'), desc: T('shell.whatcan.e.plant.supports.loads.desc'), when: pipe,
      needs: () => needModel() || (supportsCount() === 0 ? { missing: T('shell.whatcan.e.plant.supports.loads.missing'), offer: supOffer } : null), run: cmd('push-support-loads') },
    { id: 'plant.spec', module: 'plant', acts: true, group: T('shell.whatcan.e.plant.spec.group'), label: T('shell.whatcan.e.plant.spec.label'), desc: T('shell.whatcan.e.plant.spec.desc'), when: pipe, needs: needModel, run: cmd('spec-check') },
    { id: 'plant.layout', module: 'plant', acts: true, group: T('shell.whatcan.e.plant.layout.group'), label: T('shell.whatcan.e.plant.layout.label'), desc: T('shell.whatcan.e.plant.layout.desc'), when: (c) => !c.selection.length || W.hasKind(c, 'equipment'), needs: needModel, run: cmd('layout-check') },
    { id: 'plant.rack', module: 'plant', acts: true, group: T('shell.whatcan.e.plant.rack.group'), label: T('shell.whatcan.e.plant.rack.label'), desc: T('shell.whatcan.e.plant.rack.desc'), keywords: T('shell.whatcan.e.plant.rack.keywords'), when: (c) => !c.selection.length || W.hasKind(c, 'support'), needs: needModel, run: openRack },
  ];
  W.register(plant, { moduleLabel: T('shell.whatcan.module.plant_design') });
}

if (W) connect();
else window.addEventListener('cc-whatcan-ready', () => { if (window.ccWhatCan) connect(); }, { once: true });
