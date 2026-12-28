/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions, results and refusals are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * picture-agents.js — MW.1607: an assistant puts a picture file (PNG, JPG) or a PDF page under the plan of a level at a known scale.
 * DOM-free; agents.js modelTools spreads it in, so the window, Studio and the run without a window (CLI, MCP server) have one tool.
 *
 *   pictureTools(env) → [picture_place]      env = modelTools' env + levelRef, and:
 *     env.readFile(path) → Promise<{ bytes, name }>     a file by path (Studio's allowed folders, or --root); absent in a plain browser tab
 *     env.pictures = { prepare(bytes), renderPdf(bytes, page) }   window only (picture-window.js): shrink, draw a PDF page on a canvas
 *     env.dry                                           a dry run's copy: the picture's bytes are not put in the shared store
 *
 * Pixel values given (points, a picture point as anchor) are in the FILE's pixels (x right, y down); for a PDF page they are points (1/72 inch)
 * of the page as shown. The place and size in the plan are worked out from those, so a picture brought down to the size limits keeps them.
 */
import { ModelWriter } from './model-write.js';
import { sniff, mmPerPxFromScale, mmPerPxFromPoints, centreFor, LIMITS } from './picture.js';
import { addPicture, readPictures } from './model-picture.js';
import { pdfPagePicture } from './picture-pdfpage.js';

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const XY = { type: 'array', items: { type: 'number', minimum: -1e9, maximum: 1e9 }, minItems: 2, maxItems: 2 };
const r2 = (v) => Math.round(v * 100) / 100;
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const MB = (n) => (n / 1048576).toFixed(1) + ' MB';
const isPdf = (b) => { let s = ''; for (let i = 0; i < Math.min(b.length, 1024); i++) s += String.fromCharCode(b[i]); return s.includes('%PDF-'); };
const WORDS = {
  'pic.err.dpi': 'dpi must be a number above 0.',
  'pic.err.scalen': 'scale must be a number above 0 (100 means 1:100).',
  'pic.err.samepoint': 'The two points are the same place in the picture: give two different pixel points.',
  'pic.err.distance': 'distance_mm must be a number above 0.',
  'pic.err.cap': 'This level already has ' + LIMITS.perLevel + ' pictures, the most a level takes. Remove one first.',
  'pic.err.big': 'The picture is over the ' + MB(LIMITS.keepBytes) + ' limit even when made smaller.',
  'pic.err.type': 'The file is not a picture that can be read.',
};
const words = (e) => (e?.key && WORDS[e.key]) || String(e?.message || e);

export function pictureTools(env) {
  const E = () => { const ed = env.ed(); if (!ed) throw new Error('No IFC model is open in BimCraft.'); return ed; };

  /** Everything about the placing, worked out before anything changes. */
  async function plan(a) {
    const ed = E(), level = env.levelRef(ed, a.level);
    const byScale = a.scale !== undefined, byPoints = a.points !== undefined || a.distance_mm !== undefined;
    if (byScale === byPoints) throw new Error('Give the scale in exactly one way: scale (with dpi for a picture), or points with distance_mm.');
    if (byPoints && (a.points === undefined || a.distance_mm === undefined)) throw new Error('points and distance_mm go together: two pixel points and the distance between them in mm.');
    if (byPoints && a.dpi !== undefined) throw new Error('dpi goes with scale, not with points.');
    const count = readPictures(new ModelWriter(ed.W, ed.api, ed.mid)).filter((p) => p.storey === level.id).length;
    if (count >= LIMITS.perLevel) throw new Error(WORDS['pic.err.cap']);
    if (!env.readFile) throw new Error('A browser tab has no access to files by path. Use CadCraft Studio (folders allowed in Settings > Assistants), the command line or MCP server, or the person can add it themselves with Picture background.');
    const file = await env.readFile(a.path);
    const bytes = file.bytes, name = String(a.name || file.name || 'picture').slice(0, 120);
    const info = sniff(bytes), pdf = !info && isPdf(bytes);
    if (!pdf && (!info || info.kind === 'webp')) throw new Error('The file is not a PNG, JPG or PDF (its first bytes say so, whatever it is called).');
    // the file's own units (pixels, or PDF points) and how many mm in the plan one of them is
    let W, H, keep, reduced = false, base = 0, extent = null, note = '';
    if (pdf) {
      if (a.dpi !== undefined) throw new Error('A PDF page has a real size: give scale alone, without dpi.');
      const page = a.page ?? 1;
      if (env.pictures?.renderPdf) {
        const r = await env.pictures.renderPdf(bytes, page);
        keep = r.bytes; W = r.pageW; H = r.pageH;
      } else {
        const r = await pdfPagePicture(bytes, page);
        keep = r.jpeg; W = r.pageW; H = r.pageH; base = r.angle; extent = r.extentW;
        if (Math.max(r.w, r.h) > LIMITS.maxSide || keep.length > LIMITS.keepBytes) throw new Error('The scanned picture on that page is ' + r.w + ' x ' + r.h + ' pixels, ' + MB(keep.length) + '; the limits are ' + LIMITS.maxSide + ' pixels a side and ' + MB(LIMITS.keepBytes) + '. Without a window it cannot be made smaller: use the app window.');
      }
    } else {
      if ((a.page ?? 1) !== 1) throw new Error('page is for PDF files.');
      W = info.w; H = info.h;
      if (byScale && a.dpi === undefined) throw new Error('A picture has no real size of its own: give dpi with scale (the resolution the drawing was scanned or exported at), or points with distance_mm.');
      if (env.pictures?.prepare) {
        const k = await env.pictures.prepare(bytes);
        if (k.error) throw new Error(WORDS[k.error] || k.error);
        keep = k.bytes; reduced = !!k.reduced;
      } else {
        if (Math.max(info.w, info.h) > LIMITS.maxSide || bytes.length > LIMITS.keepBytes) throw new Error('The picture is ' + info.w + ' x ' + info.h + ' pixels, ' + MB(bytes.length) + '; the limits are ' + LIMITS.maxSide + ' pixels a side and ' + MB(LIMITS.keepBytes) + '. Without a window it cannot be made smaller: make a smaller copy, or use the app window.');
        keep = bytes;
      }
    }
    let mm;   // mm in the plan per file unit
    try { mm = byPoints ? mmPerPxFromPoints(a.points[0], a.points[1], a.distance_mm) : mmPerPxFromScale(pdf ? 72 : a.dpi, a.scale); } catch (e) { throw new Error(words(e)); }
    const stored = sniff(keep);
    if (!stored) throw new Error(WORDS['pic.err.type']);
    const mmPerPx = (extent ?? W) * mm / stored.w;
    const angle = r6((((a.angle ?? 0) % 360) + 360) % 360);
    const [x, y] = centreFor({ w: W, h: H, mm, angle, at: a.at, anchor: a.anchor ?? 'center' });
    const patch = { x, y, mmPerPx, angle: (angle + base) % 360, opacity: a.opacity ?? 1, locked: a.locked ?? true, scaled: true };
    if (reduced) note = 'The picture was made smaller to fit the limits (' + stored.w + ' x ' + stored.h + ' pixels); its size in the plan is as asked.';
    if (!env.pictures && keep.length > LIMITS.embedBytes) note = 'This picture is ' + MB(keep.length) + ', over the ' + Math.round(LIMITS.embedBytes / 1024) + ' KB a plain .ifc file holds: save with ifc_save to a .ccbundle path to keep it.';
    return {
      level, name, keep, patch,
      facts: {
        level: level.name, level_guid: level.guid, name,
        width_mm: r2(stored.w * mmPerPx), height_mm: r2(stored.h * mmPerPx), mm_per_px: r6(mmPerPx), pixels: { w: stored.w, h: stored.h },
        center: [r2(x), r2(y)], angle: patch.angle, opacity: patch.opacity, locked: patch.locked, ...(pdf ? { page: a.page ?? 1 } : {}),
        ...(byScale ? { scale: '1:' + a.scale } : {}), ...(note ? { note } : {}),
      },
    };
  }

  return [{
    name: 'picture_place', group: 'edit', title: 'Place a picture under the plan',
    description: 'Put a picture file (PNG or JPG) or one PDF page under the plan of a level, at a known scale: a drawing to trace over. Give path (a file the app may read: Studio\'s allowed folders, or inside --root without a window; a plain browser tab cannot read paths) and the place at [x, y] mm in the plan. The scale in exactly one way: scale (100 means 1:100) with dpi (pictures; a PDF page has a real size, so scale alone), or points [[x1, y1], [x2, y2]] with distance_mm: two places on the picture that are that far apart in the world, in pixels of the file as given (x right, y down; for a PDF page, in points of 1/72 inch). anchor says what lies at at: center (default), bottom_left, or a pixel [x, y]. Also angle (degrees anticlockwise), opacity (0.05 to 1), locked (default true), name, level (name or GlobalId), page (PDF). A level takes ' + LIMITS.perLevel + ' pictures. A picture over ' + LIMITS.maxSide + ' pixels or ' + MB(LIMITS.keepBytes) + ' is made smaller in a window and refused without one. Without a window a PDF page is taken only when it is one scanned JPEG picture covering the page. One undo step. model_describe lists the pictures.',
    inputSchema: obj({
      path: { type: 'string', minLength: 1, maxLength: 4096, description: 'The picture or PDF file.' },
      level: { type: 'string', maxLength: 255, description: 'A level by its name or GlobalId (default: the level at elevation 0, else the lowest).' },
      page: { type: 'integer', minimum: 1, maximum: 5000, description: 'PDF only: which page (default 1).' },
      scale: { type: 'number', description: 'N of 1:N.' },
      dpi: { type: 'number', description: 'Pixels per inch of the picture, with scale.' },
      points: { type: 'array', items: XY, minItems: 2, maxItems: 2, description: 'Two points of the picture in file pixels.' },
      distance_mm: { type: 'number', description: 'The real distance between the two points, mm.' },
      at: { ...XY, description: 'Plan point [x, y] in mm where the anchor goes.' },
      anchor: { anyOf: [{ type: 'string', enum: ['center', 'bottom_left'] }, XY], description: 'center (default), bottom_left, or a pixel point [x, y].' },
      angle: { type: 'number', minimum: -3600, maximum: 3600 },
      opacity: { type: 'number', minimum: LIMITS.minOpacity, maximum: 1 },
      locked: { type: 'boolean' },
      name: { type: 'string', minLength: 1, maxLength: 120 },
    }, ['path', 'at']),
    preview: async (a) => { const p = await plan(a); return { would: p.facts, undo: 'One Undo step removes the picture.' }; },
    run: async (a) => {
      const p = await plan(a);
      const res = await env.apply('place picture ' + p.name, addPicture({ storey: p.level.guid, bytes: p.keep, name: p.name, patch: p.patch, store: !env.dry }));
      return { id: res.guid, ...p.facts };
    },
  }];
}
