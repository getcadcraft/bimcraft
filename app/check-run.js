/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the report of a command line, written in English as the command's other messages are; each finding's own words come from the check's language keys. */
/**
 * check-run.js — a building model run through the model checks, the audit, the clash check, the design checks, the living checks, the
 * drawing check of your sheets (MW.1790) and an
 * IDS with no window, and the severity that fails the run (MW.1709). No DOM. It calls the same modules the panels call, so the counts are
 * the panels'. Meant for a command line or a headless tool: `session` is what tools/cli/headless/ifc.mjs IfcSession.open() returns
 * ({ ifc, mid, f, editor() }); the caller loads BimCraft's language file into i18n.js first (apps.mjs load() does). In Node also pass
 * `manifold` (the manifold-3d module, as tools/cli/headless/part.mjs loads it from the vendor folder).
 *
 *   parseChecks(text, { ids, clashSet })          → ['model', …]          throws CheckUsage on an unknown name or a missing / unused file
 *   await runBuildingChecks(session, { checks, rules, ids, idsSeverity, clashSet, stage, manifold })
 *                                                 → { checks, findings: [{ check, code, severity, msg, text, about, source }], skipped: [line] }
 *   totals(findings)                              → { error, warning, note }
 *   failCode(findings, failOn)                    → 0 | 1                 1 when a finding is at failOn or worse ('never': always 0)
 *   summaryLine(totals, failOn) · reportText(result, { failOn }) · reportJson(result, { failOn })
 *
 * Severity: model checks, audit and IDS keep their own ('info' counts as note); design and living: act = warning, look = note, ok is not
 * a finding; clash: hard = warning, clearance and touching = note; a failed IDS specification = error unless idsSeverity says otherwise.
 */
import * as WebIFC from './ifc/api.js';
import { IfcModel } from './ifc-model.js';
import { propertyIndex } from './ifc-props.js';
import './load-bearing.js';   // adds its column to the index, as in the window
import { t } from './i18n.js';
import { runChecks, cleanRules } from './ifc-checks.js';
import { checkProblems } from './problems-bimcraft.js';
import { runAudit, stageTable } from './audit-bim.js';
import { elementsOf, clashes } from './clash.js';
import { joinedPairs } from './clash-run.js';
import { runRuleSet } from './clash-rules.js';
import { readRules as readClashRules } from './clash-store.js';
import { SETS as MEP_SETS, setKeys } from './mep/structure.js';
import { ModelWriter } from './model-write.js';
import { readDesignInput } from './design-read.js';
import { runDesignChecks, basisOf, cleanLimits, roomAreaText, fixtureTable, fixtureCount, fixtureCompare } from './design-checks.js';
import { runLivingChecks } from './living-checks.js';
import { designProblems } from './design-problems.js';
import { checkAll } from './sheet-content-check.js';   // MW.1790
import { readCheck } from './sheet-content-read.js';
import { say } from './outside-words.js';
import { sideOf } from './off-drawing.js';
import { getDisplayUnits, lenMark, fmtAreaMm2 } from './model-units.js';
import { readIds } from './ids/ids.js';
import { checkIds } from './ids/check.js';
import { idsProblems } from './ids/problems.js';

export const CHECK_NAMES = ['model', 'audit', 'clash', 'design', 'living', 'ids', 'sheets'];
export const DEFAULT_CHECKS = ['model', 'audit'];
export const FAIL_ON = ['error', 'warning', 'note', 'never'];
const RANK = { error: 0, warning: 1, note: 2 };

/** A mistake in what was asked for (exit 2 on a command line). */
export class CheckUsage extends Error {}

