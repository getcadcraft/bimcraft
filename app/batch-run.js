/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: everything here is read by the assistant program or the command line, not shown to the person (AGENTS-SPEC §5). */
/**
 * batch-run.js: what the two ifc_batch tools share (the window's, agents.js; the one without a window, tools/cli/headless/bim-more.mjs).
 *
 *   resolveRefs(value, results)    "$1.walls.0" / "@1.walls.0" → what step 1 returned
 *   dryRunBatch(ed, opts)          a dry run (MW.681): the steps run on a COPY of the model (the saved bytes, opened again),
 *                                  the copy is compared with how it started and thrown away. The open model, its undo and redo
 *                                  lists and the view are never touched.
 *                                  inspect = { before(api, mid), after(api, mid, diff) } reads the copy while it is open (MW.768).
 *     opts = { steps, tools: Map(name → edit tool) built on copyEnv, makeTools(copyEnv) instead of tools,
 *              groupOf(name) → 'save' | 'export' | 'read' | 'edit' | null, check(schema, args, where) → problems, env, limit }
 *   snapshotElements(api, mid)     Map GlobalId → { id, kind, name, sig, deps() }: every product (not openings and ports), group and the
 *                                  project, each with a signature of its values (geometry, placement, properties, type, material, host)
 *   diffElements(before, after, touched)  → { made, changed, removed, remade }; touched[i] = the line ids step i + 1 wrote
 */
import { checkBuild, newErrors } from './build-errors.js';   // MW.1628
import { IfcEditor } from './ifc-edit.js';
import { ids } from './ifc-util.js';
import { COUNTER_PSET, NUMBER_PSET } from './element-numbers.js';
import { JOURNAL_PSET } from './step-journal.js';

export const LIST_LIMIT = 100;
const FAMILY_OBJECT_TYPE = 'Family';   // family-model.js
// written by the tools themselves (element numbers and the next one, the materials a first wall brings, the "not checked yet" mark): not a change to report
const BOOKKEEPING = [COUNTER_PSET, NUMBER_PSET, 'CadCraft_MaterialLibrary', 'CadCraft_Verification', JOURNAL_PSET];

/** IFC string escapes (\X2\…\X0\, \X\hh, \S\c) → text. */
const decode = (s) => (!s.includes('\\') ? s : s
  .replace(/\\X2\\([0-9A-F]+)\\X0\\/gi, (_, h) => h.match(/.{4}/g).map((c) => String.fromCharCode(parseInt(c, 16))).join(''))
  .replace(/\\X\\([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/\\S\\(.)/g, (_, c) => String.fromCharCode(c.charCodeAt(0) + 128)));

const REF = /^[$@](\d+)\.([A-Za-z0-9_.]+)$/;   // "$1.walls.0" or "@1.walls.0" (a harness that fills "$name" itself can use the @ form)
export function resolveRefs(v, results) {
  if (typeof v === 'string') {
    const m = REF.exec(v);
    if (!m) return v;
    const n = +m[1];
    if (n < 1 || n > results.length) throw new Error('"' + v + '" points at step ' + n + ', which has not run yet (steps count from 1, and a step can use only an earlier one).');
    let cur = results[n - 1];
    for (const k of m[2].split('.')) { cur = cur == null ? undefined : cur[k]; }
    if (cur === undefined) throw new Error('"' + v + '": step ' + n + ' returned nothing at ' + m[2] + '.');
    return cur;
  }
  if (Array.isArray(v)) return v.map((x) => resolveRefs(x, results));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolveRefs(x, results)]));
  return v;
}

// ---- what is in the model ----

const PARTS = /^Ifc(Opening|DistributionPort$)/i;   // parts of their host: the host is listed
const isHandle = (v) => v && typeof v === 'object' && v.type === 5 && typeof v.value === 'number';
const textOf = (v) => (v && typeof v === 'object' ? v.value : v);

function hash(s) {   // two FNV-1a passes: short, and equal text gives equal signatures
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b); }
  return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36) + '.' + s.length;
}

/** Every list of ids named by one attribute of a relationship. */
const many = (v) => (Array.isArray(v) ? v : v ? [v] : []).filter(isHandle).map((h) => h.value);

