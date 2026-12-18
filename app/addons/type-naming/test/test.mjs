#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test.mjs — Type naming rules (MW.33): the rule engine in Node, no DOM and no model.
 *   node public_html/assets/apps/bimcraft/0.15.1/addons/type-naming/test/test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ADDON = path.resolve(HERE, '..');
const E = await import(pathToFileURL(path.join(ADDON, 'lib/engine.js')).href);
const C = await import(pathToFileURL(path.join(ADDON, 'lib/colors.js')).href);
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, { got: a, want: b });

const L = (mat, t, color = '', fn = 'finish') => ({ mat, t, color, fn });
const wall = (id, name, layers) => ({ id, category: 'wall', name, layers, total: layers.reduce((s, l) => s + l.t, 0), props: { Key: 'wall-' + id, LOD: '300' } });
const set = E.starterSet('metric');

// ---- lengths
eq(E.fmtLength(12.5, set), '12.5', 'fmtLength keeps 12.5');
eq(E.fmtLength(100, set), '100', 'fmtLength trims zeros');
eq(E.fmtLength(12.54, { ...set, round: 0 }), '13', 'round 0');
eq(E.fmtLength(12.54, { ...set, round: 2 }), '12.54', 'round 2');
eq(E.fmtLength(12.5, { ...set, showUnit: true }), '12.5 mm', 'metric unit');
eq(E.fmtLength(25.4, { ...set, units: 'imperial', round: 2 }), '1', 'imperial one inch');
eq(E.fmtLength(38.1, { ...set, units: 'imperial', round: 2, showUnit: true }), '1.5"', 'imperial inch mark');
eq(E.fmtLength(0.4, { ...set, round: 0 }), '0', 'rounds down');

// ---- layers: order, merge, counts
const a = wall('a', 'Old A', [L('Gypsum', 12.5), L('Gypsum', 12.5), L('Studs', 100, '', 'structure'), L('Gypsum', 12.5)]);
eq(E.mergeLayers(a.layers).map((l) => [l.mat, l.n]), [['Gypsum', 2], ['Studs', 1], ['Gypsum', 1]], 'only adjacent identical layers merge');
eq(E.buildName(a, set), 'Wall 137.5 - 2x12.5 Gypsum + 100 Studs + 12.5 Gypsum', 'starter wall name with merge');
const noMerge = JSON.parse(JSON.stringify(set)); noMerge.rules.wall.tokens[2].merge = false;
eq(E.buildName(a, noMerge), 'Wall 137.5 - 12.5 Gypsum + 12.5 Gypsum + 100 Studs + 12.5 Gypsum', 'merge off');
const rev = JSON.parse(JSON.stringify(set)); rev.rules.wall.tokens[2].order = 'inside-out';
eq(E.buildName(a, rev), 'Wall 137.5 - 12.5 Gypsum + 100 Studs + 2x12.5 Gypsum', 'inside to outside');
const fmt = JSON.parse(JSON.stringify(set)); Object.assign(fmt.rules.wall.tokens[2], { sep: '/', format: '{mat}{t}', mergeFormat: '{mat}{n}x{t}' });
eq(E.buildName(a, fmt), 'Wall 137.5 - Gypsum2x12.5/Studs100/Gypsum12.5', 'own separator and formats');
eq(E.buildName(wall('z', 'z', [L('Concrete', 200)]), E.starterSet('imperial')), 'Wall 7.87 - 7.87 Concrete', 'imperial starter');

eq(E.buildName({ id: 'n', category: 'wall', name: 'Imported', layers: [], total: NaN, props: {} }, set), '', 'a layers rule gives no name to a type without layers');