export function parseChecks(text, { ids = false, clashSet = false } = {}) {
  const words = text === undefined || text === null ? DEFAULT_CHECKS : String(text).split(',').map((s) => s.trim()).filter(Boolean);
  if (!words.length) throw new CheckUsage('--checks needs at least one of ' + CHECK_NAMES.join(', ') + ' or all.');
  const bad = words.find((w) => w !== 'all' && !CHECK_NAMES.includes(w));
  if (bad) throw new CheckUsage('There is no check "' + bad + '"; the checks are ' + CHECK_NAMES.join(', ') + ' and all.');
  const all = words.includes('all');
  const list = CHECK_NAMES.filter((c) => all || words.includes(c));
  if (words.includes('ids') && !ids) throw new CheckUsage('The ids check needs --ids=<file>.');
  if (ids && !list.includes('ids')) throw new CheckUsage('--ids was given but ids is not among --checks.');
  if (clashSet && !list.includes('clash')) throw new CheckUsage('--clash-set was given but clash is not among --checks.');
  return list;
}

export function totals(findings) {
  const n = { error: 0, warning: 0, note: 0 };
  for (const f of findings) n[f.severity in RANK ? f.severity : 'note']++;
  return n;
}

export function failCode(findings, failOn = 'error') {
  if (!FAIL_ON.includes(failOn)) throw new CheckUsage('--fail-on takes ' + FAIL_ON.join(', ') + '.');
  if (failOn === 'never') return 0;
  return findings.some((f) => (RANK[f.severity] ?? RANK.note) <= RANK[failOn]) ? 1 : 0;
}

/** The index and drawn model the window builds, over the already open file. */
export async function openContext(s, manifold) {
  // openings and clipped solids need the solid library: a page imports it by name, Node has to be handed it
  if (!s.ifc.booleans && typeof s.ifc.Init === 'function') await s.ifc.Init(manifold ? { manifold } : {});
  const api = Object.create(s.ifc);
  // the session's parsed file, read again with the window's settings: moved to the origin, or near-flush faces test differently
  api.OpenModel = (bytes, settings) => s.ifc.AdoptModel(s.ifc.file(s.mid), settings);
  api.AdoptModel = undefined;
  const model = await new IfcModel(WebIFC, api).load(new Uint8Array(0), () => {}, { worker: false });
  s.ifc.CloseModel(model.modelID);   // the geometry is in the batches now
  model.modelID = s.mid;
  const ix = propertyIndex(WebIFC, s.ifc, s.mid, model);
  const kb = ix.keyBase;
  const str = (field, key) => { const v = ix.value(field, key - kb); return v === undefined || v === null ? '' : String(v); };
  return {
    model, ix,
    guidOf: (key) => str('guid', key),
    nameOf: (key) => str('name', key) || str('cls', key).replace(/^Ifc/, '') || '#' + key,
  };
}

function modelFindings(c, rules) {
  const required = rules === undefined || rules === null ? [{ cls: '', field: 'name' }] : cleanRules(rules);
  if (!required) throw new CheckUsage('The rules file holds a list like [{ "cls": "IfcWall", "field": "name" }] (cls may be empty for any element).');
  return checkProblems(runChecks(c.ix, c.model, { required }), { guidOf: c.guidOf, nameOf: c.nameOf, t });
}

async function auditFindings(s, c, stage) {
  const ed = await s.editor();
  const r = runAudit({ ed, model: c.model, stage: stage || '', stageName: stage ? t('audit.stage.' + stage) : t('audit.stage.none'), table: stageTable({}).table, nameOf: c.nameOf, units: getDisplayUnits(), t });
  return r.problems;
}

