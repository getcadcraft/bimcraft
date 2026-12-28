#!/usr/bin/env node
// 0.16 MW.1310: the BimCraft reader of the file list (sheets on the project) on files new-model.js writes. Run: node bin/test-bimcraft-vault-facts.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public_html/assets/apps/bimcraft/dev') + '/';
const N = await import(DEV + 'new-model.js');
const { vaultFacts, stepText } = await import(DEV + 'vault-facts.js');
let ok = 0, bad = 0;
const eq = (a, b, m) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { bad++; console.error('FAIL ' + m + ': ' + JSON.stringify(a) + ' != ' + JSON.stringify(b)); } };
const enc = (s) => new TextEncoder().encode(s);
const now = new Date(Date.UTC(2026, 2, 4, 5, 6, 7));
const base = { name: 'B', levels: [{ name: 'L0', elevation: 0, height: 3000 }], now };

eq(vaultFacts('a.ifc', enc(N.newBuilding(base))), { sheets: 0, sheetNames: [], created: now.getTime(), description: '' }, 'no sheets: 0, and the creation time');
const one = N.newBuilding({ ...base, sheet: { number: 'A-101', title: 'Plans; "ground" é' } });
eq(vaultFacts('a.ifc', enc(one)).sheetNames, ['A-101 Plans; "ground" é'], 'one sheet, quote, semicolon and accent');
// two more sheets written the way the app's saveSheet keeps them (one property per sheet in the same set)
const extra = (id, at, number, title) => `#${at}=IFCPROPERTYSINGLEVALUE('${id}',$,IFCTEXT(${N.stepString(JSON.stringify({ number, title }))}),$);\n`;
const three = one.replace(/(IFCPROPERTYSET\([^\n]*?'CadCraft_Sheets',\$,\()(#\d+)\)/, '$1$2,#9001,#9002)')
  .replace(/ENDSEC;\s*END-ISO/, extra('sheet-2', 9001, 'A-10', 'Ten') + extra('sheet-3', 9002, 'A-2', "It's two\nlines") + 'ENDSEC;\nEND-ISO');
const r = vaultFacts('a.ifc', enc(three));
eq([r.sheets, r.sheetNames], [3, ['A-2 It\'s two\nlines', 'A-10 Ten', 'A-101 Plans; "ground" é']], 'three sheets, in number order');
eq(vaultFacts('a.ifc', enc(three.replaceAll("'BimCraft','BimCraft')", "'Other','Other')"))).created, '', 'another program’s model: no creation time taken');
eq(vaultFacts('a.ifc', enc(N.newBuilding(base).replaceAll("'BimCraft','BimCraft')", "'Other','Other')"))).sheets, '', 'another program’s model: sheets not known');
eq(vaultFacts('a.ifc', enc(one.slice(0, one.length / 2))), null, 'cut off → null');
eq(vaultFacts('a.ifc', enc('nonsense')), null, 'not IFC → null');
eq(vaultFacts('a.ifczip', enc('PK')), { sheets: '', sheetNames: [], created: '' }, 'a packed model is not opened');
eq(stepText("It''s \\X2\\00E9\\X0\\"), "It's é", 'STEP text');
// MW.1490: the project's Description attribute, one or two lines, from any program's file
const described = one.replace(/(IFCPROJECT\('[^']*',#\d+,'[^']*',)\$/, "$1'First, \"one\"\\X\\0Asecond'");
eq(vaultFacts('a.ifc', enc(described)).description, 'First, "one"\nsecond', 'the project description, line break kept');
console.log('bimcraft vault facts: ' + ok + ' passed, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
