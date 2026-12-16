/* SPDX-License-Identifier: Apache-2.0 */
/**
 * export-review-flow.js: Prepare → review → Download for the five model exports (MW.329).
 *   reviewFlow({ ... }) → 'skipped' (review off: saved at once, as before) | 'download' | 'change' | 'cancel'
 * The bytes are made by the caller's writer ONCE; Download saves that same buffer.
 */
import { t } from './i18n.js';
import { readGlbMesh, batchPreview, leftOut, categoryCounts, classWords } from './export-review.js';

export async function reviewFlow({ format, name, mime, bytes, report, models, viewer, settings, saveSettings, fileHost, status, spaces = false, isOut = null, writesHidden = false, previewBytes = null, doneText }) {
  const save = () => { fileHost.download(new Blob([bytes], { type: mime }), name, mime); if (doneText) status(doneText); };
  if (!settings || settings.exportReview === false) { save(); return 'skipped'; }
  const { reviewExport } = await import('./export-review-ui.js');
  const hiddenState = isOut || (() => null);
  const outOf = writesHidden ? () => null : hiddenState;
  const rows = leftOut(models, { isOut: outOf, spaces });
  const categories = categoryCounts(models, { isOut: outOf, spaces });
  const glb = format === 'glb' || format === 'gltf';
  let pre;
  if (glb) { try { pre = readGlbMesh(previewBytes || bytes); } catch { pre = null; } }
  if (!pre) pre = batchPreview(models, { matrixOf: (mi) => viewer.modelMatrix(mi), isOut: outOf, spaces });
  const left = rows.map((r) => {
    const label = classWords(r.label);
    if (r.id === 'spaces') return { id: r.id, keys: r.keys, text: t('xrev.left.spaces', { n: r.count }) };
    if (r.id.startsWith('noshape:')) return { id: r.id, keys: r.keys, text: t('xrev.left.noshape', { label, n: r.count }) };
    if (r.id.startsWith('unpicked:')) return { id: r.id, keys: r.keys, text: t('xrev.left.unpicked', { label, n: r.count }) };   // MW.668: a selection export
    return { id: r.id, keys: r.keys, text: t('xrev.left.hidden', { label, n: r.count }) };
  });
  if (writesHidden) {   // USD carries every element, hidden ones too: say so, with the count
    const hid = leftOut(models, { isOut: hiddenState, spaces: true }).filter((r) => r.id.startsWith('hidden:')).reduce((s, r) => s + r.count, 0);
    if (hid) left.push({ id: 'usd-hidden', keys: [], text: t('xrev.left.written_hidden', { n: hid }) });
  }
  const nOpt = writesHidden ? 0 : (viewer?.vis?.options?.size || 0);   // MW.286: design options the 3D view does not show are among the hidden ones; say so
  if (nOpt) left.push({ id: 'options', keys: [], text: t('xrev.left.options', { n: nOpt }) });
  const sk = report.skipped || {};
  if (sk.edges) left.push({ id: 'edges', keys: [], text: t('xrev.left.edges', { n: sk.edges }) });
  if (sk.empty) left.push({ id: 'empty', keys: [], text: t('xrev.left.empty', { n: sk.empty }) });
  if (report.plainColours) left.push({ id: 'plain', keys: [], text: t('xrev.left.plain', { n: report.plainColours }) });
  const result = await reviewExport({
    name, bytes, report, previewKind: glb ? 'read' : 'writer', pre, categories, left, classLabel: classWords,
    onSelect: (keys) => { viewer.select(keys); },
    onDownload: save,
    setting: (on) => { settings.exportReview = on; saveSettings?.(); },
  });
  if (result === 'cancel') status(t('xrev.cancelled'));
  return result;
}
