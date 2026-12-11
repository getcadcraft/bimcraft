/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person. */
/**
 * view-picture.js — MW.572: `views_list`, `view_picture` and `issue_picture` for a connected assistant (BimCraft's own module).
 *
 * `view_picture` draws a level's plan, a section, an elevation or a sheet through the SAME code the Sheets dialog and the PDF use
 * (res-ui.js sheetInput → res-sheets.js composeSheet → print-style.js printSheets → sheetSvg), then draws that SVG to an offscreen
 * canvas at the asked size. The person's view does not change, no tab opens, nothing is added to undo.
 *   view: { level } | { section } | { elevation } | { sheet }  (none = the plan on screen)
 *   maxSize 200–1600 px on the long side (default 1200) · region [x1, y1, x2, y2] in the view's own units (model mm for a plan,
 *   section or elevation; sheet mm from the bottom left for a sheet) → that window at the full maxSize.
 *
 * `issue_picture`: BimCraft's issues are BCF topics whose views keep a stored snapshot (a picture of the 3D view when the view was
 * saved); there is no separate markup layer. Drawing the issue's view afresh would move the person's 3D view, so the stored
 * snapshot comes back, with the issue's title, status and the GlobalIds the view points at.
 *
 * DOM-free parts (names, matching, sizes, the region → pixels maths, the SVG's view box) are exported for Node tests.
 *   viewPictureTools(C, host, { toolResult }) → tool definitions for C.tool()
 *     host: { input() → sheetInput | null, opts() → { paper, units, project, date, info }, levels() → [{ name, guid }],
 *             sections() → [{ name, ref }], sheets() → readSheets, formats() → readFormats, onScreen() → level guid | null,
 *             issues() → BCF topics, print(sheets) → the pen table's printSheets, units() }
 */
export const MIN_SIZE = 200, MAX_SIZE = 1600, DEFAULT_SIZE = 1200;
const EDGE = 4, TOP = 14;   // mm of paper kept round a view in a picture (TOP: below it, where its title and scale are)

const lc = (s) => String(s ?? '').trim().toLowerCase();
const asNum = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);

/** The size asked for, kept in 200–1600 (a number or numeric text; anything else → the default). */
export function cleanMaxSize(v) { return Math.round(Math.min(MAX_SIZE, Math.max(MIN_SIZE, asNum(v, DEFAULT_SIZE)))); }

/** Pixels for a box of w × h paper (or model) units: the long side is `maxSize`. */
export function pictureSize(w, h, maxSize) {
  const m = cleanMaxSize(maxSize), long = Math.max(w, h);
  if (!(long > 0)) return [m, m];
  return [Math.max(1, Math.round((w / long) * m)), Math.max(1, Math.round((h / long) * m))];
}

/** A region [x1, y1, x2, y2] (any corner order) → a clean { x0, y0, x1, y1 } or null. */
export function cleanRegion(r) {
  if (r === undefined || r === null) return null;
  if (!Array.isArray(r) || r.length !== 4 || !r.every((v) => typeof v === 'number' && Number.isFinite(v))) throw new Error('region is [x1, y1, x2, y2]: four numbers, in the view\'s own units.');
  const b = { x0: Math.min(r[0], r[2]), y0: Math.min(r[1], r[3]), x1: Math.max(r[0], r[2]), y1: Math.max(r[1], r[3]) };
  if (!(b.x1 - b.x0 > 0 && b.y1 - b.y0 > 0)) throw new Error('region has no area: give two different corners.');
  return b;
}

