/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-script.js — families built by a script (MW.968; DOM-free, no imports of the model: family-model.js reads it).
 *
 * The script is data in the family's recipe: { script: { lang: 'lua' | 'python', text, builds? } }. It declares its values and drag
 * handles in comment lines (-- in Lua, # in Python), read here without running anything:
 *
 *   -- input width = 900 in 600..1500
 *   -- input shelves = 3 in 0..20 integer          (kinds: length (default), angle, number, integer, yesno; lengths in mm)
 *   -- input style = "open" of open, closed        (a choice)        -- input finish = "" material        (a project material)
 *   -- handle width at (width, 0, height / 2) along x      (the place is expressions of the inputs; along: x | y | z)
 *   -- connector supply pipe chw_supply at (0, depth / 2, 150) toward -x size 20 in "Supply"   (a pipe or duct connection; in | out, in by default)
 *
 * Running it (family-script-run.js, in the scripting add-on's sealed worker) yields plain solids, booleans and sub-components,
 * the same as a family made by hand. A build is kept by its stamp (script + input values): in memory, and in the recipe's `builds`,
 * so a file opened without the add-on still draws every size it was built at.
 */
import { NAME_RE, RESERVED, parse } from './expr.js';

export const SCRIPT_LANGS = ['lua', 'python'];
export const MAX_SCRIPT = 20000;
export const MAX_BUILDS = 200;
export const MARK = '@@family ';   // the line the built script prints its result on
const KINDS = ['length', 'angle', 'number', 'integer', 'yesno'];
const NUM = '[-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][-+]?\\d+)?';
const CHOICE_RE = /^(?:--|#)\s*input\s+([A-Za-z_]\w*)\s*=\s*"([^"\\]{0,60})"\s*(?:of\s+(.+?)|(material))\s*$/;
const INPUT_RE = new RegExp('^(?:--|#)\\s*input\\s+([A-Za-z_]\\w*)\\s*=\\s*(' + NUM + '|true|false)(?:\\s+in\\s+(' + NUM + ')\\s*\\.\\.\\s*(' + NUM + '))?(?:\\s+([a-z]+))?\\s*$');
const HANDLE_RE = /^(?:--|#)\s*handle\s+([A-Za-z_]\w*)\s+at\s*\((.*)\)\s*along\s*\(?\s*([xyz]|1\s*,\s*0\s*,\s*0|0\s*,\s*1\s*,\s*0|0\s*,\s*0\s*,\s*1)\s*\)?\s*$/;
// connector <id> <pipe|duct> <system> at (<x>, <y>, <z>) toward <+x|-x|+y|-y|+z|-z> size <expr> [in|out] ["Name"]   (the tail is cut apart in code: no nested quantifiers)
const CONNECTOR_RE = /^(?:--|#)\s*connector\s+([a-z][a-z0-9_-]{0,23})\s+(pipe|duct)\s+([a-z][a-z0-9_-]{0,23})\s+at\s*\(([^()]*(?:\([^()]*\)[^()]*){0,6})\)\s*toward\s+([+-][xyz])\s+size\s+(.{1,400})$/;
const MAX_CONNECTORS = 24;
const LUA_WORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while',
  // Python's words
  'as', 'assert', 'async', 'await', 'class', 'continue', 'def', 'del', 'except', 'finally', 'from', 'global', 'import', 'is', 'lambda', 'nonlocal', 'pass', 'raise', 'try', 'with', 'yield', 'None', 'True', 'False', 'json', 'range', 'len',
  // the names the script's own tools use
  'box', 'extrude', 'revolve', 'sweep', 'loft', 'subtract', 'union', 'material', 'part', 'cc', 'print', 'math', 'table', 'string']);

/** Split "a, b, c" at the commas outside brackets. */
function splitTop(text) {
  const out = [];
  let depth = 0, from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') depth--;
    else if (text[i] === ',' && !depth) { out.push(text.slice(from, i).trim()); from = i + 1; }
  }
  out.push(text.slice(from).trim());
  return out;
}

/** → { ok, inputs: [{ key, kind, value, min?, max? }], handles: [{ input, at: [x, y, z], axis }] } | { ok: false, line, code, name } */
export function parseDeclared(text) {
  const inputs = [], handles = [], connectors = [], conLines = [];
  const lines = String(text ?? '').split(/\r?\n/);
  const bad = (i, code, name = '') => ({ ok: false, line: i + 1, code, name: String(name).slice(0, 40) });
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i].trim();
    if (/^(?:--|#)\s*input\b/.test(s)) {
      const c = s.match(CHOICE_RE);
      if (c) {
        const [, key, value, list, mat] = c;
        if (!NAME_RE.test(key) || RESERVED.has(key) || LUA_WORDS.has(key) || inputs.some((p) => p.key === key)) return bad(i, 'name', key);
        if (mat) inputs.push({ key, kind: 'material', value });
        else {
          const choices = list.split(',').map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/^"(.*)"$/, '$1').slice(0, 60));
          if (!choices.length || choices.length > 40) return bad(i, 'choices', key);
          inputs.push({ key, kind: 'text', value: choices.includes(value) ? value : choices[0], choices });
        }
        if (inputs.length > 40) return bad(i, 'toomany');
        continue;
      }
      const m = s.match(INPUT_RE);
      if (!m) return bad(i, 'input');
      const [, key, raw, lo, hi, kindWord] = m;
      const kind = kindWord || (raw === 'true' || raw === 'false' ? 'yesno' : 'length');
      if (!KINDS.includes(kind)) return bad(i, 'kind', kind);
      if (!NAME_RE.test(key) || RESERVED.has(key) || LUA_WORDS.has(key) || inputs.some((p) => p.key === key)) return bad(i, 'name', key);
      const p = { key, kind, value: raw === 'true' ? 1 : raw === 'false' ? 0 : Number(raw) };
      if (lo !== undefined) { p.min = Number(lo); p.max = Number(hi); if (!(p.min <= p.max)) return bad(i, 'range', key); }
      p.value = clampInput(p, p.value);
      inputs.push(p);
      if (inputs.length > 40) return bad(i, 'toomany');
    } else if (/^(?:--|#)\s*handle\b/.test(s)) {
      const m = s.match(HANDLE_RE);
      if (!m) return bad(i, 'handle');
      const at = splitTop(m[2]);
      if (at.length !== 3 || at.some((x) => !x || x.length > 300 || !parse(x).ok)) return bad(i, 'handle', m[1]);
      const axis = /^[xyz]$/.test(m[3]) ? m[3] : 'xyz'[m[3].replace(/\s/g, '').split(',').indexOf('1')];
      handles.push({ input: m[1], at, axis, line: i + 1 });
      if (handles.length > 20) return bad(i, 'toomany');
    } else if (/^(?:--|#)\s*connector\b/.test(s)) {
      const m = s.match(CONNECTOR_RE);
      if (!m) return bad(i, 'connector');
      let tail = m[6].trim(), name = '';
      const nm = tail.match(/\s*"([^"\\]{0,60})"\s*$/);
      if (nm) { name = nm[1].trim(); tail = tail.slice(0, nm.index).trim(); }
      let flow = 'in';
      const fm = tail.match(/\s+(in|out)$/);
      if (fm) { flow = fm[1]; tail = tail.slice(0, fm.index).trim(); }
      const at = splitTop(m[4]);
      if (at.length !== 3 || at.some((x) => !x || x.length > 300 || !parse(x).ok) || !tail || tail.length > 300 || !parse(tail).ok) return bad(i, 'connector', m[1]);
      if (connectors.some((c) => c.id === m[1])) return bad(i, 'name', m[1]);
      connectors.push({ id: m[1], domain: m[2], system: m[3], x: at[0], y: at[1], z: at[2], dir: m[5], size: tail, flow, ...(name ? { name } : {}) });
      conLines.push(i + 1);
      if (connectors.length > MAX_CONNECTORS) return bad(i, 'toomany');
    }
  }
  const numeric = inputs.filter((p) => p.kind !== 'text' && p.kind !== 'material').map((q) => q.key);
  for (const h of handles) {
    const p = inputs.find((x) => x.key === h.input);
    if (!p || p.kind === 'yesno' || !numeric.includes(p.key)) return bad(h.line - 1, 'handleinput', h.input);
    for (const x of h.at) if (!parse(x, numeric).ok) return bad(h.line - 1, 'handle', h.input);
  }
  for (let k = 0; k < connectors.length; k++) {
    const c = connectors[k];
    for (const x of [c.x, c.y, c.z, c.size]) if (!parse(x, numeric).ok) return bad(conLines[k] - 1, 'connector', c.id);
  }
  return { ok: true, inputs, handles, connectors };
}

