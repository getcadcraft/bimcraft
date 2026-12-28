/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — the shot list and the drawing of the person's own words; the panel's words are in the language file (pres.*). */
/**
 * presentation.js — a presentation video (MW.1333): a list of shots made from the saved views, the recorded walks and title
 * cards, and the words drawn into each frame. No DOM (drawWords takes a canvas 2D context), so Node tests it.
 * Kept with the views in the IFC (views-bim.js, the row `Presentation`).
 *
 *   shot = { kind: 'view', view, secs, caption }     a saved view held still
 *        | { kind: 'move', view, secs, caption }     the eased camera move to a saved view, from where the last picture ended
 *        | { kind: 'walk', walk, caption }           a recorded walk, at its own length
 *        | { kind: 'title', head, text, secs, bg }   a title card; bg = 'dark' | 'light' | 'next' (the next picture, dimmed)
 *   presentation = { shots, subtitles: bool, sound: { name, volume 0…100, fade: bool } | null }
 *
 *   cleanPresentation(raw) → presentation (untrusted input) | null when there is nothing to keep
 *   encodePresentation(p) → string | ''      decodePresentation(s) → presentation | null
 *   planShots(p, { views, walks }) → { items: [{ shot, index, start, secs, view?, walk?, from?, next? }], length, missing: [index] }
 *   itemAt(plan, t) → { item, local } | null          frameCount(length, fps)
 *   wrapText(measure, text, maxWidth, maxLines, lang) → lines
 *   drawWords(ctx2d, w, h, { caption, cue, title: { head, text, bg }, font, lang, rtl })
 */
export const MAX_SHOTS = 100;
export const MIN_SECS = 0.5;
export const MAX_SECS = 600;
export const HOLD_SECS = 3;
export const MOVE_SECS = 4;
export const TITLE_SECS = 3;
export const BACKGROUNDS = ['dark', 'light', 'next'];

const clean = (s, n = 200) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const cleanSecs = (x, fallback) => {
  const v = Number(x);
  return Number.isFinite(v) && v > 0 ? Math.round(Math.min(MAX_SECS, Math.max(MIN_SECS, v)) * 100) / 100 : fallback;
};

export function cleanShot(s) {
  if (!s || typeof s !== 'object') return null;
  if (s.kind === 'view' || s.kind === 'move') {
    const view = clean(s.view, 80);
    return view ? { kind: s.kind, view, secs: cleanSecs(s.secs, s.kind === 'view' ? HOLD_SECS : MOVE_SECS), caption: clean(s.caption) } : null;
  }
  if (s.kind === 'walk') {
    const walk = clean(s.walk, 80);
    return walk ? { kind: 'walk', walk, caption: clean(s.caption) } : null;
  }
  if (s.kind === 'title') return { kind: 'title', head: clean(s.head), text: clean(s.text), secs: cleanSecs(s.secs, TITLE_SECS), bg: BACKGROUNDS.includes(s.bg) ? s.bg : 'dark' };
  return null;
}

export function cleanSound(s) {
  if (!s || typeof s !== 'object') return null;
  const vol = Number(s.volume);
  return { name: clean(s.name, 120), volume: Number.isFinite(vol) ? Math.round(Math.min(100, Math.max(0, vol))) : 80, fade: s.fade !== false };
}

export function cleanPresentation(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const shots = (Array.isArray(raw.shots) ? raw.shots : []).slice(0, MAX_SHOTS).map(cleanShot).filter(Boolean);
  const sound = cleanSound(raw.sound), subtitles = raw.subtitles === true;
  return shots.length || sound || subtitles ? { shots, subtitles, sound } : null;
}
export function encodePresentation(p) { const c = cleanPresentation(p); return c ? JSON.stringify(c) : ''; }
export function decodePresentation(s) {
  if (typeof s !== 'string' || s.length > 200000) return null;
  try { return cleanPresentation(JSON.parse(s)); } catch (e) { return null; }
}

export function planShots(p, { views = [], walks = [] } = {}) {
  const items = [], missing = [];
  let start = 0, last = null;   // last: where the last picture ended, {view} or {walk}
  (p?.shots || []).forEach((shot, index) => {
    const it = { shot, index, start };
    if (shot.kind === 'view' || shot.kind === 'move') {
      it.view = views.find((v) => v.name === shot.view);
      if (!it.view) { missing.push(index); return; }
      it.secs = shot.secs;
      if (shot.kind === 'move') it.from = last || { view: it.view };
      last = { view: it.view };
    } else if (shot.kind === 'walk') {
      it.walk = walks.find((w) => w.name === shot.walk);
      if (!it.walk || !(it.walk.pts?.length >= 2)) { missing.push(index); return; }
      it.secs = it.walk.pts[it.walk.pts.length - 1].t;
      if (!(it.secs > 0)) { missing.push(index); return; }
      last = { walk: it.walk };
    } else it.secs = shot.secs;
    items.push(it);
    start += it.secs;
  });
  // a title card over "the next picture" shows the first frame of the next shot that is not a card (the last one before it when none follows)
  for (let i = 0; i < items.length; i++) {
    if (items[i].shot.kind !== 'title') continue;
    const pictured = (x) => x.shot.kind !== 'title';
    items[i].next = items.slice(i + 1).find(pictured) || items.slice(0, i).reverse().find(pictured) || null;
  }
  return { items, length: start, missing };
}

