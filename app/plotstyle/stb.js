/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — file field names; the words a person reads are plotstyle.* in the language file. */
/**
 * stb.js — named plot style tables (0.12 ORS3.2) and the files they travel in. DOM-free apart from the Compression / Decompression
 * streams the browser has (Node's zlib is used there): bin/test-stb.mjs runs it in Node.
 *
 * A colour table (plotstyle.js, .ctb) says what each of the 255 colours prints as. A NAMED table (.stb) is a list of styles with
 * names; a layer or an object names the style it plots with, whatever its colour:
 *   table = { name, named: true, description, styles: [ { name, description, ...pen } ], lwList?, ltScale? }
 *   pen   = plotstyle.js's pen (color, gray, screen, lw, lt, cap, join, fill)
 * The first style is always "Normal" (the object's own look). The drawing keeps its tables in doc.meta.plotStyles.tables beside the
 * colour ones. A layer names its style in layer.pstyle, an object in extended data CADCRAFT_PSTYLE ([[1000, name]]; absent = the
 * layer's). Which style an object plots with: its own, else its layer's, else Normal.
 *
 *   NORMAL · cleanNamedStyles(obj, name) · styleNames(table) · styleOf(table, name) → pen · setStyle(table, name, patch)
 *   addStyle(table, name, from?) · removeStyle(table, name) · renameStyle(table, from, to)
 *   objectStyle(e) · setObjectStyle(e, name|null) → entity · layerStyleName(doc, layerName) · usedStyleNames(doc)
 *   namedDoc(doc, table) · namedEntities(doc, table, iterable)       what plot.js hooks: the drawing as the table prints it
 *   writeTable(table) → Promise<Uint8Array> (.ctb or .stb by the table's kind) · readStb(bytes) → { ok, table } | { ok: false, error }
 *   readTableBytes(bytes) → colour or named (the one entry the Import button uses)
 *
 * FILES (0.13: laid out as AutoCAD 2027's own .ctb/.stb, which were compared field by field; see ctb.js). Header
 * `PIAFILEVERSION_2.0,CTBVER1|STBVER1,compress\r\npmzlibcodec` + Adler-32 of the compressed body, body length, compressed length
 * (little-endian), then a zlib text body: `description`, `aci_table` (colour tables: the 255 names only), `plot_style` (the pens:
 * 255 for a colour table, the styles for a named one), `custom_lineweight_table`. Each pen: color (−1 = the object's own, 0xC3RRGGBB =
 * assigned), color_policy (1 + 2 gray + 4 assigned colour), screen, lineweight (row of the table, 0 = the object's own), end_style,
 * join_style; a linetype and a fill style are written as the object's own. The reader also reads the layout CadCraft wrote before
 * 0.13 (pens inside aci_table, `lineweight_table`). docs/community-tests/DC.14-HAND.md.
 */
import { cleanPen, DEFAULT_PEN, applyPenWith, aciOf } from './plotstyle.js';
import { parseBlocks } from './ctb.js';
import { aciHex } from './doc.js';

