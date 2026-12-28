#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1339.mjs (MW.1339): in the real page, /lab/bimcraft. A shared parameter file is read (command and drop), used in a family and a schedule
 * column and written back; a family's type table comes from an .ods (button and command); files that are not these are refused.
 *   tools/gpu-remote/run.sh --session mw1339 --lab --timeout 600 -- tools/bimcraft-test/browser-mw1339.mjs
 */
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { launch, labCookie } from '../gpu-remote/browser.mjs';
const BASE = 'https://getcadcraft.com';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1339-'));
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d).slice(0, 600) + ')' : '')); } };

const G = (n) => '0000000' + n + '-1111-4222-8333-444444444444';
const PCOLS = ['GUID', 'NAME', 'DATATYPE', 'DATACATEGORY', 'GROUP', 'VISIBLE', 'DESCRIPTION', 'USERMODIFIABLE', 'HIDEWHENNOVALUE'];
const line = (...c) => c.join('\t');
const SAMPLE = [
  '# This is a shared parameter file.',
  line('*META', 'VERSION', 'MINVERSION'), line('META', '2', '1'),
  line('*GROUP', 'ID', 'NAME'), line('GROUP', '1', 'Door data'), line('GROUP', '2', 'Handover'),
  line('*PARAM', ...PCOLS),
  line('PARAM', G(1), 'Fire label', 'TEXT', '', '1', '1', 'Label on the leaf', '1', '0'),
  line('PARAM', G(2), 'Leaf count', 'INTEGER', '', '1', '1', '', '1', '0'),
  line('PARAM', G(3), 'Clear width', 'LENGTH', '', '1', '1', 'Passage', '0', '1'),
  line('PARAM', G(4), 'Acoustic', 'YESNO', '', '1', '0', '', '1', '0'),
  line('PARAM', G(5), 'Glazed area', 'AREA', '-2000023', '1', '1', '', '1', '0'),
  line('PARAM', G(6), 'Installer', 'TEXT', '', '2', '1', '', '1', '0'),
  line('PARAM', G(7), 'Load class', 'FORCE_PER_LENGTH', '', '2', '1', 'A word this app does not hold', '1', '0'),
].join('\r\n') + '\r\n';
/** A zip of [name, text]; deflate: compressed entries (the mimetype entry stays stored, as the format asks). */
function zip(files, deflate = false) {
  const local = [], central = [];
  let at = 0;
  for (const [name, text] of files) {
    const data = Buffer.from(text), method = deflate && name !== 'mimetype' ? 8 : 0, body = method ? zlib.deflateRawSync(data) : data, nm = Buffer.from(name), crc = zlib.crc32(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(method, 8); h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nm.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(method, 10); c.writeUInt32LE(crc, 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(at, 42);
    local.push(h, nm, body); central.push(c, nm); at += 30 + nm.length + body.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...local, cd, e]));
}

const MIME = 'application/vnd.oasis.opendocument.spreadsheet';
const s = (t) => `<table:table-cell office:value-type="string"><text:p>${t}</text:p></table:table-cell>`;
const f = (v, extra = '') => `<table:table-cell office:value-type="float" office:value="${v}"${extra}><text:p>${v}</text:p></table:table-cell>`;
const tr = (cells, extra = '') => `<table:table-row${extra}>${cells}</table:table-row>`;
const doc = (tables) => '<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:spreadsheet>' + tables + '</office:spreadsheet></office:body></office:document-content>';

