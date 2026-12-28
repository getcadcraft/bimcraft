#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-ids-editor.mjs — MW.1472 in the real page (/lab/bimcraft): write an IDS in the app, check while writing, save, load back.
 *   tools/gpu-remote/run.sh --session mw1472 --lab --with fixtures/showcase --timeout 600 -- tools/bimcraft-test/browser-ids-editor.mjs   (workstation)
 * The model is the showcase house with a fire rating (30 on four doors, 45 on three) and a number 1..7 on its seven doors.
 * Pictures land in tmp/mw1472/.
 */
// gpu-with: fixtures/showcase
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as gpu from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');
const SHOTS = path.join(REPO, 'tmp/mw1472');
fs.mkdirSync(SHOTS, { recursive: true });
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1472-'));
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };

// the model
let ifc = fs.readFileSync(path.join(REPO, 'fixtures/showcase/bimcraft-house.ifc'), 'utf8');
const doors = [...ifc.matchAll(/^#(\d+)=\s*IFCDOOR\(/gm)].map((m) => m[1]);
let n = 900000;
const add = [];
doors.forEach((d, i) => {
  const g = (k) => '0MW1472' + String(k).padStart(2, '0') + 'AAAAAAAAAAA' + String(i).padStart(2, '0');
  add.push(`#${++n}=IFCPROPERTYSINGLEVALUE('FireRating',$,IFCLABEL('${i < 4 ? '30' : '45'}'),$);`, `#${n + 1}=IFCPROPERTYSET('${g(1)}',$,'Pset_DoorCommon',$,(#${n}));`, `#${n + 2}=IFCRELDEFINESBYPROPERTIES('${g(2)}',$,$,$,(#${d}),#${n + 1});`,
    `#${n + 3}=IFCPROPERTYSINGLEVALUE('Rank',$,IFCREAL(${i + 1}.),$);`, `#${n + 4}=IFCPROPERTYSET('${g(3)}',$,'Test_Doors',$,(#${n + 3}));`, `#${n + 5}=IFCRELDEFINESBYPROPERTIES('${g(4)}',$,$,$,(#${d}),#${n + 4});`);
  n += 5;
});
ifc = ifc.replace(/ENDSEC;\s*END-ISO-10303-21;/, add.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;');
const MODEL = path.join(DIR, 'doors.ifc');
fs.writeFileSync(MODEL, ifc);

const s = (v) => '<simpleValue>' + v + '</simpleValue>';
const FOREIGN = path.join(DIR, 'foreign.ids');
fs.writeFileSync(FOREIGN, `<?xml version="1.0" encoding="utf-8"?>
<ids:ids xmlns:ids="http://standards.buildingsmart.org/IDS" xmlns:xs="http://www.w3.org/2001/XMLSchema">
 <ids:info><ids:title>From a client &amp; co</ids:title><ids:author>a@b.example</ids:author><ids:date>2026-01-05</ids:date></ids:info>
 <ids:specifications>
  <ids:specification name="Ratings &lt;doors&gt;" ifcVersion="IFC4 IFC2X3" identifier="D1" description="d">
   <ids:applicability minOccurs="0" maxOccurs="unbounded"><ids:entity><ids:name>${s('IFCDOOR').replace(/simpleValue/g, 'ids:simpleValue')}</ids:name></ids:entity></ids:applicability>
   <ids:requirements>
    <ids:classification cardinality="optional"><ids:value><xs:restriction base="xs:string"><xs:minLength value="2"/></xs:restriction></ids:value><ids:system><ids:simpleValue>Uniclass</ids:simpleValue></ids:system></ids:classification>
    <ids:property dataType="IFCLABEL" instructions="From the fire report" cardinality="required"><ids:propertySet><ids:simpleValue>Pset_DoorCommon</ids:simpleValue></ids:propertySet><ids:baseName><ids:simpleValue>FireRating</ids:simpleValue></ids:baseName><ids:value><xs:restriction base="xs:string"><xs:pattern value="[34][0-9]"/></xs:restriction></ids:value></ids:property>
   </ids:requirements>
  </ids:specification>
  <ids:specification name="No furniture of wood" ifcVersion="IFC4">
   <ids:applicability minOccurs="0" maxOccurs="0"><ids:entity><ids:name><xs:restriction base="xs:string"><xs:enumeration value="IFCFURNITURE"/><xs:enumeration value="IFCSLAB"/></xs:restriction></ids:name></ids:entity><ids:material><ids:value><ids:simpleValue>Balsa</ids:simpleValue></ids:value></ids:material></ids:applicability>
  </ids:specification>
  <ids:specification name="Doors are in a storey" ifcVersion="IFC4">
   <ids:applicability minOccurs="1" maxOccurs="unbounded"><ids:entity><ids:name><ids:simpleValue>IFCDOOR</ids:simpleValue></ids:name></ids:entity></ids:applicability>
   <ids:requirements><ids:partOf relation="IFCRELCONTAINEDINSPATIALSTRUCTURE" cardinality="required"><ids:entity><ids:name><ids:simpleValue>IFCBUILDINGSTOREY</ids:simpleValue></ids:name></ids:entity></ids:partOf></ids:requirements>
  </ids:specification>
 </ids:specifications>
</ids:ids>`);

const browser = await gpu.launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(gpu.labCookie());
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
page.on('console', (m) => { if (m.type() !== 'error') return; const url = m.location()?.url || ''; if (!(/429/.test(m.text()) && /\/api\/(account\/library-session|library\/connect-auto)$/.test(url))) problems.push('console: ' + m.text() + ' ' + url); });
page.on('response', (r) => { if (r.status() >= 400) console.log('   HTTP ' + r.status() + ' ' + r.url()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const shot = (name) => page.screenshot({ path: path.join(SHOTS, name + '.png') }).catch(() => {});
const waitStatus = (src, timeout = 90000) => page.waitForFunction((re) => new RegExp(re).test(document.querySelector('[data-status]')?.textContent || ''), src, { timeout });
const openModel = async () => {
  await page.setInputFiles('[data-file]', MODEL);
  await waitStatus('^Opened ');
  await page.evaluate(() => { const d = document.querySelector('[data-ids-details]'); let p = d; while (p) { if (p.tagName === 'DETAILS') p.open = true; p = p.parentElement; } });
};
const q = (sel) => page.locator('[data-ied] ' + sel);
const counts = () => q('[data-ied-counts]').textContent();
const waitCounts = async (text) => { try { await page.waitForFunction((w) => (document.querySelector('[data-ied] [data-ied-counts]')?.textContent || '') === w, text, { timeout: 20000 }); return true; } catch (e) { return false; } };
const result = () => page.evaluate(() => window.bimcraftIds.session.state.result?.specs.map((x) => [x.name, x.status, x.applicable, x.failed, x.cardinality].join('|')) || null);
const specsShape = () => page.evaluate(() => JSON.stringify(window.bimcraftIds.session.state.ids.specs, (k, v) => (k === 'rx' ? undefined : v)));
const loadIds = async (file) => { const before = await page.evaluate(() => window.bimcraftIds.session.state.record?.hash || ''); await page.setInputFiles('[data-ids-input]', file); await page.waitForFunction((h) => { const s = window.bimcraftIds.session.state; return s.record && s.result && s.record.hash !== h; }, before, { timeout: 30000 }); };
const save = async (name) => { const [dl] = await Promise.all([page.waitForEvent('download'), q('[data-ied-save]').click()]); const file = path.join(DIR, name); await dl.saveAs(file); return { file, name: dl.suggestedFilename(), text: fs.readFileSync(file, 'utf8') }; };

try {
  await page.goto(gpu.BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.bimcraftIds, null, { timeout: 60000 });
  await openModel();
  console.log('== 1: New IDS');
  ok(doors.length === 7, 'the model has seven doors', String(doors.length));
  await page.click('[data-ids-new]');
  ok(await q('[data-ied-save]').isVisible() && (await q('[data-ied-item]').count()) === 0, 'an empty editor');
  await q('[data-ied-info="title"]').fill('Door requirements');

  console.log('== 2: doors have a fire rating');
  await q('[data-ied-spec-add]').click();
  await q('[data-ied-spec-f="name"]').fill('Doors have a fire rating');
  await q('[data-ied-in="applicability.0.name"]').fill('IFCDOOR');
  await q('[data-ied-addkind="requirements"]').selectOption('property');
  await q('[data-ied-list="requirements"] [data-ied-addline]').click();
  await q('[data-ied-in="requirements.0.propertySet"]').fill('Pset_DoorCommon');
  await q('[data-ied-in="requirements.0.baseName"]').fill('FireRating');
  await q('[data-ied-kind="requirements.0.value"]').selectOption('list');
  await q('[data-ied-in="requirements.0.value"]').fill('30\n60');
  ok(await waitCounts('7 apply, 4 pass, 3 fail'), '7 doors apply, 4 pass, 3 fail', await counts());
  ok((await q('[data-ied-failing] li').count()) === 3, 'the failing doors are listed beside the specification');
  await page.evaluate(() => window.ccProblems.open({}));
  const inProblems = () => page.evaluate(() => [...document.querySelectorAll('#ccp-panel *')].filter((e) => !e.children.length && /Doors have a fire rating/.test(e.textContent)).length);
  await page.waitForTimeout(800);
  ok((await inProblems()) >= 1 && (await page.evaluate(() => window.bimcraftIds.session.state.result.counts.failedElements)) === 3, 'Problems lists the failing doors', String(await inProblems()));
  await shot('2-fail');

  console.log('== 3: the list takes the failing value');
  await q('[data-ied-in="requirements.0.value"]').fill('30\n60\n45');
  ok(await waitCounts('7 apply, 7 pass, 0 fail'), 'they pass without pressing anything', await counts());
  await q('[data-ied-in="requirements.0.value"]').fill('30\n60');
  ok(await waitCounts('7 apply, 4 pass, 3 fail'), 'and fail again');

  console.log('== 7: pattern and range');
  await q('[data-ied-kind="requirements.0.value"]').selectOption('pattern');
  await q('[data-ied-in="requirements.0.value"]').fill('3.');
  ok(await waitCounts('7 apply, 4 pass, 3 fail'), 'pattern "3." passes 30, fails 45', await counts());
  await q('[data-ied-in="requirements.0.value"]').fill('[34].');
  ok(await waitCounts('7 apply, 7 pass, 0 fail'), 'pattern "[34]." passes both', await counts());
  await q('[data-ied-in="requirements.0.propertySet"]').fill('Test_Doors');
  await q('[data-ied-in="requirements.0.baseName"]').fill('Rank');
  await q('[data-ied-datatype]').fill('IFCREAL');
  await q('[data-ied-kind="requirements.0.value"]').selectOption('between');
  await q('[data-ied-in="requirements.0.value.min"]').fill('1');
  await q('[data-ied-in="requirements.0.value.max"]').fill('4');
  ok(await waitCounts('7 apply, 4 pass, 3 fail'), 'between 1 and 4, ends included: 4 pass', await counts());
  await q('[data-ied-inc="max"]').uncheck();
  ok(await waitCounts('7 apply, 3 pass, 4 fail'), 'upper end excluded: 3 pass', await counts());
  await q('[data-ied-in="requirements.0.propertySet"]').fill('Pset_DoorCommon');
  await q('[data-ied-in="requirements.0.baseName"]').fill('FireRating');
  await q('[data-ied-datatype]').fill('IFCLABEL');
  await q('[data-ied-kind="requirements.0.value"]').selectOption('list');
  await q('[data-ied-in="requirements.0.value"]').fill('30\n60');
  ok(await waitCounts('7 apply, 4 pass, 3 fail'), 'back to the list', await counts());

  console.log('== 6: a required name left empty');
  await q('[data-ied-spec-f="name"]').fill('');
  await q('[data-ied-in="requirements.0.baseName"]').fill('');
  await page.waitForTimeout(1200);
  const faults = await q('[data-ied-faults]').innerText();
  ok(/no name/.test(faults) && /propertySet and a baseName/.test(faults), 'the faults are listed beside the specification', faults);
  const faulty = await save('faulty.ids');
  ok(/name=""/.test(faulty.text) && !/<baseName>/.test(faulty.text), 'and the file can still be saved');
  await q('[data-ied-spec-f="name"]').fill('Doors have a fire rating');
  await q('[data-ied-in="requirements.0.baseName"]').fill('FireRating');
  ok(await waitCounts('7 apply, 4 pass, 3 fail'), 'put right');

  console.log('== draft');
  await page.waitForTimeout(800);
  await q('[data-ied-close]').click();
  ok(await q('[data-ied-close-keep]').isVisible(), 'closing with unsaved changes asks');
  await q('[data-ied-close-keep]').click();
  ok((await page.evaluate(() => window.bimcraftIds.session.state.record)) === null, 'closing leaves the model without an IDS');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => !!window.bimcraftIds, null, { timeout: 60000 });
  await openModel();
  await page.click('[data-ids-new]');
  await q('[data-ied-draft-go]').click();
  ok((await q('[data-ied-info="title"]').inputValue()) === 'Door requirements' && await waitCounts('7 apply, 4 pass, 3 fail'), 'the draft survives a reload');

  console.log('== 4: save, reload, load');
  const mine = await save('mine.ids');
  ok(mine.name === 'Door requirements.ids' && /<xs:enumeration value="60"\/>/.test(mine.text), 'saved as ' + mine.name);
  const wrote = await result();
  await q('[data-ied-close]').click();
  ok(!(await page.locator('[data-ied]').evaluate((d) => d.open)), 'closes without asking once saved');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => !!window.bimcraftIds, null, { timeout: 60000 });
  await openModel();
  await loadIds(mine.file);
  ok(JSON.stringify(await result()) === JSON.stringify(wrote), 'the loaded file gives the same specification and result', JSON.stringify([wrote, await result()]));

  console.log('== 5: someone else\'s file, edit nothing, save, load');
  await loadIds(FOREIGN);
  const r1 = await result(), shape1 = await specsShape();
  await page.click('[data-ids-edit]');
  await page.waitForTimeout(1500);
  await shot('5-foreign');
  ok((await q('[data-ied-item]').count()) === 3 && (await q('[data-ied-kind="requirements.0.value"]').inputValue()) === 'other' && (await q('[data-ied-kind="requirements.1.value"]').inputValue()) === 'pattern', 'three specifications; the pattern and a length rule shown');
  const again = await save('again.ids');
  await q('[data-ied-close]').click();
  await loadIds(again.file).catch(() => {});
  ok(JSON.stringify(await result()) === JSON.stringify(r1), 'the same result on the model', JSON.stringify([r1, await result()]));
  ok((await specsShape()) === shape1, 'the same specifications');

  console.log('== 8: Use for this model, undo');
  await page.click('[data-ids-edit]');
  await q('[data-ied-info="title"]').fill('Changed title');
  await q('[data-ied-use]').click();
  await page.waitForFunction(() => /now the model/.test(document.querySelector('[data-ied-msg]')?.textContent || ''), null, { timeout: 30000 });
  await q('[data-ied-close]').click();
  const title = () => page.evaluate(() => window.bimcraftIds.session.state.ids?.info.title || null);
  ok((await title()) === 'Changed title', 'the model has the edited IDS');
  const undo = page.locator('[data-toolbar] [data-act="undo"]');
  if (await undo.isVisible()) await undo.click(); else { await page.locator('[data-status]').click().catch(() => {}); await page.keyboard.press('Control+z'); }
  await page.waitForTimeout(2500);
  ok((await title()) === 'From a client & co', 'one undo step takes it off again (the one loaded before is back)', String(await title()));
  await page.click('[data-ids-edit]');
  await shot('8-editor');

  console.log('== 9: with no model; every kind of line; copy, up, down, remove');
  await q('[data-ied-close]').click().catch(() => {});
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => !!window.bimcraftIds, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelector('[data-ids-new]').click());
  await page.waitForTimeout(800);
  if (await q('[data-ied-draft-new]').isVisible()) await q('[data-ied-draft-new]').click();
  await q('[data-ied-spec-add]').click();
  ok(await waitCounts('No counts: open an IFC model to check while you write.') && await q('[data-ied-use]').isDisabled(), 'no model: the editor works, no counts, Use is off', await counts());
  for (const [list, kind] of [['applicability', 'attribute'], ['applicability', 'partOf'], ['requirements', 'classification'], ['requirements', 'material'], ['requirements', 'entity']]) {
    await q('[data-ied-addkind="' + list + '"]').selectOption(kind);
    await q('[data-ied-list="' + list + '"] [data-ied-addline]').click();
  }
  await q('[data-ied-in="applicability.0.name"]').fill('ifcwall');
  await q('[data-ied-in="applicability.0.name"]').blur();
  await q('[data-ied-in="applicability.1.name"]').fill('Name');
  await q('[data-ied-relation]').selectOption('IFCRELAGGREGATES');
  await q('[data-ied-in="applicability.2.name"]').fill('IFCBUILDING');
  await q('[data-ied-in="requirements.0.system"]').fill('Uniclass');
  await q('[data-ied-spec-f="name"]').fill('All kinds');
  await q('[data-ied-spec-copy]').click();
  await q('[data-ied-spec-f="name"]').fill('The copy');
  await q('[data-ied-spec-up]').click();
  ok((await q('[data-ied-item]').first().innerText()).startsWith('The copy'), 'copy, then up');
  await q('[data-ied-spec-down]').click();
  await q('[data-ied-spec-remove]').click();
  ok((await q('[data-ied-item]').count()) === 1 && (await q('[data-ied-spec-f="name"]').inputValue()) === 'All kinds', 'down, then remove');
  const all = await save('all.ids');
  ok(['IFCWALL', '<attribute', 'relation="IFCRELAGGREGATES"', '<classification cardinality="required">', '<material cardinality="required"', 'IFCBUILDING'].every((x) => all.text.includes(x)), 'every kind of line is in the file', all.text);
  await shot('9-nomodel');
} catch (e) { fail++; console.log('  FAIL ' + (e.stack || e).toString().slice(0, 900)); await shot('crash'); }
ok(problems.length === 0, 'no console errors', problems.slice(0, 5).join(' | '));
await browser.close();
fs.rmSync(DIR, { recursive: true, force: true });
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