async function clashFindings(s, c, clashSet, skipped) {
  const { model, ix } = c, kb = ix.keyBase;
  const matrixOf = () => null;   // one model at its own placement: the window's layer matrix is the identity
  const models = [{ model, ifc: { api: s.ifc, modelID: s.mid } }];
  const all = () => [...model.classOf].filter(([, cls]) => cls !== 'IfcSpace').map(([id]) => kb + id);
  const drawn = new Set(model.batches.flatMap((b) => Array.from(b.elems.ids)));
  const noShape = all().filter((k) => !drawn.has(k)).length;
  if (noShape) skipped.push('clash: ' + noShape + ' element(s) have no solid and were not checked.');
  const keysOf = (value) => {
    const v = String(value);
    if (v === 'all') return all();
    if (v.startsWith('cls:')) return [...model.classOf].filter(([, cls]) => cls === v.slice(4)).map(([id]) => kb + id);
    if (v.startsWith('mep:') && MEP_SETS[v.slice(4)]) return setKeys(model.classOf, v.slice(4), kb);
    skipped.push('clash: the set "' + v + '" exists only in the window (a selection, a saved search or a linked model) and was not checked.');
    return [];
  };
  const prepare = (ka, kb2, joined) => ({ A: elementsOf(model.batches, ka, matrixOf), B: elementsOf(model.batches, kb2, matrixOf), skip: joined === false ? null : joinedPairs(models, new Set([...ka, ...kb2])) });
  let raw;
  if (clashSet) {
    const ed = await s.editor();
    const { sets } = readClashRules(new ModelWriter(ed.W, ed.api, ed.mid));
    const rs = sets.find((x) => x.name === clashSet);
    if (!rs) throw new CheckUsage('The model has no saved clash set "' + clashSet + '"; it has ' + (sets.map((x) => '"' + x.name + '"').join(', ') || 'none') + '.');
    // systems and hosts for a set's "same system / same host" ignore rules are read by the window only
    if (rs.ignore.sameSystem || rs.ignore.sameHost) skipped.push('clash: the set\'s "same system" and "same host" ignore rules were not applied, so it may list more than the window.');
    const out = await runRuleSet(rs, { keysOf, prepare, clashes });
    for (const n of out.notes) if (n.startsWith('empty:')) skipped.push('clash: a pair of the set has an empty side (' + n.slice(6).replace('|', ' × ') + ').');
    raw = out.raw;
  } else {
    const keys = all(), { A, B, skip } = prepare(keys, keys, true);
    raw = clashes(A, B, { tolerance: 0.01, skip });
  }
  return raw.map((x) => {
    const kind = x.kind || (x.touch ? 'touch' : 'hard');
    const about = [x.a, x.b].map((k) => ({ kind: 'element', id: c.guidOf(k) || '#' + k, label: c.nameOf(k) }));
    const depth = kind === 'hard' ? ' (' + lenMark(x.depth * 1000, getDisplayUnits()) + ')' : kind === 'soft' ? ' (clearance, gap ' + lenMark(x.gap * 1000, getDisplayUnits()) + ')' : ' (touching)';
    return { code: 'clash.' + kind, severity: kind === 'hard' ? 'warning' : 'note', msg: { key: 'clash.row', vars: { a: about[0].label, b: about[1].label } }, text: t('clash.row', { a: about[0].label, b: about[1].label }) + depth, about, source: { name: 'bimcraft.clash' } };
  });
}

