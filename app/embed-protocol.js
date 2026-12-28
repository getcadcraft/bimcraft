/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the protocol's answers, read by the person writing the outer page */
/**
 * embed-protocol.js: the messages between BimCraft in a frame and the web page around it (MW.1214). DOM-free: the frame side
 * (embed-mode.js) and the Node test load it as a module; embed-host.js (the one-tag script) carries a copy of the same table, kept equal
 * by the test. The envelope, the version, the error codes and the origin checks are those of the drawing app's frame, so one page can
 * speak to both (bin/test-embed-bim.mjs compares them); the message table is this app's own.
 *
 * Every message is { cadcraft: 'embed', v: 1 or 2, id, type, ... }. An answer carries the asker's id. Nothing is sent to '*'.
 */
export const NAME = 'cadcraft.embed';
export const MARK = 'embed';
/** 2 adds edit mode (MW.1673). A page speaking 1 is still served and is answered in 1. */
export const VERSION = 2;
export const VERSIONS = [1, 2];
/** The formats the frame hands over: IFC (the default) and ifcXML. */
export const SAVE_FORMATS = Object.freeze(['ifc', 'ifcxml']);
export const MODES = Object.freeze(['view', 'edit']);

/** Largest model taken from a page or an address, in bytes (one constant). */
export const MAX_BYTES = 150 * 1024 * 1024;
export const MAX_NAME = 255;
export const MAX_VIEW_NAME = 255;
/** Most ids one message may name, the longest id, and the most ids an event carries (the true count goes beside them). */
export const MAX_IDS = 5000;
export const MAX_ID_LEN = 64;
export const MAX_EVENT_IDS = 200;
export const MAX_LIST = 500;
export const MAX_COORD = 1e9;
export const REQUEST_TIMEOUT_MS = 30000;

/** Which messages a page may send, and in which frame modes the frame answers. 'download' = in view mode only when the address has download=1. */
export const PAGE_TO_FRAME = Object.freeze({
  hello: { modes: ['view', 'edit'] }, open: { modes: ['view', 'edit'] }, fit: { modes: ['view', 'edit'] }, levels: { modes: ['view', 'edit'] },
  views: { modes: ['view', 'edit'] }, view: { modes: ['view', 'edit'] }, camera: { modes: ['view', 'edit'] }, setCamera: { modes: ['view', 'edit'] },
  select: { modes: ['view', 'edit'] }, hide: { modes: ['view', 'edit'] }, isolate: { modes: ['view', 'edit'] }, showAll: { modes: ['view', 'edit'] },
  mode: { modes: ['view', 'edit'] }, get: { modes: ['view', 'edit'], download: true }, saved: { modes: ['edit'] },
});
export const FRAME_TO_PAGE = Object.freeze(['ready', 'opened', 'selection', 'view', 'error', 'ack', 'views', 'levels', 'camera', 'changed', 'save', 'got']);
export const ERROR_CODES = Object.freeze(['unknown', 'version', 'mode', 'refused', 'bad', 'fetch', 'toobig', 'format', 'timeout']);

export const isPageType = (type) => Object.prototype.hasOwnProperty.call(PAGE_TO_FRAME, type);

/** The origin of an address, or '' when it is not an http(s) one. */
export function originOf(url) {
  try { const u = new URL(String(url)); return u.protocol === 'http:' || u.protocol === 'https:' ? u.origin : ''; } catch { return ''; }
}

/** Is `origin` the frame's own or exactly one of `allowed`? A look-alike, 'null', '*' and an empty list never match. */
export function checkOrigin(origin, allowed, own = '') {
  if (typeof origin !== 'string' || !origin || origin === 'null' || origin === '*') return false;
  if (own && origin === own) return true;
  if (!Array.isArray(allowed)) return false;
  return allowed.some((a) => typeof a === 'string' && a !== '*' && a === origin);
}

/** The allowed list as the server wrote it: only exact http(s) origins, no '*', no paths. */
export function cleanOrigins(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter((o) => typeof o === 'string' && o !== '*' && originOf(o) === o))];
}

export const isEnvelope = (m) => !!m && typeof m === 'object' && m.cadcraft === MARK && typeof m.type === 'string';

