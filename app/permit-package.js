/* SPDX-License-Identifier: Apache-2.0 */
/**
 * permit-package.js — a permit package with the comments a reviewer is likely to make (0.8 EG.44, session bim_PART_2). No DOM:
 * tools/bimcraft-test/permit-test.mjs (node bin/test-bimcraft.mjs --permit) runs it in Node.
 *
 * It gathers what the model already knows into one folder for the plan examiner: the regulation check (the `regs` add-on's report data),
 * the other problems in the Problems list (IDS, model checks), the sheets and forms the person lists, and a cover that says what is in it.
 * "Likely review comments" are written from the checks, not guessed: a rule the drawing fails is a comment; a rule it meets by a
 * hair is a heads-up; a rule that could not be checked is a question. Each cites its pack and clause as the report has it.
 * A guide only: the registered professional and the local authority decide. Nothing is sent anywhere; the person gets a zip.
 *
 *   reviewComments(rows, { margin = 0.05 }) → [{ kind: 'fail'|'borderline'|'unchecked', where, rule, clause, required, found, source, text, fix }]
 *       rows = ccRegsReportData().rows (strings for the report plus raw: { id, ok, req, found, op, unit }); a row without raw is read from its strings
 *       borderline = meets a '<='/'>=' rule within `margin` (5 %) of the limit, the side where one more inch fails it
 *   problemComments(problems, { skip = ['regulation'] }) → [{ kind: 'problem', where, text, source }]   non-regulation Problems, one per message, counted
 *   permitMarkdown({ project, comments, problems, report, sheets, forms, files, checklist }, t?) → markdown   the cover + checklist + comments
 *       checklist = the supporting-documents section already in Markdown (BK.109, permit-checklist.js); advisory, it never stops the package
 *   commentsCsv(comments) → CSV (formula cells neutralised)
 *   packageEntries(list) → [{ name, data }]   the one packager (0.10 BK.49): the permit and the handover package both go through it
 *   packageFiles({ cover, comments, ifc, reportPdf, extra }) → [{ name, data: Uint8Array }]   for bcf.js zip()
 *   manifest(files) → [{ name, bytes, sha256 }] is left to the caller (SubtleCrypto); names are fixed here: 00-cover.md, 01-review-comments.csv, 02-regulation-report.pdf, 03-model.ifc
 */
import { csvCell as cell } from './util.js';   // shared helpers (0.11 PERF.74)
import { makeMsg } from './words.js';
/* i18n-ignore-start: the English source of the keys below */
export const MESSAGES = {
  'permit.fix.reduce': 'Reduce it to the limit or below, or show the authority why a relaxation applies.',
  'permit.fix.increase': 'Increase it to the limit or above, or show the authority why a relaxation applies.',
  'permit.fix.inside_range': 'Bring it inside the range, or show the authority why a relaxation applies.',
  'permit.comment.fail': '{head}: required {required}, the drawing has {found}{clause}.',
  'permit.fix.change_drawing': 'Change the drawing to meet the rule, or show why a relaxation applies.',
  'permit.comment.unchecked': '{head}: this could not be checked from the model{clause}. A reviewer will ask for it.',
  'permit.fix.add_information': 'Add the missing information to the model or the drawing set (a note, a schedule or a detail).',
  'permit.comment.borderline': '{head}: meets the rule by {pct}% of the limit ({found} against {required}){clause}. A reviewer measuring on the sheet may call it a miss.',
  'permit.fix.dimension': 'Dimension it on the sheet, or leave more margin.',
  'permit.md.title_default': 'Permit package',
  'permit.md.address': 'Address: {value}',
  'permit.md.applicant': 'Applicant: {value}',
  'permit.md.date': 'Date: {value}',
  'permit.md.heading_contents': '## What is in this package',
  'permit.md.heading_regulation': '## Regulation check',
  'permit.md.rules_summary': 'Rules met: {met}. Rules failed: {failed}. Rules not checked: {none}.',
  'permit.md.heading_comments': '## Comments a reviewer is likely to make',
  'permit.md.written_from_checks': 'Written from the checks above: {fail} the drawing fails, {borderline} it meets by a hair, {unchecked} it could not be checked.',
  'permit.md.none_found': 'None found by the checks run.',
  'permit.md.table_head': '| Kind | Where | Comment | What to do |',
  'permit.md.heading_problems': '## Other problems in the model',
  'permit.md.heading_sheets': '## Sheets',
  'permit.md.none_listed': 'None listed.',
  'permit.md.heading_forms': '## Forms',
  'permit.md.disclaimer': 'This package is a guide made from the model. The registered professional and the local authority decide what is required and what is accepted. No representation is made that any requirement is met.',
  'permit.problem.elements': '{text} ({n} elements)',
  'permit.csv.kind': 'kind',
  'permit.csv.where': 'where',
  'permit.csv.rule': 'rule',
  'permit.csv.clause': 'clause',
  'permit.csv.required': 'required',
  'permit.csv.found': 'found',
  'permit.csv.source': 'source',
  'permit.csv.comment': 'comment',
  'permit.csv.what_to_do': 'what to do',
};
/* i18n-ignore-end */
const msg = makeMsg(MESSAGES);
const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const esc = (s) => clip(s, 400).replace(/\|/g, '/');
const FIX = (op) => ({
  '<=': msg('permit.fix.reduce'),
  '>=': msg('permit.fix.increase'),
  between: msg('permit.fix.inside_range'),
})[op];

