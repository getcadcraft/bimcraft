/* SPDX-License-Identifier: Apache-2.0 */
/**
 * project-overview.js: what a project holds and what needs attention, as data (MW.1638). No DOM:
 * tools/bimcraft-test/project-overview-test.mjs (node bin/test-bimcraft.mjs --overview) runs it in Node.
 *
 *   overview(ctx) → { model, date, cards: [{ id, title, opens, lines: [{ label, value, tone? }], empty?, note? }] }
 *     ctx = { w (ModelWriter | null), models: [{ name, link?, editor }], active (name), issues: [], requirements:
 *             { pass, specs, fail, name } | null, changes: { unsaved, isNew, recovered }, unitMm, now }
 *     Sync and cheap: reads property sets only; no whole-model save, no schedule build, no geometry, no check is run.
 *   overviewFiles({ vault: { fs, rec } | null, folder: scan | null }) → Promise of the two cards that read files.
 *
 * Every card reads inside its own try: a file from an older build gives an empty card, never an error.
 */
import './project-overview-words.js';
import { t } from './i18n.js';
import { readProjectInfo } from './project-info.js';
import { phaseGuids } from './phases.js';
import { readSheets } from './views-model.js';
import { readIssues } from './issue-set.js';
import { readSetups } from './schedule-layouts.js';
import { readDeliverables, isLate, isDone, today } from './deliverables.js';
import { readSchedules } from './date-schedules.js';
import { readResponsibilities } from './responsibilities.js';
import { readResult } from './clash-store.js';
import { readSets, editOption } from './design-option-read.js';
import { lengthUnitOf } from './ifc-util.js';
import { readMilestones, revList } from './rev-history.js';

export const CARD_IDS = ['project', 'models', 'sheets', 'schedules', 'deliverables', 'dates', 'parties', 'issues', 'clash', 'requirements', 'designchecks', 'options', 'changes', 'documents', 'folder', 'dashboard'];

const line = (label, value, tone) => (tone ? { label, value: String(value), tone } : { label, value: String(value) });
const card = (id, lines, extra = {}) => ({ id, title: t('po.c.' + id), opens: id === 'project' ? 'projectinfo' : id, lines, ...extra });
const emptyCard = (id, key) => card(id, [], { empty: t(key) });

const UNIT_NAMES = [[1, 'mm'], [10, 'cm'], [1000, 'm'], [25.4, 'in'], [304.8, 'ft']];
export const unitName = (mm) => UNIT_NAMES.find(([v]) => Math.abs(v - mm) < 1e-9)?.[1] || mm + ' mm';