export const NORMAL = 'Normal';
export const MAX_STYLES = 255;
export const PSTYLE_APP = 'CADCRAFT_PSTYLE';
const NAME_RE = /^[^\u0000-\u001f<>:"/\\|?*]{1,64}$/;
const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

export function cleanNamedStyles(obj, name) {
  const styles = [];
  const src = Array.isArray(obj.styles) ? obj.styles.slice(0, MAX_STYLES) : [];
  for (const s of src) {
    const nm = String(s?.name ?? '').trim();
    if (!NAME_RE.test(nm) || styles.some((x) => same(x.name, nm))) continue;
    styles.push({ name: nm, description: String(s.description ?? '').replace(/[\u0000-\u001f]+/g, ' ').slice(0, 255), ...cleanPen(s) });
  }
  const at = styles.findIndex((x) => same(x.name, NORMAL));
  if (at > 0) styles.unshift(...styles.splice(at, 1));
  if (at < 0) styles.unshift({ name: NORMAL, description: '', ...DEFAULT_PEN });
  const lwList = Array.isArray(obj.lwList) ? [...new Set(obj.lwList.filter((v) => Number.isFinite(v) && v >= 0 && v <= 2.11).map((v) => Math.round(v * 1000) / 1000))].sort((a, b) => a - b).slice(0, 40) : [];
  const ltScale = Number.isFinite(obj.ltScale) && obj.ltScale > 0 && obj.ltScale <= 100 && obj.ltScale !== 1 ? obj.ltScale : null;
  return { ok: true, table: { name, named: true, description: String(obj.description ?? '').replace(/[\u0000-\u001f]+/g, ' ').slice(0, 255), styles, ...(lwList.length ? { lwList } : {}), ...(ltScale ? { ltScale } : {}) } };
}

export const styleNames = (table) => (table?.named ? table.styles.map((s) => s.name) : []);
export function styleOf(table, name) {
  const s = table?.named ? table.styles.find((x) => same(x.name, name)) || table.styles[0] : null;
  return s ? { ...DEFAULT_PEN, ...s } : { ...DEFAULT_PEN };
}

/** Table edits return a new table through cleanNamedStyles' rules. */
const rebuild = (table, styles) => cleanNamedStyles({ ...table, styles }, table.name).table;
export function setStyle(table, name, patch) {
  return rebuild(table, table.styles.map((s) => (same(s.name, name) ? { ...s, ...cleanPen({ ...s, ...patch }), name: s.name, description: patch.description ?? s.description } : s)));
}
export function addStyle(table, name, from = null) {
  const nm = String(name).trim();
  if (!NAME_RE.test(nm) || table.styles.some((s) => same(s.name, nm)) || table.styles.length >= MAX_STYLES) return null;
  const base = from ? table.styles.find((s) => same(s.name, from)) : null;
  return rebuild(table, [...table.styles, { ...(base || { ...DEFAULT_PEN, description: '' }), name: nm }]);
}
export function removeStyle(table, name) {
  if (same(name, NORMAL)) return table;
  return rebuild(table, table.styles.filter((s) => !same(s.name, name)));
}
export function renameStyle(table, from, to) {
  const nm = String(to).trim();
  if (same(from, NORMAL) || !NAME_RE.test(nm) || table.styles.some((s) => same(s.name, nm) && !same(s.name, from))) return null;
  return rebuild(table, table.styles.map((s) => (same(s.name, from) ? { ...s, name: nm } : s)));
}

// ---------------------------------------------------------------------------
// Which style a layer and an object name

export function objectStyle(e) {
  const x = e?.xd?.[PSTYLE_APP];
  return Array.isArray(x) && x[0] && String(x[0][1]).trim() ? String(x[0][1]).trim().slice(0, 64) : '';
}
/** The entity with its own plot style set (name) or back to its layer's (null / ''). Returns a new entity object. */
export function setObjectStyle(e, name) {
  const xd = { ...(e.xd || {}) };
  if (name && String(name).trim() && !same(name, 'ByLayer')) xd[PSTYLE_APP] = [[1000, String(name).trim().slice(0, 64)]]; else delete xd[PSTYLE_APP];
  const o = { ...e };
  if (Object.keys(xd).length) o.xd = xd; else delete o.xd;
  return o;
}
/** The named table the drawing plots with now (the open sheet's, or the model's), or null when it plots with a colour table. */
export function activeNamedTable(doc) {
  const name = String((doc?.layout ? doc.layout.plotStyle : doc?.meta?.plotStyles?.model) || '').trim().replace(/\.(ctb|stb)$/i, '');
  const t = name ? (doc?.meta?.plotStyles?.tables || []).find((x) => same(x.name, name)) : null;
  return t?.named ? t : null;
}
/** Does the drawing plot by named styles (a layer or object names one, or the model or a sheet plots with a named table)? Then the file says so ($PSTYLEMODE 0). */
export function usesNamedStyles(doc) {
  const tables = doc?.meta?.plotStyles?.tables || [];
  const isNamed = (n) => { const nm = String(n || '').trim().replace(/\.(ctb|stb)$/i, ''); return !!nm && tables.some((t) => t.named && same(t.name, nm)); };
  if (isNamed(doc?.meta?.plotStyles?.model) || (doc?.layouts || []).some((l) => isNamed(l.plotStyle))) return true;
  if (![...(doc?.layers?.values?.() || [])].some((l) => l.pstyle) && !tables.some((t) => t.named)) return false;   // no table or layer style: not worth walking every object
  return usedStyleNames(doc).length > 0;
}
export const layerStyleName = (doc, layerName) => String(doc?.layers?.get?.(layerName)?.pstyle || '');

/** Every style name something in the drawing uses: [name] (layers, then objects in the model and the sheets). */
export function usedStyleNames(doc) {
  const out = new Set();
  for (const l of doc?.layers?.values?.() || []) if (l.pstyle) out.add(l.pstyle);
  const scan = (it) => { for (const e of it || []) { const n = objectStyle(e); if (n) out.add(n); } };
  scan(doc?.model?.values?.());
  for (const l of doc?.layouts || []) scan(l.entities?.values?.());
  return [...out];
}

// ---------------------------------------------------------------------------
// Printing with a named table: the layers take their style's colour, lineweight and linetype (so what a block shows on a layer follows),
// and an object with a style of its own takes that style's. (End, join and fill styles belong to colour tables.)

const penOut = (table, style, base, lw) => {
  const p = styleOf(table, style);
  const r = applyPenWith(table, p, base, lw);
  return { color: r.color, lw: p.lw !== null && p.lw >= 0 ? r.lw : null, lt: p.lt, changed: p.color !== null || p.gray || p.screen < 100 || p.lw !== null || p.lt !== null, lwSnap: r.lw };
};

export function namedDoc(doc, table) {
  if (!table?.named) return doc;
  const layers = new Map();
  for (const [k, l] of doc.layers) {
    const nm = l.pstyle;
    if (!nm || same(nm, NORMAL)) { layers.set(k, l); continue; }
    const base = l.color;
    const hex = typeof base === 'string' ? base : aciHexOf(base);
    const r = penOut(table, nm, hex, -3);
    layers.set(k, r.changed ? { ...l, color: r.color, ...(r.lw !== null ? { lineweight: r.lw } : {}), ...(r.lt ? { linetype: r.lt } : {}) } : l);
  }
  return Object.create(doc, { layers: { value: layers, enumerable: true } });
}
const aciHexOf = (c) => aciHex(c);

export function* namedEntities(doc, table, iterable) {
  for (const e of iterable) {
    const nm = objectStyle(e);
    if (!nm || same(nm, NORMAL) || !table.named) { yield e; continue; }
    const baseColor = e.color === null || e.color === undefined || e.color === 256 ? (doc.layers.get(e.layer)?.color ?? 7) : e.color;
    const hex = typeof baseColor === 'string' ? baseColor : baseColor === 0 ? 'ink' : aciHexOf(baseColor);
    const r = penOut(table, nm, hex, -3);
    if (!r.changed) { yield e; continue; }
    const o = { ...e };
    if (e.color === null || e.color === undefined || e.color === 256 || r.color !== (hex === 'ink' ? '#000000' : hex)) o.color = r.color;
    if (r.lw !== null) o.lw = r.lw;
    if (r.lt) o.lt = r.lt;
    yield o;
  }
}

// ---------------------------------------------------------------------------
// Files

// AutoCAD's own header (AutoCAD 2027's .ctb/.stb): this text, then three little-endian words: the Adler-32 of the compressed body,
// the body's length, the compressed length; then the zlib stream.
const HEADER = (named) => `PIAFILEVERSION_2.0,${named ? 'STBVER1' : 'CTBVER1'},compress\r\npmzlibcodec`;
const OWN = -1, ASSIGNED = 0xc3000000;   // -1 = the object's own colour (acad.ctb); 0xC3RRGGBB with color_policy bit 4 = an assigned colour
const POLICY_DITHER = 1, POLICY_GRAY = 2, POLICY_COLOR = 4;
const signed = (n) => n | 0;
const hexRgb = (h) => parseInt(h.slice(1), 16) & 0xffffff;
const ENDS = { butt: 0, square: 1, round: 2 }, JOINS = { miter: 0, bevel: 1, round: 2 };
const END_OBJ = 4, JOIN_OBJ = 5, FILL_OBJ = 73, LT_OBJ = 31;

async function deflate(u8) {
  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('deflate');
    const w = cs.writable.getWriter();
    w.write(u8).catch(() => {}); w.close().catch(() => {});
    const out = []; let n = 0;
    const r = cs.readable.getReader();
    for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; out.push(value); }
    const all = new Uint8Array(n); let p = 0; for (const c of out) { all.set(c, p); p += c.length; }
    return all;
  }
  const z = await import('node:zlib');
  return new Uint8Array(z.deflateSync(u8));
}