/** A finding in words, as design-checks-ui.js coreFinding words it (kept in step with it by tools/bimcraft-test/check-run-test.mjs). */
function words(f) {
  const vars = { ...f.vars }, u = getDisplayUnits();
  const figText = (g) => {
    const v = g.unit === 'count' ? String(Math.round(g.value)) : g.unit === 'mm' ? lenMark(g.value, u) : g.unit === 'm2' ? fmtAreaMm2(g.value * 1e6, u, true) : '1 : ' + Number(g.value.toFixed(1));
    return say('dc.fig.' + String(g.id).replace(/[A-Z]/g, (ch) => '_' + ch.toLowerCase())) + ': ' + v;
  };
  const b = f.basis || basisOf(f.kind, cleanLimits({}).from);
  let basis = b.kind === 'ours' ? t(b.yours ? 'dc.basis.yours' : 'dc.basis.ours') : say('dc.basis.m.' + b.method);
  let title, why;
  if (f.group === 'outsideshell') {
    title = say('dc.f.' + f.kind + '.title', vars); why = say('dc.f.' + f.kind + '.why', vars);
    if (f.kind !== 'shellnone') basis += ' ' + say('dc.basis.confirm');
  } else {
    if (f.group === 'living') {
      if (vars.leg) vars.leg = t('dc.leg.' + vars.leg);
      if (vars.missingKeys) vars.missing = vars.missingKeys.map((k) => t('dc.role.' + k)).join(', ');
      if (f.kind === 'crossed' && !vars.piece) vars.piece = t('dc.liv.apiece');
      if (f.kind === 'walkpiece' && !vars.piece) vars.piece = t('dc.liv.itspiece');
    }
    if (f.kind === 'roomsmall') { vars.min = roomAreaText(vars.min || 0, ['ftin', 'ft', 'in'].includes(u)); if (!vars.name) vars.name = t('dc.f.roomsmall.noname'); }
    if (f.group === 'doorclear') { vars.what = t('dc.thing.' + vars.what); vars.reach = lenMark(f.figures[0]?.value || 0, u); }
    if (f.group === 'ceilingterminals') { if (vars.side) vars.side = t('dc.ct.side.' + vars.side); if (f.figures[0]) vars.reach = lenMark(f.figures[0].value, u); }
    if (f.group === 'offdrawing') { if (vars.dist !== undefined) vars.dist = lenMark(vars.dist, u); if (f.out) vars.side = t('dc.gw.side.' + sideOf(f.out)); }
    if (f.group === 'bearing') {
      if (f.out) vars.side = t('dc.gw.side.' + (Math.abs(f.out[0]) >= Math.abs(f.out[1]) ? (f.out[0] > 0 ? 'right' : 'left') : (f.out[1] > 0 ? 'top' : 'bottom')));
      if (vars.seat !== undefined) vars.seat = lenMark(vars.seat, u);
      if (vars.need !== undefined) vars.need = lenMark(vars.need, u);
      if (vars.on) vars.on = t('dc.bearing.on.' + vars.on);
    }
    title = t('dc.f.' + f.kind + '.title', vars); why = t('dc.f.' + f.kind + '.why', vars);
  }
  return { id: f.id, level: f.level, title, why, figures: (f.figures || []).map(figText), guids: f.guids, basis: { text: basis } };
}

const fromDesign = (list, c, source) => {
  const guidName = new Map();
  for (const [id, g] of c.ix.values('guid')) guidName.set(g, c.nameOf(c.ix.keyBase + id));
  const level = new Map(list.map((f) => [f.id, f.level]));
  return designProblems(list, { t, label: (g) => guidName.get(g) || '' }).map((p) => ({
    code: p.code, severity: level.get(p.id) === 'act' ? 'warning' : 'note', msg: { key: p.code, vars: {} }, text: p.text, about: p.about, source: { name: source },
  }));
};

async function designFindings(s, c, checks) {
  const ed = await s.editor();
  const input = readDesignInput(ed, { t });
  input.covered = new Set();
  const out = {};
  if (checks.includes('design')) {
    const list = runDesignChecks(input, {}).findings.map(words);
    const table = fixtureTable(input.fixtureText), res = fixtureCompare(table.rows, fixtureCount(input.fixtures, {}), input.levels);
    for (const l of res.lines.filter((x) => x.diff < 0)) {
      list.push({ id: 'fixshort:' + l.line, level: 'act', title: t('dc.f.fixshort.title', { kind: t('dc.fix.kind.' + l.kind), level: l.level || t('dc.fix.all') }), why: t(l.noLevel ? 'dc.f.fixshort.nolevel' : 'dc.f.fixshort.why', { wanted: l.wanted, found: l.found, short: -l.diff, level: l.level }), figures: [], guids: l.guids, basis: { text: t('dc.fix.basis') } });
    }
    out.design = fromDesign(list, c, 'bimcraft.design');
  }
  if (checks.includes('living')) {
    const r = runLivingChecks({ rooms: input.rooms, pieces: input.pieces || [], marks: {} }, cleanLimits({}).values);
    out.living = fromDesign(r.findings.filter((f) => f.level !== 'ok').map(words), c, 'bimcraft.living');
  }
  return out;
}

