/* SPDX-License-Identifier: Apache-2.0 */
/**
 * looks3d-pass.js — the picture pass of the looks (0.14 MW.353): the scene is drawn into a colour + depth target, then one full-screen
 * shader makes the look (edges from depth and normals rebuilt from depth, colour steps, a seeded wobble, paper grain).
 *   new LookPass(renderer).render(scene, camera, look, { seed, gain, soft, quality, base }) → true when drawn to the canvas, false when it
 *   cannot run (the caller draws Shaded). MW.1805 `soft`: darker inside corners and contact lines, worked out from the depth picture,
 *   with any look or on 'shaded' (then `base()` draws the ordinary picture to the canvas and the shading is multiplied over it, so glass,
 *   materials, fog and exposure are those of Shaded); quality 'still' | 'moving'. A perspective and a parallel camera.
 * Line widths are in device pixels (scaled with the pixel ratio).
 */
import * as THREE from 'three';
import { PASS_LOOKS, SOFT } from './looks3d.js';

const VERT = `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
precision highp float;
in vec2 vUv;
layout(location = 0) out highp vec4 fragOut;
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform vec2 uRes; uniform float uNear; uniform float uFar; uniform float uTan; uniform float uAspect;
uniform int uLook; uniform float uW; uniform float uSeed; uniform vec3 uBg; uniform vec3 uGain;
uniform int uOrtho; uniform int uStage; uniform int uSoft; uniform int uN; uniform float uRadius; uniform float uStrength; uniform sampler2D tSoft; uniform vec2 uFog;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21) + uSeed); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float lin(vec2 uv){ float d = texture(tDepth, uv).x; if (d >= 0.99999) return uFar; if (uOrtho == 1) return uNear + d * (uFar - uNear); float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
vec3 pos(vec2 uv){ float z = lin(uv); vec2 n = uv * 2.0 - 1.0; float k = uOrtho == 1 ? 1.0 : z; return vec3(n.x * uTan * uAspect * k, n.y * uTan * k, -z); }
vec3 nrm(vec2 uv, vec2 px){ vec3 p = pos(uv), a = pos(uv + vec2(px.x, 0.0)) - p, b = pos(uv + vec2(0.0, px.y)) - p; return normalize(cross(a, b) + 1e-9); }
// edge strength 0..1 at uv; w = line half-width in pixels (already scaled with the device pixel ratio)
float edge(vec2 uv, float w){
  w = max(w, 1.0); vec2 px = w / uRes; float c = lin(uv);
  float l = lin(uv - vec2(px.x, 0.0)), r = lin(uv + vec2(px.x, 0.0)), u = lin(uv + vec2(0.0, px.y)), d = lin(uv - vec2(0.0, px.y));
  float sil = max(abs(l + r - 2.0 * c), abs(u + d - 2.0 * c)) / c;
  sil = smoothstep(0.012, 0.03, sil);
  vec3 n = nrm(uv, px), nl = nrm(uv - vec2(px.x, 0.0), px), nu = nrm(uv + vec2(0.0, px.y), px);
  float cr = smoothstep(0.12, 0.35, 1.0 - min(dot(n, nl), dot(n, nu)));
  if (c >= uFar * 0.999) cr = 0.0;
  return max(sil, cr * 0.9);
}
float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
// MW.1805 ---- soft shading. Stage 1 writes how open each point is (1 = nothing near) into its own picture; stage 0 blurs that
// with a 4 × 4 filter which leaves out pixels off the point's own surface, so it does not bleed over edges.
vec2 snap(vec2 uv){ return (floor(uv * uRes) + 0.5) / uRes; }
vec3 softNormal(vec2 uv, vec3 p){   // from the nearer neighbour on each axis, so an edge does not tilt it
  vec2 px = 1.0 / uRes;
  vec3 r = pos(uv + vec2(px.x, 0.0)) - p, l = p - pos(uv - vec2(px.x, 0.0)), u = pos(uv + vec2(0.0, px.y)) - p, d = p - pos(uv - vec2(0.0, px.y));
  return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d) + 1e-12);
}
float softOpen(vec2 uv){
  if (texture(tDepth, uv).x >= 0.99999) return 1.0;
  vec3 p = pos(uv), n = softNormal(uv, p);
  float unit = 2.0 * uTan * (uOrtho == 1 ? 1.0 : -p.z) / uRes.y;   // model units in one pixel at this depth
  float rp = clamp(uRadius / max(unit, 1e-9), 3.0, uRes.y * 0.12);
  float world = rp * unit;                                        // the radius really looked at (the pixel limits change it)
  ivec2 c = ivec2(gl_FragCoord.xy);
  float turn = float((c.x % 4) * 4 + (c.y % 4)) * 0.392699, step0 = float(((c.x % 4) + (c.y % 4) * 2) % 4) * 0.25;
  float sum = 0.0;
  for (int i = 0; i < 48; i++) {
    if (i >= uN) break;
    float f = (float(i) + 0.25 + 0.5 * step0) / float(uN), a = turn + float(i) * 2.399963;
    vec2 q = snap(uv + vec2(cos(a), sin(a)) * sqrt(f) * rp / uRes);
    if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 || texture(tDepth, q).x >= 0.99999) continue;
    vec3 v = pos(q) - p; float len = length(v);
    if (len < unit * 0.5) continue;
    float above = max(dot(n, v) / len - 0.08, 0.0);              // how far over the point's own surface it stands (flat = 0)
    float near = clamp(1.0 - (len * len) / (world * world * 1.6), 0.0, 1.0);   // falls off with distance
    sum += above * near;
  }
  return clamp(1.0 - uStrength * 2.2 * sum / float(uN), 1.0 - uStrength, 1.0);
}
float softBlur(vec2 uv){
  vec3 p = pos(uv), n = softNormal(uv, p); vec2 px = 1.0 / uRes;
  float tol = 1.5 * 2.0 * uTan * (uOrtho == 1 ? 1.0 : -p.z) / uRes.y + 0.01, sum = 0.0, w = 0.0;
  for (int i = -2; i <= 1; i++) for (int j = -2; j <= 1; j++) {
    vec2 q = uv + vec2(float(i), float(j)) * px;
    float k = max(0.0, 1.0 - abs(dot(n, pos(q) - p)) / tol);
    sum += texture(tSoft, q).x * k; w += k;
  }
  return w > 1e-4 ? sum / w : texture(tSoft, uv).x;
}
void main(){
  vec2 uv = vUv; vec3 col = texture(tColor, uv).rgb; bool sky = texture(tDepth, uv).x >= 0.99999;
  if (uStage == 1) { fragOut = vec4(vec3(softOpen(uv)), 1.0); return; }   // MW.1805
  float open1 = 1.0;
  if (uSoft == 1 && !sky) { open1 = softBlur(uv); if (uFog.y > 0.0) open1 = mix(open1, 1.0, smoothstep(uFog.x, uFog.y, lin(uv))); }   // fog thins it too
  // stage 2 (Shaded): a factor multiplied over the picture on the screen; its numbers are screen numbers, hence the 1 / 2.2
  if (uStage == 2) { fragOut = vec4(vec3(pow(open1, 1.0 / 2.2)), 1.0); return; }
  if (!sky) col = min(col * uGain, 1.0);   // MW.1789: the open view's exposure (1, 1, 1 = none; its white balance is in the lights)
  vec3 paper = vec3(0.985, 0.975, 0.95); vec3 ink = vec3(0.07);
  vec3 o = col;
  if (uLook == 1) {                               // hidden line: white faces, black edges, no shading
    o = vec3(1.0); o = mix(o, vec3(0.0), edge(uv, uW));
  } else if (uLook == 2) {                        // clay: one matte material (set on the meshes), soft contact shading from the depth
    float c = lin(uv), ao = 0.0; vec2 px = 1.0 / uRes;
    for (int i = 0; i < 12; i++) { float a = float(i) * 2.399963; float r = (6.0 + float(i) * 2.2) ; vec2 off = vec2(cos(a), sin(a)) * r * px * uW;
      float dz = c - lin(uv + off); ao += clamp(dz / (0.06 * c + 0.05), 0.0, 1.0) * (1.0 - smoothstep(0.0, 0.25 * c + 0.5, dz)); }
    ao = ao / 12.0; if (!sky) o = col * (1.0 - 0.55 * ao * float(1 - uSoft));   // MW.1805: soft shading takes its place, never both
    o = mix(o, o * 0.78, edge(uv, uW * 0.6) * 0.6);
  } else if (uLook == 3) {                        // toon: the light value in three flat steps, then the outline
    if (!sky) { float l = max(lum(col), 1e-4); float q = (min(2.0, floor(l * 3.0)) + 1.0) / 3.0; o = col * (q / l); o = clamp(o, 0.0, 1.0); }
    o = mix(o, ink, edge(uv, uW * 1.2));
  } else if (uLook == 4) {                        // sketch: pale faces, the outline twice, each pass pushed by a fixed (seeded) wobble
    o = sky ? paper : mix(paper, col, 0.1);
    vec2 g = uv * uRes / 38.0;
    vec2 w1 = (vec2(vnoise(g), vnoise(g + 17.3)) - 0.5) * 5.0 * uW / uRes, w2 = (vec2(vnoise(g * 1.7 + 4.1), vnoise(g * 1.7 + 9.7)) - 0.5) * 7.0 * uW / uRes;
    float e1 = edge(uv + w1, uW * 0.8), e2 = edge(uv + w2 + vec2(1.5, -1.0) * uW / uRes, uW * 0.7);
    float st = 0.75 + 0.25 * vnoise(uv * uRes / 3.0);
    o = mix(o, vec3(0.16, 0.16, 0.18), clamp(max(e1 * st, e2 * 0.8 * st), 0.0, 1.0));
  } else if (uLook == 5) {                        // line and wash: thin lines over low-saturation colour
    float l = lum(col); vec3 w = mix(vec3(l), col, 0.45); w = mix(w, vec3(1.0), 0.28);
    o = sky ? paper : w; o = mix(o, vec3(0.2, 0.2, 0.24), edge(uv, uW * 0.6) * 0.85);
  } else if (uLook == 6) {                        // watercolor: pigment wash, darker where it pools at edges, paper grain
    float l = lum(col); vec3 w = mix(vec3(l), col, 0.6); w = mix(w, vec3(1.0), 0.3);
    float pig = vnoise(uv * uRes / 90.0) * 0.6 + vnoise(uv * uRes / 22.0) * 0.4; w *= 0.9 + 0.12 * pig;
    float pool = 0.0; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; pool += edge(uv + vec2(cos(a), sin(a)) * 2.0 * uW / uRes, uW * 2.0); }
    pool /= 6.0; w *= 1.0 - 0.45 * smoothstep(0.1, 0.8, pool);
    o = sky ? paper : w;
    float grain = vnoise(uv * uRes / 1.6) * 0.5 + vnoise(uv * uRes / 0.8 + 3.0) * 0.5; o *= 0.93 + 0.1 * grain;
  }
  o *= open1;   // MW.1805: over the look's own drawing
  fragOut = linearToOutputTexel(vec4(o, 1.0));
}`;

