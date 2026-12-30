/* SPDX-License-Identifier: Apache-2.0 */
/**
 * issue-package-ui.js: BimCraft's side of the issue package (MW.888; the file list is issue-package.js). When an issue is
 * recorded with "Build the issue package" ticked, the model as issued and the sheets' PDF are kept compressed inside the IFC
 * with the issue, and the zip is downloaded. The same kept copies build it again later, and the next issue is compared with them.
 *
 *   issuePackage(host) → { record(issue), build(issueId) }
 *   host = issue-ui.js's host, plus ifc() → the IFC engine, frame() → the scene's coordinate matrix, sheetsPdf(ids) →
 *          Promise<{ bytes, sheets } | null>, grouping() → { groupBy, sum | null }, linked() → [name]
 */
import { copyFor } from './party-copy.js';   // MW.1639
import { printingFor } from './party-private.js';
import * as WebIFC from './ifc/api.js';
import { IfcModel, keyOf } from './ifc-model.js';
import { propertyIndex } from './ifc-props.js';
import { placementMatrix, ids } from './ifc-util.js';
import { ModelWriter } from './model-write.js';
import { op } from './model-ops.js';
import { projectName } from './schedule-data.js';
import { projectUnits } from './doc-template.js';
import { fmtLength } from './measure.js';
import { zip } from './bcf.js';
import { busy, painted } from './app-busy.js';
import { t } from './i18n.js';
import { ISSUES_PSET, readIssues } from './issue-set.js';
import { buildIssuePackage, packKept, unpackKept, stripKept, quantityKinds, defaultGrouping, KEEP_LIMIT } from './issue-package.js';
import { stampedIfc } from './checksum/notice.js';

const json = (v) => { try { return JSON.parse(String(v || '')); } catch (e) { return null; } };
const mb = (n) => (n / 1048576 < 0.1 ? '0.1' : (n / 1048576).toFixed(1));