// ---- prefix, suffix, tokens, empty parts
const s2 = { ...set, rules: { wall: { enabled: true, prefix: 'P-', suffix: '-S', tokens: [{ type: 'text', text: 'W' }, { type: 'prop', name: 'LOD', pre: ' L' }, { type: 'prop', name: 'Missing', pre: ' x' }, { type: 'name', pre: ' (', post: ')' }] } } };
eq(E.buildName(a, s2), 'P-W L300 (Old A)-S', 'prefix, suffix, property, empty skipped, current name');
eq(E.buildName({ ...a, category: 'door' }, s2), null, 'no rule for the category: untouched');
eq(E.buildName(a, { ...s2, rules: { wall: { ...s2.rules.wall, enabled: false } } }), null, 'disabled rule: untouched');

// ---- replacements and colour names
const s3 = { ...set, replacements: [{ find: 'Gypsum', replace: 'GWB' }, { find: 'Studs', replace: 'Stud' }] };
eq(E.buildName(a, s3), 'Wall 137.5 - 2x12.5 GWB + 100 Stud + 12.5 GWB', 'replacement pairs on materials');
const door = { id: 'd1', category: 'door', name: 'Door 900', family: 'Single door', layers: [], total: NaN, props: { Width: 900, Height: 2100 } };
eq(E.buildName(door, set), 'Single door 900x2100', 'door from family and size values');
eq(E.buildName({ ...door, props: { Width: 914.4, Height: 2032 } }, { ...E.starterSet('imperial'), round: 0 }), 'Single door 36x80', 'door in inches');
const col = { ...set, rules: { door: { enabled: true, prefix: '', suffix: '', tokens: [{ type: 'family' }, { type: 'prop', name: 'Color', pre: ' ' }] } } };
eq(E.buildName({ ...door, props: { Color: '#ff0000' } }, col), 'Single door Red', 'hex color to name');
eq(E.buildName({ ...door, props: { Color: '0, 0, 255' } }, col), 'Single door Blue', 'r,g,b to name');
eq(E.buildName({ ...door, props: { Color: 'rgb(250, 250, 250)' } }, col), 'Single door White', 'rgb() near white');
eq(E.buildName({ ...door, props: { Color: '#ff0000' } }, { ...col, colorNames: false }), 'Single door #ff0000', 'color names off');
eq(E.buildName({ ...door, props: { Color: '#ff0000' } }, { ...col, replacements: [{ find: 'Red', replace: 'Rouge' }] }), 'Single door Rouge', 'replacement after the color name');
eq(E.buildName(wall('c', 'c', [L('Paint', 1, '#00aa33')]), { ...set, rules: { wall: { enabled: true, prefix: '', suffix: '', tokens: [{ type: 'layers', format: '{mat} {color}', sep: '+' }] } } }), 'Paint Green', 'layer color field');
eq(C.parseRgb('#abc'), [170, 187, 204], 'short hex'); eq(C.parseRgb('300,0,0'), null, 'out of range is not a color'); eq(C.parseRgb('Red'), null, 'a word is not a color');
eq(C.colorName([0, 0, 0]), 'Black', 'black'); eq(C.colorName([130, 80, 40]), 'Brown', 'brown'); eq(C.colorize('Oak'), 'Oak', 'a word stays');

