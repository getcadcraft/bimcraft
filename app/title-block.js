/* SPDX-License-Identifier: Apache-2.0 */
// title-block.js — a sheet's frame and title block as drawing items (0.9 SU.1123, session bim-views-09; sheet-formats.js has the data). 0.9 D8.17: or the person's own SVG design (title-svg.js).
import { svgTitleItems, parseTitleSvg, fieldKey } from './title-svg.js';
const PT = 25.4 / 72, CHAR = 0.52;   // the same rule as sheet-notes.js perLine: a character is about 0.52 of the size wide (points to mm)
/** Words that fit a cell: the size goes down in tenths to 60 % of itself, then the words are cut with "…". → { s, size, cut } (words that already fit come back as they were). */
export function fitText(s, width, size, minFrac = 0.6) {
  s = String(s ?? '');
  const wide = (sz) => s.length * sz * PT * CHAR;
  if (!(width > 0) || wide(size) <= width) return { s, size, cut: false };
  for (let k = 1; k <= 4; k++) { const sz = Math.round(size * (1 - 0.1 * k) * 100) / 100; if (sz >= size * minFrac - 1e-9 && wide(sz) <= width) return { s, size: sz, cut: false }; }
  const sz = Math.round(size * minFrac * 100) / 100, n = Math.max(1, Math.floor(width / (sz * PT * CHAR)));
  return { s: n >= s.length ? s : s.slice(0, Math.max(0, n - 1)) + '…', size: sz, cut: true };
}
/** A logo's box in a space `w` wide, at most `maxH` high, keeping its shape → { w, h } mm. */
export function logoFit(logo, w, maxH) {
  const k = Math.min(w / logo.w, maxH / logo.h);
  return { w: logo.w * k, h: logo.h * k };
}
const logoItem = (logo, x, y, w, h) => ({ t: 'image', image: null, w: logo.w, h: logo.h, opacity: 1, href: logo.image, name: '', logo: true, m: [w / logo.w, 0, 0, -h / logo.h, x, y + h] });   // drawn by the sheet's SVG and PDF writers; the PDF takes the decoded picture from logo-image.js
const ROW_H = 5, HEAD_H = 4.5;
/**
 * A title block's lines and words on a sheet, and the room left for the views. `fields` = the values a sheet holds ({ key: text });
 * `labels` (key → words) names the built-in fields in the page's language.
 */
