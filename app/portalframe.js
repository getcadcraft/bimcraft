/* SPDX-License-Identifier: Apache-2.0 */
/**
 * portalframe.js: the frame of a shed from a few numbers (0.14 MW.393). No DOM, millimetres: tools/bimcraft-test/portalframe-test.mjs runs it in Node.
 *
 * Our own layout, in the building's own axes: x runs along the bays, y across the span, z up from the level. Frame i stands at x = (i - 1) * bay for i = 1..bays + 1; its two
 * columns are at y = 0 (side A) and y = span (side B); the ridge is at y = span / 2. Every member's reference line is its centre line, and every end lands on the
 * centre line of the member it meets (columns, rafters, truss chords, purlins, girts, eave struts, braces), so the frame analysis finds each joint without a large move.
 *
 *   defaults() · clean(rec) -> rec | null          the record kept in the file (CadCraft_PortalFrame.Record)
 *   ridgeHeight(rec) -> mm                          eave + (span / 2) * tan(slope), or eave + truss depth for a flat top chord
 *   build(rec) -> { members, footings, grids, levels, stats }
 *   outline(rec) -> [[x1, y1, z1, x2, y2, z2]…]    columns, rafters or chords, eaves and ridge (the 3D outline while placing)
 *     member: { key, type 'column'|'beam'|'brace', role, sect 'col'|'rafter'|'purlin'|'girt'|'brace', a [x, y, z], b [x, y, z] }   (plan coordinates already turned by rec.angle about rec.origin)

 *   slopeFromText(text) -> degrees | null            "10", "10 deg", "1 in 6", "1:6"
 * The haunch is a DIAGONAL PIECE: a short IfcMember of the rafter's section from the column (half the haunch length below the knee) to the rafter (the haunch length from the knee). It stiffens the knee
 * and is read by the analysis as a brace; a tapered member cannot be drawn by the member tools. Nothing here designs or checks anything: sizes are starting sizes.
 */
export const RULE = 'A frame section is about span / 60 deep (the nearest catalogue size not smaller); a timber frame is about span / 20 deep and 0.4 of that wide.';
const D2R = Math.PI / 180;
const num = (v, d) => (v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : d);
export const ROOFS = ['rafter', 'truss'], CHORDS = ['pitched', 'flat'], WEBS = ['pratt', 'warren'], MATERIALS = ['steel', 'timber'];

