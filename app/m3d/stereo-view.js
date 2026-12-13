/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stereo-view.js — the red and cyan 3D view (0.13 MW.44). Our own design; imports no three.js and touches no DOM until
 * a renderer is handed to it.
 *
 *   stereoEyes(cam, {eye, focus}) → {left, right, eye, focus}   each {view, proj} 4×4 column-major
 *   defaultStereo(cam) → {on:false, eye: focus/30, focus: distance to the orbit point, tone:'grey'}
 *   class StereoPass(THREE, renderer)      .render(scene, tcam, eyes, tone)   draws both eyes and puts them together
 *
 * Each eye sits half the eye distance to the side of the middle camera, along the camera's right vector, and looks the
 * same way (cameras are NOT turned in: that gives vertical misfit at the edges). The frustum is sheared (off-axis) so both
 * eyes see the same window at the focus distance: a point there lands on the same screen x in both, nearer points
 * land further right in the left eye's picture, farther points further left. The left eye's picture goes to the red channel,
 * the right eye's to green and blue (a red filter over the left eye, cyan over the right).
 */
import { add, mul, dot } from './vec.js';

export const STEREO_TONES = ['grey', 'colour'];

/** The start values for a camera: eye distance = focus / 30, focus = distance to the orbit point (both metres). */
export function defaultStereo(cam) {
  const focus = cam.distance;
  return { on: false, eye: focus / 30, focus, tone: 'grey' };
}

/** Frustum matrix (column-major) for the planes l, r, b, t at the near plane, and near n / far f. */
function frustum(l, r, b, t, n, f) {
  return [2 * n / (r - l), 0, 0, 0, 0, 2 * n / (t - b), 0, 0, (r + l) / (r - l), (t + b) / (t - b), (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0];
}

/** The two eyes of a perspective camera `cam` (camera.js). `eye` = distance between the eyes, `focus` = the distance with no offset. */
export function stereoEyes(cam, { eye, focus }) {
  const half = (Number.isFinite(eye) ? Math.max(0, eye) : 0) / 2;
  const F = Number.isFinite(focus) && focus > 0 ? focus : cam.distance;
  const n = cam.near, f = cam.far;
  const th = Math.tan((cam.fov * Math.PI) / 360);
  const t = n * th, b = -t;                       // the same top and bottom for both eyes
  const wF = F * th * cam.aspect;                 // half the width of the window at the focus distance
  const ax = cam.axes(), E = cam.eye;
  const one = (s) => {                            // s = the eye's shift along the right vector (m)
    const e = add(E, mul(ax.x, s));
    const view = [ax.x[0], ax.y[0], ax.z[0], 0, ax.x[1], ax.y[1], ax.z[1], 0, ax.x[2], ax.y[2], ax.z[2], 0, -dot(ax.x, e), -dot(ax.y, e), -dot(ax.z, e), 1];
    const l = (-wF - s) * n / F, r = (wF - s) * n / F;
    return { view, proj: frustum(l, r, b, t, n, f) };
  };
  return { left: one(-half), right: one(half), eye: 2 * half, focus: F };
}

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAG = `
uniform sampler2D tL; uniform sampler2D tR; uniform float colorMix;
varying vec2 vUv;
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main(){
  vec3 a = texture2D(tL, vUv).rgb, b = texture2D(tR, vUv).rgb;
  float la = lum(a), lb = lum(b);
  // grey: each eye's luminance; colour: a mild pull of the eye's own channel toward its color (less red/cyan cast than a straight copy)
  float r = mix(la, a.r, colorMix);
  float g = mix(lb, b.g, colorMix), bl = mix(lb, b.b, colorMix);
  gl_FragColor = vec4(r, g, bl, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class StereoPass {
  constructor(THREE, renderer) {
    this.THREE = THREE; this.renderer = renderer;
    this.size = new THREE.Vector2();
    const mk = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true, samples: 4 });
    this.rtL = mk(); this.rtR = mk();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tL: { value: null }, tR: { value: null }, colourMix: { value: 0 } },
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.cam = new THREE.Camera();
  }
  /** Draw `scene` once per eye (tcam is the view's bare camera: its matrices are replaced for each eye and put back) and compose. */
  render(scene, tcam, eyes, tone = 'grey') {
    const r = this.renderer, T = this.THREE;
    r.getDrawingBufferSize(this.size);
    const w = Math.max(1, this.size.x), h = Math.max(1, this.size.y);
    for (const rt of [this.rtL, this.rtR]) if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    const keep = { m: tcam.matrix.clone(), p: tcam.projectionMatrix.clone(), rt: r.getRenderTarget() };
    try {
      for (const [rt, e] of [[this.rtL, eyes.left], [this.rtR, eyes.right]]) {
        tcam.matrix.fromArray(invertRigid(e.view));
        tcam.matrixWorldNeedsUpdate = true; tcam.updateMatrixWorld(true);
        tcam.projectionMatrix.fromArray(e.proj);
        tcam.projectionMatrixInverse.copy(tcam.projectionMatrix).invert();
        r.setRenderTarget(rt);
        r.render(scene, tcam);
      }
    } finally {
      r.setRenderTarget(keep.rt);
      tcam.matrix.copy(keep.m); tcam.matrixWorldNeedsUpdate = true; tcam.updateMatrixWorld(true);
      tcam.projectionMatrix.copy(keep.p); tcam.projectionMatrixInverse.copy(keep.p).invert();
    }
    this.mat.uniforms.tL.value = this.rtL.texture; this.mat.uniforms.tR.value = this.rtR.texture;
    this.mat.uniforms.colourMix.value = tone === 'colour' ? 0.35 : 0;
    const ac = r.autoClear; r.autoClear = true;
    r.render(this.scene, this.cam);
    r.autoClear = ac;
    void T;
  }
  dispose() { this.rtL.dispose(); this.rtR.dispose(); this.mat.dispose(); this.quad.geometry.dispose(); }
}

/** Inverse of a view matrix (rotation + shift only), column-major. */
export function invertRigid(v) {
  const tx = -(v[0] * v[12] + v[1] * v[13] + v[2] * v[14]), ty = -(v[4] * v[12] + v[5] * v[13] + v[6] * v[14]), tz = -(v[8] * v[12] + v[9] * v[13] + v[10] * v[14]);
  return [v[0], v[4], v[8], 0, v[1], v[5], v[9], 0, v[2], v[6], v[10], 0, tx, ty, tz, 1];
}
