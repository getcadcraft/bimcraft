/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-pack-ui.js — "Save a copy as" in the File panel: the open IFC model, with every change, as .ifczip, .ifcxml, JSON, SQLite or HDF5 (ifc-pack.js).
 * A copy: the document keeps its name and its unsaved changes stay marked. IFC XML keeps the model's schema: IFC2X3 is written in
 * the IFC2x3 form of ifcXML, IFC4 and IFC4x3 in theirs.
 *
 *   const pack = mountPackSave({ ST, ui, status, guard, schemaPick, fileHost, root }); pack.sync();   (fileHost is read when saving)   // after the open model changed
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { tidyForExport } from './ifc-export-tidy.js';
import { stampedIfc } from './checksum/notice.js';

export function mountPackSave(env) {
  const { ST, ui, status, guard, schemaPick, root } = env;
  let sel = null;

  async function save(kind) {
    if (ST.milestone && ST.milestone.tag === ST.modelTag) { status(t('ms.readonly', { name: ST.milestone.name }), true); return false; }
    status(t('ifcpack.writing'));
    let bytes = tidyForExport(ST.editor.save()).bytes;
    if (schemaPick.needed()) { const c = await schemaPick.convert(bytes); if (!c) { status(t('save.cancelled')); return false; } bytes = c.bytes; }
    if (kind === 'ifczip') bytes = await stampedIfc(bytes, status);   // MW.1726: the IFC inside the zip carries its checksum
    const said = [];
    const { packIfc } = await import('./ifc-pack.js');
    const base = String(ST.ifcName || 'model').replace(/\.[^.]+$/, '');
    // the two databases take longer on a large model and hold the page: the busy card first, painted, then the work
    const make = () => packIfc(kind, bytes, base);
    const out = kind === 'sqlite' || kind === 'hdf5'
      ? await (await import('./app-busy.js')).busy({ title: t('ifcpack.writing'), delayMs: 0, stop: false }, async () => { await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))); return make(); })
      : await make();
    const DB = { sqlite: ['IFC SQLite', '.sqlite'], hdf5: ['IFC HDF5', '.h5'] }[kind];   // i18n-ignore: file type labels the OS shows
    const r = await env.fileHost.saveAs({ data: new Blob([out.data], { type: out.mime }), name: out.name, types: [{ description: DB ? DB[0] : kind === 'ifczip' ? 'IFC zip' : kind === 'ifcxml' ? 'IFC XML' : 'IFC JSON', extensions: [DB ? DB[1] : kind === 'ifcjson' ? '.json' : '.' + kind] }] });   // i18n-ignore: file type labels the OS shows
    if (!r.ok) { status(r.cancelled ? t('save.cancelled') : (r.error?.message || String(r.error)), !r.cancelled); return false; }
    if (out.issues.length) said.push(t(DB ? 'ifcpack.left.db' : kind === 'ifcjson' ? 'ifcpack.left.json' : 'ifcpack.left', { n: out.issues.reduce((a, i) => a + i.n, 0), what: [...new Set(out.issues.map((i) => i.what))].slice(0, 4).join(', ') }));
    if (ST.picturesUi?.wantBundle()) said.push(t('ifcpack.pictures'));
    status([t('ifcpack.done', { file: r.name || out.name, bytes: out.data.length.toLocaleString('en-US') }), ...said].join(' '));
    return true;
  }

  const pack = {
    save,
    /** The list sits under Close in the File panel, and shows while an IFC model is open. */
    sync() {
      const at = root.querySelector('[data-close-model]');
      const on = ST.mode === 'ifc' && !!ST.editor && !!at;
      if (!on) { sel?.remove(); sel = null; return; }
      if (sel?.isConnected) return;
      sel = el('select', { className: 'select-cc bc-folder-btn', 'data-ifc-pack': '', 'aria-label': t('ifcpack.label'), title: t('ifcpack.title') },
        el('option', { value: '' }, t('ifcpack.pick')),
        el('option', { value: 'ifczip' }, t('ifcpack.ifczip')),
        el('option', { value: 'ifcxml' }, t('ifcpack.ifcxml')),
        el('option', { value: 'ifcjson' }, t('ifcpack.ifcjson')),
        el('option', { value: 'sqlite' }, t('ifcpack.sqlite')),
        el('option', { value: 'hdf5' }, t('ifcpack.hdf5')),
        // MW.1340: linked data, a city model and a 3D model, each with its own choices (copyas-ui.js)
        ...['jsonld', 'cityjson', '3dm'].map((f) => el('option', { value: f }, t('copyas.format.' + f))));
      sel.addEventListener('change', () => {
        const kind = sel.value;
        sel.value = '';
        if (!kind || ST.mode !== 'ifc' || !ST.editor) return;
        if (['jsonld', 'cityjson', '3dm'].includes(kind)) guard(async () => (await import('./copyas-ui.js')).saveCopyAs({ ST, format: kind, models: env.models, status, download: (name, data, type) => env.fileHost.download(data, name, type) }));
        else guard(() => save(kind));
      });
      at.after(sel);
    },
  };
  // another kind of file taking the stage (a drawing, a folder) takes the list away
  if (ui.canvasWrap) new MutationObserver(() => pack.sync()).observe(ui.canvasWrap, { attributes: true, attributeFilter: ['hidden'] });
  return pack;
}