export function defaults(material = 'steel') {
  return {
    span: 12000, eave: 4000, slope: 10, bays: 4, bay: 5000, material,
    colSection: material === 'steel' ? 'IPE300' : '120x300', rafterSection: material === 'steel' ? 'IPE300' : '120x300', haunch: 1200,
    purlinSection: material === 'steel' ? 'UPN120' : '60x160', purlinSpacing: 1500, girtSection: material === 'steel' ? 'UPN120' : '60x160', girtSpacing: 1500,
    braceSection: material === 'steel' ? 'UPN80' : '60x100', braceFirst: true, braceLast: true, braceRoof: true, braceWalls: true, footings: true, footingSize: 1200, footingThickness: 450,
    roof: 'rafter', chord: 'pitched', web: 'pratt', trussDepth: 1500, origin: [0, 0], angle: 0, grid: true, levels: true,
  };
}
const SECT = ['colSection', 'rafterSection', 'purlinSection', 'girtSection', 'braceSection'];
export function clean(j) {
  if (!j || typeof j !== 'object') return null;
  const d = defaults(MATERIALS.includes(j.material) ? j.material : 'steel');
  const r = { ...d };
  r.span = num(j.span, d.span); r.eave = num(j.eave, d.eave); r.slope = num(j.slope, d.slope); r.bays = Math.round(num(j.bays, d.bays)); r.bay = num(j.bay, d.bay);
  r.haunch = num(j.haunch, d.haunch); r.purlinSpacing = num(j.purlinSpacing, d.purlinSpacing); r.girtSpacing = num(j.girtSpacing, d.girtSpacing);
  r.trussDepth = num(j.trussDepth, d.trussDepth); r.footingSize = num(j.footingSize, d.footingSize); r.footingThickness = num(j.footingThickness, d.footingThickness);
  for (const k of SECT) r[k] = typeof j[k] === 'string' && j[k].trim() ? j[k].trim() : d[k];
  for (const k of ['braceFirst', 'braceLast', 'braceRoof', 'braceWalls', 'footings', 'grid', 'levels']) r[k] = j[k] === undefined ? d[k] : !!j[k];
  r.roof = ROOFS.includes(j.roof) ? j.roof : d.roof; r.chord = CHORDS.includes(j.chord) ? j.chord : d.chord; r.web = WEBS.includes(j.web) ? j.web : d.web;
  r.origin = Array.isArray(j.origin) && j.origin.length >= 2 ? [num(j.origin[0], 0), num(j.origin[1], 0)] : [0, 0];
  r.angle = num(j.angle, 0);
  if (!(r.span >= 3000 && r.span <= 60000) || !(r.eave >= 2000 && r.eave <= 30000) || !(r.slope >= 0 && r.slope <= 45)) return null;
  if (!(r.bays >= 1 && r.bays <= 40) || !(r.bay >= 1000 && r.bay <= 15000)) return null;
  if (!(r.haunch >= 0 && r.haunch <= r.span / 4) || !(r.purlinSpacing >= 600 && r.purlinSpacing <= 3500) || !(r.girtSpacing >= 800 && r.girtSpacing <= 3500)) return null;
  if (!(r.trussDepth >= 500 && r.trussDepth <= 6000) || !(r.footingSize >= 300 && r.footingSize <= 4000) || !(r.footingThickness >= 150 && r.footingThickness <= 2000)) return null;
  return r;
}
export function slopeFromText(text) {
  const s = String(text ?? '').trim().toLowerCase().replace(/°/g, '');
  let m = /^1\s*(?:in|:|\/)\s*(\d+(?:\.\d+)?)$/.exec(s);
  if (m) return Math.atan(1 / Number(m[1])) / D2R;
  m = /^(\d+(?:\.\d+)?)\s*(?:deg|degrees)?$/.exec(s);
  return m ? Number(m[1]) : null;
}
export const ridgeHeight = (r) => (r.roof === 'truss' && r.chord === 'flat' ? r.eave + r.trussDepth : r.eave + (r.span / 2) * Math.tan(r.slope * D2R));

/** The roof's lines across one side: y of the eave, the purlin lines and the ridge, equally spaced along the slope. */
function roofYs(r) {
  const half = r.span / 2, cos = Math.cos(r.roof === 'truss' && r.chord === 'flat' ? 0 : r.slope * D2R);
  let m = Math.max(1, Math.round(half / (r.purlinSpacing * cos)));
  if (r.roof === 'truss') m = Math.max(2, m);
  return Array.from({ length: m + 1 }, (_, k) => (half * k) / m);
}
const zTop = (r, y) => {
  const h = Math.min(y, r.span - y);
  return r.roof === 'truss' && r.chord === 'flat' ? r.eave + r.trussDepth : r.eave + h * Math.tan(r.slope * D2R);
};

/** The frames' and the eaves' lines, for the live outline in the 3D view while placing: [x1, y1, z1, x2, y2, z2] in plan mm, z above the level. */
const OUTLINE = /^(Column|Rafter|Top chord|Bottom chord|Eave strut|Ridge purlin)$/;   // i18n-ignore: member roles
export const outline = (rec) => build(rec).members.filter((m) => OUTLINE.test(m.role)).map((m) => [...m.a, ...m.b]);

