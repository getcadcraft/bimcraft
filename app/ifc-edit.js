/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-edit.js — edits an open IFC model (IfcModel) and saves it as a new IFC file.
 * No DOM: bin/test-bimcraft.mjs runs it in Node and re-opens what it saves.
 *
 * What can change (step 1):
 *   attributes  Name, Description, ObjectType, Tag of an element
 *   properties  single values in the element's property sets (IfcPropertySingleValue);
 *               type properties too, which by definition change every element of that type
 * Quantities, enumerations, lists and geometry are read-only here.
 *
 * Copy-on-write, because exporters share entities (a Revit export reuses one property value in
 * up to ~90 property sets, and one property set across up to ~20 elements):
 *   - an instance property set related to several elements is copied for the edited element
 *     (new IfcPropertySet + new IfcRelDefinesByProperties; the element leaves the old relation),
 *     also when a relation gives it in a named set (IFC4, IFCPROPERTYSETDEFINITIONSET),
 *     and when a type lists the set too
 *   - a property referenced by more than one property set is copied before it changes
 * so an edit only ever changes the element the user picked (or, for a type property, its type).
 *
 *   const ed = new IfcEditor(WebIFC, ifcModel);
 *   ed.setAttribute(id, 'Name', 'Walk-in cooler');
 *   ed.setProperty(id, { psetId, propId, fromType }, 'Kolpak');
 *   ed.undo();  ed.changes;  const bytes = ed.save();
 *
 * Library items (ifc-place.js), recorded as one change each and undone the same way:
 *   ed.placeItem(item, { storey, x, y, rot, itemNumber, quantity, notes, … })  → { id, typeId, … }
 *   ed.swapItem(id, item, opts)   (also "Update": same call with the newer version)
 *   ed.placeLike(srcId, opts)     another placement of an existing one (copy / paste / duplicate; ifc-place.js placeLike)
 *   ed.placer()                   an IfcPlacer on the current model (placements, schedule, walls)
 *
 * Any element (0.4 B1; ifc-elements.js), one change each, undone the same way:
 *   ed.removeElements(ids, { label })          delete (with parts and openings) → { removed, refused }
 *   ed.snapshot(ids)                            what Copy / Cut keep in memory for Paste (+ `frame`: rot, x, y, box in the
 *                                               element's own plan axes — clipboard.js elementsClip / pasteMove use it)
 *   ed.pasteElements(snap, opts, { label })     new copies → { ids, all }; opts.rot turns them BY that much (a change)
 *
 * Building tools (0.5 track BM; model-ops.js), one change each, undone the same way:
 *   ed.modelChange(op, { label, verb })      op = (editor) → { journal, id, ids, made }; redo runs op again (it names
 *                                            elements by GlobalId; `made` maps the old ids to the new ones)
 *
 * Redo: undo() keeps what it undid; redo() applies the newest of those again (a placement is placed again — same item,
 * same place, a new element id). Any new change clears what could be redone, as in every editor.
 */

import { withReportedClasses, restoreDrawnClasses } from './report-as-core.js';   // 0.9 D8.12-C
import { IfcPlacer, undoJournal, setIds, isNamedSet } from './ifc-place.js';
import { IfcElements } from './ifc-elements.js';
import { ModelWriter, atomic } from './model-write.js';
import { followSolidSources } from './cutters-model.js';   // MW.1424
import { followHosts } from './wall-host.js';   // MW.1653
import { readCopied, withoutParts, pasteRuns } from './mep/run-paste.js';
import { followJoins } from './joins-model.js';   // MW.1531
import { pinGuard } from './pin-core.js';
import { deleteLine, ids, isTextType, restored, retypeLine, val } from './ifc-util.js';
import { numberAfter } from './element-numbers.js';   // MW.492
import { editOption, replayEditing } from './design-option-read.js';   // MW.1407: a step is stamped with the design option it was made in
import { t } from "./i18n.js";

export const EDITABLE_ATTRS = ['Name', 'Description', 'ObjectType', 'Tag'];
const ATTR_TYPE = { Name: 'IFCLABEL', Description: 'IFCTEXT', ObjectType: 'IFCLABEL', Tag: 'IFCIDENTIFIER' };
const NUMERIC = /REAL|INTEGER|MEASURE|NUMERIC|COUNT|RATIO|TIMESTAMP/;

/** The lines a line names. */
const namedBy = (line) => Object.keys(line).filter((k) => k !== 'expressID' && k !== 'type').flatMap((k) => line[k]).filter((v) => v?.type === 5).map((v) => v.value);
/** What a property or quantity set holds, and a complex property or quantity in it. */
const HOLDS = ['HasProperties', 'Quantities', 'HasQuantities'];

/** Two journals of one change as one (the second ran after the first). */
function joinedJournal(a, b) {
  if (!b) return a;
  const before = new Map(a.before);
  for (const [id, line] of b.before) if (!before.has(id) && !a.created.includes(id)) before.set(id, line);
  return { created: [...a.created, ...b.created], before, retyped: [...(a.retyped || []), ...(b.retyped || [])] };
}

/** MW.531: two steps merge only when the same maker made both. */
const sameBy = (a, b) => (a ? (a.kind + ':' + (a.id || a.name)) : '') === (b ? (b.kind + ':' + (b.id || b.name)) : '');
export class IfcEditor {
  constructor(WebIFC, model) {
    this.W = WebIFC;
    this.model = model;
    this.changes = [];
    this.undone = [];         // changes undo() took back, newest last (redo() re-applies them)
    this.moved = new Map();   // element id → the id it got when a redo placed it again
    this.at = { up: null, top: this.top() };   // where the model is in its history: one node a step, `up` the one before it, `top` the highest line number there (still)
    this.serial = 0;          // MW.531: each step gets its own number, kept through undo and redo
    this.savedSteps = [];     // MW.531: the step numbers as they were at the last save (saving keeps the list)
    this.startUnsaved = false;   // a new file was given something as it started (modelChange `fileStart`) and is not saved yet: no step, but the bytes it was opened from lack it
    this.propRefs = null;     // propertyId → number of property sets that list it
    this.relsByPset = null;   // psetId → [IfcRelDefinesByProperties ids]
    this._reported = false;
    try { restoreDrawnClasses(WebIFC, this.api, this.mid); } catch (e) { /* 0.9 D8.12-C: a file with "Report as": its elements back to their drawing tool's class */ }
  }

  get api() { return this.model.api; }
  get mid() { return this.model.modelID; }
  top() { try { return this.api.GetMaxExpressID(this.mid); } catch (e) { return Infinity; } }
  /** Not the state of the last save: the newest step differs from the one saved, or what a new file started with is in no file yet. Undoing below it makes this true, redoing back makes it false. */
  get dirty() { return this.startUnsaved || (this.changes[this.changes.length - 1]?.serial || 0) !== this.savedTop; }
  get savedTop() { return this.savedSteps[this.savedSteps.length - 1] || 0; }
  /** Steps between the saved state and this one (made since, plus undone below it). */
  get unsavedSteps() {
    if (!this.dirty) return 0;
    let same = 0;
    while (same < this.changes.length && this.changes[same].serial === this.savedSteps[same]) same++;
    return this.changes.length - same + this.savedSteps.length - same;
  }
  /** The model as it is now is in a saved file. The change list stays, so every step can still be undone. */
  markSaved() { this.savedSteps = this.changes.map((c) => c.serial); this.startUnsaved = false; }
  get canRedo() { return this.undone.length > 0; }

  /** A new change: recorded, and what could be redone is gone. */
  record(c) {
    c.serial = ++this.serial;
    const o = editOption();   // MW.1407: `option` = made while editing this option (none: the main model). The change list only, never the file.
    if (o) c.option = { set: o.set, option: o.option };
    c.start = this.at; this.at = { up: this.at, top: this.top() };
    if (!c.journal || c.again?.what) c.guid = this.guidAt(c.id);   // an edit or a swap: Redo finds its element by this
    this.remade(c.journal, []);
    this.changes.push(c); this.undone = []; return c;
  }

  /** PY.1: fold every change recorded since `mark` (the length of `changes` then) into ONE undo step, so a script's edits undo and redo together. → the step. */
  group(mark, label) {
    const kids = this.changes.splice(mark);
    if (kids.length < 2) { this.changes.push(...kids); return kids[0] || null; }
    const g = { kind: 'group', label, verb: '', id: null, serial: kids[kids.length - 1].serial, journal: [], children: kids, ...(kids[0].option ? { option: kids[0].option } : {}) };   // journal: [] = "rebuild the view" for the app's undo
    this.changes.push(g);
    return g;
  }

  setAttribute(id, attr, value, { record = true } = {}) {
    if (!EDITABLE_ATTRS.includes(attr)) throw new Error(attr + ' cannot be edited.');   // i18n-ignore: developer error (the UI offers only editable attributes)
    const line = this.api.GetLine(this.mid, id, false);
    const old = line[attr] && line[attr].value !== undefined ? line[attr].value : null;
    const next = value === null || value === undefined || String(value).trim() === '' ? null : String(value);
    if (next === old) return false;
    if (next === null) line[attr] = null;
    else if (line[attr] && typeof line[attr] === 'object') line[attr].value = next;
    else line[attr] = this.api.CreateIfcType(this.mid, this.W[ATTR_TYPE[attr]], next);
    this.api.WriteLine(this.mid, line);
    if (record) this.record({ kind: 'attr', id, attr, old, value: next });
    return true;
  }

  /**
   * Change one property value for one element (or its type, when ref.fromType).
   * ref: { psetId, propId, fromType, setName, propName } from IfcModel.properties().
   */
  setProperty(elementId, ref, value) {
    const step = this.writeProperty(elementId, ref, value);
    if (step) this.record(step);
    return !!step;
  }

  /** The same without the change list. → the step, with what its Undo puts back, or null when the value stays as it is. */
  writeProperty(elementId, ref, value, again = []) {
    const api = this.api, mid = this.mid;
    const prop = api.GetLine(mid, ref.propId, false);
    if (!prop || (!prop.NominalValue && !ref.emptyType && !ref.choices)) throw new Error(t('ifcedit.err.single_value'));
    const blank = value === null || value === undefined || value === '';
    const old = ref.choices ? String(prop.EnumerationValues?.[0]?.value ?? '') || null : prop.NominalValue?.value ?? null;
    // '' empties a picked value, and a value that was empty to begin with
    const typed = blank && (ref.choices || ref.emptyType) ? null : this.typedValue(prop.NominalValue || { name: ref.valueType }, value);
    if ((typed?.value ?? null) === old) return null;
    this.index();

    let psetId = ref.psetId;
    const back = { made: [], before: new Map() };   // for Undo: the lines this edit makes, and those it changes as they were
    const keep = (id) => back.made.includes(id) || back.before.set(id, api.GetLine(mid, id, false));
    // a Redo gives them the numbers they had (`again`), which later steps know them by
    const make = (line) => { const id = again[back.made.length]; if (id && !api.GetLine(mid, id, false)) { restored(api, mid, id); line.expressID = id; } api.WriteLine(mid, line); back.made.push(line.expressID); };
    if (!ref.fromType) psetId = this.ownPset(elementId, psetId, back, make);
    const pset = api.GetLine(mid, psetId, false);

    if ((this.propRefs.get(ref.propId) || 0) > 1) {
      // Shared value: give this property set its own copy.
      const copy = ref.choices ? api.CreateIfcEntity(mid, prop.type, prop.Name, prop.Description, typed ? [typed] : null, prop.EnumerationReference)
        : api.CreateIfcEntity(mid, prop.type, prop.Name, prop.Description, typed, prop.Unit);
      make(copy);
      keep(psetId);
      pset.HasProperties = pset.HasProperties.map((h) => (h.value === ref.propId ? new this.W.Handle(copy.expressID) : h));
      api.WriteLine(mid, pset);
      this.propRefs.set(ref.propId, this.propRefs.get(ref.propId) - 1);
      this.propRefs.set(copy.expressID, 1);
    } else {
      keep(ref.propId);
      if (ref.choices) prop.EnumerationValues = typed ? [typed] : null; else prop.NominalValue = typed;
      api.WriteLine(mid, prop);
    }
    return { kind: 'prop', id: elementId, ref: { ...ref, psetId }, from: ref.psetId, setName: ref.setName, propName: ref.propName, old, value: typed?.value ?? null, fromType: !!ref.fromType, back };
  }

  placer() { return new IfcPlacer(this.W, this.api, this.mid); }
  /** The placer for a step that Redo makes again with the same GlobalIds (`guids`, as pasteWith does). */
  placerWith(guids) {
    const pl = this.placer(), fresh = pl.guid.bind(pl);
    let n = 0;
    pl.guid = () => (guids[n++] ??= fresh());
    return pl;
  }

  /** 0.14 MW.346: while the 3D view is exploded (`this.lock` = the words to show) nothing is placed, moved or deleted: what is on screen is not where it is. */
  assertOpen() { if (this.lock) throw Object.assign(new Error(this.lock), { userFacing: true }); }

  placeItem(item, opts, { record = true } = {}) {
    this.assertOpen();
    const guids = [], r = this.placerWith(guids).place(item, opts);
    numberAfter(this.W, this.api, this.mid, r.journal);   // MW.492
    this.reindex();
    if (record) this.record({ kind: 'place', id: r.id, label: opts.itemNumber ? t('ifcedit.change.item', { label: item.name, item: opts.itemNumber }) : item.name, journal: r.journal, old: null, value: item.name, again: { item, opts, guids } });
    return r;
  }

  /** Another placement of placement `srcId` (same type and library data) — one change, undone like a placement. */
  placeLike(srcId, opts, { record = true, label = '' } = {}) {
    this.assertOpen();
    const guids = [], r = this.placerWith(guids).placeLike(srcId, opts);
    numberAfter(this.W, this.api, this.mid, r.journal);   // MW.492
    this.reindex();
    const name = label || t('ifcedit.copy.label', { id: srcId });
    if (record) this.record({ kind: 'place', id: r.id, label: opts.itemNumber ? t('ifcedit.change.item', { label: name, item: opts.itemNumber }) : name, journal: r.journal, old: null, value: name, again: { srcId, src: this.guidAt(srcId), opts, guids } });
    return r;
  }

  swapItem(id, item, opts = {}, { record = true, what = 'swap' } = {}) {
    this.assertOpen();
    const r = this.placer().swap(id, item, opts);
    r.journal = joinedJournal(r.journal, followSolidSources(this.W, this.api, this.mid));   // MW.1424: the swapped item may cut
    this.reindex();
    if (record) this.record({ kind: what, id, label: item.name, journal: r.journal, old: opts.oldName || null, value: item.name + (item.version ? ' v' + item.version : ''), again: { item, opts, what } });
    return r;
  }

  elements() { return new IfcElements(this.W, this.api, this.mid); }
  /** A paste that hands out the GlobalIds in `guids` again, in order, and keeps there the ones it makes: a Redo makes the same
   *  elements, so a later change that names one by GlobalId finds it (as model-ops.js op does). */
  pasteWith(guids, snap, opts) {
    const from = snap.storey;
    snap = this.present(snap);
    if (opts.storey === from) opts = { ...opts, storey: snap.storey };
    const ie = this.elements(), fresh = ie.guid.bind(ie);
    let n = 0;
    ie.guid = () => (guids[n++] ??= fresh());
    if (!snap.runs) return ie.paste(snap, opts);
    // a pipe or duct run is written and laid out where it was pasted; a level that refuses the layout takes the whole paste back
    const w = new ModelWriter(this.W, this.api, this.mid), bare = withoutParts(w, snap), r = ie.paste(bare, opts);
    w.guid = ie.guid;
    try {
      const x = w.run(() => ({ made: pasteRuns(w, bare, r.all, { keep: !!opts.keepRuns }) }));
      return { ...r, all: [...r.all, ...x.made], journal: joinedJournal(r.journal, x.journal) };
    } catch (e) {
      undoJournal(this.api, this.mid, r.journal);
      if (!e.key) throw e;
      throw Object.assign(new Error(t('ifcedit.err.pasterun', { why: t(e.key, e.fill) })), { userFacing: true });
    }
  }
  /** The lines in the model that a paste of `snap` points its copies at: property sets (not the placement's, which is written
   *  anew), type, material, container, shape, and the placement of a parent that is not copied with them. `gone`: also those not in the model. */
  linesOf(snap, { gone = false } = {}) {
    const copied = new Set(snap.elements.map((e) => e.plId));
    return snap.elements.flatMap((e) => [...e.psets.filter((ps) => ps !== e.placementPset?.id), e.type, e.material, e.top ? e.container : null,
      e.line.Representation?.value, copied.has(e.relTo) ? null : e.relTo]).filter((id) => id && (gone || this.api.GetLine(this.mid, id, false)));
  }
  /** `snap` for a Redo of its paste. A Redo makes lines anew, so the snapshot of a pasted or changed element can name lines that
   *  are gone (`lines`: those the first paste had): they are then read from the element with the same GlobalId. Without that
   *  element the paste is not redone (`why`: what is said), rather than point the copies at lines that are not there. */
  snapNow(snap, lines, why = 'ifcedit.err.repaste') {
    if (lines.every((id) => this.api.GetLine(this.mid, id, false))) return snap;
    const w = new ModelWriter(this.W, this.api, this.mid);
    const now = this.elements().snapshot(snap.elements.map((e) => w.productByGuid(val(e.line.GlobalId))).filter(Boolean));
    const found = new Map(now.elements.map((e) => [val(e.line.GlobalId), e]));
    return this.withSets({ ...snap, elements: snap.elements.map((e) => {
      const x = found.get(val(e.line.GlobalId));
      if (!x) throw Object.assign(new Error(t(why)), { userFacing: true });
      const { plId, relTo, psets, named, type, material, container, placementPset } = x;
      const line = Object.assign(Object.create(Object.getPrototypeOf(e.line)), e.line, { Representation: x.line.Representation });
      return { ...e, line, plId, relTo, psets, named, type, material, container, placementPset };   // where it goes stays as copied
    }) });
  }

  /** A copy with what an Undo, or a later change of an element that has the same set, can take from it: the lines of its property sets. */
  withSets(snap) {
    const sets = new Map();
    const keep = (id) => {
      const line = sets.has(id) ? null : this.api.GetLine(this.mid, id, false);
      if (line) { sets.set(id, line); for (const k of HOLDS) for (const h of line[k] || []) keep(h.value); }
    };
    for (const e of snap.elements) e.psets.forEach(keep);
    const top = this.top();
    if (!this.serial) this.at.top = Math.max(this.at.top, top);   // before the first step: lines written outside the steps, such as the numbers a file gets as it is opened
    // after it `at` is not raised: an older copy is read by it too, and would take the numbers of lines that are gone for lines still there
    return { ...snap, sets, at: top > this.at.top ? { up: this.at, top } : this.at };
  }
  /** Whether a line that `snap` names is still that line. Undo, and a later change of what was copied, take lines away, and once the
   *  page has loaded the model again (as it does after such a step) their numbers go to new lines: a number above the highest one
   *  there was anywhere on the way from the copy to the model as it is now says nothing (a copy from another model: none does). */
  still(snap) {
    const here = new Map();
    let n = this.at, low = Infinity;
    for (; n; n = n.up) here.set(n, low = Math.min(low, n.top));
    for (n = snap.at, low = Infinity; n && !here.has(n); n = n.up) low = Math.min(low, n.top);
    const top = Math.min(low, here.get(n) ?? 0);
    return (id) => id <= top && !!this.api.GetLine(this.mid, id, false);
  }
  /** `snap` with no line in it that has left the file: as it was copied, or else its elements as they are in the model now. */
  present(snap) {
    const copied = this.asCopied(snap);
    if (copied) return copied;
    const has = this.still(snap), w = new ModelWriter(this.W, this.api, this.mid);
    const here = this.elements().snapshot(snap.elements.map((e) => w.productByGuid(val(e.line.GlobalId))).filter(Boolean));
    const now = new Map(here.elements.map((x) => [val(x.line.GlobalId), x]));
    return { ...snap, storey: has(snap.storey) ? snap.storey : here.storey, at: this.at, elements: snap.elements.map((e) => {
      const x = now.get(val(e.line.GlobalId));
      if (!x) throw Object.assign(new Error(t('ifcedit.err.copygone')), { userFacing: true });
      const line = Object.assign(Object.create(Object.getPrototypeOf(e.line)), e.line);
      for (const k of Object.keys(line)) if (line[k]?.type === 5 || x.line[k]?.type === 5) line[k] = x.line[k];
      const { plId, relTo, parentWorld } = has(e.plId) && (!e.relTo || has(e.relTo)) ? e : x, { psets, named, type, material, placementPset } = x;
      return { ...e, line, plId, relTo, parentWorld, psets, named, type, material, placementPset, container: has(e.container) ? e.container : x.container };   // where it goes stays as copied
    }) };
  }
  /** The same as it was copied, or null. Property sets that are gone are written again from `sets` (`lost`: their lines, under negative
   *  numbers), and so are those that were changed since, unless the element is there and has the set still: what was typed then is another
   *  element's. The shape, the type and the rest have to be in the file still. */
  asCopied(snap) {
    const has = this.still(snap), there = (id) => !id || id < 0 || has(id), lost = new Map(snap.lost), known = new Map();
    const other = (id, was) => JSON.stringify(was) !== JSON.stringify(this.api.GetLine(this.mid, id, false)) || HOLDS.some((k) => (was[k] || []).some((h) => changed(h.value)));
    const changed = (id) => { if (!known.has(id)) { const was = snap.sets?.get(id); known.set(id, !!was && has(id) && other(id, was)); } return known.get(id); };
    const hasIt = (e, ps) => { const id = this.now(e.id); return this.guidAt(id) === val(e.line.GlobalId) && this.hasSet(id, ps); };   // not any element of that GlobalId: some files have two
    const rest = (e) => [...namedBy({ ...e.line, ObjectPlacement: null }), e.type, e.material, e.top ? e.container : null];
    let ok = there(snap.storey) && snap.elements.every((e) => rest(e).every(there));
    const set = (id) => {
      const line = there(id) && !changed(id) ? null : snap.sets?.get(id);
      if (!line) { ok &&= there(id); return id; }
      if (!lost.has(-id)) {
        const l = Object.assign(Object.create(Object.getPrototypeOf(line)), line);
        lost.set(-id, l);
        for (const k of HOLDS) if (l[k]) l[k] = l[k].map((h) => new this.W.Handle(set(h.value)));
        ok &&= namedBy(l).every(there);
      }
      return -id;
    };
    const place = (id) => (there(id) ? id : -id);
    const elements = snap.elements.map((e) => ({ ...e, plId: place(e.plId), relTo: place(e.relTo), psets: e.psets.map((ps) => (ps === e.placementPset?.id || (changed(ps) && hasIt(e, ps)) ? ps : set(ps))) }));
    const places = new Set(elements.map((e) => e.plId));
    return ok && elements.every((e) => !(e.relTo < 0) || places.has(e.relTo)) ? { ...snap, elements, lost, at: this.at } : null;
  }

  /** Delete elements (with their parts and openings): one change. Refused ones (spatial structure) are listed. */
  removeElements(list, { record = true, label = '' } = {}) {
    this.assertOpen();
    // 0.12.2 FX.716: a pinned element is not deleted, whatever program drew it (pin.js)
    { const w = new ModelWriter(this.W, this.api, this.mid); for (const id of list) pinGuard(w, this.now(id)); }
    const all = list.map((id) => this.now(id)), guids = all.map((id) => this.guidAt(id)), r = this.takeOut(all);
    if (!r.removed.length) return r;
    this.reindex();
    if (record) this.record({ kind: 'remove', id: r.removed[0], ids: r.removed, label: label || '#' + r.removed[0], journal: r.journal, old: null, value: null, again: { ids: all, guids } });
    return r;
  }
  /** Delete, and bring up to date what leans on what went: the same the first time and in a Redo. */
  takeOut(list) {
    const r = this.elements().remove(list);
    if (!r.removed.length) return r;
    r.journal = joinedJournal(r.journal, followSolidSources(this.W, this.api, this.mid));   // MW.1424: a deleted cutting source
    r.journal = joinedJournal(r.journal, followJoins(this.W, this.api, this.mid));   // MW.1531: joins of what went
    r.journal = joinedJournal(r.journal, followHosts(this.W, this.api, this.mid));   // MW.1653: walls hosted on a wall that went
    return r;
  }
  /** What Copy / Cut keep, plus `frame` (IfcPlacer.elementsFrame: turned like the first element, its box; or null). */
  snapshot(list) {
    const snap = this.withSets(this.elements().snapshot(list.map((id) => this.now(id))));
    try {
      const pl = this.placer();
      const zBase = snap.storey ? pl.info().storeys.find((s) => s.id === snap.storey)?.elevation ?? 0 : 0;
      snap.frame = pl.elementsFrame(snap, { zBase });
    } catch (e) { snap.frame = null; }
    snap.runs = readCopied(new ModelWriter(this.W, this.api, this.mid), snap);   // pipe and duct runs
    return snap;
  }
  pasteElements(snap, opts, { record = true, label = '' } = {}) {
    this.assertOpen();
    const of = snap;
    if (snap.runs) opts = { ...opts, keepRuns: !this.changes.some((c) => c.kind === 'paste' && c.again.of === of) };   // a paste that was undone does not count
    if (snap.runs) { snap = withoutParts(this, snap); snap = this.snapNow(snap, this.linesOf(snap, { gone: true }), 'ifcedit.err.pastegone'); }   // Delete takes a run's property sets with it
    const guids = [], lines = this.linesOf(snap);
    const r = this.pasteWith(guids, snap, opts);
    numberAfter(this.W, this.api, this.mid, r.journal);   // MW.492: a copy gets its own number
    this.reindex();
    if (record) this.record({ kind: 'paste', id: r.ids[0], ids: r.ids, all: r.all, label: label || 'Pasted', journal: r.journal, old: null, value: null, again: { snap, opts, guids, lines, of } });
    return r;
  }

  /**
   * A building-tool change (0.5 track BM, model-*.js): `run(editor)` writes through a ModelWriter and returns { journal,
   * id?, ids?, made? (Map GlobalId → id of what it created) }. One undo step; redo runs it again (it names elements by
   * GlobalId, so it finds them under their new ids). `verb` is the change list's word for it ("Drew", "Changed" …).
   * `fileStart`: something the app gives a new file as it starts (its view schemes, its drawing details). It is written and saved
   * with the file, and is no undo step while there is none yet; after a step it is one like any other, so Undo and Redo keep their order.
   */
  modelChange(run, { label = '', verb = '', coalesce = null, by = null, keepLock = false, fileStart = false } = {}) {   // MW.531: `by` = { kind: 'addon' | 'assistant', id?, name } set by the host; none = the person. keepLock (MW.346): saving a 3D view is allowed while the view is exploded
    if (!keepLock) this.assertOpen();
    let r;
    try { r = atomic(this.api, () => run(this)); } finally { this.reindex(); }
    if (fileStart && !this.changes.length && !this.undone.length) { this.startUnsaved = true; return r; }
    // GH.3-D: a rapid series of edits of one field is ONE undo step. `coalesce` = { key, merge (journals), ms }: when the
    // newest change is a model change with the same key, made less than `ms` ago, the new journal is folded into it and
    // redo runs the newest `run` alone (each such change sets absolute values of the same field, so the last one wins).
    const last = this.changes[this.changes.length - 1], now = Date.now();
    if (coalesce?.key && last && last.kind === 'model' && last.coalesce === coalesce.key && last.serial !== this.savedTop && sameBy(last.by, by) && now - last.coalesceT < (coalesce.ms ?? 2500) && !this.undone.length) {
      last.journal = coalesce.merge(last.journal, r.journal); this.remade(r.journal, []);
      last.again = { run }; last.result = r; last.coalesceT = now; last.label = label || last.label;
      last.id = r.id ?? last.id; last.ids = r.ids ?? last.ids; last.made = r.made ?? last.made;
      return r;
    }
    this.record({ kind: 'model', id: r.id ?? null, ids: r.ids, made: r.made, label, verb, ...(by ? { by } : {}), journal: r.journal, old: null, value: null, again: { run }, result: r, ...(coalesce?.key ? { coalesce: coalesce.key, coalesceT: now } : {}) });
    return r;
  }

  /** The newest model change becomes part of the one before it, so one Undo (and one Redo) takes both; merge = the journal join. */
  foldLast(merge) {
    const b = this.changes[this.changes.length - 1], a = this.changes[this.changes.length - 2];
    if (a?.kind !== 'model' || b?.kind !== 'model') return false;
    this.changes.pop();
    const first = a.again.run, second = b.again.run;
    a.journal = merge(a.journal, b.journal);
    a.again = { run: (ed) => { const r = first(ed); return { ...r, journal: merge(r.journal, second(ed).journal) }; } };
    return true;
  }

  /** After lines were added or removed the property indexes are rebuilt on the next edit. */
  reindex() { const top = this.top(); if (top > this.at.top) this.at = { up: this.at, top }; else this.at.top = top; this.propRefs = null; this.relsByPset = null; if (this._reported) { this._reported = false; restoreDrawnClasses(this.W, this.api, this.mid); } }   // 0.9 D8.12-C: after a reload of the saved bytes

  /** Undo the last change. A property edit's lines and relations go back as they were, so the steps before it find the model they left;
   *  the copy of a set it made goes: it names properties that those steps made. */
  undo() {
    const c = this.changes.pop();
    if (!c) return null;
    if (c.kind === 'group') {   // PY.1: a script's changes undo together, newest first
      const n = c.children.length;
      this.changes.push(...c.children);
      for (let i = 0; i < n; i++) this.undo();
      this.undone.push({ ...c, children: this.undone.splice(this.undone.length - n).reverse() });
      return c;
    }
    this.undone.push(c);
    c.end = this.at;
    if (c.journal) { undoJournal(this.api, this.mid, c.journal); this.reindex(); this.back(c); return c; }
    if (c.kind === 'attr') this.setAttribute(c.id, c.attr, c.old, { record: false });
    else {
      const { made, before } = c.back;
      for (const id of made) deleteLine(this.api, this.mid, id);
      for (const line of before.values()) this.api.WriteLine(this.mid, retypeLine(this.api, this.mid, line));
      if (before.size !== 1 || !before.has(c.ref.propId)) this.reindex();   // a value alone, written where it is, leaves the indexes right
    }
    this.back(c);
    return c;
  }
  /** The model is where it was before the step `c`. A step that a host made itself (a batch of the command line folds its steps into one) does not say where. */
  back(c) { this.at = c.start || { up: this.at, top: this.top() }; }

  /** Apply the change undo() last took back. → the new change (a placement gets a new id), or null. */
  redo() {
    const c = this.undone.pop();
    if (!c) return null;
    const keep = this.undone;   // record() would clear the rest of the redo list
    if (c.kind === 'group') {   // PY.1: the script's changes come back together, oldest first (each as redo() does for one)
      const n = c.children.length;
      this.undone.push(...c.children.slice().reverse());
      for (let i = 0; i < n; i++) this.redo();
      const n2 = { ...c, children: this.changes.splice(this.changes.length - n) };
      this.changes.push(n2);
      this.undone = keep;
      return n2;
    }
    const id = this.lineOf(c.id, c.guid), start = this.at, made = (x) => String(x.journal?.created || x.back?.made);
    let n;
    try { replayEditing(c.option, () => {   // MW.1407: what the replay makes goes where the step was made, not where editing is now
      if (c.kind === 'attr') { this.setAttribute(id, c.attr, c.value, { record: false }); n = { ...c, id }; }
      else if (c.kind === 'prop') {
        const step = this.setPropertyRaw({ ...c, id }, c.value);
        n = { ...c, id, ref: step?.ref || c.ref, back: step?.back || { made: [], before: new Map() } };
        this.remade(null, [[c.ref.psetId, n.ref.psetId]]);   // the element's own set is made again: a later edit of it finds it
      }
      else if (c.kind === 'place') {
        const pl = this.placerWith(c.again.guids), r = c.again.srcId !== undefined ? pl.placeLike(this.lineOf(c.again.srcId, c.again.src), c.again.opts) : pl.place(c.again.item, c.again.opts);
        numberAfter(this.W, this.api, this.mid, r.journal);   // MW.492
        this.remade(r.journal, [[c.id, r.id]]);
        n = { ...c, id: r.id, journal: r.journal };
      } else if (c.kind === 'remove') {
        const all = c.again.ids.map((x, i) => this.lineOf(x, c.again.guids[i])), r = this.takeOut(all);
        n = { ...c, again: { ids: all, guids: c.again.guids }, journal: r.journal };
      } else if (c.kind === 'paste') {
        const r = this.pasteWith(c.again.guids, this.asCopied(c.again.snap) || this.snapNow(c.again.snap, c.again.lines), c.again.opts);
        numberAfter(this.W, this.api, this.mid, r.journal);   // MW.492
        this.remade(r.journal, c.all.map((old, i) => [old, r.all[i]]));   // parts and openings too: later changes may name them
        n = { ...c, id: r.ids[0], ids: r.ids, all: r.all, journal: r.journal };
      } else if (c.kind === 'model') {
        const r = atomic(this.api, () => c.again.run(this));
        // the change makes its elements with the same GlobalIds again: later changes that named the old ids find the new ones
        this.remade(r.journal, [...c.made || []].map(([g, oldId]) => [oldId, r.made?.get(g)]));
        n = { ...c, id: r.id ?? c.id, ids: r.ids ?? c.ids, made: r.made, journal: r.journal, result: r };
      } else { const r = this.placer().swap(id, c.again.item, c.again.opts); n = { ...c, id, journal: joinedJournal(r.journal, followSolidSources(this.W, this.api, this.mid)) }; }
    }); } catch (e) { this.undone.push(c); throw e; }
    this.reindex();
    n.start = start; this.at = start === c.start && made(n) === made(c) ? c.end : { up: start, top: this.top() };   // with the same numbers again it is the model that was undone
    this.changes.push(n);
    this.undone = keep;
    return n;
  }

  /** The id an element has now (a redo that placed it again gave it a new one). */
  now(id) { const seen = new Set(); while (this.moved.has(id) && !seen.has(id)) { seen.add(id); id = this.moved.get(id); } return id; }
  /** Whether an element is in the model now, also one with no shape of its own (a pipe run, a stair). */
  holds(id) { return !!this.api.GetLine(this.mid, this.now(id), false); }

  /** The bytes of a new IFC file with every change applied. */
  /** The file's bytes. 0.9 D8.12-C: elements with "Report as" are written as their reported class (report-as-core.js). */
  save() {
    return withReportedClasses(this.W, this.api, this.mid, () => this.api.SaveModel(this.mid), () => { this._reported = true; });
  }

  // ---- internals ----

  /** Lines were made: by a Redo with `pairs` = [the number it had, the number it has]. What their numbers stood for before is past. */
  remade(journal, pairs) {
    for (const id of [...journal?.created || [], ...pairs.map((p) => p[1])]) this.moved.delete(id);
    for (const [old, id] of pairs) if (id && id !== old) this.moved.set(old, id);
  }
  guidAt(id) { return val(id ? this.api.GetLine(this.mid, id, false)?.GlobalId : null); }
  /** The line of a step's element: by its GlobalId, as a number that a Redo gives can be the one a neighbour had before. */
  lineOf(id, guid) {
    const now = this.now(id);
    return !guid || this.guidAt(now) === guid ? now : new ModelWriter(this.W, this.api, this.mid).productByGuid(guid) ?? now;
  }

  /** Redo of a property edit: the property is found by its name in the set the edit was made in. → the step, or null. */
  setPropertyRaw(c, value) {
    const from = this.now(c.from), psetId = c.ref.fromType ? this.typePsetNow(c.id, from, c.setName) : this.psetNow(c.id, from, c.setName);
    const pset = psetId ? this.api.GetLine(this.mid, psetId, false) : null;
    for (const h of pset?.HasProperties || []) {
      const p = this.api.GetLine(this.mid, h.value, false);
      if (p && p.Name && p.Name.value === c.propName && (p.NominalValue || c.ref.emptyType || c.ref.choices)) {
        return this.writeProperty(c.id, { ...c.ref, psetId, propId: h.value }, value === null ? '' : value, c.back.made);
      }
    }
    return null;
  }

  /** The set a redone property edit writes: the recorded one while the element still has it, else its set of that name. A Redo that
   *  pasted or placed the element again gave it new sets, and a recorded number can be another set's now: never one of another name,
   *  nor one that only others have (null: the value is not written). */
  psetNow(elementId, psetId, name) {
    const has = (ps) => this.hasSet(elementId, ps);
    if (has(psetId) && this.called(psetId, name)) return psetId;
    for (const ps of this.relsByPset.keys()) if (typeof ps === 'number' && has(ps) && this.called(ps, name)) return ps;
    return !this.relsByPset.has(psetId) && this.called(psetId, name) ? psetId : null;
  }

  /** Whether the element itself has the set. */
  hasSet(elementId, psetId) {
    this.index();
    return (this.relsByPset.get(psetId) || []).some((rid) => (this.api.GetLine(this.mid, rid, false)?.RelatedObjects || []).some((h) => h.value === elementId));
  }

  /** The same for a set of the element's type: a Redo of the placement that made the type made it again. */
  typePsetNow(elementId, psetId, name) {
    for (const rid of ids(this.api, this.mid, 'IFCRELDEFINESBYTYPE')) {
      const r = this.api.GetLine(this.mid, rid, false);
      if (!(r.RelatedObjects || []).some((h) => h.value === elementId)) continue;
      const sets = (this.api.GetLine(this.mid, r.RelatingType.value, false)?.HasPropertySets || []).map((h) => h.value).filter((ps) => this.called(ps, name));
      if (sets.length) return sets.includes(psetId) ? psetId : sets[0];
    }
    return null;
  }

  /** Whether line `ps` is a set of this name, as Properties names it. */
  called(ps, name) { const line = this.api.GetLine(this.mid, ps, false); return !!line?.HasProperties && (val(line.Name) || 'Properties') === name; }

  typedValue(current, raw) {
    const name = current.name || '';
    let value;
    if (name === 'IFCBOOLEAN' || name === 'IFCLOGICAL') {
      const s = String(raw).trim().toLowerCase();
      value = ['yes', 'true', 't', '1'].includes(s) ? true : ['no', 'false', 'f', '0'].includes(s) ? false : null;
      if (value === null) throw new Error(t('ifcedit.err.yesno'));
    } else if (!isTextType(name) && NUMERIC.test(name)) {
      value = Number(String(raw).trim());
      if (!Number.isFinite(value) || String(raw).trim() === '') throw new Error(t('ifcedit.err.number'));
      if (/INTEGER|COUNT/.test(name) && !Number.isInteger(value)) throw new Error(t('ifcedit.err.whole'));
    } else {
      value = String(raw);
    }
    const code = this.W[name];   // not `t`: that hid the t() the refusals above call, so they threw a ReferenceError
    return code !== undefined ? this.api.CreateIfcType(this.mid, code, value) : { ...current, value };
  }

  /** Reference counts and pset → relation map, built once per model. */
  index() {
    if (this.propRefs) return;
    const api = this.api, mid = this.mid, W = this.W;
    this.propRefs = new Map();
    for (const ps of ids(api, mid, 'IFCPROPERTYSET')) {
      for (const h of api.GetLine(mid, ps, false).HasProperties || []) this.propRefs.set(h.value, (this.propRefs.get(h.value) || 0) + 1);
    }
    for (const cx of ids(api, mid, 'IFCCOMPLEXPROPERTY')) for (const h of api.GetLine(mid, cx, false).HasProperties || []) this.propRefs.set(h.value, (this.propRefs.get(h.value) || 0) + 1);   // a complex property may hold a value of a set
    this.typePsets = null;   // the sets that types list, read when ownPset asks
    this.relsByPset = new Map();
    for (const rid of ids(api, mid, 'IFCRELDEFINESBYPROPERTIES')) {
      const r = api.GetLine(mid, rid, false);
      // one set, or (IFC4) a named set of them: a set counts as shared however its elements are given it
      for (const p of setIds(r.RelatingPropertyDefinition)) this.addPsetRel(p, r.expressID);
    }
  }

  addPsetRel(psetId, relId) {
    if (!this.relsByPset.has(psetId)) this.relsByPset.set(psetId, []);
    this.relsByPset.get(psetId).push(relId);
  }

  /**
   * The element's own copy of a property set: if the set is related to other elements too, or
   * a type lists it, copy it (same properties), relate the copy to this element alone, and take
   * the element out of the shared relation. Where that relation names a set of sets, the element
   * keeps the others with the copy in this one's place. Returns the id of the set to edit; `back`
   * gets what Undo needs: the lines made (`make`), and the relations changed as they were.
   */
  ownPset(elementId, psetId, back, make) {
    const api = this.api, mid = this.mid, W = this.W;
    let others = 0;
    const mine = [];
    for (const rid of new Set(this.relsByPset.get(psetId))) {
      const r = api.GetLine(mid, rid, false);
      const objs = (r.RelatedObjects || []).map((h) => h.value);
      if (objs.includes(elementId)) mine.push(r);
      others += objs.filter((o) => o !== elementId).length;
    }
    const named = (r) => isNamedSet(r.RelatingPropertyDefinition);
    // A set that a type lists too: written where it is, every element of the type would change.
    const onType = () => (this.typePsets ??= new Set(ids(api, mid, 'IFCTYPEOBJECT', true).flatMap((ty) => (api.GetLine(mid, ty, false).HasPropertySets || []).map((h) => h.value)))).has(psetId);
    if (!mine.length || (others === 0 && !onType())) return psetId;

    const pset = api.GetLine(mid, psetId, false);
    const copy = api.CreateIfcEntity(mid, pset.type, api.CreateIFCGloballyUniqueId(mid), pset.OwnerHistory, pset.Name, pset.Description, [...pset.HasProperties]);
    make(copy);
    for (const h of copy.HasProperties) this.propRefs.set(h.value, (this.propRefs.get(h.value) || 0) + 1);
    for (const old of mine) {
      const sets = setIds(old.RelatingPropertyDefinition);
      const list = sets.map((s) => new W.Handle(s === psetId ? copy.expressID : s));
      const def = !named(old) ? list[0]
        : Array.isArray(old.RelatingPropertyDefinition) ? list   // without its name, as the file has it
          : api.CreateIfcType(mid, W.IFCPROPERTYSETDEFINITIONSET, list);
      const rest = old.RelatedObjects.filter((h) => h.value !== elementId);
      back.before.set(old.expressID, api.GetLine(mid, old.expressID, false));
      if (!rest.length) {
        // The element is alone in its relation (the set is shared through another one): repoint it.
        old.RelatingPropertyDefinition = def;
        api.WriteLine(mid, old);
        this.relsByPset.set(psetId, this.relsByPset.get(psetId).filter((r) => r !== old.expressID));
        this.addPsetRel(copy.expressID, old.expressID);
        continue;
      }
      const rel = api.CreateIfcEntity(mid, W.IFCRELDEFINESBYPROPERTIES, api.CreateIFCGloballyUniqueId(mid), old.OwnerHistory, null, null,
        [new W.Handle(elementId)], def);
      make(rel);
      old.RelatedObjects = rest;   // a relation always keeps at least one element
      api.WriteLine(mid, old);
      this.addPsetRel(copy.expressID, rel.expressID);
      // the named set's other sets now reach this element through the new relation: still shared with the rest
      for (const s of sets) if (s !== psetId) this.addPsetRel(s, rel.expressID);
    }
    return copy.expressID;
  }
}

// MW.1481: every change of the model, undo and redo is one line of Help > Activity log, under the change's own label and with its time.
for (const name of ['setAttribute', 'setProperty', 'placeItem', 'placeLike', 'swapItem', 'removeElements', 'pasteElements', 'modelChange', 'undo', 'redo']) {
  const run = IfcEditor.prototype[name];
  IfcEditor.prototype[name] = function logged(...args) {
    const L = globalThis.ccAboutLog;
    if (!L?.step || this.logging) return run.apply(this, args);
    const t0 = performance.now(), last = this.changes[this.changes.length - 1], n = this.changes.length;
    let out;
    this.logging = true;
    try { out = run.apply(this, args); } finally { this.logging = false; }
    const c = name === 'undo' || name === 'redo' ? out : this.changes.length !== n || this.changes[this.changes.length - 1] !== last ? this.changes[this.changes.length - 1] : null;
    if (c) {
      let what = c.label || c.propName || c.attr || c.kind;
      if (c.verb) what = what + ' ' + c.verb;   // as the change list words it: "Roof deleted"
      else if (c.kind === 'remove' || c.kind === 'paste') what = L.word('shell.actlog.step.' + c.kind, { what });   // the label alone names only the element
      L.step(name === 'undo' || name === 'redo' ? L.word('shell.actlog.step.' + name, { what }) : what, '', { since: t0 }).end();
    }
    return out;
  };
}
