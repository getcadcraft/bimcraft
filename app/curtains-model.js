/* SPDX-License-Identifier: Apache-2.0 */
/**
 * curtains-model.js — curtains and blinds for the windows of each room in BimCraft (0.13 MW.54). No DOM:
 * bin/test-bimcraft.mjs --schedules runs it in Node. A thin adapter over quantities/curtains.js (the one model, host-free): this
 * file keeps the document in the IFC, takes each room's windows from finishes-model.js roomInputs and words the schedule.
 *
 * Stored on IfcProject as the property set CadCraft_Curtains: Format 'cadcraft-curtains 1', Curtains (IfcText: the document as
 * JSON; a window is named by its GlobalId). One save = one undo step, the way the finishes document is.
 *
 *   readCurtains(w) → document (empty when the file has none) · saveCurtainsOp(doc) → op (refuses a wrong document)
 *   curtainSchedule(doc, rooms, { fmtLen, t, unit }) → a table of tables/table.js (head, cols, rows, vals, ids, total, note, title), or null
 *       one line per rod (the windows that hang on it) and per blind; a total line per room and one for the project
 */
import { ids as idsOf } from './ifc-util.js';
import { ModelWriter } from './model-write.js';
import { cleanCurtains, emptyCurtains, curtainRows, CURTAIN_FORMAT } from './quantities/curtains.js';
import { lenFor, unitOfMark } from './object-units.js';   // 0.13 MU.3: units per object

export const CURTAIN_PSET = 'CadCraft_Curtains';
const projectOf = (w) => { try { return idsOf(w.api, w.mid, 'IFCPROJECT')[0] ?? null; } catch (e) { return null; } };

export function readCurtains(w) {
  const p = w ? projectOf(w) : null;
  if (!p) return emptyCurtains();
  let ps = null;
  try { ps = w.readPset(p, CURTAIN_PSET); } catch (e) { ps = null; }
  if (!ps || typeof ps.Curtains !== 'string') return emptyCurtains();
  try { return cleanCurtains(JSON.parse(ps.Curtains)).doc; } catch (e) { return emptyCurtains(); }
}
/** Keep the curtains in the file. A document with a wrong entry is refused (`e.key`, `e.fill`): nothing is dropped silently. */
export function saveCurtainsOp(input) {
  const r = cleanCurtains(input);
  if (r.errors.length) throw Object.assign(new Error('curtains: ' + r.errors[0].code), { key: 'cur.err.' + r.errors[0].code, fill: { at: r.errors[0].at } });
  const doc = r.doc;
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const p = projectOf(w);
      if (!p) throw Object.assign(new Error('no project'), { key: 'sched.err.noproject' });   // i18n-ignore: the person reads the key's sentence
      w.upsertPset(p, CURTAIN_PSET, [['Curtains', 'IFCTEXT', JSON.stringify(doc)], ['Format', 'IFCLABEL', CURTAIN_FORMAT + ' 1']]);
      return { id: p, ids: [p], made: new Map(), curtains: doc };
    });
  };
}

const col = (id, kind = 'text', role = null, sum = true) => ({ id, kind, ...(role ? { role } : {}), ...(sum ? {} : { sum: false }) });
export function curtainSchedule(doc, rooms, { fmtLen, t, unit = '', own = null }) {   // own (MU.3): objectUnits(), the windows' own units
  const rows = curtainRows(rooms, doc);
  if (!rows.length) return null;
  const H = (s) => (unit ? s + ' (' + unit + ')' : s);
  const lenOf = lenFor(own, unitOfMark(unit), fmtLen);
  const label = (r) => (r.number ? r.number + ' ' : '') + (r.name || '');
  const TOTAL = t('model.sch.total');
  const out = { rows: [], vals: [], ids: [] };
  const sum = { fabric: 0, tape: 0, hooks: 0, rods: 0, blinds: 0 };
  let proj = { fabric: 0, tape: 0, hooks: 0, rods: 0, blinds: 0 };
  const line = (r, now) => {
    const c = r.curtain, b = r.blind, marks = r.windows.map((x) => x.mark || '?').join(' + '), F = lenOf(r.windows.map((x) => x.id));
    out.rows.push([label(r.room), marks, t('cur.kind.' + r.kind), c ? F(c.rod) : '', c ? F(c.width) : '', c ? F(c.drop) : '', c ? String(c.widths) : '', c ? F(c.cut) : '',
      c ? F(c.fabric) : '', c ? F(c.tape) : '', c ? String(c.hooks) : '', b ? F(b.width) : '', b ? F(b.drop) : '']);
    out.vals.push([null, null, null, c ? c.rod : null, c ? c.width : null, c ? c.drop : null, c ? c.widths : null, c ? c.cut : null, c ? c.fabric : null, c ? c.tape : null, c ? c.hooks : null, b ? b.width : null, b ? b.drop : null]);
    out.ids.push(r.windows.map((x) => x.id));
    if (c) { now.fabric += c.fabric; now.tape += c.tape; now.hooks += c.hooks; now.rods++; } else now.blinds++;
  };
  const totalLine = (name, s, ids) => {
    const F = lenOf(ids);
    out.rows.push([name, '', t('cur.total.counts', { rods: s.rods, blinds: s.blinds }), '', '', '', '', '', F(s.fabric), F(s.tape), String(s.hooks), '', '']);
    out.vals.push(Array(13).fill(null));   // a total line: no number of it is added to the others
    out.ids.push(ids);
  };
  const order = [...new Set(rows.map((r) => r.room.key))];
  for (const key of order) {
    const mine = rows.filter((r) => r.room.key === key), now = { fabric: 0, tape: 0, hooks: 0, rods: 0, blinds: 0 };
    for (const r of mine) line(r, now);
    totalLine(TOTAL + ' ' + label(mine[0].room), now, mine.flatMap((r) => r.windows.map((x) => x.id)));
    for (const k of Object.keys(proj)) proj[k] += now[k];
  }
  Object.assign(sum, proj);
  return {
    title: t('cur.sch.title'),
    head: [t('model.room.longname'), t('cur.h.windows'), t('fin.h.kind'), H(t('cur.h.rod')), H(t('cur.h.width')), H(t('cur.h.drop')), t('cur.h.widths'), H(t('cur.h.cut')), H(t('cur.h.fabric')), H(t('cur.h.tape')), t('cur.h.hooks'), H(t('cur.h.blindwidth')), H(t('cur.h.blinddrop'))],
    cols: [col('room', 'text', 'room'), col('windows'), col('kind', 'text', 'type'), col('rod', 'length', null, false), col('width', 'length', null, false), col('drop', 'length', null, false), col('widths', 'count'), col('cut', 'length', null, false),
      col('fabric', 'length'), col('tape', 'length'), col('hooks', 'count'), col('blindwidth', 'length', null, false), col('blinddrop', 'length', null, false)],
    rows: out.rows, vals: out.vals, ids: out.ids,
    total: [TOTAL, '', t('cur.total.counts', { rods: sum.rods, blinds: sum.blinds }), '', '', '', '', '', lenOf(out.ids.flat())(sum.fabric), lenOf(out.ids.flat())(sum.tape), String(sum.hooks), '', ''],
    note: t('cur.rule'),
  };
}