const byDate = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const BUILD = {
  project({ w }) {
    if (!w) return emptyCard('project', 'po.nomodel');
    const fields = (readProjectInfo(w, { t: (k, en) => en }).groups || []).flatMap((g) => g.fields || []);
    const of = (key) => String(fields.find((f) => f.key === key)?.value || '').replace(/\s+/g, ' ').trim();
    const lines = [];
    const name = of('project.name') || of('project.longname'), number = of('project.number'), address = of('site.address');
    if (name) lines.push(line(t('po.l.name'), name));
    if (number) lines.push(line(t('po.l.number'), number));
    if (address) lines.push(line(t('po.l.address'), address));
    const p = phaseGuids(w), any = p.existing.length + p.demolish.length + p.new.length;
    lines.push(line(t('po.l.phases'), any ? t('po.phases.v', { existing: p.existing.length, demolish: p.demolish.length, new: p.new.length }) : t('po.phases.none')));
    const u = lengthUnitOf(w.api, w.mid);
    if (u.stated) lines.push(line(t('po.l.units'), unitName(u.mm)));
    return card('project', lines, name || number || address ? {} : { note: t('po.project.empty') });
  },
  models({ models = [], active }) {
    if (!models.length) return emptyCard('models', 'po.models.empty');
    const lines = [line(t('po.l.loaded'), models.length)];
    if (active) lines.push(line(t('po.l.active'), active));
    for (const m of models.filter((x) => x.name !== active).slice(0, 6)) lines.push(line('', m.link ? t('po.models.linked', { name: m.name }) : m.name));
    return card('models', lines);
  },
  sheets({ w }) {
    const sheets = w ? readSheets(w) : [];
    if (!sheets.length) return emptyCard('sheets', 'po.sheets.empty');
    const issues = readIssues(w).issues, issued = new Set(issues.flatMap((i) => (i.sheets || []).map((s) => s.id)));
    const lines = [line(t('po.l.sheets'), sheets.length), line(t('po.l.issued'), sheets.filter((s) => issued.has(s.id)).length)];
    const last = issues.map((i, n) => ({ i, n })).sort((a, b) => byDate(a.i.date || '', b.i.date || '') || a.n - b.n).pop()?.i;
    lines.push(line(t('po.l.lastissue'), last ? [last.code, last.name, last.date].filter(Boolean).join(' ') : t('po.none')));
    return card('sheets', lines);
  },
  schedules({ w }) {
    const n = w ? readSetups(w).length : 0;
    return n ? card('schedules', [line(t('po.l.setups'), n)]) : emptyCard('schedules', 'po.schedules.empty');
  },
  deliverables({ w, now }) {
    const list = w ? readDeliverables(w).deliverables : [];
    if (!list.length) return emptyCard('deliverables', 'po.deliverables.empty');
    const parties = new Map(readResponsibilities(w).parties.map((p) => [p.id, p.name]));
    const late = list.filter((d) => isLate(d, now)).length;
    const lines = [line(t('po.l.total'), list.length), line(t('po.l.done'), list.filter(isDone).length), line(t('po.l.late'), late, late ? 'alert' : null)];
    const next = list.filter((d) => d.due && d.due >= now && !isDone(d)).sort((a, b) => byDate(a.due, b.due)).slice(0, 3);
    for (const d of next) lines.push(line(t('po.l.next'), t('po.next.v', { title: d.title, date: d.due, party: parties.get(d.party) || t('po.noparty') })));
    return card('deliverables', lines);
  },
  dates({ w, now }) {
    const all = w ? readSchedules(w).schedules.flatMap((s) => (s.milestones || []).map((m) => ({ ...m, schedule: s.name }))) : [];
    const next = all.filter((m) => m.date >= now).sort((a, b) => byDate(a.date, b.date)).slice(0, 3);
    if (!next.length) return emptyCard('dates', 'po.dates.empty');
    return card('dates', next.map((m) => line(t('po.l.milestone', { date: m.date }), m.title + (m.schedule ? ' (' + m.schedule + ')' : ''))));
  },
  parties({ w }) {
    const parties = w ? readResponsibilities(w).parties : [];
    if (!parties.length) return emptyCard('parties', 'po.parties.empty');
    const shown = parties.slice(0, 5).map((p) => p.name).join(', ');
    return card('parties', [line(t('po.l.parties'), parties.length), line(t('po.l.names'), parties.length > 5 ? t('po.parties.more', { names: shown, n: parties.length - 5 }) : shown)]);
  },
  issues({ issues = [] }) {
    if (!issues.length) return emptyCard('issues', 'po.issues.empty');
    const by = new Map();
    for (const x of issues) { const s = x?.status || 'Open'; by.set(s, (by.get(s) || 0) + 1); }
    const open = issues.filter((x) => !/^(closed|resolved)$/i.test(x?.status || 'Open')).length;
    const known = { Open: 'po.st.Open', 'In progress': 'po.st.InProgress', Closed: 'po.st.Closed' };   // i18n-ignore: values written in BCF files
    const lines = [line(t('po.l.open'), open, open ? 'alert' : null)];
    for (const [s, n] of by) lines.push(line(known[s] ? t(known[s]) : s, n));
    return card('issues', lines, { note: t('po.issues.note') });
  },
  clash({ w }) {
    const r = w ? readResult(w) : null;
    if (!r) return emptyCard('clash', 'po.clash.empty');
    const open = r.hits.filter((h) => !h.approved);
    const lines = [line(t('po.l.lastrun'), r.runAt ? r.runAt.slice(0, 10) : t('po.none')), line(t('po.l.open'), open.length, open.length ? 'alert' : null)];
    for (const k of ['hard', 'soft', 'touch']) {
      const n = open.filter((h) => (h.kind === 'soft' || h.kind === 'touch' ? h.kind : 'hard') === k).length;
      if (n) lines.push(line(t('po.l.' + k), n));
    }
    return card('clash', lines);
  },
  requirements({ requirements }) {
    if (!requirements) return emptyCard('requirements', 'po.req.empty');
    const lines = [line(t('po.l.specs'), t('po.req.v', { pass: requirements.pass, n: requirements.specs })), line(t('po.l.failed'), requirements.fail, requirements.fail ? 'alert' : null)];
    if (requirements.name) lines.push(line(t('po.l.ids'), requirements.name));
    return card('requirements', lines);
  },
  designchecks: () => card('designchecks', [], { note: t('po.dc.note') }),
  options({ w }) {
    const sets = w ? readSets(w) : [];
    if (!sets.length) return emptyCard('options', 'po.options.empty');
    const ed = editOption();
    const lines = [line(t('po.l.sets'), sets.length)];
    for (const s of sets.slice(0, 6)) {
      const editing = ed && ed.set === s.set && s.options.some((o) => o.name === ed.option);
      lines.push(line(s.set, t(editing ? 'po.opt.editing' : 'po.opt.primary', { option: editing ? ed.option : s.primary })));
    }
    return card('options', lines);
  },
  changes({ w, changes }) {
    if (!w) return emptyCard('changes', 'po.nomodel');
    const c = changes || {};
    if (c.unsaved) return card('changes', [line(t('po.l.unsaved'), c.unsaved, 'alert')]);
    return card('changes', [], { note: t(c.isNew ? 'po.changes.new' : c.recovered ? 'po.changes.recovered' : 'po.changes.saved') });
  },
  documents: () => card('documents', [], { loading: true }),
  folder: () => card('folder', [], { loading: true }),
  dashboard: () => card('dashboard', [], { note: t('po.dash.note') }),
};