export function itemAt(plan, t) {
  const l = plan.items;
  if (!l.length) return null;
  const at = Math.max(0, t) + 1e-7;   // a frame exactly on a cut belongs to the shot that starts there
  let item = l[l.length - 1];
  for (const it of l) if (at < it.start + it.secs) { item = it; break; }
  return { item, local: Math.min(item.secs, Math.max(0, t - item.start)) };
}
export const frameCount = (length, fps) => Math.max(1, Math.round(length * fps) + 1);   // the same count the video dialog makes

// ---- words in the picture ----
function pieces(text, lang) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) return [...new Intl.Segmenter(lang || undefined, { granularity: 'word' }).segment(text)].map((s) => s.segment);
  return text.split(/(\s+)/);
}
/** Break into at most maxLines lines no wider than maxWidth; what does not fit ends in "…". Works without spaces (Intl.Segmenter). */
export function wrapText(measure, text, maxWidth, maxLines = 2, lang = '') {
  const s = clean(text, 400);
  if (!s) return [];
  const lines = [];
  let line = '';
  const push = () => { if (line.trim()) lines.push(line.trim()); line = ''; };
  // punctuation stays with the word before it
  const parts = [];
  for (const p of pieces(s, lang)) { if (parts.length && /^[.,;:!?)\]»”’。、，！？：；]+$/.test(p)) parts[parts.length - 1] += p; else parts.push(p); }
  for (let part of parts) {
    if (measure((line + part).trim()) <= maxWidth) { line += part; continue; }
    push();
    while (measure(part.trim()) > maxWidth && part.length > 1) {   // one very long word: cut it
      const chars = Array.from(part);
      let n = chars.length - 1;
      while (n > 1 && measure(chars.slice(0, n).join('')) > maxWidth) n--;
      lines.push(chars.slice(0, n).join(''));
      part = chars.slice(n).join('');
    }
    line = part.trimStart();
  }
  push();
  if (lines.length > maxLines) {
    let cut = Array.from(lines[maxLines - 1]);
    while (cut.length && measure(cut.join('') + '…') > maxWidth) cut.pop();
    lines.length = maxLines;
    lines[maxLines - 1] = cut.join('').trimEnd() + '…';
  }
  return lines;
}

/** Draw a frame's words over what is already on the canvas. */
export function drawWords(g, w, h, { caption = '', cue = '', title = null, font = 'system-ui, sans-serif', lang = '', rtl = false } = {}) {
  g.save();
  g.direction = rtl ? 'rtl' : 'ltr';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const set = (px, weight) => { g.font = `${weight} ${px}px ${font}`; };
  const measure = (s) => g.measureText(s).width;
  if (title) {
    if (title.bg === 'next') { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, w, h); } else { g.fillStyle = title.bg === 'light' ? '#f2f0ea' : '#14181e'; g.fillRect(0, 0, w, h); }
    g.fillStyle = title.bg === 'light' ? '#1b1f26' : '#ffffff';
    const big = Math.max(18, Math.round(h / 11)), small = Math.max(12, Math.round(h / 22));
    set(big, 700);
    const head = wrapText(measure, title.head, w * 0.86, 2, lang);
    set(small, 400);
    const text = wrapText(measure, title.text, w * 0.86, 2, lang);
    const total = head.length * big * 1.2 + (head.length && text.length ? small : 0) + text.length * small * 1.35;
    let y = (h - total) / 2;
    set(big, 700);
    for (const l of head) { g.fillText(l, w / 2, y + big * 0.6); y += big * 1.2; }
    if (head.length && text.length) y += small;
    set(small, 400);
    for (const l of text) { g.fillText(l, w / 2, y + small * 0.675); y += small * 1.35; }
  }
  // the caption at the bottom; narration (subtitles) above it, or at the bottom when there is no caption
  const px = Math.max(12, Math.round(h / 22)), lh = px * 1.35;
  let bottom = h - Math.round(h * 0.04);
  for (const [str, weight] of [[caption, 600], [cue, 400]]) {
    if (!str) continue;
    set(px, weight);
    const lines = wrapText(measure, str, w * 0.86, 2, lang);
    if (!lines.length) continue;
    const bw = Math.min(w, Math.max(...lines.map(measure)) + px * 1.2), bh = lines.length * lh + px * 0.4;
    g.fillStyle = 'rgba(10,12,16,.72)';
    g.fillRect((w - bw) / 2, bottom - bh, bw, bh);
    g.fillStyle = '#ffffff';
    lines.forEach((l, i) => g.fillText(l, w / 2, bottom - bh + px * 0.2 + lh * (i + 0.5)));
    bottom -= bh + px * 0.3;
  }
  g.restore();
}