/** A model-units box → sheet millimetres for a view placed at `box` (sheet mm) at 1:ratio, whose model box is `bb`. */
export function modelToSheet(bb, box, ratio, b) {
  const f = (x, y) => [box[0] + (x - bb.x0) / ratio, box[1] + (y - bb.y0) / ratio];
  const [x0, y0] = f(b.x0, b.y0), [x1, y1] = f(b.x1, b.y1);
  return { x0, y0, x1, y1 };
}
/** The reverse: sheet mm → model units. */
export function sheetToModel(bb, box, ratio, b) {
  const f = (x, y) => [bb.x0 + (x - box[0]) * ratio, bb.y0 + (y - box[1]) * ratio];
  const [x0, y0] = f(b.x0, b.y0), [x1, y1] = f(b.x1, b.y1);
  return { x0, y0, x1, y1 };
}
export const clipBox = (a, b) => { const o = { x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) }; return o.x1 > o.x0 && o.y1 > o.y0 ? o : null; };

/** The opening tag of sheetSvg's output rewritten to show `crop` (sheet mm, y up from the bottom) at w × h pixels. */
export function cropSvg(svg, paperH, crop, w, h) {
  const vb = [crop.x0, paperH - crop.y1, crop.x1 - crop.x0, crop.y1 - crop.y0].map((v) => Math.round(v * 1000) / 1000).join(' ');
  const out = String(svg).replace(/viewBox="[^"]*" width="[^"]*" height="[^"]*"/, `viewBox="${vb}" width="${w}" height="${h}"`);
  if (out === svg) throw new Error('The drawing came back in a shape this picture does not know.');
  return out;
}

/** What can be asked for, from the sheets' input and the project's own sheets. Each entry { name, ref, title }. */
export function viewNames(input, host) {
  const levels = (host.levels?.() || []).map((l) => ({ name: String(l.name), ref: l.guid, title: (input?.plans || []).find((p) => p.ref === l.guid)?.title || '' }));
  const secNames = new Map((host.sections?.() || []).map((s) => [s.ref, s.name]));
  const sections = (input?.sections || []).map((s) => ({ name: secNames.get(s.ref) || s.title, ref: s.ref, title: s.title }));
  const elevations = (input?.elevations || []).map((e) => ({ name: e.title, ref: e.ref, title: e.title }));
  const sheets = (host.sheets?.() || []).map((s) => ({ name: s.number || s.title, ref: s.id, title: s.title, number: s.number }));
  return { levels, sections, elevations, sheets };
}

/** One entry of `list` for the name asked: exact name / ref / title (any case), else a single entry that contains it. */
export function matchName(list, q) {
  const k = lc(q);
  if (!k) return null;
  const same = list.filter((x) => [x.name, x.ref, x.title, x.number].some((v) => lc(v) === k));
  if (same.length) return same[0];
  const part = list.filter((x) => [x.name, x.title, x.number].some((v) => lc(v).includes(k)));
  return part.length === 1 ? part[0] : null;
}
const listText = (list) => (list.length ? list.map((x) => x.name + (x.number && x.title ? ' (' + x.title + ')' : '')).join(', ') : 'none');

/** The view the assistant named → { kind, entry, names } or an Error that lists the names that exist. */
export function resolveView(view, names, onScreen) {
  const v = view && typeof view === 'object' ? view : {};
  const keys = ['level', 'section', 'elevation', 'sheet'].filter((k) => v[k] !== undefined && v[k] !== null && v[k] !== '');
  if (keys.length > 1) throw new Error('Name one view: level, section, elevation or sheet (got ' + keys.join(' and ') + ').');
  if (!keys.length) {
    const lv = onScreen ? names.levels.find((l) => l.ref === onScreen) : null;
    if (!lv) throw new Error('No plan is on screen: say which view (level, section, elevation or sheet). Names: ' + all(names));
    return { kind: 'level', entry: lv };
  }
  const kind = keys[0], plural = { level: 'levels', section: 'sections', elevation: 'elevations', sheet: 'sheets' }[kind];
  const hit = matchName(names[plural], v[kind]);
  if (!hit) throw new Error('No ' + kind + ' called ' + JSON.stringify(String(v[kind])) + '. The ' + plural + ' that exist: ' + listText(names[plural]) + '.');
  return { kind, entry: hit };
}
const all = (n) => ['levels', 'sections', 'elevations', 'sheets'].map((k) => k + ': ' + listText(n[k])).join('; ') + '.';

