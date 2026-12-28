/* SPDX-License-Identifier: Apache-2.0 */
/**
 * gif-write.js — frames of RGBA bytes to a looping GIF (MW.158), written from the published GIF89a format. No DOM.
 *
 *   gifBytes(frames, { w, h, delayMs, loop = 0 }) → Uint8Array            the whole file at once
 *   gifPalette(frames) → [[r, g, b], …]                                   one palette (at most 256) for all the frames
 *   gifEncoder({ w, h, palette, delayMs, loop = 0 }) → { add(rgba), finish() → Uint8Array }   a frame at a time
 *   gifDelays(n, delayMs) → hundredths of a second for each of n frames
 *
 * A frame is w × h × 4 bytes, top row first; alpha is ignored unless asked for. One palette serves the whole file, so a color
 * does not change from frame to frame. No dithering. loop 0 = for ever.
 * MW.1363 (all optional, nothing changes without them): gifPalette(frames, { transparent: true }) leaves the see-through
 * pixels (alpha under 128) out and takes at most 255 colors; gifEncoder({ …, transparent: true }) writes those pixels as one
 * extra see-through index and clears each frame before the next; add(rgba, delayMs) gives a frame its own time; loop null
 * writes no loop block (the file plays once).
 */

const MAX_COLORS = 256;
const SAMPLE = 400000;   // pixels looked at to choose the palette when there are more than 256 colors

/** Delays in 1/100 s that add up to the real duration (66.7 ms a frame → 7, 6, 7 …), not a rounded rate. */
export function gifDelays(n, delayMs) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(Math.min(65535, Math.max(0, Math.round(((i + 1) * delayMs) / 10) - Math.round((i * delayMs) / 10))));
  return out;
}

export function gifPalette(frames, { transparent = false } = {}) {
  if (!transparent) return exactColors(frames, MAX_COLORS) || medianCut(frames, MAX_COLORS);
  const solid = frames.map((f) => {
    const keep = new Uint8ClampedArray(f.length);
    let n = 0;
    for (let i = 0; i < f.length; i += 4) if (f[i + 3] >= 128) { keep[n] = f[i]; keep[n + 1] = f[i + 1]; keep[n + 2] = f[i + 2]; n += 4; }
    return keep.subarray(0, n);
  });
  const p = exactColors(solid, MAX_COLORS - 1) || medianCut(solid, MAX_COLORS - 1);
  return p.length ? p : [[0, 0, 0]];
}

/** The frames' own colors, when there are no more than `max` of them; else null. */
function exactColors(frames, max) {
  const seen = new Set();
  let last = -1;
  for (const f of frames) {
    for (let i = 0; i < f.length; i += 4) {
      const c = (f[i] << 16) | (f[i + 1] << 8) | f[i + 2];
      if (c === last) continue;
      last = c;
      if (!seen.has(c)) { if (seen.size === max) return null; seen.add(c); }
    }
  }
  return [...seen].map((c) => [c >> 16, (c >> 8) & 255, c & 255]);
}

/** Median cut over a sample taken evenly from every frame. */
function medianCut(frames, max) {
  let total = 0;
  for (const f of frames) total += f.length / 4;
  const step = Math.max(1, Math.floor(total / SAMPLE)) | 1;   // odd, so it does not walk one column of an even width
  const n = new Float64Array(32768), sr = new Float64Array(32768), sg = new Float64Array(32768), sb = new Float64Array(32768);
  let at = 0;
  for (const f of frames) {
    const px = f.length / 4;
    for (; at < px; at += step) {
      const i = at * 4, r = f[i], g = f[i + 1], b = f[i + 2], k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      n[k]++; sr[k] += r; sg[k] += g; sb[k] += b;
    }
    at -= px;
  }
  const cells = [];
  for (let k = 0; k < 32768; k++) if (n[k]) cells.push({ c: [sr[k] / n[k], sg[k] / n[k], sb[k] / n[k]], n: n[k] });

  // a box of cells with its widest channel; the next to split is the one with the most pixels times spread
  const box = (list) => {
    const lo = [255, 255, 255], hi = [0, 0, 0];
    let count = 0;
    for (const e of list) { count += e.n; for (let j = 0; j < 3; j++) { if (e.c[j] < lo[j]) lo[j] = e.c[j]; if (e.c[j] > hi[j]) hi[j] = e.c[j]; } }
    let axis = 0;
    for (let j = 1; j < 3; j++) if (hi[j] - lo[j] > hi[axis] - lo[axis]) axis = j;
    return { list, count, axis, score: list.length > 1 ? (hi[axis] - lo[axis]) * Math.sqrt(count) : -1 };
  };
  const boxes = [box(cells)];
  while (boxes.length < max) {
    let pick = -1, best = 0;
    for (let i = 0; i < boxes.length; i++) if (boxes[i].score > best) { best = boxes[i].score; pick = i; }
    if (pick < 0) break;
    const b = boxes[pick], a = b.axis;
    b.list.sort((x, y) => x.c[a] - y.c[a]);
    let sum = 0, cut = 0;
    while (cut < b.list.length - 1) { sum += b.list[cut].n; cut++; if (sum * 2 >= b.count) break; }
    boxes[pick] = box(b.list.slice(0, cut));
    boxes.push(box(b.list.slice(cut)));
  }
  return boxes.map((b) => {
    const s = [0, 0, 0];
    for (const e of b.list) for (let j = 0; j < 3; j++) s[j] += e.c[j] * e.n;
    return s.map((v) => Math.round(v / b.count));
  });
}

