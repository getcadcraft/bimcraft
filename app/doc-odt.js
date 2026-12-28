/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — OpenDocument markup and style names; nothing here is read by a person. */
/**
 * doc-odt.js — a document's blocks (doc-template.js parseMarkdown) as an OpenDocument text file, .odt (MW.1477).
 * No library: the package is written from the OASIS OpenDocument 1.2 description (part 3, packages; part 1, content) with bcf.js's
 * zip (stored entries, no extra field, no data descriptor): `mimetype` first, then META-INF/manifest.xml, content.xml, styles.xml,
 * meta.xml and Pictures/… for any picture. DOM-free; doc-test.mjs unzips it and reads it back.
 *
 *   docOdt(blocks, { title, creator, created, paper: 'a4' | 'letter' }) → Uint8Array
 * The look follows doc-docx.js (fonts, heading sizes, single grey table borders, repeated header row, 2 cm margins).
 * Blocks: h, p, quote, hr, pagebreak, ul, ol, table, image; an unknown kind is written as its plain text. Beyond what a template
 * prints today it takes: runs with u (underline) or href (a link), a list item { runs, sub: { t, items } } (nesting),
 * table.spans (rows as printed, header first: { r, c, cols } merges), and { t: 'image', data, width, height, alt } (cm).
 */
import { zip } from './bcf.js';

const MIME = 'application/vnd.oasis.opendocument.text';
export const ODT_MIME = MIME;
const enc = new TextEncoder();
/** Text for XML: the five entities, and characters XML 1.0 does not allow dropped. */
const x = (s) => String(s ?? '').replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const NS = ['office:office', 'style:style', 'text:text', 'table:table', 'draw:drawing', 'fo:xsl-fo-compatible', 'svg:svg-compatible', 'meta:meta']
  .map((p) => { const [a, urn] = p.split(':'); return `xmlns:${a}="urn:oasis:names:tc:opendocument:xmlns:${urn}:1.0"`; }).join(' ')
  + ' xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:dc="http://purl.org/dc/elements/1.1/"';
const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';

const PAPER = { a4: [21, 29.7], letter: [21.59, 27.94] };
const MARGIN = 2;   // cm, as the .docx (1134 twips) and the PDF (20 mm)

/**
 * The runs of one paragraph. OpenDocument collapses white space, so the second and later spaces of a run (and a space that starts
 * or ends the paragraph) are <text:s/>; a tab is <text:tab/> and a new line <text:line-break/>. `space` carries across runs.
 */
function inlineXml(runs, base = {}) {
  const list = (runs || []).map((r) => ({ ...base, ...r, s: String(r?.s ?? '').replace(/\r\n?/g, '\n') })).filter((r) => r.s);
  let space = true;
  return list.map((r, i) => {
    let out = '', text = '', n = 0;
    const flushText = () => { out += x(text); text = ''; };
    const flushSpaces = () => { if (n) { flushText(); out += n > 1 ? `<text:s text:c="${n}"/>` : '<text:s/>'; n = 0; } };
    const last = i === list.length - 1;
    for (let k = 0; k < r.s.length; k++) {
      const c = r.s[k];
      if (c === ' ') {
        if (space || (last && k === r.s.length - 1)) n++; else { text += ' '; space = true; }
        continue;
      }
      flushSpaces();
      if (c === '\t') { flushText(); out += '<text:tab/>'; space = false; } else if (c === '\n') { flushText(); out += '<text:line-break/>'; space = true; } else { text += c; space = false; }
    }
    flushSpaces(); flushText();
    const style = (r.b ? 'B' : '') + (r.i ? 'I' : '') + (r.u ? 'U' : '') + (r.code ? 'C' : '');
    if (style) out = `<text:span text:style-name="T${style}">${out}</text:span>`;
    if (r.href && /^(https?:|mailto:)/i.test(r.href)) out = `<text:a xlink:type="simple" xlink:href="${x(r.href)}">${out}</text:a>`;
    return out;
  }).join('');
}
const para = (inner, style = 'Standard') => `<text:p text:style-name="${style}">${inner}</text:p>`;

/** A list and its nested lists. */
function listXml(b, nested = false) {
  const items = (b.items || []).map((it) => {
    const runs = Array.isArray(it) ? it : it?.runs;
    const sub = !Array.isArray(it) && it?.sub ? listXml(it.sub, true) : '';
    return '<text:list-item>' + para(inlineXml(runs), 'ListItem') + sub + '</text:list-item>';
  }).join('');
  if (!items) return '';
  return `<text:list${nested ? '' : ` text:style-name="${b.t === 'ol' ? 'LNumber' : 'LBullet'}"`}>${items}</text:list>`;
}