// the 27 rows of AutoCAD's own custom_lineweight_table (acad.ctb, AutoCAD 2027), written when the table has no list of its own
const ACAD_LWS = [0.05, 0.09, 0.1, 0.13, 0.15, 0.18, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.53, 0.6, 0.65, 0.7, 0.8, 0.9, 1, 1.06, 1.2, 1.4, 1.58, 2, 2.11];
const lwIndexList = (table) => [0, ...((table.lwList?.length ? table.lwList : ACAD_LWS).filter((v) => v > 0))];
const lwIndex = (list, lw) => { if (lw === null || lw === undefined) return 0; let best = 1; for (let i = 1; i < list.length; i++) if (Math.abs(list[i] - lw) < Math.abs(list[best] - lw)) best = i; return best; };

// AutoCAD writes strings with an opening quote only (name="Color_1) and numbers as 1.0, 0.5.
const str = (s) => '"' + String(s ?? '').replace(/[\r\n"]/g, ' ');
const dec = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));

function penLines(pen, name, desc, list) {
  const color = pen.color ? signed(ASSIGNED | hexRgb(pen.color)) : OWN;
  const policy = POLICY_DITHER | (pen.gray ? POLICY_GRAY : 0) | (pen.color ? POLICY_COLOR : 0);
  return [`  name=${str(name)}`, `  localized_name=${str(name)}`, `  description=${str(desc)}`, `  color=${color}`, ...(pen.color ? [`  mode_color=${color}`] : []), `  color_policy=${policy}`,
    '  physical_pen_number=0', '  virtual_pen_number=0', `  screen=${Number.isFinite(pen.screen) ? pen.screen : 100}`, '  linepattern_size=0.5', `  linetype=${LT_OBJ}`, '  adaptive_linetype=TRUE',
    `  lineweight=${lwIndex(list, pen.lw)}`, `  fill_style=${FILL_OBJ}`, `  end_style=${pen.cap ? ENDS[pen.cap] : END_OBJ}`, `  join_style=${pen.join ? JOINS[pen.join] : JOIN_OBJ}`];
}

