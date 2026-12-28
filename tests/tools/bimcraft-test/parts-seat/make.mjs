/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1482: writes the browser test's files (own.ifc, walls.ifc, walls-moved.ifc = the same walls 1400 mm west and 1400 mm south).
 *  Run through the link test: MW1482_WRITE=1 node bin/test-bimcraft.mjs --linkrooms */
import fs from 'node:fs';
import path from 'node:path';
import { partsModels } from './model.mjs';

export async function writeFiles({ APP, ROOT, open }) {
  const dir = path.join(ROOT, 'tools/bimcraft-test/parts-seat');
  const a = await partsModels({ APP, ROOT, open });
  fs.writeFileSync(path.join(dir, 'own.ifc'), a.own.save());
  fs.writeFileSync(path.join(dir, 'walls.ifc'), a.link.save());
  // the same walls (the same GlobalIds) moved: what a saved-again architecture file is
  const MD = await import(path.join(APP, 'model-modify.js')), MW = await import(path.join(APP, 'model-walls.js')), { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const walls = MW.readWalls(new ModelWriter(a.link.W, a.link.api, a.link.mid));
  a.link.modelChange(MD.moveElements(walls.map((x) => ({ guid: x.guid, dx: -1400, dy: -1400 }))), { label: 'moved' });
  fs.writeFileSync(path.join(dir, 'walls-moved.ifc'), a.link.save());
  fs.writeFileSync(path.join(dir, 'guids.json'), JSON.stringify(a.guids));
}
