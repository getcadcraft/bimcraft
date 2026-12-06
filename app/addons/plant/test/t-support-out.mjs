/* SPDX-License-Identifier: Apache-2.0 */
// Part of test.mjs (0.13 FX.746): pipe reactions as loads on the steel (P6b) and the support sheets and schedule (P7).
const { ok, section, near, mine, CAD } = globalThis.__plantTest;
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const LD = await mine('lib/support-loads.js');
const SH = await mine('lib/support-sheet.js');
const SU = await mine('lib/supports.js');

section('Plant: support loads on the steel (FX.746 P6b)');
{
  const steel = [{ gid: 'B1', cls: 'IfcBeam', type: 'beam', a: [0, -2000, 2500], b: [0, 2000, 2500], size: 300 }, { gid: 'B2', cls: 'IfcBeam', type: 'beam', a: [3000, -2000, 2500], b: [3000, 2000, 2500], size: 300 }];
  const sup = (guid, on, point, weight, thermal) => ({ guid, on, point, reactions: { weight, thermal } });
  const list = [
    sup('s1', 'B1', [4, 500, 2900], [0, 0, 1200, 0, 0, 0], [300, 0, 0, 0, 0, 0]),
    sup('s2', 'B1', [4, 500, 2900], [0, 0, 800, 0, 0, 0], [0, 0, 0, 0, 0, 0]),   // same point: adds up
    sup('s3', 'B2', [3000, -1000, 2900], [0, 0, 1500, 0, 0, 0], [-300, 120, 0, 0, 0, 0]),
    { guid: 's4', on: '', point: [0, 0, 0], reactions: { weight: [0, 0, 1, 0, 0, 0], thermal: [0, 0, 0, 0, 0, 0] } },
    { guid: 's5', on: 'B1', point: [0, 0, 0], reactions: null },
    sup('s6', 'GONE', [0, 0, 0], [0, 0, 1, 0, 0, 0], [0, 0, 0, 0, 0, 0]),
    sup('s7', 'B1', [4000, 0, 2900], [0, 0, 1, 0, 0, 0], [0, 0, 0, 0, 0, 0]),
  ];
  const r = LD.loadsFor(list, { steel, world: (s) => s.point });
  const W = r.cases.find((c) => c.id === 'PIPE-W'), T = r.cases.find((c) => c.id === 'PIPE-T');
  ok(LD.CASES.weight === 'PIPE-W' && LD.CASES.thermal === 'PIPE-T' && W.kind === 'dead' && T.kind === 'live' && W.id.length <= 20, 'two cases: PIPE-W is dead, PIPE-T is live (the owner\'s defaults)');
  ok(W.loads.length === 2 && near(W.loads[0].F[2], -2000) && W.loads[0].at[1] === 500 && W.loads[0].at[2] === 2500, 'weight: two supports at one point add up to one downward 2000 N node load, on the beam\'s axis (z = 2500)', JSON.stringify(W.loads[0]));
  ok(T.loads.length === 2 && near(T.loads[0].F[0], -300) && near(T.loads[1].F[0], 300) && near(T.loads[1].F[1], -120), 'thermal: the opposite of the pipe\'s reaction goes to the steel');
  ok(r.placed === 3 && r.skipped.map((x) => x.guid + ':' + x.why).join() === 's4:nosteel,s5:noreactions,s6:steelgone,s7:far', 'a support with no steel, no reactions, gone steel or far from the beam is skipped with its reason', JSON.stringify(r.skipped));
  const rot90 = [[0, -1, 0], [1, 0, 0], [0, 0, 1]];
  const r2 = LD.loadsFor([sup('s1', 'B1', [4, 500, 2900], [0, 0, 100, 0, 0, 0], [300, 0, 0, 0, 0, 0])], { steel, world: (s) => s.point, rot: rot90 });
  ok(near(r2.cases[1].loads[0].F[1], -300) && near(r2.cases[1].loads[0].F[0], 0), 'a rotated storey turns the forces into world axes');
}

section('Plant: support drawings and schedule (FX.746 P7)');
{
  const runs = new Map([['R1', { tag: 'L-100', od: 114.3, size: '4' }]]);
  const mk = (type, s, o = {}) => ({ ...SU.cleanSupport({ type, s, ...o }), run: 'R1', guid: 'g' + type + s, reactions: o.reactions || null, orphan: false });
  const list = SU.marksFor([mk('fixed', 0), mk('sliding', 2000), mk('sliding', 4000), mk('guide', 6000, { reactions: { weight: [0, 0, 1500, 0, 0, 0], thermal: [3000, 400, 0, 0, 0, 0], lifted: false } }), mk('spring', 8000), mk('hanger', 9000)]);
  const sheets = SH.sheetsOf(list, { runs, project: 'Demo', date: '2026-12-02', steel: new Map() });
  ok(sheets.length === 5 && sheets.map((s) => s.mark).join() === 'S1,S2,S3,S4,S5', 'one sheet per mark: six supports, two alike, five sheets', sheets.map((s) => s.mark).join());
  ok(sheets.find((s) => s.mark === 'S2').count === 2, 'the sheet of the shared mark counts two');
  ok(sheets.every((s) => s.svg.startsWith('<svg') && s.svg.endsWith('</svg>') && /to be checked by an engineer/i.test(s.svg) && /no maker/i.test(s.svg)), 'every sheet says it is generic and to be checked by an engineer');
  ok(sheets.every((s) => /Front view/.test(s.svg) && /Side view/.test(s.svg)), 'each has a front and a side view');
  ok(/guide angle/.test(sheets.find((s) => s.type === 'guide').svg) && /spring can/.test(sheets.find((s) => s.type === 'spring').svg), 'the part lists differ by type');
  const { readDxf } = await import(pathToFileURL(path.join(CAD, 'dxf.js')).href);
  const d = readDxf(sheets[0].dxf), e = d.entities || [];
  ok(e.filter((x) => x.type === 'line').length >= 8 && e.some((x) => x.type === 'circle') && e.some((x) => x.type === 'text' && /S1/.test(x.s || x.text || '')), 'the DXF reads back in CadCraft: lines, the pipe circle and the mark', JSON.stringify(e.slice(0, 2)));
  const csv = SH.scheduleCsv(list, { runs });
  const lines = csv.trim().split('\r\n');
  ok(lines.length === 7 && lines[0].startsWith('mark,type,run,s_mm') && /^S3,guide,L-100,6000,,4,1.5,3.03/.test(lines.find((l) => /^S3/.test(l))), 'the schedule: a row per support with reactions in kN', lines[3]);
  ok(lines.filter((l) => /^S2,/.test(l)).length === 2, 'both supports of the shared mark are listed');
}