/** The table's text in AutoCAD's own layout (see ctb.js): for a colour table, aci_table holds the 255 names and plot_style the pens. */
export function tableText(table) {
  const list = lwIndexList(table);
  const L = [`description=${str(table.description)}`, `aci_table_available=${table.named ? 'FALSE' : 'TRUE'}`, 'scale_factor=1.0', 'apply_factor=FALSE', 'custom_lineweight_display_units=0'];
  if (table.named) {
    L.push('plot_style{');
    table.styles.forEach((s, i) => { L.push(` ${i}{`, ...penLines(s, s.name, s.description, list), ' }'); });
    L.push('}');
  } else {
    L.push('aci_table{');
    for (let i = 0; i < 255; i++) L.push(` ${i}=${str('Color_' + (i + 1))}`);
    L.push('}', 'plot_style{');
    for (let i = 0; i < 255; i++) L.push(` ${i}{`, ...penLines({ ...DEFAULT_PEN, ...(table.pens?.[i + 1] || {}) }, 'Color_' + (i + 1), '', list), ' }');
    L.push('}');
  }
  L.push('custom_lineweight_table{');
  list.forEach((v, i) => L.push(` ${i}=${dec(v)}`));
  L.push('}');
  return L.join('\n') + '\n';
}

const latin1 = (s) => Uint8Array.from(s, (ch) => { const n = ch.codePointAt(0); return n < 256 ? n : 63; });   // the readers read latin1; anything else becomes ?
function adler32(u8) { let a = 1, b = 0; for (const x of u8) { a = (a + x) % 65521; b = (b + a) % 65521; } return ((b << 16) | a) >>> 0; }
const le32 = (n) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];

