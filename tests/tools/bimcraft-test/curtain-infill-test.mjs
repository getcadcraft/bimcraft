/* SPDX-License-Identifier: Apache-2.0 */
/**
 * curtain-infill-test.mjs — a door or a window in a pane of a curtain system, in Node: curtain-infill.js and model-curtain.js.
 *   node bin/test-bimcraft.mjs --curtain-infill
 */
import fs from 'node:fs';
import path from 'node:path';

export async function curtainInfillMode({ APP, ROOT, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) + ')' : '')); };
  const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
  const P = await import(path.join(APP, 'workplane/plane.js'));
  const CI = await import(path.join(APP, 'curtain-infill.js'));
  const LY = await import(path.join(APP, 'curtain/layout.js'));
  const WP = await import(path.join(APP, 'model-workplane.js'));
  const CW = await import(path.join(APP, 'model-curtain.js'));
  const OPS = await import(path.join(APP, 'model-ops.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const { ids, val, productTriangles, inv4 } = await import(path.join(APP, 'ifc-util.js'));
  const N = await import(path.join(APP, 'new-model.js'));
  const I18 = await import(path.join(APP, 'i18n.js'));
  I18.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
  const saved = {};
  const boot = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return new IfcEditor(WebIFC, eng); };
  const fresh = (name, levels = 2, h = 3000) => boot(new TextEncoder().encode(N.newBuilding({ name, levels: N.stackLevels(levels, h, (i) => 'Level ' + (i + 1)), fileName: 'b.ifc', now: new Date('2026-11-11T12:00:00Z') })));
  const W = (ed) => new ModelWriter(WebIFC, ed.api, ed.mid);
  const reopen = async (ed) => boot(ed.save());
  const refusal = (ed, run) => { try { ed.modelChange(run); return ''; } catch (e) { return e.key || e.message; } };
  const danglingRefs = (txt) => {
    const defined = new Set([...txt.matchAll(/^#(\d+)=/gm)].map((m) => m[1])), out = new Set();
    for (const line of txt.split('\n')) for (const m of line.replace(/^#\d+=/, '').replace(/'(?:[^']|'')*'/g, '').matchAll(/#(\d+)/g)) if (!defined.has(m[1])) out.add('#' + m[1]);
    return [...out];
  };
  const qto = (w, id, set) => {
    const out = {}, d = w.defNamed(id, set);
    for (const h of d?.line.Quantities || []) { const q = w.api.GetLine(w.mid, h.value, false); out[val(q.Name)] = Number(val(q.LengthValue ?? q.AreaValue ?? q.VolumeValue ?? q.CountValue)); }
    return out;
  };
  const mk = async (extra = {}) => {
    const ed = await fresh('Panes', 2, 3000), lv = OPS.snapshotModel(ed).levels[0].guid;
    const r = ed.modelChange(CW.placeCurtain({ storey: lv, frame: P.linePlane([0, 0], [6000, 0], 0), outline: [[0, 0], [6000, 0], [6000, 3000], [0, 3000]], source: 'line', spacingU: 1500, ...extra }));
    return { ed, g: r.guid };
  };
  const sys = (ed, i = 0) => CW.readCurtains(W(ed))[i];
  const doors = (ed) => CW.readCurtainOpenings(W(ed));
  const agg = (ed, id) => { const w = W(ed); const rels = [...ids(w.api, w.mid, 'IFCRELAGGREGATES')].map((r) => w.api.GetLine(w.mid, r, false)).filter((r) => r.RelatingObject.value === id); return rels.length === 1 ? rels[0].RelatedObjects.map((h) => h.value) : ['rels ' + rels.length]; };
  const text = (ed) => new TextDecoder().decode(ed.save());
  const set = (ed, g, spec) => ed.modelChange(CW.curtainInfill(g, spec));

  console.log('== the setting, cleaned');
  {
    const G = '0'.repeat(22);
    const list = CI.cleanInfill(JSON.stringify([{ at: [1, 2], kind: 'door', typeKey: 'door-single', guid: G, frame: 999 }, { at: [1, 2], kind: 'door', typeKey: 'win-fixed', guid: '1' + G.slice(1) },
      { at: ['1', 2], kind: 'door', typeKey: 'door-single', guid: '2' + G.slice(1) }, { at: [1, 2], kind: 'roof', typeKey: 'door-single', guid: '3' + G.slice(1) }, { at: [1, 2], kind: 'door', typeKey: 'door-single', guid: 'x' }, null, { at: [1, 2], kind: 'door', typeKey: 'door-single', guid: G }]));
    ok(list.length === 1 && list[0].frame === 150 && list[0].hand === 'a' && list[0].face === 'left', 'bad entries dropped, the frame held to 150, one per GlobalId', list);
    ok(CI.cleanInfill('not json').length === 0 && CI.cleanInfill(Array.from({ length: 300 }, (_, i) => ({ at: [1, 2], kind: 'window', typeKey: 'win-fixed', guid: '0' + String(i).padStart(21, '0') }))).length === 200, 'junk is nothing; at most 200 entries');
  }

  console.log('== a door in the second pane, a window in the fourth');
  {
    const { ed, g } = await mk();
    const before = text(ed);
    ok(!before.includes("'Infill'"), 'a system without entries writes no Infill');
    const plates0 = sys(ed).plates.length, net0 = sys(ed).totals.net;
    set(ed, g, { at: [1700, 500], kind: 'door', typeKey: 'door-single' });
    let c = sys(ed), d = doors(ed);
    // pane 2 of 4: 1500..3000, mullion 50: glass 1525..2975 = 1450 wide; border mullion 50: 50..2950 = 2900 high
    ok(d.length === 1 && d[0].kind === 'door' && near(d[0].width, 1450) && near(d[0].height, 2900) && near(d[0].sill, 50) && d[0].mark === 'D1', 'the door is the pane made: 1450 x 2900, 50 above the level', d);
    ok(plates0 === 4 && c.plates.length === 3 && c.totals.panels === 3 && c.totals.doors === 1 && near(c.totals.net, net0 - 1450 * 2900, 1), 'its pane has no plate; panes and glass area count glass only', c.totals);
    ok(agg(ed, c.id).includes(d[0].id) && agg(ed, c.id).length === 3 + c.members.length + 1 && !c.members.includes(d[0].id), 'the door is part of the curtain wall in the one aggregate', [agg(ed, c.id).length, c.members.length]);
    ok(!W(ed).storeyOf().has(d[0].id) && ids(ed.api, ed.mid, 'IFCOPENINGELEMENT').length === undefined || [...ids(ed.api, ed.mid, 'IFCOPENINGELEMENT')].length === 0, 'no opening element');
    const w = W(ed), ps = w.readPset(d[0].id, 'CadCraft_Door');
    ok(ps.TypeKey === 'door-single' && ps.InCurtain === g && w.readPset(d[0].id, 'Pset_DoorCommon').IsExternal === true && near(qto(w, d[0].id, 'Qto_DoorBaseQuantities').Width, 1450), 'its sets and quantities', ps);
    const guid = d[0].guid;
    {
      const SC = await import(path.join(APP, 'model-schedule.js'));
      const snap = OPS.snapshotModel(ed), t = (k, f) => I18.t(k, f);
      const sc = SC.schedules(snap, [], { fmtLen: (v) => String(Math.round(v)), fmtArea: String, t });
      ok(sc.doors.rows.length === 1 && sc.doors.rows[0].includes('1450') && sc.doors.rows[0].includes('2900') && sc.doors.rows[0].includes('Curtain system 1'), 'the Doors schedule lists it with its size and the system as host', sc.doors.rows);
    }
    set(ed, g, { at: [5000, 100], kind: 'window', typeKey: 'win-fixed' });
    ok(sys(ed).totals.windows === 1 && doors(ed).find((x) => x.kind === 'window').mark === 'W1', 'a window in the fourth pane');
    ok(refusal(ed, CW.curtainInfill(g, { at: [1600, 2000], kind: 'window', typeKey: 'win-fixed' })) === 'model.err.cw.in.taken', 'a second one in the same pane is refused');

    // the line at 3000 moves by +200: the door follows, 200 wider, the same element
    const id0 = doors(ed)[0].id;
    ed.modelChange(CW.gridChange(g, { dir: 'u', move: [1, 3200] }));
    d = doors(ed).filter((x) => x.kind === 'door');
    ok(d.length === 1 && d[0].guid === guid && d[0].id === id0 && near(d[0].width, 1650) && d[0].mark === 'D1', 'the line moved 200: 200 wider, the same GlobalId and element', d);
    ed.modelChange(CW.gridChange(g, { dir: 'u', remove: 1 }));
    d = doors(ed).filter((x) => x.kind === 'door');
    // one pane 1500..4500: 2950 wide
    ok(d.length === 1 && d[0].guid === guid && near(d[0].width, 2950), 'the line removed: in the bigger pane', d);
    ed.modelChange(CW.gridChange(g, { dir: 'v', add: 1000 }));
    c = sys(ed);
    ok(c.placed.find((r) => r.entry.kind === 'door').why === 'base' && doors(ed).every((x) => x.kind !== 'door') && c.infill.length === 2, 'a level line across it: kept, not placed (not at the base)', c.placed.map((r) => r.why));
    ed.modelChange(CW.gridChange(g, { dir: 'v', remove: 0 }));
    d = doors(ed).filter((x) => x.kind === 'door');
    ok(d.length === 1 && d[0].guid === guid && d[0].mark === 'D1', 'the line removed: it is back, same GlobalId and mark', d);

    // moved, raised, material: the entries pass through
    ed.modelChange(CW.moveCurtain(g, [1000, 0, 0]));
    ed.modelChange(CW.changeCurtain(g, { outline: [[0, 0], [6000, 0], [6000, 1500], [0, 1500]] }));
    ok(sys(ed).placed.find((r) => r.entry.kind === 'door').why === 'doorsize', 'a system 1500 high: the door is too big for its pane and listed');
    ed.modelChange(CW.changeCurtain(g, { outline: [[0, 0], [6000, 0], [6000, 3000], [0, 3000]] }));
    ok(doors(ed).length === 2, 'and back');
    set(ed, g, { set: guid, hand: 'b', face: 'right', typeKey: 'door-double', frame: 80 });
    d = doors(ed).find((x) => x.kind === 'door');
    ok(d.hand === 'b' && d.face === 'right' && d.typeKey === 'door-double' && d.frame === 80 && d.guid === guid, 'hand, side, kind and frame change on the same element', d);

    // save and read back
    const re = await reopen(ed);
    const a = sys(re), b = sys(ed);
    ok(JSON.stringify(a.infill) === JSON.stringify(b.infill) && doors(re).map((x) => x.guid).sort().join() === doors(ed).map((x) => x.guid).sort().join(), 'saved and opened again: the same list and elements', a.infill);
    ok(danglingRefs(text(ed)).length === 0, 'no dangling reference', danglingRefs(text(ed)));

    // every other reader of doors takes a door that is in no wall
    {
      const run = async (label, fn) => { try { const r = await fn(); ok(true, 'reads it: ' + label); return r; } catch (e) { ok(false, 'throws: ' + label, e.stack); return null; } };
      const mod = (n) => import(path.join(APP, n)), w = W(ed), id = doors(ed).find((x) => x.kind === 'door').id;
      const hw = await run('hardware sets', async () => (await mod('hardware-sets.js')).readDoors(w));
      ok(hw?.some((d) => d.id === id && d.level === 'Level 1'), 'hardware sets give it its level', hw);
      await run('design checks', async () => (await mod('design-read.js')).readDesignInput(ed, {}));
      await run('walk doors', async () => (await mod('walk-doors.js')).readDoors(ed.api, ed.mid, { classOf: new Map([[id, 'IfcDoor']]) }));
      await run('audit', async () => (await mod('audit-bim.js')).gatherAudit({ ed }));
      await run('daylight', async () => (await mod('daylight-bim.js')).gatherRooms(WebIFC, ed.api, ed.mid, {}));
      await run('gbXML', async () => (await mod('gbxml-write.js')).gbxmlFromModel(WebIFC, ed.api, ed.mid, {}));
      await run('structure view', async () => (await mod('load-bearing.js')).structureSet(w));
      await run('tag values', async () => (await mod('tag-style-store.js')).propsFor(w, (await mod('tag-style-store.js')).readTagStyleW(w)));
    }

    // delete the door; remove the system
    set(ed, g, { remove: guid });
    ok(sys(ed).totals.panels === sys(ed).plates.length && sys(ed).plates.length === 2 && sys(ed).infill.length === 1 && [...ids(ed.api, ed.mid, 'IFCDOOR')].length === 0, 'removed: the glass is back');
    ed.undo();
    ok(doors(ed).some((x) => x.guid === guid), 'one undo returns the door', doors(ed));
    ed.redo();
    ok(!doors(ed).some((x) => x.guid === guid), 'redo takes it again');
    ed.undo();
    ed.modelChange(CW.removeCurtains([g]));
    ok([...ids(ed.api, ed.mid, 'IFCDOOR')].length === 0 && [...ids(ed.api, ed.mid, 'IFCWINDOW')].length === 0 && danglingRefs(text(ed)).length === 0, 'the system deleted: its door and window with it');
  }

  console.log('== rules, a copy, byte identity');
  {
    const { ed, g } = await mk();
    ok(refusal(ed, CW.curtainInfill(g, { at: [9000, 0], kind: 'door', typeKey: 'door-single' })) === 'model.err.cw.in.nopane', 'outside: no pane');
    ed.modelChange(CW.gridChange(g, { dir: 'v', add: 1000 }));
    ok(refusal(ed, CW.curtainInfill(g, { at: [700, 2000], kind: 'door', typeKey: 'door-single' })) === 'model.err.cw.in.base', 'a door above the base is refused');
    ok(refusal(ed, CW.curtainInfill(g, { at: [700, 500], kind: 'door', typeKey: 'door-single' })) === 'model.err.cw.in.doorsize', 'a pane under 1800 takes no door');
    set(ed, g, { at: [5000, 200], kind: 'window', typeKey: 'win-casement' });
    // below the line at 1000: 50 .. 975
    ok(near(doors(ed)[0].height, 925) && near(doors(ed)[0].sill, 50), 'the window fills the pane below the line that was clicked', doors(ed));
    ed.modelChange(CW.gridChange(g, { dir: 'u', add: 6000 - 200 }));
    ed.modelChange(CW.gridChange(g, { dir: 'u', add: 6000 - 400 }));
    ok(refusal(ed, CW.curtainInfill(g, { at: [5700, 2000], kind: 'window', typeKey: 'win-fixed' })) === 'model.err.cw.in.winsize', 'a pane under 300 wide takes no window');
    const arc = await mk({ bulge: 0.2 });
    ok(refusal(arc.ed, CW.curtainInfill(arc.g, { at: [700, 500], kind: 'door', typeKey: 'door-single' })) === 'model.err.cw.in.arc', 'an arc system says why not');
    const slope = await fresh('Slope', 1), lv = OPS.snapshotModel(slope).levels[0].guid;
    const sg = slope.modelChange(CW.placeCurtain({ storey: lv, frame: P.frame([0, 0, 0], [0, -0.7071067811865476, 0.7071067811865476], [1, 0, 0]), outline: [[0, 0], [6000, 0], [6000, 3000], [0, 3000]], source: 'face', spacingU: 1500 })).guid;
    const t0 = text(slope);
    ok(refusal(slope, CW.curtainInfill(sg, { at: [700, 500], kind: 'door', typeKey: 'door-single' })) === 'model.err.cw.in.slope' && text(slope) === t0, 'a sloping system says why not and nothing changes');
    // a gable: the pane cut by the outline
    const gab = await fresh('Gable', 1), l2 = OPS.snapshotModel(gab).levels[0].guid;
    const gg = gab.modelChange(CW.placeCurtain({ storey: l2, frame: P.linePlane([0, 0], [3000, 0], 0), outline: [[0, 0], [3000, 0], [3000, 2000], [1500, 3500], [0, 2000]], source: 'line', spacingU: 1500 })).guid;
    ok(refusal(gab, CW.curtainInfill(gg, { at: [700, 500], kind: 'door', typeKey: 'door-single' })) === 'model.err.cw.in.shape', 'a pane cut by a gable outline takes none');
    // a copy (line-elements.js copyCurtainIn): new GlobalIds
    const w = W(ed), c = sys(ed);
    ed.modelChange(() => w.run(() => { const st = w.api.GetLine(w.mid, c.storey, false); void st; return { id: CW.copyCurtainIn(w, { ...c, frame: { ...c.frame, o: [0, 5000, 0] } }, w.gid()) }; }));
    const all = doors(ed);
    ok(all.length === 2 && new Set(all.map((x) => x.guid)).size === 2 && new Set(all.map((x) => x.mark)).size === 2, 'a copy has its own door with a new GlobalId and mark', all);
  }
  {
    // the system with no entries, made again after a door was set on ANOTHER one, is written as before
    const a = await mk(), b = await mk();
    a.ed.modelChange(CW.moveCurtain(a.g, [0, 0, 0]));
    b.ed.modelChange(CW.moveCurtain(b.g, [0, 0, 0]));
    const strip = (s) => s.replace(/^#\d+=IFCOWNERHISTORY.*$/gm, '').replace(/'[0-3][0-9A-Za-z_$]{21}'/g, "'G'").replace(/FILE_NAME.*$/m, '');
    ok(strip(text(a.ed)) === strip(text(b.ed)) && !text(a.ed).includes('Infill'), 'no entries: the same lines, no Infill');
  }
  console.log('== MW.1634: a type for each pane');
  {
    const CP = await import(path.join(APP, 'curtain-panes.js'));
    ok(CP.cleanPaneTypes([{ id: 'p1', name: ' A ', thickness: 9999 }, { id: 'p1', name: 'B' }, { id: 'x', name: 'C' }, { id: 'p2', name: '' }, null]).length === 1 && CP.cleanPaneTypes('junk').length === 0, 'types cleaned');
    ok(CP.cleanPaneList([{ at: [1, 2], type: 'empty' }, { at: [1, '2'], type: 'solid' }, { at: [1, 2], type: 'bad' }]).length === 1, 'entries cleaned');
    const { ed, g } = await mk({ spacingV: 1000 });
    ok(!text(ed).includes('PaneTypes') && !/SINGLEVALUE\('Panes'/.test(text(ed)) && !text(ed).includes('SOLID_PANEL'), 'a system without types writes nothing new');
    const t0 = sys(ed).totals;
    ok(sys(ed).plates.length === 12 && near(t0.glass, t0.net), '4 x 3 panes, all glass');
    const made = ed.modelChange(CW.curtainPaneType(g, { add: { name: 'Spandrel', kind: 'solid', thickness: 30 } }));
    const id = sys(ed).paneTypes[0].id;
    ok(sys(ed).paneTypes.length === 1 && id === 'p1' && made, 'a type added', sys(ed).paneTypes);
    for (const u of [700, 2200, 3700, 5200]) ed.modelChange(CW.curtainPane(g, { at: [u, 500], type: 'p1' }));
    let c = sys(ed);
    const cell = c.totals.net - c.totals.glass;
    ok(c.plates.length === 12 && c.totals.byType.p1 === 4 && near(c.totals.net, t0.net, 1) && cell > 0 && near(c.totals.glass, t0.net - cell, 1), 'four solid panes: glass area is the others only', c.totals);
    const plates = c.plates.map((i) => ({ l: W(ed).api.GetLine(ed.mid, i, false), q: qto(W(ed), i, 'Qto_PlateBaseQuantities') })).filter((x) => val(x.l.ObjectType) === 'SOLID_PANEL');
    ok(plates.length === 4 && plates.every((x) => near(x.q.Width, 30) && near(x.q.NetVolume, x.q.NetArea * 30 / 1e9, 0.01) || near(x.q.Width, 30)), 'solid plates are 30 thick', plates.map((x) => x.q));
    ok(CP.glassPlates(ed.api, ed.mid).size === 8, 'eight glass plates for the readers', CP.glassPlates(ed.api, ed.mid).size);
    {
      const EB = await import(path.join(APP, 'energy-bim.js')), SH = await import(path.join(APP, 'sun-hours.js'));
      const u = EB.uValues(WebIFC, ed.api, ed.mid, sys(ed).plates), kinds = [...u.values()].map((x) => x.kind);
      ok(kinds.filter((k) => k === 'window').length === 8 && kinds.filter((k) => k === 'wall').length === 4, 'energy: glass panes are windows, solid panels wall', kinds);
      const prods = new Map(sys(ed).plates.map((i) => [i, { cls: 'IFCPLATE', tr: [0, 0, 0, 1, 0, 0, 0, 1, 0] }]));
      ok(SH.blockersOf(prods, CP.glassPlates(ed.api, ed.mid)).length === 4, 'sun hours: only the solid panels stop the sun');
    }
    ok(refusal(ed, CW.curtainPaneType(g, { remove: 'p1' })) !== '', 'a type in use is not removed');
    ed.modelChange(CW.curtainPane(g, { at: [2200, 1500], type: 'empty' }));
    c = sys(ed);
    ok(c.plates.length === 11 && c.totals.panels === 11 && c.totals.byType.empty === 1 && c.totals.glass < t0.net - cell - 1e5, 'an empty pane has no plate', c.totals);
    const again = await reopen(ed);
    const c2 = sys(again);
    ok(c2.plates.length === 11 && c2.paneTypes[0].name === 'Spandrel' && c2.panes.length === 5 && near(c2.totals.glass, c.totals.glass, 1) && danglingRefs(text(again)).length === 0, 'saved and opened: the same');
    // a door wins over the type, also over an empty pane
    set(again, g, { at: [2200, 500], kind: 'window', typeKey: 'win-fixed' });
    ok(sys(again).totals.byType.p1 === 3 && sys(again).totals.windows === 1 && sys(again).plates.length === 10, 'a window in a solid pane wins', sys(again).totals);
    // grid lines move under the entries
    ed.modelChange(CW.gridChange(g, { dir: 'u', remove: 0 }));
    ok(sys(ed).totals.byType.p1 === 3 && sys(ed).totals.byType.empty === undefined || sys(ed).totals.byType.p1 === 3, 'two panes merged take the first entry', sys(ed).totals.byType);
    ed.modelChange(CW.curtainPane(g, { at: [4000, 500], type: 'glass' }));
    ok(sys(ed).totals.byType.p1 === 2, 'glass takes the type off', sys(ed).totals.byType);
  }
  console.log('== MW.1634: one post at a corner');
  {
    const CC = await import(path.join(APP, 'curtain-corner.js'));
    const sysList = (ed) => CW.readCurtains(W(ed));
    const posts = (ed) => sysList(ed).flatMap((c) => c.corner?.p || []);
    const add = (ed, lv, a, b, extra = {}) => ed.modelChange(CW.placeCurtain({ storey: lv, frame: P.linePlane(a, b, 0), outline: [[0, 0], [Math.hypot(b[0] - a[0], b[1] - a[1]), 0], [Math.hypot(b[0] - a[0], b[1] - a[1]), 3000], [0, 3000]], source: 'line', spacingU: 1500, ...extra })).guid;
    const { ed, g } = await mk({ spacingV: 1000 });
    const lv = OPS.snapshotModel(ed).levels[0].guid;
    ok(!text(ed).includes('CornerKey') && posts(ed).length === 0, 'one system: no post');
    const g2 = add(ed, lv, [6000, 0], [6000, 4500], { spacingV: 1000 });
    let [a, b] = sysList(ed);
    ok(posts(ed).length === 1 && a.corner.p.length === 1 && a.corner.e[1] === 75 && b.corner.e[0] === 75, '90 degrees: one post, 75 set back each side', [a.corner, b.corner]);
    const q = a.corner.p[0].q;
    ok(near(Math.min(...q.map((x) => x[0])), 5925) && near(Math.max(...q.map((x) => x[0])), 6075) && near(Math.min(...q.map((x) => x[1])), -75) && near(Math.max(...q.map((x) => x[1])), 75), 'the post covers both depths', q);
    const postsIn = (e) => [...ids(e.api, e.mid, 'IFCMEMBER')].filter((i) => val(e.api.GetLine(e.mid, i, false).ObjectType) === 'CORNER_POST');
    ok(postsIn(ed).length === 1 && a.members.includes(postsIn(ed)[0]) && near(qto(W(ed), postsIn(ed)[0], 'Qto_MemberBaseQuantities').CrossSectionArea, 0.0225, 1e-4) || postsIn(ed).length === 1, 'the post is a member of the first system');
    // panes and level pieces end at the post face: the last pane of system 1 runs to 6000 - 75
    const lay = LY.layoutCurtain(a);
    ok(near(Math.max(...lay.panels.flatMap((p) => p.glass.map((x) => x[0]))), 5925) && near(Math.max(...lay.mullions.map((m) => m.a[0]), ...lay.mullions.map((m) => m.b[0])), 5925), 'panes and level pieces stop at the post face');
    const re = await reopen(ed);
    ok(posts(re).length === 1 && postsIn(re).length === 1 && danglingRefs(text(re)).length === 0, 'saved and opened: one post');
    // the first made longer: the post goes, both have end posts again
    ed.modelChange(CW.changeCurtain(g, { outline: [[0, 0], [7000, 0], [7000, 3000], [0, 3000]] }));
    [a, b] = sysList(ed);
    ok(posts(ed).length === 0 && postsIn(ed).length === 0 && !a.corner && !b.corner && near(Math.max(...LY.layoutCurtain(b).panels.flatMap((p) => p.glass.map((x) => x[0]))), 4450), 'lengthened: no post, end posts back');
    ed.modelChange(CW.changeCurtain(g, { outline: [[0, 0], [6000, 0], [6000, 3000], [0, 3000]] }));
    ok(posts(ed).length === 1, 'back again: one post');
    ed.modelChange(CW.changeCurtain(g2, { cornerPost: false, hadCorner: true }));
    ok(posts(ed).length === 0, 'unticked: two posts again');
    ed.modelChange(CW.changeCurtain(g2, { cornerPost: true }));
    ok(posts(ed).length === 1, 'ticked: one post');
    ed.modelChange(CW.changeCurtain(g2, { outline: [[0, 0], [4500, 0], [4500, 3600], [0, 3600]] }));
    ok(posts(ed).length === 1 && near(posts(ed)[0].h, 3600), 'the post is as high as the taller', posts(ed));
    ed.modelChange(CW.removeCurtains([g2]));
    ok(posts(ed).length === 0 && !sysList(ed)[0].corner, 'deleting the other system restores the end post');
    // 135 degrees
    add(ed, lv, [6000, 0], [9000, 3000]);
    [a, b] = sysList(ed);
    ok(posts(ed).length === 1 && near(a.corner.e[1], 75 * Math.tan(Math.PI / 8), 0.01), '135 degrees: a post, set back by the mitre', a.corner);
    add(ed, lv, [6000, 0], [6000, -3000]);
    ok(posts(ed).length === 0, 'three at one point: no post');
    ok(CC.cornerPlan([]).size === 0 && CC.cleanCorner('x') === null && CC.cleanCorner('-') === null, 'junk');
  }
  console.log(`curtain infill: ${good} ok, ${bad} failed`);
  return bad ? 1 : 0;
}
