/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: IFC class names and file data; the words a person reads come from lang/en.json (industry.cityjson.*). */
/**
 * cityjson-classes.js: which IFC4 class a CityJSON city object type (1.0, 1.1 and 2.0) comes in as, and the rows of its attribute
 * property set (MW.1063). Written from the public CityJSON specification and the IFC4 schema; DOM-free.
 *   cityjsonClass(type)  → { ifc, predef, otype, known } for a city object type; an extension type ("+Name") and anything unlisted is a proxy, known false
 *   surfaceClass(kind)   → { ifc, predef, word } for a semantic surface kind of a building (walls, roof, ground ...)
 *   cityRows(id, attrs, type) → [[name, text]] the rows of CadCraft_CityModel: cleaned, at most 60 rows, names 100 and values 250 characters
 * Only classes the BimCraft reader and the IFC4 reader (web-ifc) take: IfcCivilElement, IfcGeographicElement, IfcFurnishingElement,
 * IfcBuildingElementProxy, IfcWall, IfcRoof, IfcSlab. Each lists the attributes after ObjectType in `tail`: 'predef' = PredefinedType follows Tag.
 */
export const IFC_TAIL = { IFCCIVILELEMENT: '', IFCFURNISHINGELEMENT: '', IFCGEOGRAPHICELEMENT: 'predef', IFCBUILDINGELEMENTPROXY: 'predef', IFCWALL: 'predef', IFCROOF: 'predef', IFCSLAB: 'predef' };

const CIVIL = ['Road', 'Railway', 'TransportSquare', 'Waterway', 'Bridge', 'BridgePart', 'BridgeInstallation', 'BridgeConstructiveElement', 'BridgeRoom',
  'Tunnel', 'TunnelPart', 'TunnelInstallation', 'TunnelConstructiveElement', 'TunnelHollowSpace'];
const TABLE = new Map();
for (const t of CIVIL) TABLE.set(t, { ifc: 'IFCCIVILELEMENT', predef: null, otype: t });
for (const t of ['CityFurniture', 'BridgeFurniture', 'TunnelFurniture', 'BuildingFurniture']) TABLE.set(t, { ifc: 'IFCFURNISHINGELEMENT', predef: null, otype: t });
TABLE.set('WaterBody', { ifc: 'IFCGEOGRAPHICELEMENT', predef: '.USERDEFINED.', otype: 'WATER' });
TABLE.set('PlantCover', { ifc: 'IFCGEOGRAPHICELEMENT', predef: '.USERDEFINED.', otype: 'VEGETATION' });
TABLE.set('SolitaryVegetationObject', { ifc: 'IFCGEOGRAPHICELEMENT', predef: '.USERDEFINED.', otype: 'VEGETATION' });
TABLE.set('LandUse', { ifc: 'IFCGEOGRAPHICELEMENT', predef: '.USERDEFINED.', otype: 'LANDUSE' });
TABLE.set('TINRelief', { ifc: 'IFCGEOGRAPHICELEMENT', predef: '.TERRAIN.', otype: 'TERRAIN' });
for (const t of ['Building', 'BuildingPart', 'BuildingInstallation', 'BuildingConstructiveElement', 'BuildingStorey', 'BuildingRoom', 'BuildingUnit', 'OtherConstruction', 'GenericCityObject', 'CityObjectGroup'])
  TABLE.set(t, { ifc: 'IFCBUILDINGELEMENTPROXY', predef: null, otype: t });

export function cityjsonClass(type) {
  const t = String(type ?? '');
  const e = TABLE.get(t);
  return e ? { ...e, known: true } : { ifc: 'IFCBUILDINGELEMENTPROXY', predef: null, otype: t.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 60), known: false };
}
export const CITYJSON_TYPES = [...TABLE.keys()];

const SURF = { WallSurface: ['IFCWALL', null, 'walls'], OuterWallSurface: ['IFCWALL', null, 'walls'], InteriorWallSurface: ['IFCWALL', null, 'interior walls'],
  RoofSurface: ['IFCROOF', null, 'roof'], GroundSurface: ['IFCSLAB', '.BASESLAB.', 'ground'], FloorSurface: ['IFCSLAB', '.FLOOR.', 'floor'] };
export function surfaceClass(kind) {
  const e = SURF[kind];
  return e ? { ifc: e[0], predef: e[1], word: e[2], kind } : { ifc: 'IFCBUILDINGELEMENTPROXY', predef: null, word: String(kind || 'surfaces').replace(/Surface$/, '').toLowerCase() || 'surfaces', kind: kind || '' };
}

const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
/** The rows of the CadCraft_CityModel property set: the id (and type when given), then the attributes. */
export function cityRows(id, attrs, type) {
  const head = [['id', id]]; if (type) head.push(['type', type]);
  return [...head, ...Object.entries(attrs || {})].slice(0, 60).filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => [clean(k, 100), clean(typeof v === 'object' ? JSON.stringify(v) : v, 250)]);
}
