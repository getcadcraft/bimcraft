/* SPDX-License-Identifier: Apache-2.0 */
/**
 * batch-preview.js — MW.768: a batch an assistant plans, shown to the person before anything changes (ifc_batch `preview: true`).
 *
 *   const plan = mountBatchPreview(host)
 *   host = { editor(), unitMm(), three() → { viewer, matrix, coordination } | null, need3d(), keyOf(guid), root, status(text), apply({ steps, label }) }
 *   plan.propose(args, dry, session)   dry(inspect) runs the dry run of args.steps; keeps the steps, draws them, shows the card → the dry run's answer
 *   plan.list()               MW.1546: the waiting preview, if any: [{ id, title, at, stale, changes }]
 *   plan.takeStale(session)   the waiting preview of that assistant session that went out of date and it has not been told of, once
 *
 * The overlay is drawn over the model (made: the elements of the scratch copy; changed and removed: the elements of the open model):
 * nothing of the model, its undo list, what is hidden or how it is colored is touched. Only the card's Apply runs the steps, and only
 * while the model is as it was at the preview. No assistant tool presses it. MW.1546: the card says out of date as soon as the model changes.
 */
import { t } from './i18n.js';
import { ids } from './ifc-util.js';
import { fmtLength, fmtArea } from './measure.js';
import { diffFindings } from './design-diff.js';   // 0.16
import { say as word } from './build-errors-words.js';   // MW.1628
import { mountReceiptShow } from './batch-replay-ui.js';   // MW.1793: the highlight after Apply and Replay the build

const KINDS = ['made', 'changed', 'removed'];
/** MW.1546: what the assistant is told with a preview that went out of date. */
export const PREVIEW_HINT = 'The model changed after this preview was made. Make a fresh preview from the model as it is now. The person cannot apply an out-of-date preview.';   // i18n-ignore: read by the assistant
const TOKEN = { made: '--layer-green', changed: '--layer-ochre', removed: '--layer-red' };
const NOT_DRAWN = /^Ifc(Space|OpeningElement)$/i;
const val = (v) => (v && typeof v === 'object' ? v.value : v);

/** Wall quantities of a model (Qto_WallBaseQuantities): Map GlobalId → { length: m, area: m² (net side area) }. */
export function wallQuantities(api, mid, unitMm) {
  const out = new Map();
  const line = (id) => { try { return api.GetLine(mid, id, false); } catch { return null; } };
  for (const rid of ids(api, mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = line(rid);
    const q = r && line(val(r.RelatingPropertyDefinition));
    if (!q?.Quantities || val(q.Name) !== 'Qto_WallBaseQuantities') continue;
    const row = {};
    for (const h of q.Quantities) {
      const p = line(h.value), name = val(p?.Name);
      if (name === 'Length') row.length = Number(val(p.LengthValue)) * unitMm / 1000;
      else if (name === 'NetSideArea' || (name === 'GrossSideArea' && row.area === undefined)) row.area = Number(val(p.AreaValue));
    }
    for (const o of r.RelatedObjects || []) { const g = val(line(o.value)?.GlobalId); if (g) out.set(g, row); }
  }
  return out;
}

/** Totals of the walls in a list of the diff's rows: { walls, length, area, unmeasured }. */
export function wallTotals(rows, quantities) {
  const out = { walls: 0, length: 0, area: 0, unmeasured: 0 };
  for (const x of rows) {
    if (!/^IfcWall/i.test(x.kind)) continue;
    out.walls++;
    const q = quantities.get(x.guid);
    if (!q || !Number.isFinite(q.length) || !Number.isFinite(q.area)) { out.unmeasured++; continue; }
    out.length += q.length; out.area += q.area;
  }
  return out;
}

const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const push = (out, m, x, y, z) => out.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);