/** MW.1790: what your sheets show against the model (sheet-content-check.js): a finding is a warning, "hidden" a note. */
async function sheetFindings(s) {
  return checkAll(readCheck(await s.editor())).map((f) => ({
    code: 'sheetcontent.' + f.rule, severity: f.level === 'note' ? 'note' : 'warning', msg: { key: f.key, vars: f.params }, text: t('shs.check.onsheet', { sheet: f.number, text: t(f.key, f.params) }),
    about: f.about.map((g) => ({ kind: 'element', id: g, label: f.params.name || g })), source: { name: 'bimcraft.sheetcontent' },
  }));
}

/** An IDS (text) checked against the open file; a text that is not an IDS throws the reader's own error. */
function idsFindings(s, text, severity) {
  if (!(severity in RANK)) throw new CheckUsage('--ids-severity takes error, warning or note.');
  const ids = readIds(String(text));
  return idsProblems(checkIds(ids, s.f, { keepPassed: true }), { t, severity });
}

export async function runBuildingChecks(s, { checks, rules, ids, idsSeverity = 'error', clashSet = '', stage = '', manifold = null } = {}) {
  const list = checks === undefined ? parseChecks(ids ? 'model,audit,ids' : undefined, { ids: !!ids, clashSet: !!clashSet }) : parseChecks(Array.isArray(checks) ? checks.join(',') : checks, { ids: !!ids, clashSet: !!clashSet });
  const skipped = [], found = {};
  const c = await openContext(s, manifold);
  if (!s.ifc.booleans) skipped.push('solids: the solid library was not loaded, so openings and clipped solids are not cut and clash and design results can differ from the window.');
  if (list.includes('model')) found.model = modelFindings(c, rules);
  if (list.includes('audit')) found.audit = await auditFindings(s, c, stage);
  if (list.includes('clash')) found.clash = await clashFindings(s, c, clashSet, skipped);
  if (list.includes('design') || list.includes('living')) Object.assign(found, await designFindings(s, c, list));
  if (list.includes('design')) skipped.push('design: the built-in starting figures were used (limits typed in the window stay there); ground along outside walls and add-on checks are not run.');
  if (list.includes('sheets')) found.sheets = await sheetFindings(s);   // MW.1790
  if (list.includes('ids')) { if (ids) found.ids = idsFindings(s, ids, idsSeverity); else skipped.push('ids: not run (no IDS file was given).'); }
  const findings = list.flatMap((check) => (found[check] || []).map((p) => ({ check, code: p.code, severity: p.severity in RANK ? p.severity : 'note', msg: p.msg, text: p.text, about: p.about || [], source: p.source })));
  return { checks: list, findings, skipped };
}

const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
export const summaryLine = (n, failOn = 'error') => plural(n.error, 'error') + ', ' + plural(n.warning, 'warning') + ', ' + plural(n.note, 'note') + (failOn === 'never' ? '; never failing' : '; failing on ' + failOn);
// words from a model may hold control characters: they never reach a terminal
const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ');

export function reportText({ checks, findings, skipped }, { failOn = 'error' } = {}) {
  const out = [];
  for (const check of checks) {
    const mine = findings.filter((f) => f.check === check), n = totals(mine);
    out.push(check + ': ' + plural(n.error, 'error') + ', ' + plural(n.warning, 'warning') + ', ' + plural(n.note, 'note'));
    const sorted = [...mine].sort((a, b) => RANK[a.severity] - RANK[b.severity]), likely = (f) => String(f.code).startsWith('audit.likely');
    for (const f of sorted.filter((x) => !likely(x))) out.push('  ' + f.severity + ': ' + clean(f.text));
    // MW.1781: the audit's Likely mistakes under their own heading
    if (sorted.some(likely)) { out.push('  ' + t('audit.set.likely') + ':'); for (const f of sorted.filter(likely)) out.push('    ' + f.severity + ': ' + clean(f.text)); }
  }
  for (const line of skipped) out.push('skipped, ' + clean(line));
  out.push(summaryLine(totals(findings), failOn));
  return out.join('\n');
}

export function reportJson({ checks, findings, skipped }, { failOn = 'error' } = {}) {
  return { ok: failCode(findings, failOn) === 0, failOn, checks, totals: totals(findings), skipped, findings };
}
