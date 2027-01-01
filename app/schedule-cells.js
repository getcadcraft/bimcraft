/* SPDX-License-Identifier: Apache-2.0 */
/**
 * schedule-cells.js — which cells of a model schedule can be typed in, and what typing there writes (MW.203). No DOM:
 * bin/test-bimcraft.mjs --schedules runs it in Node. A cell can be typed in when its line stands for one element and the column is
 * the mark of a door or window, a room's name or number, a property column, or a door's or window's width, height or sill. Every
 * change goes through the model's own operations (the ones Properties uses), so it is the same change with the same checks; a whole
 * paste is one undo step.
 *
 *   cellsOf({ source, table, laid, snap, w }) → (line, column) → { ok: true, kind, id, guid?, prop?, fromType?, hint? } |
 *                                                        { ok: false, why: 'line' | 'several' | 'worked' | 'fixed' | 'foreign' | 'library' | 'none' }
 *   editOf(cell, text, { units, shown, yes, no }) → { edit } | { error: key } | { same: true }
 *   planPaste(grid, at, text, opts) → { edits, skipped: { why: n } }   grid = [[{ cell, shown }…]…] the element lines as shown,
 *                                     at = [row, column] of the cell pasted on; opts as editOf
 *   writeCells(edits, { merge, done }) → op (one undo step): done({ changed, failed: [{ edit, key }] }); throws when nothing could be written
 *   writeProperty(w, id, { name, value, hint, yes, no }) → 'Set.Property' written
 */
import { op, changeOpening, changeDerived, snapshotModel } from './model-ops.js';
import { ids as idsOf, val, isTextType } from './ifc-util.js';
import { parseLen, fmtLen } from './model-units.js';
import { propReader, ALIASES } from './schedule-layouts.js';
import { writeLoadBearingIn } from './load-bearing.js';   // MW.623
import { editCells, runOps } from './find-table-cells.js';   // MW.860: materials and sizes, one writer

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const tidy = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 255);
const fail = (key) => Object.assign(new Error(key), { key });
const NUMERIC = /REAL|MEASURE|INTEGER|NUMERIC|COUNT|RATIO/;
const DIM_AXIS = { width: 'x', height: 'z' };

export function cellsOf({ source, table, laid, snap, w, model = null }) {   // model (MW.860): schedule-model-cells.js modelCells
  const cols = new Map((table?.cols || []).map((c, j) => [c.id, { ...c, j }]));
  const openings = new Map((snap?.openings || []).map((o) => [o.id, o]));
  const spaces = new Map((snap?.derived?.spaces || []).map((s) => [s.id, s]));
  let read = null;
  const hints = new Map();
  /** Where this column's values are found on other lines: where a first value of an element that has none goes. */
  const hintOf = (col) => {
    if (!hints.has(col.id)) {
      let h = null;
      for (const list of table.ids || []) { for (const id of list) { h = read(id, col.prop); if (h) break; } if (h) break; }
      hints.set(col.id, h ? { set: h.set, name: h.name, type: h.type } : null);
    }
    return hints.get(col.id);
  };
  const no = (why) => ({ ok: false, why });
  return (li, j) => {
    const line = laid.lines[li], colId = laid.colIds[j], col = cols.get(colId);
    if (!line || line.kind !== 'row') return no('line');
    if (!col) return no('fixed');
    if (col.formula) return no('worked');
    const list = line.ids || [];
    if (!col.prop && model) { const m = model(source, colId, list); if (m) return m.ok ? { ...m, id: list[0], colId } : m; }   // material and sizes: any number of elements
    if (!list.length) return no('none');
    if (list.length > 1) return no('several');
    const id = list[0], o = openings.get(id), room = spaces.get(id);
    if (col.prop) {
      if (!w) return no('fixed');
      read = read || propReader(w);
      const r = read(id, col.prop);
      if (r && r.type === 'TYPEVALUE') return no('worked');   // MW.809: worked out by the type, never typed over
      return { ok: true, kind: 'prop', id, colId, prop: col.prop, fromType: !!r && !r.own, hint: r ? { set: r.set, name: r.name, type: r.type } : hintOf(col) };
    }
    const opening = source === 'doors' || source === 'windows';
    if (colId === 'mark' && (opening || source === 'sunshades')) return o ? { ok: true, kind: 'mark', id, colId, guid: o.guid, value: o.mark } : no('foreign');
    if (source === 'rooms' && (colId === 'name' || colId === 'number')) return room ? { ok: true, kind: colId, id, colId, guid: room.guid, value: room[colId] } : no('foreign');
    if (opening && (colId === 'width' || colId === 'height' || colId === 'sill')) {
      if (!o) return no('foreign');
      if (colId === 'sill' && o.kind === 'door') return no('fixed');
      if (o.library && DIM_AXIS[colId] && !(o.library.frame?.stretch || []).includes(DIM_AXIS[colId])) return no('library');
      return { ok: true, kind: colId, id, colId, guid: o.guid, value: o[colId], units: o.ownUnits };   // MU.3: typed in the opening's own units
    }
    return no(col.kind === 'text' ? 'fixed' : 'worked');
  };
}