/** A value held inside its declared range (whole for an integer). */
export function clampInput(p, v) {
  if (p.kind === 'material') return String(v ?? '');
  if (p.choices) return p.choices.includes(v) ? v : p.value;
  let x = Number(v);
  if (!Number.isFinite(x)) x = Number(p.value) || 0;
  if (p.kind === 'integer') x = Math.round(x);
  if (p.kind === 'yesno') return x ? 1 : 0;
  if (Number.isFinite(p.min)) x = Math.max(p.min, x);
  if (Number.isFinite(p.max)) x = Math.min(p.max, x);
  return x;
}

/** A short stamp of the script and its input values (to 0.001): what makes a build due again. */
export function stampOf(text, values) {
  const src = String(text) + '\u0000' + Object.keys(values || {}).sort().map((k) => k + '=' + (typeof values[k] === 'string' ? JSON.stringify(values[k]) : Math.round(Number(values[k]) * 1000) / 1000 + 0)).join(';');
  let a = 0xdeadbeef, b = 0x41c6ce57;   // two 32-bit mixes: 53 bits of stamp
  for (let i = 0; i < src.length; i++) { const c = src.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 's' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) + '-' + src.length.toString(36);
}

const MEMORY = new Map();
export function rememberBuild(stamp, built) { MEMORY.delete(stamp); MEMORY.set(stamp, built); while (MEMORY.size > 600) MEMORY.delete(MEMORY.keys().next().value); }
/** The build of a family's script at `stamp`: kept in the recipe, else made this session. */
export const cachedBuild = (fam, stamp) => (fam.script.builds && Object.prototype.hasOwnProperty.call(fam.script.builds, stamp) ? fam.script.builds[stamp] : MEMORY.get(stamp) || null);

