/* SPDX-License-Identifier: Apache-2.0 */
/**
 * detail-view-ui.js — "Show a detail file…" of a callout on a section or an elevation (FX.854; views-ui.js has the buttons in the
 * callout's dialog). The file is read as a second model that is closed again; the project keeps its drawing only (detail-view.js).
 *
 *   pickDetailFile(root, onFile)               the page's file chooser (.ifc, .ifczip)
 *   openDetail({ name, bytes }, now) → { name, on, model, C, w, close }     throws with a key: insert.err.big | insert.err.format
 *   detailRecord(A, detail, callout, key) → the record setDetailView keeps; key = the section or elevation the callout is on.
 *       Throws detailview.err.none (nothing of the file is in the frame) | model.co.missing
 *   showDetailFile(A, file, { find, commit }) → why it could not be shown, or null.   find() → { callout, key } | null, asked once the
 *       file is read, when the project may have changed; commit(op, callout) → why | null
 */
import * as WebIFC from './ifc/api.js';
import { IfcModel } from './ifc-model.js';
import { unpackIfcZip } from './ifc-pack.js';
import { ModelWriter } from './model-write.js';
import { MAX_FILE } from './insert-model.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { viewPlane, drawDetail, recordOf } from './detail-view-draw.js';
import { setDetailView } from './detail-view.js';

const fail = (key, fill) => { throw Object.assign(new Error(key), { key, ...(fill ? { fill } : {}) }); };
const day = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

export function pickDetailFile(root, onFile) {
  root.querySelector('[data-co-detailfile]')?.remove();
  const input = el('input', { type: 'file', accept: '.ifc,.ifczip', hidden: true, 'data-co-detailfile': '' });
  input.addEventListener('change', () => { const f = input.files?.[0]; input.remove(); if (f) onFile(f); });
  root.append(input);
  input.click();
}

export async function openDetail({ name, bytes }, now = new Date()) {
  const big = () => fail('insert.err.big', { mb: Math.round(MAX_FILE / 1048576) });
  if (bytes.length > MAX_FILE) big();
  if (/\.ifczip$/i.test(name) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    let z = null;
    try { z = await unpackIfcZip(bytes); } catch (e) { fail('insert.err.format'); }
    if (!/\.ifc$/i.test(z.name)) fail('insert.err.format');
    bytes = z.data;
    if (bytes.length > MAX_FILE) big();
  }
  const eng = await IfcModel.create(WebIFC, null), close = () => { try { eng.close(); } catch (e) { /* already gone */ } };
  try {
    const model = await eng.load(bytes);
    return { name, on: day(now), model, C: eng.api.GetCoordinationMatrix(model.modelID), w: new ModelWriter(WebIFC, eng.api, model.modelID), close };
  } catch (e) { close(); return fail('insert.err.format'); }
}

export function detailRecord(A, detail, callout, key) {
  const e = A.ed(), plane = viewPlane(new ModelWriter(e.W, e.api, e.mid), key);
  if (!plane) fail('model.co.missing');
  return recordOf(drawDetail(detail, plane, callout.crop, { scale: callout.scale }), plane, callout.crop, { file: detail.name, on: detail.on });
}

export async function showDetailFile(A, file, { find, commit }) {
  const project = A.ed();
  let d = null;
  try {
    if (file.size > MAX_FILE) fail('insert.err.big', { mb: Math.round(MAX_FILE / 1048576) });
    d = await openDetail({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
    const at = A.ed() === project ? find() : null;
    if (!at) fail('model.err.co.gone');
    return commit(setDetailView(at.callout.id, detailRecord(A, d, at.callout, at.key)), at.callout);
  } catch (e) {
    if (!e.key) console.error(e);
    return e.key ? t(e.key, e.fill) : t('detailview.failed', { why: String(e.message || e) });
  } finally { d?.close(); }
}
