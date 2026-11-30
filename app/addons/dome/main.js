/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — the Dome generator add-on (0.11 DOME.1-DOME.3, add-on API 1.4). The same file in every host; the app's own part is host.js.
 * Off until the person switches it on (Settings › Add-ons). The engine and the panel are lib/ (a byte-identical copy of lib/dome,
 * `node tools/dome/sync.mjs`). Norm values are not in here: the spec side add-ons (dome-spec-us, dome-spec-eu) put their packs on the page.
 * Nothing is sent anywhere.
 */
import { mountPanel } from './lib/panel.js';
import { makeHost } from './host.js';
import { design } from './lib/index.js';
import { registeredSpecs } from './lib/spec.js';
import { applyPatch } from './lib/pitfalls.js';
import { designFindings } from './lib/designtab.js';

function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export function activate(api) {
  const host = makeHost(api);
  let source = null;
  try { if (api.problems && typeof api.problems.source === 'function') source = api.problems.source({ id: 'dome', label: api.t('dome.name') }); } catch { source = null; }
  const ctx = { api, host, panel: null };
  // 0.12 DOME.22: a host with a Design checks tab (BimCraft: api.designChecks) gets the dome's findings there, and this panel's section becomes their count and a button
  let checksTab = null;
  if (api.designChecks && typeof api.designChecks.provide === 'function' && typeof host.domeInModel === 'function') {
    checksTab = { open: () => api.designChecks.open() };
    /** The design the tab speaks about: the panel's own when it has been opened, else the stored input built again. */
    const current = () => {
      if (ctx.panel) return (ctx.panel.building && ctx.panel.building() && ctx.panel.peek()) || ctx.panel.result();   // DOME.32: while the worker builds, the checks read the last result and read again at `cc-dome-fine`; they never force a build on the page
      const raw = api.storage.get('dome') || {};
      return design(raw, registeredSpecs().find((s) => s.id === api.storage.get('spec')) || null);
    };
    const apply = (patch) => {
      if (patch && patch.open) {   // a finding's button that only shows a section (DOME.25): the dome's own tab, with that section open
        { const tab = document.querySelector('[data-rtab="addon-dome-dome"]'); if (tab) tab.click(); }
        if (ctx.panel) ctx.panel.applyFix(patch);
        return;
      }
      if (ctx.panel) ctx.panel.applyFix(patch); else api.storage.set('dome', applyPatch(api.storage.get('dome') || {}, patch));
      api.designChecks.changed();
    };
    addEventListener('cc-dome-fine', () => { try { api.designChecks.changed(); } catch { /* no tab */ } });
    api.designChecks.provide({
      id: 'dome', label: api.t('dome.name'),
      check() {
        const placed = host.domeInModel();
        if (placed === null || (!placed.any && !ctx.panel)) return null;   // no dome in this model and the generator not opened: nothing to say about this building
        const r = current();
        if (!r) return null;
        const here = placed.has(r.design.name);
        return {
          note: api.t(here ? 'dome.dc.note' : 'dome.dc.note.unplaced', { name: r.design.name }),
          notSeen: api.t('dome.pit.notcovered') + ' ' + api.t('dome.pit.startsnote'),
          // 0.12 DOME.31: a dome is a concrete shell, a kind of building the prescriptive codes do not cover: every placed dome is listed so the Design checks can compare it with the picked places' packs
          engineered: typeof host.domesPlaced === 'function' ? host.domesPlaced().map((d) => ({ building: d.name, kind: api.t('dome.dc.kind'), guids: d.guids })) : [],
          findings: designFindings(r, { t: api.t, system: r.dome && r.dome.units === 'imperial' ? 'imperial' : ((api.storage.get('dome') || {}).units === 'imperial' ? 'imperial' : 'metric'), guids: (f) => (here ? host.domeGuids(r.design.name, f.vars && f.vars.n && f.problem !== 4 && f.problem !== 2 ? f.vars.n : null) : []), apply }),
        };
      },
    });
  }
  api.ui.panelTab({
    id: 'dome', title: api.t('dome.name'),
    render: (body) => {
      const root = document.createElement('div');
      root.setAttribute('data-dome-panel', '');
      body.append(root);
      ctx.panel = mountPanel(root, { joinsInModel: !!api.planGroups, t: api.t, storage: api.storage, download, problems: source, actions: host.actions, notes: host.notes, options: host.options, onResult: (r, o) => { try { if (host.onResult) host.onResult(r, o); } finally { if (checksTab && !(o && o.pending)) api.designChecks.changed(); } }, position: true, checksTab, planPlace: host.planPlace || null,
        said: (m) => { try { api.status && api.status(m); } catch { /* the app's status line is a courtesy */ } } });
    },
  });
  // 0.12.1 DOME.13: "Concrete shell dome" as a building method in BimCraft's New building wizard (an add-on checks `typeof api.wizard`; other hosts have none). Choosing it makes the new
  // building as usual (one level), then (0.12.1 DOME.17) opens the generator as a step-by-step window ("Next" through each part, the preview always in view): the same boxes and the same
  // saved input as the Dome generator tab. Placing the dome there makes the building's other levels from the dome's own floors.
  if (api.wizard && typeof api.wizard.provide === 'function') {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    try {
      api.wizard.provide({
        id: 'concrete-shell-dome', name: api.t('dome.wizard.name'), summary: api.t('dome.wizard.summary'), next: true,
        async start(wz) {
          const tab = document.querySelector('[data-rtab="addon-dome-dome"]');
          if (tab) tab.click();
          for (let i = 0; i < 60 && !(ctx.panel && document.querySelector('[data-dome-panel] svg.dome-pic')); i++) await sleep(100);
          if (!ctx.panel) throw new Error(api.t('dome.wizard.notab'));
          // 0.12 FX.573: a building ADDED to an open model (wz.added): its first level is where the dome goes, its start point is the dome's position, and a name the model's domes already
          // use is not reused (a dome's job is its name: the same name would replace the first dome)
          let name = wz.name;
          if (wz.added) {
            const seen = typeof host.domeInModel === 'function' ? host.domeInModel() : null;
            for (let k = 2; seen && seen.has(name) && k < 1000; k++) name = wz.name + ' ' + k;
            if (typeof host.useLevel === 'function' && wz.levels && wz.levels[0]) host.useLevel(wz.levels[0].guid);
          }
          ctx.panel.set({ name, units: wz.metric ? 'metric' : 'imperial', ...(wz.added && wz.at ? { atX: wz.at[0], atY: wz.at[1] } : {}) });
          try { ctx.panel.history.reset(); } catch { /* an older panel without a history */ }   // 0.12 FX.575: what the wizard just filled in is where Undo stops
          ctx.panel.openSteps({ title: api.t('dome.steps.wizardtitle', { name: wz.name }), step: 'shape' });
          wz.status(api.t('dome.wizard.ready'));
        },
      });
    } catch { /* an app without the wizard hook, or without the permission */ }
  }
  window.ccDome = ctx;   // the tests and a lab pass reach the add-on here
  api.onDeactivate(() => { try { ctx.panel && ctx.panel.unmount(); } catch { /* the tab is gone already */ } if (window.ccDome === ctx) delete window.ccDome; });
}