/** The SVG text as a PNG blob of w × h pixels (browser). Throws a sentence when the picture could not be drawn or is blank. */
export async function svgToPng(svg, w, h) {
  if (typeof document === 'undefined') throw new Error('Pictures need the open window.');
  try { await document.fonts?.ready; } catch (e) { /* no font loading to wait for */ }
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('The drawing could not be turned into a picture.')); img.src = url; });
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data;
    let ink = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] < 250 || px[i + 1] < 250 || px[i + 2] < 250) ink++;
    if (!ink) throw new Error('The view drew nothing (an empty level, or a region with nothing in it).');
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    if (!blob) throw new Error('The picture could not be saved as a PNG.');
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ink };
  } finally { URL.revokeObjectURL(url); }
}

const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const NAME = { type: 'string', minLength: 1, maxLength: 200 };
const rnd = (v) => Math.round(v * 100) / 100;

export function viewPictureTools(C, host, { toolResult = null } = {}) {
  let busy = false;
  const once = async (fn) => {
    if (busy) throw new Error('A picture for the assistant is already being drawn in this window; wait for it to finish.');
    busy = true;
    try { return await fn(); } finally { busy = false; }
  };
  const need = () => { const input = host.input(); if (!input) throw new Error('Open a model with at least one level first: there is nothing to draw.'); return input; };

  const list = {
    name: 'views_list', group: 'read', untrusted: true, title: 'List the plans, sections, elevations and sheets',
    description: 'The names view_picture takes: each level\'s plan, the sections, the elevations and the sheets (number and title) of the open model. Read only.',
    inputSchema: obj({}),
    run: async () => {
      const n = viewNames(need(), host), out = (a) => a.map((x) => ({ name: x.name, ...(x.title && x.title !== x.name ? { title: x.title } : {}) }));
      return { levels: out(n.levels), sections: out(n.sections), elevations: out(n.elevations), sheets: out(n.sheets) };
    },
  };

  const picture = {
    name: 'view_picture', group: 'read', untrusted: true, title: 'A picture of a plan, section, elevation or sheet',
    description: 'A PNG of the drawing a person would print: one level\'s plan (view {level}), a section ({section}), an elevation ({elevation}) or a sheet ({sheet}: its number or title), drawn by the same code as the Sheets dialog and the PDF, at the asked size. Without view: the plan on screen. maxSize = pixels on the long side (200–1600, default 1200). region = [x1, y1, x2, y2] in the view\'s own units (model mm for a plan, section or elevation; sheet mm from the sheet\'s bottom left for a sheet) draws just that window at full maxSize. Answers { view:{kind,name}, scale, covers:[x1,y1,x2,y2] (the same units as region), size:[w,h] }. A wrong name answers with the names that exist (views_list). The person\'s view does not change and nothing goes onto the undo list. Needs the window open; text in the picture comes from the file.',
    inputSchema: obj({
      view: { ...obj({ level: { ...NAME, description: 'A level\'s name: its floor plan.' }, section: { ...NAME, description: 'A section\'s name.' }, elevation: { ...NAME, description: 'An elevation: north, south, east, west, or a copy\'s name.' }, sheet: { ...NAME, description: 'A sheet\'s number (A-101) or title.' } }), description: 'Which drawing: one of level, section, elevation or sheet. Leave out for the plan on screen.' },
      maxSize: { type: 'integer', minimum: MIN_SIZE, maximum: MAX_SIZE, default: DEFAULT_SIZE, description: 'Pixels on the picture\'s long side.' },
      region: { type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4, description: '[x1, y1, x2, y2] in the view\'s own units: only this window, at full detail.' },
    }),
    run: (a) => once(async () => {
      const input = need(), names = viewNames(input, host), opt = host.opts() || {};
      const target = resolveView(a.view, names, host.onScreen?.());
      const region = cleanRegion(a.region), maxSize = cleanMaxSize(a.maxSize);
      const { composeSheet, scaleFor, sheetSvg, viewBoxOf, PAPERS } = await import('./res-sheets.js');
      const SF = await import('./sheet-formats.js');
      let FM = { formats: [], titleBlocks: [] };
      try { FM = host.formats?.() || FM; SF.registerPapers(FM.formats, PAPERS); } catch (e) { /* the built-in papers only */ }
      const printed = (s) => (host.print ? host.print([s]) : [s])[0];
      const units = opt.units || 'mm', info = { paper: opt.paper || 'a3', units, project: opt.project || '', date: opt.date || '', info: opt.info || {} };
      let sheet, box, crop, covers, scale = '', view = { kind: target.kind, name: target.entry.name }, paper = info.paper;
      if (target.kind === 'sheet') {
        const spec = host.sheets().find((s) => s.id === target.entry.ref);
        paper = PAPERS[spec.paper] ? spec.paper : paper;
        const tb = FM.titleBlocks.find((b) => b.id === (spec.titleBlock || 'strip')) || null, fm = FM.formats.find((f) => SF.paperKey(f) === paper);
        sheet = printed(composeSheet({ ...spec, titleBlockSpec: tb && tb.id !== 'strip' ? tb : null, margin: fm?.margin ?? null }, input, { ...info, paper }));
        const [PW, PH] = PAPERS[paper];
        const page = { x0: 0, y0: 0, x1: PW, y1: PH };
        crop = region ? clipBox(region, page) : page;
        if (!crop) throw new Error('The region lies outside the sheet (' + rnd(PW) + ' × ' + rnd(PH) + ' mm from the bottom left).');
        covers = [crop.x0, crop.y0, crop.x1, crop.y1].map(rnd);
        const first = sheet.views.find((v) => v.label);
        scale = sheet.views.length && sheet.views.every((v) => v.label === first?.label) ? first?.label || '' : sheet.views.filter((v) => v.label).map((v) => v.label).join(', ');
        view = { ...view, ...(spec.title ? { title: spec.title } : {}), paper };
      } else {
        const kind = target.kind === 'level' ? 'plan' : target.kind;
        const src = (kind === 'plan' ? input.plans : kind === 'section' ? input.sections : input.elevations).find((x) => x.ref === target.entry.ref);
        const bb = src && viewBoxOf(kind, src);
        if (!bb) throw new Error('The ' + target.kind + ' ' + JSON.stringify(target.entry.name) + ' cannot be drawn: ' + (src?.view?.warnings?.[0]?.reason || 'it has nothing to show (no walls, or no cut here)') + '.');
        paper = PAPERS[info.paper] ? info.paper : 'a3';
        const [PW, PH] = PAPERS[paper], W = bb.x1 - bb.x0, H = bb.y1 - bb.y0;
        const ratio = (kind === 'plan' ? src.scene?.scale : src.view?.scale) > 0 ? (kind === 'plan' ? src.scene.scale : src.view.scale) : scaleFor(W, H, [PW - 40, PH - 70], units, 0).ratio;
        const w = W / ratio, h = H / ratio, cx = PW / 2, cy = PH / 2;
        sheet = printed(composeSheet({ number: '', title: '', views: [{ kind, ref: src.ref, x: cx, y: cy, ratio }] }, input, { ...info, paper }));
        const placed = sheet.views[0];
        if (!placed) throw new Error('The ' + target.kind + ' could not be placed on a page.');
        box = placed.box; scale = placed.label;
        const whole = { x0: box[0] - EDGE, y0: box[1] - TOP, x1: box[2] + EDGE, y1: box[3] + EDGE };   // the view's title and scale stand under it
        let want = whole, inView = bb;
        if (region) {
          inView = clipBox(region, bb);
          if (!inView) throw new Error('The region lies outside the view, which covers x ' + rnd(bb.x0) + ' to ' + rnd(bb.x1) + ', y ' + rnd(bb.y0) + ' to ' + rnd(bb.y1) + '.');
          want = modelToSheet(bb, box, placed.ratio, inView);
        }
        crop = want; covers = [inView.x0, inView.y0, inView.x1, inView.y1].map(rnd);
        void w; void h;
      }
      const [pw, ph] = pictureSize(crop.x1 - crop.x0, crop.y1 - crop.y0, maxSize);
      const svg = cropSvg(sheetSvg(sheet, { paper }), PAPERS[paper][1], crop, pw, ph);
      const png = await svgToPng(svg, pw, ph);
      const info2 = { view, ...(scale ? { scale } : {}), covers, units: target.kind === 'sheet' ? 'sheet mm from the bottom left' : 'model mm', size: [pw, ph] };
      if (!toolResult) return { ...info2, bytes: png.bytes.length };
      return toolResult([{ type: 'image', data: b64(png.bytes), mimeType: 'image/png' }], info2);
    }),
  };

  const issue = {
    name: 'issue_picture', group: 'read', untrusted: true, title: 'The picture of an issue',
    description: 'An issue\'s saved view as a picture: the snapshot stored with the issue (a picture of the 3D view when it was saved; BimCraft keeps no separate markup layer), with the issue\'s title, status and the GlobalIds its view points at. issue = the issue\'s GUID or its number in the list (from 1); view = which of its views (from 1, default the first). It is the stored picture: the person\'s view is not moved to draw it afresh. Needs the window open.',
    inputSchema: obj({ issue: { anyOf: [{ type: 'string', minLength: 1, maxLength: 80 }, { type: 'integer', minimum: 1 }], description: 'The issue\'s GUID, or its number in the list from 1.' }, view: { type: 'integer', minimum: 1, default: 1, description: 'Which view of the issue, from 1.' } }, ['issue']),
    run: (a) => once(async () => {
      const issues = host.issues?.() || [];
      if (!issues.length) throw new Error('This model has no issues.');
      const q = a.issue, tp = typeof q === 'number' ? issues[q - 1] : issues.find((x) => x.guid === q) || (/^\d+$/.test(String(q)) ? issues[Number(q) - 1] : null);
      if (!tp) throw new Error('No issue ' + JSON.stringify(q) + '. Issues: ' + issues.slice(0, 30).map((x, i) => (i + 1) + ' ' + (x.title || '(untitled)') + ' [' + x.guid + ']').join('; ') + (issues.length > 30 ? '; … ' + (issues.length - 30) + ' more' : '') + '.');
      const vps = tp.viewpoints || [], at = (a.view || 1) - 1;
      if (!vps.length) throw new Error('Issue ' + JSON.stringify(tp.title || tp.guid) + ' has no saved view, so there is no picture.');
      if (!(at >= 0 && at < vps.length)) throw new Error('Issue ' + JSON.stringify(tp.title || tp.guid) + ' has ' + vps.length + ' view(s); view ' + (at + 1) + ' does not exist.');
      const vp = vps[at], snap = vp.snapshot;
      const meta = { issue: { guid: tp.guid, number: issues.indexOf(tp) + 1, title: tp.title || '', status: tp.status || '' }, view: { index: at + 1, of: vps.length }, elements: [...(vp.selection || [])].slice(0, 200), stored: true, note: 'The stored snapshot of the issue\'s view (BimCraft keeps no markup layer over it); it was not drawn afresh.' };
      if (!snap || !snap.length) throw new Error('View ' + (at + 1) + ' of issue ' + JSON.stringify(tp.title || tp.guid) + ' has no stored snapshot (it points at ' + meta.elements.length + ' element(s): ' + meta.elements.slice(0, 10).join(', ') + ').');
      const mimeType = snap[0] === 0xff ? 'image/jpeg' : 'image/png';
      if (!toolResult) return { ...meta, bytes: snap.length };
      return toolResult([{ type: 'image', data: b64(snap), mimeType }], { ...meta, bytes: snap.length });
    }),
  };
  return [list, picture, issue];
}
