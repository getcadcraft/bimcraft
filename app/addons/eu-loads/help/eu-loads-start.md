---
title: European heating and cooling loads: getting started
summary: Work out each room's design heat load by the EN 12831-1 method and its cooling peak, with the hour it falls in, by an hourly model after EN ISO 52016-1. You supply your country's national values and a weather file. A design aid, not a certificate.
section: start
order: 1
keywords: heating load, cooling load, heat loss, EN 12831, EN ISO 52016, hourly, thermal zone, national annex, country, weather file, EPW, design temperature, U-value, thermal bridge, ventilation, infiltration, heat recovery, blind, shading, latent, humidity, coincident peak, radiator, fan coil, kW, W/m², kWh, add-on
---

## What you'll do

1. Switch the add-on on in {{ui:Settings}} › {{ui:Add-ons}}, then open the **European loads** tab.
2. Under **Country and national values**, choose the country. Type the values marked **You supply** from your national annex. Six of them are needed before the design heat load can be worked out; the panel names the ones still missing.
3. Under **Weather and design temperatures**, choose the weather file (.epw) for the place. The panel shows its station, height, data period and source. If your annex gives the outside design temperature, type it; otherwise the file's own figure is used and the report says so.
4. Under **Room inputs for the whole building**, set the set-points, people, lighting, equipment, outside air, glazing and blinds.
5. Press **Calculate**. Each room gets a design heat load in kW and W/m², a cooling peak with its date and hour, and heating and cooling needs in kWh a year. The last row is the building.
6. Pick a room in the table, or select it in the model. You see which elements lose how much heat, and what the cooling peak is made of: sun through the glazing, people and equipment, outside air, the walls and roof, and what the structure gives back.

## Your country's values

No national annex value comes with the add-on. A national annex is part of a standard that is sold, and nobody at CadCraft has checked one against its source, so none is offered as if it were checked. Each value shows where it came from:

- **You supply**: empty until you type it from your annex.
- **European default, confirm it**: one of four defaults of the European standard that are published openly. Check it against your annex.
- **Typed by you** or **Changed by you**: your value. The report lists it.

**Keep as my values for this country** remembers what you typed, in this browser, so the next project in the same country starts from it.

## One model, another country

Change the country and choose that place's weather file, then calculate again. Nothing is redrawn. Each report names the country, the values and the weather file it was made with.

## The building's peak

Rooms peak at different hours: an east room in the morning, a west room in the afternoon. The building row shows the largest load of all rooms taken at the same hour, with its date and hour. That is the figure for central cooling plant. The sum of the rooms' own peaks is shown beside it and is larger.

## Blinds

Pick a room and press **Compare with the outside blind closed**. The panel shows how much sun the glazing lets in at the peak with and without the blind, and what the peak becomes. To keep it, set the room's own **Outside blind** input.

## When something changes

Any change to the model or to an input marks the results **out of date**. They stay on screen, struck through, until you press **Calculate again**. All results are marked, not only the rooms the change touched.

## Using the results

**Room schedule as CSV** and **Printable report** give the schedule and every value the calculation used. **Save the loads on the rooms** writes each room's design heat load and cooling peak into the model as properties of the room, so they show in Properties and travel with the IFC file. There is no radiator or fan coil picker yet: you choose equipment from these figures.

## Limits

- The whole model is one building and one ventilation zone.
- In the hourly run each room is its own zone, and neighbouring rooms are taken at the same temperature.
- Floors on the ground are treated as slabs on the ground.
- No shading by overhangs or other buildings is counted, only a blind.
- Thermal mass is one figure for outside constructions and one for inside ones.
- Peaks are those of the weather file's year and of its hottest day. A typical year is not an extreme one.
- Not reviewed by a chartered engineer. Check every result before sizing equipment.