function tableXml(b, n, width) {
  const all = [b.head || [], ...(b.rows || [])];
  const cols = Math.max(1, ...all.map((r) => r.length));
  const covered = new Set(), spans = new Map();
  for (const s of b.spans || []) {
    const wide = Math.min(cols - s.c, s.cols);
    if (!(wide > 1) || covered.has(s.r + ':' + s.c)) continue;
    spans.set(s.r + ':' + s.c, wide);
    for (let j = 1; j < wide; j++) covered.add(s.r + ':' + (s.c + j));
  }
  const row = (cells, i) => {
    const head = i === 0;
    let out = '<table:table-row>';
    for (let j = 0; j < cols; j++) {
      if (covered.has(i + ':' + j)) { out += '<table:covered-table-cell/>'; continue; }
      const align = b.align?.[j] === 'c' ? 'C' : !head && b.align?.[j] === 'r' ? 'R' : 'L';
      const wide = spans.get(i + ':' + j);
      out += `<table:table-cell table:style-name="Cell" office:value-type="string"${wide ? ` table:number-columns-spanned="${wide}"` : ''}>`
        + para(inlineXml(cells[j], head ? { b: true } : {}), 'Cell' + align) + '</table:table-cell>';
    }
    return out + '</table:table-row>';
  };
  return {
    styles: `<style:style style:name="Table${n}" style:family="table"><style:table-properties style:width="${width.toFixed(3)}cm" table:align="margins"/></style:style>`
      + `<style:style style:name="Table${n}.col" style:family="table-column"><style:table-column-properties style:column-width="${(width / cols).toFixed(3)}cm"/></style:style>`,
    xml: `<table:table table:name="Table${n}" table:style-name="Table${n}"><table:table-column table:style-name="Table${n}.col" table:number-columns-repeated="${cols}"/>`
      + '<table:table-header-rows>' + row(all[0], 0) + '</table:table-header-rows>'
      + all.slice(1).map((r, i) => row(r, i + 1)).join('') + '</table:table>',
  };
}