/** The bytes of a .ctb (colour table) or .stb (named table), laid out as AutoCAD writes them. */
export async function writeTable(table) {
  const text = latin1(tableText(table));
  const body = await deflate(text);
  const head = latin1(HEADER(!!table.named));
  const out = new Uint8Array(head.length + 12 + body.length);
  out.set(head, 0);
  out.set([...le32(adler32(body)), ...le32(text.length), ...le32(body.length)], head.length);
  out.set(body, head.length + 12);
  return out;
}

const num = (s, d = NaN) => { const v = Number(s); return Number.isFinite(v) ? v : d; };
const hex2 = (n) => n.toString(16).padStart(2, '0');

async function textOf(b) {
  const asText = (u8) => new TextDecoder('latin1').decode(u8);
  if (/plot_style|aci_table/.test(asText(b.subarray(0, Math.min(b.length, 200000))))) return asText(b);
  for (let i = 8; i < Math.min(b.length - 2, 600); i++) {
    if (b[i] !== 0x78 || ![0x01, 0x5e, 0x9c, 0xda].includes(b[i + 1])) continue;
    try {
      let u8;
      if (typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate');
        const w = ds.writable.getWriter();
        w.write(b.subarray(i)).catch(() => {}); w.close().catch(() => {});
        const out = []; let n = 0;
        const r = ds.readable.getReader();
        for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > 16 * 1024 * 1024) throw new Error('big'); out.push(value); }
        u8 = new Uint8Array(n); let p = 0; for (const c of out) { u8.set(c, p); p += c.length; }
      } else u8 = new Uint8Array((await import('node:zlib')).inflateSync(b.subarray(i), { maxOutputLength: 16 * 1024 * 1024 }));
      const t = asText(u8);
      if (/plot_style|aci_table/.test(t)) return t;
    } catch { /* keep looking */ }
  }
  return '';
}

/** The file's lineweight table: `custom_lineweight_table` in AutoCAD's own files, `lineweight_table` in those CadCraft wrote before 0.13. */
export const lwTableOf = (tree) => (tree.blocks.custom_lineweight_table || tree.blocks.lineweight_table)?.values || {};
/** AutoCAD's own layout (seen in AutoCAD 2027's acad/monochrome/Grayscale/Screening .ctb and .stb): `custom_lineweight_table`, and
 *  `color_policy` says what `color` means. CadCraft's earlier files have neither rule. */
export const isAcadLayout = (tree) => !!tree.blocks.custom_lineweight_table;

