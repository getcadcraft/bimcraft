/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1333: the presentation video. Run: node bin/test-bimcraft.mjs --presentation
 * The shot list (order, lengths, frames, which caption or card at frame n), its row in CadCraft_Views (saved, reopened, kept by
 * an edit that does not speak of it), and the WebM and MP4 writers with a sound track, read back. Without sound the writers'
 * bytes are the ones they wrote before. The picture, the sound and the panel: browser-mw1333-presentation.mjs. */
import path from 'node:path';
import crypto from 'node:crypto';

export async function presentationMode({ APP, WebIFC, IfcModel, quiet }) {
  let good = 0, bad = 0;
  const ok = (c, m, d = '') => { if (c) good++; else { bad++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
  const P = await import(path.join(APP, 'presentation.js'));
  const V = await import(path.join(APP, 'views-bim.js'));
  const W = await import(path.join(APP, 'render/webm.js'));
  const M = await import(path.join(APP, 'render/mp4.js'));
  const S = await import(path.join(APP, 'render/video.js'));

  console.log('== The shot list');
  const cam = (name, x) => ({ name, pos: [x, 0, 1.6], dir: [0, 1, 0], fov: 50 });
  const walk = { name: 'Walk 1', pts: [{ t: 0, pos: [0, 0, 1.6], dir: [0, 1, 0] }, { t: 5.5, pos: [0, 4, 1.6], dir: [0, 1, 0] }] };
  const views = [cam('One', 0), cam('Two', 5)];
  const shots = [{ kind: 'title', head: 'Garden house', text: 'Design stage', secs: 2, bg: 'next' }, { kind: 'view', view: 'One', secs: 3, caption: 'Entrance' },
    { kind: 'move', view: 'Two', secs: 4 }, { kind: 'walk', walk: 'Walk 1' }, { kind: 'title', head: 'Thank you', secs: 2 }];
  const pres = P.cleanPresentation({ shots, subtitles: true, sound: { name: 'song.wav', volume: 250, fade: true } });
  ok(pres.shots.length === 5 && pres.sound.volume === 100 && pres.subtitles, 'five shots; loudness kept inside 0…100');
  const plan = P.planShots(pres, { views, walks: [walk] });
  ok(plan.items.map((i) => i.start).join() === '0,2,5,9,14.5' && plan.length === 16.5 && !plan.missing.length, 'each shot starts where the one before ends', plan.items.map((i) => i.start).join());
  ok(P.frameCount(plan.length, 30) === 496, 'frames = length × rate + 1, as the video dialog counts');
  const at = (n) => P.itemAt(plan, n / 30);
  ok(at(0).item.index === 0 && at(59).item.index === 0 && at(60).item.index === 1 && at(149).item.index === 1 && at(150).item.index === 2 && at(270).item.index === 3 && at(434).item.index === 3 && at(435).item.index === 4 && at(495).item.index === 4, 'the shot at frame n');
  ok(at(61).item.shot.caption === 'Entrance' && at(0).item.shot.head === 'Garden house' && at(495).item.shot.head === 'Thank you', 'the caption or card at frame n');
  ok(plan.items[2].from.view.name === 'One' && plan.items[0].next.index === 1 && plan.items[4].next.index === 3, 'a move starts where the picture was; a card over the next picture uses the next shot, else the one before');
  const gone = P.planShots(pres, { views: [views[1]], walks: [] });
  ok(gone.missing.join() === '1,3' && gone.items.length === 3, 'shots whose view or walk is gone are named and left out', gone.missing.join());
  ok(P.cleanPresentation({ shots: [{ kind: 'x' }, { kind: 'view' }] }) === null && P.decodePresentation('{nonsense') === null, 'junk is nothing');
  ok(P.cleanShot({ kind: 'view', view: 'a', secs: -1 }).secs === 3 && P.cleanShot({ kind: 'move', view: 'a', secs: 1e9 }).secs === P.MAX_SECS, 'lengths kept sensible');

  console.log('== Words in the picture');
  const measure = (s) => Array.from(s).length * 10;
  ok(P.wrapText(measure, 'Entrance', 500).join('|') === 'Entrance', 'a short caption is one line');
  const two = P.wrapText(measure, 'The entrance hall with the new stair and a long bench under the window', 300, 2);
  ok(two.length === 2 && two[1].endsWith('…') && two.every((l) => measure(l) <= 300), 'two lines at most, the rest is "…"', two.join('|'));
  const cjk = P.wrapText(measure, '入口大厅和新的楼梯以及窗下的长凳入口大厅和新的楼梯', 100, 2, 'zh');
  ok(cjk.length === 2 && cjk.every((l) => measure(l) <= 100), 'a language written without spaces wraps too', cjk.join('|'));
  const calls = [];
  const g = new Proxy({ measureText: (s) => ({ width: measure(s) }) }, { get: (o, k) => (k in o ? o[k] : (...a) => calls.push([k, ...a])), set: () => true });
  P.drawWords(g, 1280, 720, { caption: 'Entrance', cue: 'Hello' });
  ok(calls.filter((c) => c[0] === 'fillText').map((c) => c[1]).join() === 'Entrance,Hello' && calls.filter((c) => c[0] === 'fillText')[0][3] > 600, 'the caption at the bottom, the narration above it');

  console.log('== Kept with the views in the model');
  const N = await import(path.join(APP, 'new-model.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const src = N.newBuilding({ name: 'Show', levels: N.stackLevels(1, 3000, (i) => 'Level ' + (i + 1)), fileName: 'x.ifc', now: new Date('2026-12-11T12:00:00Z') });
  const open = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return new IfcEditor(WebIFC, eng); };
  const ed = await open(new TextEncoder().encode(src));
  const read = (e) => V.readViews(e.api, e.mid);
  ed.modelChange(V.writeViewsOp({ views, walks: [walk] }), { label: 'v', keepLock: true });
  ok(read(ed).presentation === undefined, 'no shot list, no key');
  ed.modelChange(V.writeViewsOp({ views, walks: [walk], presentation: pres }), { label: 'p', keepLock: true });
  ok(JSON.stringify(read(ed).presentation) === JSON.stringify(pres), 'the shot list comes back');
  ed.modelChange(V.writeViewsOp({ views, walks: [walk] }), { label: 'v2', keepLock: true });
  ok(read(ed).presentation?.shots.length === 5, 'a change to the views alone keeps it');
  ok(read(await open(ed.save())).presentation?.shots[0].head === 'Garden house', 'saved as IFC and opened again');
  ed.modelChange(V.writeViewsOp({ views, walks: [walk], presentation: { ...pres, shots: pres.shots.slice(1) } }), { label: 'rm', keepLock: true });
  ok(read(ed).presentation.shots.length === 4, 'a shot removed');
  ed.undo();
  ok(read(ed).presentation.shots.length === 5, 'undo brings it back');
  ed.modelChange(V.writeViewsOp({ views, walks: [walk], presentation: null }), { label: 'none', keepLock: true });
  ok(read(ed).presentation === undefined, 'null removes it');

  console.log('== The writers: no sound, the same bytes as before');
  const fake = (n, s) => Uint8Array.from({ length: n }, (_, i) => (i * 37 + s) & 255);
  const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
  const webm = (audio) => { const w = new W.WebmWriter({ codec: 'V_VP9', width: 320, height: 240, fps: 30, app: 'BimCraft', audio }); for (let i = 0; i < 95; i++) w.add(fake(100 + i, i), (i * 1000) / 30, i % 60 === 0); return w; };
  const mp4 = (audio) => { const m = new M.Mp4Writer({ w: 320, h: 240, fps: 30, avcC: fake(30, 1), audio }); for (let i = 0; i < 95; i++) m.add(fake(100 + i, i), i % 60 === 0); return m; };
  ok(sha(webm(null).finish()).startsWith('4970b77fc19135f0') , 'WebM without sound');
  ok(sha(mp4(null).finish()).startsWith('4789fc6dc2becf00'), 'MP4 without sound');

  console.log('== WebM with a sound track');
  const secs = 95 / 30, samples = Math.round(secs * 48000), n = Math.ceil((samples + 312) / 960);
  const w = webm({ channels: 2, sampleRate: 48000, head: S.opusHead(2), preSkip: 312 });
  for (let i = 0; i < n; i++) w.addAudio(fake(40, i), i * 20, i === n - 1 ? ((n * 960 - 312 - samples) * 1e9) / 48000 : 0);
  const file = w.finish();
  const vint = (b, o, keep) => { let len = 1, m = 0x80; while (!(b[o] & m)) { len++; m >>= 1; } let v = keep ? b[o] : b[o] & (m - 1); for (let i = 1; i < len; i++) v = v * 256 + b[o + i]; return { v, len }; };
  const kids = (from, to) => { const out = []; let o = from; while (o < to) { const id = vint(file, o, true), size = vint(file, o + id.len), data = o + id.len + size.len; out.push({ id: id.v, data, end: data + size.v }); o = data + size.v; } return out; };
  const one = (list, id) => list.find((e) => e.id === id);
  const uint = (e) => { let v = 0; for (let i = e.data; i < e.end; i++) v = v * 256 + file[i]; return v; };
  const str = (e) => new TextDecoder().decode(file.subarray(e.data, e.end));
  const seg = kids(0, file.length)[1], top = kids(seg.data, seg.end);
  const tracks = kids(one(top, 0x1654ae6b).data, one(top, 0x1654ae6b).end).map((t) => kids(t.data, t.end));
  ok(tracks.length === 2 && str(one(tracks[0], 0x86)) === 'V_VP9' && str(one(tracks[1], 0x86)) === 'A_OPUS' && uint(one(tracks[1], 0x83)) === 2, 'two tracks: VP9 pictures and Opus sound');
  ok(str(one(tracks[1], 0x63a2)).startsWith('OpusHead') && uint(one(tracks[1], 0x56aa)) === 6500000, 'the Opus head as codec private, the lead-in as codec delay');
  const info = kids(one(top, 0x1549a966).data, one(top, 0x1549a966).end), dur = one(info, 0x4489);
  ok(Math.abs(new DataView(file.buffer, dur.data, 8).getFloat64(0) - secs * 1000) < 1e-6, 'the file is as long as the pictures');
  let video = 0, sound = 0, order = true, padding = 0;
  for (const c of top.filter((e) => e.id === 0x1f43b675)) {
    const list = kids(c.data, c.end), base = uint(one(list, 0xe7));
    let last = -1;
    for (const b of list) {
      let block = b.id === 0xa3 ? b : null;
      if (b.id === 0xa0) { const g = kids(b.data, b.end); block = one(g, 0xa1); padding = uint(one(g, 0x75a2)); }
      if (!block) continue;
      const tm = base + new DataView(file.buffer, block.data + 1, 2).getInt16(0);
      if (tm < last) order = false;
      last = tm;
      if (file[block.data] === 0x81) video++; else sound++;
    }
  }
  ok(video === 95 && sound === n && order, 'every picture and sound packet, in time order inside its cluster', [video, sound, n, order].join());
  ok(Math.abs(padding / 1e9 * 48000 - (n * 960 - 312 - samples)) < 0.01, 'the last packet is trimmed to the pictures');

  console.log('== MP4 with a sound track');
  for (const codec of ['Opus', 'mp4a']) {
    const m = mp4({ codec, channels: 2, sampleRate: 48000, config: Uint8Array.of(0x11, 0x90), preSkip: codec === 'Opus' ? 312 : 0 });
    m.audioSamples = samples;
    for (let i = 0; i < n; i++) m.addAudio(fake(40, i), 960);
    const f = m.finish(), dv = new DataView(f.buffer);
    const boxes = (from, to) => { const out = []; let o = from; while (o < to) { const size = dv.getUint32(o); out.push({ type: String.fromCharCode(...f.subarray(o + 4, o + 8)), data: o + 8, end: o + size }); o += size; } return out; };
    const path1 = (list, ...names) => names.reduce((b, nm) => boxes(b.data, b.end).find((x) => x.type === nm), list);
    const root = boxes(0, f.length), moov = root.find((b) => b.type === 'moov');
    const traks = boxes(moov.data, moov.end).filter((b) => b.type === 'trak');
    ok(traks.length === 2 && root.map((b) => b.type).join() === 'ftyp,moov,mdat', codec + ': two trak boxes, moov first');
    const stsd = path1(traks[1], 'mdia', 'minf', 'stbl', 'stsd');
    ok(String.fromCharCode(...f.subarray(stsd.data + 12, stsd.data + 16)) === codec, codec + ': the sound sample entry');
    const mvhd = boxes(moov.data, moov.end)[0], scale = dv.getUint32(mvhd.data + 12);
    ok(Math.abs(dv.getUint32(mvhd.data + 16) / scale - secs) < 0.002, codec + ': the movie is as long as the pictures');
    const elst = path1(traks[1], 'edts', 'elst');
    ok(Math.abs(dv.getUint32(elst.data + 8) / scale - secs) < 0.002 && dv.getUint32(elst.data + 12) === (codec === 'Opus' ? 312 : 0), codec + ': the edit list drops the lead-in and ends with the pictures');
    // every chunk offset points at its own samples
    let fine = true, chunksV = 0;
    for (const [t, len] of [[0, (i) => 100 + i], [1, () => 40]]) {
      const stbl = path1(traks[t], 'mdia', 'minf', 'stbl'), sub = (nm) => boxes(stbl.data, stbl.end).find((x) => x.type === nm);
      const stco = sub('stco'), stsc = sub('stsc'), count = dv.getUint32(stco.data + 4), runs = [];
      for (let i = 0; i < dv.getUint32(stsc.data + 4); i++) runs.push([dv.getUint32(stsc.data + 8 + i * 12), dv.getUint32(stsc.data + 12 + i * 12)]);
      let s = 0;
      for (let c = 0; c < count; c++) {
        let o = dv.getUint32(stco.data + 8 + c * 4);
        const per = runs.filter((r) => r[0] <= c + 1).pop()[1];
        for (let k = 0; k < per; k++) { if (f[o] !== (s & 255)) fine = false; o += len(s); s++; }
      }
      if (s !== (t ? n : 95)) fine = false;
      if (!t) chunksV = count;
    }
    ok(fine && chunksV === 4, codec + ': pictures and sound in chunks of a second, every offset right', String(chunksV));
  }
  const cut = S.fitSound([Float32Array.from({ length: 10 }, () => 1)], 6, 3)[0];
  ok(cut.length === 6 && cut[2] === 1 && cut[3] === 1 && cut[4] === 0.5 && cut[5] === 0, 'the sound cut to length with a fade to nothing', Array.from(cut).join());
  ok(S.fitSound([new Float32Array(2)], 5)[0].length === 5, 'a shorter sound is filled with silence');

  console.log(`presentation: ${good} passed, ${bad} failed`);
  return { good, bad };
}