export function snapshotElements(api, mid) {
  const line = (id) => { try { return api.GetLine(mid, id, false); } catch { return null; } };
  const memo = new Map();   // id → [signature, ids it was made from]

  const ser = (v, from) => {
    if (v === null || v === undefined) return '~';
    if (Array.isArray(v)) return '[' + v.map((x) => ser(x, from)).join(',') + ']';
    if (isHandle(v)) return ref(v.value, from);
    if (typeof v === 'number') return String(Math.round(v * 1e6) / 1e6);
    if (typeof v === 'object') return '{' + String(v.name || v.type || '') + ':' + ser(v.value, from) + '}';
    return JSON.stringify(v);
  };
  /** A line's own values. GlobalId and OwnerHistory are left out: a copy of a property set with the same values reads the same. */
  const own = (id) => {
    let hit = memo.get(id);
    if (hit) return hit;
    memo.set(id, ['cycle', []]);
    const l = line(id), from = [id];
    let s = 'x';
    if (l) {
      s = String(api.GetLineType(mid, id));
      for (const k of Object.keys(l)) {
        if (k === 'expressID' || k === 'type' || k === 'GlobalId' || k === 'OwnerHistory') continue;
        s += ';' + k + '=' + ser(l[k], from);
      }
    }
    hit = [hash(s), from];
    memo.set(id, hit);
    return hit;
  };
  /** A reference: another object is named by its GlobalId, anything else by its values. */
  const ref = (id, from) => {
    const l = line(id);
    if (!l) return 'x';
    if (l.GlobalId !== undefined) return 'G' + textOf(l.GlobalId);
    const [sig, deps] = own(id);
    from.push(...deps);
    return sig;
  };

  // what the relationships say about each object
  const about = new Map();   // object id → [[text, ids]]
  const add = (id, text, deps) => { let a = about.get(id); if (!a) about.set(id, a = []); a.push([text, deps]); };
  const guidOf = (id) => String(textOf(line(id)?.GlobalId) ?? '');
  const deep = (id) => { const [sig, deps] = own(id); return [sig, deps]; };
  const typed = [];   // [object, type, rel]: the type's own relationships must be known first
  for (const rid of ids(api, mid, 'IFCRELATIONSHIP', true)) {
    const r = line(rid);
    if (!r) continue;
    if (r.RelatingPropertyDefinition !== undefined) {
      for (const pid of many(r.RelatingPropertyDefinition)) { if (BOOKKEEPING.includes(textOf(line(pid)?.Name))) continue; const [sig, deps] = deep(pid); for (const o of many(r.RelatedObjects)) add(o, 'P' + sig, [rid, ...deps]); }
    } else if (r.RelatingType !== undefined) {
      for (const o of many(r.RelatedObjects)) for (const t of many(r.RelatingType)) typed.push([o, t, rid]);
    } else if (r.RelatingMaterial !== undefined || r.RelatingClassification !== undefined || r.RelatingDocument !== undefined) {
      for (const m of many(r.RelatingMaterial ?? r.RelatingClassification ?? r.RelatingDocument)) { const [sig, deps] = deep(m); for (const o of many(r.RelatedObjects)) add(o, 'A' + sig, [rid, ...deps]); }
    } else if (r.RelatingStructure !== undefined && r.RelatedElements !== undefined) {
      for (const o of many(r.RelatedElements)) add(o, 'C' + guidOf(many(r.RelatingStructure)[0]), [rid]);
    } else if (r.RelatedOpeningElement !== undefined) {
      for (const o of many(r.RelatingBuildingElement)) for (const p of many(r.RelatedOpeningElement)) { const [sig, deps] = deep(p); add(o, 'V' + sig, [rid, ...deps]); }
    } else if (r.RelatingOpeningElement !== undefined) {
      for (const o of many(r.RelatedBuildingElement)) for (const p of many(r.RelatingOpeningElement)) { const [sig, deps] = deep(p); add(o, 'F' + sig, [rid, ...deps]); }
    } else if (r.RelatingGroup !== undefined) {
      for (const g of many(r.RelatingGroup)) for (const o of many(r.RelatedObjects)) { add(o, 'M' + guidOf(g), [rid]); add(g, 'm' + guidOf(o), [rid]); }
    } else if (r.RelatingObject !== undefined && r.RelatedObjects !== undefined) {
      for (const o of many(r.RelatedObjects)) add(o, 'U' + guidOf(many(r.RelatingObject)[0]), [rid]);
    }
  }
  const full = (id) => {
    const [sig, deps] = own(id), extra = (about.get(id) || []).slice().sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    return { text: sig + extra.map((x) => x[0]).join('|'), deps: [id, ...deps, ...extra.flatMap((x) => x[1])], rels: extra.map((x) => x[1][0]) };   // MW.1793: x[1][0] is the relationship
  };
  for (const [o, t, rid] of typed) { const f = full(t); add(o, 'T' + guidOf(t) + ':' + hash(f.text), [rid, ...f.deps]); }

  const out = new Map();
  const take = (id) => {
    const l = line(id);
    const guid = l ? textOf(l.GlobalId) : null;
    if (!guid || out.has(guid)) return;
    const kind = String(api.GetNameFromTypeCode(api.GetLineType(mid, id)) || '');
    if (PARTS.test(kind)) return;
    if (kind === 'IfcGroup' && textOf(l.ObjectType) === FAMILY_OBJECT_TYPE) return;   // the model's list of families, not something in the building
    const f = full(id);
    const name = textOf(l.Name);
    out.set(guid, { id, kind, name: name == null ? '' : decode(String(name)), sig: hash(f.text), deps: f.deps, rels: f.rels });
  };
  for (const [cls, inherited] of [['IFCPRODUCT', true], ['IFCGROUP', true], ['IFCPROJECT', false]]) {
    let list = [];
    try { list = ids(api, mid, cls, inherited); } catch { list = []; }
    for (const id of list) take(id);
  }
  return out;
}