export function make(type, fields = {}, id = null, v = VERSION) {
  const m = { cadcraft: MARK, v, id: id ?? null, type };
  for (const k of Object.keys(fields)) if (k !== 'cadcraft' && k !== 'v' && k !== 'type' && k !== 'id') m[k] = fields[k];
  return m;
}

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
const isBytes = (b) => b instanceof ArrayBuffer || ArrayBuffer.isView(b);
const byteLength = (b) => (b instanceof ArrayBuffer ? b.byteLength : b.byteLength);

/** An id list from a page: an array of short non-empty strings, capped. */
export const idsAllowed = (ids) => Array.isArray(ids) && ids.length <= MAX_IDS && ids.every((s) => typeof s === 'string' && s.length > 0 && s.length <= MAX_ID_LEN);
const vec = (p) => Array.isArray(p) && p.length === 3 && p.every((n) => isNum(n) && Math.abs(n) <= MAX_COORD);

/** Check one page-to-frame message. → { ok: true } or { ok: false, code, message }. A wrong version answers with the versions spoken. */
export function checkPageMessage(m, { mode = 'view', download = false } = {}) {
  if (!isEnvelope(m)) return { ok: false, code: 'bad', message: 'not a cadcraft message' };
  if (!VERSIONS.includes(m.v)) return { ok: false, code: 'version', message: 'versions spoken: ' + VERSIONS.join(', '), versions: VERSIONS.slice() };
  if (!isPageType(m.type)) return { ok: false, code: 'unknown', message: 'unknown type' };
  const rule = PAGE_TO_FRAME[m.type];
  if (!rule.modes.includes(mode)) return { ok: false, code: 'mode', message: m.type + ' is not available in ' + mode + ' mode' };
  if (rule.download && mode === 'view' && !download) return { ok: false, code: 'refused', message: 'this model is open to look at' };
  switch (m.type) {
    case 'open': {
      const hasUrl = typeof m.url === 'string' && !!m.url, hasBytes = m.bytes !== undefined && m.bytes !== null;
      if (hasUrl === hasBytes) return { ok: false, code: 'bad', message: 'open needs url or bytes' };
      if (hasBytes && !isBytes(m.bytes)) return { ok: false, code: 'bad', message: 'bytes must be an ArrayBuffer' };
      if (hasBytes && byteLength(m.bytes) > MAX_BYTES) return { ok: false, code: 'toobig', message: 'over ' + MAX_BYTES + ' bytes' };
      if (m.name !== undefined && (typeof m.name !== 'string' || m.name.length > MAX_NAME)) return { ok: false, code: 'bad', message: 'name' };
      if (m.saveFormat !== undefined && !SAVE_FORMATS.includes(m.saveFormat)) return { ok: false, code: 'bad', message: 'saveFormat is ' + SAVE_FORMATS.join(' or ') };
      break;
    }
    case 'view': if (typeof m.view !== 'string' || !m.view || m.view.length > MAX_VIEW_NAME) return { ok: false, code: 'bad', message: 'view needs the id of a saved view' }; break;
    case 'setCamera': if (!vec(m.eye) || !vec(m.target) || (m.up !== undefined && !vec(m.up)) || (m.fov !== undefined && !(isNum(m.fov) && m.fov > 1 && m.fov < 170))) return { ok: false, code: 'bad', message: 'setCamera needs eye and target, three numbers each' }; break;
    case 'select': case 'hide': case 'isolate': if (!idsAllowed(m.ids)) return { ok: false, code: 'bad', message: 'ids is a list of element ids (at most ' + MAX_IDS + ')' }; break;
    case 'mode': if (!MODES.includes(m.to)) return { ok: false, code: 'bad', message: 'to is view or edit' }; break;
    case 'get': if (m.format !== undefined && !SAVE_FORMATS.includes(m.format)) return { ok: false, code: 'bad', message: 'format is ' + SAVE_FORMATS.join(' or ') }; break;
    case 'saved': if (!Number.isInteger(m.n) || m.n < 1 || (m.ok !== undefined && typeof m.ok !== 'boolean')) return { ok: false, code: 'bad', message: 'saved needs the number n of the save' }; break;
    default: break;
  }
  return { ok: true };
}