/** A pen from a block's values; `lw` = the lineweight table; `acad` = AutoCAD's own layout (isAcadLayout). */
export function penFromValues(v, lw, acad = false) {
  const pen = {};
  const c = num(v.color), policy = num(v.color_policy);
  const u = Number.isFinite(c) ? c >>> 0 : null;
  // AutoCAD: color_policy bit 4 = an assigned colour (the low 24 bits, 0xRRGGBB; monochrome.ctb has 0xFF000000), bit 2 = print as gray.
  // CadCraft's earlier files: −1 and 0xC3?????? = the object's own colour, anything else (0xC2RRGGBB) assigned.
  const assigned = acad && Number.isFinite(policy) ? (policy & 4) !== 0 : u !== null && u !== 0xffffffff && (u >>> 24) !== 0xc3;
  if (assigned && u !== null) pen.color = '#' + hex2((u >>> 16) & 255) + hex2((u >>> 8) & 255) + hex2(u & 255);
  if (acad && Number.isFinite(policy) && (policy & 2)) pen.gray = true;
  const sc = num(v.screen);
  if (Number.isFinite(sc) && sc >= 0 && sc < 100) pen.screen = Math.round(sc);
  const li = num(v.lineweight);
  if (Number.isInteger(li) && li > 0 && lw[li] !== undefined) { const mm = num(lw[li]); if (Number.isFinite(mm) && mm >= 0) pen.lw = Math.round(mm * 1000) / 1000; }
  const es = num(v.end_style), js = num(v.join_style);
  if (es === 0) pen.cap = 'butt'; else if (es === 1) pen.cap = 'square'; else if (es === 2) pen.cap = 'round';
  if (js === 0) pen.join = 'miter'; else if (js === 1) pen.join = 'bevel'; else if (js === 2) pen.join = 'round';
  return pen;
}

/** A named table file (.stb). error: 'not_stb' (nothing readable) · 'colour' (a colour table: ctb.js reads it) · 'big'. */
export async function readStb(input) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input || []);
  if (b.length < 20 || b.length > 8 * 1024 * 1024) return { ok: false, error: b.length > 8 * 1024 * 1024 ? 'big' : 'not_stb' };
  let text;
  try { text = await textOf(b); } catch { text = ''; }
  if (!text) return { ok: false, error: 'not_stb' };
  const tree = parseBlocks(text);
  const ps = tree.blocks.plot_style;
  // an AutoCAD .ctb keeps its pens in plot_style too, and says aci_table_available=TRUE: that is a colour table
  if (!ps || /^true$/i.test(String(tree.values.aci_table_available ?? '').trim())) return { ok: false, error: tree.blocks.aci_table ? 'colour' : 'not_stb' };
  const lw = lwTableOf(tree), acad = isAcadLayout(tree);
  const styles = [];
  for (const [k, blk] of Object.entries(ps.blocks).sort((a, c) => Number(a[0]) - Number(c[0]))) {
    if (!Number.isInteger(Number(k))) continue;
    const name = String(blk.values.name ?? blk.values.localized_name ?? '').trim();
    if (!name) continue;
    styles.push({ name, description: String(blk.values.description ?? '').slice(0, 255), ...cleanPen(penFromValues(blk.values, lw, acad)) });
  }
  if (!styles.length) return { ok: false, error: 'not_stb' };
  const r = cleanNamedStyles({ name: 'stb', named: true, description: String(tree.values.description ?? '').slice(0, 200), styles }, 'stb');
  return r.ok ? { ok: true, table: r.table, notes: ['colour_order', 'lineweight_zero', 'not_read'] } : { ok: false, error: 'not_stb' };
}

/** Either kind: { ok, table, kind: 'colour' | 'named', notes } or { ok: false, error }. */
export async function readTableBytes(bytes, readCtb) {
  const named = await readStb(bytes);
  if (named.ok) return { ...named, kind: 'named' };
  if (named.error === 'big') return named;
  const c = await readCtb(bytes);
  return c.ok ? { ...c, kind: 'colour' } : c;
}

export { aciOf };
