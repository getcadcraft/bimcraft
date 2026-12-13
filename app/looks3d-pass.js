/* SPDX-License-Identifier: Apache-2.0 */
/**
 * looks3d-pass.js — the picture pass of the looks (0.14 MW.353): the scene is drawn into a colour + depth target, then one full-screen
 * shader makes the look (edges from depth and normals rebuilt from depth, colour steps, a seeded wobble, paper grain).
 *   new LookPass(renderer).render(scene, camera, look) → true when drawn to the canvas, false when it cannot run (the caller draws Shaded)
 * Line widths are in device pixels (scaled with the pixel ratio).
 */
import * as THREE from 'three';
import { PASS_LOOKS } from './looks3d.js';

const VERT = `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
precision highp float;
in vec2 vUv;
layout(location = 0) out highp vec4 fragOut;
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform vec2 uRes; uniform float uNear; uniform float uFar; uniform float uTan; uniform float uAspect;
uniform int uLook; uniform float uW; uniform float uSeed; uniform vec3 uBg;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21) + uSeed); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float lin(vec2 uv){ float d = texture(tDepth, uv).x; if (d >= 0.99999) return uFar; float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
vec3 pos(vec2 uv){ float z = lin(uv); vec2 n = uv * 2.0 - 1.0; return vec3(n.x * uTan * uAspect * z, n.y * uTan * z, -z); }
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
void main(){
  vec2 uv = vUv; vec3 col = texture(tColor, uv).rgb; bool sky = texture(tDepth, uv).x >= 0.99999;
  vec3 paper = vec3(0.985, 0.975, 0.95); vec3 ink = vec3(0.07);
  vec3 o = col;
  if (uLook == 1) {                               // hidden line: white faces, black edges, no shading
    o = vec3(1.0); o = mix(o, vec3(0.0), edge(uv, uW));
  } else if (uLook == 2) {                        // clay: one matte material (set on the meshes), soft contact shading from the depth
    float c = lin(uv), ao = 0.0; vec2 px = 1.0 / uRes;
    for (int i = 0; i < 12; i++) { float a = float(i) * 2.399963; float r = (6.0 + float(i) * 2.2) ; vec2 off = vec2(cos(a), sin(a)) * r * px * uW;
      float dz = c - lin(uv + off); ao += clamp(dz / (0.06 * c + 0.05), 0.0, 1.0) * (1.0 - smoothstep(0.0, 0.25 * c + 0.5, dz)); }
    ao = ao / 12.0; if (!sky) o = col * (1.0 - 0.55 * ao);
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
  fragOut = linearToOutputTexel(vec4(o, 1.0));
}`;

export class LookPass {
  constructor(renderer) {
    this.renderer = renderer;
    this.rt = null; this.size = [0, 0];
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uTan: { value: 0.4 }, uAspect: { value: 1 }, uLook: { value: 0 }, uW: { value: 1 }, uSeed: { value: 0.37 }, uBg: { value: new THREE.Vector3() } },
    });
    this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.ok = true;
  }
  ensure(w, h) {
    if (this.rt && this.size[0] === w && this.size[1] === h) return;
    this.rt?.dispose(); this.rt?.depthTexture?.dispose();
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType; dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true, depthTexture: dt, samples: 4 });
    this.size = [w, h];
  }
  /** Draw `scene` through the look to the canvas. Returns false when the pass cannot run (the caller then draws Shaded). */
  render(scene, camera, look, { seed = 0.37 } = {}) {
    const idx = PASS_LOOKS.indexOf(look);
    if (idx < 0 || !this.ok) return false;
    try {
      const r = this.renderer, pr = r.getPixelRatio(), v = r.getSize(new THREE.Vector2());
      const w = Math.max(1, Math.round(v.x * pr)), h = Math.max(1, Math.round(v.y * pr));
      this.ensure(w, h);
      r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera); r.setRenderTarget(null);
      const u = this.mat.uniforms;
      u.tColor.value = this.rt.texture; u.tDepth.value = this.rt.depthTexture; u.uRes.value.set(w, h);
      u.uNear.value = camera.near; u.uFar.value = camera.far; u.uTan.value = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); u.uAspect.value = camera.aspect;
      u.uLook.value = idx + 1; u.uW.value = Math.max(1, pr); u.uSeed.value = seed;
      r.render(this.scene, this.cam);
      return true;
    } catch (e) {
      console.warn('looks3d: the pass did not run, drawing Shaded:', e);   // i18n-ignore: a console note
      r_reset(this.renderer); this.ok = false; return false;
    }
  }
  dispose() { this.rt?.dispose(); this.mat.dispose(); this.quad.geometry.dispose(); }
}
function r_reset(r) { try { r.setRenderTarget(null); } catch (e) { /* none */ } }
