/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1811: ceilings, curtain walls, ramps and footings in an elevation or section (elev-build.js): what the view holds and every change.
 *  Run by `node bin/test-bimcraft.mjs --slopefollow` (from mep-slope-follow-test.mjs). */
export async function elevBuildTest({ imp, WebIFC, IfcModel, quiet, ok, near }) {
  console.log('== MW.1811: ceilings, curtain walls, ramps and footings in a view');
  const OPS = await imp('model-ops.js'), N = await imp('new-model.js'), { IfcEditor } = await imp('ifc-edit.js'), { ModelWriter } = await imp('model-write.js');
  const B = await imp('elev-build.js'), EV = await imp('elev-edit.js'), CW = await imp('model-curtain.js'), RM = await imp('model-ramps.js'), FT = await imp('model-footings.js'), PIN = await imp('pin.js'), EP = await imp('elev-place.js');
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new TextEncoder().encode(N.newBuilding({ name: 'Build', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'b.ifc', now: new Date('2026-12-26T12:00:00Z') })));
  const ed = new IfcEditor(WebIFC, eng), W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const [L1, L2] = OPS.snapshotModel(ed).levels;
  const go = (o) => ed.modelChange(o, { label: 'x' });
  const fail = (o) => { try { o(ed); return null; } catch (e) { return e; } };
  go(OPS.drawWalls({ storey: L1.guid, segs: [{ a: [0, 0], b: [8000, 0] }, { a: [8000, 0], b: [8000, 5000] }, { a: [8000, 5000], b: [0, 5000] }, { a: [0, 5000], b: [0, 0] }], height: 3000 }));
  go(OPS.placeCeiling({ storey: L1.guid, seed: [4000, 2500], mode: 'room', height: 2400 }));
  go(CW.placeCurtain({ storey: L1.guid, ...CW.wallCurtain({ a: [1000, 2000, 0], b: [5000, 2000, 0], height: 2500 }), source: 'line', spacingU: 1000, spacingV: 1000 }));
  go(RM.placeRamp({ storey: L1.guid, start: [-6000, 1000], angle: 0, rise: 300, width: 1200, mode: 'length', length: 5000 }));
  go(FT.placeStrips({ storey: L1.guid, segs: [{ a: [0, 0], b: [8000, 0] }, { a: [8000, 0], b: [8000, 5000] }], width: 600, thickness: 300, top: -300 }));
  go(FT.placeFootings({ storey: L1.guid, points: [[4000, 2500]], kind: 'pad', width: 1200, length: 1200, thickness: 400, top: -300 }));
  const snap = () => OPS.snapshotModel(ed);
  const F = EV.frameOf('elevation:south', { levels: snap().levels });
  const view = () => B.buildInView(F, snap(), B.readBuild(W()), (st) => OPS.loopsOf(ed, st));
  let v = view();
  ok(v.ceilings.length === 1 && v.curtains.length === 1 && v.ramps.length === 1 && v.footings.length === 3, 'the view holds the ceiling, curtain wall, ramp and three footings', [v.ceilings.length, v.curtains.length, v.ramps.length, v.footings.length]);
  ok(EP.placedInView(F, snap(), EP.readPlaced(W())).objects.length === 0, 'none of them is offered a second time as a placed object', EP.placedInView(F, snap(), EP.readPlaced(W())).objects);
  const items = () => ({ ...EV.viewItemsOf(F, snap()), ...view() });
  const rp = () => view().ramps[0];
  ok(rp().poly && B.inPoly(rp(), [-3500, 150], 20) && !B.inPoly(rp(), [-5500, 260], 20), 'a ramp seen from the side is picked on its slope, not its box', rp().poly);

  const ce = () => view().ceilings[0];
  const up = EV.catchHeight(items(), 2960, 100, ce().guid);
  ok(up?.what === 'level' && up.name === 'Level 2', 'the level above is caught', up);
  const n0 = ed.changes.length;
  go(B.ceilingInView(ce().guid, { y: 3000 }));
  ok(near(snap().derived.ceilings[0].height, 3000, 1) && ed.changes.length === n0 + 1, 'the ceiling goes to 3000 in one undo step', snap().derived.ceilings[0].height);
  ed.undo();
  ok(near(snap().derived.ceilings[0].height, 2400, 1), 'one Undo restores it');
  ok(fail(B.ceilingInView(ce().guid, { y: 0 }))?.key === 'model.err.ev.ceillow', 'a ceiling dragged to the floor is refused');

  const cw = () => view().curtains[0], raw = () => CW.readCurtains(W())[0];
  const panes0 = raw().totals.panels;
  go(B.curtainInView(F, cw().guid, 'top', { y: 3000 }));
  ok(near(cw().y1, 3000, 1) && near(cw().y0, 0, 1) && raw().totals.panels === panes0, 'the top goes up 500 and the top row of panes follows', [cw().y1, panes0, raw().totals.panels]);
  go(B.curtainInView(F, cw().guid, 'top', { y: 3500 }));
  ok(raw().totals.panels > panes0 && near(cw().y1, 3500, 1), 'higher still, the level lines by spacing carry on up', [panes0, raw().totals.panels]);
  ed.undo();
  go(B.curtainInView(F, cw().guid, 'base', { y: 200 }));
  ok(near(cw().y0, 200, 1) && near(cw().y1, 3000, 1), 'the base goes up and the top stays', [cw().y0, cw().y1]);
  go(B.curtainInView(F, cw().guid, 'mid', { dz: 100 }));
  ok(near(cw().y0, 300, 1) && near(cw().y1, 3100, 1), 'the middle grip moves both', [cw().y0, cw().y1]);
  go(B.curtainInView(F, cw().guid, 'b', { dx: 500 }));
  ok(near(cw().xb, 5500, 1) && near(cw().xa, 1000, 1), 'the end gets longer along the view', [cw().xa, cw().xb]);
  go(B.curtainInView(F, cw().guid, 'a', { dx: 300 }));
  ok(near(cw().xa, 1300, 1) && near(cw().xb, 5500, 1), 'the other end too', [cw().xa, cw().xb]);
  const East = EV.frameOf('elevation:east', { levels: snap().levels });
  ok(fail(B.curtainInView(East, cw().guid, 'a', { dx: 300 }))?.key === 'model.err.ev.cwplane', 'in a view it does not face the ends are refused');
  go(CW.changeCurtain(cw().guid, { topLevel: L2.guid, topOffset: 0, hadTopOffset: true }));
  go(B.curtainInView(F, cw().guid, 'top', { y: 3400 }));
  ok(raw().topLevel === L2.guid && near(raw().topOffset, 400, 1) && near(cw().y1, 3400, 1), 'a top tied to a level stays tied and changes the offset', [raw().topLevel, raw().topOffset, cw().y1]);
  go(B.curtainInView(F, cw().guid, 'mid', { dz: -100 }));
  ok(near(raw().topOffset, 300, 1) && near(cw().y1, 3300, 1) && near(cw().y0, 200, 1), 'moving a tied one moves base and offset', [raw().topOffset, cw().y0, cw().y1]);
  go(CW.changeCurtain(cw().guid, { topLevel: '' }));
  go(CW.setCurtainTopProfile(cw().guid, [[0, 2000], [4200, 2600]]));
  ok(fail(B.curtainInView(F, cw().guid, 'top', { y: 3500 }))?.key === 'model.err.ev.cwtop', 'a shaped top is refused with a sentence');

  const h0 = rp().head[1];
  go(B.rampInView(rp().guid, { top: 400 }));
  const rr = () => RM.readRamps(W())[0];
  ok(near(rr().rise, 400, 1) && near(rr().runUsed, 5000, 1) && near(rp().head[1], 400, 1), 'the ramp top goes to 400, its run stays', [h0, rr().rise, rr().runUsed]);
  const bad = fail(B.rampInView(rp().guid, { top: 600 }));
  ok(bad?.key === 'model.err.ev.ramprule' && /1:8/.test(bad.fill.is) && near(rr().rise, 400, 1), 'a height the slope rule refuses changes nothing and says why', bad && [bad.key, bad.fill]);
  go(B.rampInView(rp().guid, { base: 100 }));
  ok(near(rr().base, 100, 1) && near(rr().rise, 300, 1) && near(rp().head[1], 400, 1), 'the foot goes up and the top stays', [rr().base, rr().rise]);
  ok(fail(B.rampInView(rp().guid, { base: -100 }))?.key === 'model.err.ev.rampbase', 'a foot below the floor is refused');

  const pad = () => view().footings.find((f) => f.x0 > 3000 && f.x1 < 5000), rf = (g) => FT.readFootings(W()).find((f) => f.guid === g);
  const g = pad().guid;
  go(B.footingInView(g, { underside: -1000 }));
  ok(near(rf(g).thickness, 700, 1) && near(rf(g).top, -300, 1), 'the depth grip goes down 300', [rf(g).top, rf(g).thickness]);
  go(B.footingInView(g, { top: -200 }));
  ok(near(rf(g).top, -200, 1) && near(rf(g).thickness, 700, 1), 'its top takes a height', rf(g).top);
  const strip = () => view().footings.find((f) => f.guid !== g);
  const sg = strip().guid;
  go(B.footingInView(sg, { top: -500 }));
  ok(near(rf(sg).top, -500, 1) && rf(sg).kind === 'strip', 'a strip footing moves down', rf(sg));

  const figs = B.buildFigures({ footing: g }, F, { build: view() }, { fmt: (x) => String(Math.round(x)), run: (o) => go(o) });
  ok(figs.map((f) => f.id).join() === 'top,depth' && figs[0].value === -200 && figs[1].value === 700, 'typed figures of a footing', figs.map((f) => [f.id, f.value]));
  figs[0].apply(-250);
  ok(near(rf(g).top, -250, 1), 'typing a figure for the top moves it', rf(g).top);

  for (const [kind, guid] of [['ceiling', ce().guid], ['curtain', cw().guid], ['ramp', rp().guid], ['footing', g]]) {
    go(PIN.setPinned([guid], true));
    const act = { ceiling: () => B.ceilingInView(guid, { y: 2600 }), curtain: () => B.curtainInView(F, guid, 'mid', { dz: 100 }), ramp: () => B.rampInView(guid, { top: 350 }), footing: () => B.footingInView(guid, { top: -100 }) }[kind];
    const e1 = fail(act()), e2 = fail(B.removeBuildInView(kind, guid));
    ok(e1?.key === 'model.pin.err' && e2?.key === 'model.pin.err', 'a pinned ' + kind + ' is not moved or deleted', [e1?.key, e2?.key]);
    go(PIN.setPinned([guid], false));
    const count = () => view()[kind + 's'].length, c0 = count();
    go(B.removeBuildInView(kind, guid));
    ok(count() === c0 - 1, 'Delete takes the ' + kind, [c0, count()]);
    ed.undo();
    ok(count() === c0, 'one Undo brings the ' + kind + ' back');
  }
}
