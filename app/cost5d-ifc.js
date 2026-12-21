/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cost5d-ifc.js — the 5D cost plan and the 4D schedule as IFC entities (MW.258). DOM-free. IFC4 and IFC4X3 files (IFC4.3 is also reached by converting
 * the finished IFC4 bytes, ifc-schema-pick.js); an IFC2X3 file is refused.
 *
 * Written (every attribute in the schema's own order):
 *   IfcCostSchedule (BUDGET) ── IfcRelAssignsToControl ─→ one IfcCostItem per priced line
 *     a price-table line: IfcCostValue = unit price, CostQuantities = the quantity in SI units (value × quantity = the line's amount),
 *                         IfcRelAssignsToControl (item → its elements); MW.1028: one IfcConstructionMaterialResource (material rate × (1 + waste)) and one
 *                         IfcLaborResource (labor rate), each above 0, each with its own IfcCostValue and IfcQuantity of the item's kind, tied to the item by an
 *                         IfcRelAssignsToControl of its own (ObjectType 'CadCraft 5D', Identification = the price id); an item with no quantity has none
 *     a time line:        IfcCostValue = the amount, Components rate × duration (MULTIPLY), IfcRelAssignsToControl (item → its tasks, its stage or
 *                         package summary task, or the work schedule when it runs over the whole schedule)
 *   IfcWorkSchedule ── IfcRelAssignsToControl ─→ IfcTask (stages and packages are summary tasks, IfcRelNests), IfcTaskTime start / finish,
 *     IfcRelAssignsToProcess (task → its elements). Both schedules are declared on the project (IfcRelDeclares).
 * Our own two schedules carry ObjectType 'CadCraft 5D' and are replaced when written again; other programs' schedules are left alone, and a file that has
 * ours is read from ours only.
 *
 *   writePlanIfc(w, { res, rows, matched, fixed, items, keyBase, currency, now }) → { costItems, tasks }   inside a journaled writer
 *   exportPlanBytes(ed, opts) → { bytes, costItems, tasks }   a COPY of the model with the plan, the price table and the time lines; the open model is put back
 *   readPlanIfc(api, mid) → { hasSchedule, tasks, items: [{ id, name, amount, guids }], time: [time lines], currency, skipped }
 *   costPlan(w) → readCostSettings(w) + { time, fixed }: a file without a price table gives its cost items as fixed amounts, and its time lines
 */
import { ids, val, deleteLine } from './ifc-util.js';
import { ModelWriter } from './model-write.js';
import { undoJournal } from './ifc-place.js';
import { parseDay, dayText } from './ifc-4d.js';
import { UNITS, PSET, FORMAT, TIME_UNITS, versionsJson, readCostSettings, cleanTimeLine, cleanCurrency } from './cost5d.js';

export const MARK = 'CadCraft 5D';
const TIME_MARK = 'CadCraft time line';   // i18n-ignore: a marker written into the IFC file
const QTY = { volume: ['IFCQUANTITYVOLUME', 'VOLUMEUNIT', null, 'CUBIC_METRE'], area: ['IFCQUANTITYAREA', 'AREAUNIT', null, 'SQUARE_METRE'], length: ['IFCQUANTITYLENGTH', 'LENGTHUNIT', null, 'METRE'], mass: ['IFCQUANTITYWEIGHT', 'MASSUNIT', 'KILO', 'GRAM'], count: ['IFCQUANTITYCOUNT'] };   // i18n-ignore: IFC entity and enumeration names
const RESOURCES = ['IFCCONSTRUCTIONMATERIALRESOURCE', 'IFCLABORRESOURCE'];   // i18n-ignore: IFC entity names
const VALUE_ATTRS = ['LengthValue', 'AreaValue', 'VolumeValue', 'WeightValue', 'CountValue', 'TimeValue', 'NumberValue'];

const all = (api, mid, name) => { try { return ids(api, mid, name); } catch { return []; } };
const line = (api, mid, id) => (id ? api.GetLine(mid, id, false) : null);
const refs = (list) => (list || []).map((h) => h?.value).filter((v) => typeof v === 'number');
const text = (v) => String(val(v) ?? '');

/** relating id → related ids, for one kind of relationship. */
function relMap(api, mid, cls, relating, related = 'RelatedObjects') {
  const m = new Map(), rels = new Map();
  for (const id of all(api, mid, cls)) {
    const r = line(api, mid, id), k = r?.[relating]?.value;
    if (typeof k !== 'number') continue;
    m.set(k, [...(m.get(k) || []), ...refs(r[related])]);
    rels.set(k, [...(rels.get(k) || []), id]);
  }
  return { of: (k) => m.get(k) || [], rels: (k) => rels.get(k) || [] };
}

// ------------------------------------------------------------------------------------------------ writing
/** Take out the two schedules this program wrote before, with their items, tasks and relations. */
function dropOurs(w) {
  const { api, mid } = w;
  const mine = (cls) => all(api, mid, cls).filter((id) => text(line(api, mid, id)?.ObjectType) === MARK);
  const cs = mine('IFCCOSTSCHEDULE'), ws = mine('IFCWORKSCHEDULE');
  const gone = new Set();
  const dropValue = (id) => { const v = line(api, mid, id); for (const c of refs(v?.Components)) dropValue(c); gone.add(id); };
  // MW.1028: our resources (ObjectType MARK) with their costs and quantities, and the relations that tie them to an item
  const res = new Set();
  for (const cls of RESOURCES) for (const id of mine(cls)) { const l = line(api, mid, id); res.add(id); gone.add(id); refs(l.BaseCosts).forEach(dropValue); if (l.BaseQuantity?.value) gone.add(l.BaseQuantity.value); }
  if (res.size) for (const id of all(api, mid, 'IFCRELASSIGNSTOCONTROL')) { const r = line(api, mid, id), rel = refs(r?.RelatedObjects); if (rel.length && rel.every((x) => res.has(x))) gone.add(id); else if (rel.some((x) => res.has(x))) { const t = w.touch(id); t.RelatedObjects = (r.RelatedObjects || []).filter((h) => !res.has(h.value)); w.write(t); } }
  if (!cs.length && !ws.length) { for (const id of gone) { w.touch(id); deleteLine(api, mid, id); } return; }
  const control = relMap(api, mid, 'IFCRELASSIGNSTOCONTROL', 'RelatingControl'), nests = relMap(api, mid, 'IFCRELNESTS', 'RelatingObject'), process = relMap(api, mid, 'IFCRELASSIGNSTOPROCESS', 'RelatingProcess');
  const itemSet = new Set(all(api, mid, 'IFCCOSTITEM')), taskSet = new Set(all(api, mid, 'IFCTASK'));
  const walk = (id, set, then) => { if (!set.has(id) || gone.has(id)) return; for (const c of nests.of(id)) walk(c, set, then); for (const r of nests.rels(id)) gone.add(r); then(id); gone.add(id); };
  for (const s of cs) for (const id of control.of(s)) walk(id, itemSet, (i) => { const l = line(api, mid, i); refs(l.CostValues).forEach(dropValue); refs(l.CostQuantities).forEach((q) => gone.add(q)); for (const r of control.rels(i)) gone.add(r); });
  for (const s of ws) for (const id of control.of(s)) walk(id, taskSet, (i) => { const l = line(api, mid, i); if (l.TaskTime?.value) gone.add(l.TaskTime.value); for (const r of process.rels(i)) gone.add(r); });
  for (const s of [...cs, ...ws]) { for (const r of control.rels(s)) gone.add(r); gone.add(s); }
  for (const id of all(api, mid, 'IFCRELDECLARES')) {
    const r = line(api, mid, id), rest = (r.RelatedDefinitions || []).filter((h) => !gone.has(h.value));
    if (rest.length === (r.RelatedDefinitions || []).length) continue;
    if (!rest.length) { gone.add(id); continue; }
    const t = w.touch(id); t.RelatedDefinitions = rest; w.write(t);
  }
  for (const id of gone) { w.touch(id); deleteLine(api, mid, id); }
}

export function writePlanIfc(w, { res, rows = [], matched = [], fixed = [], items = [], keyBase = 0, currency = '', now = new Date() }) {
  if (!w.v4) throw Object.assign(new Error('cost5d.err.ifc2x3'), { key: 'cost5d.err.ifc2x3' });
  dropOurs(w);
  const H = (id) => w.H(id), label = (s) => w.L(s), identifier = (s) => (s ? w.T('IFCIDENTIFIER', String(s).slice(0, 255)) : null);
  const stamp = w.T('IFCDATETIME', now.toISOString().slice(0, 19));
  const root = (name, description = null, objectType = null) => [w.guid(), w.ownerHistory(), label(name), w.X(description), label(objectType)];
  const rel = () => [w.guid(), w.ownerHistory(), null, null];   // a relationship has no ObjectType
  const control = (relating, list) => { if (list.length) w.make('IFCRELASSIGNSTOCONTROL', ...rel(), list.map(H), null, H(relating)); };
  const elements = new Set(items.map((it) => it.id));
  const proj = all(w.api, w.mid, 'IFCPROJECT')[0];

  // the work schedule and its tasks
  const first = matched.reduce((m, t) => Math.min(m, t.start), Infinity), last = matched.reduce((m, t) => Math.max(m, t.finish), -Infinity);
  let workSchedule = null, n = 0;
  const taskIds = new Map(), stageIds = new Map(), packageIds = [], children = new Map(), top = [];
  if (matched.length) {
    workSchedule = w.make('IFCWORKSCHEDULE', ...root('Schedule', null, MARK), null, stamp, null, null, null, null, w.T('IFCDATETIME', dayText(first) + 'T00:00:00'), w.T('IFCDATETIME', dayText(last) + 'T00:00:00'), w.E('PLANNED'));   // i18n-ignore: the name written into the file
    const task = (name, objectType, time, parent) => {
      const id = w.make('IFCTASK', ...root(name, null, objectType), identifier(String(++n)), null, null, null, false, null, time ? H(time) : null, w.E('CONSTRUCTION'));
      if (parent) children.set(parent, [...(children.get(parent) || []), id]); else top.push(id);
      return id;
    };
    const stageOf = (name) => { if (!stageIds.has(name)) stageIds.set(name, task(name, 'Stage', null, null)); return stageIds.get(name); };   // i18n-ignore: a marker in the file
    const packageOf = (stage, name) => {
      let p = packageIds.find((x) => x.stage === stage && x.name === name);
      if (!p) packageIds.push(p = { stage, name, id: task(name, 'Package', null, stage ? stageOf(stage) : null) });   // i18n-ignore: a marker in the file
      return p.id;
    };
    for (const t of matched) {
      const parent = t.package ? packageOf(t.stage || '', t.package) : t.stage ? stageOf(t.stage) : null;
      const time = w.make('IFCTASKTIME', null, null, null, w.E('ELAPSEDTIME'), w.T('IFCDURATION', 'P' + (t.finish - t.start + 1) + 'D'), w.T('IFCDATETIME', dayText(t.start) + 'T00:00:00'), w.T('IFCDATETIME', dayText(t.finish) + 'T23:59:59'), null, null, null, null, null, null, null, null, null, null, null, null, null);
      const id = task(t.name, null, time, parent);
      taskIds.set(t.name, id);
      const els = (t.keys || []).map((k) => k - keyBase).filter((e) => elements.has(e) || line(w.api, w.mid, e));
      if (els.length) w.make('IFCRELASSIGNSTOPROCESS', ...rel(), els.map(H), null, H(id), null);
    }
    for (const [parent, list] of children) w.make('IFCRELNESTS', ...rel(), H(parent), list.map(H));
    control(workSchedule, top);
  }

  // the cost schedule and its items
  const units = new Map();
  const unitFor = (kind) => {
    const [, type, prefix, name] = QTY[kind];
    if (!type) return null;
    if (!units.has(kind)) units.set(kind, w.make('IFCSIUNIT', { type: w.W.UNKNOWN, value: null, derived: true }, w.E(type), prefix ? w.E(prefix) : null, w.E(name)));
    return H(units.get(kind));
  };
  const value = (name, applied, { category = null, measure = 'IFCMONETARYMEASURE', operator = null, components = null } = {}) =>
    w.make('IFCCOSTVALUE', label(name), null, applied === null ? null : w.T(measure, applied), null, null, null, label(category), null, operator ? w.E(operator) : null, components ? components.map(H) : null);
  const costItems = [];
  const item = (name, description, objectType, code, values, quantities, related) => {
    const id = w.make('IFCCOSTITEM', ...root(name, description, objectType), identifier(code), null, values.map(H), quantities?.length ? quantities.map(H) : null);
    costItems.push(id);
    control(id, related);
    return id;
  };
  if (rows.length) {
    const byPrice = new Map();
    for (const l of res.lines) { const g = byPrice.get(l.price) || { cents: 0, qty: 0, els: new Set() }; g.cents += Math.round(l.cost * 100); g.qty += l.qty; g.els.add(l.id); byPrice.set(l.price, g); }
    for (const [code, g] of byPrice) {
      const row = rows.find((r) => r.id === code), [kind, k] = UNITS[row.unit];
      const q = g.qty * k, amount = g.cents / 100;
      const whole = kind !== 'count' || Number.isInteger(q);
      let quantities = null;
      if (q > 0 && whole) quantities = [w.make(QTY[kind][0], w.T('IFCLABEL', 'Quantity'), null, unitFor(kind), q, null)];   // i18n-ignore: the quantity's name in the file
      const itemId = item(row.match.join(', '), row.note || null, null, code, [value(quantities ? 'Unit price' : 'Amount', quantities ? amount / q : amount)], quantities, [...g.els]);   // i18n-ignore: names in the file
      if (quantities) {   // MW.1028: the material and the labor of the item, each with its rate per unit and the same quantity
        const made = [];
        const resource = (cls, word, rate) => {
          if (!(rate > 0)) return;
          const cost = value('Unit price', Math.round(rate * 1e6) / 1e6), qty = w.make(QTY[kind][0], w.T('IFCLABEL', 'Quantity'), null, unitFor(kind), q, null);   // i18n-ignore: names in the file
          made.push(w.make(cls, ...root(row.match.join(', ') + ' ' + word, null, MARK), identifier(code), null, null, [H(cost)], H(qty), null));
        };
        resource('IFCCONSTRUCTIONMATERIALRESOURCE', 'material', row.mat * (1 + (row.waste || 0)));   // i18n-ignore: words written into the file
        resource('IFCLABORRESOURCE', 'labor', row.lab);   // i18n-ignore: words written into the file
        control(itemId, made);
      }
    }
  } else {
    const byGuid = new Map(items.map((it) => [it.guid, it.id]));
    for (const f of fixed) item(f.name, null, null, f.id, [value('Amount', f.amount)], null, (f.guids || []).map((g) => byGuid.get(g)).filter(Boolean));   // i18n-ignore: a name in the file
  }
  for (const l of res.timeLines || []) {
    if (l.start === null) continue;   // none of its tasks is in the schedule: nothing was priced
    const related = l.tasks?.length ? l.tasks.map((x) => taskIds.get(x)).filter(Boolean)
      : l.package ? packageIds.filter((p) => p.name === l.package && (!l.stage || p.stage === l.stage)).map((p) => p.id)
        : l.stage ? [stageIds.get(l.stage)].filter(Boolean) : [workSchedule].filter(Boolean);
    const parts = [value(l.per, l.rate, { category: 'Rate' }), value('Duration', l.duration, { category: 'Duration', measure: 'IFCNUMERICMEASURE' })];   // i18n-ignore: names in the file
    item(l.name, l.note || null, TIME_MARK, l.id, [value('Amount', l.cost, { category: 'Time', operator: 'MULTIPLY', components: parts })], null, related);   // i18n-ignore: names in the file
  }
  const schedules = workSchedule ? [workSchedule] : [];
  if (costItems.length) {
    const cs = w.make('IFCCOSTSCHEDULE', ...root('Cost plan', null, MARK), null, w.E('BUDGET'), null, null, stamp);   // i18n-ignore: the name written into the file
    control(cs, costItems);
    schedules.push(cs);
  }
  if (proj && schedules.length) w.make('IFCRELDECLARES', ...rel(), H(proj), schedules.map(H));
  // the currency of the amounts, in the project's units, when the file names none
  const code = cleanCurrency(currency), ua = proj ? line(w.api, w.mid, proj)?.UnitsInContext?.value : null;
  if (code && ua && costItems.length && !all(w.api, w.mid, 'IFCMONETARYUNIT').length) {
    const unit = w.make('IFCMONETARYUNIT', w.T('IFCLABEL', code));
    const u = w.touch(ua); u.Units = [...(u.Units || []), H(unit)]; w.write(u);
  }
  return { costItems: costItems.length, tasks: taskIds.size };
}

export function exportPlanBytes(ed, { res, rows = [], time = [], matched = [], fixed = [], items = [], keyBase = 0, currency = '', profile = 'even', now }) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid);
  w.begin();
  try {
    const counts = writePlanIfc(w, { res, rows, matched, fixed, items, keyBase, currency, now });
    const proj = all(w.api, w.mid, 'IFCPROJECT')[0];
    if (proj) {
      const out = [['TimeLines', 'IFCTEXT', JSON.stringify(time)], ['Profile', 'IFCLABEL', profile]];
      if (rows.length) out.push(['Table', 'IFCTEXT', JSON.stringify({ format: FORMAT, version: 1, rows })]);
      if (cleanCurrency(currency)) out.push(['Currency', 'IFCLABEL', cleanCurrency(currency)]);
      if (w.readPset(proj, PSET)?.Versions) out.push(['Versions', 'IFCTEXT', versionsJson([], '')]);   // MW.561: saved versions stay in the model file; the cost-plan copy carries the present plan only
      w.upsertPset(proj, PSET, out);
    }
    return { bytes: ed.save(), ...counts };
  } finally {
    const journal = w.journal; w.journal = null;
    undoJournal(ed.api, ed.mid, journal);
    ed.reindex?.();
  }
}

