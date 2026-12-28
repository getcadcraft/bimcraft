/* SPDX-License-Identifier: Apache-2.0 */
/* MW.1615: the objects of an energy simulation file and the check that every node named in one object is named in the object it connects to. */
export function objects(text) {
  return text.replace(/^!.*$/gm, '').split(/;[ \t]*\n/).map((x) => x.trim()).filter(Boolean).map((o) => o.split(/,[ \t]*\n\s*/).map((x) => x.trim()));
}
/** Every node named in one object is named in the object it connects to. Returns the faults. */
export function nodeFaults(text) {
  const list = objects(text), faults = [];
  const of = (t) => list.filter((o) => o[0] === t);
  const find = (t, n) => list.find((o) => o[0] === t && o[1] === n);
  const need = (t, n, nodes, why) => { const o = find(t, n); if (!o) return faults.push(why + ': no ' + t + ' ' + n); for (const x of nodes) if (!o.includes(x)) faults.push(why + ': ' + t + ' ' + n + ' lacks node ' + x); };
  const lists = new Map(of('NodeList').map((o) => [o[1], o.slice(2)]));
  for (const b of of('Branch')) {
    const parts = []; for (let i = 3; i + 3 < b.length; i += 4) parts.push(b.slice(i, i + 4));
    parts.forEach(([t, n, a, z], i) => {
      if (t !== 'AirLoopHVAC:OutdoorAirSystem') need(t, n, [a, z], b[1]);
      if (i && parts[i - 1][3] !== a) faults.push(b[1] + ': ' + n + ' does not take the node ' + parts[i - 1][1] + ' left');
    });
  }
  const branchEnds = (name) => { const b = find('Branch', name); if (!b) return (faults.push('no Branch ' + name), []); return [b[5], b[b.length - 1]]; };
  for (const L of of('AirLoopHVAC')) {
    const [, name, ctl, , , branches, , inNode, dOut, dIn, outNode] = L;
    const br = find('BranchList', branches)?.[2];
    const ends = branchEnds(br);
    if (ends[0] !== inNode || ends[1] !== outNode) faults.push(name + ': the supply branch ends are ' + ends + ', the loop says ' + [inNode, outNode]);
    if (ctl) { const c = find('AirLoopHVAC:ControllerList', ctl); if (!c) faults.push(name + ': no controller list'); else for (let i = 2; i < c.length; i += 2) if (!find(c[i], c[i + 1])) faults.push(name + ': no controller ' + c[i + 1]); }
    const sp = of('AirLoopHVAC:SupplyPath').find((o) => o[2] === dIn), rp = of('AirLoopHVAC:ReturnPath').find((o) => o[2] === dOut);
    if (!sp || !rp) { faults.push(name + ': no supply or return path'); continue; }
    const split = find(sp[3], sp[4]), at = rp.indexOf('AirLoopHVAC:ZoneMixer'), made = find(rp[at], rp[at + 1]);
    // MW.1616: a return plenum on the path takes its rooms' returns and hands the mixer one node
    const plenums = []; for (let i = 3; i < at; i += 2) { const q = find(rp[i], rp[i + 1]); if (q) plenums.push(q); else faults.push(name + ': no ' + rp[i + 1]); }
    for (const q of plenums) if (!made?.slice(3).includes(q[4])) faults.push(name + ': the return mixer does not take the plenum outlet ' + q[4]);
    const mix = made && [...made.slice(0, 3), ...made.slice(3).flatMap((x) => plenums.find((q) => q[4] === x)?.slice(6) || [x])];
    if (split?.[2] !== dIn) faults.push(name + ': splitter inlet');
    if (mix?.[2] !== dOut) faults.push(name + ': mixer outlet');
    for (const zin of split?.slice(3) || []) {
      const term = of('AirTerminal:SingleDuct:ConstantVolume:NoReheat').find((o) => o[3] === zin);
      if (!term) { faults.push(name + ': no terminal takes ' + zin); continue; }
      const zout = term[4], adu = of('ZoneHVAC:AirDistributionUnit').find((o) => o[4] === term[1]), con = of('ZoneHVAC:EquipmentConnections').find((o) => o[3] === zout);
      if (adu?.[2] !== zout) faults.push(name + ': distribution unit outlet ' + zout);
      if (!con) { faults.push(name + ': no zone takes ' + zout); continue; }
      if (!mix.slice(3).includes(con[6])) faults.push(name + ': the return mixer does not take ' + con[6]);
      need('ZoneHVAC:EquipmentList', con[2], [adu?.[1]], name);
    }
    if ((mix?.length || 0) !== (split?.length || 0)) faults.push(name + ': as many returns as supplies');
  }
  for (const s of of('AirLoopHVAC:OutdoorAirSystem')) {
    const eq = find('AirLoopHVAC:OutdoorAirSystem:EquipmentList', s[3]), mixer = eq && find('OutdoorAir:Mixer', eq[eq.length - 1]);
    const ctl = find('AirLoopHVAC:ControllerList', s[2]), c = ctl && find('Controller:OutdoorAir', ctl[3]);
    const br = of('Branch').find((b) => b.includes(s[1])), i = br?.indexOf(s[1]);
    if (!mixer || !c || !br) { faults.push(s[1] + ': mixer, controller or branch missing'); continue; }
    const [, , mixed, oaStream, relief, ret] = mixer, a = br[i + 1], z = br[i + 2];
    if (mixed !== z || ret !== a) faults.push(s[1] + ': mixer against the branch');
    if (c[2] !== relief || c[3] !== a || c[4] !== z) faults.push(s[1] + ': controller against the mixer');
    const oaIn = c[5];
    if (!of('OutdoorAir:NodeList').some((o) => o.includes(oaIn))) faults.push(s[1] + ': ' + oaIn + ' is no outdoor node');
    if (eq.length > 4) { const hx = find(eq[2], eq[3]); if (!hx || hx[8] !== oaIn || hx[9] !== oaStream || hx[10] !== relief) faults.push(s[1] + ': heat recovery nodes'); }
    else if (oaStream !== oaIn) faults.push(s[1] + ': the mixer does not take the outdoor node');
  }
  for (const m of of('SetpointManager:MixedAir')) for (const n of lists.get(m[6]) || [m[6]]) if (!of('Branch').some((b) => b.includes(n)) && !of('HeatExchanger:AirToAir:SensibleAndLatent').some((h) => h[9] === n)) faults.push(m[1] + ': setpoint on an unknown node ' + n);
  for (const m of of('SetpointManager:SingleZone:Reheat')) if (!of('ZoneHVAC:EquipmentConnections').some((c) => c[1] === m[5] && c[5] === m[6] && c[3] === m[7])) faults.push(m[1] + ': the control room nodes');
  for (const c of of('Controller:WaterCoil')) if (!list.some((o) => /^Coil:/.test(o[0]) && o.includes(c[6]) && o.includes(c[7]))) faults.push(c[1] + ': not on a coil');
  for (const L of of('PlantLoop')) {
    const [, name, , , op, set] = L, sIn = L[11], sOut = L[12], dIn = L[15], dOut = L[16];
    for (const [branches, conns, a, z] of [[L[13], L[14], sIn, sOut], [L[17], L[18], dIn, dOut]]) {
      const bl = find('BranchList', branches);
      if (!bl) { faults.push(name + ': no branch list'); continue; }
      const all = bl.slice(2), first = branchEnds(all[0]), last = branchEnds(all[all.length - 1]);
      if (first[0] !== a || last[1] !== z) faults.push(name + ': loop side ends ' + [a, z] + ' against ' + [first[0], last[1]]);
      const cl = find('ConnectorList', conns), sp = cl && find('Connector:Splitter', cl[3]), mx = cl && find('Connector:Mixer', cl[5]);
      if (!sp || !mx || sp[2] !== all[0] || mx[2] !== all[all.length - 1] || sp.slice(3).join() !== all.slice(1, -1).join()) faults.push(name + ': splitter or mixer');
    }
    if (set !== sOut || !find('PlantEquipmentOperationSchemes', op)) faults.push(name + ': setpoint node or scheme');
  }
  // no object is named twice
  const seen = new Set();
  for (const o of list) if (!/^(Version|Timestep|Output|GlobalGeometryRules|OutdoorAir:NodeList|SizingPeriod|Output:.*)$/.test(o[0])) { const k = o[0] + '|' + String(o[1]).toUpperCase(); if (seen.has(k)) faults.push('twice: ' + k); seen.add(k); }
  return faults;
}

