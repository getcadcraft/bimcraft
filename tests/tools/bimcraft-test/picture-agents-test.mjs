/* SPDX-License-Identifier: Apache-2.0 */
/**
 * picture-agents-test.mjs — MW.1607: picture_place (picture-agents.js), DOM-free. Run by `node bin/test-bimcraft.mjs --pictureagents`.
 * Each scale form, the shrink ratio, anchors, turn, each refusal, a dry run that leaves no bytes, one Undo, the reader of a scanned PDF
 * page on made-up pages and its refusals, and the run without a window: place, save (.ifc and .ccbundle), reopen.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const crc = (b) => zlib.crc32 ? zlib.crc32(b) : 0;
function png(w, h, noise = false) {
  const chunk = (type, data) => { const l = Buffer.alloc(4), c = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]); l.writeUInt32BE(data.length); c.writeUInt32BE(crc(body) >>> 0); return Buffer.concat([l, body, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 0;
  const raw = Buffer.alloc((w + 1) * h, 255);
  for (let y = 0; y < h; y++) { raw[y * (w + 1)] = 0; if (noise) for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = randomBytes(1)[0]; }
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
/** A JPEG header with a size (enough for a reader that does not decode). */
const jpeg = (w, h) => Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0, 0xff, 0xd9]);
/** A made-up PDF: pages[] = { media:[w,h], content, image?: [w,h], rotate?, objstm? } */
function pdf(pages, { extra = '', packed = false } = {}) {
  const objs = new Map();
  let n = 3;
  const kids = [];
  for (const p of pages) {
    const page = n++, content = n++, img = p.image ? n++ : null;
    kids.push(page + ' 0 R');
    objs.set(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.media[0]} ${p.media[1]}]${p.rotate ? ' /Rotate ' + p.rotate : ''} /Contents ${content} 0 R /Resources << ${img ? `/XObject << /Im0 ${img} 0 R >>` : ''} >> >>`);
    const data = zlib.deflateSync(Buffer.from(p.content));
    objs.set(content, { head: `<< /Length ${data.length} /Filter /FlateDecode >>`, data });
    if (img) { const j = jpeg(...p.image); objs.set(img, { head: `<< /Type /XObject /Subtype /Image /Width ${p.image[0]} /Height ${p.image[1]} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.length} >>`, data: j }); }
  }
  objs.set(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objs.set(2, `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`);
  const parts = [Buffer.from('%PDF-1.6\n')];
  if (packed) {   // the plain dictionaries in one compressed object stream, as PDF 1.5+ writers do
    const plain = [...objs].filter(([, v]) => typeof v === 'string');
    let body = '', head = '';
    for (const [k, v] of plain) { head += k + ' ' + body.length + ' '; body += v + '\n'; objs.delete(k); }
    const data = zlib.deflateSync(Buffer.from(head + body));
    objs.set(n++, { head: `<< /Type /ObjStm /N ${plain.length} /First ${head.length} /Length ${data.length} /Filter /FlateDecode >>`, data });
  }
  for (const [k, v] of objs) parts.push(Buffer.from(k + ' 0 obj\n'), ...(typeof v === 'string' ? [Buffer.from(v)] : [Buffer.from(v.head + '\nstream\n'), v.data, Buffer.from('\nendstream')]), Buffer.from('\nendobj\n'));
  parts.push(Buffer.from('trailer\n<< /Root 1 0 R ' + extra + '>>\n%%EOF\n'));
  return new Uint8Array(Buffer.concat(parts));
}
const A3 = [1190.551, 841.89];
const scan = (more = {}) => ({ media: A3, image: [1754, 1240], content: `q ${A3[0]} 0 0 ${A3[1]} 0 0 cm /Im0 Do Q`, ...more });

export async function pictureAgentsMode({ APP, ROOT, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail ? ' (' + String(detail).slice(0, 400) + ')' : '')); };
  const near = (a, b, e = 0.5) => Math.abs(a - b) <= e;
  const imp = (f) => import(path.join(APP, f));
  const { IfcEditor } = await imp('ifc-edit.js');
  const OPS = await imp('model-ops.js'), N = await imp('new-model.js'), AG = await imp('agents.js'), P = await imp('picture.js');
  const MP = await imp('model-picture.js'), PS = await imp('picture-store.js'), PP = await imp('picture-pdfpage.js'), BR = await imp('batch-run.js');
  const { createDispatcher } = await imp('host.js');

  // the maths
  ok(near(P.mmPerPxFromScale(254, 100), 10, 1e-9), 'dpi 254 at 1:100 = 10 mm a pixel');
  ok(near(P.mmPerPxFromPoints([0, 0], [600, 800], 5000), 5, 1e-9), 'two points 1000 px apart, 5000 mm: 5 mm a pixel');
  const c0 = P.centreFor({ w: 2000, h: 1000, mm: 10, at: [0, 0], anchor: 'bottom_left' });
  ok(c0[0] === 10000 && c0[1] === 5000, 'bottom_left anchor', c0);
  const c1 = P.centreFor({ w: 2000, h: 1000, mm: 10, angle: 90, at: [100, 200], anchor: [0, 1000] });
  ok(near(c1[0], 100 - 5000, 1e-3) && near(c1[1], 200 + 10000, 1e-3), 'a pixel anchor, turned 90', c1);

  // the PDF reader
  const got = await PP.pdfPagePicture(pdf([scan()]), 1);
  ok(got.w === 1754 && got.h === 1240 && near(got.pageW, A3[0], 0.01) && near(got.extentW, A3[0], 0.01) && got.angle === 0, 'a scanned page is read', JSON.stringify({ ...got, jpeg: 0 }));
  ok((await PP.pdfPagePicture(pdf([scan()], { packed: true }), 1)).w === 1754, 'a page whose dictionaries are in an object stream');
  const r90 = await PP.pdfPagePicture(pdf([scan({ rotate: 90 })]), 1);
  ok(r90.angle === 270 && near(r90.pageW, A3[1], 0.01), 'a page with /Rotate 90', r90.angle + ' ' + r90.pageW);
  const refused = async (bytes, n, re, label) => { let m = ''; try { await PP.pdfPagePicture(bytes, n); } catch (e) { m = e.message; } ok(re.test(m), label, m || 'not refused'); };
  await refused(pdf([{ media: A3, content: '10 10 m 500 500 l S' }]), 1, /line work.*PNG/, 'a page of lines is refused and says what to do');
  await refused(pdf([scan({ content: 'q 100 0 0 100 0 0 cm /Im0 Do Q' })]), 1, /does not cover/, 'a small picture on a page is refused');
  await refused(pdf([scan({ content: scan().content + ' BT /F1 9 Tf (x) Tj ET' })]), 1, /text that shows/, 'visible text is refused');
  ok((await PP.pdfPagePicture(pdf([scan({ content: scan().content + ' BT 3 Tr /F1 9 Tf (x) Tj ET' })]), 1)).w === 1754, 'the unseen text of an OCR layer is let by');
  await refused(pdf([scan()]), 2, /no page 2/, 'a page that is not there');
  await refused(pdf([scan()], { extra: '/Encrypt 9 0 R ' }), 1, /encrypted/, 'an encrypted file');

  // the tool on a model in memory, as a window reaches it
  const text0 = N.newBuilding({ name: 'Pic', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'pic.ifc', now: new Date('2026-11-24T12:00:00Z') });
  const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(new TextEncoder().encode(text0));
  const ed = new IfcEditor(WebIFC, eng);
  const files = { 'plan.png': png(2000, 1000), 'big.png': png(6000, 3000), 'plan.pdf': pdf([scan()]), 'fake.png': new TextEncoder().encode('not a picture at all, only text'), 'a.webp': new TextEncoder().encode('RIFF____WEBPVP8X\0\0\0\0\0\0\0\0\x0f\0\0\x0f\0\0') };
  const env = { ed: () => ed, apply: async (label, op) => ed.modelChange(op, { label: 'Assistant: ' + label }), readFile: async (p) => ({ bytes: files[p], name: p }) };
  const d = createDispatcher({ server: { name: 'bimcraft', title: 'BimCraft', version: 'test' }, allowed: () => ['read', 'edit'] });
  for (const def of AG.modelTools(env)) d.tool(def);
  const call = async (a) => { const r = await d.call('picture_place', a); if (r.isError) throw new Error(r.content?.[0]?.text || 'error'); return r.structuredContent; };
  const err = async (a) => { const r = await d.call('picture_place', a); return r.isError ? (r.content?.[0]?.text || 'error') : ''; };
  const pics = () => MP.readPictures(MP.writerOf(ed));
  const levels = () => OPS.snapshotModel(ed).levels;
  const steps = () => ed.changes.length;

  PS.clearAll();
  let at = steps();
  let r = await call({ path: 'plan.png', at: [1000, 2000], scale: 100, dpi: 254, level: 'Level 2' });
  ok(r.mm_per_px === 10 && r.width_mm === 20000 && r.height_mm === 10000 && r.level === 'Level 2', 'scale + dpi: 20 m x 10 m on Level 2', JSON.stringify(r));
  let p = pics().at(-1);
  ok(p.x === 1000 && p.y === 2000 && p.locked && p.scaled && p.storey === levels()[1].id, 'centred at at, locked, on the level');
  ok(steps() === at + 1, 'one undo step', steps() - at);
  ed.undo(); ok(pics().length === 0, 'Undo removes it'); ed.redo(); ok(pics().length === 1, 'Redo brings it back');
  r = await call({ path: 'plan.png', at: [0, 0], points: [[500, 500], [1500, 500]], distance_mm: 5000 });
  p = pics().at(-1);
  const plan = (q, pp) => { const m = P.matrix(pp); return [m[0] * q[0] + m[2] * q[1] + m[4], m[1] * q[0] + m[3] * q[1] + m[5]]; };
  ok(r.mm_per_px === 5 && near(Math.hypot(...plan([1500, 500], p).map((v, i) => v - plan([500, 500], p)[i])), 5000, 0.01), 'two points: the marks are 5000 mm apart in the plan');
  r = await call({ path: 'plan.png', at: [3000, 4000], anchor: [500, 500], angle: 90, scale: 100, dpi: 254 });
  p = pics().at(-1);
  const q = plan([500, 500], p);
  ok(p.angle === 90 && near(q[0], 3000, 0.01) && near(q[1], 4000, 0.01), 'turned 90 with the anchor pixel lying at at', q);
  r = await call({ path: 'plan.png', at: [0, 0], anchor: 'bottom_left', scale: 50, dpi: 127 });
  ok(near(P.corners(pics().at(-1))[0][0], 0, 0.01) && near(P.corners(pics().at(-1))[0][1], 0, 0.01), 'bottom_left anchor lies at at');

  // shrink: a window's prepare gives a smaller picture; the pixel values are still the file's
  const shrunk = { ...env, pictures: { prepare: async () => ({ bytes: png(4096, 2048), reduced: true }) } };
  const tool = AG.modelTools(shrunk).find((t) => t.name === 'picture_place');
  r = await tool.run({ path: 'big.png', at: [0, 0], points: [[1000, 1000], [2000, 1000]], distance_mm: 5000 });
  ok(r.pixels.w === 4096 && r.width_mm === 30000 && near(r.mm_per_px, 30000 / 4096, 1e-5) && /smaller/.test(r.note), 'shrunk: 6000 px at 5 mm keeps 30 m', JSON.stringify(r));

  // PDF without a canvas
  r = await call({ path: 'plan.pdf', at: [0, 0], scale: 50 });
  ok(near(r.width_mm, 21000, 1) && near(r.height_mm, 14850, 5), 'a scanned A3 page at 1:50 is 21 m x 14.85 m', JSON.stringify(r));

  // preview and dry run change nothing
  at = steps();
  const n0 = pics().length, b0 = PS.storeSize();
  const pv = await tool.preview({ path: 'plan.png', at: [0, 0], scale: 100, dpi: 254 });
  ok(pv.would.width_mm === 20000 && steps() === at && pics().length === n0 && PS.storeSize() === b0, 'preview changes nothing');
  const dry = await BR.dryRunBatch(ed, { steps: [{ tool: 'picture_place', args: { path: 'plan.png', at: [0, 0], scale: 100, dpi: 254 } }], makeTools: AG.modelTools, env: { readFile: env.readFile } });
  ok(!dry.refused.length && steps() === at && pics().length === n0 && PS.storeSize() === b0, 'a dry run leaves no bytes behind', JSON.stringify(dry.refused) + ' ' + (PS.storeSize() - b0));

  // refusals
  const no = async (a, re, label) => { const s = steps(), m = await err(a); ok(re.test(m) && steps() === s, label, m || 'not refused'); };
  await no({ path: 'plan.png', at: [0, 0] }, /exactly one way/, 'no scale form');
  await no({ path: 'plan.png', at: [0, 0], scale: 100, dpi: 254, points: [[0, 0], [1, 1]], distance_mm: 5 }, /exactly one way/, 'both scale forms');
  await no({ path: 'plan.png', at: [0, 0], points: [[5, 5], [5, 5]], distance_mm: 5 }, /same place/, 'points that coincide');
  await no({ path: 'plan.png', at: [0, 0], scale: 0, dpi: 254 }, /scale must be/, 'N not positive');
  await no({ path: 'plan.png', at: [0, 0], scale: 100, dpi: -1 }, /dpi must be/, 'dpi not positive');
  await no({ path: 'plan.png', at: [0, 0], scale: 100 }, /give dpi/, 'a picture with scale and no dpi');
  await no({ path: 'plan.pdf', at: [0, 0], scale: 100, dpi: 100 }, /real size/, 'dpi with a PDF');
  await no({ path: 'plan.png', at: [0, 0], scale: 100, dpi: 254, level: 'Attic' }, /No level "Attic"/, 'a level not found');
  await no({ path: 'fake.png', at: [0, 0], scale: 100, dpi: 254 }, /not a PNG, JPG or PDF/, 'a wrong type, by its bytes');
  await no({ path: 'a.webp', at: [0, 0], scale: 100, dpi: 254 }, /not a PNG, JPG or PDF/, 'WebP is not taken');
  await no({ path: 'big.png', at: [0, 0], scale: 100, dpi: 254 }, /6000 x 3000.*4096/, 'without a window a too large picture is refused with its size and the limits');
  while (pics().filter((x) => x.storey === levels()[0].id).length < 8) await call({ path: 'plan.png', at: [0, 0], scale: 100, dpi: 254 });
  await no({ path: 'plan.png', at: [0, 0], scale: 100, dpi: 254 }, /already has 8 pictures/, 'a ninth picture on a level');
  ok((await AG.describeModel(ed)).pictures.length === pics().length, 'model_describe lists the pictures');
  await (async () => { const noFiles = AG.modelTools({ ed: () => ed, apply: env.apply }).find((t) => t.name === 'picture_place'); let m = ''; try { await noFiles.run({ path: 'plan.png', at: [0, 0], scale: 1, dpi: 1, level: 'Level 2' }); } catch (e) { m = e.message; } ok(/Picture background/.test(m), 'a tab with no file access says so', m); })();

  // the run without a window: the headless tools on real files
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1607-'));
  try {
    fs.writeFileSync(path.join(dir, 'plan.png'), png(2000, 1000));
    fs.writeFileSync(path.join(dir, 'noisy.png'), png(1000, 1000, true));   // about 1 MB: over what a plain IFC holds
    fs.writeFileSync(path.join(dir, 'scan.pdf'), pdf([scan()]));
    fs.writeFileSync(path.join(dir, 'lines.pdf'), pdf([{ media: A3, content: '10 10 m 500 500 l S' }]));
    const H = await import(pathToFileURL(path.join(ROOT, 'tools/cli/headless/tools.mjs')).href);
    const henv = H.createEnv({ roots: [dir] });
    const tools = H.headlessTools(henv);
    const run = (name, a) => tools.find((t) => t.name === name).run(a);
    const { doc } = await run('ifc_new', { name: 'H' });
    const one = await run('picture_place', { doc, path: 'plan.png', at: [0, 0], scale: 100, dpi: 254 });
    ok(one.width_mm === 20000, 'headless: a PNG placed');
    const s1 = await run('ifc_save', { doc, path: 'small.ifc' });
    ok(!s1.pictures_left_out, 'headless .ifc: a small picture is embedded', JSON.stringify(s1));
    const two = await run('picture_place', { doc, path: 'scan.pdf', at: [0, 0], scale: 50 });
    ok(near(two.width_mm, 21000, 1), 'headless: the scanned PDF page placed');
    let m = ''; try { await run('picture_place', { doc, path: 'lines.pdf', at: [0, 0], scale: 50 }); } catch (e) { m = e.message; }
    ok(/line work/.test(m), 'headless: a PDF page of lines is refused', m);
    const big = await run('picture_place', { doc, path: 'noisy.png', at: [0, 0], scale: 100, dpi: 254 });
    ok(/ccbundle/.test(big.note || ''), 'headless: a picture over the embed limit says how to keep it', JSON.stringify(big));
    const s2 = await run('ifc_save', { doc, path: 'out.ifc' });
    ok(s2.pictures_left_out?.length === 1, 'headless .ifc: the large one is named as left out', JSON.stringify(s2));
    const s3 = await run('ifc_save', { doc, path: 'out.ccbundle' });
    ok(s3.pictures === 3, 'headless .ccbundle: all three pictures', JSON.stringify(s3));
    const reopen = async (file) => { PS.clearAll(); const o = await run('ifc_open', { path: file }); return (await run('model_describe', { doc: o.doc })).pictures || []; };
    const small = await reopen('small.ifc');
    ok(small.length === 1 && small[0].width_mm === 20000, 'reopened .ifc: the picture is there', JSON.stringify(small));
    PS.clearAll();
    const o = await run('ifc_open', { path: 'out.ccbundle' });
    const d3 = await run('model_describe', { doc: o.doc });
    const s4 = await run('ifc_save', { doc: o.doc, path: 'again.ccbundle' });
    ok(d3.pictures?.length === 3 && s4.pictures === 3, 'reopened .ccbundle: all three with their bytes', JSON.stringify([d3.pictures?.length, s4.pictures]));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }

  console.log(`\npicture-agents: ${good} ok, ${bad} failed`);
  return bad ? 1 : 0;
}