/** What "Start from a script" puts in the box: a shelf unit with a loop and a width handle. */
export const STARTER_SCRIPT = `-- input width = 900 in 600..1500
-- input depth = 300 in 200..600
-- input shelves = 3 in 1..12 integer
-- handle width at (width, 0, 900) along x

local height, t = 1800, 18
material("wood")
box(0, 0, 0, t, depth, height)                      -- left side
box(width - t, 0, 0, width, depth, height)          -- right side
box(t, 0, 0, width - t, depth, t)                   -- bottom
box(t, 0, height - t, width - t, depth, height)     -- top
for i = 1, shelves do
  local z = i * (height - t) / (shelves + 1)
  box(t, 0, z, width - t, depth, z + t)
end
`;

// The Lua side of a family script: the solid tools, then each input as a global, then the script, then the result on one line.
const PRELUDE = String.raw`
local __F = { solids = {}, booleans = {}, parts = {} }
local __style, __n = 'solid', 0
local __print = print
local function __id(p) __n = __n + 1 if __n > 700 then error('too many solids', 3) end return p .. __n end
local function __num(v, what)
  if type(v) ~= 'number' or v ~= v or v > 1e7 or v < -1e7 then error(what .. ' must be a number', 3) end
  return v
end
local function __pts(list, dim, what, min)
  if type(list) ~= 'table' or #list < min then error(what .. ' needs at least ' .. min .. ' points', 3) end
  local out = {}
  for i, p in ipairs(list) do
    if type(p) ~= 'table' then error(what .. ': point ' .. i .. ' must be a table', 3) end
    local q = {}
    for k = 1, dim do q[k] = __num(p[k], what .. ' point ' .. i) end
    if dim == 2 and p[3] ~= nil then q[3] = __num(p[3], what .. ' bulge ' .. i) end
    out[i] = q
  end
  return out
end
-- a thin form: a thickness, or { t = 5, side = 'left' | 'right' | 'center', ends = 'square' | 'round' }; the outline is then an open line
local function __thin(v)
  if v == nil then return nil end
  if type(v) == 'number' then v = { t = v } end
  if type(v) ~= 'table' then error('thin is a thickness or { t = , side = , ends = }', 3) end
  local side, ends = v.side or 'left', v.ends or 'square'
  if side ~= 'left' and side ~= 'right' and side ~= 'center' then error('thin: the side is "left", "right" or "center"', 3) end
  if ends ~= 'square' and ends ~= 'round' then error('thin: the ends are "square" or "round"', 3) end
  return { t = __num(v.t, 'thin thickness'), side = side, ends = ends }
end
local function __add(s) s.id = __id('s') s.style = __style if __material then s.material = __material end __F.solids[#__F.solids + 1] = s return s.id end
function material(name)
  if type(name) ~= 'string' then error('material takes a name, like material("wood")', 2) end
  local styles = { frame = 1, leaf = 1, glass = 1, garage = 1, wood = 1, metal = 1, stone = 1, solid = 1, ceramic = 1 }
  if styles[name] then __style, __material = name, nil else __style, __material = 'solid', name end
end
function box(x0, y0, z0, x1, y1, z1)
  return __add{ op = 'box', x0 = __num(x0, 'box x0'), y0 = __num(y0, 'box y0'), z0 = __num(z0, 'box z0'), x1 = __num(x1, 'box x1'), y1 = __num(y1, 'box y1'), z1 = __num(z1, 'box z1') }
end
function extrude(plane, at, profile, depth, thin)
  if plane ~= 'xy' and plane ~= 'xz' and plane ~= 'yz' then error('extrude: the plane is "xy", "xz" or "yz"', 2) end
  local th = __thin(thin)
  return __add{ op = 'extrude', plane = plane, at = __num(at, 'extrude at'), profile = __pts(profile, 2, 'extrude profile', th and 2 or 3), depth = __num(depth, 'extrude depth'), thin = th }
end
function revolve(plane, at, profile, axis, angle, thin)
  if plane ~= 'xy' and plane ~= 'xz' and plane ~= 'yz' then error('revolve: the plane is "xy", "xz" or "yz"', 2) end
  if type(axis) ~= 'table' then error('revolve: the axis is { u0, v0, u1, v1 }', 2) end
  local th = __thin(thin)
  return __add{ op = 'revolve', thin = th, plane = plane, at = __num(at, 'revolve at'), profile = __pts(profile, 2, 'revolve profile', th and 2 or 3),
    axis = { __num(axis[1], 'axis'), __num(axis[2], 'axis'), __num(axis[3], 'axis'), __num(axis[4], 'axis') }, angle = __num(angle or 360, 'revolve angle') }
end
function sweep(path, radius, thin)
  if type(radius) == 'table' then   -- sweep(path, open line, thin): a thin sheet carried along the path
    return __add{ op = 'sweep', path = __pts(path, 3, 'sweep path', 2), profile = __pts(radius, 2, 'sweep line', 2), thin = __thin(thin) or error('sweep: a line needs a thickness', 2) }
  end
  return __add{ op = 'sweep', path = __pts(path, 3, 'sweep path', 2), radius = __num(radius, 'sweep radius') }
end
function loft(sections, path, smooth, thin)
  local th = __thin(thin)
  if type(sections) ~= 'table' then error('loft: the sections are { { at, profile }, ... }', 2) end
  local list = {}
  for i, c in ipairs(sections) do
    if type(c) ~= 'table' then error('loft: section ' .. i .. ' must be { at, profile }', 2) end
    list[i] = { at = __num(c[1], 'loft section ' .. i .. ' at'), profile = __pts(c[2], 2, 'loft section ' .. i, th and 2 or 3) }
    for _, q in ipairs(list[i].profile) do q[3] = nil end
  end
  return __add{ op = 'loft', sections = list, path = __pts(path, 3, 'loft guide', 2), smooth = smooth ~= false, thin = th }
end
local function __bool(op, a, b)
  if type(a) ~= 'string' or type(b) ~= 'string' then error('give two solids (what box, extrude ... returned)', 3) end
  local id = __id('b')
  __F.booleans[#__F.booleans + 1] = { id = id, op = op, a = a, b = b }
  return id
end
function subtract(a, b) return __bool('difference', a, b) end
function union(a, b) return __bool('union', a, b) end
function part(family, x, y, z, rot, values)
  if type(family) ~= 'string' then error('part takes a family key', 2) end
  local id = __id('p')
  local v = {}
  for k, x2 in pairs(values or {}) do v[tostring(k)] = __num(x2, 'part value') end
  __F.parts[#__F.parts + 1] = { id = id, family = family, at = { __num(x or 0, 'part x'), __num(y or 0, 'part y'), __num(z or 0, 'part z') }, rot = __num(rot or 0, 'part turn'), values = next(v) and v or nil }
  return id
end
local function __json(v)
  local t = type(v)
  if t == 'number' then return (string.format('%.17g', v)) end
  if t == 'string' then return '"' .. v:gsub('[%c\\"]', function(c) return string.format('\\u%04x', c:byte()) end) .. '"' end
  if t == 'boolean' then return tostring(v) end
  local out = {}
  if #v > 0 or next(v) == nil then
    for i = 1, #v do out[i] = __json(v[i]) end
    return '[' .. table.concat(out, ',') .. ']'
  end
  for k, x in pairs(v) do out[#out + 1] = __json(tostring(k)) .. ':' .. __json(x) end
  return '{' .. table.concat(out, ',') .. '}'
end
`;