/** PNG or JPEG: { type, ext, w, h } in pixels, or null. */
function pictureInfo(d) {
  if (!d || d.length < 24) return null;
  const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
  if (d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47) return { type: 'image/png', ext: 'png', w: dv.getUint32(16), h: dv.getUint32(20) };
  if (d[0] === 0xff && d[1] === 0xd8) {
    for (let p = 2; p + 9 < d.length;) {
      if (d[p] !== 0xff) return null;
      const m = d[p + 1];
      if (m === 0xff) { p++; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { type: 'image/jpeg', ext: 'jpg', w: dv.getUint16(p + 7), h: dv.getUint16(p + 5) };
      p += 2 + dv.getUint16(p + 2);
    }
  }
  return null;
}

/** The plain text a block of an unknown kind holds. */
function plain(v) {
  if (v == null || ArrayBuffer.isView(v)) return '';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.map(plain).filter(Boolean).join(v.every((r) => r && typeof r.s === 'string') ? '' : ' ');
  if (typeof v === 'object') return typeof v.s === 'string' ? v.s : Object.entries(v).filter(([k]) => k !== 't').map(([, y]) => plain(y)).filter(Boolean).join(' ');
  return String(v);
}

function body(blocks, width) {
  const out = [], styles = [], pictures = [];
  let tables = 0, breakNext = false;
  /** A page break is a paragraph style with fo:break-before: an empty one, so the block after it starts the new page. */
  for (const b of blocks || []) {
    if (b.t === 'pagebreak') { if (breakNext) out.push(para('', 'PageBreak')); breakNext = true; continue; }
    if (breakNext) { out.push(para('', 'PageBreak')); breakNext = false; }
    if (b.t === 'h') {
      const n = Math.min(4, Math.max(1, b.level || 1));
      out.push(`<text:h text:style-name="Heading_20_${n}" text:outline-level="${n}">${inlineXml(b.runs)}</text:h>`);
    } else if (b.t === 'p') out.push(para(inlineXml(b.runs)));
    else if (b.t === 'quote') out.push(para(inlineXml(b.runs, { i: true }), 'Quote'));
    else if (b.t === 'hr') out.push(para('', 'Rule'));
    else if (b.t === 'ul' || b.t === 'ol') out.push(listXml(b));
    else if (b.t === 'table') {
      const t = tableXml(b, ++tables, width);
      styles.push(t.styles);
      out.push(t.xml, para(''));
    } else if (b.t === 'image' && pictureInfo(b.data)) {
      const info = pictureInfo(b.data);
      const name = `Pictures/image${pictures.length + 1}.${info.ext}`;
      pictures.push({ name, data: b.data, type: info.type });
      // the size asked for, else 96 pixels to the inch; never wider than the text
      let w = b.width > 0 ? b.width : info.w * 2.54 / 96;
      let h = b.height > 0 ? b.height : w * (info.h / info.w || 1);
      if (w > width) { h *= width / w; w = width; }
      out.push(para(`<draw:frame draw:name="Picture${pictures.length}" draw:style-name="Frame" text:anchor-type="as-char" svg:width="${w.toFixed(3)}cm" svg:height="${h.toFixed(3)}cm">`
        + `<draw:image xlink:href="${name}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/>`
        + (b.alt ? `<svg:title>${x(b.alt)}</svg:title>` : '') + '</draw:frame>'));
    } else {
      const s = b.t === 'image' ? String(b.alt || '') : plain(b);
      if (s) out.push(para(inlineXml([{ s }])));
    }
  }
  if (breakNext) out.push(para('', 'PageBreak'));
  return { xml: out.join(''), styles: styles.join(''), pictures };
}

const pt = (n) => `${n}pt`;
function paraStyle(name, pp = '', tp = '', extra = '') {
  return `<style:style style:name="${name}" style:family="paragraph" style:parent-style-name="Standard"${extra}>`
    + (pp ? `<style:paragraph-properties ${pp}/>` : '') + (tp ? `<style:text-properties ${tp}/>` : '') + '</style:style>';
}
const bold = 'fo:font-weight="bold" style:font-weight-asian="bold" style:font-weight-complex="bold"';
const size = (n) => `fo:font-size="${pt(n)}" style:font-size-asian="${pt(n)}" style:font-size-complex="${pt(n)}"`;

function listStyle(name, numbered) {
  const levels = [];
  for (let l = 1; l <= 10; l++) {
    const left = (l * 1).toFixed(2);
    const align = `<style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" text:list-tab-stop-position="${left}cm" fo:text-indent="-0.75cm" fo:margin-left="${left}cm"/></style:list-level-properties>`;
    levels.push(numbered
      ? `<text:list-level-style-number text:level="${l}" style:num-format="1" style:num-suffix=".">${align}</text:list-level-style-number>`
      : `<text:list-level-style-bullet text:level="${l}" text:bullet-char="${l % 2 ? '•' : '◦'}">${align}</text:list-level-style-bullet>`);
  }
  return `<text:list-style style:name="${name}">${levels.join('')}</text:list-style>`;
}

function stylesXml(paper) {
  const [w, h] = PAPER[paper] || PAPER.a4;
  const headings = [1, 2, 3, 4].map((n) => `<style:style style:name="Heading_20_${n}" style:display-name="Heading ${n}" style:family="paragraph" style:parent-style-name="Standard" style:next-style-name="Standard" style:default-outline-level="${n}">`
    + `<style:paragraph-properties fo:margin-top="${pt([0, 18, 14, 10, 8][n])}" fo:margin-bottom="${pt([0, 8, 6, 4, 3][n])}" fo:keep-with-next="always"/>`
    + `<style:text-properties ${bold} ${size([0, 18, 14, 12, 11][n])}/></style:style>`).join('');
  return HEAD + `<office:document-styles ${NS} office:version="1.2">`
    + '<office:styles>'
    + `<style:default-style style:family="paragraph"><style:paragraph-properties fo:margin-top="0pt" fo:margin-bottom="6pt" fo:line-height="110%"/><style:text-properties style:font-name="Calibri" fo:font-family="Calibri" ${size(10.5)} fo:language="en" fo:country="US"/></style:default-style>`
    + '<style:style style:name="Standard" style:family="paragraph" style:class="text"/>' + headings
    + listStyle('LBullet', false) + listStyle('LNumber', true)
    + '</office:styles>'
    + `<office:automatic-styles><style:page-layout style:name="Page"><style:page-layout-properties fo:page-width="${w}cm" fo:page-height="${h}cm" style:print-orientation="portrait" fo:margin-top="${MARGIN}cm" fo:margin-bottom="${MARGIN}cm" fo:margin-left="${MARGIN}cm" fo:margin-right="${MARGIN}cm"/></style:page-layout></office:automatic-styles>`
    + '<office:master-styles><style:master-page style:name="Standard" style:page-layout-name="Page"/></office:master-styles></office:document-styles>';
}

const FONTS = '<office:font-face-decls><style:font-face style:name="Calibri" svg:font-family="Calibri" style:font-family-generic="swiss"/><style:font-face style:name="Courier New" svg:font-family="&apos;Courier New&apos;" style:font-family-generic="modern" style:font-pitch="fixed"/></office:font-face-decls>';

function contentStyles() {
  const cell = 'fo:margin-top="0pt" fo:margin-bottom="0pt"';
  let out = paraStyle('ListItem', 'fo:margin-bottom="3pt"')
    + paraStyle('Quote', 'fo:margin-left="1cm"')
    + paraStyle('Rule', 'fo:border-bottom="0.75pt solid #000000" fo:padding-bottom="1pt"')
    + paraStyle('PageBreak', 'fo:break-before="page" fo:margin-bottom="0pt"')
    + paraStyle('CellL', cell) + paraStyle('CellC', cell + ' fo:text-align="center"') + paraStyle('CellR', cell + ' fo:text-align="end"')
    + '<style:style style:name="Cell" style:family="table-cell"><style:table-cell-properties fo:border="0.5pt solid #808080" fo:padding-left="0.14cm" fo:padding-right="0.14cm" fo:padding-top="0cm" fo:padding-bottom="0cm"/></style:style>'
    + '<style:style style:name="Frame" style:family="graphic"><style:graphic-properties style:vertical-pos="top" style:vertical-rel="baseline"/></style:style>';
  // one text style for each mix of bold, italic, underline and code
  for (let m = 1; m < 16; m++) {
    const on = ['B', 'I', 'U', 'C'].filter((_, k) => m & (1 << k));
    const tp = [on.includes('B') ? bold : '', on.includes('I') ? 'fo:font-style="italic" style:font-style-asian="italic" style:font-style-complex="italic"' : '',
      on.includes('U') ? 'style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"' : '',
      on.includes('C') ? 'style:font-name="Courier New"' : ''].filter(Boolean).join(' ');
    out += `<style:style style:name="T${on.join('')}" style:family="text"><style:text-properties ${tp}/></style:style>`;
  }
  return out;
}

export function docOdt(blocks, { title = '', creator = 'BimCraft', created = new Date(), paper = 'a4' } = {}) {
  const when = new Date(created).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const [pw] = PAPER[paper] || PAPER.a4;
  const b = body(blocks, pw - 2 * MARGIN);
  const content = HEAD + `<office:document-content ${NS} office:version="1.2">${FONTS}<office:automatic-styles>${contentStyles()}${b.styles}</office:automatic-styles>`
    + `<office:body><office:text>${b.xml}</office:text></office:body></office:document-content>`;
  const meta = HEAD + `<office:document-meta ${NS} office:version="1.2"><office:meta><meta:generator>BimCraft</meta:generator><dc:title>${x(title)}</dc:title>`
    + `<meta:initial-creator>${x(creator)}</meta:initial-creator><dc:creator>${x(creator)}</dc:creator><meta:creation-date>${when}</meta:creation-date><dc:date>${when}</dc:date></office:meta></office:document-meta>`;
  const parts = [
    { name: 'content.xml', type: 'text/xml', data: enc.encode(content) },
    { name: 'styles.xml', type: 'text/xml', data: enc.encode(stylesXml(paper)) },
    { name: 'meta.xml', type: 'text/xml', data: enc.encode(meta) },
    ...b.pictures,
  ];
  const entry = (path, type, extra = '') => `<manifest:file-entry manifest:full-path="${path}" manifest:media-type="${type}"${extra}/>`;
  const manifest = HEAD + '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">'
    + entry('/', MIME, ' manifest:version="1.2"') + parts.map((p) => entry(p.name, p.type)).join('') + '</manifest:manifest>';
  return zip([
    { name: 'mimetype', data: enc.encode(MIME) },   // first, stored: how a program knows the file without unpacking it
    { name: 'META-INF/manifest.xml', data: enc.encode(manifest) },
    ...parts.map(({ name, data }) => ({ name, data })),
  ]);
}
