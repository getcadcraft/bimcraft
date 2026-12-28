/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-host-read.js — MW.1653: the tie of a hosted wall as the file holds it (pset CadCraft_FinishWall, the one finish walls already
 * carry). No imports, so model-walls.js can read it with every wall.
 *   Host      the host wall's GlobalId ('' = set free)
 *   HostSide  +1 the host's left (seen from its start to its end), -1 its right          \
 *   HostGap   between the two faces                                                       |  absent in a finish wall made before
 *   HostStart / HostEnd  how far in from the host's start and end the wall runs           |  MW.1653: worked out from where it stands
 *   HostDir   +1 the wall runs the host's way, -1 against it                             /
 */
export const HOST_PSET = 'CadCraft_FinishWall';
export function readHostTie(w, id) {
  const ps = w.readPset(id, HOST_PSET);
  if (!ps || !ps.Host) return null;
  const mm = (v) => (v === undefined || v === null || v === '' ? null : Number(v) * w.unitMm);
  const side = Number(ps.HostSide);
  return { host: String(ps.Host), side: side === 1 || side === -1 ? side : null, gap: mm(ps.HostGap), start: mm(ps.HostStart), end: mm(ps.HostEnd), dir: Number(ps.HostDir) === -1 ? -1 : 1 };
}