export function overview(ctx) {
  const c = { ...ctx, now: ctx.now || today() };
  const cards = CARD_IDS.map((id) => {
    try { return BUILD[id](c); } catch (e) { console.warn('project overview: ' + id, e); return emptyCard(id, 'po.err'); }   // i18n-ignore: console
  });
  return { model: ctx.active || '', date: c.now, cards };
}

export async function overviewFiles({ vault = null, folder = null } = {}) {
  let documents, fold;
  try {
    if (!vault) documents = emptyCard('documents', 'po.docs.empty');
    else {
      const revs = revList(vault.rec).slice(-3).reverse();
      const lines = revs.map((r) => line(t('po.l.latest', { rev: r.rev }), [String(r.at || '').slice(0, 10), r.by, r.note].filter(Boolean).join(', ')));
      let ms = null; try { ms = vault.fs ? await readMilestones(vault.fs) : null; } catch (e) { ms = null; }
      const last = ms?.ok ? ms.items.filter((i) => i.open?.file === vault.id).pop() : null;
      if (last) lines.push(line(t('po.l.ms'), [last.name, last.date].filter(Boolean).join(', ')));
      documents = lines.length ? card('documents', lines) : emptyCard('documents', 'po.docs.norev');
    }
  } catch (e) { documents = emptyCard('documents', 'po.err'); }
  try {
    if (!folder) fold = emptyCard('folder', 'po.folder.empty');
    else {
      const missing = (folder.links || []).filter((l) => l.status === 'missing').length;
      const backups = (folder.models || []).reduce((n, g) => n + (g.backups?.length || 0), 0);
      fold = card('folder', [line(t('po.l.folder'), folder.name || ''), line(t('po.l.fmodels'), (folder.models || []).length + (folder.ifc?.length || 0)),
        line(t('po.l.files'), folder.files || 0), line(t('po.l.missing'), missing, missing ? 'alert' : null), line(t('po.l.backups'), backups)]);
    }
  } catch (e) { fold = emptyCard('folder', 'po.err'); }
  return [documents, fold];
}