/** RGB → the nearest palette index. Palette colors themselves map to themselves; others are cached by their 15-bit color. */
function mapper(palette) {
  const own = new Map(palette.map((c, i) => [(c[0] << 16) | (c[1] << 8) | c[2], i]));
  const cache = new Int16Array(32768).fill(-1);
  const nearest = (r, g, b) => {
    let best = 0, d = Infinity;
    for (let i = 0; i < palette.length; i++) {
      const p = palette[i], e = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2;
      if (e < d) { d = e; best = i; }
    }
    return best;
  };
  return (rgba, out) => {
    let last = -1, index = 0;
    for (let i = 0, j = 0; j < out.length; i += 4, j++) {
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2], c = (r << 16) | (g << 8) | b;
      if (c !== last) {
        last = c;
        const exact = own.get(c);
        if (exact !== undefined) index = exact;
        else {
          const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
          if (cache[k] < 0) cache[k] = nearest((r & 248) | 4, (g & 248) | 4, (b & 248) | 4);   // the cell's middle, so the order of pixels does not matter
          index = cache[k];
        }
      }
      out[j] = index;
    }
    return out;
  };
}

/** Variable-width LZW of palette indexes, as GIF wants it: the code size byte, sub-blocks of at most 255 bytes, a 0. */
function lzw(pixels, minSize, push) {
  const clear = 1 << minSize, end = clear + 1;
  const SLOTS = 8191, keys = new Int32Array(SLOTS), codes = new Int16Array(SLOTS);
  let next = end + 1, size = minSize + 1, bits = 0, held = 0, block = new Uint8Array(256), len = 0;
  const flush = () => { if (!len) return; block[0] = len; push(block.slice(0, len + 1)); len = 0; };
  const byte = (v) => { block[++len] = v; if (len === 255) flush(); };
  const emit = (code) => {
    bits |= code << held; held += size;
    while (held >= 8) { byte(bits & 255); bits >>>= 8; held -= 8; }
  };
  const reset = () => { keys.fill(0); next = end + 1; size = minSize + 1; };
  push(Uint8Array.of(minSize));
  reset();
  emit(clear);
  let prefix = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const k = pixels[i], key = ((prefix << 8) | k) + 1;   // + 1: 0 means an empty slot
    let slot = key % SLOTS;
    while (keys[slot] && keys[slot] !== key) slot = slot + 1 === SLOTS ? 0 : slot + 1;
    if (keys[slot]) { prefix = codes[slot]; continue; }
    emit(prefix);
    if (next < 4096) {
      keys[slot] = key; codes[slot] = next;
      // the reader builds each entry one code later than we do, so the width grows after the entry numbered 2^size
      if (next === 1 << size && size < 12) size++;
      next++;
    } else { emit(clear); reset(); }
    prefix = k;
  }
  emit(prefix);
  if (next === 1 << size && size < 12) size++;   // the reader adds one more entry on that last code
  emit(end);
  if (held > 0) byte(bits & 255);
  flush();
  push(Uint8Array.of(0));
}

const word = (v) => [v & 255, (v >> 8) & 255];

export function gifEncoder({ w, h, palette, delayMs, loop = 0, transparent = false }) {
  if (!(w >= 1 && h >= 1 && w <= 65535 && h <= 65535)) throw new Error('gif-size');
  if (!palette?.length || palette.length > MAX_COLORS - (transparent ? 1 : 0)) throw new Error('gif-palette');
  const clearIndex = palette.length;   // the see-through entry comes after the colors
  let depth = 1;
  while ((1 << depth) < palette.length + (transparent ? 1 : 0)) depth++;
  const parts = [];
  const push = (b) => parts.push(b instanceof Uint8Array ? b : Uint8Array.from(b));
  const table = new Uint8Array(3 * (1 << depth));
  palette.forEach((c, i) => table.set(c, i * 3));
  push([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, ...word(w), ...word(h), 0x80 | 0x70 | (depth - 1), 0, 0]);   // "GIF89a", screen
  push(table);
  if (loop !== null) push([0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, ...word(loop), 0]);
  const map = mapper(palette), indexes = new Uint8Array(w * h);
  let n = 0, ms = 0;
  return {
    add(rgba, ownMs) {
      if (rgba.length !== w * h * 4) throw new Error('gif-frame');
      let delay;
      if (ownMs === undefined) delay = Math.round(((n + 1) * delayMs) / 10) - Math.round((n * delayMs) / 10);
      else { delay = Math.round((ms + ownMs) / 10) - Math.round(ms / 10); ms += ownMs; }
      n++;
      const flags = transparent ? 0x09 : 0x04;   // see-through: clear before the next frame; else keep the frame until the next
      push([0x21, 0xf9, 4, flags, ...word(Math.min(65535, Math.max(0, delay))), transparent ? clearIndex : 0, 0]);
      push([0x2c, 0, 0, 0, 0, ...word(w), ...word(h), 0]);
      map(rgba, indexes);
      if (transparent) for (let j = 0; j < indexes.length; j++) if (rgba[j * 4 + 3] < 128) indexes[j] = clearIndex;
      lzw(indexes, Math.max(2, depth), push);
    },
    finish() {
      push([0x3b]);
      let size = 0;
      for (const p of parts) size += p.length;
      const out = new Uint8Array(size);
      let at = 0;
      for (const p of parts) { out.set(p, at); at += p.length; }
      return out;
    },
  };
}

export function gifBytes(frames, { w, h, delayMs, loop = 0 }) {
  if (!frames.length) throw new Error('gif-frame');
  const enc = gifEncoder({ w, h, palette: gifPalette(frames), delayMs, loop });
  for (const f of frames) enc.add(f);
  return enc.finish();
}