export class LookPass {
  constructor(renderer, { samples = 4 } = {}) {   // MW.1785: Light graphics draws the pass without smoothing
    this.renderer = renderer; this.samples = samples;
    this.rt = null; this.size = [0, 0]; this.softRt = null;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uTan: { value: 0.4 }, uAspect: { value: 1 }, uLook: { value: 0 }, uW: { value: 1 }, uSeed: { value: 0.37 }, uBg: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) },
        uOrtho: { value: 0 }, uStage: { value: 0 }, uSoft: { value: 0 }, uN: { value: 32 }, uRadius: { value: SOFT.radius }, uStrength: { value: SOFT.strength }, tSoft: { value: null }, uFog: { value: new THREE.Vector2() } },
    });
    this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.ok = true;
  }
  ensure(w, h) {
    if (this.rt && this.size[0] === w && this.size[1] === h) return;
    this.rt?.depthTexture?.dispose(); this.rt?.dispose(); this.softRt?.dispose(); this.softRt = null;
    // MW.1805: depth with a stencil, which the caps of a section cut need (their faces were not filled right without it)
    const dt = new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type); dt.format = THREE.DepthStencilFormat; dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true, stencilBuffer: true, depthTexture: dt, samples: this.samples });
    this.size = [w, h];
  }
  /** Draw `scene` through the look to the canvas. Returns false when the pass cannot run (the caller then draws Shaded). */
  render(scene, camera, look, { seed = 0.37, gain = null, soft = false, quality = 'still', base = null } = {}) {
    const idx = PASS_LOOKS.indexOf(look);
    if ((idx < 0 && !(soft && base)) || !this.ok) return false;
    try {
      const r = this.renderer, pr = r.getPixelRatio(), v = r.getSize(new THREE.Vector2());
      const w = Math.max(1, Math.round(v.x * pr)), h = Math.max(1, Math.round(v.y * pr));
      this.ensure(w, h);
      r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera); r.setRenderTarget(null);
      const u = this.mat.uniforms, ortho = !!camera.isOrthographicCamera;
      u.tColor.value = this.rt.texture; u.tDepth.value = this.rt.depthTexture; u.uRes.value.set(w, h);
      u.uNear.value = camera.near; u.uFar.value = camera.far; u.uOrtho.value = ortho ? 1 : 0;
      u.uTan.value = ortho ? (camera.top - camera.bottom) / (2 * (camera.zoom || 1)) : Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / (camera.zoom || 1);
      u.uAspect.value = ortho ? (camera.right - camera.left) / (camera.top - camera.bottom) : camera.aspect;
      u.uGain.value.set(...(gain || [1, 1, 1])); u.uLook.value = idx + 1; u.uW.value = Math.max(1, pr); u.uSeed.value = seed;
      u.uSoft.value = soft ? 1 : 0;
      if (soft) {
        this.softRt ||= new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
        u.uN.value = SOFT.samples[quality] || SOFT.samples.still; u.uStage.value = 1; u.tSoft.value = null;
        r.setRenderTarget(this.softRt); r.render(this.scene, this.cam); r.setRenderTarget(null);
        u.tSoft.value = this.softRt.texture;
        const fog = scene.fog; u.uFog.value.set(fog && fog.isFog ? fog.near : 0, fog && fog.isFog ? fog.far : 0);
      }
      if (idx >= 0) { u.uStage.value = 0; r.render(this.scene, this.cam); return true; }
      // MW.1805, plain Shaded: the ordinary picture as ever, then the shading multiplied over it
      base();
      const m = this.mat, was = r.autoClear;
      u.uStage.value = 2; r.autoClear = false;
      m.blending = THREE.CustomBlending; m.blendSrc = THREE.DstColorFactor; m.blendDst = THREE.ZeroFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
      try { r.render(this.scene, this.cam); } finally { r.autoClear = was; m.blending = THREE.NormalBlending; u.uStage.value = 0; }
      return true;
    } catch (e) {
      console.warn('looks3d: the pass did not run, drawing Shaded:', e);   // i18n-ignore: a console note
      r_reset(this.renderer); this.ok = false; return false;
    }
  }
  dispose() { this.rt?.depthTexture?.dispose(); this.rt?.dispose(); this.softRt?.dispose(); this.mat.dispose(); this.quad.geometry.dispose(); }
}
function r_reset(r) { try { r.setRenderTarget(null); } catch (e) { /* none */ } }
