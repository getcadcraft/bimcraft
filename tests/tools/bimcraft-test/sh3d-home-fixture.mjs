/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1346: a test home written here (not from any program): 2 levels, 9 walls (one curved, one sloped), 3 doors, 4 windows, 4 rooms,
 *  5 pieces of furniture (one mirrored, one in a group), 2 lights, 2 stored cameras + observer + top, a dimension, a label, compass 30°.
 *  Centimeters, plan y down, radians. → makeHome() = the .sh3d bytes (a stored zip). */
const P = Math.PI;
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zipStored(files) {
  const enc = new TextEncoder(), parts = [], cen = [];
  let off = 0;
  for (const [name, data] of Object.entries(files)) {
    const d = typeof data === 'string' ? enc.encode(data) : data, n = enc.encode(name), c = crc(d);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(c, 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(n.length, 26);
    const k = Buffer.alloc(46); k.writeUInt32LE(0x02014b50, 0); k.writeUInt16LE(20, 4); k.writeUInt16LE(20, 6); k.writeUInt32LE(c, 16); k.writeUInt32LE(d.length, 20); k.writeUInt32LE(d.length, 24); k.writeUInt16LE(n.length, 28); k.writeUInt32LE(off, 42);
    parts.push(h, n, d); cen.push(k, n); off += 30 + n.length + d.length;
  }
  const cl = cen.reduce((a, b) => a + b.length, 0), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(cen.length / 2, 8); e.writeUInt16LE(cen.length / 2, 10); e.writeUInt32LE(cl, 12); e.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...parts, ...cen, e]));
}

/** Boxes (x0 y0 z0 x1 y1 z1, material) as an OBJ, y up. */
function obj(boxes, lib) {
  let v = 0, out = 'mtllib ' + lib + '\n';
  for (const [x0, y0, z0, x1, y1, z1, mat] of boxes) {
    for (const z of [z0, z1]) for (const y of [y0, y1]) for (const x of [x0, x1]) out += `v ${x} ${y} ${z}\n`;
    out += 'usemtl ' + mat + '\n';
    for (const f of [[1, 3, 4, 2], [5, 6, 8, 7], [1, 2, 6, 5], [3, 7, 8, 4], [1, 5, 7, 3], [2, 4, 8, 6]]) out += 'f ' + f.map((i) => i + v).join(' ') + '\n';
    v += 8;
  }
  return out;
}
const MTL = 'newmtl wood\nKd 0.6 0.4 0.2\nnewmtl red\nKd 0.8 0.1 0.1\n';
// seat, then a back along -z (the model's rear) with an arm only on +x: tells front from back and left from right
const CHAIR = obj([[-1, 0, -1, 1, 0.5, 1, 'wood'], [-1, 0.5, -1, 1, 2, -0.8, 'red'], [0.8, 0.5, -0.8, 1, 1, 0.6, 'wood']], 'm.mtl');

const wall = (id, lv, x1, y1, x2, y2, t, extra = '') => `<wall id="${id}" level="${lv}" xStart="${x1}" yStart="${y1}" xEnd="${x2}" yEnd="${y2}" height="250" thickness="${t}" ${extra}/>`;
const room = (name, lv, pts, extra = '') => `<room name="${name}" level="${lv}" floorColor="-3368704" ${extra}>${pts.map(([x, y]) => `<point x="${x}" y="${y}"/>`).join('')}</room>`;
const sash = (x, w, end) => `<sash xAxis="${x}" yAxis="0.5" width="${w}" startAngle="0" endAngle="${end}"/>`;
const door = (name, lv, x, y, angle, width, inner, extra = '') => `<doorOrWindow level="${lv}" name="${name}" x="${x}" y="${y}" angle="${angle}" width="${width}" depth="20" height="210" elevation="0" wallThickness="1" ${extra}>${inner}</doorOrWindow>`;
const win = (name, lv, x, y, angle, extra = '') => `<doorOrWindow level="${lv}" name="${name} window" x="${x}" y="${y}" angle="${angle}" width="100" depth="20" height="120" elevation="90" ${extra}>${sash(0, 0.5, -P / 2)}</doorOrWindow>`;
const furn = (name, lv, x, y, angle, extra = '', tag = 'pieceOfFurniture', inner = '') => `<${tag} level="${lv}" name="${name}" model="1/chair.obj" x="${x}" y="${y}" angle="${angle}" width="60" depth="50" height="90" elevation="0" ${extra}>${inner}</${tag}>`;