export function diffElements(before, after, touched = []) {
  const steps = (deps) => { const want = new Set(deps), out = []; touched.forEach((t, i) => { for (const id of t) if (want.has(id)) { out.push(i + 1); break; } }); return out; };
  // MW.1793: a relationship lists many elements (a floor's contents), so a step that adds one would count for all of them: the element's own
  // lines say which steps touched it; the relationships only when nothing else does
  const own = (...es) => { const rels = new Set(es.flatMap((e) => e.rels || [])); return es.flatMap((e) => e.deps).filter((id) => !rels.has(id)); };
  const touchedOn = (...es) => { const on = steps(own(...es)); return on.length ? on : steps(es.flatMap((e) => e.deps)); };
  const row = (e, guid, on) => ({ kind: e.kind, name: e.name, guid, step: on[0] ?? null, ...(on.length > 1 ? { alsoSteps: on.slice(1) } : {}) });
  const made = [], changed = [], removed = [];
  for (const [guid, a] of after) {
    const b = before.get(guid);
    if (!b) made.push(row(a, guid, steps([a.id])));
    else if (b.sig !== a.sig) changed.push({ ...row(a, guid, touchedOn(a, b)), ...(b.name !== a.name ? { nameBefore: b.name } : {}) });
  }
  // a made element's later steps (a rename, a door in it) are told too
  for (const m of made) {
    const also = steps(own(after.get(m.guid))).filter((n) => n > (m.step ?? 0));
    if (also.length) m.alsoSteps = also;
  }
  for (const [guid, b] of before) if (!after.has(guid)) removed.push(row(b, guid, touchedOn(b)));
  // drawn again with the same values (a roof's planes after a new wall): neither new nor gone, though the GlobalId is another
  const gone = new Map();
  for (const r of removed) { const b = before.get(r.guid), k = b.kind + '|' + b.sig; if (!gone.has(k)) gone.set(k, []); gone.get(k).push(r); }
  const remade = [], fresh = [];
  for (const m of made) {
    const a = after.get(m.guid), old = gone.get(a.kind + '|' + a.sig)?.shift();
    if (!old) { fresh.push(m); continue; }
    remade.push({ kind: m.kind, name: m.name, guid: old.guid, newGuid: m.guid, step: m.step ?? old.step });
  }
  const paired = new Set(remade.map((x) => x.guid));
  const byStep = (x, y) => (x.step ?? 0) - (y.step ?? 0);
  return { made: fresh.sort(byStep), changed: changed.sort(byStep), removed: removed.filter((x) => !paired.has(x.guid)).sort(byStep), remade: remade.sort(byStep) };
}