export function build(recIn) {
  const r = clean(recIn);
  if (!r) return { members: [], footings: [], grids: [], levels: [], stats: { members: 0, columns: 0, beams: 0, braces: 0, frames: 0 }, problems: [{ code: 'record' }] };
  const c = Math.cos(r.angle * D2R), s = Math.sin(r.angle * D2R);
  const P = (x, y, z) => [r.origin[0] + x * c - y * s, r.origin[1] + x * s + y * c, z];
  const xs = Array.from({ length: r.bays + 1 }, (_, i) => i * r.bay);
  const members = [];
  const add = (key, type, role, sect, a, b) => members.push({ key, type, role, sect, a: P(...a), b: P(...b) });
  const side = ['A', 'B'], yOf = (sd) => (sd === 'A' ? 0 : r.span);
  const ys = roofYs(r), m = ys.length - 1;               // ys[0] eave .. ys[m] ridge (side A, measured from side A)
  const yAll = (k, sd) => (sd === 'A' ? ys[k] : r.span - ys[k]);
  const truss = r.roof === 'truss';
  // frames
  xs.forEach((x, i) => {
    const f = i + 1;
    for (const sd of side) add(`C-${f}-${sd}`, 'column', 'Column', 'col', [x, yOf(sd), 0], [x, yOf(sd), r.eave]);
    if (!truss) {
      for (const sd of side) add(`R-${f}-${sd}`, 'beam', 'Rafter', 'rafter', [x, yOf(sd), r.eave], [x, r.span / 2, zTop(r, r.span / 2)]);
      if (r.haunch >= 100) {
        const L = Math.hypot(r.span / 2, zTop(r, r.span / 2) - r.eave), t = Math.min(0.5, r.haunch / L);
        for (const sd of side) {
          const dir = sd === 'A' ? 1 : -1, yR = yOf(sd) + dir * (r.span / 2) * t, zR = r.eave + (zTop(r, r.span / 2) - r.eave) * t;
          add(`H-${f}-${sd}`, 'brace', 'Haunch', 'rafter', [x, yOf(sd), r.eave - r.haunch / 2], [x, yR, zR]);
        }
      }
    } else {
      // bottom chord at the eave height, top chord through the roof lines, webs between
      const n = 2 * m;
      const yy = (k) => (k <= m ? ys[k] : r.span - ys[n - k]);
      const flat = r.chord === 'flat';
      for (let k = 0; k < n; k++) {
        add(`BC-${f}-${k + 1}`, 'beam', 'Bottom chord', 'rafter', [x, yy(k), r.eave], [x, yy(k + 1), r.eave]);   // i18n-ignore: member names written into the model as the elements own names
        add(`TC-${f}-${k + 1}`, 'beam', 'Top chord', 'rafter', [x, yy(k), flat ? r.eave + r.trussDepth : zTop(r, yy(k))], [x, yy(k + 1), flat ? r.eave + r.trussDepth : zTop(r, yy(k + 1))]);   // i18n-ignore: member names written into the model as the elements own names
      }
      const zt = (k) => (flat ? r.eave + r.trussDepth : zTop(r, yy(k)));
      for (let k = 0; k <= n; k++) {
        const end = k === 0 || k === n;
        if (end ? flat : r.web === 'pratt') add(`V-${f}-${k}`, 'brace', 'Web', 'brace', [x, yy(k), r.eave], [x, yy(k), zt(k)]);
      }
      for (let k = 0; k < n; k++) {
        if (r.web === 'pratt') {   // diagonals fall toward the middle of the span
          const left = k < m;
          if (left) add(`D-${f}-${k + 1}`, 'brace', 'Web', 'brace', [x, yy(k), zt(k)], [x, yy(k + 1), r.eave]);
          else add(`D-${f}-${k + 1}`, 'brace', 'Web', 'brace', [x, yy(k + 1), zt(k + 1)], [x, yy(k), r.eave]);
        } else {           // warren: the diagonals zig-zag
          const up = k % 2 === 0;
          add(`D-${f}-${k + 1}`, 'brace', 'Web', 'brace', [x, yy(k), up ? r.eave : zt(k)], [x, yy(k + 1), up ? zt(k + 1) : r.eave]);
        }
      }
    }
  });
  // eave struts, purlins (on every roof line), ridge purlin
  for (let j = 0; j < r.bays; j++) {
    const f = j + 1;
    for (const sd of side) add(`E-${f}-${sd}`, 'beam', 'Eave strut', 'purlin', [xs[j], yOf(sd), r.eave], [xs[j + 1], yOf(sd), r.eave]);   // i18n-ignore: member names written into the model as the elements own names
    for (let k = 1; k < m; k++) for (const sd of side) { const y = yAll(k, sd); add(`P-${f}-${sd}${k}`, 'beam', 'Purlin', 'purlin', [xs[j], y, zTop(r, y)], [xs[j + 1], y, zTop(r, y)]); }
    add(`P-${f}-R`, 'beam', 'Ridge purlin', 'purlin', [xs[j], r.span / 2, zTop(r, r.span / 2)], [xs[j + 1], r.span / 2, zTop(r, r.span / 2)]);   // i18n-ignore: member names written into the model as the elements own names
    // girts on the side walls, on the column centre lines
    const nG = Math.max(0, Math.ceil((r.eave - 300) / r.girtSpacing) - 1);
    for (let g = 1; g <= nG; g++) { const z = (g * (r.eave - 300)) / (nG + 1); for (const sd of side) add(`G-${f}-${sd}${g}`, 'beam', 'Girt', 'girt', [xs[j], yOf(sd), z], [xs[j + 1], yOf(sd), z]); }
    // bracing in the end bays
    const braced = (j === 0 && r.braceFirst) || (j === r.bays - 1 && r.braceLast);
    if (braced && r.braceRoof) {
      for (const sd of side) {
        const yE = yOf(sd), yR = r.span / 2, zE = r.eave, zR = zTop(r, yR);
        add(`RB-${f}-${sd}1`, 'brace', 'Roof brace', 'brace', [xs[j], yE, zE], [xs[j + 1], yR, zR]);   // i18n-ignore: member names written into the model as the elements own names
        add(`RB-${f}-${sd}2`, 'brace', 'Roof brace', 'brace', [xs[j], yR, zR], [xs[j + 1], yE, zE]);   // i18n-ignore: member names written into the model as the elements own names
      }
    }
    if (braced && r.braceWalls) {
      for (const sd of side) {
        add(`WB-${f}-${sd}1`, 'brace', 'Wall brace', 'brace', [xs[j], yOf(sd), 0], [xs[j + 1], yOf(sd), r.eave]);   // i18n-ignore: member names written into the model as the elements own names
        add(`WB-${f}-${sd}2`, 'brace', 'Wall brace', 'brace', [xs[j], yOf(sd), r.eave], [xs[j + 1], yOf(sd), 0]);   // i18n-ignore: member names written into the model as the elements own names
      }
    }
  }
  const footings = [];
  if (r.footings) xs.forEach((x, i) => { for (const sd of side) { const p = P(x, yOf(sd), 0); footings.push({ key: `F-${i + 1}-${sd}`, at: [p[0], p[1]], size: r.footingSize, thickness: r.footingThickness }); } });
  const grids = r.grid ? xs.map((x, i) => ({ tag: 'F' + (i + 1), a: P(x, -1500, 0).slice(0, 2), b: P(x, r.span + 1500, 0).slice(0, 2) })) : [];
  const levels = r.levels ? [{ name: 'Eave', z: r.eave }, { name: 'Ridge', z: ridgeHeight(r) }] : [];
  const count = (t) => members.filter((q) => q.type === t).length;
  return { members, footings, grids, levels, stats: { members: members.length, columns: count('column'), beams: count('beam'), braces: count('brace'), frames: xs.length, ridge: ridgeHeight(r) }, problems: [] };
}