/** The triangles of one element of an engine model, placed by the 4 × 4 `m`, added to `out` (x, y, z per corner). */
function meshOf(api, mid, id, m, out) {
  let fm = null;
  try { fm = api.GetFlatMesh(mid, id); } catch { return; }
  for (let g = 0; g < fm.geometries.size(); g++) {
    const pg = fm.geometries.get(g);
    const geom = api.GetGeometry(mid, pg.geometryExpressID);
    const v = api.GetVertexArray(geom.GetVertexData(), geom.GetVertexDataSize());
    const ix = api.GetIndexArray(geom.GetIndexData(), geom.GetIndexDataSize());
    const M = mul(m, pg.flatTransformation);
    for (const i of ix) push(out, M, v[i * 6], v[i * 6 + 1], v[i * 6 + 2]);
    geom.delete();
  }
  fm.delete?.();
}

/** The triangles the 3D view draws for the elements `keys`, where it draws them. */
export function meshesOfView(viewer, keys, out) {
  for (const L of viewer.layers.values()) {
    for (const b of L.batches) {
      const E = b.elems, sh = viewer.shifts?.get(b) || [0, 0, 0];
      for (let r = 0; r < E.ids.length; r++) {
        if (!keys.has(E.ids[r])) continue;
        const m = mul(L.group.matrix.elements, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, sh[0], sh[1], sh[2], 1]);
        for (let i = E.t0[r] * 3, end = (E.t0[r] + E.tn[r]) * 3; i < end; i++) { const n = b.indices[i] * 3; push(out, m, b.positions[n], b.positions[n + 1], b.positions[n + 2]); }
      }
    }
  }
}

const SHOWN = 12;
let planSeq = 0;
let lastBefore = null;   // { key, r, ms }: the Design checks read of the model before a plan, kept when a read was slow and the model has not changed

/**
 * 0.16: the Design checks read of the copy before and after the steps (call before / after from the dry run's hooks, while the copy is open).
 *   checks(api, mid) → { findings, shape } | throws; titleOf(finding) → English title; key = the model's state (same key = same model).
 *   get() → null (the checks could not be run) | { added: [finding], titles: [string], cleared: n, kept: n, unread: bool }
 */
export function designProbe(checks, titleOf, key = '') {
  let b = null, a = null;
  const read = (api, mid) => { try { const t0 = Date.now(), r = checks(api, mid); return r ? { r, ms: Date.now() - t0 } : null; } catch (e) { return null; } };
  return {
    before(api, mid) {
      if (key && lastBefore && lastBefore.key === key && lastBefore.ms > 2000) { b = { r: lastBefore.r, ms: 0 }; return; }
      b = read(api, mid);
      if (key && b) lastBefore = { key, r: b.r, ms: b.ms };
    },
    after(api, mid) { a = read(api, mid); if (a && b) console.info('[design checks] read before ' + b.ms + ' ms, after ' + a.ms + ' ms'); },
    findings: () => (b ? b.r.findings : null),   // MW.1124: the findings read before the plan (the receipt sets the real model's findings against them)
    get() {
      if (!b || !a) return null;
      const d = diffFindings(b.r.findings, a.r.findings), unread = [...String(b.r.shape)].some((c, i) => c === '1' && String(a.r.shape)[i] === '0');   // a list that held elements and now reads empty: not a clearing
      return { added: d.added, titles: d.added.map((f) => { try { return titleOf(f); } catch (e) { return f.kind; } }), cleared: unread ? 0 : d.cleared.length, kept: d.kept.length, unread };
    },
  };
}
/** The part of a plan's answer for the assistant: { added: [{ kind, title, guids, storey }], cleared, kept, unread? }. */
export function designAnswer(d) {
  if (!d) return { failed: true, note: 'The Design checks could not be run for this plan.' };   // i18n-ignore: read by the assistant
  return { added: d.added.slice(0, 50).map((f, i) => ({ kind: f.kind, title: d.titles[i], guids: f.guids, storey: f.storey })), cleared: d.cleared, kept: d.kept, ...(d.unread ? { unread: true } : {}) };
}

