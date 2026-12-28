/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — PDF syntax; every word shown on the page is handed in by the caller */
/**
 * model-pdf3d.js — a PDF page that holds the model in 3D (MW.1681): one page, a 3D annotation (ISO 32000-1, 13.6) over the
 * drawing area with the U3D stream of write-u3d.js, named views, the still picture as the annotation's appearance (and drawn on
 * the page, for readers that skip annotations), and a title strip. The page itself is model-pdf.js assemble(). DOM-free.
 *
 *   pdf3d({ u3d, picture: { w, h, bytes } (JPEG, RGB) | null, view: camera, views: [camera], title, lines, paper, portrait, onOpen })
 *     → { bytes, pageSize: [w, h] pt, box: [x0, y0, x1, y1] pt, views }
 *     camera = { name, eye: [x,y,z], dir: [x,y,z], up?: [x,y,z], dist, fov (vertical, degrees) } in the U3D file's coordinates
 */
import { assemble, lit } from './model-pdf.js';

export const PAPER3D = { letter: [279.4, 215.9], a4: [297, 210], tabloid: [431.8, 279.4], a3: [420, 297] };   // mm, landscape: the 2D PDF's sizes
const PT = 72 / 25.4, MARGIN = 12, STRIP = 24;
const n = (v) => { const s = (Math.abs(v) < 5e-7 ? 0 : v).toFixed(6); return s.replace(/\.?0+$/, '') || '0'; };
const ascii = (s) => new TextEncoder().encode(s);

/** A PDF text string: plain when it can be, else UTF-16BE with its mark, in hex. */
export function textString(s) {
  const t = String(s);
  if (/^[\x20-\x7e]*$/.test(t)) return '(' + t.replace(/[\\()]/g, '\\$&') + ')';
  let hex = 'FEFF';
  for (let i = 0; i < t.length; i++) hex += t.charCodeAt(i).toString(16).padStart(4, '0');
  return '<' + hex.toUpperCase() + '>';
}

const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * The camera-to-world matrix: 12 numbers, the camera's x axis (right), y axis (up), z axis (the way it looks), then where it
 * stands. In camera coordinates the viewer looks along +z with +x right and +y up (13.6.5).
 */
export function cameraMatrix({ eye, dir, up = null }) {
  const f = unit(dir);
  let w = up || [0, 1, 0];
  if (Math.hypot(...cross(f, w)) < 1e-6) w = [0, 0, -1];   // looking straight down or up: north is at the top
  const r = unit(cross(f, w)), u = cross(r, f);
  return [...r, ...u, ...f, ...eye];
}

function viewDict(cam, index, size) {
  const c = cameraMatrix(cam);
  return `<< /Type /3DView /XN ${textString(cam.name)} /IN (view${index}) /MS /M /C2W [${c.map(n).join(' ')}] /CO ${n(cam.dist)}`
    + ` /P << /Subtype /P /FOV ${n(cam.fov)} /PS ${n(size)} >> /BG << /Type /3DBG /Subtype /SC /CS /DeviceRGB /C [1 1 1] >>`
    + ' /LS << /Type /3DLightingScheme /Subtype /CAD >> >>';
}

export async function deflate(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

export async function pdf3d({ u3d, picture = null, view, views = [], title = '', lines = [], paper = 'a4', portrait = false, onOpen = false }) {
  const [a, b] = PAPER3D[paper] || PAPER3D.a4, PW = (portrait ? b : a) * PT, PH = (portrait ? a : b) * PT;
  const box = [MARGIN * PT, (MARGIN + STRIP) * PT, PW - MARGIN * PT, PH - MARGIN * PT];
  const bw = box[2] - box[0], bh = box[3] - box[1];
  // the picture fits inside the box, keeping its shape; the first view frames the same height, so switching to 3D does not jump
  const fit = picture ? Math.min(bw / picture.w, bh / picture.h) : 0;
  const pw = picture ? picture.w * fit : bw, ph = picture ? picture.h * fit : bh;
  const px = (bw - pw) / 2, py = (bh - ph) / 2;
  const all = [view, ...views];
  const va = all.map((c, i) => viewDict(c, i, i === 0 ? ph : bh));
  const packed = await deflate(u3d);
  const flate = !!packed && packed.length < u3d.length;
  const ops = [];
  if (picture) ops.push(`q ${n(pw)} 0 0 ${n(ph)} ${n(box[0] + px)} ${n(box[1] + py)} cm /Pic Do Q`);
  ops.push(`q 0.6 G 0.5 w ${n(box[0])} ${n(box[1])} ${n(bw)} ${n(bh)} re S Q`);
  const text = (s, y, size, bold = false) => ops.push(`BT /${bold ? 'F2' : 'F1'} ${n(size)} Tf 0 g 1 0 0 1 ${n(MARGIN * PT)} ${n(y)} Tm ${lit(s).s} Tj ET`);
  text(title, (MARGIN + STRIP - 8) * PT, 12, true);
  lines.forEach((s, i) => text(s, (MARGIN + STRIP - 13 - i * 4.2) * PT, 8));
  const annots = (first) => {
    const stream = first, form = first + 1, annot = first + 2;
    const content = picture ? `q ${n(pw)} 0 0 ${n(ph)} ${n(px)} ${n(py)} cm /Pic Do Q` : '';
    const objs = [
      { dict: `/Type /3D /Subtype /U3D /VA [${va.join(' ')}] /DV 0${flate ? ' /Filter /FlateDecode' : ''}`, data: flate ? packed : u3d },
      { dict: `/Type /XObject /Subtype /Form /BBox [0 0 ${n(bw)} ${n(bh)}] /Resources << /XObject << ${picture ? `/Pic ${PIC} 0 R ` : ''}>> >>`, data: ascii(content) },
      `<< /Type /Annot /Subtype /3D /Rect [${box.map(n).join(' ')}] /F 4 /Contents ${textString(title)} /3DD ${stream} 0 R /3DV 0 /3DI true`
        + ` /3DA << /A ${onOpen ? '/PO' : '/XA'} /AIS /L /D /PI /DIS /I /TB true /NP true >> /AP << /N ${form} 0 R >> >>`,
    ];
    return { objs, refs: [annot] };
  };
  const PIC = 8;   // assemble() numbers its pictures from 8
  const xobj = picture ? [{ im: 'Pic', image: { kind: 'jpeg', comps: 3, w: picture.w, h: picture.h, bytes: picture.bytes } }] : [];
  const bytes = assemble(ops.join('\n'), PW, PH, title, xobj, false, annots);
  return { bytes, pageSize: [PW, PH], box, views: all.length };
}
