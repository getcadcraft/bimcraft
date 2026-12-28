/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-own-notes.js: general notes of your own on sheets (MW.222). A note set { id, name, text } is written once and placed on any
 * number of sheets; the sets are kept in the project (views-model.js CadCraft_NoteSets), a sheet holds ownNotes: [{ set, columns,
 * x?, y?, width? }] (x, y = the block's top left in sheet mm; without them it stands in the notes column). No DOM, no imports:
 * node bin/test-bimcraft.mjs --ownnotes. Note text travels in files other people open: it is only ever drawn as text, and a field
 * is looked up by name in the values it is given, never evaluated.
 *
 * The markup: "# Heading" · "1. a numbered note" (numbered again when drawn, from 1 after each heading) · "- a bullet" · an
 * indented line goes on with the note above · other lines join into a paragraph · a blank line ends it. Fields: {group.field}
 * (the project information, project-info.js infoMap), {date}, {sheet.number}, {sheet.title}. A field with no value stays as written.
 *
 *   cleanSet(raw) → { id, name, text }          cleanPlaced(raw) → [{ set, columns, x?, y?, width? }]
 *   cleanSymbolPlace(raw) → { x?, y? } | null    cleanLegendFit(raw) → { max } | null
 *   parseMarkup(text) → [{ type: 'heading' | 'num' | 'bullet' | 'para', text, n?, gap }]
 *   fillFields(text, values) → { text, unfilled: [name] }
 *   wrapText(text, room, size, measure, bold) → [line]           room mm, size pt; measure(text, size, bold) → mm
 *   layOutNotes(set, { width, height, columns, size, measure, values }) → { columns: [[{ s, dx, dy, size, bold, mark? }]], colWidth,
 *       gap, height (used, mm), overflow (lines that do not fit), unfilled }   a long set flows into the next column; a heading stays
 *       with the line after it; the columns are balanced when everything fits
 *   ownNotesItems(layout, { x, y }) → sheet text items            y = the top of the block
 */
export const MAX_SETS = 20, MAX_SET_TEXT = 8000, MAX_SET_NAME = 60, MAX_COLUMNS = 4, MAX_PLACED = 8;
export const COLUMN_W = 70, COLUMN_GAP = 4;
const PT_MM = 25.4 / 72;
const CTRL = /[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;
const oneLine = (s, n) => String(s ?? '').replace(CTRL, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const fin = (v) => v !== null && v !== '' && Number.isFinite(Number(v));
const mm = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, Number(v))) * 100) / 100;

export function cleanSet(raw) {
  return {
    id: /^notes-\d{1,4}$/.test(String(raw?.id || '')) ? String(raw.id) : '',
    name: oneLine(raw?.name, MAX_SET_NAME),
    text: String(raw?.text ?? '').replace(/\r\n?/g, '\n').replace(CTRL, ' ').slice(0, MAX_SET_TEXT),
    ...(/^[a-z][a-z0-9]{0,11}$/.test(String(raw?.privateTo || '')) ? { privateTo: String(raw.privateTo) } : {}),   // MW.1639: private to one party
  };
}
const placeOf = (raw) => (fin(raw?.x) && fin(raw?.y) ? { x: mm(raw.x, -2000, 4000), y: mm(raw.y, -2000, 4000) } : {});
export function cleanPlaced(raw) {
  return (Array.isArray(raw) ? raw : []).slice(0, MAX_PLACED).filter((p) => /^notes-\d{1,4}$/.test(String(p?.set || ''))).map((p) => ({
    set: String(p.set), columns: Math.max(1, Math.min(MAX_COLUMNS, Math.round(Number(p.columns) || 1))), ...placeOf(p), ...(Number(p.width) > 0 ? { width: mm(p.width, 20, 1200) } : {}), ...(Number(p.from) > 0 ? { from: Math.round(Number(p.from)) } : {}),   // MW.1507: from = blocks printed on a sheet before
  }));
}
// MW.1609: lines, fills (hatches) and a number of columns are kept only when on, so a legend saved before is kept and drawn as it was
export const cleanSymbolPlace = (raw) => (raw && typeof raw === 'object' ? { ...placeOf(raw), ...(raw.lines === true ? { lines: true } : {}), ...(raw.fills === true ? { fills: true } : {}), ...(Number(raw.columns) >= 1 ? { columns: Math.min(6, Math.round(Number(raw.columns))) } : {}) } : null);
export const cleanLegendFit = (raw) => (raw && typeof raw === 'object' ? { max: Number(raw.max) > 0 ? mm(raw.max, 30, 2000) : 0 } : null);