// 12 types, 5 columns: the name, Width, Depth, Height, Top. Types 1-2 repeat 750 for Depth and Height (a repeated-column run); type 3 is a formula;
// the note row under the header holds a merged cell; after the data, a million empty cells and rows.
const TYPES = Array.from({ length: 12 }, (_, i) => ({ name: 'T' + (i + 1), Width: 1000 + 100 * i, Depth: i < 2 ? 750 : 800 + 10 * i, Height: i < 2 ? 750 : 720 + i, Top: 30 + i }));
const COLS = ['Width', 'Depth', 'Height', 'Top'];
const header = tr(s('<text:span>Ty</text:span>pe') + COLS.map(s).join(''));
const dataRow = (x, i) => {
  if (i < 2) return tr(s(x.name) + f(x.Width) + f(750, ' table:number-columns-repeated="2"') + f(x.Top) + '<table:table-cell table:number-columns-repeated="1048000"/>');
  if (i === 2) return tr(s(x.name) + `<table:table-cell table:formula="of:=[.B3]+100" office:value-type="float" office:value="${x.Width}"><text:p>1,200 mm</text:p></table:table-cell>` + f(x.Depth) + f(x.Height) + f(x.Top));
  return tr(s(x.name) + f(x.Width) + f(x.Depth) + f(x.Height) + f(x.Top));
};
const merged = tr('<table:table-cell table:number-columns-spanned="2" table:number-rows-spanned="1"/><table:covered-table-cell/>');
const table = (name, body) => `<table:table table:name="${name}">${body}</table:table>`;
const content = doc(table('Sizes', header + merged + TYPES.map(dataRow).join('') + tr('<table:table-cell table:number-columns-repeated="16384"/>', ' table:number-rows-repeated="1048000"')) + table('Other', header + tr(s('Big') + f(3000) + f(1200) + f(760) + f(40))));
const parts = (c, manifest = '<manifest:manifest xmlns:manifest="urn:m"/>') => [['mimetype', MIME], ['content.xml', c], ['META-INF/manifest.xml', manifest]];
const FILES = {
  'types.ods': zip(parts(content), true),
  'types-stored.ods': zip(parts(content), false),
  'locked.ods': zip(parts('nonsense', '<manifest:manifest xmlns:manifest="urn:m"><manifest:file-entry manifest:full-path="content.xml"><manifest:encryption-data manifest:checksum="x"/></manifest:file-entry></manifest:manifest>'), true),
  'notsheet.ods': zip([['hello.txt', 'hi']], true),
};

const file = (name, data) => { const f = path.join(TMP, name); fs.writeFileSync(f, data); return f; };
const utf16 = (s) => Buffer.from('\ufeff' + s, 'utf16le');
const paramFile = file('shared.txt', utf16(SAMPLE));
const otherFile = file('other.txt', 'Name,Width\r\nA,900\r\n');
const odsFile = file('types.ods', FILES['types.ods']), lockedFile = file('locked.ods', FILES['locked.ods']), notSheet = file('notsheet.ods', FILES['notsheet.ods']);

