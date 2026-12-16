/* SPDX-License-Identifier: Apache-2.0 */
/* Written by tools/bimcraft-test/famcat-sync.mjs from family-categories.json: edit the JSON, then run the script. */
export default {
 "format": "cadcraft-family-categories",
 "version": 1,
 "note": "Built-in family categories. Add a row to extend: key (lowercase, digits, underscore), name (a text key famcat.<key> in lang/en.json), ifc.class + ifc.predefined (an IFC 4.3 class and one of its predefined types), library (the Library upload category key from libitem.js CATEGORIES that fits), kind (door|window|furniture|fixture|generic: the older family kind), hosting (wall|face|level|vertical|free), prefer (ceiling: face hosting looks for the ceiling first), height (mm, mounting height for vertical hosting), plan (cut|hidden), section (true|false). Then run: node tools/bimcraft-test/famcat-sync.mjs",
 "categories": [
  {
   "key": "generic",
   "name": "famcat.generic",
   "ifc": {
    "class": "IfcBuildingElementProxy",
    "predefined": "NOTDEFINED"
   },
   "kind": "generic",
   "hosting": "level",
   "plan": "cut",
   "section": true,
   "library": "other/other"
  },
  {
   "key": "door",
   "name": "famcat.door",
   "ifc": {
    "class": "IfcDoor",
    "predefined": "DOOR"
   },
   "kind": "door",
   "hosting": "wall",
   "plan": "cut",
   "section": true,
   "library": "openings/doors"
  },
  {
   "key": "window",
   "name": "famcat.window",
   "ifc": {
    "class": "IfcWindow",
    "predefined": "WINDOW"
   },
   "kind": "window",
   "hosting": "wall",
   "plan": "cut",
   "section": true,
   "library": "openings/windows"
  },
  {
   "key": "furniture",
   "name": "famcat.furniture",
   "ifc": {
    "class": "IfcFurniture",
    "predefined": "NOTDEFINED"
   },
   "kind": "furniture",
   "hosting": "level",
   "plan": "cut",
   "section": true,
   "library": "furniture/other"
  },
  {
   "key": "casework",
   "name": "famcat.casework",
   "ifc": {
    "class": "IfcFurniture",
    "predefined": "NOTDEFINED"
   },
   "kind": "furniture",
   "hosting": "level",
   "plan": "cut",
   "section": true,
   "library": "casework/base"
  },
  {
   "key": "appliance",
   "name": "famcat.appliance",
   "ifc": {
    "class": "IfcElectricAppliance",
    "predefined": "NOTDEFINED"
   },
   "kind": "furniture",
   "hosting": "level",
   "plan": "cut",
   "section": true,
   "library": "appliances/residential"
  },
  {
   "key": "plumbing_fixture",
   "name": "famcat.plumbing_fixture",
   "ifc": {
    "class": "IfcSanitaryTerminal",
    "predefined": "NOTDEFINED"
   },
   "kind": "fixture",
   "hosting": "level",
   "plan": "cut",
   "section": true,
   "library": "plumbing/fixtures"
  },
  {
   "key": "plumbing_equipment",
   "name": "famcat.plumbing_equipment",
   "ifc": {
    "class": "IfcPump",
    "predefined": "NOTDEFINED"
   },
   "kind": "generic",
   "hosting": "level",
   "plan": "cut",
   "section": true,
   "library": "plumbing/equipment"
  },
  {
   "key": "lighting",
   "name": "famcat.lighting",
   "ifc": {
    "class": "IfcLightFixture",
    "predefined": "NOTDEFINED"
   },
   "kind": "generic",
   "hosting": "face",
   "plan": "cut",
   "section": true,
   "prefer": "ceiling",
   "library": "fixtures/lighting"
  },
  {
   "key": "electrical_equipment",
   "name": "famcat.electrical_equipment",
   "ifc": {
    "class": "IfcElectricDistributionBoard",
    "predefined": "DISTRIBUTIONBOARD"
   },
   "kind": "generic",
   "hosting": "vertical",
   "plan": "cut",
   "section": true,
   "height": 1500,
   "library": "electrical/equipment"
  },
  {
   "key": "electrical_fixture",
   "name": "famcat.electrical_fixture",
   "ifc": {
    "class": "IfcOutlet",
    "predefined": "POWEROUTLET"
   },
   "kind": "generic",
   "hosting": "vertical",
   "plan": "cut",
   "section": true,
   "height": 400,
   "library": "electrical/fixtures"
  },
  {
   "key": "fire_alarm",
   "name": "famcat.fire_alarm",
   "ifc": {
    "class": "IfcAlarm",
    "predefined": "NOTDEFINED"
   },
   "kind": "generic",
   "hosting": "vertical",
   "plan": "cut",
   "section": true,
   "height": 1200,
   "library": "electrical/equipment"
  },
  {
   "key": "sprinkler",
   "name": "famcat.sprinkler",
   "ifc": {
    "class": "IfcFireSuppressionTerminal",
    "predefined": "SPRINKLER"
   },
   "kind": "generic",
   "hosting": "face",
   "plan": "cut",
   "section": true,
   "prefer": "ceiling",
   "library": "plumbing/equipment"
  },
  {
   "key": "air_terminal",
   "name": "famcat.air_terminal",
   "ifc": {
    "class": "IfcAirTerminal",
    "predefined": "DIFFUSER"
   },
   "kind": "generic",
   "hosting": "face",
   "plan": "cut",
   "section": true,
   "prefer": "ceiling",
   "library": "mechanical/parts"
  },
  {
   "key": "mechanical_equipment",
   "name": "famcat.mechanical_equipment",
   "ifc": {
    "class": "IfcUnitaryEquipment",
    "predefined": "NOTDEFINED"
   },
   "kind": "generic",
   "hosting": "level",
   "plan": "cut",
   "section": true,
   "library": "mechanical/equipment"
  },
  {
   "key": "structural_column",
   "name": "famcat.structural_column",
   "ifc": {
    "class": "IfcColumn",
    "predefined": "COLUMN"
   },
   "kind": "generic",
   "hosting": "level",
   "plan": "cut",
   "section": true,
   "library": "structural/steel"
  },
  {
   "key": "structural_framing",
   "name": "famcat.structural_framing",
   "ifc": {
    "class": "IfcBeam",
    "predefined": "BEAM"
   },
   "kind": "generic",
   "hosting": "free",
   "plan": "cut",
   "section": true,
   "library": "structural/steel"
  },
  {
   "key": "structural_brace",
   "name": "famcat.structural_brace",
   "ifc": {
    "class": "IfcMember",
    "predefined": "BRACE"
   },
   "kind": "generic",
   "hosting": "free",
   "plan": "cut",
   "section": true,
   "library": "structural/steel"
  },
  {
   "key": "structural_foundation",
   "name": "famcat.structural_foundation",
   "ifc": {
    "class": "IfcFooting",
    "predefined": "PAD_FOOTING"
   },
   "kind": "generic",
   "hosting": "level",
   "plan": "cut",
   "section": true,
   "library": "structural/steel"
  },
  {
   "key": "specialty_equipment",
   "name": "famcat.specialty_equipment",
   "ifc": {
    "class": "IfcFurnishingElement",
    "predefined": "NOTDEFINED"
   },
   "kind": "furniture",
   "hosting": "level",
   "plan": "cut",
   "section": true,
   "library": "other/other"
  },
  {
   "key": "signage",
   "name": "famcat.signage",
   "ifc": {
    "class": "IfcSign",
    "predefined": "NOTDEFINED"
   },
   "kind": "generic",
   "hosting": "vertical",
   "plan": "cut",
   "section": true,
   "height": 1500,
   "library": "symbols/annotation"
  },
  {
   "key": "site",
   "name": "famcat.site",
   "ifc": {
    "class": "IfcGeographicElement",
    "predefined": "NOTDEFINED"
   },
   "kind": "generic",
   "hosting": "level",
   "plan": "cut",
   "section": true,
   "library": "site/landscape"
  },
  {
   "key": "planting",
   "name": "famcat.planting",
   "ifc": {
    "class": "IfcGeographicElement",
    "predefined": "VEGETATION"
   },
   "kind": "generic",
   "hosting": "level",
   "plan": "cut",
   "section": true,
   "library": "site/landscape"
  },
  {
   "key": "entourage",
   "name": "famcat.entourage",
   "ifc": {
    "class": "IfcBuildingElementProxy",
    "predefined": "NOTDEFINED"
   },
   "kind": "generic",
   "hosting": "level",
   "plan": "cut",
   "section": true,
   "library": "people/entourage"
  },
  {
   "key": "annotation_head",
   "name": "famcat.annotation_head",
   "ifc": {
    "class": "IfcBuildingElementProxy",
    "predefined": "NOTDEFINED"
   },
   "kind": "generic",
   "hosting": "level",
   "plan": "cut",
   "section": false,
   "library": "other/other"
  },
  {
   "key": "annotation_tag",
   "name": "famcat.annotation_tag",
   "ifc": {
    "class": "IfcBuildingElementProxy",
    "predefined": "NOTDEFINED"
   },
   "kind": "generic",
   "hosting": "level",
   "plan": "cut",
   "section": false,
   "library": "other/other"
  },
  {
   "key": "annotation_symbol",
   "name": "famcat.annotation_symbol",
   "ifc": {
    "class": "IfcBuildingElementProxy",
    "predefined": "NOTDEFINED"
   },
   "kind": "generic",
   "hosting": "level",
   "plan": "cut",
   "section": false,
   "library": "symbols/annotation"
  }
 ]
};