// The same tools for a Python script.
const PY_PRELUDE = `
import json as __json
__F = {'solids': [], 'booleans': [], 'parts': []}
__S = {'style': 'solid', 'material': None, 'n': 0}
def __id(p):
    __S['n'] += 1
    if __S['n'] > 700: raise ValueError('too many solids')
    return p + str(__S['n'])
def __num(v, what):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not -1e7 <= v <= 1e7: raise TypeError(what + ' must be a number')
    return v
def __pts(items, dim, what, low):
    if not isinstance(items, (list, tuple)) or len(items) < low: raise ValueError(what + ' needs at least ' + str(low) + ' points')
    return [[__num(x, what) for x in list(p)[:dim + (1 if dim == 2 else 0)]] for p in items]
def __add(s):
    s['id'] = __id('s'); s['style'] = __S['style']
    if __S['material']: s['material'] = __S['material']
    __F['solids'].append(s); return s['id']
def __thin(v):
    if v is None: return None
    if not isinstance(v, dict): v = {'t': v}
    side, ends = v.get('side', 'left'), v.get('ends', 'square')
    if side not in ('left', 'right', 'center'): raise ValueError('thin: the side is "left", "right" or "center"')
    if ends not in ('square', 'round'): raise ValueError('thin: the ends are "square" or "round"')
    return {'t': __num(v.get('t'), 'thin thickness'), 'side': side, 'ends': ends}
def __th(s, thin):
    if thin is not None: s['thin'] = __thin(thin)
    return s
def material(name):
    if not name: return
    if name in ('frame', 'leaf', 'glass', 'garage', 'wood', 'metal', 'stone', 'solid', 'ceramic'): __S['style'], __S['material'] = name, None
    else: __S['style'], __S['material'] = 'solid', str(name)
def box(x0, y0, z0, x1, y1, z1):
    v = [__num(a, 'box') for a in (x0, y0, z0, x1, y1, z1)]
    return __add(dict(zip(('x0', 'y0', 'z0', 'x1', 'y1', 'z1'), v), op='box'))
def __plane(plane):
    if plane not in ('xy', 'xz', 'yz'): raise ValueError('the plane is "xy", "xz" or "yz"')
    return plane
def extrude(plane, at, profile, depth, thin=None):
    return __add(__th({'op': 'extrude', 'plane': __plane(plane), 'at': __num(at, 'extrude at'), 'profile': __pts(profile, 2, 'extrude profile', 3 if thin is None else 2), 'depth': __num(depth, 'extrude depth')}, thin))
def revolve(plane, at, profile, axis, angle=360, thin=None):
    return __add(__th({'op': 'revolve', 'plane': __plane(plane), 'at': __num(at, 'revolve at'), 'profile': __pts(profile, 2, 'revolve profile', 3 if thin is None else 2), 'axis': [__num(a, 'axis') for a in axis], 'angle': __num(angle, 'revolve angle')}, thin))
def sweep(path, radius, thin=None):
    if isinstance(radius, (list, tuple)):
        if thin is None: raise ValueError('sweep: a line needs a thickness')
        return __add(__th({'op': 'sweep', 'path': __pts(path, 3, 'sweep path', 2), 'profile': __pts(radius, 2, 'sweep line', 2)}, thin))
    return __add({'op': 'sweep', 'path': __pts(path, 3, 'sweep path', 2), 'radius': __num(radius, 'sweep radius')})
def loft(sections, path, smooth=True, thin=None):
    s = [{'at': __num(at, 'loft section at'), 'profile': [p[:2] for p in __pts(profile, 2, 'loft section', 3 if thin is None else 2)]} for at, profile in sections]
    return __add(__th({'op': 'loft', 'sections': s, 'path': __pts(path, 3, 'loft guide', 2), 'smooth': bool(smooth)}, thin))
def __bool(op, a, b):
    if not isinstance(a, str) or not isinstance(b, str): raise TypeError('give two solids (what box, extrude ... returned)')
    i = __id('b'); __F['booleans'].append({'id': i, 'op': op, 'a': a, 'b': b}); return i
def subtract(a, b): return __bool('difference', a, b)
def union(a, b): return __bool('union', a, b)
def part(family, x=0, y=0, z=0, rot=0, values=None):
    i = __id('p'); p = {'id': i, 'family': str(family), 'at': [__num(x, 'part x'), __num(y, 'part y'), __num(z, 'part z')], 'rot': __num(rot, 'part turn')}
    if values: p['values'] = {str(k): __num(v, 'part value') for k, v in values.items()}
    __F['parts'].append(p); return i
`;