export function mountBatchPreview(host) {
  let pending = null, overlay = null, card = null, watch = 0, receipt = null;   // receipt: { e } while the card shows what Apply did (MW.1124)
  let replay = null;   // MW.1793: the highlight and replay of the receipt on the card
  const endReplay = () => { replay?.end(!!receipt && host.editor() !== receipt.e); replay = null; };

  const colorOf = (kind) => getComputedStyle(host.root).getPropertyValue(TOKEN[kind]).trim() || { made: '#17703A', changed: '#8A6200', removed: '#B3122E' }[kind];

  function unpaint() {
    if (!overlay) return;
    overlay.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    overlay.group.removeFromParent();
    overlay.viewer.render();
    overlay = null;
  }

  async function paint(plan) {
    unpaint();
    const three = host.three();
    if (!three) return;
    host.need3d();
    const THREE = await import('three');
    if (pending !== plan) return;
    const { viewer } = three, group = new THREE.Group(), box = new THREE.Box3();
    group.name = 'batch-preview';
    for (const kind of KINDS) {
      const pos = plan.meshes[kind];
      if (!pos.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.computeBoundingBox();
      box.union(geo.boundingBox);
      const color = new THREE.Color(colorOf(kind));
      // drawn over everything (no depth test): a change behind a wall or under the roof is seen too
      const faces = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, depthTest: false }));
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), new THREE.LineBasicMaterial({ color, depthTest: false }));
      faces.renderOrder = 11; edges.renderOrder = 12;
      faces.name = kind;
      group.add(faces, edges);
    }
    viewer.scene.add(group);
    overlay = { group, viewer };
    if (!box.isEmpty()) {
      if (!viewer.box.isEmpty()) box.union(viewer.box);
      // a model with nothing in it has no view to keep: look at the plan from the corner, not from inside one of its walls
      else viewer.camera.position.copy(viewer.controls.target).add(new THREE.Vector3(1, 0.8, 1));
      viewer.frameBounds({ min: box.min.toArray(), max: box.max.toArray() });
    }
    viewer.render();
  }

  /** MW.1546: a waiting plan is compared with the model (the test Apply makes): true when out of date. */
  function isStale(plan) {
    if (unchanged(plan)) { plan.staleSince = null; return false; }
    plan.staleSince = plan.staleSince || Date.now();
    return true;
  }
  /** The card says so at once and Apply is off, with the reason (not while Apply runs, nor over the words of an Apply that failed). */
  function mark() {
    const plan = pending;
    if (!plan || plan.busy || !card?.batchMark) return;
    card.batchMark(isStale(plan));
  }
  const waiting = () => (pending && !pending.busy && host.editor() === pending.at.e ? pending : null);
  const titleOfPlan = (p) => p.label || 'batch of ' + p.steps.length + ' step' + (p.steps.length > 1 ? 's' : '');   // i18n-ignore: read by the assistant
  if (typeof window !== 'undefined') window.addEventListener('bimcraft-changes', mark);
  // MW.1793: the model changed after Apply (an edit, undo): a replay stops and the highlight goes
  if (typeof window !== 'undefined') window.addEventListener('bimcraft-changes', () => { if (receipt && receipt.at && !unchanged(receipt)) endReplay(); });

  function close() {
    endReplay();
    pending = null; receipt = null;
    clearInterval(watch);
    unpaint();
    card?.remove();
    card = null;
  }

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const reason = (x) => { const d = x.why ?? x.detail; return Array.isArray(d) ? d.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join('; ') : typeof d === 'string' ? d : JSON.stringify(d); };

  /** 0.16: the Design checks the plan would add or clear (a note only: Apply stays as it was). */
  function designBlock(d) {
    const box = el('div', 'bc-batchplan-design');
    box.dataset.batchDesign = '';
    box.append(el('h4', '', t('batchplan.design.head')));
    if (!d) { box.append(el('p', 'bc-batchplan-note', t('batchplan.design.failed'))); return box; }
    box.append(el('p', '', d.added.length ? t('batchplan.design.added', { n: d.added.length }) : t('batchplan.design.none')));
    if (d.added.length) {
      const ul = el('ul');
      d.titles.slice(0, SHOWN).forEach((x) => ul.append(el('li', '', x)));
      if (d.added.length > SHOWN) ul.append(el('li', '', t('batchplan.design.more', { n: d.added.length - SHOWN })));
      box.append(ul);
    }
    box.append(el('p', '', d.unread ? t('batchplan.design.unread') : t('batchplan.design.cleared', { n: d.cleared })));
    if (d.kept) box.append(el('p', '', t('batchplan.design.kept', { n: d.kept })));
    box.append(el('p', 'bc-batchplan-note', t('batchplan.design.note')));
    return box;
  }

  /** MW.1628: the build errors (build-errors.js) under the Design checks: errors = the new ones, or null when they could not be checked.
   *  line(ul, text, guids) makes a list row (the receipt's rows select the elements). */
  function errorsBlock(errors, head, mark, line = (ul, text) => ul.append(el('li', '', text))) {
    const box = el('div', 'bc-batchplan-design');
    box.dataset[mark] = '';
    box.append(el('h4', '', word(head)));
    if (!errors) { box.append(el('p', 'bc-batchplan-note', word('batchplan.receipt.errors.failed'))); return box; }
    if (!errors.length) { box.append(el('p', '', word('batchplan.receipt.errors.none'))); return box; }
    const ul = el('ul');
    for (const x of errors.slice(0, SHOWN * 2)) line(ul, x.text ? x.text(host.units?.() || 'mm') : x.message, x.guids);
    if (errors.length > SHOWN * 2) ul.append(el('li', '', t('batchplan.design.more', { n: errors.length - SHOWN * 2 })));
    box.append(ul);
    return box;
  }

  function show(plan) {
    card?.remove();
    card = el('section', 'bc-batchplan');
    card.dataset.batchPlan = '';
    card.batchPlan = plan;   // test hook: the plan the card shows
    card.setAttribute('aria-label', t(host.words?.title || 'batchplan.title'));
    card.append(el('h3', '', t(host.words?.title || 'batchplan.title')));
    if (plan.label) card.append(el('p', 'bc-batchplan-label', plan.label));
    const legend = el('ul', 'bc-batchplan-legend');
    for (const kind of KINDS) {
      const li = el('li'); li.dataset.kind = kind;
      const sw = el('span', 'bc-batchplan-swatch'); sw.style.background = 'var(' + TOKEN[kind] + ')'; sw.setAttribute('aria-hidden', 'true');
      li.append(sw, el('span', '', t('batchplan.' + kind)), el('b', '', String(plan.counts[kind])));
      legend.append(li);
    }
    card.append(legend);
    for (const kind of ['made', 'removed']) {
      const q = plan.walls[kind];
      if (!q.walls) continue;
      const p = el('p', '', t('batchplan.walls.' + kind, { n: q.walls, length: fmtLength(q.length), area: fmtArea(q.area) }));
      p.dataset.walls = kind;
      card.append(p);
      if (q.unmeasured) card.append(el('p', 'bc-batchplan-note', t('batchplan.walls.unmeasured', { n: q.unmeasured })));
    }
    const list = (rows, key) => {
      if (!rows.length) return;
      const d = el('div', 'bc-batchplan-' + key);
      d.append(el('h4', '', t('batchplan.' + key, { n: rows.length })));
      const ul = el('ul');
      for (const x of rows.slice(0, 20)) ul.append(el('li', '', t('batchplan.step', { n: x.step, tool: x.tool }) + ' ' + reason(x)));
      d.append(ul);
      card.append(d);
    };
    list(plan.refused, 'refused');
    list(plan.warnings, 'warnings');
    card.append(designBlock(plan.design));
    card.append(errorsBlock(plan.errors, 'batchplan.receipt.errors.preview', 'batchErrors'));
    const say = el('p', 'bc-batchplan-say', t(plan.refused.length ? 'batchplan.blocked' : host.words?.wait || 'batchplan.wait'));
    say.setAttribute('role', 'status');
    const row = el('div', 'bc-batchplan-buttons');
    const apply = el('button', 'btn-plot btn-sm-cc', t('batchplan.apply'));
    const discard = el('button', 'btn-line btn-danger btn-sm-cc', t('batchplan.discard'));
    apply.type = discard.type = 'button';
    apply.dataset.batchApply = ''; discard.dataset.batchDiscard = '';
    apply.disabled = plan.refused.length > 0 || !(plan.counts.made + plan.counts.changed + plan.counts.removed + plan.counts.remade + plan.warnings.length);
    const canApply = !apply.disabled, waitText = say.textContent;
    card.batchMark = (stale) => {
      apply.disabled = stale || !canApply;
      apply.title = stale ? t('batchplan.stale') : '';
      say.textContent = stale ? t('batchplan.stale') : waitText;
      say.classList.toggle('is-bad', stale);
      if (card) card.toggleAttribute('data-batch-stale', stale);
    };
    // isTrusted: a person's click or key, not a script's el.click()
    discard.addEventListener('click', (e) => { if (!e.isTrusted) return; close(); host.status(t('batchplan.discarded')); });
    apply.addEventListener('click', async (e) => {
      if (!e.isTrusted || pending !== plan) return;
      const fail = (text) => { say.textContent = text; say.classList.add('is-bad'); apply.disabled = true; discard.disabled = false; };
      if (!unchanged(plan)) { fail(t('batchplan.stale')); return; }
      plan.busy = true; plan.applying = true;
      apply.disabled = discard.disabled = true;
      unpaint();
      try {
        const answer = await host.apply({ steps: plan.steps, label: plan.label, planned: plan.planned });
        plan.applying = false;
        if (pending === plan) showReceipt(plan, answer);   // MW.1124: the card stays and tells what was compared and checked
        else host.status(t('batchplan.applied'));
      } catch (err) {
        plan.applying = false;
        fail(t('batchplan.failed', { why: String(err?.message || err) }));   // the plan stays busy: its words are not overwritten and it is not announced
      }
    });
    row.append(apply, discard);
    card.append(say, row);
    const panel = host.root.querySelector('.bc-right'), banner = panel?.querySelector('[data-assist-banner]');
    if (banner) banner.after(card); else (panel || host.root).prepend(card);
    // the side panel can be closed or hidden by the layout: the plan must still be seen, so it floats over the window then
    if (!card.getClientRects().length) { card.classList.add('is-floating'); host.root.append(card); }
    card.scrollIntoView({ block: 'nearest' });
  }

  /** MW.1124: after a successful Apply the card's body is the receipt: the comparison, then the Design checks findings the plan did not have before. */
  function showReceipt(plan, answer) {
    const e = plan.at.e, v = answer?.verified || null;
    pending = null; receipt = { e, at: stamp(e) };
    unpaint();
    const c = card;
    c.replaceChildren();
    delete c.dataset.batchPlan; c.dataset.batchReceipt = '';
    c.setAttribute('aria-label', t('batchplan.receipt.title'));
    c.append(el('h3', '', t('batchplan.receipt.title')));
    if (plan.label) c.append(el('p', 'bc-batchplan-label', plan.label));
    const say = el('p', 'bc-batchplan-say');
    say.setAttribute('role', 'status'); say.dataset.receiptSay = '';
    const names = new Map();
    const focus = (guids) => {
      const keys = [...new Set(guids.map((g) => host.keyOf(g)).filter(Boolean))];
      if (!keys.length) { host.status(t('batchplan.receipt.gone'), true); return; }
      host.select?.(keys);
      host.three()?.viewer.frameKeys(keys);
      host.status(t('batchplan.receipt.shown', { n: keys.length }));
    };
    const line = (parent, text, guids) => {
      const li = el('li');
      if (guids.some((g) => g && host.keyOf(g))) {
        const b = el('button', 'btn-line btn-sm-cc bc-batchplan-go', text);
        b.type = 'button'; b.dataset.receiptGo = guids.join(' ');
        b.addEventListener('click', () => focus(guids));
        li.append(b);
      } else li.append(text);
      parent.append(li);
    };
    if (!v) {
      say.textContent = t('batchplan.applied');
      c.append(say);
    } else {
      for (const k of ['made', 'changed', 'removed']) for (const x of v.lists[k]) names.set(x.guid, x.name || x.kind);
      const counts = { made: v.made, changed: v.changed, removed: v.removed };
      const head = t(v.as_planned === false ? 'batchplan.receipt.differs' : 'batchplan.receipt.asplanned', counts);
      // the heading above says the counts to the eye; the status line says them to a screen reader too (the same words, out of sight) and then what was done
      const sr = el('span', 'bc-batchplan-sr', head + ' ');
      say.append(sr, t('batchplan.applied'));
      say.classList.toggle('is-bad', v.as_planned === false);
      c.append(say);
      const h = el('p', 'bc-batchplan-head', head); h.dataset.receiptHead = v.as_planned === false ? 'differs' : 'asplanned';
      c.insertBefore(h, say);
      if (v.differs.length) {
        const box = el('div', 'bc-batchplan-differs'); box.dataset.receiptDiffers = '';
        box.append(el('h4', '', t('batchplan.receipt.differs.head', { n: v.differs.length + (v.more || 0) })));
        const ul = el('ul');
        for (const x of v.differs.slice(0, SHOWN * 2)) line(ul, t('batchplan.what.' + x.what, { name: x.name }), x.id ? [x.id] : []);
        if (v.differs.length > SHOWN * 2 || v.more) ul.append(el('li', '', t('batchplan.design.more', { n: v.differs.length - SHOWN * 2 + (v.more || 0) })));
        box.append(ul);
        c.append(box);
      }
    }
    // the Design checks, read of the model as it is now, against the read made before the plan
    const box = el('div', 'bc-batchplan-design'); box.dataset.receiptDesign = '';
    box.append(el('h4', '', t('batchplan.receipt.design.head')));
    let found = null;
    try {
      const was = plan.beforeFindings, now = host.checks && was ? host.checks(e.api, e.mid) : null;
      if (now) {
        const touched = new Set(v ? [...v.lists.made, ...v.lists.changed].map((x) => x.guid) : []);
        found = diffFindings(was, now.findings).added.filter((f) => (f.guids || []).some((g) => touched.has(g)));
      }
    } catch (err) { found = null; }
    if (!found) box.append(el('p', 'bc-batchplan-note', t('batchplan.receipt.design.failed')));
    else if (!found.length) box.append(el('p', '', t('batchplan.receipt.design.none')));
    else {
      const groups = new Map();
      for (const f of found) { let title; try { title = host.titleOf ? host.titleOf(f) : f.kind; } catch (err) { title = f.kind; } if (!groups.has(title)) groups.set(title, []); groups.get(title).push(f); }
      let left = SHOWN * 4;
      for (const [title, list] of groups) {
        if (left <= 0) break;
        const g = el('div', 'bc-batchplan-group'); g.dataset.receiptGroup = title;
        g.append(el('h5', '', title + ' (' + list.length + ')'));
        const ul = el('ul');
        for (const f of list.slice(0, left)) {
          const g0 = (f.guids || []).find((x) => names.has(x));
          line(ul, names.get(g0) || f.storey || f.id, f.guids || []);
          left--;
        }
        g.append(ul); box.append(g);
      }
      const hidden = found.length - (SHOWN * 4 - Math.max(left, 0));
      if (hidden > 0) box.append(el('p', '', t('batchplan.design.more', { n: hidden })));
    }
    box.append(el('p', 'bc-batchplan-note', t('batchplan.receipt.note')));
    c.append(box);
    c.append(errorsBlock(answer?.errors || null, 'batchplan.receipt.errors.head', 'receiptErrors', line));
    const row = el('div', 'bc-batchplan-buttons');
    const closeBtn = el('button', 'btn-line btn-sm-cc', t('batchplan.receipt.close'));
    closeBtn.type = 'button'; closeBtn.dataset.receiptClose = '';
    closeBtn.addEventListener('click', () => close());
    row.append(closeBtn);
    c.append(row);
    if (v && host.three()) {
      host.need3d();
      replay = mountReceiptShow(c, { host, lists: v.lists, total: plan.steps.length, after: say });
    }
    host.status(say.textContent);
  }

  const stamp = (e) => ({ e, n: e.changes.length, top: e.changes[e.changes.length - 1]?.serial || 0, v: e.api.file?.(e.mid)?.version });
  const unchanged = (plan) => { const e = host.editor(); if (e !== plan.at.e) return false; const s = stamp(e); return s.n === plan.at.n && s.top === plan.at.top && s.v === plan.at.v; };

  async function propose(args, dry, session = null) {
    const e = host.editor();
    if (!e) throw new Error('No IFC model is open in BimCraft.');   // i18n-ignore: read by the assistant
    const steps = structuredClone(args.steps), label = String(args.label || '').slice(0, 100);
    const three = host.three(), unit = host.unitMm();
    const got = { meshes: { made: [], changed: [], removed: [] }, walls: null, diff: null };
    let before = new Map();
    const probe = host.checks ? designProbe(host.checks, host.titleOf || ((f) => f.kind), host.checkKey?.()) : null;
    const result = await dry({
      before: (api, mid) => { before = wallQuantities(api, mid, unit); probe?.before(api, mid); },
      after: (api, mid, d) => {
        got.diff = d;
        probe?.after(api, mid);
        const after = wallQuantities(api, mid, unit);
        got.walls = { made: wallTotals(d.made, after), removed: wallTotals(d.removed, before) };
        if (!three) return;
        const m = mul(three.matrix, three.coordination);
        const byGuid = new Map();
        for (const id of ids(api, mid, 'IFCPRODUCT', true)) byGuid.set(val(api.GetLine(mid, id, false)?.GlobalId), id);
        for (const x of d.made) if (!NOT_DRAWN.test(x.kind) && byGuid.has(x.guid)) meshOf(api, mid, byGuid.get(x.guid), m, got.meshes.made);
      },
    });
    if (three) {
      for (const kind of ['changed', 'removed']) {
        const keys = new Set(got.diff[kind].filter((x) => !NOT_DRAWN.test(x.kind)).map((x) => host.keyOf(x.guid)).filter(Boolean));
        meshesOfView(three.viewer, keys, got.meshes[kind]);
      }
    }
    close();
    const plan = pending = { id: 'bp' + (++planSeq), made: Date.now(), session, told: false, planned: { counts: result.counts, made: got.diff.made, changed: got.diff.changed, removed: got.diff.removed, remade: got.diff.remade }, beforeFindings: probe ? probe.findings() : null, steps, label, at: stamp(e), counts: result.counts, refused: result.refused, warnings: result.warnings, walls: got.walls, meshes: got.meshes, design: probe ? probe.get() : null, errors: result.errors || null };
    result.design = designAnswer(plan.design);
    show(plan);
    mark();
    await paint(plan);
    // another file opened: the plan and its overlay belong to the model that is gone
    // MW.1628: editor() is null for a moment while the app is busy (an Apply, another edit), so only a lasting null counts as closed
    let gone = 0;
    watch = setInterval(() => {
      const o = pending?.at.e || receipt?.e, cur = host.editor();
      gone = cur ? 0 : gone + 1;
      if (o && !pending?.applying && cur !== o && (cur || gone >= 10)) close();
      else if (receipt && cur === o) { if (!unchanged(receipt)) endReplay(); else replay?.tick(); }
    }, 500);
    return result;
  }

  /** MW.1546: the waiting previews for ifc_batch_previews. */
  const list = () => {
    const p = waiting();
    return p ? [{ id: p.id, title: titleOfPlan(p), made: new Date(p.made).toISOString(), stale: isStale(p), steps: p.steps.length, changes: p.counts.made + p.counts.changed + p.counts.removed + p.counts.remade }] : [];
  };
  function takeStale(session) {
    const p = waiting();
    if (!p || p.told || session === null || session === undefined || p.session !== session || !isStale(p)) return [];
    p.told = true;
    return [{ kind: 'preview', id: p.id, title: titleOfPlan(p), since: new Date(p.staleSince).toISOString() }];
  }

  return { propose, close, list, takeStale, get pending() { return pending; } };
}
