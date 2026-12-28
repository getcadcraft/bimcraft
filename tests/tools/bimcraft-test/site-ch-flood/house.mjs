/* SPDX-License-Identifier: Apache-2.0 */
/**
 * The MW.1515 test house, built with BimCraft's own tools: a basement (floor −2.4 m), a ground floor (floor +0.05 m) and an upper floor, 10 × 8 m, on flat ground at 0 m,
 * georeferenced on the Aare plain near Belp. A basement window (0.2 m above ground), a ground floor door (0.05 m), a window at 0.9 m and a window upstairs.
 * `strip(text)` is the same file as another program would write it: without any of our own property sets.
 */
import path from 'node:path';

export const SITE = { lat: 46.901, lon: 7.5 };

export async function buildHouse({ APP, WebIFC, IfcModel, quiet = (f) => f }, { site = SITE } = {}) {
  const N = await import(path.join(APP, 'new-model.js'));
  const OPS = await import(path.join(APP, 'model-ops.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const TR = await import(path.join(APP, 'res-terrain.js'));
  // the basement walls stand 1 m above the ground floor level, so that the basement window can sit 0.2 m above the ground
  const SP = await import(path.join(APP, 'site-place.js'));
  await TR.loadTin();
  const levels = [{ name: 'Basement', elevation: -2400, height: 2450 }, { name: 'Ground floor', elevation: 50, height: 3000 }, { name: 'First floor', elevation: 3050, height: 3000 }];
  const text = N.newBuilding({ name: 'Flood house', levels, fileName: 'flood-house.ifc', now: new Date('2026-12-24T08:00:00Z') });
  const engine = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => engine.load(b))(new TextEncoder().encode(text));
  const ed = new IfcEditor(WebIFC, engine);
  const [B, G, F] = OPS.snapshotModel(ed).levels.map((l) => l.guid);
  const pts = [[0, 0], [10000, 0], [10000, 8000], [0, 8000]];
  for (const [lv, top, high] of [[B, '', 3450], [G, F, 0], [F, '', 3000]]) ed.modelChange(OPS.drawWalls({ storey: lv, segs: pts.map((p, i) => ({ a: p, b: pts[(i + 1) % 4] })), typeKey: 'ext-2x6', topLevel: top, height: high, extSide: 'right' }));
  const walls = OPS.snapshotModel(ed).walls;
  const wall = (storeyIndex, side) => {
    const st = OPS.snapshotModel(ed).levels[storeyIndex];
    const on = walls.filter((w) => w.storey === st.id);
    const mid = (w) => [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];
    const pick = { south: (w) => Math.abs(mid(w)[1]) < 1, north: (w) => Math.abs(mid(w)[1] - 8000) < 1, east: (w) => Math.abs(mid(w)[0] - 10000) < 1, west: (w) => Math.abs(mid(w)[0]) < 1 }[side];
    return on.find(pick).guid;
  };
  ed.modelChange(OPS.placeOpening({ wall: wall(0, 'west'), typeKey: 'win-fixed', offset: 3000, width: 900, height: 500, sill: 2600, face: 'left' }));
  ed.modelChange(OPS.placeOpening({ wall: wall(1, 'south'), typeKey: 'door-single', offset: 2000, face: 'left' }));
  ed.modelChange(OPS.placeOpening({ wall: wall(1, 'east'), typeKey: 'win-fixed', offset: 3000, width: 1200, height: 1200, sill: 850, face: 'left' }));
  ed.modelChange(OPS.placeOpening({ wall: wall(2, 'north'), typeKey: 'win-fixed', offset: 4000, width: 1200, height: 1200, sill: 900, face: 'left' }));
  ed.modelChange(TR.placeTerrain({ source: 'sketch', points: [[-6000, -6000], [16000, -6000], [16000, 14000], [-6000, 14000]].map(([x, y]) => ({ x, y, z: 0 })), interval: 500 }));
  if (site) ed.modelChange(SP.setPlaceOp(site));
  return ed;
}

export const saveText = (ed) => new TextDecoder().decode(ed.save());

/** The file without any property set of ours (what another program's export looks like to us). */
export function strip(text) {
  const lines = text.split('\n'), gone = new Set();
  for (const l of lines) { const m = /^(#\d+)\s*=\s*IFCPROPERTYSET\('[^']*',[^,]*,'CadCraft_/.exec(l); if (m) gone.add(m[1]); }
  return lines.filter((l) => {
    const m = /^(#\d+)\s*=/.exec(l);
    if (m && gone.has(m[1])) return false;
    const rel = /^#\d+\s*=\s*IFCRELDEFINESBYPROPERTIES\(.*,(#\d+)\);\s*$/.exec(l);
    return !(rel && gone.has(rel[1]));
  }).join('\n');
}