/** A frame-to-page message must be one of ours; the page side checks this before it believes one. */
export function checkFrameMessage(m) {
  if (!isEnvelope(m)) return { ok: false, code: 'bad' };
  if (!VERSIONS.includes(m.v)) return { ok: false, code: 'version' };
  if (!FRAME_TO_PAGE.includes(m.type)) return { ok: false, code: 'unknown' };
  if ((m.type === 'save' || m.type === 'got') && !(m.bytes instanceof ArrayBuffer)) return { ok: false, code: 'bad' };
  return { ok: true };
}

/** Does a fetch address pass the same rule for `src` and `open { url }`? http and https only. */
export const urlAllowed = (u) => originOf(u) !== '';

/**
 * The contract as data (MW.1673): what `embed-contract.json` and the tables of the help topic are made from (tools/bimcraft-embed-contract.mjs).
 * A field: [name, type, needed, limit or meaning]. The Node test holds this to what checkPageMessage refuses.
 */
const ID_LIST = ['ids', 'array of strings', true, 'at most ' + MAX_IDS + ' element ids, each 1 to ' + MAX_ID_LEN + ' characters'];
const BYTES_OUT = ['bytes', 'ArrayBuffer', true, 'the file, transferred; at most ' + MAX_BYTES + ' bytes'];
const COORDS = 'three numbers, in metres in the model\'s own coordinates, Z up, each within ' + MAX_COORD;
export const CONTRACT = Object.freeze({
  page: {
    hello: { say: 'Asks the frame to say ready. Send it until you hear ready.', fields: [], answer: 'ready', errors: ['version'] },
    open: { say: 'Opens a model in place of the one in the frame. Give url or bytes, not both. The frame may first ask the person a question (a length unit, unsaved changes).', fields: [['url', 'string', false, 'an http or https address, fetched by the visitor\'s browser with no cookies'], ['bytes', 'ArrayBuffer', false, 'the file itself; at most ' + MAX_BYTES + ' bytes'], ['name', 'string', false, 'the file name, at most ' + MAX_NAME + ' characters'], ['saveFormat', 'string', false, 'what Save hands over: ' + SAVE_FORMATS.join(' or ') + ' (ifc by default)']], answer: 'ack (name, elements, levels, views), and an opened message', errors: ['bad', 'toobig', 'fetch', 'format', 'refused', 'version'] },
    fit: { say: 'Shows the whole model.', fields: [], answer: 'ack', errors: ['bad'] },
    levels: { say: 'Asks for the levels.', fields: [], answer: 'levels', errors: ['bad'] },
    views: { say: 'Asks for the saved views.', fields: [], answer: 'views', errors: ['bad'] },
    view: { say: 'Goes to a saved view.', fields: [['view', 'string', true, 'the id of a saved view, at most ' + MAX_VIEW_NAME + ' characters']], answer: 'ack, and a view message', errors: ['bad'] },
    camera: { say: 'Asks where the camera is.', fields: [], answer: 'camera', errors: ['bad'] },
    setCamera: { say: 'Moves the camera.', fields: [['eye', 'array', true, COORDS], ['target', 'array', true, COORDS], ['up', 'array', false, COORDS], ['fov', 'number', false, 'degrees, over 1 and under 170']], answer: 'ack', errors: ['bad'] },
    select: { say: 'Selects elements.', fields: [ID_LIST], answer: 'ack (count)', errors: ['bad'] },
    hide: { say: 'Hides elements.', fields: [ID_LIST], answer: 'ack (count)', errors: ['bad'] },
    isolate: { say: 'Shows only these elements.', fields: [ID_LIST], answer: 'ack (count)', errors: ['bad'] },
    showAll: { say: 'Shows everything again.', fields: [], answer: 'ack', errors: ['bad'] },
    mode: { say: 'Switches between looking and editing without loading the model again. Only a frame whose address allows editing can be switched to edit.', fields: [['to', 'string', true, 'view or edit']], answer: 'ack (mode)', errors: ['bad', 'refused'] },
    get: { say: 'Asks for the model as it is now, without a Save. While looking it needs download=1 in the address.', fields: [['format', 'string', false, SAVE_FORMATS.join(' or ') + ' (ifc by default)']], answer: 'got', errors: ['bad', 'refused', 'toobig'] },
    saved: { say: 'Your answer to save: you have the file. Without it, within ' + (REQUEST_TIMEOUT_MS / 1000) + ' seconds, the frame says the page did not take the file and the model stays unsaved.', fields: [['n', 'number', true, 'the n of the save you are answering'], ['ok', 'boolean', false, 'false to refuse the file (true by default)']], answer: 'nothing (error if no such save is waiting)', errors: ['bad', 'mode'] },
  },
  frame: {
    ready: { say: 'The frame is listening. Sent when the frame may speak to your page, and in answer to hello.', fields: [['mode', 'string', true, 'view or edit'], ['canEdit', 'boolean', true, 'may the mode be switched to edit'], ['app', 'string', true, 'bimcraft'], ['version', 'string', true, 'the app version'], ['protocol', 'string', true, NAME], ['versions', 'array', true, 'the protocol versions spoken: ' + VERSIONS.join(', ')]] },
    opened: { say: 'A model is on screen.', fields: [['name', 'string', true, ''], ['elements', 'number', true, ''], ['levels', 'array', true, '{ id, name, on }'], ['views', 'array', true, '{ id, name }']] },
    selection: { say: 'What the person picked.', fields: [['ids', 'array of strings', true, 'at most ' + MAX_EVENT_IDS], ['count', 'number', true, 'the true count'], ['class', 'string', true, ''], ['name', 'string', true, '']] },
    view: { say: 'The frame went to a saved view.', fields: [['view', 'string', true, ''], ['name', 'string', true, '']] },
    error: { say: 'Something was refused.', fields: [['code', 'string', true, ERROR_CODES.join(', ')], ['message', 'string', true, 'for the person who writes the page'], ['of', 'string', false, 'the type that was refused'], ['versions', 'array', false, 'with code version']] },
    ack: { say: 'Done.', fields: [['of', 'string', true, 'the type answered']] },
    views: { say: 'The saved views.', fields: [['views', 'array', true, '{ id, name }, at most ' + MAX_LIST]] },
    levels: { say: 'The levels.', fields: [['levels', 'array', true, '{ id, name, on }, at most ' + MAX_LIST]] },
    camera: { say: 'The camera.', fields: [['eye', 'array', true, 'three numbers'], ['target', 'array', true, 'three numbers'], ['up', 'array', true, 'three numbers'], ['fov', 'number', true, 'degrees'], ['units', 'string', true, 'm'], ['upAxis', 'string', true, 'z']] },
    changed: { say: 'Editing only: the model has, or no longer has, changes your page has not taken.', fields: [['dirty', 'boolean', true, '']] },
    save: { say: 'Editing only: the person saved (or made a file in the frame). Keep the bytes and answer saved.', fields: [['n', 'number', true, 'the number of this save'], ['name', 'string', true, 'the file name'], ['format', 'string', true, SAVE_FORMATS.join(' or ') + ', or another file\'s ending (an export: csv, pdf, ...)'], ['size', 'number', true, 'bytes'], BYTES_OUT] },
    got: { say: 'The answer to get.', fields: [['format', 'string', true, SAVE_FORMATS.join(' or ')], ['name', 'string', true, ''], ['size', 'number', true, 'bytes'], BYTES_OUT] },
  },
});

/** The contract as the plain object the JSON file holds: every message with its direction, the modes it is allowed in, fields, answer and errors. */
export function contract() {
  const fields = (list) => list.map(([name, type, needed, limit]) => ({ name, type, needed, ...(limit ? { limit } : {}) }));
  return {
    protocol: NAME, mark: MARK, version: VERSION, versions: VERSIONS, envelope: { cadcraft: MARK, v: 'the version', id: 'a string or number you choose, or null; the answer carries it', type: 'the message name' },
    maxBytes: MAX_BYTES, timeoutMs: REQUEST_TIMEOUT_MS, errorCodes: [...ERROR_CODES],
    messages: [
      ...Object.keys(PAGE_TO_FRAME).map((type) => ({ type, from: 'page', modes: PAGE_TO_FRAME[type].modes, say: CONTRACT.page[type].say, fields: fields(CONTRACT.page[type].fields), answer: CONTRACT.page[type].answer, errors: CONTRACT.page[type].errors })),
      ...FRAME_TO_PAGE.map((type) => ({ type, from: 'frame', modes: type === 'changed' || type === 'save' ? ['edit'] : ['view', 'edit'], say: CONTRACT.frame[type].say, fields: fields(CONTRACT.frame[type].fields) })),
    ],
  };
}