/** The source the sealed worker runs, and the line offset that makes an error name the script's own line. */
export function sourceFor(text, inputs, values, lang = 'lua') {
  const py = lang === 'python';
  const lit = (p) => (p.kind === 'yesno' ? (py ? (values[p.key] ? 'True' : 'False') : String(!!values[p.key])) : p.kind === 'text' || p.kind === 'material' ? JSON.stringify(String(values[p.key] ?? '')) : String(Number(values[p.key])));
  const globals = inputs.map((p) => p.key + ' = ' + lit(p)).join(py ? '; ' : ' ');
  const head = (py ? PY_PRELUDE : PRELUDE).trim() + '\n' + globals + '\n';   // the values are one line, so (line − offset) is the script's line
  const tail = py ? '\nprint(' + JSON.stringify(MARK) + ' + __json.dumps(__F))\n' : '\n__print(' + JSON.stringify(MARK) + ' .. __json(__F))\n';
  return { source: head + String(text) + tail, offset: -head.split('\n').length + 1 };
}

/** What "Start from a script" puts in the box in Python: the same shelf unit. */
export const STARTER_SCRIPT_PY = `# input width = 900 in 600..1500
# input depth = 300 in 200..600
# input shelves = 3 in 1..12 integer
# handle width at (width, 0, 900) along x

height, t = 1800, 18
material("wood")
box(0, 0, 0, t, depth, height)                      # left side
box(width - t, 0, 0, width, depth, height)          # right side
box(t, 0, 0, width - t, depth, t)                   # bottom
box(t, 0, height - t, width - t, depth, height)     # top
for i in range(1, shelves + 1):
    z = i * (height - t) / (shelves + 1)
    box(t, 0, z, width - t, depth, z + t)
`;
