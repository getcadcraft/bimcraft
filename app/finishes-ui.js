/* SPDX-License-Identifier: Apache-2.0 */
/**
 * finishes-ui.js — the Room finishes dialog (0.10 BK.29; session bk-r3-schedules-10): the finish types of the project, what
 * covers each room's floor, walls and ceiling, its skirting, and the zones (a band of wall, a patch of floor or ceiling) that take
 * another finish. One Save = one undo step (finishes-model.js saveFinishesOp); the quantities follow in the four finish schedules.
 * Lengths are typed in the project's units; areas in m² (metric) or ft².
 *
 *   openFinishesDialog({ A, t, status, writer(), selectedGuids() }) → the <dialog>
 */
import { el } from './ui-util.js';
import { measureCtx } from './quantity-schedules.js';
import { readMethodSetting } from './quantity-method.js';
import { fmtLen, parseLen, isMetric } from './model-units.js';
import { cleanFinishes, roomFinishes, finishById, offcutPool, FINISH_KINDS, SURFACES, FLOOR_PATTERNS, TILE_DEFAULTS, COAT_DEFAULTS } from './quantities/finishes.js';
import { CASING_DEFAULTS, casingsOf } from './quantities/casings.js';
import { setOut, bestStart } from './finishes/lib/tiles.js';
import { readFinishes, saveFinishesOp, roomInputs, casingInputs } from './finishes-model.js';

const AREA = (metric) => (metric ? 1e6 : 92903.04);