export function reviewComments(rows, { margin = 0.05 } = {}) {
  const out = [];
  for (const r of rows || []) {
    const raw = r.raw || {};
    const ok = raw.ok !== undefined ? raw.ok : /meets|pass|yes/i.test(r.result || '') ? true : /fail/i.test(r.result || '') ? false : null;
    const base = { where: clip(r.where, 120), rule: clip(r.label, 160), clause: clip(r.clause, 80), required: clip(r.required, 80), found: clip(r.found, 80), source: clip(r.source, 200) };
    const head = base.rule + (base.where ? ' (' + base.where + ')' : ''), cl = (base.clause ? ' [' + base.clause + ']' : '');
    if (ok === false) {
      out.push({ kind: 'fail', ...base, text: msg('permit.comment.fail', { head, required: base.required, found: base.found, clause: cl }), fix: FIX(raw.op) || msg('permit.fix.change_drawing') });
    } else if (ok === null) {
      out.push({ kind: 'unchecked', ...base, text: msg('permit.comment.unchecked', { head, clause: cl }), fix: msg('permit.fix.add_information') });
    } else if (ok === true && typeof raw.found === 'number' && (raw.op === '<=' || raw.op === '>=') && typeof raw.req === 'number' && raw.req > 0) {
      const room = raw.op === '<=' ? (raw.req - raw.found) / raw.req : (raw.found - raw.req) / raw.req;
      if (room >= 0 && room <= margin) {
        out.push({ kind: 'borderline', ...base, text: msg('permit.comment.borderline', { head, pct: Math.round(room * 1000) / 10, found: base.found, required: base.required, clause: cl }), fix: msg('permit.fix.dimension') });
      }
    }
  }
  const rank = { fail: 0, borderline: 1, unchecked: 2 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind]);
}

export function problemComments(problems, { skip = ['regulation'] } = {}) {
  const by = new Map();
  for (const p of problems || []) {
    if (!p || skip.includes(p.sourceKind || p.kind)) continue;
    if (p.severity === 'note') continue;
    const said = p.text ?? p.message ?? '';   // the Problems store calls it message in its report rows, text in the problem itself
    const key = (p.source?.name || p.sourceKind || '') + '|' + (p.code || '') + '|' + clip(said, 120);
    const b = by.get(key) || { kind: 'problem', where: '', text: clip(said, 300), source: clip(p.source?.name || p.sourceKind || '', 80), n: 0 };
    b.n++;
    by.set(key, b);
  }
  return [...by.values()].map((b) => ({ ...b, text: b.n > 1 ? msg('permit.problem.elements', { text: b.text, n: b.n }) : b.text })).sort((a, b) => b.n - a.n);
}