export function homeXml() {
  // the curved wall: chord y = 600 from x = 800 to 0, 60°; radius 800, centre (400, 600 - 692.82); inner face radius 790
  const cy = 600 - 800 * Math.cos(P / 6), inner = (x) => cy + Math.sqrt(790 * 790 - (x - 400) ** 2);
  const arcPts = (x0, x1) => Array.from({ length: 21 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / 20; return [x, inner(x)]; });
  return `<?xml version='1.0'?>
<home version="7400" name="TestHome.sh3d" wallHeight="250">
<level id="l0" name="Ground" elevation="0" floorThickness="12" height="250"/>
<level id="l1" name="Upper" elevation="262" floorThickness="12" height="250"/>
<compass x="-100" y="50" northDirection="${P / 6}" latitude="0.8" longitude="0.2"/>
<observerCamera attribute="observerCamera" x="200" y="300" z="170" yaw="0" pitch="0" fieldOfView="1.1"/>
<camera attribute="topCamera" x="400" y="900" z="1500" yaw="${P}" pitch="0.8" fieldOfView="1.1"/>
<camera attribute="storedCamera" name="From the east" x="1500" y="300" z="300" yaw="${P / 2}" pitch="0.15" fieldOfView="1.1"/>
<camera attribute="storedCamera" name="From the north" x="400" y="-900" z="400" yaw="0" pitch="0.2" fieldOfView="1.1"/>
${door('Front door', 'l0', 200, 0, 0, 91.5, sash(0, 1, -P / 2))}
${door('Inner door', 'l0', 400, 300, P / 2, 90, sash(0, 1, P / 2), 'modelMirrored="true"')}
${door('Balcony double door', 'l1', 300, 0, 0, 150, sash(0, 0.5, -P / 2) + sash(1, 0.5, -P / 2))}
${win('South', 'l0', 600, 0, 0)}
${win('East', 'l0', 800, 300, P / 2)}
${win('Back', 'l0', 200, 600, P)}
${win('Upper', 'l1', 800, 300, P / 2)}
${furn('Chair', 'l0', 100, 100, 0)}
${furn('Turned chair', 'l0', 600, 200, P / 2)}
${furn('Mirrored chair', 'l0', 600, 450, 0, 'modelMirrored="true"')}
${furn('Upper chair', 'l1', 200, 300, P)}
<furnitureGroup name="Corner set" level="l1">${furn('Grouped chair', 'l1', 600, 300, 0)}</furnitureGroup>
${furn('Floor lamp', 'l0', 100, 500, 0, 'power="0.5"', 'light', '<lightSource x="0.5" y="0.5" z="0.9" color="-1"/>')}
${furn('Upper lamp', 'l1', 700, 100, 0, 'power="1"', 'light', '<lightSource x="0.5" y="0.5" z="0.5"/>')}
${wall('w1', 'l0', 0, 0, 800, 0, 20, 'leftSideColor="-65536" rightSideColor="-16776961"')}
${wall('w2', 'l0', 800, 0, 800, 600, 20)}
${wall('w3', 'l0', 800, 600, 0, 600, 20)}
${wall('w4', 'l0', 0, 600, 0, 0, 20)}
${wall('w5', 'l0', 400, 0, 400, 600, 10)}
${wall('w6', 'l1', 0, 0, 800, 0, 20)}
${wall('w7', 'l1', 800, 0, 800, 600, 20, 'heightAtEnd="350"')}
${wall('w8', 'l1', 800, 600, 0, 600, 20, `arcExtent="${P / 3}"`)}
${wall('w9', 'l1', 0, 600, 0, 0, 20)}
${room('Living room', 'l0', [[10, 10], [395, 10], [395, 590], [10, 590]])}
${room('Kitchen', 'l0', [[405, 10], [790, 10], [790, 590], [405, 590]])}
${room('Landing', 'l1', [[10, 10], [400, 10], ...arcPts(400, 10)])}
${room('Study', 'l1', [[400, 10], [790, 10], ...arcPts(790, 400)])}
<dimensionLine level="l0" xStart="0" yStart="0" xEnd="800" yEnd="0" offset="-50"/>
<label level="l0" x="200" y="200"><text>Reading corner</text></label>
</home>`;
}
export const makeHome = () => zipStored({ 'Home.xml': homeXml(), '1/chair.obj': CHAIR, '1/m.mtl': MTL });