export function openFinishesDialog({ A, t, status, writer, selectedGuids }) {
  const w = writer(), snap = A.S.data;
  if (!w || !snap) return null;
  const U = A.units(), metric = isMetric(U);
  const loops = new Map(), loopsFor = (id) => { if (!loops.has(id)) { let L = null; try { L = A.loopsOf(id); } catch (e) { L = null; } loops.set(id, L); } return loops.get(id); };
  const rooms = roomInputs(snap, loopsFor);
  const doc = JSON.parse(JSON.stringify(readFinishes(w)));
  const len = (mm) => (mm > 0 ? fmtLen(mm, U) : mm === 0 ? '0' : '');
  const S = { finishes: doc.finishes.map((f) => ({ ...f })), rooms: Object.fromEntries(Object.entries(doc.rooms).map(([k, r]) => [k, { ...r, ...(r.wet ? { wetOn: true } : {}), ...(r.skirting && (r.skirting.stock > 0 || r.skirting.caps) ? { skirting: { ...r.skirting, count: true, endcaps: r.skirting.caps !== 'none' } } : {}) }])), zones: doc.zones.map((z) => ({ ...z })), casings: { ...CASING_DEFAULTS, ...(doc.casings || {}) }, cased: !!doc.casings, seq: 1 };
  const dlg = el('dialog', { className: 'bc-dialog bc-fin-dlg', 'aria-label': t('fin.title'), 'data-fin-dialog': '', style: 'width:min(1100px,96vw);max-width:1100px' });
  const alert = el('p', { role: 'alert', className: 'bc-fin-alert', 'data-fin-alert': '', hidden: true });
  const input = (value, attrs = {}) => { const i = el('input', { type: 'text', className: 'bc-input', value: value ?? '', autocomplete: 'off', ...attrs }); i.addEventListener('keydown', (e) => e.stopPropagation()); return i; };
  const pick = (options, value, attrs = {}) => { const s = el('select', { className: 'bc-mb-select field-cc', ...attrs }, options.map(([v, text]) => el('option', { value: v }, text))); s.value = value ?? ''; return s; };
  const x = (label, fn) => el('button', { type: 'button', className: 'btn-line btn-sm-cc bc-row-x', 'aria-label': label, 'data-bs-toggle': 'tooltip', title: label, onClick: fn }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }));
  const newId = (prefix, list) => { let id; do { id = prefix + (S.seq++); } while (list.some((e) => e.id === id)); return id; };
  const finishOptions = () => [['', t('fin.none')], ...S.finishes.map((f) => [f.id, f.name || f.id])];
  const roomLabel = (r) => (r.number ? r.number + ' ' : '') + (r.name || '');
  // typed lengths are kept as text until Save, so a half-typed value is never lost
  const L = (obj, key, attrs) => { const i = input(obj['_' + key] ?? len(obj[key]), { size: 7, ...attrs }); i.addEventListener('input', () => { obj['_' + key] = i.value; }); return i; };
  const N = (obj, key, attrs) => { const i = input(obj['_' + key] ?? (obj[key] ?? ''), { size: 5, inputmode: 'decimal', ...attrs }); i.addEventListener('input', () => { obj['_' + key] = i.value; }); return i; };
  const body = el('div', { className: 'bc-fin-body', style: 'max-height:70vh;overflow:auto' });

  // ---- 0.14 MW.220: what the finish takes: tile materials, or paint by coats and cans
  const field = (label, control) => el('label', { style: 'display:inline-block;margin:0 12px 4px 0;vertical-align:bottom' }, el('span', { className: 'bc-muted', style: 'display:block' }, label), control);
  const small = { style: 'width:6.5em', inputmode: 'decimal' };
  /** A number that starts at our value: shown, and written only once it is changed. */
  const D = (obj, key, def, attrs) => { const i = input(obj['_' + key] ?? String(obj[key] ?? def), { ...small, ...attrs }); i.addEventListener('input', () => { obj['_' + key] = i.value; }); return i; };
  const tick = (obj, key, label, attrs) => { const i = el('input', { type: 'checkbox', checked: !!obj[key], ...attrs }); i.addEventListener('change', () => { obj[key] = i.checked; }); return el('label', { style: 'display:inline-block;margin:0 12px 4px 0' }, i, ' ', label); };
  const summaryOf = (f) => el('div', { 'data-fin-sum': f.id, role: 'status' });
  function tileRow(f) {
    const T = f.tile;
    return el('tr', { 'data-fin-matrow': f.id }, el('td', { colSpan: 10 },
      field(t('fin.f.adhesive'), D(T, 'adhesive', TILE_DEFAULTS.adhesive, { 'data-fin-adhesive': f.id, 'aria-label': t('fin.f.adhesive') })),
      field(t('fin.f.density'), D(T, 'density', TILE_DEFAULTS.density, { 'data-fin-density': f.id, 'aria-label': t('fin.f.density') })),
      field(t('fin.f.pack'), D(T, 'pack', TILE_DEFAULTS.pack, { 'data-fin-pack': f.id, 'aria-label': t('fin.f.pack') })),
      tick(T, 'offcuts', t('fin.f.offcuts'), { 'data-fin-offcuts': f.id }), tick(T, 'directed', t('fin.f.directed'), { 'data-fin-directed': f.id }), summaryOf(f)));
  }
  function coatRow(f) {
    const C = f.coat || (f.coat = {});
    const cans = input(C._cans ?? (C.cans || COAT_DEFAULTS.cans).join('; '), { style: 'width:10em', 'data-fin-cans': f.id, 'aria-label': t('fin.f.cans') });
    cans.addEventListener('input', () => { C._cans = cans.value; });
    return el('tr', { 'data-fin-matrow': f.id }, el('td', { colSpan: 10 },
      field(t('fin.f.coats'), D(C, 'coats', COAT_DEFAULTS.coats, { 'data-fin-coats': f.id, 'aria-label': t('fin.f.coats') })),
      field(t('fin.f.cover'), D(C, 'cover', COAT_DEFAULTS.cover, { 'data-fin-cover': f.id, 'aria-label': t('fin.f.cover') })),
      tick(C, 'primer', t('fin.f.primer'), { 'data-fin-primer': f.id }),
      field(t('fin.f.primercover'), D(C, 'primerCover', COAT_DEFAULTS.primerCover, { 'data-fin-primercover': f.id, 'aria-label': t('fin.f.primercover') })),
      field(t('fin.f.cans'), cans),
      field(t('fin.f.paintwaste'), D(C, 'waste', COAT_DEFAULTS.waste, { 'data-fin-paintwaste': f.id, 'aria-label': t('fin.f.paintwaste') })), summaryOf(f)));
  }
  /** Bags of a substrate: the liters one bag gives; the 12.5 shown is only a hint, never written unless typed. */
  function bagRow(f) {
    f.substrate = f.substrate || {};
    return el('tr', { 'data-fin-bagrow': f.id }, el('td', { colSpan: 10 },
      field(t('fin.f.bagyield'), N(f.substrate, 'bagYield', { style: 'width:6.5em', placeholder: '12.5', 'data-fin-bagyield': f.id, 'aria-label': t('fin.f.bagyield') })),
      el('span', { className: 'bc-muted' }, t('fin.f.bagyield.hint'))));
  }
  function casingsBlock() {
    const C = S.casings;
    const on = el('input', { type: 'checkbox', checked: S.cased, 'data-fin-casings': '' });
    on.addEventListener('change', () => { S.cased = on.checked; render(); });
    return [el('h3', {}, t('fin.sec.casings')), el('p', { className: 'bc-muted' }, t('fin.sec.casings.hint')),
      el('p', {}, el('label', {}, on, ' ', t('fin.f.casings'))),
      S.cased ? el('div', {}, field(t('fin.f.casingwidth'), L(C, 'width', { style: 'width:7em', 'data-fin-casing-width': '', 'aria-label': t('fin.f.casingwidth') })),
        field(t('fin.f.casingstock'), L(C, 'stock', { style: 'width:7em', 'data-fin-casing-stock': '', 'aria-label': t('fin.f.casingstock') })),
        field(t('fin.f.framedepth'), L(C, 'frame', { style: 'width:7em', 'data-fin-casing-frame': '', 'aria-label': t('fin.f.framedepth') })),
        tick(C, 'windows', t('fin.f.casingwindows'), { 'data-fin-casing-windows': '' }), el('div', { 'data-fin-casing-sum': '', role: 'status' })) : null];
  }
  /** The figures of each finish as typed now, before anything is saved. */
  function summaries() {
    const { out, bad } = collect();
    const chk = bad ? null : cleanFinishes(out);
    // a half-made entry elsewhere (a zone without a name, say) leaves the other figures standing
    const result = chk ? roomFinishes(chk.doc, rooms, { setOut, rules: rules() }) : null;
    for (const box of body.querySelectorAll('[data-fin-sum]')) {
      const g = result?.totals.find((x) => x.finish === box.getAttribute('data-fin-sum'));
      let text = '';
      if (g?.tiles && g.materials) {
        const m = g.materials, litres = m.grout === null ? null : (m.grout / 1e6).toFixed(2);
        text = [t(g.tiles.estimated ? 'fin.sum.tiles.est' : 'fin.sum.tiles', { whole: g.tiles.whole, cut: g.tiles.cut, order: g.tiles.order }),
          g.tiles.saved !== undefined ? t('fin.sum.saved', { n: g.tiles.saved }) : '',
          t('fin.sum.adhesive', { kg: m.adhesive.toFixed(1) }),
          litres === null ? t('fin.sum.nogrout') : t('fin.sum.grout', { litres, kg: m.groutKg.toFixed(2) }),
          t('fin.sum.spacers', { n: m.spacers, packs: m.packs, size: m.pack })].filter(Boolean).join(' ');
      } else if (g?.paint) {
        const cans = (list) => list.map((c) => c.n + ' × ' + c.size + ' L').join(' + ');   // i18n-ignore: L is the litre's symbol
        text = t('fin.sum.paint', { litres: g.paint.litres.toFixed(2), cans: cans(g.paint.cans) }) + (g.paint.primer > 0 ? ' ' + t('fin.sum.primer', { litres: g.paint.primer.toFixed(2), cans: cans(g.paint.primerCans) }) : '');
      }
      box.textContent = text;
    }
    const cs = body.querySelector('[data-fin-casing-sum]');
    if (cs) {
      const c = chk?.doc.casings ? casingsOf(casingInputs(snap), chk.doc.casings) : null;
      cs.textContent = c ? t('fin.sum.casings', { openings: c.rows.length, length: len(c.length) || '0', pieces: c.pieces, jambs: c.rows.filter((r) => r.jamb).length }) : '';
    }
  }
  let rulesNow = null;
  const rules = () => {
    if (!rulesNow) { const m = measureCtx(snap, readMethodSetting(w).method, t); rulesNow = m?.rules ? { 'finish.wall': m.rules['finish.wall'] || null, 'finish.ceiling': m.rules['finish.ceiling'] || null } : {}; }
    return rulesNow;
  };
  let due = 0;
  const later = () => { clearTimeout(due); due = setTimeout(() => { if (dlg.isConnected) { try { summaries(); } catch (e) { console.error(e); } } }, 250); };
  body.addEventListener('input', later);
  body.addEventListener('change', later);
  /** Sold in rolls (0.13 MW.53): a sheet finish counted in strips and rolls, with the pattern matched. */
  function rollsRow(f) {
    const sold = el('input', { type: 'checkbox', 'data-fin-rolls': f.id, 'aria-label': t('fin.f.rolls'), checked: !!f.rolls });
    sold.addEventListener('change', () => { if (sold.checked) f.rolls = f.rolls || { match: 'none', repeat: 0 }; else delete f.rolls; render(); });
    const cells = [el('td', {}, el('label', {}, sold, ' ', t('fin.f.rolls')))];
    if (f.rolls) {
      const R = f.rolls, match = pick(['none', 'straight', 'half'].map((m) => [m, t('fin.match.' + m)]), R.match || 'none', { 'data-fin-rolls-match': f.id, 'aria-label': t('fin.f.match') });
      match.addEventListener('change', () => { R.match = match.value; });
      cells.push(el('td', { colSpan: 9 }, el('span', { className: 'bc-muted' }, t('fin.f.rollwidth') + ' '), L(R, 'width', { style: 'width:7em;display:inline-block', 'data-fin-rw': f.id, 'aria-label': t('fin.f.rollwidth') }), ' ',
        el('span', { className: 'bc-muted' }, t('fin.f.rolllength') + ' '), L(R, 'length', { style: 'width:7em;display:inline-block', 'data-fin-rl': f.id, 'aria-label': t('fin.f.rolllength') }), ' ',
        el('span', { className: 'bc-muted' }, t('fin.f.repeat') + ' '), L(R, 'repeat', { style: 'width:7em;display:inline-block', 'data-fin-rr': f.id, 'aria-label': t('fin.f.repeat') }), ' ', match, ' ',
        el('span', { className: 'bc-muted' }, t('fin.f.trim') + ' '), L(R, 'trim', { style: 'width:7em;display:inline-block', 'data-fin-rt': f.id, 'aria-label': t('fin.f.trim') })));
    } else cells.push(el('td', { colSpan: 9, className: 'bc-muted' }, t('fin.f.rolls.hint')));
    return el('tr', { 'data-fin-rollsrow': f.id }, cells);
  }
  /** Best start: try the starts of the straight floor grid, keep the one with the fewest tiles to order, write it as one undo step. */
  function bestFor(r, set, msg) {
    say('');
    const { out, bad } = collect();
    if (bad) { say(bad); return; }
    const chk = cleanFinishes(out), fin = finishById(chk.doc, set.floor);
    const say2 = (text) => { msg.textContent = text; status(text); };
    if (!fin?.tile) return say2(t('fin.best.cannot'));
    if (set.pattern) return say2(t('fin.best.cannot.pattern'));
    const res = bestStart({ shape: r.floor, tile: fin.tile, offcutPool });
    if (!res.ok) return say2(t('fin.best.cannot'));
    const was = res.corner.order;
    if (res.kept === 'bl') { delete set.floorStart; if (out.rooms[r.key]) delete out.rooms[r.key].floorStart; say2(t('fin.best.same', { n: was })); }
    else { set.floorStart = res.kept; out.rooms[r.key] = { ...(out.rooms[r.key] || {}), floorStart: res.kept }; say2(t('fin.best.kept', { start: t('fin.start.' + res.kept), n: res.order, was })); }
    const chk2 = cleanFinishes(out);
    if (chk2.errors.length) { say(t('fin.err.' + chk2.errors[0].code, { at: chk2.errors[0].at })); return; }
    try { A.commit(saveFinishesOp(out), { label: t('fin.best.undo') }); } catch (e) { say(e?.key ? t(e.key, e.fill || {}) : String(e?.message || e)); }
  }
  function render() {
    const types = el('table', { className: 'bc-fin-table', 'data-fin-types': '' },
      el('thead', {}, el('tr', {}, [t('fin.f.name'), t('fin.h.kind'), t('fin.f.thickness'), t('fin.f.tilelength'), t('fin.f.tilewidth'), t('fin.f.joint'), t('fin.f.waste'), t('fin.h.substrate'), t('fin.f.subthickness'), ''].map((h) => el('th', {}, h)))),
      el('tbody', {}, S.finishes.map((f, i) => {
        f.tile = f.tile || {}; f.substrate = f.substrate || {};
        const name = input(f.name, { 'data-fin-name': f.id, maxLength: 80, 'aria-label': t('fin.f.name') });
        name.addEventListener('input', () => { f.name = name.value; for (const o of body.querySelectorAll('option')) if (o.value === f.id) o.textContent = f.name || f.id; });   // the lists below follow the name as it is typed (no redraw: the box keeps the caret)
        const kind = pick(FINISH_KINDS.map((k) => [k, t('fin.kind.' + k)]), f.kind, { 'data-fin-kind': f.id, 'aria-label': t('fin.h.kind') });
        kind.addEventListener('change', () => { f.kind = kind.value; render(); });
        const sub = input(f.substrate.name, { 'data-fin-sub': f.id, maxLength: 80, size: 12, 'aria-label': t('fin.h.substrate') });
        sub.addEventListener('input', () => { f.substrate.name = sub.value; });
        const tile = f.kind === 'tile';
        const rolled = f.kind === 'sheet' && !!f.rolls;
        return [el('tr', { 'data-fin-type': f.id }, el('td', {}, name), el('td', {}, kind), el('td', {}, L(f, 'thickness', { 'data-fin-th': f.id, 'aria-label': t('fin.f.thickness') })),
          el('td', {}, tile ? L(f.tile, 'length', { 'data-fin-tl': f.id, 'aria-label': t('fin.f.tilelength') }) : ''), el('td', {}, tile ? L(f.tile, 'width', { 'data-fin-tw': f.id, 'aria-label': t('fin.f.tilewidth') }) : ''),
          el('td', {}, tile ? L(f.tile, 'joint', { 'data-fin-tj': f.id, 'aria-label': t('fin.f.joint') }) : ''), el('td', {}, tile ? N(f.tile, 'waste', { 'data-fin-waste': f.id, 'aria-label': t('fin.f.waste') }) : ''),
          el('td', {}, sub), el('td', {}, L(f.substrate, 'thickness', { 'data-fin-subth': f.id, 'aria-label': t('fin.f.subthickness') })),
          el('td', {}, x(t('fin.remove.type'), () => { S.finishes.splice(i, 1); for (const r of Object.values(S.rooms)) for (const s of ['floor', 'walls', 'ceiling']) if (r[s] === f.id) delete r[s]; S.zones = S.zones.filter((z) => z.finish !== f.id); render(); }))),
          ...(f.kind === 'sheet' ? [rollsRow(f)] : f.kind === 'tile' ? [tileRow(f)] : f.kind === 'coat' ? [coatRow(f)] : []), ...(f.kind === 'tile' || f.kind === 'sheet' ? [bagRow(f)] : [])];
      }).flat()));
    const roomRows = rooms.map((r) => {
      const set = S.rooms[r.key] || (S.rooms[r.key] = {});
      set.skirting = set.skirting || {};
      const sel = (s) => { const p = pick(finishOptions(), set[s] || '', { ['data-fin-room-' + s]: r.key, 'aria-label': t('fin.h.' + (s === 'walls' ? 'walls' : s)) }); p.addEventListener('change', () => { if (p.value) set[s] = p.value; else delete set[s]; if (s === 'walls') delete set.start; if (s !== 'ceiling') render(); }); return p; };
      const sk = input(set.skirting.name, { 'data-fin-room-skirting': r.key, size: 12, maxLength: 80, 'aria-label': t('fin.h.skirting') });
      sk.addEventListener('input', () => { set.skirting.name = sk.value; });
      const rolled = S.finishes.find((f) => f.id === set.walls)?.rolls;
      const start = rolled ? pick(r.edges.map((e, i) => [String(i), t('fin.start.edge', { n: i + 1, len: len(e.length) })]), String(set.start || 0), { 'data-fin-room-start': r.key, 'aria-label': t('fin.f.start') }) : null;
      if (start) start.addEventListener('change', () => { if (Number(start.value) > 0) set.start = Number(start.value); else delete set.start; });
      const laid = S.finishes.find((f) => f.id === set.floor)?.kind === 'tile' ? pick([['', t('fin.pattern.grid')], ...FLOOR_PATTERNS.map((p) => [p, t('fin.pattern.' + p)])], set.pattern || '', { 'data-fin-room-pattern': r.key, 'aria-label': t('fin.f.pattern') }) : null;
      if (laid) laid.addEventListener('change', () => { if (laid.value) set.pattern = laid.value; else delete set.pattern; });
      const sk2 = set.skirting;
      const count = el('input', { type: 'checkbox', checked: !!sk2.count, 'data-fin-sk-count': r.key, 'aria-label': t('fin.f.skpieces') });
      count.addEventListener('change', () => { sk2.count = count.checked; if (sk2.endcaps === undefined) sk2.endcaps = true; render(); });
      const wetOn = el('input', { type: 'checkbox', checked: !!set.wetOn, 'data-fin-wet': r.key, 'aria-label': t('fin.f.wet') });
      wetOn.addEventListener('change', () => { set.wetOn = wetOn.checked; if (wetOn.checked && !set.wet) set.wet = { height: 2000, band: 120, coats: 2, cover: 1 }; render(); });
      const msg = el('span', { className: 'bc-muted', role: 'status', 'data-fin-best-msg': r.key });
      const floorFin = S.finishes.find((f) => f.id === set.floor);
      const best = floorFin?.kind === 'tile' ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fin-best': r.key, onClick: () => bestFor(r, set, msg) }, t('fin.best.button')) : null;
      const extra = el('tr', { 'data-fin-roomx': r.key }, el('td', { colSpan: 6 },
        el('label', { style: 'display:inline-block;margin:0 12px 4px 0' }, count, ' ', t('fin.f.skpieces')),
        sk2.count ? [field(t('fin.f.skstock'), L(sk2, 'stock', { style: 'width:7em', 'data-fin-sk-stock': r.key, 'aria-label': t('fin.f.skstock') })), tick(sk2, 'endcaps', t('fin.f.skcaps'), { 'data-fin-sk-caps': r.key })] : null,
        el('label', { style: 'display:inline-block;margin:0 12px 4px 0' }, wetOn, ' ', t('fin.f.wet')),
        set.wetOn && set.wet ? [field(t('fin.f.wetheight'), L(set.wet, 'height', { style: 'width:7em', 'data-fin-wet-height': r.key, 'aria-label': t('fin.f.wetheight') })),
          field(t('fin.f.wetcover'), N(set.wet, 'cover', { style: 'width:6em', 'data-fin-wet-cover': r.key, 'aria-label': t('fin.f.wetcover') })),
          field(t('fin.f.wetcoats'), N(set.wet, 'coats', { style: 'width:5em', 'data-fin-wet-coats': r.key, 'aria-label': t('fin.f.wetcoats') })),
          field(t('fin.f.wetband'), L(set.wet, 'band', { style: 'width:7em', 'data-fin-wet-band': r.key, 'aria-label': t('fin.f.wetband') })),
          el('span', { className: 'bc-muted' }, t('fin.f.wethint'))] : null,
        best, ' ', msg));
      return [el('tr', { 'data-fin-room': r.key }, el('td', {}, roomLabel(r), start ? el('div', {}, el('span', { className: 'bc-muted' }, t('fin.f.start') + ' '), start) : null), el('td', {}, sel('floor'), laid ? el('div', {}, laid) : null), el('td', {}, sel('walls')), el('td', {}, sel('ceiling')), el('td', {}, sk), el('td', {}, L(set.skirting, 'height', { 'data-fin-room-skh': r.key, 'aria-label': t('fin.f.skheight') }))), extra];
    }).flat();
    const roomsTable = el('table', { className: 'bc-fin-table', 'data-fin-rooms': '' }, el('thead', {}, el('tr', {}, [t('model.room.longname'), t('fin.h.floor'), t('fin.h.walls'), t('fin.h.ceiling'), t('fin.h.skirting'), t('fin.f.skheight')].map((h) => el('th', {}, h)))), el('tbody', {}, roomRows));
    const zones = el('table', { className: 'bc-fin-table', 'data-fin-zones': '' },
      el('thead', {}, el('tr', {}, [t('fin.f.name'), t('model.room.longname'), t('fin.h.surface'), t('qty.sch.finish'), t('fin.h.from'), t('fin.h.to'), t(metric ? 'fin.f.area.m2' : 'fin.f.area.ft2'), t('fin.f.walls'), ''].map((h) => el('th', {}, h)))),
      el('tbody', {}, S.zones.map((z, i) => {
        const name = input(z.name, { 'data-fin-zone-name': z.id, maxLength: 80, 'aria-label': t('fin.f.name') });
        name.addEventListener('input', () => { z.name = name.value; });
        const room = pick(rooms.map((r) => [r.key, roomLabel(r)]), z.room, { 'data-fin-zone-room': z.id, 'aria-label': t('model.room.longname') });
        room.addEventListener('change', () => { z.room = room.value; delete z.walls; render(); });
        const surf = pick(SURFACES.map((s) => [s, t('fin.surface.' + s)]), z.surface, { 'data-fin-zone-surface': z.id, 'aria-label': t('fin.h.surface') });
        surf.addEventListener('change', () => { z.surface = surf.value; render(); });
        const fin = pick(finishOptions().slice(1), z.finish, { 'data-fin-zone-finish': z.id, 'aria-label': t('qty.sch.finish') });
        fin.addEventListener('change', () => { z.finish = fin.value; });
        const wall = z.surface === 'wall';
        const area = input(z._area ?? (z.area > 0 ? String(Math.round(z.area / AREA(metric) * 1000) / 1000) : ''), { size: 6, inputmode: 'decimal', 'data-fin-zone-area': z.id, 'aria-label': t(metric ? 'fin.f.area.m2' : 'fin.f.area.ft2') });
        area.addEventListener('input', () => { z._area = area.value; });
        const use = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fin-zone-walls': z.id, onClick: () => {
          const mine = new Set((rooms.find((r) => r.key === z.room)?.edges || []).map((e) => e.wall).filter(Boolean)), got = selectedGuids().filter((g) => mine.has(g));
          if (got.length) z.walls = got; else { delete z.walls; say(t('fin.walls.nonepicked')); }
          render();
        } }, z.walls?.length ? t('fin.walls.n', { n: z.walls.length }) : t('fin.walls.all'));
        return el('tr', { 'data-fin-zone': z.id }, el('td', {}, name), el('td', {}, room), el('td', {}, surf), el('td', {}, fin), el('td', {}, wall ? L(z, 'from', { 'data-fin-zone-from': z.id, 'aria-label': t('fin.h.from') }) : ''),
          el('td', {}, wall ? L(z, 'to', { 'data-fin-zone-to': z.id, 'aria-label': t('fin.h.to') }) : ''), el('td', {}, wall ? '' : area), el('td', {}, wall ? use : ''), el('td', {}, x(t('fin.remove.zone'), () => { S.zones.splice(i, 1); render(); })));
      })));
    body.replaceChildren(...[
      el('h3', {}, t('fin.sec.types')), el('p', { className: 'bc-muted' }, t('fin.sec.types.hint')), types,
      el('p', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fin-add-type': '', onClick: () => { S.finishes.push({ id: newId('f', S.finishes), name: '', kind: 'tile', thickness: 0, tile: {}, substrate: {} }); render(); } }, t('fin.add.type'))),
      el('h3', {}, t('fin.sec.rooms')), rooms.length ? el('p', { className: 'bc-muted' }, t('fin.sec.rooms.hint')) : null, rooms.length ? roomsTable : el('p', { className: 'bc-muted' }, t('fin.rooms.none')),
      ...casingsBlock(),
      el('h3', {}, t('fin.sec.zones')), el('p', { className: 'bc-muted' }, t('fin.sec.zones.hint')), S.zones.length ? zones : null,
      el('p', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fin-add-zone': '', disabled: !rooms.length || !S.finishes.length, onClick: () => { S.zones.push({ id: newId('z', S.zones), name: '', room: rooms[0].key, surface: 'wall', finish: S.finishes[0].id, from: 0 }); render(); } }, t('fin.add.zone')))].filter(Boolean));
    later();
  }
  const say = (text) => { alert.textContent = text; alert.hidden = !text; };
  /** What was typed → the document; the first value that cannot be read is said and nothing is saved. */
  function collect() {
    let bad = null;
    const mm = (obj, key, what, { zero = false, need = false } = {}) => {
      const raw = obj['_' + key];
      if (raw === undefined) return obj[key];
      const s = String(raw).trim();
      if (s === '') { if (need) bad = bad || t('fin.err.length', { what }); return undefined; }
      const v = parseLen(s, U);
      if (!Number.isFinite(v) || v < 0 || (!zero && v === 0)) { bad = bad || t('fin.err.length', { what }); return undefined; }
      return v;
    };
    const num = (obj, key, what) => { const raw = obj['_' + key]; if (raw === undefined) return obj[key]; const s = String(raw).trim().replace(',', '.'); if (s === '') return undefined; const v = Number(s); if (!Number.isFinite(v) || v < 0) { bad = bad || t('fin.err.number', { what }); return undefined; } return v; };
    const out = { format: 'cadcraft-finishes', version: 1, finishes: [], rooms: {}, zones: [] };
    for (const f of S.finishes) {
      const name = String(f.name || '').trim() || '?';
      const o = { id: f.id, name: String(f.name || '').trim(), kind: f.kind, thickness: mm(f, 'thickness', name + ': ' + t('fin.f.thickness'), { zero: true }) ?? 0 };
      if (f.code) o.code = f.code;
      if (f.kind === 'tile') o.tile = { length: mm(f.tile, 'length', name + ': ' + t('fin.f.tilelength'), { need: true }), width: mm(f.tile, 'width', name + ': ' + t('fin.f.tilewidth'), { need: true }), joint: mm(f.tile, 'joint', name + ': ' + t('fin.f.joint'), { zero: true }) ?? 0, waste: num(f.tile, 'waste', name + ': ' + t('fin.f.waste')) ?? 0 };
      if (f.kind === 'tile') {
        for (const [key, what] of [['adhesive', 'fin.f.adhesive'], ['density', 'fin.f.density'], ['pack', 'fin.f.pack']]) { const v = num(f.tile, key, name + ': ' + t(what)); if (v !== undefined) o.tile[key] = v; }
        if (f.tile.offcuts) o.tile.offcuts = true;
        if (f.tile.directed) o.tile.directed = true;
      }
      if (f.kind === 'coat' && f.coat) {
        const C = f.coat, c = {};
        for (const [key, what] of [['coats', 'fin.f.coats'], ['cover', 'fin.f.cover'], ['primerCover', 'fin.f.primercover'], ['waste', 'fin.f.paintwaste']]) { const v = num(C, key, name + ': ' + t(what)); if (v !== undefined) c[key] = v; }
        if (C.primer) c.primer = true;
        if (C._cans !== undefined) { const sizes = String(C._cans).trim().split(/\s*;\s*|\s*,\s+|\s+/).filter(Boolean).map((x) => Number(x.replace(',', '.'))); if (sizes.length) { if (sizes.every((x) => Number.isFinite(x) && x > 0)) c.cans = sizes; else bad = bad || t('fin.err.number', { what: name + ': ' + t('fin.f.cans') }); } } else if (C.cans) c.cans = C.cans;
        if (Object.keys(c).length) o.coat = c;
      }
      if (f.kind === 'sheet' && f.rolls) o.rolls = { width: mm(f.rolls, 'width', name + ': ' + t('fin.f.rollwidth'), { need: true }), length: mm(f.rolls, 'length', name + ': ' + t('fin.f.rolllength'), { need: true }), repeat: mm(f.rolls, 'repeat', name + ': ' + t('fin.f.repeat'), { zero: true }) ?? 0, match: f.rolls.match || 'none', trim: mm(f.rolls, 'trim', name + ': ' + t('fin.f.trim'), { zero: true }) ?? 0 };
      const sn = String(f.substrate?.name || '').trim(), sth = mm(f.substrate || {}, 'thickness', name + ': ' + t('fin.f.subthickness'));
      if (sn || sth) o.substrate = { name: sn, thickness: sth };
      if (o.substrate && (f.kind === 'tile' || f.kind === 'sheet')) { const by = num(f.substrate, 'bagYield', name + ': ' + t('fin.f.bagyield')); if (by > 0) o.substrate.bagYield = by; }
      out.finishes.push(o);
    }
    for (const [k, set] of Object.entries(S.rooms)) {
      const o = {};
      for (const s of ['floor', 'walls', 'ceiling']) if (set[s]) o[s] = set[s];
      const sn = String(set.skirting?.name || '').trim(), sh = mm(set.skirting || {}, 'height', t('fin.f.skheight'));
      if (sn || sh) {
        o.skirting = { name: sn, height: sh };
        if (set.skirting?.count) { const st = mm(set.skirting, 'stock', t('fin.f.skstock')); if (st > 0) o.skirting.stock = st; o.skirting.caps = set.skirting.endcaps === false ? 'none' : 'door'; }
      }
      if (set.wetOn && set.wet) {
        const w = { height: mm(set.wet, 'height', t('fin.f.wetheight'), { need: true }) }, cv = num(set.wet, 'cover', t('fin.f.wetcover')), ct = num(set.wet, 'coats', t('fin.f.wetcoats')), bd = mm(set.wet, 'band', t('fin.f.wetband'), { zero: true });
        if (cv > 0) w.cover = cv; if (ct > 0) w.coats = Math.round(ct); if (bd > 0) w.band = bd;
        o.wet = w;
      }
      if (set.floorStart && o.floor && !set.pattern && S.finishes.find((f) => f.id === o.floor)?.kind === 'tile') o.floorStart = set.floorStart;
      if (set.start > 0 && o.walls && S.finishes.find((f) => f.id === o.walls)?.rolls) o.start = set.start;
      if (set.pattern && o.floor && S.finishes.find((f) => f.id === o.floor)?.kind === 'tile') o.pattern = set.pattern;
      if (Object.keys(o).length) out.rooms[k] = o;
    }
    for (const z of S.zones) {
      const o = { id: z.id, name: String(z.name || '').trim(), room: z.room, surface: z.surface, finish: z.finish };
      if (z.surface === 'wall') { o.from = mm(z, 'from', o.name + ': ' + t('fin.h.from'), { zero: true }) ?? 0; o.to = mm(z, 'to', o.name + ': ' + t('fin.h.to'), { need: true }); if (z.walls?.length) o.walls = z.walls; }
      else { const raw = z._area; if (raw === undefined) o.area = z.area; else { const v = Number(String(raw).trim().replace(',', '.')); if (!Number.isFinite(v) || v <= 0) bad = bad || t('fin.err.number', { what: o.name + ': ' + t(metric ? 'fin.f.area.m2' : 'fin.f.area.ft2') }); else o.area = v * AREA(metric); } }
      out.zones.push(o);
    }
    if (S.cased) out.casings = { width: mm(S.casings, 'width', t('fin.f.casingwidth'), { need: true }), stock: mm(S.casings, 'stock', t('fin.f.casingstock'), { need: true }), frame: mm(S.casings, 'frame', t('fin.f.framedepth'), { need: true }), windows: !!S.casings.windows };
    return { out, bad };
  }
  function save() {
    say('');
    const { out, bad } = collect();
    if (bad) { say(bad); return; }
    const chk = cleanFinishes(out);
    if (chk.errors.length) { say(t('fin.err.' + chk.errors[0].code, { at: chk.errors[0].at })); return; }
    try { A.commit(saveFinishesOp(out), { label: t('fin.undo') }); }
    catch (e) { say(e?.key ? t(e.key, e.fill || {}) : String(e?.message || e)); return; }
    status(t('fin.saved', { n: Object.keys(chk.doc.rooms).length }));
    dlg.close();
  }
  render();
  dlg.append(el('h2', {}, t('fin.title')), el('p', { className: 'bc-muted' }, t('fin.lede')), body, alert,
    el('div', { className: 'bc-dialog-actions' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fin-cancel': '', onClick: () => dlg.close() }, t('fin.cancel')), ' ',
      el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-fin-save': '', onClick: save }, t('fin.save'))));
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('keydown', (e) => e.stopPropagation());
  A.host.root.append(dlg);
  dlg.showModal();
  return dlg;
}
