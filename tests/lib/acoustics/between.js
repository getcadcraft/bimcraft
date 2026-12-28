/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — numbers and keys; the host's panel shows the language files' words. */
/**
 * between.js — how much speech carries from one room into the next through the wall between them. DOM-free; lib/acoustics is canonical
 * (tools/acoustics/sync.mjs). The direct path only: flanking (sound going round the wall), leaks and ducts are NOT estimated.
 * Six octave bands 125 … 4000 Hz, as acoustics.js; a value that is not known is null and is never filled in.
 *
 *   octaveFromThirds(R16)          third-octave R (100 … 3150 Hz) → six octave values: the mean transmission of the thirds in each octave;
 *                                  4000 Hz comes from 3150 Hz alone (the only third of that octave among the sixteen). The one conversion.
 *   compositeR(parts)              [{ area, R: [6] | number }] → [6]: area-weighted on the transmission τ = 10^(−R/10); an open hole has R 0
 *   levelDifference({ R, S, A })   per band D = R + 10 lg(A / S): S the shared area m², A the listening room's absorption area m² (per band)
 *   speechLevels(D, voice)         the voice's level in the listening room → { bands: [6], dBA } (dBA null when a band is missing)
 *   audibility(level, background)  'hardly' | 'not' | 'part' | 'clear' by the margin of the level over the background (dB)
 *
 * The voice: the male speech spectrum of IEC 60268-16 (octave levels relative to the A-weighted total: +2.9, +2.9, −0.8, −6.8, −12.8, −18.8 dB
 * for 125 … 4000 Hz; 8 kHz, −24.8, adds nothing that matters here), at the A-weighted levels 1 m in front of a talker for "normal" (60 dB(A))
 * and "raised" (66 dB(A)) vocal effort as ISO 9921 grades them. That level is taken as the level in the talking room.
 * The margins are a rule of thumb for these plain words, not a standard's rating.
 */
export const OCTAVES = [125, 250, 500, 1000, 2000, 4000];
export const SPEECH_SPECTRUM = [2.9, 2.9, -0.8, -6.8, -12.8, -18.8];
export const VOICE_DBA = { normal: 60, raised: 66 };
export const A_WEIGHT = [-16.1, -8.6, -3.2, 0, 1.2, 1.0];
/** dB over the background level: below HARDLY the voice is hardly heard; below PART heard, not understood; below CLEAR understood in part. */
export const MARGIN_HARDLY = -15, MARGIN_PART = -5, MARGIN_CLEAR = 5;
export const DOOR_R = 20;   // a plain internal door, a default the person changes

const ok = (v) => typeof v === 'number' && Number.isFinite(v);
const tau = (r) => Math.pow(10, -r / 10);

export function octaveFromThirds(R16) {
  if (!Array.isArray(R16) || R16.length !== 16 || !R16.every((v) => ok(v))) return null;
  return [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14], [15]].map((ix) => -10 * Math.log10(ix.reduce((s, i) => s + tau(R16[i]), 0) / ix.length));
}

export function compositeR(parts) {
  const list = (parts || []).filter((p) => ok(p.area) && p.area > 0);
  const total = list.reduce((s, p) => s + p.area, 0);
  return OCTAVES.map((_, i) => {
    if (!total) return null;
    let t = 0;
    for (const p of list) { const r = typeof p.R === 'number' ? p.R : p.R?.[i]; if (!ok(r)) return null; t += p.area * tau(r); }
    return -10 * Math.log10(t / total);
  });
}

export function levelDifference({ R, S, A }) {
  return OCTAVES.map((_, i) => (ok(R?.[i]) && ok(A?.[i]) && A[i] > 0 && S > 0 ? R[i] + 10 * Math.log10(A[i] / S) : null));
}

export function speechLevels(D, voice = 'normal') {
  const src = VOICE_DBA[voice];
  const bands = OCTAVES.map((_, i) => (ok(D?.[i]) && ok(src) ? src + SPEECH_SPECTRUM[i] - D[i] : null));
  const dBA = bands.every(ok) ? 10 * Math.log10(bands.reduce((s, l, i) => s + Math.pow(10, (l + A_WEIGHT[i]) / 10), 0)) : null;
  return { bands, dBA };
}

export function audibility(level, background) {
  if (!ok(level) || !ok(background)) return null;
  const m = level - background;
  return m < MARGIN_HARDLY ? 'hardly' : m < MARGIN_PART ? 'not' : m < MARGIN_CLEAR ? 'part' : 'clear';
}
