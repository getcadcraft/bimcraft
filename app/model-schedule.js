/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-schedule.js — the live schedules of what was drawn (0.5 part 3, BM.7): doors, windows, walls by type, rooms. No
 * DOM: bin/test-bimcraft.mjs --model runs it in Node. Built from the same reading the tools use (model-ops.js
 * snapshotModel + the levels' room loops), so they change with every edit; the CSV goes through ifc-qto.js tableCsv like
 * every other BimCraft table.
 *
 *   schedules(snap, loops, { fmtLen, fmtArea, t, unit }) → { doors, windows, walls, rooms }, each { head: [labels], rows: [[cells]],
 *     total: [cells] | null, nums: [[numbers]] } — cells are text in the chosen units; nums the same rows in mm / mm² for tests
 *   loops: Map(storey → { rooms, outlines }) (model-ops.js loopsOf)
 *   the walls schedule states gross, deductions and net side area and carries `note` (the measuring rule) and `rule` (its id)
 *   sideOf(wall) → mm² | null: the gross face of a shaped wall (quantity-schedules.js grossSideReader); none = length × height
 *   measure (0.10 BK.42): { rules: { quantity: methods.js methodRule in mm² }, cuts: junctions.js junctionCuts, note(quantity) } from
 *     quantity-schedules.js measureCtx: the project's measurement method. None = the CadCraft default, measured as before.
 *   countBy 'reported' (default) leaves out walls reported as another class (0.9 D8.12-C: snap.reported); 'drawn' counts them as drawn
 */
import { loopAt } from './model-rooms.js';
import { openingType, openingTypeName } from './model-openings.js';
import { wallType, typeName } from './model-walls.js';
import { tableCsv } from './ifc-qto.js';
import { wallSide } from './quantities/rules.js';
import { headArea } from './opening-heads.js';   // MW.266
import { cutFor } from './quantities/junctions.js';   // 0.10 BK.42 (bk-measure-10)
import { thicknessText, thicknessKey } from './wall-taper.js';   // FX.1069: a tapered wall says "300 to 450" in the walls schedule
import { lenFor, unitKey, unitOfMark } from './object-units.js';   // 0.13 MU.3: units per object

export function schedules(snap, loops, { fmtLen, fmtArea, t, unit = '', countBy = 'reported', sideOf = null, measure = null, numbers = null, cut = null, fmtVol = null, cutKey = 'cutter.sch.cut' }) {   // numbers (MW.492): Map(element id → element number); the walls schedule gets the column   // measure: BK.42, the project's method (quantity-schedules.js measureCtx); none = the default
  // 0.9 D8.12-C: a wall reported as another class (a panel, a covering) is counted as that, not as a wall (unless the working style counts the drawn class)
  const away = (x, re) => countBy !== 'drawn' && snap.reported?.get(x.id) && !re.test(snap.reported.get(x.id).cls);
  snap = { ...snap, walls: snap.walls.filter((w) => !away(w, /^IfcWall/)), openings: snap.openings.filter((o) => !away(o, /^Ifc(Door|Window)/)), curtainOpenings: (snap.curtainOpenings || []).filter((o) => !away(o, /^Ifc(Door|Window)/)) };
  const H = (s) => (unit ? s + ' (' + unit + ')' : s);   // GH.3-A: a length column says its unit when the cells do not (every unit but feet-inches)
  // 0.13 MU.3: an element's lengths are written in its own units; a row or total of several in theirs when they are all the same
  const drawing = unitOfMark(unit), lenOf = lenFor(snap.ownUnits, drawing, fmtLen);
  const levelName = (id) => snap.levels.find((l) => l.id === id)?.name || '';
  const levelIx = (id) => snap.levels.findIndex((l) => l.id === id);
  const byMark = (a, b) => String(a.mark).localeCompare(String(b.mark), undefined, { numeric: true });
  const wallOf = new Map(snap.walls.map((w) => [w.id, w]));
  const opening = (kind) => {
    const list = [...snap.openings.filter((o) => o.kind === kind), ...(kind === 'window' ? snap.roofWindows || [] : []), ...snap.curtainOpenings.filter((o) => o.kind === kind)].sort((a, b) => levelIx(a.storey) - levelIx(b.storey) || byMark(a, b));
    // 0.14 MW.153: two columns more, only when a window of the model stands out from its wall (a curved wall draws it flat)
    const proj = (o) => (kind === 'window' && o.project && !wallOf.get(o.wall)?.bulge ? o.project : null);
    const projecting = list.some(proj);
    const head = [t('model.sch.mark'), t('model.ot.type'), H(t('model.ot.width')), H(t('model.ot.height')), ...(kind === 'window' ? [H(t('model.ot.sill'))] : []), t('model.level'), t('model.sch.wall'), ...(projecting ? [t('proj.title'), H(t('proj.f.out'))] : [])];
    const rows = list.map((o) => { const f = lenOf([o.id]); return [o.mark, openingTypeName(openingType(o.typeKey) || { key: o.typeKey }), f(o.width), f(o.height), ...(kind === 'window' ? [f(o.sill)] : []), levelName(o.storey), o.curtain ? t('curtain.infill.system', { n: o.system }) : o.roofWindow ? t('model.roof') : wallTypeName(wallOf.get(o.wall)), ...(projecting ? [proj(o) ? t('proj.kind.' + proj(o).kind) : '', proj(o) ? f(proj(o).out) : ''] : [])]; });
    const nums = list.map((o) => [o.width, o.height, o.sill, ...(proj(o) ? [proj(o).out] : [])]);
    if (numbers && numbers.size) { head.push(t('schedule.col.elnum')); rows.forEach((r, i) => r.push(numbers.get(list[i].id) || '')); }   // MW.492: the Element number column, last
    return { head, rows, nums, total: [t('model.sch.count', { n: list.length })], ids: list.map((o) => [o.id]) };   // ids: the elements of each row (BK.94: optional classification columns)
  };
  // walls by type: how many, their length, and the side area as gross, deductions and net (BK.84 / BK.11: the one stated rule,
  // quantities/rules.js 'wall.side', the same function the IFC Qto values and TakeoffCraft use; the rule is the schedule's note)
  const types = new Map(), perWall = new Map();
  for (const w of snap.walls) {
    const uk = unitKey(snap.ownUnits, drawing, w.id);   // MU.3: walls in other units are a line of their own
    const k = w.typeKey + (w.ts ? '|' + thicknessKey(w) : '') + (uk ? '|' + uk : '');   // FX.1069: a tapered wall is its own line ("300 to 450"), never merged with a one-thickness wall
    if (!types.has(k)) types.set(k, { n: 0, len: 0, area: 0, gross: 0, ded: 0, t: w.t, tText: w.ts ? thicknessText(w, lenOf([w.id])) : null, name: wallTypeName(w), ids: [] });
    const g = types.get(k);
    g.ids.push(w.id);
    const side = wallSideOf(w, snap.openings, sideOf, measure);
    const holed = Math.min(side.net, (cut?.get(w.id)?.area || 0) * 1e6);   // MW.375: what cutting solids take right through (m² → mm²)
    g.n++; g.len += w.len; g.area += side.net - holed; g.gross += side.gross; g.ded += side.deductions + holed;
    perWall.set(w.id, { len: w.len, area: side.net - holed, gross: side.gross, ded: side.deductions + holed });   // MW.1147: one wall's figures, for a row split by classification code
  }
  const wl = [...types.values()].sort((a, b) => a.name.localeCompare(b.name));
  const sum = (k) => wl.reduce((s, g) => s + g[k], 0);
  const walls = {
    head: [t('model.wall.type'), H(t('model.prop.thickness')), t('model.sch.count.h'), H(t('model.prop.length')), t('model.sch.grossarea'), t('model.sch.deductions'), t('model.sch.netarea')],
    rows: wl.map((g) => [g.name, g.tText || lenOf(g.ids)(g.t), String(g.n), lenOf(g.ids)(g.len), fmtArea(g.gross), fmtArea(g.ded), fmtArea(g.area)]),
    nums: wl.map((g) => [g.n, g.len, g.area, g.gross, g.ded]),   // count, length, net, then gross and deductions (mm, mm²)
    total: [t('model.sch.total'), '', String(sum('n')), lenOf(wl.flatMap((g) => g.ids))(sum('len')), fmtArea(sum('gross')), fmtArea(sum('ded')), fmtArea(sum('area'))],
    note: measure?.note ? measure.note('wall.side') : t('qty.rule.wall.side'), rule: 'wall.side', ids: wl.map((g) => g.ids),
  };
  // MW.492: the Element number column (appended, so the columns before it keep their places): the numbers of the walls of the row, in order
  if (numbers && numbers.size) {
    const list = (ids) => { const n = (ids || []).map((i) => numbers.get(i)).filter(Boolean).sort((a, b) => Number(a) - Number(b)); return n.length > 6 ? n.slice(0, 6).join(', ') + ' +' + (n.length - 6) : n.join(', '); };
    walls.head.push(t('schedule.col.elnum'));
    walls.rows.forEach((r, i) => r.push(list(wl[i].ids)));
    walls.total.push('');
  }
  // rooms: number, name, level, area and perimeter of the loop round each one's seed
  // MW.375: what cutting solids take out of the walls, and the volume left, once any wall has lost some (cut: Map(id → { cut, net } m³))
  if (cut && cut.size && fmtVol) {
    const of = (ids, k) => ids.reduce((s, i) => s + (cut.get(i)?.[k] || 0), 0);
    const all = wl.flatMap((g) => g.ids);
    walls.head.push(t(cutKey), t('cutter.sch.net'));
    walls.rows.forEach((r, i) => { const has = wl[i].ids.some((id) => cut.has(id)); r.push(has ? fmtVol(of(wl[i].ids, 'cut')) : '', has ? fmtVol(wl[i].ids.reduce((s, id) => s + (cut.get(id)?.net || 0), 0)) : ''); });
    walls.total.push(fmtVol(of(all, 'cut')), '');
    if (all.some((id) => cut.get(id)?.add > 0)) {   // MW.1522: what solids add, beside what they take
      walls.head.push(t('cutter.sch.added'));
      walls.rows.forEach((r, i) => r.push(wl[i].ids.some((id) => cut.get(id)?.add > 0) ? fmtVol(of(wl[i].ids, 'add')) : ''));
      walls.total.push(fmtVol(of(all, 'add')));
    }
  }
  // MW.1147: one row worked out again for only some of its walls (the walls of one type that carry different classification codes): every figure the row
  // shows, from those walls alone. Hidden: the schedule's own shape does not change.
  const elnumAt = walls.head.indexOf(t('schedule.col.elnum')), cutAt = walls.head.indexOf(t(cutKey));
  const partRow = (i, ids) => {
    if (!wl[i]) return null;   // a row that is not one of this schedule's (rows of an opened file merged in)
    const g = wl[i], set = new Set(ids), own = ids.map((id) => perWall.get(id)).filter(Boolean);
    const sm = (k) => own.reduce((s, x) => s + x[k], 0);
    const row = walls.rows[i].slice(), n = own.length;
    row[2] = String(n); row[3] = lenOf(ids)(sm('len')); row[4] = fmtArea(sm('gross')); row[5] = fmtArea(sm('ded')); row[6] = fmtArea(sm('area'));
    if (elnumAt >= 0) { const nn = ids.map((x) => numbers?.get(x)).filter(Boolean).sort((a, b) => Number(a) - Number(b)); row[elnumAt] = nn.length > 6 ? nn.slice(0, 6).join(', ') + ' +' + (nn.length - 6) : nn.join(', '); }
    if (cutAt >= 0 && cut && fmtVol) { const has = ids.some((id) => cut.has(id)); row[cutAt] = has ? fmtVol(ids.reduce((s, id) => s + (cut.get(id)?.cut || 0), 0)) : ''; row[cutAt + 1] = has ? fmtVol(ids.reduce((s, id) => s + (cut.get(id)?.net || 0), 0)) : ''; }
    const addAt = walls.head.indexOf(t('cutter.sch.added'));
    if (addAt >= 0 && cut && fmtVol) row[addAt] = ids.some((id) => cut.get(id)?.add > 0) ? fmtVol(ids.reduce((s, id) => s + (cut.get(id)?.add || 0), 0)) : '';
    return { cells: row, vals: { count: n, length: sm('len'), net: sm('area'), gross: sm('gross'), deductions: sm('ded') }, deductIds: snap.openings.filter((o) => set.has(o.wall)).map((o) => o.id), };
  };
  Object.defineProperty(walls, 'part', { value: partRow, enumerable: false });
  const rl = [];
  for (const sp of snap.derived?.spaces || []) {
    const L = loops.get(sp.storey);
    const loop = L && loopAt(L.rooms, sp.seed);
    if (!loop) continue;
    rl.push({ sp, loop });
  }
  rl.sort((a, b) => String(a.sp.number).localeCompare(String(b.sp.number), undefined, { numeric: true }));
  const rooms = {
    head: [t('model.room.number'), t('model.room.longname'), t('model.level'), t('model.room.area'), H(t('model.room.perimeter'))],
    rows: rl.map(({ sp, loop }) => [sp.number, sp.name, levelName(sp.storey), fmtArea(loop.area), lenOf([sp.id])(loop.perimeter)]),
    nums: rl.map(({ loop }) => [loop.area, loop.perimeter]),
    total: [t('model.sch.total'), '', '', fmtArea(rl.reduce((s, r) => s + r.loop.area, 0)), ''], ids: rl.map(({ sp }) => [sp.id]),
  };
  return { doors: opening('door'), windows: opening('window'), walls, rooms };
}
/**
 * One wall's side area by the stated rule: gross, deductions (its openings, each once), net. `sideOf(wall)` → the gross face of a
 * wall whose face is not length × height (a shaped top or base: the IFC GrossSideArea), else null.
 */
export function wallSideOf(w, openings, sideOf = null, measure = null, quantity = 'wall.side') {
  const g = sideOf ? sideOf(w) : null;
  const rule = measure?.rules?.[quantity] || null;   // BK.42: the project's measurement method; none = the default, as before
  return wallSide({ length: w.len, height: w.height, gross: g > 0 ? g : null, openings: [...openings.filter((o) => o.wall === w.id), ...(w.holes || [])].map((o) => (o.head ? { id: o.id, area: headArea(o.head, o.width, o.height) } : { id: o.id, width: o.width, height: o.height })),   // MW.266: wall openings too, a shaped head by its true area
    
    ...(rule ? { rule, cut: cutFor(measure.cuts, w.id, rule.junction).area } : {}) });
}
const wallTypeName = (w) => (w ? ((w.assembly || wallType(w.typeKey)) ? typeName((w.assembly || wallType(w.typeKey))) : w.typeName) : '');

/**
 * 0.12 BK.144: the line that ends an exported schedule: who signed the estimate off and when, or "Not signed off by a person."
 * `info` is the shell's window.ccDocInfo.info (or null: no sign-off store, the line says unsigned). `t` is the page's own t (the
 * shell's shell.docinfo.signoff.* words), English when it has none.
 */
export function signoffLine(info, t = null, kind = 'estimate') {
  const tr = (k, v, d) => { let r = ''; try { r = t ? t(k, v) : ''; } catch { r = ''; } return r && r !== k ? r : d.replace(/\{(\w+)\}/g, (m, n) => (v && n in v ? v[n] : m)); };
  let st = null;
  try { st = info?.signoff?.(kind) || null; } catch { st = null; }
  if (!st?.signed) return tr('shell.docinfo.signoff.none', null, 'Not signed off by a person.'); // i18n-ignore: English fallback of the shell.docinfo.signoff.* keys, which the shell catalog holds
  let day = ''; try { day = new Date(st.at).toISOString().slice(0, 10); } catch { day = String(st.at || ''); }   // the sign-off's time is milliseconds
  const v = { who: st.by, when: day };
  return st.stale ? tr('shell.docinfo.signoff.stale', v, 'Signed off by {who}, {when}, but the drawing was saved after that. Sign it off again.') : tr('shell.docinfo.signoff.done', v, 'Signed off by {who}, {when}.'); // i18n-ignore: English fallback of the shell.docinfo.signoff.* keys, which the shell catalog holds
}
/** A schedule's CSV text with the sign-off line added as its last row. */
export const withSignoffLine = (csv, line) => String(csv).replace(/(\r?\n)*$/, '') + '\r\n' + tableCsv([line], []).trimEnd() + '\r\n';

/** One schedule as CSV (the total row last). */
export function scheduleCsv(s) {
  if (s.csvHead) return tableCsv(s.csvHead, s.csvRows);
  return tableCsv(s.head, s.total ? [...s.rows, s.total.concat(Array(Math.max(0, s.head.length - s.total.length)).fill(''))] : s.rows);
}
