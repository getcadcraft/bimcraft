/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: starter spec data stored into the model: names, standard citations and supplier notes as written */
/**
 * mep/pipe-specs-data.js — starter pipe specs a person can add to their model (0.9.1, suggestion #1499). DOM-free data.
 *
 * HONESTY: these are NOT the standards' own texts (they are sold documents we did not read). Each table below is the outside
 * diameter and wall that TWO OR MORE published supplier / maker pages, fetched on the date given, print for that standard and
 * agree on, row by row. Rows only one page gave, or that pages disagreed on, are LEFT OUT (listed under each table). The source
 * pages and the edition each page names are recorded in the spec (`source`), every spec is marked `check: true` ("check against
 * your project standard"), and the app shows that mark wherever the spec is named. Roughness, pressure ratings and weights are
 * not given: no source for them was checked. The joint and the elbow factor are drawing defaults a person changes.
 * Millimetres throughout.
 */
import { LR90 } from './tables.js';

const FETCHED = '2026-11-11';
const FETCHED_2 = '2026-12-09'; // the series added for 0.14
const FETCHED_3 = '2026-12-26'; // the European series added for 0.17 (first read 2026-12-25; every page read again and checked on this date)
/** Inches to millimetres, exactly (25.4 mm per inch, 64-bit), kept to 4 decimals (an inch figure of 3 decimals is exact in 4): used where the pages print inches. */
const mm = (inch) => Math.round(inch * 25.4 * 10000) / 10000;
const rows = (list) => list.map(([name, dn, od, wall]) => ({ name, dn, od, wall }));