export function editOf(cell, text, { units = 'mm', shown = '', yes = 'Yes', no = 'No' } = {}) {
  const value = tidy(text);
  if (value === tidy(shown)) return { same: true };
  const edit = { kind: cell.kind, id: cell.id, guid: cell.guid, colId: cell.colId };
  if (cell.kind === 'model') {   // MW.860: the Find table's writer checks the value and writes it (find-table-cells.js editCells)
    if (cell.column !== 'Material' && !Number.isFinite(parseLen(value, units, { math: false }))) return { error: 'model.err.length' };
    return { edit: { ...edit, guids: cell.guids, column: cell.column, value } };
  }
  if (cell.kind === 'width' || cell.kind === 'height' || cell.kind === 'sill') {
    const mm = parseLen(value, cell.units || units, { math: false });
    if (!Number.isFinite(mm) || mm < (cell.kind === 'sill' ? 0 : 100)) return { error: 'model.err.length' };   // the same limits as Properties
    if (Math.abs(mm - cell.value) < 1e-6) return { same: true };
    return { edit: { ...edit, value: mm, units } };
  }
  if ((cell.kind === 'name' || cell.kind === 'number') && !value) return { error: 'sched.cell.err.empty' };
  if (cell.kind === 'prop') {
    const type = cell.hint?.type || '';
    if (type === 'IFCBOOLEAN' || type === 'IFCLOGICAL') { if (value && booleanOf(value, yes, no) === null) return { error: 'ifcedit.err.yesno' }; }
    else if (!isTextType(type) && NUMERIC.test(type) && value) { const n = Number(value); if (!Number.isFinite(n)) return { error: 'ifcedit.err.number' }; if (/INTEGER|COUNT/.test(type) && !Number.isInteger(n)) return { error: 'ifcedit.err.whole' }; }
    return { edit: { ...edit, value, prop: cell.prop, hint: cell.hint, yes, no } };
  }
  return { edit: { ...edit, value } };
}

export function planPaste(grid, at, text, opts = {}) {
  const rows = String(text ?? '').replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map((r) => r.split('\t'));
  const edits = [], skipped = {};
  const skip = (why) => { skipped[why] = (skipped[why] || 0) + 1; };
  rows.slice(0, 5000).forEach((r, i) => r.slice(0, 80).forEach((v, k) => {
    const x = grid[at[0] + i]?.[at[1] + k];
    if (!x) return skip('outside');
    if (!x.cell.ok) return skip(x.cell.why);
    const e = editOf(x.cell, v, { ...opts, shown: x.shown });
    if (e.error) return skip('value');
    if (e.edit) edits.push(e.edit);
    return null;
  }));
  return { edits, skipped };
}

function booleanOf(text, yes, no) {
  const s = String(text).trim().toLowerCase();
  if ([String(yes).toLowerCase(), 'yes', 'true', 't', '1'].includes(s)) return true;
  if ([String(no).toLowerCase(), 'no', 'false', 'f', '0'].includes(s)) return false;
  return null;
}

// ---------------------------------------------------------------------------------------------- properties
// names the IFC standard has a set for: a first value goes there, under the standard's own spelling and type
const STANDARD = { firerating: ['FireRating', 'IFCLABEL'], acousticrating: ['AcousticRating', 'IFCLABEL'], reference: ['Reference', 'IFCIDENTIFIER'], isexternal: ['IsExternal', 'IFCBOOLEAN'] };
const COMMON = [['IFCDOOR', 'Door'], ['IFCWINDOW', 'Window'], ['IFCWALL', 'Wall'], ['IFCWALLSTANDARDCASE', 'Wall'], ['IFCSPACE', 'Space'], ['IFCSLAB', 'Slab'], ['IFCROOF', 'Roof'], ['IFCCOVERING', 'Covering']];
export const OWN_SET = 'CadCraft_Properties';

