/* SPDX-License-Identifier: Apache-2.0 */
/**
 * revisions-ui.js — "Revisions and milestones" in the Models section (0.15): the saved revisions of the file opened from the
 * Documents panel (Compare versions takes one as a side, compare-ui.js), one element's history with a ghost of its earlier
 * shape, and dated milestones of the model and its linked models, opened read only. The logic is rev-history.js.
 *
 *   mountRevisions(ctx) → { render, refresh, available, list, loadSide(rev, mi), entry, viewing() }
 */
import * as WebIFC from './ifc/api.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { fmtLength } from './measure.js';
import { IfcModel, KEY_SPAN, keyOf } from './ifc-model.js';
import { propertyIndex } from './ifc-props.js';
import { ModelWriter } from './model-write.js';
import { readLinks } from './model-links.js';
import { sha256Hex } from './vault/vault.js';
import { revList, changingRevs, readRevision, readMilestones, saveMilestone, matchLink, baseName, elementTriangles, idOfGuid, historyStep } from './rev-history.js';

const GHOST = 'rev-ghost', GHOST_COLOR = '#c2410c';
const day = (iso) => { try { return new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' }); } catch (e) { return String(iso || ''); } };
const today = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
const userError = (msg) => Object.assign(new Error(msg), { userFacing: true });

export function mountRevisions(ctx) {
  const { ST, root, status, guard, models, placementOf, pickKeys } = ctx;
  const R = { rec: null, key: '', milestones: [], msError: '', hist: null, ghost: -1, name: '', date: today(), onChange: () => {} };
  const sec = root.querySelector('[data-revisions-details]'), box = root.querySelector('[data-revisions]');

  /** The model that was opened from the Documents panel, while the panel still has that folder. */
  const entry = () => (ST.vaultRef ? models.find((m) => m.tag === ST.vaultRef.tag && !m.link) || null : null);
  const project = () => {
    const S = ST.vaultUi?.state, ref = ST.vaultRef, e = entry();
    return S?.vault && ref && e && S.folder === ref.folder ? { vault: S.vault, ref, entry: e, folder: S.folder } : null;
  };
  const viewing = () => (ST.milestone && ST.milestone.tag === ST.modelTag ? ST.milestone : null);
  const keyOfRef = () => (ST.vaultRef ? ST.vaultRef.folder + '|' + ST.vaultRef.id : '');
  const available = () => !!project() && R.key === keyOfRef() && !!R.rec;
  const list = () => (available() ? revList(R.rec) : []);

  /** Read the file's revisions and the folder's milestones again (after the Documents panel closes, or the section opens). */
  async function refresh() {
    const p = project(), v = viewing();
    const vault = p?.vault || v?.vault;
    if (!vault) { R.rec = null; R.key = ''; R.milestones = []; R.msError = ''; R.onChange(); return; }
    try {
      const rec = p ? await p.vault.file(p.ref.id) : null;
      const ms = await readMilestones(vault.fs);
      R.rec = rec; R.key = p ? keyOfRef() : '';
      R.milestones = ms.ok ? ms.items.filter((i) => i.open.file === (p ? p.ref.id : v.hostId)) : [];
      R.msError = ms.ok ? '' : t('ms.err.' + ms.code);
    } catch (e) { R.rec = null; R.key = ''; R.milestones = []; R.msError = t('rev.err.folder'); }
    R.onChange();
  }

  /** A saved revision as a comparison side; it is never put in the scene. Call close() when done. */
  async function loadSide(rev, mi) {
    const p = project();
    if (!p) throw userError(t('rev.need'));
    const bytes = await readRevision(p.vault.fs, p.ref.id, rev.sha);
    if (!bytes || !new TextDecoder().decode(bytes.subarray(0, 64)).includes('ISO-10303-21')) throw userError(t('rev.err.read', { rev: rev.rev }));
    const data = await ctx.ifcWithUnits(bytes, new File([bytes], baseName(p.ref.path)));
    if (!data) return null;
    const im = IfcModel.sharing(ST.ifc);
    let model;
    try { model = await im.load(data, () => {}, { keyBase: keyOf(mi, 0) }); }
    catch (e) { im.close(); throw userError(t('rev.err.read', { rev: rev.rev })); }
    const ix = propertyIndex(WebIFC, im.api, model.modelID, model);
    // MW.1619: the writer reads the side's quantities and price table; use it before close()
    return { ix, model, matrix: placementOf({ ifc: im, model, offset: p.entry.offset, rot: p.entry.rot, frame: p.entry.frame }), w: new ModelWriter(WebIFC, im.api, model.modelID), close: () => im.close() };
  }
  /** The open model as a comparison side. */
  const liveSide = (m) => ({ ix: propertyIndex(WebIFC, m.ifc.api, m.model.modelID, m.model), model: m.model, matrix: ST.viewer.modelMatrix(m.mi) });

  // ---- one element's history
  const changeWords = (c) => [c.props.length ? t('cmp.props', { n: c.props.length }) + ': ' + c.props.slice(0, 3).map((p) => p.field.replace(/^p:/, '')).join(', ') : '', c.moved ? t('cmp.moved.u', { d: fmtLength(c.moved) }) : '', c.reshaped ? t('cmp.reshaped') : ''].filter(Boolean).join('; ');   // i18n-ignore: separators between translated parts
  function clearGhost() { R.ghost = -1; ST.viewer?.setOverlay(GHOST, null); }
  function showGhost(i) {
    const e = R.hist?.entries[i];
    if (!e?.shape?.length) return clearGhost();
    R.ghost = i;
    ST.viewer.setOverlay(GHOST, { faces: [e.shape], color: GHOST_COLOR, opacity: 0.4, onTop: true });
  }
  async function history() {
    const p = project(), keys = [...ST.viewer.selection];
    if (!p) { status(t('rev.need'), true); return null; }
    if (keys.length !== 1 || Math.floor(keys[0] / KEY_SPAN) !== p.entry.mi) { status(t('rev.hist.pick'), true); return null; }
    await refresh();
    const live = liveSide(p.entry), id = keys[0] - p.entry.model.keyBase;
    const guid = live.ix.value('guid', id);
    if (!guid) { status(t('rev.hist.pick'), true); return null; }
    const name = live.ix.value('name', id) ?? '#' + id;
    const { list: revs, dropped } = changingRevs(R.rec);
    const entries = [];
    const add = (step, side, label, meta) => {
      if (!step) return;
      const eid = idOfGuid(side.ix, guid);
      entries.push({ label, meta, kind: step.kind, what: step.change ? changeWords(step.change) : '', shape: eid === undefined ? null : elementTriangles(side.model, side.matrix, side.model.keyBase + eid) });
    };
    let prev = null;
    try {
      for (const [i, rev] of revs.entries()) {
        status(t('rev.reading', { rev: rev.rev }));
        const side = await loadSide(rev, i % 2 ? 62 : 63);
        if (!side) return null;
        add(historyStep(prev, side, guid), side, rev.rev, [day(rev.at), rev.by].filter(Boolean).join(', '));   // i18n-ignore: a date and a name
        prev?.close();
        prev = side;
      }
      if (prev) add(historyStep(prev, live, guid), live, null, '');
    } finally { prev?.close(); }
    R.hist = { tag: p.entry.tag, name, entries, dropped };
    // the ghost starts as where it was before: the last listed state but one
    const shaped = entries.map((e, i) => (e.shape?.length ? i : -1)).filter((i) => i >= 0);
    showGhost(shaped.length > 1 ? shaped[shaped.length - 2] : shaped[0] ?? -1);
    render();
    status(entries.length ? t('rev.hist.done', { name, n: entries.length }) : t('rev.hist.none', { name }));
    return entries.map((e) => ({ rev: e.label, kind: e.kind, what: e.what, triangles: e.shape ? e.shape.length / 9 : 0 }));
  }

  // ---- milestones
  async function save(name, date) {
    const p = project();
    if (!p) { status(t('rev.need'), true); return null; }
    name = String(name || '').trim();
    if (!name) { status(t('ms.err.name'), true); return null; }
    const rec = await p.vault.file(p.ref.id);
    if (!rec) { status(t('rev.err.folder'), true); return null; }
    const host = p.entry, w = new ModelWriter(host.editor.W, host.ifc.api, host.model.modelID);
    const files = await p.vault.files(), loaded = ST.linksUi?.loadedFiles?.() || new Map();
    const links = [], left = [];
    let changed = !!ctx.unsavedIn(host.editor);
    const differs = async (f) => { const b = await p.vault.fs.read(f.path); return !!b && (await sha256Hex(b)) !== f.sha; };
    if (await differs(rec)) changed = true;
    for (const l of readLinks(w)) {
      const file = loaded.get(l.id);
      const f = await matchLink(p.vault.fs, files, rec.path, l, file ? new Uint8Array(await file.arrayBuffer()) : null);
      if (!f) { left.push(l.name); continue; }
      if (await differs(f)) changed = true;
      links.push({ file: f.id, path: f.path, rev: f.rev, sha: f.sha, linkId: l.id, mode: l.mode, m: l.m, look: l.look });
    }
    const r = await saveMilestone(p.vault, { name, date, open: { file: rec.id, path: rec.path, rev: rec.rev, sha: rec.sha }, links, left });
    if (!r.ok) { status(t('ms.err.' + r.code), true); return null; }
    R.name = '';
    await refresh();
    status(t('ms.saved', { name: r.item.name }) + (left.length ? ' ' + t('ms.left', { files: left.join(', ') }) : '') + (changed ? ' ' + t('ms.notcheckedin') : ''));
    return r.item;
  }
  async function open(item) {
    const p = project(), v = viewing();
    const vault = p?.vault || v?.vault;
    if (!vault) { status(t('rev.need'), true); return; }
    const host = await readRevision(vault.fs, item.open.file, item.open.sha);
    if (!host) { status(t('rev.err.read', { rev: item.open.rev }), true); return; }
    const parts = [], missing = [];
    for (const l of item.links) {
      const b = await readRevision(vault.fs, l.file, l.sha);
      if (b) parts.push({ l, b }); else missing.push(baseName(l.path));
    }
    const stem = baseName(item.open.path).replace(/\.ifc$/i, ''), tag = item.name.replace(/[\\/:*?"<>|]/g, '-');
    const before = ST.modelTag;
    await ctx.open(new File([host], stem + ' (' + tag + ').ifc'), null);   // i18n-ignore: a file name
    if (ST.modelTag === before || !ST.editor) return;   // the person kept the model that was open
    ST.milestone = { tag: ST.modelTag, vault, hostId: item.open.file, id: item.id, name: item.name, date: item.date, rev: item.open.rev, links: item.links.map((l) => ({ name: baseName(l.path), rev: l.rev })), left: item.left };
    ST.editor.lock = t('ms.readonly', { name: item.name });
    clearGhost(); R.hist = null;
    for (const { l, b } of parts) await ST.linksUi?.showFixed({ id: l.linkId, name: baseName(l.path), location: baseName(l.path), mode: l.mode, m: l.m, look: l.look }, new File([b], baseName(l.path)));
    if (sec) sec.open = true;
    await refresh();
    const left = [...item.left, ...missing];
    status(t('ms.opened', { name: item.name, rev: item.open.rev }) + (left.length ? ' ' + t('ms.left', { files: left.join(', ') }) : ''));
  }

  // ---- the section
  const btn = (label, data, onClick, cls = 'btn-line') => el('button', { type: 'button', className: cls + ' btn-sm-cc', ...data, onClick }, label);
  function historyView(p) {
    const h = R.hist && p && R.hist.tag === p.entry.tag ? R.hist : null;
    if (!h && R.ghost >= 0) clearGhost();
    const kids = [el('div', { className: 'bc-find-row' }, btn(t('rev.hist.button'), { 'data-rev-history': '' }, () => guard(history)),
      h ? btn(t('rev.hist.close'), { 'data-rev-history-close': '' }, () => { R.hist = null; clearGhost(); render(); }) : null)];
    if (h) {
      kids.push(el('p', { className: 'bc-muted' }, t('rev.hist.of', { name: h.name })),
        el('ul', { className: 'bc-cmp-sum', 'data-rev-entries': '' }, ...h.entries.map((e, i) => el('li', { 'data-rev-entry': e.label ?? '' },
          el('div', { className: 'bc-check-head' }, el('span', {}, e.label ?? t('rev.hist.open'), e.meta ? el('span', { className: 'bc-muted' }, ' ' + e.meta) : null)),
          el('div', { className: 'bc-cmp-what' }, e.kind === 'changed' ? e.what : t('rev.hist.' + e.kind)),
          e.shape?.length ? btn(t(R.ghost === i ? 'rev.ghost.hide' : 'rev.ghost.show'), { 'data-rev-ghost': String(i), 'aria-pressed': String(R.ghost === i) }, () => { if (R.ghost === i) clearGhost(); else showGhost(i); render(); }) : null))),
        h.dropped ? el('p', { className: 'bc-muted' }, t('rev.hist.dropped', { n: h.dropped })) : null);
    }
    return kids.filter(Boolean);
  }
  function milestonesView(p, v) {
    const kids = [el('h3', { className: 'bc-h' }, t('ms.title'))];
    if (p) {
      const name = el('input', { type: 'text', className: 'bc-input field-cc', maxLength: 120, value: R.name, 'data-ms-name': '' });
      const date = el('input', { type: 'date', className: 'bc-input field-cc', value: R.date, 'data-ms-date': '' });
      name.addEventListener('input', () => { R.name = name.value; });
      date.addEventListener('change', () => { R.date = date.value; });
      kids.push(el('div', { className: 'bc-clash' }, el('label', {}, t('ms.name'), name), el('label', {}, t('ms.date'), date)),
        el('div', { className: 'bc-find-row' }, btn(t('ms.save'), { 'data-ms-save': '' }, () => guard(() => save(R.name, R.date)), 'btn-plot')));
    }
    if (R.msError) kids.push(el('p', { className: 'bc-muted', role: 'alert' }, R.msError));
    else if (!R.milestones.length) kids.push(el('p', { className: 'bc-muted' }, t('ms.none')));
    else {
      kids.push(el('ul', { className: 'bc-cmp-sum', 'data-ms-list': '' }, ...[...R.milestones].reverse().map((m) => el('li', { 'data-ms': m.name },
        el('div', { className: 'bc-check-head' }, el('span', {}, m.name), el('span', { className: 'n' }, m.date)),
        el('div', { className: 'bc-cmp-what' }, [baseName(m.open.path) + ' ' + m.open.rev, ...m.links.map((l) => baseName(l.path) + ' ' + l.rev)].join(', ')),   // i18n-ignore: file names and revisions
        m.left.length ? el('div', { className: 'bc-cmp-what' }, t('ms.left', { files: m.left.join(', ') })) : null,
        btn(t('ms.open'), { 'data-ms-open': m.name, 'aria-current': v?.id === m.id ? 'true' : null }, () => guard(() => open(m)))))));
    }
    return kids;
  }
  function render() {
    const p = project(), v = viewing();
    if (!p && R.hist) { R.hist = null; clearGhost(); }
    if (!box || !sec?.open) return;
    if (v) { box.replaceChildren(el('p', { className: 'bc-note', role: 'status', 'data-ms-view': v.name }, t('ms.view', { name: v.name, date: v.date, rev: v.rev })), ...milestonesView(null, v)); return; }
    if (!p) { box.replaceChildren(el('p', { className: 'bc-muted', 'data-rev-need': '' }, t('rev.need'))); return; }
    box.replaceChildren(el('p', { className: 'bc-muted' }, t('rev.intro', { file: baseName(p.ref.path), n: list().length })), ...historyView(p), ...milestonesView(p, null));
  }

  sec?.addEventListener('toggle', () => { if (sec.open) refresh(); });
  // The Documents panel is a dialog: when it closes, a file may have been opened, checked in or another folder chosen.
  document.addEventListener('close', (e) => { if (e.target?.matches?.('[data-vault-panel]') || e.target?.querySelector?.('[data-vault-panel]')) refresh(); }, true);
  window.bimcraftRevisions = { list: () => list().map((r) => r.rev), history: () => history(), save: (n, d) => save(n, d || today()), milestones: () => R.milestones, viewing: () => viewing()?.name || null, refresh, ghost: () => ST.viewer?.overlays?.get(GHOST)?.userData.counts.faces || 0 };   // for tests

  return { render, refresh, available, list, loadSide, liveSide, entry, viewing, pickKeys, set onChange(fn) { R.onChange = fn; } };
}
