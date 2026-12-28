/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sh3d-ui.js (MW.1346): a home design file opens as a building (sh3d-read.js → sh3d-model.js → the usual IFC open), then a panel says
 * what came in and what was left out. A row that names elements selects them. "Open as reference solids" reads the file the older way.
 */
import * as WebIFC from './ifc/api.js';
import { IfcModel } from './ifc-model.js';
import { t } from './i18n.js';
import { el, num } from './ui-util.js';
import { fromIfcPoint, fromIfcDir } from './bcf.js';
import { sh3dToModel } from './sh3d-read.js';
import { sh3dToIfc } from './sh3d-model.js';

const COUNTS = ['storeys', 'walls', 'curved', 'sloped', 'doors', 'windows', 'rooms', 'furniture', 'lights', 'views', 'groups', 'dimensions', 'labels'];
let panel = null;
export function closeSh3dPanel() { panel?.remove(); panel = null; }

/** ctx: { ST, status, frame, openIfc, keysOfGuids, showMany, afterPick, unsavedIn, asSolids(file, path) } */
export async function openSh3d(file, path, ctx) {
  const { ST, status } = ctx;
  closeSh3dPanel();
  status(t('industry.reading', { name: file.name }));
  await ctx.frame();
  const base = file.name.replace(/\.sh3d$/i, '');
  let out;
  try {
    const home = await sh3dToModel(file);
    status(t('sh3d.building', { name: file.name }));
    await ctx.frame();
    out = await sh3dToIfc(home, {
      WebIFC, IfcModel, title: home.name || base,
      levelName: (i) => t('sh3d.level', { n: i + 1 }),
      viewName: (kind, i) => (kind === 'observer' ? t('sh3d.view.observer') : kind === 'group' ? t('sh3d.group.n', { n: i + 1 }) : t('sh3d.view.n', { n: i + 1 })),
      colorName: (hex) => t('sh3d.color', { hex }),
    });
  } catch (err) {
    throw Object.assign(new Error(t('industry.failed', { name: file.name, why: err && err.code ? t(err.code, err.vars) : String(err && err.message || err) })), { userFacing: true });
  }
  await ctx.openIfc(new TextEncoder().encode(out.text), new File([out.text], base + '.ifc', { type: 'application/x-step' }), path);   // i18n-ignore: a file name
  const R = out.report;
  if (R.top) applyView(ST, R.top);
  status(t('sh3d.opened', { walls: num(R.counts.walls), doors: num(R.counts.doors), windows: num(R.counts.windows), rooms: num(R.counts.rooms) }), false, true);
  showPanel(file, path, R, ctx);
  return R;
}

/** The file's plan camera from above becomes the 3D view the building opens in. */
function applyView(ST, view) {
  const v = ST.viewer, C = ST.refC;
  if (!v?.camera || !v.controls) return;
  const pos = fromIfcPoint(C, view.pos), dir = fromIfcDir(C, view.dir);
  const c = v.box && !v.box.isEmpty() ? v.box.getCenter(v.camera.position.clone()).toArray() : pos;
  const along = Math.max(1, (c[0] - pos[0]) * dir[0] + (c[1] - pos[1]) * dir[1] + (c[2] - pos[2]) * dir[2]);
  v.camera.position.set(pos[0], pos[1], pos[2]);
  v.controls.target.set(pos[0] + dir[0] * along, pos[1] + dir[1] * along, pos[2] + dir[2] * along);
  v.controls.update();
  v.render();
}

function showPanel(file, path, R, ctx) {
  const { ST } = ctx;
  const select = (guids) => {
    const keys = [...new Set(ctx.keysOfGuids(guids))];
    if (!keys.length) return;
    ST.viewer.select(keys);
    ctx.afterPick();
    ctx.showMany();
    ST.viewer.frameKeys(keys);
  };
  const row = (text, guids, data) => el('li', data,
    guids?.length ? el('button', { type: 'button', className: 'bc-linkbtn', onClick: () => select(guids) }, text) : el('span', {}, text));
  const counts = COUNTS.filter((k) => R.counts[k]).map((k) => row(t('sh3d.count.' + k, { n: R.counts[k] }), R.items[k], { 'data-sh3d-count': k }));
  const issues = R.issues.map((i) => row(t('sh3d.issue.' + i.key, { n: i.n }), i.guids, { 'data-sh3d-issue': i.key }));
  const solids = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh3d-solids': '' }, t('sh3d.solids'));
  solids.title = t('sh3d.solids.note');
  solids.addEventListener('click', async () => {
    if (ctx.unsavedIn(ST.editor) && !window.confirm(t('sh3d.solids.confirm'))) return;
    closeSh3dPanel();
    try { await ctx.asSolids(file, path); } catch (err) { ctx.status(err.message || String(err), true); }
  });
  const close = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-sh3d-close': '' }, t('dialog.close'));
  close.addEventListener('click', closeSh3dPanel);
  // a section, not a dialog element: the app centres dialogs, and this one stays in the corner beside the model
  panel = el('section', { className: 'bc-sh3d-panel', role: 'dialog', 'data-sh3d-panel': '', 'aria-label': t('sh3d.panel', { name: file.name }) },
    el('h2', { className: 'bc-h' }, t('sh3d.panel', { name: file.name })),
    el('div', { style: 'max-height:55vh;overflow:auto' },
      el('ul', {}, ...counts),
      issues.length ? el('h3', { className: 'bc-h' }, t('sh3d.left')) : '',
      el('ul', {}, ...issues),
      el('p', {}, t('sh3d.kept'))),
    el('p', { className: 'bc-lib-actions' }, solids, close));
  for (const [k, v] of Object.entries({ position: 'fixed', inset: 'auto 16px 48px auto', transform: 'none', margin: '0', 'z-index': '40', 'max-width': '360px', padding: '1rem 1.1rem', background: 'var(--sheet, Canvas)', color: 'var(--ink, CanvasText)', border: '1px solid var(--line, GrayText)', 'box-shadow': '0 8px 24px rgb(0 0 0 / .3)' })) panel.style.setProperty(k, v, 'important');
  panel.style.setProperty('--btn', 'var(--layer)');
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSh3dPanel(); });
  document.body.append(panel);
}
