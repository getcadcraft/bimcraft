/* SPDX-License-Identifier: Apache-2.0 */
/** library-big-step.mjs — makes a large STEP for the MW.1626 tests: one ball, as flat STEP facets (FACETED_BREP), over the Library's 200,000 triangles. */
export function bigStep({ stacks = 320, slices = 340, r = 500 } = {}) {
  const out = [];
  let id = 100;
  const add = (t) => { out.push('#' + (++id) + '=' + t + ';'); return '#' + id; };
  const pts = [];
  for (let i = 0; i <= stacks; i++) {
    const a = Math.PI * i / stacks, row = [];
    for (let j = 0; j < slices; j++) {
      if ((i === 0 || i === stacks) && j) { row.push(row[0]); continue; }
      const b = 2 * Math.PI * j / slices;
      row.push(add(`CARTESIAN_POINT('',(${(r * Math.sin(a) * Math.cos(b)).toFixed(5)},${(r * Math.sin(a) * Math.sin(b)).toFixed(5)},${(-r * Math.cos(a)).toFixed(5)}))`));
    }
    pts.push(row);
  }
  const faces = [];
  const face = (a, b, c) => { const l = add(`POLY_LOOP('',(${a},${b},${c}))`), o = add(`FACE_OUTER_BOUND('',${l},.T.)`); faces.push(add(`FACE('',(${o}))`)); };
  for (let i = 0; i < stacks; i++) for (let j = 0; j < slices; j++) {
    const k = (j + 1) % slices, a = pts[i][j], b = pts[i][k], c = pts[i + 1][k], d = pts[i + 1][j];
    if (i > 0) face(a, b, c);
    if (i < stacks - 1) face(a, c, d);
  }
  const shell = add(`CLOSED_SHELL('',(${faces.join(',')}))`);
  add(`FACETED_BREP('ball',${shell})`);
  const text = "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('ball.step','',(''),(''),'','','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN'));\nENDSEC;\nDATA;\n" + out.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
  return { bytes: new TextEncoder().encode(text), triangles: faces.length, diameter: 2 * r };
}