export function issuePackage(host) {
  const writer = () => { const e = host.editor(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  const pset = (w) => w.readPset(ids(w.api, w.mid, 'IFCPROJECT')[0], ISSUES_PSET) || {};
  const stem = () => (host.fileName() || 'model').replace(/\.ifc$/i, '');

  /** The open model's bytes as the file would be saved, without any kept copy. */
  async function modelNow() {   // the whole model: what is kept with the issue
    const e = host.editor(), out = await (window.bimcraftSchema?.out(e.save()) ?? e.save());
    return stripKept(typeof out === 'string' ? new TextEncoder().encode(out) : out);
  }

  /** IFC bytes → a comparison side that is never put in the scene. Call close() when done. */
  async function loadSide(bytes, mi) {
    const im = IfcModel.sharing(host.ifc());
    try {
      const model = await im.load(bytes, () => {}, { keyBase: keyOf(mi, 0) });
      const ix = propertyIndex(WebIFC, im.api, model.modelID, model);
      const matrix = placementMatrix(host.frame(), [...im.api.GetCoordinationMatrix(model.modelID)], [0, 0, 0]);
      return { ix, model, matrix, api: im.api, close: () => im.close() };
    } catch (e) { im.close(); throw new Error(t('pkg.err.read')); }
  }

  const words = () => ({
    cls: t('color.field.cls'), name: t('color.field.name'), type: t('color.field.type'), level: t('color.field.storey'),
    count: t('qto.count'), total: t('qto.total'), leftOut: (h) => t('qto.leftout', { name: h }),
    elements: t('pkg.cover.elements'), parquet: t('pkg.cover.parquet'), changes: t('pkg.cover.changes'), counts: (c) => t('pkg.cover.counts', c),
    first: t('pkg.first'), notKept: (code) => t('pkg.notkept.prev', { code }), head: (a, b, c) => t('cmp.say.head', { old: a, new: b, ...c }),
    say: { added: (v) => t('cmp.say.added', v), removed: (v) => t('cmp.say.removed', v), moved: (v) => t('cmp.say.moved.u', v), reshaped: (v) => t('cmp.say.reshaped', v), prop: (v) => t('cmp.say.prop', v) },
    csv: { ...Object.fromEntries(['change', 'element', 'what', 'before', 'after', 'added', 'removed', 'changed', 'reshaped'].map((k) => [k, t('cmp.' + k)])), moved: t('cmp.moved.word') },
  });

  /** Build the zip for an issue from its kept model and sheets, and download it. → { elements, counts, files } */
  /** MW.1639: the model as another party may see it (the whole one with no party). */
  const forParty = (bytes, party) => { const e = host.editor(); return party && bytes ? copyFor({ WebIFC: e.W, api: e.api }, bytes, party).bytes : bytes; };
  async function make(issue, { bytes: full, pdf, meta }, job) {
    const bytes = forParty(full, meta.party);
    const history = readIssues(writer()), at = history.issues.findIndex((i) => i.id === issue.id);
    const before = at > 0 ? history.issues[at - 1] : null;
    const kept = before ? forParty(await unpackKept(pset(writer())['Model_' + before.id]), meta.party) : null;
    let side = null, prev = null;
    try {
      job.progress(0.35); await painted();
      side = await loadSide(bytes, 60);
      if (kept) prev = await loadSide(kept, 61);
      job.progress(0.6); await painted();
      const revOf = (s) => (s.rev ? ' (' + t('issues.rev', { rev: s.rev }) + ')' : '');
      const cover = {
        title: t('pkg.cover.title'),
        rows: [[t('pkg.cover.project'), meta.project], [t('issues.f.code'), issue.code], [t('issues.f.purpose'), t('issues.purpose.' + issue.purpose)], [t('issues.f.date'), issue.date],
          [t('issues.f.name'), issue.name], [t('issues.f.by'), issue.by], [t('issues.f.note'), issue.note], [t('issues.h.sheets'), issue.sheets.length]],
        sheetsTitle: t('issues.f.sheets'), sheets: issue.sheets.map((s) => [s.number, s.title].filter(Boolean).join(' ') + revOf(s)),
        notes: [pdf ? '' : t(issue.sheets.length ? 'pkg.cover.sheetsmissing' : 'pkg.cover.nosheets'), meta.linked?.length ? t('pkg.cover.linked', { files: meta.linked.join(', ') }) : ''],
      };
      const built = await buildIssuePackage({
        ifc: await stampedIfc(bytes), pdf, side, prev, prevCode: before?.code || '', code: issue.code, grouping: meta.grouping, cover, words: words(),
        label: (f) => t('color.field.' + f.id), kinds: quantityKinds(side.api, side.model.modelID), units: { ...projectUnits(side.api, side.model.modelID), mass: 'kg' }, fmtLen: fmtLength,
        step: async (i, n) => { job.progress(0.6 + 0.35 * (i / n)); await painted(); },
      });
      const name = (stem() + '-issue-' + String(issue.code).replace(/[^A-Za-z0-9._-]/g, '_') + '-package.zip');
      host.download(name, zip(built.files), 'application/zip');
      return { ...built, name };
    } finally { side?.close(); prev?.close(); }
  }

  const card = (issue, work) => busy({ title: t('pkg.busy', { code: issue.code }), delayMs: 0, stop: false }, async (job) => { await painted(); return work(job); });

  /** After recordIssueOp: keep the model and the sheets with the issue, then build the package. */
  async function record(issue, party = '') {
    return card(issue, async (job) => {
      const bytes = await modelNow();
      job.progress(0.1); await painted();
      const drawn = issue.sheets.length ? await printingFor(party, () => host.sheetsPdf(issue.sheets.map((s) => s.id))) : null;
      const pdf = drawn?.bytes || null;
      const w = writer(), g = host.grouping();
      const linked = host.linked?.() || [];
      job.progress(0.25); await painted();
      const probe = await loadSide(bytes, 62);
      const grouping = g.sum === null || g.sum === undefined ? { groupBy: g.groupBy, sum: defaultGrouping(probe.ix).sum } : { groupBy: [...g.groupBy], sum: [...g.sum] };
      probe.close();
      const meta = { project: projectName(w) || stem(), grouping, linked, ...(party ? { party } : {}) };
      const model = await packKept(bytes), sheets = pdf ? await packKept(pdf) : '';
      const size = model.length + sheets.length, keep = size <= KEEP_LIMIT;
      if (keep) {
        const e = host.editor();
        e.modelChange(op((wr) => {
          const pj = ids(wr.api, wr.mid, 'IFCPROJECT')[0];
          wr.upsertPset(pj, ISSUES_PSET, [['Model_' + issue.id, 'IFCTEXT', model], ['Sheets_' + issue.id, 'IFCTEXT', sheets], ['Pack_' + issue.id, 'IFCTEXT', JSON.stringify(meta)]]);
          return { id: pj, ids: [] };
        }), { label: t('pkg.undo.keep', { code: issue.code }), verb: t('issues.verb') });
        host.afterEdit?.();
      }
      const built = await make(issue, { bytes, pdf, meta }, job);
      host.status(t(keep ? 'pkg.done.kept' : 'pkg.done.toobig', { file: built.name, n: built.files.length, size: mb(size) }), !keep);
      return built;
    });
  }

  /** Build an older issue's package again, from what was kept with it. */
  async function build(issueId) {
    const w = writer();
    const issue = w && readIssues(w).issues.find((i) => i.id === issueId);
    if (!issue) return null;
    const set = pset(w);
    const bytes = await unpackKept(set['Model_' + issueId]);
    if (!bytes) { host.status(t('pkg.err.notkept', { code: issue.code }), true); return { error: t('pkg.err.notkept', { code: issue.code }) }; }
    return card(issue, async (job) => {
      const built = await make(issue, { bytes, pdf: await unpackKept(set['Sheets_' + issueId]), meta: json(set['Pack_' + issueId]) || { project: stem(), grouping: null } }, job);
      host.status(t('pkg.done', { file: built.name, n: built.files.length }));
      return built;
    });
  }

  return { record, build };
}