export function parseMarkup(text) {
  const out = [];
  let open = null, gap = false, n = 0;
  const push = (b) => { out.push({ ...b, gap }); gap = false; open = b.type === 'heading' ? null : out[out.length - 1]; };
  for (const raw of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(CTRL, ' ');
    const body = line.replace(/\s+/g, ' ').trim();
    if (!body) { open = null; gap = out.length > 0; continue; }
    let m;
    if ((m = /^#{1,3} (.+)$/.exec(body))) { n = 0; push({ type: 'heading', text: m[1] }); }
    else if ((m = /^\d{1,3}[.)] (.+)$/.exec(body))) push({ type: 'num', n: ++n, text: m[1] });
    else if ((m = /^[-*] (.+)$/.exec(body))) push({ type: 'bullet', text: m[1] });
    else if (open && (/^\s/.test(line) || open.type === 'para')) open.text += ' ' + body;
    else push({ type: 'para', text: body });
  }
  return out;
}

export function fillFields(text, values = {}) {
  const unfilled = [];
  const out = String(text).replace(/\{([a-z0-9]+(?:\.[a-z0-9]+)?)\}/g, (all, name) => {
    const v = Object.prototype.hasOwnProperty.call(values, name) ? oneLine(values[name], 600) : '';
    if (v) return v;
    unfilled.push(name);
    return all;
  });
  return { text: out, unfilled };
}

const estimate = (s, size) => String(s).length * size * PT_MM * 0.52;
export function wrapText(text, room, size, measure = estimate, bold = false) {
  const fits = (s) => measure(s, size, bold) <= room;
  const out = [];
  let line = '';
  for (let word of String(text).split(' ').filter(Boolean)) {
    const joined = line ? line + ' ' + word : word;
    if (fits(joined)) { line = joined; continue; }
    if (line) out.push(line);
    while (word.length > 1 && !fits(word)) {   // a word longer than the column is cut where the column ends
      let k = word.length - 1;
      while (k > 1 && !fits(word.slice(0, k))) k--;
      out.push(word.slice(0, k));
      word = word.slice(k);
    }
    line = word;
  }
  if (line) out.push(line);
  return out.length ? out : [''];
}

const leadOf = (size) => size * PT_MM * 1.4;
/** The set as units that stay together: a short note, two lines at an end of a long one, a heading with what follows it. */
function units(blocks, colWidth, size, measure, values, unfilled) {
  const out = [];
  let keep = null;
  for (const b of blocks) {
    const f = fillFields(b.text, values);
    unfilled.push(...f.unfilled);
    const head = b.type === 'heading', sz = head ? size + 1.5 : size, indent = b.type === 'num' ? 6 : b.type === 'bullet' ? 4 : 0;
    const lines = wrapText(f.text, colWidth - indent, sz, measure, head).map((s, i) => ({
      s, dx: indent, size: sz, bold: head, h: leadOf(sz), ...(i === 0 && b.type === 'num' ? { mark: b.n + '.' } : {}), ...(i === 0 && b.type === 'bullet' ? { mark: '•' } : {}),
    }));
    const before = b.gap ? leadOf(size) * 0.7 : b.type === 'num' || b.type === 'bullet' ? 0.8 : head ? 1.2 : 0.8;
    if (head) {
      if (!keep) keep = { gap: before, lines: [] };
      lines.forEach((l, i) => keep.lines.push({ ...l, gap: i === 0 && keep.lines.length ? before : 0 }));
      continue;
    }
    // no single line left behind or sent over: a note of up to three lines stays whole, a longer one keeps two lines at each end
    const n = lines.length;
    const parts = n <= 3 ? [lines] : [lines.slice(0, 2), ...lines.slice(2, n - 2).map((l) => [l]), lines.slice(n - 2)];
    parts.forEach((part, i) => {
      const gap = i === 0 ? before : 0, own = part.map((l) => ({ ...l, gap: 0 }));
      if (keep) { own[0].gap = gap; keep.lines.push(...own); out.push(keep); keep = null; return; }
      out.push({ gap, lines: own });
    });
  }
  if (keep) out.push(keep);
  for (const u of out) u.h = u.lines.reduce((a, l) => a + l.gap + l.h, 0);
  return out;
}
/** Fill columns of `limit` mm in order. → [[unit]] (a unit taller than the limit gets a column to itself). */
function pack(list, limit) {
  const cols = [[]];
  let used = 0;
  for (const u of list) {
    const col = cols[cols.length - 1], add = (col.length ? u.gap : 0) + u.h;
    if (col.length && used + add > limit + 1e-9) { cols.push([u]); used = u.h; } else { col.push(u); used += add; }
  }
  return cols.filter((c) => c.length);
}

export function layOutNotes(set, { width = COLUMN_W, height = 1e6, columns = 1, size = 7, measure = estimate, values = {}, skip = 0 } = {}) {
  const n = Math.max(1, Math.min(MAX_COLUMNS, Math.round(columns) || 1));
  const colWidth = Math.max(12, (width - (n - 1) * COLUMN_GAP) / n);
  const unfilled = [];
  const list = units(parseMarkup(set?.text), colWidth, size, measure, values, unfilled).slice(skip);   // MW.1507
  const tallest = list.reduce((a, u) => Math.max(a, u.h), 0);
  let cols = tallest <= height ? pack(list, height) : [], overflow = 0;
  if (cols.length && cols.length <= n) {
    let lo = tallest, hi = height;
    if (n > 1) {   // everything fits: the smallest column height that still takes it all in n columns
      const total = list.reduce((a, u) => a + u.gap + u.h, 0);
      hi = Math.min(height, total);
      for (let i = 0; i < 40 && hi - lo > 0.05; i++) { const mid = (lo + hi) / 2; if (pack(list, mid).length <= n) hi = mid; else lo = mid; }
      cols = pack(list, hi);
    }
  } else {
    // what fits is printed, the rest is counted
    let taken = 0;
    cols = pack(list, height).filter((c) => c.reduce((a, u, i) => a + (i ? u.gap : 0) + u.h, 0) <= height + 1e-9).slice(0, n);
    for (const c of cols) taken += c.length;
    overflow = list.slice(taken).reduce((a, u) => a + u.lines.length, 0);
  }
  let used = 0;
  const out = cols.map((c) => {
    const lines = [];
    let y = 0;
    c.forEach((u, i) => {
      if (i) y += u.gap;
      for (const l of u.lines) {
        y += l.gap;
        lines.push({ s: l.s, dx: l.dx, dy: y + l.size * PT_MM, size: l.size, bold: l.bold, ...(l.mark ? { mark: l.mark } : {}) });
        y += l.h;
      }
    });
    used = Math.max(used, y);
    return lines;
  });
  return { next: cols.reduce((a, c) => a + c.length, 0) + skip, more: cols.reduce((a, c) => a + c.length, 0) < list.length,   // MW.1507: where a next sheet goes on
     columns: out, colWidth, gap: COLUMN_GAP, height: used, overflow, unfilled: [...new Set(unfilled)] };
}

export function ownNotesItems(layout, { x = 0, y = 0 } = {}) {
  const out = [];
  layout.columns.forEach((lines, c) => {
    const left = x + c * (layout.colWidth + layout.gap);
    for (const l of lines) {
      if (l.mark) out.push({ t: 'text', s: l.mark, x: left, y: y - l.dy, size: l.size, align: 'left' });
      out.push({ t: 'text', s: l.s, x: left + l.dx, y: y - l.dy, size: l.size, align: 'left', ...(l.bold ? { bold: true } : {}) });
    }
  });
  return out;
}

/* ---- MW.565: calculation blocks on sheets, drawn as a table ----
 * A calc set { id 'calc-<n>', name, text } holds the lines of a calc block (`name = formula`, `# note`); a sheet holds calcBlocks:
 * [{ set, x?, y?, width? }]. The set's text is never evaluated here: doc-template.js calcRows hands it to the calc sheet engine and
 * this only draws what came back, { rows: [{ name, formula, text, error } | { note }], error }, so the table is worked out again on every draw.
 *   cleanCalcSet(raw) → { id, name, text }        cleanCalcPlaced(raw) → [{ set, x?, y?, width? }]
 *   layOutCalc(set, calc, { width, height, size, measure }) → { width, height (used, mm), lines [{ s, dx, dy, size, bold, align }], rules [{ pts, w, g }], overflow (rows left out) }
 *   calcItems(layout, { x, y }) → sheet items (text and line)   y = the top of the block
 */
export const MAX_CALC_SETS = 20, CALC_W = 120, MAX_CALC_TEXT = 4000;
export function cleanCalcSet(raw) {
  return {
    id: /^calc-\d{1,4}$/.test(String(raw?.id || '')) ? String(raw.id) : '',
    name: oneLine(raw?.name, MAX_SET_NAME),
    text: String(raw?.text ?? '').replace(/\r\n?/g, '\n').replace(CTRL, ' ').slice(0, MAX_CALC_TEXT),
  };
}
export function cleanCalcPlaced(raw) {
  return (Array.isArray(raw) ? raw : []).slice(0, MAX_PLACED).filter((p) => /^calc-\d{1,4}$/.test(String(p?.set || ''))).map((p) => ({
    set: String(p.set), ...placeOf(p), ...(Number(p.width) > 0 ? { width: mm(p.width, 40, 1200) } : {}),
  }));
}
export function layOutCalc(set, calc, { width = CALC_W, height = 1e6, size = 7, measure = estimate } = {}) {
  const W = Math.max(40, width), pad = 1.2, cw = [W * 0.26, W * 0.4, W * 0.34], cx = [0, cw[0], cw[0] + cw[1]];
  const lead = leadOf(size), head = leadOf(size + 1.5);
  const lines = [], rules = [];
  let y = 0, overflow = 0;
  const title = wrapText(set?.name || '', W - 2 * pad, size + 1.5, measure, true);
  title.forEach((s) => { lines.push({ s, dx: pad, dy: y + (size + 1.5) * PT_MM, size: size + 1.5, bold: true, align: 'left' }); y += head; });
  y += 0.6;
  const rows = calc?.rows || [];
  const rowRules = [y];
  if (calc?.error && !rows.length) {
    wrapText(calc.error, W - 2 * pad, size, measure).forEach((s) => { lines.push({ s, dx: pad, dy: y + size * PT_MM, size, bold: false, align: 'left' }); y += lead; });
    rowRules.push(y);
  }
  let drawn = 0;
  for (const r of rows) {
    const cells = r.note !== undefined
      ? [wrapText(r.note, W - 2 * pad, size, measure), [], []]
      : [wrapText(r.name, cw[0] - 2 * pad, size, measure), wrapText(r.formula, cw[1] - 2 * pad, size, measure), wrapText(r.error ? '?  ' + r.error : r.text || '', cw[2] - 2 * pad, size, measure)];
    const h = Math.max(...cells.map((c) => c.length)) * lead + 1.2;
    if (y + h > height + 1e-9) { overflow = rows.length - drawn; break; }
    cells.forEach((c, k) => c.forEach((s, i) => lines.push({ s, dx: cx[k] + pad, dy: y + 0.6 + (i * lead) + size * PT_MM, size, bold: r.note !== undefined, align: 'left' })));
    y += h; rowRules.push(y); drawn++;
  }
  const bottom = y;
  for (const at of rowRules) rules.push({ pts: [[0, at], [W, at]], w: 0.1, g: 0.4 });
  rules.push({ pts: [[0, 0], [W, 0]], w: 0.25, g: 0 }, { pts: [[0, bottom], [W, bottom]], w: 0.25, g: 0 });
  if (rows.some((r) => r.note === undefined)) for (const at of [cx[1], cx[2]]) rules.push({ pts: [[at, rowRules[0]], [at, bottom]], w: 0.1, g: 0.4 });
  return { width: W, height: bottom, lines, rules, overflow };
}
export function calcItems(layout, { x = 0, y = 0 } = {}) {
  const out = layout.rules.map((r) => ({ t: 'line', pts: r.pts.map(([a, b]) => [x + a, y - b]), w: r.w, g: r.g }));
  for (const l of layout.lines) out.push({ t: 'text', s: l.s, x: x + l.dx, y: y - l.dy, size: l.size, align: 'left', ...(l.bold ? { bold: true } : {}) });
  return out;
}