// ------------------------------------------------------------------------------------------------ reading
export function readPlanIfc(api, mid) {
  const out = { hasSchedule: false, tasks: [], items: [], time: [], currency: '', skipped: 0 };
  // a file can hold another program's schedules beside ours: ours are read alone then, so no task or amount is counted twice
  const pick = (list) => { const mine = list.filter((id) => text(line(api, mid, id)?.ObjectType) === MARK); return mine.length ? mine : list; };
  const ws = pick(all(api, mid, 'IFCWORKSCHEDULE')), cs = pick(all(api, mid, 'IFCCOSTSCHEDULE'));
  if (!ws.length && !cs.length) return out;
  const control = relMap(api, mid, 'IFCRELASSIGNSTOCONTROL', 'RelatingControl'), nests = relMap(api, mid, 'IFCRELNESTS', 'RelatingObject'), process = relMap(api, mid, 'IFCRELASSIGNSTOPROCESS', 'RelatingProcess');
  const taskSet = new Set(all(api, mid, 'IFCTASK')), itemSet = new Set(all(api, mid, 'IFCCOSTITEM'));
  const matSet = new Set(all(api, mid, 'IFCCONSTRUCTIONMATERIALRESOURCE')), labSet = new Set(all(api, mid, 'IFCLABORRESOURCE'));
  let resSet = new Set([...matSet, ...labSet]);
  try { resSet = new Set([...resSet, ...ids(api, mid, 'IFCRESOURCE', true)]); } catch { /* the two kinds are enough */ }
  // "this task makes that product": the other way programs tie a task to elements
  const outputs = new Map();
  for (const id of all(api, mid, 'IFCRELASSIGNSTOPRODUCT')) {
    const r = line(api, mid, id), product = r?.RelatingProduct?.value;
    for (const t of refs(r?.RelatedObjects)) if (taskSet.has(t) && product) outputs.set(t, [...(outputs.get(t) || []), product]);
  }
  const guid = (id) => text(line(api, mid, id)?.GlobalId);
  const names = new Map(), summaries = new Map(), seen = new Set(), used = new Set();
  const day = (v) => parseDay(text(v).slice(0, 10));
  const walkTask = (id, stage, pkg, depth) => {
    if (!taskSet.has(id) || seen.has(id) || depth > 12) return;
    seen.add(id);
    const l = line(api, mid, id), name = text(l.Name).trim().slice(0, 190) || '#' + id, kids = nests.of(id).filter((k) => taskSet.has(k));
    const tt = line(api, mid, l.TaskTime?.value), start = tt ? day(tt.ScheduleStart) : null, finish = tt ? day(tt.ScheduleFinish) : null;
    const els = [...process.of(id), ...(outputs.get(id) || [])].map(guid).filter(Boolean);
    if (start !== null && finish !== null && finish >= start && (!kids.length || els.length)) {
      let unique = name, i = 2;
      while (used.has(unique)) unique = name + ' (' + i++ + ')';
      used.add(unique); names.set(id, unique);
      out.tasks.push({ name: unique, start, finish, stage, package: pkg, rows: [...new Set(els)].map((g) => ({ field: 'GlobalId', value: g, line: 0 })) });
    } else if (!kids.length && !els.length && !['Stage', 'Package'].includes(text(l.ObjectType))) out.skipped++;
    if (!kids.length) return;
    const kind = text(l.ObjectType) === 'Package' || (text(l.ObjectType) !== 'Stage' && depth > 0) ? 'package' : 'stage';   // i18n-ignore: markers in the file
    summaries.set(id, kind === 'stage' ? { stage: name } : { package: name, ...(stage ? { stage } : {}) });
    for (const k of kids) walkTask(k, kind === 'stage' ? name : stage, kind === 'package' ? name : pkg, depth + 1);
  };
  for (const s of ws) for (const id of control.of(s)) walkTask(id, '', '', 0);
  out.tasks.sort((a, b) => a.start - b.start || a.finish - b.finish || a.name.localeCompare(b.name));
  out.hasSchedule = out.tasks.length > 0;

  const amountOf = (id, depth = 0) => {
    const v = line(api, mid, id);
    if (!v || depth > 8) return null;
    const a = val(v.AppliedValue);
    if (typeof a === 'number') return a;
    const parts = refs(v.Components).map((c) => amountOf(c, depth + 1));
    if (!parts.length || parts.some((p) => p === null)) return null;
    const op = text(v.ArithmeticOperator);
    return parts.reduce((s, p) => (op === 'MULTIPLY' ? s * p : op === 'SUBTRACT' ? s - p : op === 'DIVIDE' ? s / p : s + p));
  };
  const ids_ = new Set();
  const idFor = (code) => {
    const base = /^[a-z0-9][a-z0-9._-]{0,60}$/.test(code.toLowerCase()) ? code.toLowerCase() : 'ifc';
    let id = base, i = 2;
    while (ids_.has(id)) id = base + '-' + i++;
    ids_.add(id);
    return id;
  };
  const itemSeen = new Set();
  const walkItem = (id, depth) => {
    if (!itemSet.has(id) || itemSeen.has(id) || depth > 12) return;
    itemSeen.add(id);
    const kids = nests.of(id).filter((k) => itemSet.has(k));
    if (kids.length) { for (const k of kids) walkItem(k, depth + 1); return; }   // a heading: its parts carry the amounts
    const l = line(api, mid, id), name = text(l.Name).trim().slice(0, 200) || text(l.Identification) || '#' + id, related = control.of(id);
    const values = refs(l.CostValues);
    if (text(l.ObjectType) === TIME_MARK && values.length === 1) {
      const parts = refs(line(api, mid, values[0])?.Components).map((c) => line(api, mid, c));
      const rate = parts.find((p) => text(p?.Category) === 'Rate'), per = text(rate?.Name);
      if (rate && TIME_UNITS.includes(per)) {
        const scope = {};
        if (!related.some((r) => ws.includes(r))) {
          const pick = related.map((r) => summaries.get(r)).filter(Boolean)[0];
          if (pick) Object.assign(scope, pick); else scope.tasks = related.map((r) => names.get(r)).filter(Boolean);
        }
        const c = cleanTimeLine({ id: idFor(text(l.Identification)), name, rate: val(rate.AppliedValue), per, note: text(l.Description), source: 'IFC', ...scope });
        if (c.row) { out.time.push(c.row); return; }
      }
    }
    const unit = values.map((v) => amountOf(v));
    if (!unit.length || unit.some((x) => x === null)) { out.skipped++; return; }
    let amount = unit.reduce((s, x) => s + x, 0);
    const q = refs(l.CostQuantities).map((i) => { const x = line(api, mid, i); const k = VALUE_ATTRS.find((a) => x?.[a] !== undefined && x[a] !== null); return k ? Number(val(x[k])) : NaN; });
    if (q.length) amount *= q.reduce((s, x) => s + x, 0);   // with quantities the value is a unit value
    if (!(amount >= 0 && amount <= 1e12)) { out.skipped++; return; }
    const item = { id: idFor(text(l.Identification)), name, amount: Math.round(amount * 100) / 100, guids: related.filter((r) => !taskSet.has(r) && !resSet.has(r)).map(guid).filter(Boolean) };
    const resources = related.filter((r) => matSet.has(r) || labSet.has(r)).map((r) => {
      const x = line(api, mid, r), rate = refs(x.BaseCosts).map((v) => amountOf(v))[0], bq = line(api, mid, x.BaseQuantity?.value), k = bq ? VALUE_ATTRS.find((a) => bq[a] !== undefined && bq[a] !== null) : null;
      return { kind: matSet.has(r) ? 'material' : 'labor', rate: typeof rate === 'number' ? rate : 0, qty: k ? Number(val(bq[k])) : 0 };   // i18n-ignore: kinds
    });
    if (resources.length) item.resources = resources;
    out.items.push(item);
  };
  for (const s of cs) for (const id of control.of(s)) walkItem(id, 0);
  const money = all(api, mid, 'IFCMONETARYUNIT')[0];
  out.currency = money ? cleanCurrency(text(line(api, mid, money)?.Currency)) : '';
  return out;
}

export function costPlan(w) {
  const s = readCostSettings(w);
  if (s.rows.length && s.hasTime) return { ...s, fixed: [] };
  const f = readPlanIfc(w.api, w.mid);
  const currency = s.currency || (s.rows.length ? '' : f.currency);
  return { ...s, currency, shownIn: currency || s.shownIn, currencyDefaulted: !currency, time: s.hasTime ? s.time : f.time, fixed: s.rows.length ? [] : f.items };
}