/** The line ids the changes recorded since `start` wrote (one step's changes). */
export function touchedSince(ed, start) {
  const out = new Set();
  const walk = (c) => {
    if (c.children) c.children.forEach(walk);
    if (c.journal && c.journal.created) { for (const id of c.journal.created) out.add(id); for (const id of c.journal.before.keys()) out.add(id); }
    if (c.kind === 'attr') out.add(c.id);
    if (c.kind === 'prop') { out.add(c.id); if (c.ref) { out.add(c.ref.psetId); out.add(c.ref.propId); } }
  };
  ed.changes.slice(start).forEach(walk);
  return out;
}

/**
 * MW.1124: a batch that really ran, compared: the model before against the model after (snapshotElements, read from the model, not from what the steps
 * answered), and, when it came from a preview, against what the dry run said it would do.
 *   verifyApplied({ before, after, touched, planned, limit }) → { made, changed, removed, remade, as_planned, differs: [{ id, name, what }], more, lists }
 * planned = the dry run's { made, changed, removed, remade } (lists of rows with kind, name, guid). A made element has a new GlobalId in a real run, so
 * made and remade are compared by kind and count; changed and removed by GlobalId. A list the dry run cut short (more rows than it listed) is compared by count only.
 * as_planned is null without a plan. In memory only: nothing is written.
 */
export function verifyApplied({ before, after, touched = [], planned = null, limit = LIST_LIMIT }) {
  const d = diffElements(before, after, touched);
  const differs = [];
  const row = (x, what) => ({ id: x.guid, name: x.name || x.kind, kind: x.kind, what });
  if (planned) {
    for (const k of ['changed', 'removed']) {
      const want = planned[k] || [], got = d[k];
      const listed = !planned.counts || want.length >= (planned.counts[k] ?? want.length);
      if (listed) {
        const have = new Set(got.map((x) => x.guid)), meant = new Set(want.map((x) => x.guid));
        for (const x of want) if (!have.has(x.guid)) differs.push(row(x, k === 'changed' ? 'planned-unchanged' : 'planned-kept'));
        for (const x of got) if (!meant.has(x.guid)) differs.push(row(x, k === 'changed' ? 'changed-unplanned' : 'removed-unplanned'));
      } else if (got.length !== (planned.counts[k] ?? got.length)) differs.push({ id: null, name: k, kind: '', what: 'count-' + k });
    }
    for (const k of ['made', 'remade']) {
      const want = planned[k] || [], got = d[k];
      const n = planned.counts?.[k] ?? want.length;
      if (want.length >= n) {
        const byKind = (rows) => { const m = new Map(); for (const x of rows) m.set(x.kind, [...(m.get(x.kind) || []), x]); return m; };
        const w = byKind(want), g = byKind(got);
        for (const kind of new Set([...w.keys(), ...g.keys()])) {
          const a = w.get(kind) || [], b = g.get(kind) || [];
          if (b.length > a.length) for (const x of b.slice(a.length)) differs.push(row(x, k + '-unplanned'));
          else if (a.length > b.length) for (const x of a.slice(b.length)) differs.push(row(x, k + '-missing'));
        }
      } else if (got.length !== n) differs.push({ id: null, name: k, kind: '', what: 'count-' + k });
    }
  }
  const counts = { made: d.made.length, changed: d.changed.length, removed: d.removed.length, remade: d.remade.length };
  return {
    ...counts, as_planned: planned ? differs.length === 0 : null,
    differs: differs.slice(0, limit), ...(differs.length > limit ? { more: differs.length - limit } : {}),
    lists: { made: d.made.slice(0, limit), changed: d.changed.slice(0, limit), removed: d.removed.slice(0, limit) },
  };
}

const NOTICES = ['warnings', 'warning', 'skipped', 'unplaced', 'notPlaced', 'refused', 'note', 'notes'];
const notice = (v) => (Array.isArray(v) ? v.slice(0, 20) : v);

