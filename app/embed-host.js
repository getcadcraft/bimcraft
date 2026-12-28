/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: errors read by the person writing the outer page, not shown in the app */
/**
 * embed-host.js: one script tag puts a building model (BimCraft, to look at or to edit) into a web page (MW.1214, MW.1673). No imports, no packages.
 *
 *   <div id="model"></div>
 *   <script src="https://YOUR-BIMCRAFT/assets/apps/bimcraft/0.17/embed-host.js" data-bimcraft-embed
 *           data-src="https://your.site/house.ifc" data-target="#model"></script>
 *
 * Or by hand: var h = BimCraftEmbed.mount(document.querySelector('#model'), { src: '...', view: 'Entrance' }); h.ready.then(...)
 * A frame the page wrote as one tag: var h = BimCraftEmbed.attach(document.querySelector('iframe')).
 *
 * To edit: var h = BimCraftEmbed.edit(box, { src: '...' }); h.onSave(function (file) { keep(file.bytes, file.name); });   (return false to refuse)
 * h.getModel().then(...) asks for the model without a Save; h.setMode('view' | 'edit') switches; h.on('changed', function (m) { m.dirty }).
 *
 * Messages go to the frame's window with its own origin named (never '*'); answers are believed only from that origin and that window.
 * This file carries the protocol of embed-protocol.js (the Node test keeps the two equal).
 */
