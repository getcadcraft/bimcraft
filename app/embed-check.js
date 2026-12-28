/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: a tool for the person who writes a host page, not shown in the app */
/**
 * embed-check.js: does a page's frame follow the written contract? (MW.1673) One script, no imports: it reads embed-contract.json beside itself,
 * makes a frame of its own at the address you give, sends every message of the contract and reports pass or fail for each.
 *
 *   var check = CadCraftEmbedCheck.run({ box: element, src: 'https://YOUR-BIMCRAFT/lab/bimcraft?embed=edit&src=...', report: function (rows) {...} });
 *   check.done.then(function (rows) {...});   // rows: { type, from, result: 'pass' | 'fail' | 'waiting', note }
 *   check.seen(message)                        // hand it a `changed` or `save` your own frame sent (or pass them as `seen: [...]`)
 *
 * `changed` and `save` only come when a person changes something: move an element in the check frame and press Save there.
 */
(function () {
  'use strict';
  var self = document.currentScript && document.currentScript.src;
  var CONTRACT = self ? self.replace(/embed-check\.js(\?.*)?$/, 'embed-contract.json$1') : 'embed-contract.json';
  var OK_TYPE = { string: function (v) { return typeof v === 'string'; }, number: function (v) { return typeof v === 'number'; }, boolean: function (v) { return typeof v === 'boolean'; }, array: Array.isArray, 'array of strings': function (v) { return Array.isArray(v) && v.every(function (x) { return typeof x === 'string'; }); }, ArrayBuffer: function (v) { return v instanceof ArrayBuffer; } };

  function run(o) {
    var rows = [], byKey = {}, waiting = [], seenTypes = {}, contract = null, n = 0, frame = null, origin = new URL(o.src, location.href).origin;
    function row(from, type) { return byKey[from + ':' + type]; }
    function report() { if (o.report) o.report(rows.slice()); }
    function mark(from, type, result, note) { var r = row(from, type); if (!r || r.result === 'fail') return; r.result = result; r.note = note || ''; report(); }
    // is this message from the frame as the contract writes it?
    function frameMessage(m) {
      var spec = contract.messages.filter(function (x) { return x.from === 'frame' && x.type === m.type; })[0];
      if (!spec) return;
      var bad = spec.fields.filter(function (f) { return m[f.name] === undefined ? f.needed : !(OK_TYPE[f.type] || function () { return true; })(m[f.name]); }).map(function (f) { return f.name; });
      mark('frame', m.type, bad.length ? 'fail' : 'pass', bad.length ? 'missing or wrong: ' + bad.join(', ') : '');
    }
    function onMessage(ev) {
      if (!frame || ev.source !== frame.contentWindow || ev.origin !== origin) return;
      var m = ev.data;
      if (!m || typeof m !== 'object' || m.cadcraft !== contract.mark || typeof m.type !== 'string') return;
      seenTypes[m.type] = m;
      frameMessage(m);
      if (m.type === 'save') post({ type: 'saved', id: null, n: m.n, ok: true });
      waiting = waiting.filter(function (w) { if (!w.match(m)) return true; clearTimeout(w.timer); w.resolve(m); return false; });
    }
    function wait(match, ms) { return new Promise(function (resolve, reject) { var w = { match: match, resolve: resolve }; w.timer = setTimeout(function () { waiting.splice(waiting.indexOf(w), 1); reject(new Error('no answer')); }, ms || contract.timeoutMs); waiting.push(w); }); }
    function post(m, transfer) { var full = { cadcraft: contract.mark, v: contract.version }; for (var k in m) full[k] = m[k]; frame.contentWindow.postMessage(full, origin, transfer || []); }
    function ask(type, fields, ms, transfer) {
      var id = 'check' + (++n), m = { type: type, id: id }, p = wait(function (a) { return a.id === id; }, ms);
      for (var k in fields) m[k] = fields[k];
      post(m, transfer);
      return p;
    }
    /** One row: send, and pass when the answer is of the type wanted (`code` = an error of that code is what is wanted). */
    function step(type, fields, want, code, ms, transfer) {
      return ask(type, fields, ms, transfer).then(function (a) {
        var good = a.type === want && (!code || a.code === code);
        mark('page', type, good ? 'pass' : 'fail', good ? (code ? 'answered with error ' + code + ', as written' : 'answered ' + a.type) : 'answered ' + a.type + (a.code ? ' ' + a.code + ': ' + a.message : ''));
        return a;
      }, function (e) { mark('page', type, 'fail', e.message); return null; });
    }
    function hello() {
      var tries = 0, t = setInterval(function () { if (seenTypes.ready || tries++ > 120) clearInterval(t); else post({ type: 'hello', id: null }); }, 500);
      return wait(function (m) { return m.type === 'ready'; }, 90000).then(function (m) { mark('page', 'hello', 'pass', 'answered ready'); return m; }, function (e) { mark('page', 'hello', 'fail', e.message); throw e; });
    }

    var done = fetch(CONTRACT, { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (c) {
      contract = c;
      c.messages.forEach(function (x) { var r = { type: x.type, from: x.from, result: 'waiting', note: '' }; rows.push(r); byKey[x.from + ':' + x.type] = r; });
      (o.seen || []).forEach(frameMessage);   // what the page's own frame already sent (a changed, a save)
      report();
      window.addEventListener('message', onMessage);
      frame = document.createElement('iframe');
      frame.title = 'Contract check';
      frame.style.cssText = 'width:100%;height:100%;border:0;display:block';
      var opened = wait(function (m) { return m.type === 'opened'; }, 120000).catch(function () { return null; });   // the model named in the address
      frame.src = o.src;
      o.box.textContent = '';
      o.box.appendChild(frame);
      var model, pick = [], camera;
      return hello().then(function () { return opened; })
        .then(function () { return step('get', {}, 'got'); })
        .then(function (a) {
          model = a && a.bytes;
          // an element id to try select, hide and isolate with: a wall, door or slab of the model's own IFC text
          var found = model ? /=\s*IFC(?:WALL|WALLSTANDARDCASE|DOOR|SLAB|WINDOW)\s*\(\s*'([0-9A-Za-z_$]{22})'/.exec(new TextDecoder().decode(model)) : null;
          pick = found ? [found[1]] : [];
          if (!model) { mark('page', 'open', 'fail', 'no bytes to open again'); return null; } return step('open', { bytes: model, name: 'check.ifc' }, 'ack', '', 120000, [model]); })
        .then(function () { return step('fit', {}, 'ack'); })
        .then(function () { return step('levels', {}, 'levels'); })
        .then(function () { return step('views', {}, 'views'); })
        .then(function (a) {
          var v = a && a.views && a.views[0];
          if (v) return step('view', { view: v.id }, 'ack');
          mark('frame', 'view', 'pass', 'this model has no saved view');
          return step('view', { view: 'no such view' }, 'error', 'bad');
        })
        .then(function () { return step('camera', {}, 'camera'); })
        .then(function (a) { camera = a; return step('setCamera', camera ? { eye: camera.eye, target: camera.target, up: camera.up, fov: camera.fov } : {}, 'ack'); })
        .then(function () { return step('select', { ids: pick }, 'ack'); })
        .then(function () { return step('hide', { ids: pick }, 'ack'); })
        .then(function () { return step('isolate', { ids: pick }, 'ack'); })
        .then(function () { return step('showAll', {}, 'ack'); })
        .then(function () { return step('mode', { to: 'view' }, 'ack'); })
        .then(function () { return step('mode', { to: 'edit' }, 'ack'); })
        .then(function () { return step('saved', { n: 999999 }, 'error', 'bad'); })
        .then(function () { return ask('no-such-message', {}).then(function (a) { if (a.code !== 'unknown') mark('frame', 'error', 'fail', 'an unknown type was not refused'); }, function () { mark('frame', 'error', 'fail', 'no answer'); }); })
        .then(function () {
          rows.forEach(function (r) { if (r.result === 'waiting' && r.from === 'frame' && (r.type === 'changed' || r.type === 'save')) r.note = 'change something in the check frame and press Save there'; });
          report();
          return rows.slice();
        });
    }).catch(function (e) { rows.forEach(function (r) { if (r.result === 'waiting') { r.result = 'fail'; r.note = e.message; } }); report(); return rows.slice(); });

    return { done: done, rows: function () { return rows.slice(); }, seen: function (m) { if (contract && m) frameMessage(m); }, destroy: function () { window.removeEventListener('message', onMessage); if (frame && frame.parentNode) frame.parentNode.removeChild(frame); } };
  }
  window.CadCraftEmbedCheck = { run: run };
})();