export async function dryRunBatch(ed, { steps, makeTools, groupOf = () => null, check, env = {}, limit = LIST_LIMIT, inspect = null }) {
  const api = ed.api;
  const bytes = ed.save();
  const mid = api.OpenModel(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), { COORDINATE_TO_ORIGIN: false });
  if (mid < 0) throw new Error('The dry run could not copy the model. Nothing was changed.');
  try {
    const copy = new IfcEditor(ed.W, { api, modelID: mid });
    const copyEnv = { ...env, dry: true, ed: () => copy, busy: () => null, refresh: () => {}, download: null, journal: () => false, apply: async (label, op) => copy.modelChange(op, { label: 'Assistant: ' + label, verb: '' }) };
    const tools = new Map(makeTools(copyEnv).filter((t) => t.group === 'edit').map((t) => [t.name, t]));
    const before = snapshotElements(api, mid);
    inspect?.before(api, mid);   // MW.768: the preview reads the copy before the steps and after them, while it is still open
    let errorsWas = null;   // MW.1628: the build errors of the copy before the steps
    try { errorsWas = checkBuild(copy); } catch (e) { console.warn('build errors', e); }
    const results = [], touched = [], warnings = [], refused = [];
    for (let i = 0; i < steps.length; i++) {
      const st = steps[i], tool = tools.get(st.tool), at = copy.changes.length;
      const no = (why) => refused.push({ step: i + 1, tool: st.tool, why });
      results.push(undefined);
      if (!tool) {
        const g = groupOf(st.tool);
        no(g === 'save' || g === 'export' ? 'It would ' + (g === 'save' ? 'save the model' : 'write a file') + ': a dry run does not run it.' : 'It is not an edit tool a batch can run.');
      } else {
        try {
          const args = resolveRefs(st.args || {}, results.slice(0, i));
          const bad = check ? check(tool.inputSchema, args, 'steps[' + i + '].args') : [];
          if (bad.length) throw new Error(bad.slice(0, 3).join(' '));
          const r = await tool.run(args, { batch: true });
          results[i] = r;
          if (r && r.dryRun) warnings.push({ step: i + 1, tool: st.tool, what: 'dryRun', detail: 'The step has dryRun of its own, so it changes nothing.' });
          for (const k of NOTICES) {
            const v = r?.[k];
            if (v && (!Array.isArray(v) || v.length)) warnings.push({ step: i + 1, tool: st.tool, what: k, detail: notice(v) });
          }
        } catch (e) {
          no(String(e?.key || e?.message || e));
        }
      }
      touched.push(touchedSince(copy, at));
    }
    const after = snapshotElements(api, mid);
    const d = diffElements(before, after, touched);
    inspect?.after(api, mid, d);
    let left = {};
    if (errorsWas) { try { left = { errors: newErrors(errorsWas, checkBuild(copy)), errorsBefore: errorsWas.length }; } catch (e) { console.warn('build errors', e); } }
    const listed = new Set([...d.made, ...d.changed, ...d.removed, ...d.remade].flatMap((x) => [x.step, ...(x.alsoSteps || [])]));
    touched.forEach((t, i) => { if (t.size && !listed.has(i + 1)) warnings.push({ step: i + 1, tool: steps[i].tool, what: 'data', detail: 'The step changes model data that is not an element (a setting, a type or the like), or nothing that lasts to the end of the batch.' }); });
    const counts = { made: d.made.length, changed: d.changed.length, removed: d.removed.length, remade: d.remade.length };
    const cut = Object.values(counts).some((n) => n > limit);
    return {
      dryRun: true, steps: steps.length, counts,
      made: d.made.slice(0, limit), changed: d.changed.slice(0, limit), removed: d.removed.slice(0, limit), remade: d.remade.slice(0, limit),
      warnings: warnings.slice(0, limit), refused: refused.slice(0, limit),
      ...(cut ? { truncated: true } : {}), ...left,
      note: 'Nothing was changed. ' + (refused.length ? 'A real run would stop at step ' + refused[0].step + ' and change nothing; what is listed comes from the steps that did run. ' : '') + 'GlobalIds of made elements are only for this list: a real run makes new ones.',
    };
  } finally {
    api.CloseModel(mid);
  }
}
