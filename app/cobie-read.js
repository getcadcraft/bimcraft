/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and COBie sheet names (data); words a person reads come from lang/en.json (industry.*). */
/**
 * cobie-read.js — a COBie handover workbook (.xlsx, the NBIMS-US / BS 1192-4 COBie 2.4 sheets Facility, Floor, Space, Type, Component,
 * System …) opened as BimCraft data (0.14 CVT.3 lane D): the sheets are read with the app's own XLSX reader (assets-bim-xlsx.js), the COBie sheets are
 * recognized by their names and header row, and the rooms, floors, equipment types and components come out as a LISTING (one row each: sheet,
 * name, category / type, floor / space, description). BimCraft's Assets tab already merges a COBie workbook INTO an open model by GlobalId;
 * this opens one on its own, to read it.
 *   isCobie(sheets) → bool
 *   cobieListing(sheets) → { rows: [[sheet, name, a, b, description]], facts: { facility, floors, spaces, types, components, systems } }
 */
const SHOW = ['Facility', 'Floor', 'Space', 'Type', 'Component', 'System'];
const COLS = {   // the two columns after Name that say the most, per sheet
  Facility: ['ProjectName', 'SiteName'], Floor: ['Category', 'Elevation'], Space: ['Category', 'FloorName'], Type: ['Category', 'Manufacturer'], Component: ['TypeName', 'Space'], System: ['Category', 'ComponentNames'],
};

const head = (rows) => (rows[0] || []).map((c) => String(c || '').trim());
export function isCobie(sheets) {
  const by = new Map(sheets.map((s) => [s.name, s]));
  if (!by.has('Space') || !by.has('Component') && !by.has('Facility')) return false;
  return ['Space'].every((n) => { const h = head(by.get(n).rows); return h.includes('Name') && h.includes('CreatedBy'); });
}

export function cobieListing(sheets) {
  const by = new Map(sheets.map((s) => [s.name, s]));
  const rows = [];
  const facts = { facility: '', floors: 0, spaces: 0, types: 0, components: 0, systems: 0 };
  for (const name of SHOW) {
    const s = by.get(name);
    if (!s) continue;
    const h = head(s.rows), ix = (n) => h.indexOf(n);
    const iN = ix('Name'), iD = ix('Description');
    const [a, b] = COLS[name].map(ix);
    let n = 0;
    for (const r of s.rows.slice(1)) {
      const nm = String(r[iN] ?? '').trim();
      if (!nm || nm === 'n/a') continue;
      n++;
      rows.push([name, nm, a >= 0 ? String(r[a] ?? '') : '', b >= 0 ? String(r[b] ?? '') : '', iD >= 0 ? String(r[iD] ?? '') : '']);
      if (name === 'Facility' && !facts.facility) facts.facility = nm;
    }
    if (name === 'Floor') facts.floors = n; else if (name === 'Space') facts.spaces = n; else if (name === 'Type') facts.types = n; else if (name === 'Component') facts.components = n; else if (name === 'System') facts.systems = n;
  }
  return { rows, facts };
}