export const STARTER_SPECS = [
  {
    builtin: 'asme-bpe-tube', region: 'inch', name: 'ASME BPE tube', standard: 'ASME BPE, Part DT, Table DT-4-1 (hygienic tube, nominal OD sizes)', material: 'Stainless steel', joint: 'orbital', elbow: 1.5,
    note: 'Outside diameter and wall as two supplier pages print them (mm). Check against your project standard.',
    source: { url: 'https://www.aseptconn.ch/resources/ASME-BPE-PRODUCT-CATALOG-PORTRAIT.pdf', url2: 'https://tecarvepipes.com/asme-bpe-stainless-steel-tubing-guide/',
      edition: 'Page 1 cites the 2022 revision (Table DT-4-1); page 2 cites "ASME BPE-2026, Table DT-4-1". Both give the same mm figures.', fetched: FETCHED },
    // every row: both pages agree
    sizes: rows([['1/4"', null, 6.35, 0.89], ['3/8"', null, 9.53, 0.89], ['1/2"', null, 12.7, 1.65], ['3/4"', null, 19.05, 1.65], ['1"', null, 25.4, 1.65], ['1-1/2"', null, 38.1, 1.65],
      ['2"', null, 50.8, 1.65], ['2-1/2"', null, 63.5, 1.65], ['3"', null, 76.2, 1.65], ['4"', null, 101.6, 2.11], ['6"', null, 152.4, 2.77]]),
  },
  {
    builtin: 'en-10357-a', region: 'metric', name: 'EN 10357 series A tube (DIN 11850 row 2)', standard: 'EN 10357 series A; the former DIN 11850 Reihe 2 (hygienic stainless tube)', material: 'Stainless steel', joint: 'orbital', elbow: 1.5,
    note: 'Outside diameter and wall as three supplier pages print them for DIN 11850 Reihe 2. One of them states that EN 10357 series A has the same dimensions. Check against your project standard.',
    source: { url: 'https://assets.alfalaval.com/documents/p1d5118c5/alfa-laval-hygienic-fittings-din-en-10357-a-product-leaflets-en-gb.pdf', url2: 'https://www.chronimo.de/files/chronimo/products/rohre/rohre-din-11850-lebensmittel.pdf',
      edition: 'No page states the edition. A third page (k-vt.de/din-11850) agrees on every row kept.', fetched: FETCHED },
    // left out: DN 6 (8 × 1.0) and DN 8 (10 × 1.0), one page only
    sizes: rows([['DN10', 10, 13, 1.5], ['DN15', 15, 19, 1.5], ['DN20', 20, 23, 1.5], ['DN25', 25, 29, 1.5], ['DN32', 32, 35, 1.5], ['DN40', 40, 41, 1.5], ['DN50', 50, 53, 1.5],
      ['DN65', 65, 70, 2], ['DN80', 80, 85, 2], ['DN100', 100, 104, 2], ['DN125', 125, 129, 2], ['DN150', 150, 154, 2], ['DN200', 200, 204, 2]]),
  },
  {
    builtin: 'en-10255-m', region: 'metric', name: 'EN 10255 steel tube, medium series', standard: 'EN 10255, medium series (M); tubes suitable for welding and threading', material: 'Non-alloy steel', joint: 'threaded', elbow: 1.5,
    note: 'Specified outside diameter and wall as two to four maker pages print them. Check against your project standard.',
    source: { url: 'https://www.tuspipe.com/standards/en-10255/s195t/', url2: 'https://www.tenaris.com/media/tjyk5gu5/pipes-for-civil-and-industrial-installations_2026.pdf',
      edition: 'No page states the edition. Further pages agreeing on the rows they cover: steeltube.sk (DN 20 to 100), tubasys.com (DN 25 to 150).', fetched: FETCHED },
    // left out: 1/8 (10.2 × 2.0), 1/4 (13.5 × 2.3) and 3/8 (17.2 × 2.3): the outside diameter is on one page only
    sizes: rows([['DN15', 15, 21.3, 2.6], ['DN20', 20, 26.9, 2.6], ['DN25', 25, 33.7, 3.2], ['DN32', 32, 42.4, 3.2], ['DN40', 40, 48.3, 3.2], ['DN50', 50, 60.3, 3.6], ['DN65', 65, 76.1, 3.6],
      ['DN80', 80, 88.9, 4], ['DN100', 100, 114.3, 4.5], ['DN125', 125, 139.7, 5], ['DN150', 150, 165.1, 5]]),
  },
  {
    builtin: 'en-10255-h', region: 'metric', name: 'EN 10255 steel tube, heavy series', standard: 'EN 10255, heavy series (H); tubes suitable for welding and threading', material: 'Non-alloy steel', joint: 'threaded', elbow: 1.5,
    note: 'Specified outside diameter and wall as two or three maker pages print them. Check against your project standard.',
    source: { url: 'https://www.tuspipe.com/standards/en-10255/s195t/', url2: 'https://www.tenaris.com/media/tjyk5gu5/pipes-for-civil-and-industrial-installations_2026.pdf',
      edition: 'No page states the edition. steeltube.sk agrees on DN 20 to 100.', fetched: FETCHED },
    // left out: 1/8, 1/4, 3/8 (as the medium series) and DN 150 (165.1 × 5.4, one page only)
    sizes: rows([['DN15', 15, 21.3, 3.2], ['DN20', 20, 26.9, 3.2], ['DN25', 25, 33.7, 4], ['DN32', 32, 42.4, 4], ['DN40', 40, 48.3, 4], ['DN50', 50, 60.3, 4.5], ['DN65', 65, 76.1, 4.5],
      ['DN80', 80, 88.9, 5], ['DN100', 100, 114.3, 5.4], ['DN125', 125, 139.7, 5.4]]),
  },

  // ---- added 0.14 (MW.519). Each table: only rows both pages print and agree on; the rows left out are listed above it. ----
  {
    builtin: 'steel-sch40-nps', region: 'inch', name: 'Carbon steel pipe, schedule 40 (NPS)', standard: 'ASME B36.10M, schedule 40 / standard weight (welded and seamless steel pipe, NPS sizes)', material: 'Carbon steel', joint: 'buttweld', elbow: 1.5,
    note: 'Outside diameter and wall in millimeters as two reference pages print them. Check against your project standard.',
    source: { url: 'https://en.wikipedia.org/wiki/Nominal_Pipe_Size', url2: 'https://www.engineeringtoolbox.com/asme-steel-pipes-sizes-d_42.html',
      edition: 'Neither page states the edition. Page 1 prints two decimals, page 2 three; the rows kept agree to two decimals.', fetched: FETCHED_2 },
    // left out: NPS 10 and 12 (the second page's table stops at NPS 8, so one page only)
    sizes: rows([['1/2"', 15, 21.34, 2.77], ['3/4"', 20, 26.67, 2.87], ['1"', 25, 33.4, 3.38], ['1-1/4"', 32, 42.16, 3.56], ['1-1/2"', 40, 48.26, 3.68], ['2"', 50, 60.33, 3.91], ['2-1/2"', 65, 73.03, 5.16],
      ['3"', 80, 88.9, 5.49], ['3-1/2"', 90, 101.6, 5.74], ['4"', 100, 114.3, 6.02], ['5"', 125, 141.3, 6.55], ['6"', 150, 168.28, 7.11], ['8"', 200, 219.08, 8.18]]),
  },
  {
    builtin: 'steel-sch80-nps', region: 'inch', name: 'Carbon steel pipe, schedule 80 (NPS)', standard: 'ASME B36.10M, schedule 80 / extra strong (welded and seamless steel pipe, NPS sizes)', material: 'Carbon steel', joint: 'buttweld', elbow: 1.5,
    note: 'Outside diameter and wall in millimeters as two reference pages print them. Check against your project standard.',
    source: { url: 'https://en.wikipedia.org/wiki/Nominal_Pipe_Size', url2: 'https://www.engineeringtoolbox.com/asme-steel-pipes-sizes-d_42.html',
      edition: 'Neither page states the edition. Page 1 prints two decimals, page 2 three; the rows kept agree to two decimals.', fetched: FETCHED_2 },
    // left out: NPS 10 and 12 (one page only)
    sizes: rows([['1/2"', 15, 21.34, 3.73], ['3/4"', 20, 26.67, 3.91], ['1"', 25, 33.4, 4.55], ['1-1/4"', 32, 42.16, 4.85], ['1-1/2"', 40, 48.26, 5.08], ['2"', 50, 60.33, 5.54], ['2-1/2"', 65, 73.03, 7.01],
      ['3"', 80, 88.9, 7.62], ['3-1/2"', 90, 101.6, 8.08], ['4"', 100, 114.3, 8.56], ['5"', 125, 141.3, 9.53], ['6"', 150, 168.28, 10.97], ['8"', 200, 219.08, 12.7]]),
  },
  {
    builtin: 'copper-k-b88', region: 'inch', name: 'Copper water tube, type K', standard: 'ASTM B88, type K (seamless copper water tube, nominal sizes; outside diameter = nominal + 1/8 in)', material: 'Copper', joint: 'other', elbow: 1.5,
    note: 'Outside diameter and wall as two reference pages print them in inches, converted exactly (25.4 mm per inch). Check against your project standard.',
    source: { url: 'https://www.engineeringtoolbox.com/astm-copper-tubes-d_779.html', url2: 'https://mechcodex.com/reference/copper-tube-dimensions',
      edition: 'Neither page states the edition; the second says its values are for reference and preliminary work.', fetched: FETCHED_2 },
    sizes: rows([['1/2"', null, mm(0.625), mm(0.049)], ['3/4"', null, mm(0.875), mm(0.065)], ['1"', null, mm(1.125), mm(0.065)], ['1-1/4"', null, mm(1.375), mm(0.065)], ['1-1/2"', null, mm(1.625), mm(0.072)],
      ['2"', null, mm(2.125), mm(0.083)], ['2-1/2"', null, mm(2.625), mm(0.095)], ['3"', null, mm(3.125), mm(0.109)], ['3-1/2"', null, mm(3.625), mm(0.12)], ['4"', null, mm(4.125), mm(0.134)]]),
  },
  {
    builtin: 'copper-l-b88', region: 'inch', name: 'Copper water tube, type L', standard: 'ASTM B88, type L (seamless copper water tube, nominal sizes; outside diameter = nominal + 1/8 in)', material: 'Copper', joint: 'other', elbow: 1.5,
    note: 'Outside diameter and wall as two reference pages print them in inches, converted exactly (25.4 mm per inch). Check against your project standard.',
    source: { url: 'https://www.engineeringtoolbox.com/astm-copper-tubes-d_779.html', url2: 'https://mechcodex.com/reference/copper-tube-dimensions',
      edition: 'Neither page states the edition; the second says its values are for reference and preliminary work.', fetched: FETCHED_2 },
    // left out: 4" (the pages print 0.114 and 0.110 in: they disagree)
    sizes: rows([['1/2"', null, mm(0.625), mm(0.04)], ['3/4"', null, mm(0.875), mm(0.045)], ['1"', null, mm(1.125), mm(0.05)], ['1-1/4"', null, mm(1.375), mm(0.055)], ['1-1/2"', null, mm(1.625), mm(0.06)],
      ['2"', null, mm(2.125), mm(0.07)], ['2-1/2"', null, mm(2.625), mm(0.08)], ['3"', null, mm(3.125), mm(0.09)], ['3-1/2"', null, mm(3.625), mm(0.1)]]),
  },
  {
    builtin: 'copper-m-b88', region: 'inch', name: 'Copper water tube, type M', standard: 'ASTM B88, type M (seamless copper water tube, nominal sizes; outside diameter = nominal + 1/8 in)', material: 'Copper', joint: 'other', elbow: 1.5,
    note: 'Outside diameter and wall as two reference pages print them in inches, converted exactly (25.4 mm per inch). Check against your project standard.',
    source: { url: 'https://www.engineeringtoolbox.com/astm-copper-tubes-d_779.html', url2: 'https://mechcodex.com/reference/copper-tube-dimensions',
      edition: 'Neither page states the edition; the second says its values are for reference and preliminary work.', fetched: FETCHED_2 },
    // left out: 1/2" (the pages print 0.025 and 0.028 in: they disagree)
    sizes: rows([['3/4"', null, mm(0.875), mm(0.032)], ['1"', null, mm(1.125), mm(0.035)], ['1-1/4"', null, mm(1.375), mm(0.042)], ['1-1/2"', null, mm(1.625), mm(0.049)], ['2"', null, mm(2.125), mm(0.058)],
      ['2-1/2"', null, mm(2.625), mm(0.065)], ['3"', null, mm(3.125), mm(0.072)], ['3-1/2"', null, mm(3.625), mm(0.083)], ['4"', null, mm(4.125), mm(0.095)]]),
  },
  {
    builtin: 'pvc-sch40-d1785', region: 'inch', name: 'PVC pipe, schedule 40', standard: 'ASTM D1785, schedule 40 (PVC plastic pipe, NPS sizes)', material: 'PVC', joint: 'solvent', elbow: 1.5,
    note: 'Outside diameter and wall as two supplier pages print them in inches, converted exactly (25.4 mm per inch). Check against your project standard.',
    source: { url: 'https://pipesizing.net/charts/pvc-pipe-sizes', url2: 'https://unitedpipe.com/products/plastic-pipe/pvc-pipe/pvc-pipe-size-chart/',
      edition: 'Neither page states the edition.', fetched: FETCHED_2 },
    // left out: 2-1/2" and 5" (second page only) and 8" (the pages print 0.332 and 0.322 in: they disagree)
    sizes: rows([['1/2"', 15, mm(0.84), mm(0.109)], ['3/4"', 20, mm(1.05), mm(0.113)], ['1"', 25, mm(1.315), mm(0.133)], ['1-1/4"', 32, mm(1.66), mm(0.14)], ['1-1/2"', 40, mm(1.9), mm(0.145)], ['2"', 50, mm(2.375), mm(0.154)],
      ['3"', 80, mm(3.5), mm(0.216)], ['4"', 100, mm(4.5), mm(0.237)], ['6"', 150, mm(6.625), mm(0.28)], ['10"', 250, mm(10.75), mm(0.365)], ['12"', 300, mm(12.75), mm(0.406)]]),
  },
  {
    builtin: 'pvc-sch80-d1785', region: 'inch', name: 'PVC pipe, schedule 80', standard: 'ASTM D1785, schedule 80 (PVC plastic pipe, NPS sizes)', material: 'PVC', joint: 'solvent', elbow: 1.5,
    note: 'Outside diameter and wall as two supplier pages print them in inches, converted exactly (25.4 mm per inch). Check against your project standard.',
    source: { url: 'https://pipesizing.net/charts/pvc-pipe-sizes', url2: 'https://unitedpipe.com/products/plastic-pipe/pvc-pipe/pvc-pipe-size-chart/',
      edition: 'Neither page states the edition.', fetched: FETCHED_2 },
    // left out: 2-1/2" and 5" (second page only); 8", 10" and 12" (the pages print different walls)
    sizes: rows([['1/2"', 15, mm(0.84), mm(0.147)], ['3/4"', 20, mm(1.05), mm(0.154)], ['1"', 25, mm(1.315), mm(0.179)], ['1-1/4"', 32, mm(1.66), mm(0.191)], ['1-1/2"', 40, mm(1.9), mm(0.2)], ['2"', 50, mm(2.375), mm(0.218)],
      ['3"', 80, mm(3.5), mm(0.3)], ['4"', 100, mm(4.5), mm(0.337)], ['6"', 150, mm(6.625), mm(0.432)]]),
  },
  {
    builtin: 'pe100-sdr11', region: 'metric', name: 'PE 100 pressure pipe, SDR 11', standard: 'ISO 4427-2, PE 100, SDR 11 (PN 16 at 20 °C), minimum wall by outside diameter in mm', material: 'PE 100', joint: 'other', elbow: 1.5,
    note: 'Outside diameter and wall in millimeters as two supplier pages print them. Check against your project standard.',
    source: { url: 'https://hdpepipefactory.com/blog/hdpe-pipe-size-chart', url2: 'https://saudipoly.com/en/guides/hdpe-pipe-sizes-sdr-pn-chart',
      edition: 'Both pages cite ISO 4427-2 without an edition.', fetched: FETCHED_2 },
    // left out: 32 mm (3.0 and 2.9 mm: the pages disagree); 125, 140, 180, 225 and 280 mm (second page only)
    sizes: rows([['d20', null, 20, 2], ['d25', null, 25, 2.3], ['d40', null, 40, 3.7], ['d50', null, 50, 4.6], ['d63', null, 63, 5.8], ['d75', null, 75, 6.8], ['d90', null, 90, 8.2], ['d110', null, 110, 10],
      ['d160', null, 160, 14.6], ['d200', null, 200, 18.2], ['d250', null, 250, 22.7], ['d315', null, 315, 28.6]]),
  },
  {
    builtin: 'pe100-sdr17', region: 'metric', name: 'PE 100 pressure pipe, SDR 17', standard: 'ISO 4427-2, PE 100, SDR 17 (PN 10 at 20 °C), minimum wall by outside diameter in mm', material: 'PE 100', joint: 'other', elbow: 1.5,
    note: 'Outside diameter and wall in millimeters as two supplier pages print them. Check against your project standard.',
    source: { url: 'https://hdpepipefactory.com/blog/hdpe-pipe-size-chart', url2: 'https://saudipoly.com/en/guides/hdpe-pipe-sizes-sdr-pn-chart',
      edition: 'Both pages cite ISO 4427-2 without an edition.', fetched: FETCHED_2 },
    // left out: 32 mm (second page only); 125, 140, 180, 225 and 280 mm (second page only)
    sizes: rows([['d40', null, 40, 2.4], ['d50', null, 50, 3], ['d63', null, 63, 3.8], ['d75', null, 75, 4.5], ['d90', null, 90, 5.4], ['d110', null, 110, 6.6], ['d160', null, 160, 9.5], ['d200', null, 200, 11.9],
      ['d250', null, 250, 14.8], ['d315', null, 315, 18.7]]),
  },
  // ---- added 0.17 (European building services, EN / DIN sizes). Read again and checked value by value on 2026-12-26: every number
  // below is printed by two or more maker documents or dimension tables that name the standard, and none of them prints another
  // value for it. What each page gave, row by row: docs/accuracy/pipe-specs-eu-2026-12-26.md. ----
  {
    builtin: 'en-10253-weld', region: 'metric', name: 'Steel butt-weld, EN sizes and 3D fittings', standard: 'Carbon steel tube in EN metric outside diameters with type 3D butt-welding fittings (EN 10253; formerly DIN 2605, 2615 and 2616)', material: 'Carbon steel', joint: 'buttweld', elbow: 1.5,
    note: 'Outside diameter, wall, elbow, equal tee and concentric reducer lengths as maker pages and dimension tables print them. Designer is responsible for confirming values.',
    source: { url: 'https://steeltube.sk/product/buttwelding-steel-fittings-elbows-for-general-use-en-10253-1-s235', url2: 'https://www.zickwolff.de/wissen/en/tees-steel/',
      edition: 'Page 1 names EN 10253-1, no edition; page 2 cites DIN EN 10253-2:2026-07. Also read: zickwolff.de elbow and reducer tables, leraccordement.com charts, landefeld.com catalogue p. 439-444.', fetched: FETCHED_3 },
    // other pages read: https://www.zickwolff.de/wissen/en/elbows-steel/ and /reducers-steel/, https://www.leraccordement.com/en/dimensions/ (elbows, tees, reducers),
    // https://landefeld.com/shop/media/atlas9_seiten/439.pdf, 440.pdf, 444.pdf (441 to 443 read at https://www.airtec.nl/img/BMEpics/catalogus/), Hermann Schmidt catalogue 2023 (walls).
    // left out: the DN15 elbow (three pages print 28 mm, one maker's chart 29 mm); the reducers from DN25, DN32, DN65, DN80 and DN100 (two pages print
    // 50, 90 and 100 mm, two print 51, 89 and 102 mm); reducing tees; DN200 and up
    sizes: rows([['DN15', 15, 21.3, 2], ['DN20', 20, 26.9, 2.3], ['DN25', 25, 33.7, 2.6], ['DN32', 32, 42.4, 2.6], ['DN40', 40, 48.3, 2.6], ['DN50', 50, 60.3, 2.9], ['DN65', 65, 76.1, 2.9],
      ['DN80', 80, 88.9, 3.2], ['DN100', 100, 114.3, 3.6], ['DN125', 125, 139.7, 4], ['DN150', 150, 168.3, 4.5]]),
  },
  {
    builtin: 'copper-en1057', region: 'metric', name: 'EN 1057 copper tube (Table X walls)', standard: 'EN 1057 copper tube for water and gas, straight lengths, half-hard (R250) and hard (R290), in the wall the former BS 2871 Table X gave each size', material: 'Copper', joint: 'press', elbow: 1.5,
    note: 'Outside diameter and wall as a maker sheet and a dimension table print them. EN 1057 allows other walls for these diameters. Designer is responsible for confirming values.',
    source: { url: 'https://www.wednesburytube.com/downloads/UK/BlackLabel-v3.pdf', url2: 'https://www.engineeringtoolbox.com/en-1075-copper-tubes-d_2115.html',
      edition: 'Page 1 is the maker sheet for EN 1057 tube (formerly BS 2871 Table X); page 2 cites EN 1057 and BS 2871. No edition. The Brymec Table X sheet agrees on 15 to 159 mm (it rounds 66.7 and 76.1).', fetched: FETCHED_3 },
    // third page: https://portal.brymec.com/download-resource/ug72fk2bl93nf9a74b8redk268
    // left out: 6, 8, 10 and 12 mm (the maker lists them as soft coils only, and the pages print 0.6 and 0.7 mm for 10 mm)
    sizes: rows([['15', null, 15, 0.7], ['22', null, 22, 0.9], ['28', null, 28, 0.9], ['35', null, 35, 1.2], ['42', null, 42, 1.2], ['54', null, 54, 1.2], ['66.7', null, 66.7, 1.2], ['76.1', null, 76.1, 1.5],
      ['108', null, 108, 1.5], ['133', null, 133, 1.5], ['159', null, 159, 2], ['219', null, 219, 3], ['267', null, 267, 3]]),
  },
  {
    builtin: 'ppr-sdr6', region: 'metric', name: 'PP-R pressure pipe, SDR 6', standard: 'PP-R pipe SDR 6 / S 2.5 (EN ISO 15874, DIN 8077)', material: 'PP-R', joint: 'socketweld', elbow: 1.5,
    note: 'Outside diameter and wall as two makers print them. Socket fusion depths are not included. Designer is responsible for confirming values.',
    source: { url: 'https://mediahub.wavin.com/m/727da8d12c52903b/original/Product-list-Ekoplastik-PPR-system.pdf', url2: 'https://casaraiz.pt/wp-content/uploads/2026/02/Ficha-Tecnica-1.pdf',
      edition: 'Two makers: the Wavin Ekoplastik product list (2015) and a Sereneplast product specification. Both name EN ISO 15874 and DIN 8077 without an edition.', fetched: FETCHED_3 },
    // left out: 16 mm (first page only); 160 and 200 mm (second page only)
    sizes: rows([['d20', null, 20, 3.4], ['d25', null, 25, 4.2], ['d32', null, 32, 5.4], ['d40', null, 40, 6.7], ['d50', null, 50, 8.3], ['d63', null, 63, 10.5], ['d75', null, 75, 12.5], ['d90', null, 90, 15], ['d110', null, 110, 18.3],
      ['d125', null, 125, 20.8]]),
  },
  {
    builtin: 'pp-ht-1451', region: 'metric', name: 'PP indoor drainage pipe (HT)', standard: 'EN 1451-1, polypropylene soil and waste pipe inside buildings (HT); sizes are DN/OD', material: 'PP', joint: 'other', elbow: 1.5,
    note: 'Outside diameter and wall as maker catalogues print them. Set the fall of each drain run yourself. Designer is responsible for confirming values.',
    source: { url: 'https://www.armaturenking.de/img/ht110040m.pdf', url2: 'https://static.toom.de/produkte/bilder/5650287/technisches_datenblatt_5650287.pdf',
      edition: 'Ostendorf and Marley catalogues; both cite DIN EN 1451-1, no edition. 125 and 160 mm: Ostendorf and the Huliot HT catalogue (huliot.com), which also agrees on 40, 50, 75 and 110 mm.', fetched: FETCHED_3 },
    // third page: https://huliot.com/wp-content/uploads/2015/02/HTsystem_eng_ger.pdf
    sizes: rows([['d32', 32, 32, 1.8], ['d40', 40, 40, 1.8], ['d50', 50, 50, 1.8], ['d75', 75, 75, 1.9], ['d90', 90, 90, 2.2], ['d110', 110, 110, 2.7], ['d125', 125, 125, 3.1], ['d160', 160, 160, 3.9]]),
  },
  {
    builtin: 'pvc-kg-sn4', region: 'metric', name: 'PVC-U underground sewer pipe (KG, SN 4)', standard: 'PVC-U underground drainage pipe, ring stiffness SN 4, SDR 41 (EN 1401-1 outside diameters; sizes are DN/OD)', material: 'PVC-U', joint: 'other', elbow: 1.5,
    note: 'Outside diameter and wall as two makers print them; many KG pipes are multi-layer (EN 13476-2) with these walls. Set the fall of each drain run yourself. Designer is responsible for confirming values.',
    source: { url: 'https://media.hornbach.de/hb/document/as.46293821.pdf', url2: 'https://eshop.destovka.eu/user/documents/upload/Wavin/katalog-potrubi-wavin-kg.pdf',
      edition: 'Ostendorf and Wavin catalogues: SN 4 pipe as multi-layer to EN 13476-2, no edition. A Magnaplast catalogue (EN 1401 and EN 13476) agrees on six sizes. One reseller page prints 6.1 mm for 250 mm.', fetched: FETCHED_3 },
    // third page: https://www.taloon.com/media/attachments/roadpipe/pvc-putket-katalogi.pdf (Magnaplast KG); the reseller page: https://www.bausep.de/kg-rohr-laenge-2-m-orange.html?361=677004
    sizes: rows([['d110', 110, 110, 3.2], ['d125', 125, 125, 3.2], ['d160', 160, 160, 4], ['d200', 200, 200, 4.9], ['d250', 250, 250, 6.2], ['d315', 315, 315, 7.7], ['d400', 400, 400, 9.8], ['d500', 500, 500, 12.3]]),
  },
];
// ---- the fittings table: only what has a cited source. The 90° long-radius elbow's centre-to-end of the two carbon steel pipe
// specs is this app's own cited table (mep/tables.js LR90: ASME B16.9, inches). Tee and reducer lengths have no source here: their
// cells are left empty, for the person to type or import.
for (const s of STARTER_SPECS) if (s.builtin === 'steel-sch40-nps' || s.builtin === 'steel-sch80-nps') {
  for (const z of s.sizes) { const a = LR90[z.name.slice(0, -1)]; if (a) z.e90 = mm(a); }
  s.source = { ...s.source, edition: s.source.edition + ' Elbow 90°: long-radius center to end of ASME B16.9, as the app\'s own steel pipe table gives it.' };
}
// EN butt-weld fittings (mm): 90° 3D elbow centre to end, equal tee centre to end (run and branch), concentric reducer length from the larger size to the smaller.
// Elbows: steeltube.sk, the landefeld.com catalogue and zickwolff.de agree (leraccordement.com too, DN20 up). Tees: zickwolff.de and the landefeld.com catalogue
// (leraccordement.com too, DN50 up). Reducers: only the lengths every page read agrees on (38, 64, 76, 127, 140).
const EN_E90 = { DN20: 29, DN25: 38, DN32: 48, DN40: 57, DN50: 76, DN65: 95, DN80: 114, DN100: 152, DN125: 190, DN150: 229 };
const EN_TEE = { DN15: 25, DN20: 29, DN25: 38, DN32: 48, DN40: 57, DN50: 64, DN65: 76, DN80: 86, DN100: 105, DN125: 124, DN150: 143 };
const EN_RED = [['DN20', 38, ['DN15']], ['DN40', 64, ['DN20', 'DN25', 'DN32']], ['DN50', 76, ['DN20', 'DN25', 'DN32', 'DN40']],
  ['DN125', 127, ['DN50', 'DN65', 'DN80', 'DN100']], ['DN150', 140, ['DN80', 'DN100', 'DN125']]];
for (const s of STARTER_SPECS) if (s.builtin === 'en-10253-weld') {
  for (const z of s.sizes) { if (EN_E90[z.name]) z.e90 = EN_E90[z.name]; if (EN_TEE[z.name]) { z.teeRun = EN_TEE[z.name]; z.teeBranch = EN_TEE[z.name]; } }
  s.pairs = EN_RED.flatMap(([from, length, to]) => to.map((t) => ({ from, to: t, length })));
}
/** A starter by its key, as a fresh spec object (check: true; the caller gives it a free id). */
export const starterSpec = (key) => { const s = STARTER_SPECS.find((x) => x.builtin === key); return s ? { ...s, check: true, source: { ...s.source }, sizes: s.sizes.map((z) => ({ ...z })), ...(s.pairs ? { pairs: s.pairs.map((p) => ({ ...p })) } : {}) } : null; };