// ---- preview, duplicates, unchanged, selection
const recs = [
  wall('1', 'Brick wall 1', [L('Brick', 100), L('Studs', 90, '', 'structure')]),
  wall('2', 'Brick wall 2', [L('Brick', 100), L('Studs', 90, '', 'structure')]),
  wall('3', 'Wall 112.5 - 12.5 Gypsum + 100 Studs', [L('Gypsum', 12.5), L('Studs', 100, '', 'structure')]),
  { ...door, id: 'd1', name: 'Single door x' },
];
let rows = E.previewRows(recs, set);
eq(rows.map((r) => r.status), ['dup', 'dup', 'same', 'change'], 'two types resolving to one name are both flagged; the already-right one is unchanged');
eq(rows.map((r) => r.checked), [false, false, false, true], 'flagged and unchanged rows start unchecked');
eq(E.applicable(rows).map((r) => r.id), ['d1'], 'only the clean change applies');
rows = E.previewRows(recs, set, { checked: new Set(['1', 'd1']) });
eq(rows.map((r) => r.status), ['dup', 'dup', 'same', 'change'], 'the flags stay when the person ticks');
eq(E.applicable(rows).map((r) => r.id), ['1', 'd1'], 'one of a pair ticked: it applies');
eq(E.applicable(E.previewRows(recs, set, { checked: new Set(['1', '2', 'd1']) })).map((r) => r.id), ['d1'], 'both of a pair ticked: neither applies');
rows = E.previewRows([recs[0], { ...recs[1], layers: [L('Brick', 100), L('Studs', 95, '', 'structure')] }], set);
eq(rows.map((r) => r.status), ['change', 'change'], 'different layers: no clash');
// a new name that collides with a type no rule touches
const mixed = [wall('1', 'Old', [L('Brick', 100)]), { id: 'x', category: 'ceiling', name: 'Ceiling 15 - 15 Gyp', layers: [], total: 15, props: {} }];
const s4 = { ...set, rules: { wall: { enabled: true, prefix: '', suffix: '', tokens: [{ type: 'text', text: 'Same' }] }, ceiling: { enabled: false, tokens: [] } } };
eq(E.previewRows(mixed, s4).map((r) => r.status), ['change'], 'a disabled category is not previewed');
const mixed2 = [wall('1', 'Old', [L('Brick', 100)]), wall('2', 'Same', [L('Brick', 100)])];
eq(E.previewRows(mixed2, s4).map((r) => r.status), ['dup', 'dup'].map((s, i) => (i === 1 ? 'dup' : s)), 'a rename onto a name another type already has is flagged (Same vs Same: shown as duplicate)');
eq(E.previewRows([{ ...mixed2[0] }], { ...s4, rules: { wall: { enabled: true, tokens: [] } } }).map((r) => r.status), ['empty'], 'a rule with no result is flagged empty');
// namespaces: same name in two families is fine, two floors vs a wall is fine
const fam = [{ ...door, id: 'a', family: 'F1', name: 'F1 a', props: { Width: 900, Height: 2100 } }, { ...door, id: 'b', family: 'F2', name: 'F2 b', props: { Width: 900, Height: 2100 } }];
const sf = { ...set, rules: { door: { enabled: true, tokens: [{ type: 'text', text: 'D' }] } } };
eq(E.previewRows(fam, sf).map((r) => r.status), ['change', 'change'], 'different families are different namespaces');
eq(E.previewRows([fam[0], { ...fam[0], id: 'c', name: 'F1 c' }], sf).map((r) => r.status), ['dup', 'dup'], 'same family, same name: duplicate');

// ---- the order of renames never puts two types on one name
const cyc = [wall('a', 'B', [L('x', 1)]), wall('b', 'A', [L('x', 1)])];
const sc = { ...set, rules: { wall: { enabled: true, tokens: [{ type: 'prop', name: 'Swap' }] } } };
cyc[0].props.Swap = 'A'; cyc[1].props.Swap = 'B';
const crow = E.previewRows(cyc, sc, { checked: new Set(['a', 'b']) });
eq(crow.map((r) => r.status), ['change', 'change'], 'a swap is not a duplicate in the end');
const plan = E.renamePlan(crow, cyc);
eq(plan.length, 3, 'a swap goes through one temporary name'); eq(plan.at(-1).name === 'A' || plan.at(-1).name === 'B', true, 'and ends on real names');
const names = new Map(cyc.map((r) => [r.id, r.name])); let clash = false;
for (const s of plan) { names.set(s.id, s.name); if (new Set([...names.values()].map((n) => n.toLowerCase())).size !== names.size) clash = true; }
ok(!clash, 'no two types share a name at any step'); eq([...names.values()].sort(), ['A', 'B'], 'final names');
const chain = [wall('a', 'A', [L('x', 1)]), wall('b', 'B', [L('x', 1)])]; chain[0].props.N = 'B'; chain[1].props.N = 'C';
const cr = E.previewRows(chain, { ...set, rules: { wall: { enabled: true, tokens: [{ type: 'prop', name: 'N' }] } } }, { checked: new Set(['a', 'b']) });
eq(E.renamePlan(cr, chain).map((s) => s.name), ['C', 'B'], 'a chain renames the end first');

