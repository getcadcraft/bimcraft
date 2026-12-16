/* SPDX-License-Identifier: Apache-2.0 */
/**
 * host.js — the Low-voltage calculation's adapter for BimCraft (copied from tools/lowvolt/src/lowvolt/hosts/bimcraft.js by tools/lowvolt/sync.mjs). 0.12 EC.5.
 *
 * BimCraft's circuits are FX.480's (elec-circuits.js, res-elec.js: another session's code, imported and read here, never changed). This adapter
 *   reads   panels, circuits, cables and loads with FX.480's own readCircuits / checkCircuits / readDevices, turns them into the exchange format
 *           (elecx/bimcraft.js fromBim; ids = IFC GlobalIds) and shows them in the panel as differences: nothing is taken until the person says so
 *   writes  for circuits the model already has, the breaker rating, conductor size, material and typed length the calculation holds:
 *           the rows of CadCraft_Circuit, and on the circuit's breaker and cable the same property rows FX.480 writes (RatedCurrent;
 *           CrossSectionalArea, Material). One undo step. Names, numbers, poles and which devices a circuit feeds stay BimCraft's; a circuit that
 *           exists only in the calculation is reported, not created (making one needs FX.480's own add-circuit step: its Circuits tab).
 * A build of BimCraft without FX.480 has no elec-circuits.js: the import fails and the buttons say so.
 */
import { fromBim, bimChanges, BIM_FIELDS } from './elecx/bimcraft.js';
import { sizeMm2 } from './elecx/sizes.js';

const MATERIAL_IFC = { cu: 'COPPER', al: 'ALUMINIUM' };
const r6 = (v) => Math.round(v * 1e6) / 1e6;

export function makeHost(api) {
  const t = api.t;
  const load = async () => { try { return { c: await import('../../elec-circuits.js'), d: await import('../../res-elec.js'), u: await import('../../ifc-util.js') }; } catch { throw new Error(t('lowvolt.bim.nocircuits')); } };
  const need = () => { if (!api.model || !api.model.current()) throw new Error(t('lowvolt.bim.nomodel')); };
  /** The model's circuits as an exchange doc. */
  async function readDoc() {
    need();
    const m = await load();
    const raw = api.model.read((w) => { const devices = m.d.readDevices(w), circuits = m.c.readCircuits(w, devices); let checked = []; try { checked = m.c.checkCircuits(w, {}).circuits; } catch { checked = []; } return { devices, circuits, checked }; });
    return fromBim({ ...raw, file: (api.model.current() || {}).name || '', at: new Date().toISOString() });
  }
  return {
    id: 'bimcraft',
    notes: [t('lowvolt.bim.note')],
    command: { name: 'building-demand', label: t('lowvolt.sec.demand'), section: 'demand' },
    actions: [
      { id: 'read', icon: 'box-arrow-in-left', label: t('lowvolt.bim.read'), async run(panel) {
        const doc = await readDoc();
        if (!doc.circuits.length) throw new Error(t('lowvolt.bim.empty'));
        const diffs = panel.offer(doc, BIM_FIELDS, t('lowvolt.bim.model'));
        return t('lowvolt.x.diffs', { n: diffs.length, from: t('lowvolt.bim.model') });
      } },
      { id: 'write', icon: 'box-arrow-right', label: t('lowvolt.bim.write'), async run(panel) {
        const have = await readDoc(), m = await load();
        const plan = bimChanges(panel.exchange(), have);
        const todo = plan.changes.map((x) => ({ guid: x.guid, ch: Object.fromEntries(Object.entries(x.ch).filter(([k]) => ['breakerA', 'size', 'material', 'lengthM'].includes(k))) })).filter((x) => Object.keys(x.ch).length);
        if (!todo.length) return t('lowvolt.bim.nothing') + (plan.onlyThere.length ? ' ' + t('lowvolt.bim.onlythere', { n: plan.onlyThere.length }) : '');
        const r = await api.model.write(t('lowvolt.bim.write.label'), (w) => {
          const all = m.c.readCircuits(w); let n = 0;
          const part = (guid, classes) => { if (!guid) return null; for (const cls of classes) { let list = []; try { list = m.u.ids(w.api, w.mid, cls); } catch { list = []; } for (const id of list) if (w.guidOf(id) === guid) return id; } return null; };
          for (const x of todo) {
            const c = all.find((y) => y.guid === x.guid); if (!c) continue;
            const rows = [];
            if (x.ch.breakerA !== undefined) rows.push(['BreakerA', 'IFCREAL', r6(x.ch.breakerA)]);
            if (x.ch.size !== undefined) rows.push(['Size', 'IFCLABEL', String(x.ch.size)]);
            if (x.ch.material !== undefined) rows.push(['Material', 'IFCLABEL', x.ch.material]);
            if (x.ch.lengthM !== undefined) rows.push(['LengthM', 'IFCREAL', r6(x.ch.lengthM)]);
            w.upsertPset(c.id, m.c.CIRCUIT_PSET, rows);
            const b = part(c.breaker, ['IFCPROTECTIVEDEVICE', 'IFCFLOWCONTROLLER']), k = part(c.cable, ['IFCCABLESEGMENT', 'IFCFLOWSEGMENT']);
            if (b && x.ch.breakerA !== undefined) w.upsertPset(b, 'Pset_ElectricalDeviceCommon', [['RatedCurrent', 'IFCELECTRICCURRENTMEASURE', r6(x.ch.breakerA)]]);
            if (k && (x.ch.size !== undefined || x.ch.material !== undefined)) {
              const mm2 = sizeMm2(x.ch.size !== undefined ? x.ch.size : c.size), mat = x.ch.material !== undefined ? x.ch.material : c.material;
              if (mm2) w.upsertPset(k, 'Pset_CableSegmentTypeConductorSegment', [['CrossSectionalArea', 'IFCAREAMEASURE', Math.round(mm2 * 1e-6 * 1e9) / 1e9], ['Material', 'IFCLABEL', MATERIAL_IFC[mat] || 'COPPER']]);
            }
            if (k && x.ch.lengthM !== undefined) w.upsertQto(k, 'Qto_CableSegmentBaseQuantities', [['Length', 'length', Math.round(x.ch.lengthM * 1000 * 10) / 10]]);
            n++;
          }
          return n;
        });
        return t('lowvolt.bim.written', { n: r.value }) + (plan.onlyThere.length ? ' ' + t('lowvolt.bim.onlythere', { n: plan.onlyThere.length }) : '');
      } },
    ],
  };
}
