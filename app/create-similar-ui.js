/* SPDX-License-Identifier: Apache-2.0 */
/**
 * create-similar-ui.js — MW.45: Create similar. The picked element's kind and settings (create-similar.js) go into the drawing tool's own
 * state, the tool starts, and one status line says what was taken over. Wired from model-ui.js (mountModel); the Properties header button
 * and the command edit.create-similar ([data-model-similar]) both call MS.createSimilar().
 */
import { t } from './i18n.js';
import { similarForPicked } from './create-similar.js';
import { fmtLen } from './model-units.js';

export function mountCreateSimilar(ctx) {
  const { MS, S, ui, root, exts, host, setTool, endChain, fillWallOpts, fillOpeningOpts, fillSlabOpts, picked, pickSnapshot, selectedKeys } = ctx;

  /** The picked things as create-similar.js reads them. */
  function readPicked() {
    const keys = selectedKeys(), p = picked();
    if (!keys.length) return { elements: [], foreign: 0, picks: 0 };
    const data = S.on && S.data ? S.data : pickSnapshot();
    const elements = [];
    for (const g of p.walls) { const w = data.walls.find((x) => x.guid === g); if (w) elements.push({ ...w, kind: 'wall' }); }
    for (const g of p.openings) { const o = data.openings.find((x) => x.guid === g); if (o) elements.push({ ...o }); }
    for (const d of p.derived) elements.push(d.kind === 'floor' ? { ...d, kind: 'floor' } : { kind: d.kind });   // rooms, ceilings, roofs: no tool here (refused in words)
    for (const q of p.ext) { const e = q.x.similarSource?.(q.it); elements.push(e || { kind: q.it.kind }); }
    const roof = p.derived.some((d) => d.kind === 'roof');
    return { elements, foreign: !roof && p.count < keys.length ? keys.length - p.count : 0, picks: keys.length };
  }

  const set = (sel, v) => { const i = root.querySelector(sel); if (i) i.value = v; };

  function apply(r) {
    const s = r.settings;
    endChain();
    if (r.tool === 'wall') {
      Object.assign(S.wall, s);
      if (ui.wallRef) ui.wallRef.value = S.wall.reference;
      if (ui.wallSide) ui.wallSide.value = S.wall.side;
      fillWallOpts();
    } else if (r.tool === 'door' || r.tool === 'window') {
      const o = S.open[r.tool];
      delete o.lib; delete o.face;
      Object.assign(o, s);
      if (S.libFor) S.libFor = null;
      fillOpeningOpts();
      set(`[data-model-otype="${r.tool}"]`, o.family || o.typeKey);
    } else if (r.tool === 'floor') {
      Object.assign(S.slab.floor, s);
      set('[data-model-flmode="floor"]', S.slab.floor.mode); set('[data-model-flkind]', S.slab.floor.kind); set('[data-model-flcons]', S.slab.floor.cons === 'framed' ? 'framed' : 'slab');
      fillSlabOpts();
      set('[data-model-flthick]', fmtLen(S.slab.floor.thickness, S.units));
    } else {
      const x = exts.find((q) => q.tools?.includes(r.tool) && q.applySimilar);
      if (!x) return false;
      x.applySimilar(s);
    }
    setTool(r.tool);
    if (r.tool === 'wall') fillWallOpts();
    if (r.tool === 'door' || r.tool === 'window') fillOpeningOpts();
    return true;
  }

  function createSimilar() {
    if (!S.on) { host.status(t('similar.err.none'), true); return false; }
    const r = similarForPicked(readPicked());
    if (r.refuse) { host.status(t(r.refuse), true); return false; }
    let ok = false;
    try { ok = apply(r); } catch (e) { console.error(e); }
    if (!ok) { host.status(t('similar.err.nokind'), true); return false; }
    const list = (a) => a.map((k) => t('similar.f.' + k)).join(', ');
    host.status(t('similar.done', { tool: t('similar.tool.' + r.tool), taken: list(r.taken) }) + (r.kept.length ? ' ' + t('similar.kept', { kept: list(r.kept) }) : ''));
    return true;
  }
  MS.createSimilar = createSimilar;
  const btn = root.querySelector('[data-model-similar]');
  if (btn) btn.addEventListener('click', () => createSimilar());
  return { createSimilar, readPicked };
}