// ---- rule sets as JSON
let v = E.validateSet(JSON.stringify(set));
ok(v.ok, 'a starter set validates'); eq(v.set.rules.wall.tokens[2].merge, true, 'tokens survive');
eq(E.validateSet('nope').error, 'json', 'not json'); eq(E.validateSet({ format: 'other' }).error, 'format', 'wrong format'); eq(E.validateSet({ format: E.FORMAT, version: 9 }).error, 'version', 'newer version');
const roundTrip = E.validateSet(JSON.parse(JSON.stringify(E.starterSet('imperial'))));
eq(roundTrip.set, E.starterSet('imperial'), 'export then import gives the same set');
const junk = E.validateSet({ format: E.FORMAT, version: 1, units: 'x', round: 99, replacements: [{ find: '', replace: 'a' }, { find: 'a', replace: 'b' }, 5], rules: { wall: { enabled: true, tokens: [{ type: 'evil' }, { type: 'text', text: 'ok' }] }, bogus: {} } });
eq(junk.set.round, 4, 'rounding is clamped'); eq(junk.set.replacements, [{ find: 'a', replace: 'b' }], 'bad pairs dropped'); eq(junk.set.rules.wall.tokens.length, 1, 'unknown tokens dropped'); ok(!('bogus' in junk.set.rules), 'unknown categories dropped');
// ---- the convenience lock
const locked = await E.lockSet(set, '1234');
ok(/^[0-9a-f]{64}$/.test(locked.lock.hash) && !JSON.stringify(locked).includes('1234'), 'the PIN is stored hashed');
ok(await E.unlockOk(locked, '1234'), 'right PIN opens'); ok(!(await E.unlockOk(locked, '1235')), 'wrong PIN stays shut');
ok(E.validateSet(JSON.parse(JSON.stringify(locked))).set.lock.hash === locked.lock.hash, 'the lock travels in the file');
let threw = false; try { await E.lockSet(set, '1'); } catch { threw = true; } ok(threw, 'a one-character PIN is refused');