const browser = await launch({});
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message + ' ' + String(e.stack || '').split('\n').slice(1, 3).join(' | ')));
page.on('response', (r) => { if (r.status() === 404) problems.push('404 ' + r.url()); });
let id = 0;
const rpc = (method, params) => page.evaluate(([m, p, i]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: m, params: p }, 'my-script'), [method, params, ++id]);
const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(350); await quiet(); };
const say = () => page.textContent('[data-ops-say]');
// typed at the command line of the style that has one; then Enter runs it
const command = async (text) => { await page.evaluate(() => { window.ccInput.setStyle('drafting'); document.activeElement?.blur?.(); }); await page.waitForTimeout(600); await page.keyboard.type(text.replace(/ /g, ''), { delay: 20 }); await page.waitForTimeout(600); };
const usual = async () => { await page.evaluate(() => { window.ccInput.setStyle('cadcraft'); document.activeElement?.blur?.(); }); await page.waitForTimeout(600); };
const diag = () => page.evaluate(() => ({ cmds: window.ccInput.commands.filter((c) => /shared|typetable/.test(c.id)).map((c) => c.id), style: window.ccInput.current()?.id, active: document.activeElement?.tagName + '.' + document.activeElement?.className, dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.className), line: [...document.querySelectorAll('[data-input-cmdline]')].map((e) => e.value + ' | ' + (e.closest('div')?.parentElement?.innerText || '').slice(0, 300)), why: window.ccInput.why?.('tools.sharedread'), opener: !!document.querySelector('[data-ops-spreadopen]') }));
// Enter runs the typed command and the chooser should open; when it does not, say what the page shows and run it by its id
const typedChooser = async (cmd, idc, f, after) => {
  await command(cmd);
  const shown = await diag();
  try { const [c] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), page.keyboard.press('Enter')]); await c.setFiles(f); ok(true, 'typed "' + cmd + '" at the command line opens the file chooser'); }
  catch (e) { ok(false, 'typed "' + cmd + '" at the command line', { shown, after: await diag() }); await chooser(() => page.evaluate((i) => window.ccInput.run(i), idc), f); }
  await usual();
};
const download = async (fn) => { const [dl] = await Promise.all([page.waitForEvent('download'), fn()]); const f = path.join(TMP, 'dl-' + (++id) + '-' + dl.suggestedFilename()); await dl.saveAs(f); return { name: dl.suggestedFilename(), path: f }; };
const chooser = async (fn, f) => { const [c] = await Promise.all([page.waitForEvent('filechooser', { timeout: 15000 }), fn()]); await c.setFiles(f); await page.waitForTimeout(600); };
const closeOps = async () => { await page.click('[data-ops-close]'); await page.waitForSelector('[data-ops-dialog]', { state: 'detached' }); };
const sets = () => page.evaluate(() => window.bimcraftOwnPsets.state().project.sets.map((s) => s.name + ':' + s.fields.map((f) => f.name + '=' + f.kind + '/' + (f.shared?.type || '')).join(',')));
const dataRows = (t) => t.split('\r\n').filter((l) => /^(GROUP|PARAM)\t/.test(l)).join('\n');
try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await page.evaluate(() => { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })); });
  await page.reload({ waitUntil: 'load', timeout: 90000 }); await page.waitForSelector('[data-empty] [data-new]', { timeout: 60000 });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'SP'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  const L0 = (await call('model_describe', {})).structuredContent.levels[0];
  await call('walls_add', { level: L0.guid, points: [[0, 0], [8000, 0]] }); await settled();
  const wall = (await call('walls_list', { level: L0.guid })).structuredContent.walls[0].guid;

  console.log('== 1: read by command');
  await typedChooser('SHAREDREAD', 'tools.sharedread', paramFile);
  ok((await page.locator('[data-ops-dialog]').count()) === 1 && (await page.locator('[data-ops-spin-group]').count()) === 2 && (await page.locator('[data-ops-spparam]:checked').count()) === 7, 'the command opens the chooser; 2 groups, 7 parameters, all ticked', await page.textContent('[data-ops-panel]').catch(() => null));
  await page.click('[data-ops-filego]'); await page.waitForTimeout(900); await settled();
  const read = await sets();
  ok(read.length === 2 && read[0].startsWith('Door data:Fire label=text/TEXT,Leaf count=number/INTEGER,Clear width=length/LENGTH') && read[1].includes('Load class=text/FORCE_PER_LENGTH'), 'each group a set, each parameter a field with its datatype word', read);
  ok(/7 added/.test(await say()), 'and says so', await say());

  console.log('== 2: one Undo; then drop the file on the dialog; keep or take');
  await closeOps(); await page.click('[data-act="undo"]'); await page.waitForTimeout(800); await settled();
  ok((await sets()).length === 0, 'one Undo takes the whole import back', await sets());
  await page.evaluate(() => document.querySelector('[data-ops-open]').click()); await page.waitForSelector('[data-ops-dialog]');
  const drop = (text) => page.evaluate((b64) => { const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), dt = new DataTransfer(); dt.items.add(new File([bytes], 'p.txt')); document.querySelector('[data-ops-dialog]').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, utf16(text).toString('base64'));
  await drop(SAMPLE); await page.waitForTimeout(600);
  ok((await page.locator('[data-ops-spparam]').count()) === 7, 'a dropped file shows the preview');
  await page.click('[data-ops-filego]'); await page.waitForTimeout(900); await settled();
  ok((await sets()).length === 2, 'and reads');
  await drop(SAMPLE); await page.waitForTimeout(600);
  ok((await page.locator('[data-ops-spmode]').count()) === 7 && (await page.inputValue('[data-ops-spmode="Installer"]')) === 'mine', 'read again: each name already there offers keep or take, keep chosen');
  await page.click('[data-ops-filego]'); await page.waitForTimeout(600);
  ok(/Nothing to change/.test(await say()), 'keeping changes nothing', await say());

  console.log('== 3: a file that is not this layout');
  await page.setInputFiles('[data-ops-spin]', otherFile); await page.waitForTimeout(500);
  ok(/not a shared parameter file/.test(await say()) && (await page.locator('[data-ops-spparam]').count()) === 0, 'refused in words', await say());
  await closeOps();

  console.log('== 4: a family takes three of them');
  await page.evaluate(() => window.bimcraftFamilies.api.editFamily('fam-table'));
  await page.waitForSelector('[data-fam-editor]');
  const options = await page.$$eval('[data-fe-shared] option', (o) => o.map((x) => x.textContent));
  ok(options.length === 7 && options.includes('Door data: Fire label'), 'From the shared parameters lists the fields read', options);
  for (const n of ['Door data: Fire label', 'Door data: Clear width', 'Door data: Acoustic']) { await page.selectOption('[data-fe-shared]', { label: n }); await page.click('[data-fe-sharedadd]'); await page.waitForTimeout(300); }
  const params = await page.evaluate(() => window.bimcraftFamilyEditor.state.fam.params.filter((p) => p.shared).map((p) => [p.key, p.kind, p.label, p.shared.guid]));
  ok(params.length === 3 && params[0][1] === 'text' && params[1][1] === 'length' && params[2][1] === 'yesno' && params[0][3] === G(1), 'name, kind and id taken', params);
  await page.click('[data-fe-save]'); await page.waitForTimeout(1500); await settled();
  const stored = await page.evaluate(() => { const A = window.bimcraftFamilies; return A.api && A.state.fams.map((f) => f.key + ':' + f.source); });
  ok((stored || []).includes('fam-table:project'), 'the family is saved in the project', stored);

  console.log('== 5: a schedule column');
  await page.click('[data-rtab="props"]').catch(() => {});
  await call('selection_set', { guids: [wall] }); await page.waitForSelector('[data-ops-block]', { state: 'attached' }); await page.waitForTimeout(400);
  await page.evaluate(() => { document.querySelector('[data-ops-block]').open = true; });
  await page.selectOption('[data-ops-pick]', 'Handover'); await page.click('[data-ops-put]'); await page.waitForTimeout(1200); await settled();
  await page.evaluate(() => { document.querySelector('[data-ops-block]').open = true; });
  await page.fill('[data-ops-input="Installer"]', 'Ana'); await page.press('[data-ops-input="Installer"]', 'Tab'); await page.waitForTimeout(1200); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(400);
  await page.evaluate(() => { const h = document.querySelector('[data-msched-sec] [data-af="closed"]'); if (h) h.click(); });
  await page.selectOption('[data-msched-kind]', 'walls'); await page.waitForTimeout(500);
  await page.fill('[data-sched-prop]', 'Installer'); await page.click('[data-sched-prop-add]'); await page.waitForTimeout(900);
  const tbl = await page.evaluate(() => ({ head: [...document.querySelectorAll('[data-msched] thead th')].map((x) => x.textContent), rows: [...document.querySelectorAll('[data-msched] tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent)) }));
  ok(tbl.head.some((h) => /Installer/.test(h)) && tbl.rows.some((r) => r.includes('Ana')), 'the Walls schedule has the column with the value', tbl);

  console.log('== 6: write by command');
  await command('SHAREDWRITE');
  await page.keyboard.press('Enter');
  try { await page.waitForSelector('[data-ops-tick]', { timeout: 6000 }); ok(true, 'typed: write a shared parameter file'); }
  catch (e) { ok(false, 'typed: write', await diag()); await page.evaluate(() => window.ccInput.run('tools.sharedwrite')); await page.waitForSelector('[data-ops-tick]'); }
  await usual();
  const w = await download(() => page.click('[data-ops-filego]'));
  const bytes = fs.readFileSync(w.path), text = bytes.subarray(2).toString('utf16le');
  ok(w.name === 'shared-parameters.txt' && bytes[0] === 0xff && bytes[1] === 0xfe && text.includes('\r\n'), 'UTF-16 LE with a byte order mark, CRLF', w.name);
  ok(dataRows(text) === dataRows(SAMPLE), 'same ids, names, groups and datatype words', [dataRows(text), dataRows(SAMPLE)]);
  await closeOps();

  console.log('== 7: a type table from .ods');
  const famSizes = () => page.evaluate(() => { window.bimcraftFamilies.api.read(); return window.bimcraftFamilies.state.fams.find((f) => f.key === 'fam-table')?.sizes.map((z) => z.name) || []; });
  const before = (await famSizes()).length;
  await page.evaluate(() => window.bimcraftFamilies.api.openFamily('fam-table')); await page.waitForSelector('[data-fam-odsin]');
  await chooser(() => page.click('[data-fam-odsin]'), lockedFile);
  ok(/password/.test(await page.textContent('[data-fam-err]')), 'a password protected file is refused in words', await page.textContent('[data-fam-err]'));
  await chooser(() => page.click('[data-fam-odsin]'), notSheet);
  ok(/not an .ods spreadsheet/.test(await page.textContent('[data-fam-err]')), 'a zip that is not a spreadsheet is refused', await page.textContent('[data-fam-err]'));
  await chooser(() => page.click('[data-fam-odsin]'), odsFile);
  await page.waitForSelector('[data-fam-odsdlg]');
  ok((await page.locator('[data-fam-odssheet] option').count()) === 2 && (await page.locator('[data-fam-odstable] tbody tr').count()) === 12, 'a sheet picker, and a preview of 12 types', await page.textContent('[data-fam-odsview]'));
  await page.selectOption('[data-fam-odssheet]', '1'); await page.waitForTimeout(300);
  ok((await page.locator('[data-fam-odstable] tbody tr').count()) === 1, 'the other sheet previews its own');
  await page.selectOption('[data-fam-odssheet]', '0'); await page.waitForTimeout(300);
  await page.click('[data-fam-odsok]'); await page.waitForTimeout(2500); await settled();
  const after = await famSizes();
  ok(after.length === before + 12 && after.some((n) => /T12$/.test(n)), '12 sizes added with their names', { before, after });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  await page.click('[data-act="undo"]'); await page.waitForTimeout(1200); await settled();
  ok((await famSizes()).length === before, 'one Undo takes them away', await famSizes());

  console.log('== 8: by command, picking the family by name');
  await command('TYPETABLE');
  await page.keyboard.press('Enter');
  try { await page.waitForSelector('[data-fam-odspick]', { timeout: 6000 }); ok(true, 'typed: type table from a spreadsheet'); }
  catch (e) { ok(false, 'typed: type table', await diag()); await page.evaluate(() => window.ccInput.run('tools.typetable')); await page.waitForSelector('[data-fam-odspick]'); }
  await usual();
  await page.selectOption('[data-fam-odsfam]', 'fam-table');
  await chooser(() => page.click('[data-fam-odschoose]'), odsFile);
  await page.waitForSelector('[data-fam-odsdlg]');
  await page.click('[data-fam-odsok]'); await page.waitForTimeout(2500); await settled();
  ok((await famSizes()).length === before + 12, 'loaded again by the command', await famSizes());

  console.log('== 9: saved IFC');
  const ifc = await download(() => page.evaluate(() => document.querySelector('[data-save]').click()));
  const txt = fs.readFileSync(ifc.path, 'utf8');
  ok(txt.includes(G(1)) && txt.includes(G(3)) && /'Installer'/.test(txt), 'the ids are kept in the model file');
  ok(problems.filter((m) => !/status of 429/.test(m)).length === 0, 'no console errors', problems.slice(0, 4));
} catch (e) { fail++; console.log('  FAIL ' + e.message); console.log(problems.slice(0, 4)); }
await browser.close();
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