export function titleBlockItems(tb, { PW, PH, margin = 10, number = '', title = '', project: pj = '', date = '', fields = {}, labels = {}, madeWith = '', info = {}, revisions = [] }) {
  // 0.13 MW.83: `info` = the project's information as printed ({ 'client.name': text }, project-info.js infoMap); a title block word {{@client.name}} takes it
  // unless the sheet typed its own value under that key (a sheet's own value wins, so no existing sheet changes)
  const typed = (k, v) => k[0] !== '@' || (v !== '' && v !== null && v !== undefined);   // only the project's own words fall back; every other field is as before
  fields = { ...Object.fromEntries(Object.entries(info).map(([k, v]) => ['@' + k, v])), ...Object.fromEntries(Object.entries(fields).filter(([k, v]) => typed(k, v))) };
  const m = margin, items = [], cut = [], logo = tb?.logo && tb.logo.image && tb.logo.w > 0 && tb.logo.h > 0 ? tb.logo : null;
  const put = (key, f) => { if (f.cut && !cut.includes(key)) cut.push(key); return f; };
  if (tb?.place === 'svg') {   // 0.9 D8.17: the design is the whole frame and block; {{drawing-name}} / {{number}} are the sheet's own, the rest the words typed per sheet
    const p = parseTitleSvg(tb.svg);
    if (p.ok) {
      const vals = { project: pj, date, number, title, ...Object.fromEntries(Object.entries(fields).map(([k, v]) => [fieldKey(k), v])) };
      return svgTitleItems(p, { PW, PH, margin: m, vals });
    }
  }
  items.push({ t: 'line', pts: [[m, m], [PW - m, m], [PW - m, PH - m], [m, PH - m], [m, m]], w: 0.5, g: 0 });
  const vals = { project: pj, date, ...fields };
  if (!tb || tb.place !== 'right') {
    const strip = tb?.size || 18;
    items.push({ t: 'line', pts: [[m, m + strip], [PW - m, m + strip]], w: 0.35, g: 0 });
    items.push({ t: 'line', pts: [[PW - m - 40, m], [PW - m - 40, m + strip]], w: 0.35, g: 0 });
    items.push({ t: 'text', s: number, x: PW - m - 20, y: m + strip / 3, size: 18, bold: true });
    let lx = m + 4;
    if (logo) { const b = logoFit(logo, strip * 3, strip - 4); items.push(logoItem(logo, m + 2, m + 2 + (strip - 4 - b.h) / 2, b.w, b.h)); lx = m + 2 + b.w + 3; }
    const room0 = PW - m - 40 - 4 - lx;   // the title and the small line stop at the number box
    const tt = put('title', fitText(title, room0, 12));
    items.push({ t: 'text', s: tt.s, x: lx, y: m + strip * 0.55, size: tt.size, align: 'left', bold: true });
    const extra = (tb?.fields || []).filter((f) => vals[f.key]).map((f) => (f.label || labels[f.key] || f.key) + ': ' + vals[f.key]);   // i18n-ignore: "label: value"
    const sl = put('info', fitText([pj, date, ...extra, madeWith].filter(Boolean).join('    '), room0, 7));   // i18n-ignore: spacing between the strip's items
    items.push({ t: 'text', s: sl.s, x: lx, y: m + 4, size: sl.size, align: 'left', g: 0.25 });
    return { items, room: [m, m + strip, PW - m, PH - m], cut };
  }
  // a column on the right: the fields from the top, the title and the sheet number at the foot
  const cw = tb.size, x0 = PW - m - cw;
  items.push({ t: 'line', pts: [[x0, m], [x0, PH - m]], w: 0.35, g: 0 });
  let y = PH - m;
  const inner = cw - 4, foot = m + 34, fieldsH = (tb.fields || []).reduce((a, f) => a + (f.size === 'large' ? 16 : 11), 0), avail = PH - m - foot;
  let rows = tb.revisions > 0 ? (revisions || []).slice(0, tb.revisions) : [], lb = logo ? logoFit(logo, inner, 40) : null;
  const need = () => (lb ? lb.h + 2 : 0) + fieldsH + (rows.length ? HEAD_H + ROW_H * rows.length : 0);
  if (rows.length && need() > avail) {   // too tall: the rows go first (newest kept), then the logo gets smaller
    const before = rows.length;
    while (rows.length && need() > avail) rows = rows.slice(0, -1);
    if (rows.length < before) cut.push('revisions');
  }
  if (lb && need() > avail) { const room = avail - fieldsH - (rows.length ? HEAD_H + ROW_H * rows.length : 0) - 2; lb = room >= 6 ? logoFit(logo, inner, Math.min(40, room)) : null; }
  if (lb) { items.push(logoItem(logo, x0 + 2 + (inner - lb.w) / 2, y - 1 - lb.h, lb.w, lb.h)); y -= lb.h + 2; }
  for (const f of tb.fields || []) {
    const h = f.size === 'large' ? 16 : 11;
    y -= h;
    items.push({ t: 'line', pts: [[x0, y], [PW - m, y]], w: 0.18, g: 0 });
    items.push({ t: 'text', s: f.label || labels[f.key] || f.key, x: x0 + 2, y: y + h - 3.5, size: 5.5, align: 'left', g: 0.35 });
    const v = put(f.key, fitText(String(vals[f.key] ?? ''), inner, f.size === 'large' ? 10 : 8));
    items.push({ t: 'text', s: v.s, x: x0 + 2, y: y + 2.5, size: v.size, align: 'left', bold: f.size === 'large' });
  }
  items.push({ t: 'line', pts: [[x0, foot], [PW - m, foot]], w: 0.35, g: 0 });
  if (rows.length) {   // the last issues of this sheet above the title, newest first
    const top = foot + HEAD_H + ROW_H * rows.length, nx = x0 + 2 + 7 + 14;
    items.push({ t: 'line', pts: [[x0, top], [PW - m, top]], w: 0.18, g: 0 });
    items.push({ t: 'text', s: labels.revisions || 'Revisions', x: x0 + 2, y: top - HEAD_H + 1.2, size: 5.5, align: 'left', g: 0.35 });
    rows.forEach((r, k) => {
      const ry = top - HEAD_H - ROW_H * (k + 1);
      items.push({ t: 'text', s: String(r.letter ?? ''), x: x0 + 2, y: ry + 1.4, size: 6, align: 'left', bold: true });
      items.push({ t: 'text', s: String(r.date ?? ''), x: x0 + 9, y: ry + 1.4, size: 6, align: 'left' });
      const n = fitText(r.note ?? '', cw - 2 - (nx - x0) - 0, 6);
      if (n.cut && !cut.includes('revisions')) cut.push('revisions');
      items.push({ t: 'text', s: n.s, x: nx, y: ry + 1.4, size: n.size, align: 'left', g: 0.2 });
    });
  }
  const tt = put('title', fitText(title, inner, 10));
  items.push({ t: 'text', s: tt.s, x: x0 + 2, y: m + 24, size: tt.size, align: 'left', bold: true });
  items.push({ t: 'text', s: number, x: x0 + cw / 2, y: m + 8, size: 18, bold: true });
  if (madeWith) items.push({ t: 'text', s: madeWith, x: x0 + 2, y: m + 2, size: 5, align: 'left', g: 0.4 });
  return { items, room: [m, m, x0, PH - m], cut };
}
