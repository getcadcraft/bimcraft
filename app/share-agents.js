/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: tool descriptions and answers for assistants are English. */
/**
 * share-agents.js (MW.1680): make a share link for a model, and read a share link back into a file, for assistants and the command line.
 * DOM-free; bin/test-embed-bim.mjs runs it in Node.
 *
 *   shareTools({ ed, readFile, files, download, pageUrl, beforeSave }) → [tool defs]
 *       ed()          the open model's editor, or null        readFile(path) → { bytes, name }, or null outside Studio
 *       files         control.files (Studio's allowed folders) download(name, data, type), or null
 *       pageUrl()     the app's own page, '' when there is none        nameOf()  the open model's file name
 */
import * as S from './share-link.js';
import { stripForViewer } from './share-strip.js';
import * as WebIFC from './ifc/api.js';

const PUBLIC_PAGE = 'https://getcadcraft.com/lab/bimcraft';
const INLINE = S.BROWSERS;   // a longer link is written to a file, never put in the answer
const STUDIO = 'File paths work only in CadCraft Studio (the desktop app).';
const PATH = { type: 'string', minLength: 1, maxLength: 4096 };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

export function shareTools({ ed = () => null, readFile = null, files = null, download = null, pageUrl = () => '', nameOf = () => '', beforeSave = () => {} } = {}) {
  async function put(a, name, data, type) {
    if (a.path) { if (!files?.available) throw new Error(STUDIO); return { path: await files.write(a.path, data, { overwrite: a.overwrite }) }; }
    if (!download) throw new Error('Give a path to write to.');
    download(name, data, type);
    return { downloaded: name };
  }
  const where = { path: { ...PATH, description: 'Studio: a file inside the folders the person allowed (Settings › Assistants › Folders); without it the file downloads.' }, overwrite: { type: 'boolean', default: false, description: 'true replaces an existing file at the path.' } };
  return [
    { name: 'share_link_make', group: 'export', title: 'Make a link with the model',
      description: 'A web address that holds the model itself and opens it to look at; nothing is uploaded (the model follows # and is never sent to a server). The open model, or an IFC file with `file` (Studio). By default what a viewer does not need is left out (tool steps, earlier copies, private notes, unused types and materials, large pictures); the model is not changed. The answer holds the link when it is at most ' + S.BROWSERS + ' characters, else the link is written to `path` or downloaded as a text file. Over ' + S.MAX_LINK + ' characters no link is made.',
      inputSchema: obj({ file: { ...PATH, description: 'Studio: an .ifc file to make the link for, instead of the open model.' }, strip: { type: 'boolean', default: true }, ...where }),
      run: async (a) => {
        let bytes, name, api, W = WebIFC;
        if (a.file) {
          if (!readFile) throw new Error(STUDIO);
          ({ bytes, name } = await readFile(a.file));
          if (!/\.ifc$/i.test(name)) throw new Error('The file must end in .ifc.');
          api = new W.IfcAPI();
        } else {
          const e = ed();
          if (!e) throw new Error('Open a building model first, or give `file`.');
          beforeSave();
          const { tidyForExport } = await import('./ifc-export-tidy.js');
          bytes = tidyForExport(e.save()).bytes; name = nameOf() || 'model.ifc'; api = e.api; W = e.W;
        }
        let left = null;
        if (a.strip !== false) ({ bytes, left } = stripForViewer({ WebIFC: W, api }, bytes));
        if (bytes.length > S.MAX_UNPACKED) throw new Error('No link: the model is ' + bytes.length + ' bytes, over ' + S.MAX_UNPACKED + '. Serve the file and use a frame that points at it.');
        const link = S.makeLink(pageUrl() || PUBLIC_PAGE, await S.packLink(bytes, name));
        if (link.length > S.MAX_LINK) throw new Error('No link: it would be ' + link.length + ' characters, over ' + S.MAX_LINK + '. Serve the file and use a frame that points at it.');
        const out = { length: link.length, works: S.lengthClass(link.length), ...(left ? { leftOut: left } : {}) };
        if (a.path || link.length > INLINE) return { ...out, ...(await put(a, String(name).replace(/\.ifc$/i, '') + ' link.txt', link, 'text/plain')) };
        return { ...out, link, snippet: S.snippet(link) };
      } },
    { name: 'share_link_read', group: 'export', title: 'Read a link with the model into a file',
      description: 'Takes a link made by File › Copy a link with the model (or share_link_make) and writes the IFC file it holds, to `path` (Studio) or as a download. Nothing is fetched. Give `link`, or `linkFile` (Studio) holding it.',
      inputSchema: obj({ link: { type: 'string', maxLength: 2000000 }, linkFile: { ...PATH, description: 'Studio: a text file that holds the link.' }, ...where }),
      run: async (a) => {
        let text = a.link;
        if (!text && a.linkFile) { if (!readFile) throw new Error(STUDIO); text = new TextDecoder().decode((await readFile(a.linkFile)).bytes); }
        text = String(text || '').trim();
        const hash = text.slice(text.indexOf('#'));
        if (S.linkKind(hash) === null) throw new Error('That is not a link with a model in it.');
        let got;
        try { got = await S.openLink(hash, { before: text.length - hash.length }); } catch (e) {
          if (e.code === 'cut') throw new Error('This link is incomplete' + (e.need ? ': ' + e.have + ' of ' + e.need + ' characters.' : '.'));
          throw new Error(e.code === 'version' ? 'This link is of a newer version.' : e.code === 'toobig' ? 'The model in this link is too large.' : 'This link is damaged.');
        }
        if (a.path && !/\.ifc$/i.test(a.path)) throw new Error('A .ifc file ends in .ifc.');
        return { name: got.name, bytes: got.bytes.length, ...(await put(a, got.name, got.bytes, 'application/x-step')) };
      } },
  ];
}