export function permitMarkdown({ project = {}, comments = [], problems = [], report = null, sheets = [], forms = [], files = [], checklist = '' } = {}, t = (k, v) => k) {
  const L = [];
  L.push('# ' + (esc(project.name) || msg('permit.md.title_default')), '');
  L.push([project.address && msg('permit.md.address', { value: esc(project.address) }), project.applicant && msg('permit.md.applicant', { value: esc(project.applicant) }), project.date && msg('permit.md.date', { value: esc(project.date) })].filter(Boolean).join('  \n'), '');
  L.push(msg('permit.md.heading_contents'), '', ...files.map((f) => '- ' + esc(f.name) + (f.note ? ' — ' + esc(f.note) : '')), '');
  if (report?.sum) L.push(msg('permit.md.heading_regulation'), '', msg('permit.md.rules_summary', { met: report.sum.meets, failed: report.sum.fails, none: report.sum.none }), '');
  const n = { fail: 0, borderline: 0, unchecked: 0 };
  for (const c of comments) n[c.kind]++;
  L.push(msg('permit.md.heading_comments'), '', msg('permit.md.written_from_checks', { fail: n.fail, borderline: n.borderline, unchecked: n.unchecked }), '');
  if (!comments.length) L.push(msg('permit.md.none_found'), '');
  else {
    L.push(msg('permit.md.table_head'), '|---|---|---|---|');
    for (const c of comments) L.push('| ' + [c.kind, c.where, c.text, c.fix].map(esc).join(' | ') + ' |');
    L.push('');
  }
  if (problems.length) { L.push(msg('permit.md.heading_problems'), '', ...problems.map((p) => '- ' + esc(p.text) + (p.source ? ' (' + esc(p.source) + ')' : '')), ''); }
  if (checklist) L.push(String(checklist).trim(), '');   // BK.109: the authority's supporting documents, each with what satisfies it (permit-checklist.js checklistMarkdown)
  L.push(msg('permit.md.heading_sheets'), '');
  L.push(...(sheets.length ? sheets.map((s) => '- [' + (s.included ? 'x' : ' ') + '] ' + esc(s.name) + (s.note ? ' — ' + esc(s.note) : '')) : [msg('permit.md.none_listed')]), '');
  L.push(msg('permit.md.heading_forms'), '');
  L.push(...(forms.length ? forms.map((s) => '- [' + (s.done ? 'x' : ' ') + '] ' + esc(s.name) + (s.note ? ' — ' + esc(s.note) : '')) : [msg('permit.md.none_listed')]), '');
  L.push('---', '', msg('permit.md.disclaimer'));
  return L.join('\n');
}

export function commentsCsv(comments) {
  const head = [msg('permit.csv.kind'), msg('permit.csv.where'), msg('permit.csv.rule'), msg('permit.csv.clause'), msg('permit.csv.required'), msg('permit.csv.found'), msg('permit.csv.source'), msg('permit.csv.comment'), msg('permit.csv.what_to_do')];
  return [head, ...comments.map((c) => [c.kind, c.where, c.rule, c.clause, c.required, c.found, c.source, c.text, c.fix])].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export const NAMES = { cover: '00-cover.md', comments: '01-review-comments.csv', report: '02-regulation-report.pdf', ifc: '03-model.ifc', documents: '04-supporting-documents.csv' };
/**
 * 0.10 BK.49 (bk-r3-checks-10): the ONE packager. A package is a list of files for bcf.js zip(); the permit package (packageFiles
 * below) and the handover package (handover-docs.js handoverPackage, asbuilt.js) both build theirs through it, so both treat names
 * and contents the same way: text becomes UTF-8, an entry with no name or no data (null) is left out, a name is a relative path with
 * forward slashes ('handover/x.pdf'; no '..', no leading slash, no control characters), and a name used twice keeps both files.
 *   packageEntries([{ name, data: Uint8Array | string } | null…]) → [{ name, data: Uint8Array }]
 */
export function packageEntries(list) {
  const enc = (s) => new TextEncoder().encode(s);
  const out = [], seen = new Map();
  for (const e of list || []) {
    if (!e || e.data === null || e.data === undefined) continue;
    const data = typeof e.data === 'string' ? enc(e.data) : e.data;
    let name = String(e.name ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\\/g, '/').split('/').map((p) => p.trim()).filter((p) => p && p !== '.' && p !== '..').join('/').slice(0, 200);
    if (!name) continue;
    const n = (seen.get(name.toLowerCase()) || 0) + 1;
    seen.set(name.toLowerCase(), n);
    if (n > 1) name = name.replace(/(\.[^./]+)?$/, ' (' + n + ')$1');
    out.push({ name, data });
  }
  return out;
}
export function packageFiles({ cover, comments, ifc = null, reportPdf = null, extra = [] }) {
  return packageEntries([{ name: NAMES.cover, data: cover }, { name: NAMES.comments, data: comments }, reportPdf ? { name: NAMES.report, data: reportPdf } : null, ifc ? { name: NAMES.ifc, data: ifc } : null,
    ...(extra || []).map((e) => (e?.name && e.data ? { name: String(e.name).replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 80), data: e.data } : null))]);
}