function targetFor(w, id, name, hint) {
  const dot = String(name).lastIndexOf('.');
  if (hint?.set && hint?.name) return { set: hint.set, name: hint.name, type: hint.type || 'IFCLABEL' };
  const short = dot > 0 ? name.slice(dot + 1) : name, std = STANDARD[norm(short)];
  const line = w.api.GetLine(w.mid, id, false);
  const cls = COMMON.find(([c]) => w.W[c] === line.type)?.[1];
  if (dot > 0) return { set: name.slice(0, dot), name: std ? std[0] : short, type: std ? std[1] : 'IFCLABEL' };
  if (std && cls) return { set: 'Pset_' + cls + 'Common', name: std[0], type: std[1] };
  return { set: OWN_SET, name: short, type: 'IFCLABEL' };
}
/** The element's own set: one that other elements share is copied for this element first, so only this element changes. */
function ownCopy(w, id, def) {
  const rels = idsOf(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES').map((rid) => [rid, w.api.GetLine(w.mid, rid, false)]).filter(([, r]) => r.RelatingPropertyDefinition?.value === def);
  const users = new Set(rels.flatMap(([, r]) => (r.RelatedObjects || []).map((h) => h.value)));
  if (users.size <= 1) return def;
  const old = w.api.GetLine(w.mid, def, false);
  const copy = w.make('IFCPROPERTYSET', w.guid(), w.ownerHistory(), old.Name, old.Description, [...old.HasProperties]);
  for (const [rid, r] of rels) {
    if (!(r.RelatedObjects || []).some((h) => h.value === id)) continue;
    const l = w.touch(rid); l.RelatedObjects = l.RelatedObjects.filter((h) => h.value !== id); w.write(l);
  }
  w.relate(id, copy);
  w._defs = null;
  return copy;
}
export function writeProperty(w, id, { name, value, hint = null, yes = 'Yes', no = 'No' }) {
  // MW.623: the Load-bearing column writes the tick by load-bearing.js's rules (an own value only when it differs from the type's default)
  if (norm(String(name).slice(String(name).lastIndexOf('.') + 1)) === 'loadbearing' && writeLoadBearingIn(w, id, (() => { const b = booleanOf(value, yes, no); if (b === null) throw fail('ifcedit.err.yesno'); return b; })())) return 'LoadBearing';
  const dot = String(name).lastIndexOf('.'), setName = dot > 0 ? norm(String(name).slice(0, dot)) : null, want = norm(dot > 0 ? String(name).slice(dot + 1) : name);
  const words = ALIASES[want] || [want];
  const typed = (type) => {
    if (type === 'IFCBOOLEAN' || type === 'IFCLOGICAL') { const b = booleanOf(value, yes, no); if (b === null) throw fail('ifcedit.err.yesno'); return b; }
    if (!isTextType(type) && NUMERIC.test(type)) { const n = Number(value); if (String(value).trim() === '' || !Number.isFinite(n)) throw fail('ifcedit.err.number'); return n; }
    return String(value);
  };
  // the property the schedule reads on this element's own sets
  let found = null;
  for (const wd of words) {
    for (const d of w.defs(id)) {
      const l = w.api.GetLine(w.mid, d.def, false);
      if (!l?.HasProperties || (setName && norm(val(l.Name) || '') !== setName)) continue;
      for (const h of l.HasProperties) { const p = w.api.GetLine(w.mid, h.value, false); if (p?.Name && norm(val(p.Name)) === wd && (!found || (!found.filled && p.NominalValue))) found = { def: d.def, prop: h.value, set: val(l.Name), name: val(p.Name), type: String(p.NominalValue?.name || '').toUpperCase(), filled: !!p.NominalValue && val(p.NominalValue) !== '' }; }
    }
    if (found) break;
  }
  if (found) {
    const type = found.type || hint?.type || 'IFCLABEL', v = typed(type);
    const def = ownCopy(w, id, found.def);
    const shared = idsOf(w.api, w.mid, 'IFCPROPERTYSET').filter((s) => (w.api.GetLine(w.mid, s, false).HasProperties || []).some((h) => h.value === found.prop)).length > 1;
    if (shared) {   // a value line two sets point at: this set gets its own
      const set = w.touch(def), keep = set.HasProperties.filter((h) => h.value !== found.prop);
      set.HasProperties = [...keep, ...w.propLines([[found.name, type, v]])]; w.write(set);
    } else { const p = w.touch(found.prop); p.NominalValue = w.T(type, v); w.write(p); }
    return found.set + '.' + found.name;
  }
  const to = targetFor(w, id, name, hint), v = typed(to.type);
  const d = w.defNamed(id, to.set);
  if (d) ownCopy(w, id, d.def);
  w.upsertPset(id, to.set, [[to.name, to.type, v]]);
  return to.set + '.' + to.name;
}

// ---------------------------------------------------------------------------------------------- writing
function subOp(e, ed) {
  let guid = null;   // the element's, read the first time
  /** The element's line now: a Redo of the paste or placement that made it can give it another (a placement another GlobalId too). */
  const at = (w) => {
    const g = w.guidOf(e.id);
    guid ??= g;
    if (g && g === guid) return e.id;
    const id = w.productByGuid(guid) ?? ed.now(e.id);
    if (!w.guidOf(id)) throw fail('model.err.gone');
    return id;
  };
  if (e.kind === 'mark') return op((w) => { const id = at(w), l = w.touch(id); l.Tag = e.value ? w.T('IFCIDENTIFIER', e.value) : null; w.write(l); return { id, ids: [id] }; });
  if (e.kind === 'name' || e.kind === 'number') return changeDerived([e.guid], { [e.kind]: e.value });
  if (e.kind === 'prop') {
    if (!e.value && !e.hint) return op(() => ({ id: e.id, ids: [e.id] }));
    return op((w) => { const id = at(w); writeProperty(w, id, { name: e.prop, value: e.value, hint: e.hint, yes: e.yes, no: e.no }); return { id, ids: [id] }; });
  }
  if (e.kind === 'sill') return changeOpening(e.guid, { sill: e.value });
  // width or height: the family's size for the two values, named as Properties names it
  const o = snapshotModel(ed).openings.find((x) => x.guid === e.guid);
  if (!o) throw fail('model.err.noopening');
  const size = { width: o.width, height: o.height, [e.kind]: e.value };
  return changeOpening(e.guid, { [e.kind]: e.value, sizeName: fmtLen(size.width, e.units) + ' × ' + fmtLen(size.height, e.units) });
}
export function writeCells(edits, { merge, done = null, units = 'mm', scope = null } = {}) {
  const subs = [];   // kept, so Redo makes the same GlobalIds again
  const model = edits.filter((e) => e.kind === 'model');
  let plan = null;
  return (ed) => {
    let journal = null, changed = 0, first = null;
    const failed = [], made = [];
    edits.forEach((e, i) => {
      if (e.kind === 'model') return;
      try {
        subs[i] = subs[i] || subOp(e, ed);
        const r = subs[i](ed);
        journal = journal ? merge(journal, r.journal) : r.journal;
        changed++; made.push(r.id ?? e.id);
      } catch (err) { first = first || err; failed.push({ edit: e, key: err.key || err.message }); }
    });
    if (model.length) {   // MW.860: materials and sizes, after the others, in the same step
      try {
        plan = plan || editCells(ed, model.flatMap((e) => e.guids.map((guid) => ({ guid, colId: e.column, value: e.value }))), { units, scope });
        for (const s of plan.skipped) failed.push({ edit: s, key: s.reason });
        if (plan.ops.length) {
          const r = runOps(ed, plan.ops);
          journal = journal ? merge(journal, r.journal) : r.journal;
          for (const f of r.failed) failed.push({ edit: f, key: f.reason });
          changed += Math.max(0, plan.changes.length - r.failed.length);
          made.push(...r.ids);
        }
      } catch (err) { first = first || err; failed.push({ edit: model[0], key: err.key || err.message }); }
    }
    if (!changed) throw first || fail('sched.cell.err.none');
    done?.({ changed, failed });
    return { id: made[0], ids: [...new Set(made)], journal };
  };
}
