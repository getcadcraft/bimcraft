#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1269: which sheets draw a callout larger (views-model.js calloutSheetRef) and the view switch's
 * default, no browser.   node tools/bimcraft-test/callout-sheet-ref-test.mjs */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const V = await import(pathToFileURL(path.join(DEV, 'views-model.js')).href);
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' ' + JSON.stringify(d) : '')); } };
const view = (ref, kind = 'callout') => ({ kind, ref, x: 0, y: 0 });
const sheet = (id, number, views, title = '') => ({ id, number, title, views });
const S = [sheet('sheet-1', 'A-501', [view('callout-1')])];
ok(V.calloutSheetRef('callout-1', []) === null && V.calloutSheetRef('callout-2', S) === null, 'on no sheet: null');
ok(JSON.stringify(V.calloutSheetRef('callout-1', S)) === '{"number":"A-501","n":1,"more":[]}', 'on one sheet: its number and the place on it', V.calloutSheetRef('callout-1', S));
ok(V.calloutSheetRef('callout-1', [sheet('sheet-1', 'A-510', [view('callout-1')])]).number === 'A-510', 'a renumbered sheet is followed');
const two = V.calloutSheetRef('callout-1', [sheet('sheet-2', 'A-900', [view('callout-1')]), sheet('sheet-1', 'A-60', [view('x', 'plan'), view('callout-1'), view('callout-1')])]);
ok(two.number === 'A-60' && two.n === 2 && two.more.join() === 'A-900', 'two sheets: the first by sheet number (natural order), the other listed once', two);
ok(V.calloutSheetRef('callout-1', [sheet('sheet-1', '', [view('callout-1')], 'Details')]).number === 'Details', 'a sheet without a number goes by its title');
ok(!('noSheetRef' in V.cleanPlanTemplate('t', {})) && !('noSheetRef' in V.effectiveView(null, [], 3000, 'plan')), 'the switch is on by default and writes nothing');
const tpl = V.cleanPlanTemplate('Quiet', { noSheetRef: true });
ok(tpl.noSheetRef === true && V.effectiveView({ template: 'Quiet' }, [tpl], 3000, 'plan').noSheetRef === true, 'a template carries it off');
ok(!V.effectiveView({ template: 'T', noSheetRef: true }, [V.cleanPlanTemplate('T', {})], 3000, 'plan').noSheetRef, 'under a template the template decides');
ok(V.effectiveView({ noSheetRef: true }, [], 3000, 'rcp').noSheetRef === true, 'a ceiling plan has its own switch');
const en = JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8'));
for (const k of ['model.co.ref', 'model.co.tip', 'model.pv.sheetref']) ok(typeof en[k] === 'string' && (k === 'model.co.ref' || typeof en['@context'][k] === 'string'), 'lang key ' + k);
// MW.1486: callouts on sections and elevations
const VC = await import(pathToFileURL(path.join(DEV, 'view-callouts.js')).href);
const EV = await import(pathToFileURL(path.join(DEV, 'elev-edit.js')).href);
const KT = await import(pathToFileURL(path.join(DEV, 'kind-template-store.js')).href);
const G = '0123456789012345678901', P = (k) => JSON.stringify(V.parseViewKey(k));
ok(P('section:' + G) === '{"kind":"section","ref":"' + G + '"}' && P('elevation:north') === '{"kind":"elevation","ref":"north"}' && V.parseViewKey('elevation:up') === null, 'section and elevation parents are view keys');
const cos = [{ id: 'callout-1', name: 'Eaves', parent: 'section:' + G, crop: [0, 0, 1000, 800], scale: 10 }, { id: 'callout-2', name: 'Drip', parent: 'callout:callout-1', crop: [100, 100, 400, 400], scale: 5 },
  { id: 'callout-3', name: 'Door', parent: 'elevation:north', crop: [0, 0, 900, 2100], scale: 20 }];
const chain = V.calloutRoot(cos, 'callout-2', new Set(), new Set([G]));
ok(chain.kind === 'section' && chain.ref === G && chain.chain.join() === 'callout-1,callout-2', 'a callout inside a section callout has the section as root', chain);
ok(V.calloutRoot(cos, 'callout-2', new Set(), new Set()) === null && V.calloutRoot(cos, 'callout-3', new Set()).kind === 'elevation', 'a section gone: missing; an elevation is always there');
ok(V.calloutsInside(cos, 'callout-1').join() === 'callout-2' && VC.projectedRoot(cos, 'callout-2').key === 'section:' + G, 'inside and root key');
const OLD = /^(plan|rcp|callout):(.+)$/, kept = cos.filter((c) => OLD.test(c.parent));
ok(kept.map((c) => c.id).join() === 'callout-2' && V.calloutRoot(kept, 'callout-2', new Set()) === null, 'an older reader skips the new ones; the one inside them reads as missing, nothing throws');
const words = (n, s) => n + ' / ' + s, on = [sheet('sheet-1', 'A-510', [view('callout-1')]), sheet('sheet-2', 'A-900', [view('callout-1')])];
const m = VC.calloutMarks(cos, 'section:' + G, on, false, words);
ok(m.length === 1 && m[0].label.join('|') === 'Eaves|1 / A-510' && m[0].sheets.join() === 'A-510,A-900', 'the frame on the section names its sheet, the rest for the hover note', m);
ok(VC.calloutMarks(cos, 'section:' + G, [], false, words)[0].label[1] === '\u2013' && VC.calloutMarks(cos, 'section:' + G, on, true, words)[0].label.join() === 'Eaves', 'a dash on no sheet; the name alone with the switch off');
const fv = VC.framedOnly({ grids: [{ x: 500 }, { x: 5000 }], notes: [{ t: 'level', y: 100, x0: -5000, x1: 5000 }, { t: 'level', y: 3000, x0: -1, x1: 1 }] }, [0, 0, 1000, 800]);
ok(fv.grids.length === 1 && fv.notes.length === 1 && fv.notes[0].x0 === 0 && fv.notes[0].x1 === 1000 && fv.bounds.x1 === 1000, 'the callout view shows only the framed part', fv);
const F = EV.frameOf('callout:callout-2', { levels: [{ id: 1, guid: 'L', elevation: 0 }], sections: [{ guid: G, id: 2, storey: 1, a: [0, 0], b: [1000, 0], look: 'left', depth: 0 }], callouts: cos });
ok(F && F.kind === 'section' && F.key === 'callout:callout-2', 'a callout view edits in its section\'s frame', F);
ok(KT.cleanSettings('section', { noSheetRef: true }).noSheetRef === true && KT.cleanSettings('elevation', {}).noSheetRef === false, 'section and elevation templates carry the switch, on by default');
console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