// ======================================================================================= 0.13.1: groups, views, sections, sheets
const G = (id, name, fields) => ({ id, category: 'group', name, layers: [], total: NaN, props: { Definition: 'd' + id }, fields: { level: 'Level 1', count: '4', kinds: '3 walls, 1 column', memberTypes: 'Partition A', ...fields } });
eq(E.buildName(G('g1', 'Old group'), set), 'Group - Level 1 - 4 elements', 'group: level and member count');
const gset = { ...set, rules: { group: { enabled: true, prefix: '', suffix: '', tokens: [{ type: 'field', field: 'kinds' }, { type: 'field', field: 'memberTypes', pre: ' of ' }, { type: 'prop', name: 'Definition', pre: ' #' }] } } };
eq(E.buildName(G('g1', 'x'), gset), '3 walls, 1 column of Partition A #dg1', 'group: member kinds, member types, a property');
let grows = E.previewRows([G('g1', 'A'), G('g2', 'B', { level: 'Level 2' })], set);
eq(grows.map((r) => r.newName), ['Group - Level 1 - 4 elements', 'Group - Level 2 - 4 elements'], 'two groups, two names');
eq(E.previewRows([G('g1', 'A'), G('g2', 'B')], set).map((r) => r.status), ['dup', 'dup'], 'two groups with one name are flagged');
// numbers: start, padding, step, order
const S_ = (id, name, number, f = {}) => ({ id, category: 'sheet', name, number, layers: [], total: NaN, props: {}, fields: { view: 'Level 1', viewKind: 'plan', level: 'Level 1', paper: 'A1', viewCount: '1', number, ...f } });
const sheets = [S_('s1', 'Plan', 'X', { view: 'Level 1 plan' }), S_('s2', 'Other', 'Y', { view: 'Section S1' }), S_('s3', 'Third', 'Z', { view: 'Level 3 plan' })];
let srows = E.previewRows(sheets, set);
eq(srows.map((r) => r.newNumber), ['A101', 'A102', 'A103'], 'sheet numbers run from the start with padding');
eq(srows.map((r) => r.newName), ['Level 1 plan', 'Section S1', 'Level 3 plan'], 'sheet titles from the main view');
eq(srows.map((r) => r.status), ['change', 'change', 'change'], 'sheets change');
const ns = JSON.parse(JSON.stringify(set)); ns.rules.sheet.numberTokens = [{ type: 'text', text: 'S-' }, { type: 'number', start: 5, pad: 2, step: 5 }, { type: 'field', field: 'paper', pre: '-' }];
eq(E.previewRows(sheets, ns).map((r) => r.newNumber), ['S-05-A1', 'S-10-A1', 'S-15-A1'], 'start, step, padding and a paper size field');
// a duplicate sheet number
const same = JSON.parse(JSON.stringify(set)); same.rules.sheet.numberTokens = [{ type: 'text', text: 'A1' }];
srows = E.previewRows(sheets, same);
eq(srows.map((r) => r.status), ['dup', 'dup', 'dup'], 'sheets that would share a number are flagged');
eq(E.applicable(srows).length, 0, 'and none applies');
srows = E.previewRows(sheets, same, { checked: new Set(['s1']) });
eq(E.applicable(srows).map((r) => r.id), ['s1'], 'one ticked: it takes the number');
// a number another sheet that is not touched already has
const keep = [S_('s1', 'Plan', 'X'), S_('s2', 'Other', 'A101')];
const only1 = JSON.parse(JSON.stringify(set)); only1.rules.sheet.numberTokens = [{ type: 'text', text: 'A101' }];
eq(E.previewRows(keep, only1, { checked: new Set(['s1']) }).filter((r) => r.id === 's1').map((r) => r.blocked), [true], 'a number another sheet already has blocks the rename');
// swapping two numbers goes through one temporary number
const sw = [S_('a', 'T1', 'A2'), S_('b', 'T2', 'A1')];
const swset = JSON.parse(JSON.stringify(set)); swset.rules.sheet.tokens = []; swset.rules.sheet.numberTokens = [{ type: 'text', text: 'A' }, { type: 'number', start: 1 }];
const swrows = E.previewRows(sw, swset, { checked: new Set(['a', 'b']) });
eq(swrows.map((r) => r.newNumber), ['A1', 'A2'], 'the numbers run in the order of the sheets');
const swplan = E.renamePlan(swrows, sw);
eq(swplan.length, 3, 'a swap of sheet numbers takes one temporary number');
const nums = new Map(sw.map((r) => [r.id, r.number])); let sclash = false;
for (const st of swplan) { nums.set(st.id, st.number); if (new Set(nums.values()).size !== nums.size) sclash = true; }
ok(!sclash, 'no two sheets share a number at any step'); eq([...nums.entries()], [['a', 'A1'], ['b', 'A2']], 'final numbers');
eq(swplan.every((x) => x.name === sw.find((r) => r.id === x.id).name), true, 'a number-only rule leaves the titles');
// a sheet rule with nothing in it is empty
const none = JSON.parse(JSON.stringify(set)); none.rules.sheet.tokens = []; none.rules.sheet.numberTokens = [];
eq(E.previewRows(sheets, none).map((r) => r.status), ['empty', 'empty', 'empty'], 'a sheet rule with no parts gives nothing');
// views and sections
const V = (id, cat, name, f) => ({ id, category: cat, name, layers: [], total: NaN, props: {}, fields: f });
const views = [V('v1', 'view', 'Callout 1', { kind: 'Callout', level: 'Level 1', elevation: 0, scale: '1:50' }), V('v2', 'view', 'Copy', { kind: 'Copy of plan', level: 'Level 2', elevation: 3000, scale: '1:100' })];
eq(E.previewRows(views, set).map((r) => r.newName), ['Callout - Level 1 - 1:50 - 1', 'Copy of plan - Level 2 - 1:100 - 2'], 'views: kind, level, scale and a running number');
const vs = JSON.parse(JSON.stringify(set)); vs.rules.view.tokens = [{ type: 'field', field: 'level' }, { type: 'field', field: 'elevation', pre: ' @' }];
eq(E.previewRows(views, vs).map((r) => r.newName), ['Level 1 @0', 'Level 2 @3000'], 'level elevation in mm');
eq(E.previewRows(views, { ...vs, units: 'imperial', round: 1 }).map((r) => r.newName), ['Level 1 @0', 'Level 2 @118.1'], 'and in inches');
eq(E.previewRows([V('x1', 'section', 'S', { level: 'Level 1' }), V('x2', 'section', 'T', { level: 'Level 1' })], set).map((r) => r.newName), ['S1', 'S2'], 'sections S1, S2');
const longsec = JSON.parse(JSON.stringify(set)); longsec.rules.section.tokens = [{ type: 'text', text: 'Section ' }, { type: 'number' }, { type: 'text', text: ' of the long wing' }];
eq(E.buildName(V('x', 'section', 'S', {}), longsec), 'Section', 'a section label is cut at 8 characters, as BimCraft keeps it');
eq(E.previewRows([V('x1', 'elevation', '1', {}), V('x2', 'elevation', '2', {})], set).map((r) => r.newName), ['E1', 'E2'], 'elevations E1, E2');
eq(E.previewRows([V('x1', 'section', 'A', {}), V('x2', 'elevation', 'A', {})], { ...set, rules: { section: { enabled: true, tokens: [{ type: 'text', text: 'Z' }] }, elevation: { enabled: true, tokens: [{ type: 'text', text: 'Z' }] } } }).map((r) => r.status), ['change', 'change'], 'a section and an elevation may share a label');
// rule sets: the new categories round-trip; old files without them still import; bad fields are dropped
const rt = E.validateSet(JSON.parse(JSON.stringify(E.starterSet('metric'))));
eq(rt.set, E.starterSet('metric'), 'the starter with groups, views and sheets round-trips');
ok(rt.set.rules.sheet.numberTokens.length === 2 && rt.set.rules.group.enabled, 'sheet number parts and the group rule survive');
const old = E.validateSet({ format: E.FORMAT, version: 1, units: 'metric', rules: { wall: { enabled: true, tokens: [{ type: 'text', text: 'W' }] } } });
ok(old.ok && !('sheet' in old.set.rules) && !('group' in old.set.rules), 'a file from before groups, views and sheets still imports');
const badf = E.validateSet({ format: E.FORMAT, version: 1, rules: { sheet: { enabled: true, tokens: [{ type: 'field', field: 'evil' }, { type: 'field', field: 'paper' }], numberTokens: [{ type: 'number', start: -4, pad: 99, step: 0 }] } } });
eq(badf.set.rules.sheet.tokens.length, 1, 'an unknown field is dropped');
ok(badf.set.rules.sheet.numberTokens[0].pad <= 8 && badf.set.rules.sheet.numberTokens[0].start >= 0 && badf.set.rules.sheet.numberTokens[0].step >= 1, 'start, padding and step stay in range');
const lockedAll = await E.lockSet(E.starterSet('imperial'), '777');
ok(E.validateSet(JSON.parse(JSON.stringify(lockedAll))).set.lock.hash === lockedAll.lock.hash && lockedAll.rules.sheet.enabled, 'the lock travels with the new categories');

// ---- language file
const en = JSON.parse(fs.readFileSync(path.join(ADDON, 'lang/en.json'), 'utf8'));
ok(!/revit|autodesk/i.test(JSON.stringify(en)), 'no vendor name in the language file');
for (const f of ['lib/engine.js', 'lib/model.js', 'panel.js', 'main.js', 'lib/colors.js']) ok(!/revit|autodesk|rename-pro/i.test(fs.readFileSync(path.join(ADDON, f), 'utf8')), 'no vendor name in ' + f);
console.log(`type-naming: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