(function () {
  'use strict';
  var PROTOCOL = 2;
  var VERSIONS = [1, 2];
  var NAME = 'cadcraft.embed';
  var REQUEST_TIMEOUT_MS = 30000;
  var OPEN_WAIT_MS = 600000;   // opening may ask the person a question in the frame
  var MAX_BYTES = 150 * 1024 * 1024;
  var PAGE_TYPES = ['hello', 'open', 'fit', 'levels', 'views', 'view', 'camera', 'setCamera', 'select', 'hide', 'isolate', 'showAll', 'mode', 'get', 'saved'];
  var FRAME_TYPES = ['ready', 'opened', 'selection', 'view', 'error', 'ack', 'views', 'levels', 'camera', 'changed', 'save', 'got'];
  var ALLOW = 'fullscreen';

  function originOf(u) { try { var a = new URL(String(u), location.href); return a.protocol === 'http:' || a.protocol === 'https:' ? a.origin : ''; } catch (e) { return ''; } }
  var nextId = 1;

  function mount(target, options) {
    options = options || {};
    var own = options.frame || null;   // attach(): a frame the page wrote as one tag
    var appUrl = String(own ? new URL(own.getAttribute('src'), location.href).href : (options.appUrl || (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/\/assets\/apps\/bimcraft\/[^/]*\/embed-host\.js.*$/, '/lab/bimcraft') : '')));
    var appOrigin = originOf(appUrl);
    if (!appOrigin) throw new Error('BimCraftEmbed: the app address (appUrl) is missing or is not an http(s) address');
    var frame = own;
    if (!frame) {
      var url = new URL(appUrl, location.href);
      url.searchParams.set('embed', options.edit ? 'edit' : 'view');
      if (options.allowEdit && !options.edit) url.searchParams.set('allow', 'edit');
      if (options.download) url.searchParams.set('download', '1');
      if (options.drop) url.searchParams.set('drop', '1');
      if (options.src) url.searchParams.set('src', String(options.src));
      if (options.view) url.searchParams.set('view', String(options.view));
      if (options.name) url.searchParams.set('name', String(options.name));
      frame = document.createElement('iframe');
      frame.src = url.href;
      frame.setAttribute('allow', ALLOW);
      frame.setAttribute('title', options.title || 'BimCraft model');
      frame.style.width = '100%'; frame.style.height = '100%'; frame.style.border = '0';
      frame.setAttribute('width', '100%'); frame.setAttribute('height', '100%');
    }
    var handlers = {};
    var pending = {};
    var gone = false;
    var readyDone = false, resolveReady, rejectReady;
    var ready = new Promise(function (res, rej) { resolveReady = res; rejectReady = rej; });
    ready.catch(function () {});

    function emit(type, m) { var l = handlers[type]; if (!l) return; for (var i = 0; i < l.length; i++) { try { l[i](m); } catch (e) { if (window.console) console.error(e); } } }
    function onMessage(ev) {
      if (gone || ev.origin !== appOrigin || ev.source !== frame.contentWindow) return;   // only this app, only this frame
      var m = ev.data;
      if (!m || typeof m !== 'object' || m.cadcraft !== 'embed' || VERSIONS.indexOf(m.v) < 0 || typeof m.type !== 'string') return;
      if (m.type === 'ready' && !readyDone) { readyDone = true; resolveReady(m); }
      var p = m.id != null ? pending[m.id] : null;
      if (p) { delete pending[m.id]; clearTimeout(p.timer); if (m.type === 'error') p.reject(Object.assign(new Error(m.message || m.code), { code: m.code })); else p.resolve(m); }
      if (m.type === 'save') takeSave(m);
      if (m.type === 'error' && !p) emit('error', m);
      else emit(m.type, m);
    }
    var saver = null;
    // the frame waits for `saved`: yes unless the page's onSave says false (or throws, or there is no onSave)
    function takeSave(m) {
      var say = function (ok) { post({ cadcraft: 'embed', v: PROTOCOL, id: null, type: 'saved', n: m.n, ok: ok }); };
      if (!saver) return say(false);
      var r;
      try { r = saver({ name: m.name, format: m.format, bytes: m.bytes, size: m.size, n: m.n }); } catch (e) { if (window.console) console.error(e); return say(false); }
      if (r && typeof r.then === 'function') r.then(function (v) { say(v !== false); }, function () { say(false); });
      else say(r !== false);
    }
    window.addEventListener('message', onMessage);
    function post(m, transfer) { if (gone || !frame.contentWindow) return; frame.contentWindow.postMessage(m, appOrigin, transfer || []); }
    function request(type, fields, transfer, wait) {
      return ready.then(function () {
        return new Promise(function (resolve, reject) {
          var id = 'p' + (nextId++);
          var m = { cadcraft: 'embed', v: PROTOCOL, id: id, type: type };
          for (var k in fields) if (Object.prototype.hasOwnProperty.call(fields, k)) m[k] = fields[k];
          var timer = setTimeout(function () { delete pending[id]; reject(Object.assign(new Error('BimCraftEmbed: no answer to ' + type), { code: 'timeout' })); }, wait || REQUEST_TIMEOUT_MS);
          pending[id] = { resolve: resolve, reject: reject, timer: timer };
          post(m, transfer);
        });
      });
    }
    // the frame says `ready` by itself when it may; a hello (at load and a few times after) covers a page that was not listening yet
    var hellos = 0, helloTimer = 0;
    function hello() { if (readyDone || gone || hellos++ > 40) return; post({ cadcraft: 'embed', v: PROTOCOL, id: null, type: 'hello' }); helloTimer = setTimeout(hello, 500); }
    frame.addEventListener('load', function () { clearTimeout(helloTimer); hellos = 0; hello(); });
    if (!own) {
      var holder = typeof target === 'string' ? document.querySelector(target) : target;
      if (!holder) throw new Error('BimCraftEmbed: the target element was not found');
      holder.appendChild(frame);
    } else hello();

    var list = function (ids) { return Array.isArray(ids) ? ids.map(String) : [String(ids)]; };
    var api = {
      frame: frame,
      ready: ready,
      on: function (type, fn) { (handlers[type] || (handlers[type] = [])).push(fn); return api; },
      /** An address, or the bytes of a file the page holds (the buffer is handed over to the frame). */
      open: function (what, name) {
        if (what instanceof ArrayBuffer || (what && what.buffer instanceof ArrayBuffer)) { var b = what instanceof ArrayBuffer ? what : what.buffer; if (b.byteLength > MAX_BYTES) return Promise.reject(Object.assign(new Error('too big'), { code: 'toobig' })); return request('open', { bytes: b, name: name || 'model.ifc' }, [b], OPEN_WAIT_MS); }
        return request('open', { url: String(what), name: name }, [], OPEN_WAIT_MS);
      },
      fit: function () { return request('fit', {}); },
      levels: function () { return request('levels', {}).then(function (m) { return m.levels; }); },
      views: function () { return request('views', {}).then(function (m) { return m.views; }); },
      view: function (id) { return request('view', { view: String(id) }); },
      getCamera: function () { return request('camera', {}).then(function (m) { return { eye: m.eye, target: m.target, up: m.up, fov: m.fov, units: m.units, upAxis: m.upAxis }; }); },
      setCamera: function (c) { return request('setCamera', { eye: c.eye, target: c.target, up: c.up, fov: c.fov }); },
      select: function (ids) { return request('select', { ids: list(ids) }); },
      hide: function (ids) { return request('hide', { ids: list(ids) }); },
      isolate: function (ids) { return request('isolate', { ids: list(ids) }); },
      showAll: function () { return request('showAll', {}); },
      /** fn({ name, format, bytes, size, n }) on every Save (and every file the frame hands over). Return false (or a promise of false) to refuse it. */
      onSave: function (fn) { saver = fn; return api; },
      getModel: function (format) { return request('get', format ? { format: format } : {}).then(function (m) { return { name: m.name, format: m.format, bytes: m.bytes, size: m.size }; }); },
      setMode: function (to) { return request('mode', { to: to }).then(function (m) { return m.mode; }); },
      destroy: function () { gone = true; clearTimeout(helloTimer); window.removeEventListener('message', onMessage); for (var id in pending) { clearTimeout(pending[id].timer); pending[id].reject(Object.assign(new Error('destroyed'), { code: 'timeout' })); } pending = {}; if (frame.parentNode) frame.parentNode.removeChild(frame); }
    };
    return api;
  }

  function attach(frameElement) { return mount(null, { frame: frameElement }); }
  function edit(target, options) { var o = {}; for (var k in options || {}) o[k] = options[k]; o.edit = true; return mount(target, o); }
  var BimCraftEmbed = { mount: mount, attach: attach, edit: edit, protocol: PROTOCOL, name: NAME, pageTypes: PAGE_TYPES, frameTypes: FRAME_TYPES };
  window.BimCraftEmbed = BimCraftEmbed;

  // <script data-bimcraft-embed data-src data-name data-view data-target data-app-url>
  var tags = document.querySelectorAll('script[data-bimcraft-embed]');
  Array.prototype.forEach.call(tags, function (s) {
    var sel = s.getAttribute('data-target');
    var holder = sel ? document.querySelector(sel) : null;
    if (!holder) { holder = document.createElement('div'); holder.style.cssText = 'width:100%;height:480px'; s.parentNode.insertBefore(holder, s); }
    var appUrl = s.getAttribute('data-app-url') || (s.src || '').replace(/\/assets\/apps\/bimcraft\/[^/]*\/embed-host\.js.*$/, '/lab/bimcraft');
    var h = mount(holder, { edit: s.getAttribute('data-mode') === 'edit', src: s.getAttribute('data-src'), view: s.getAttribute('data-view'), name: s.getAttribute('data-name'), appUrl: appUrl });
    (BimCraftEmbed.mounted || (BimCraftEmbed.mounted = [])).push(h);
    s.dispatchEvent(new CustomEvent('bimcraft-embed', { detail: h }));
  });
})();
