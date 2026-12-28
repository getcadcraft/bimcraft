---
title: Work out a junction's psi-value
summary: The extra heat lost where walls, floors and roofs meet or a fixing goes through them, and the coldest inside surface there, from the elements' material layers. A design aid that an engineer or assessor must check.
section: tasks
order: 49.5
keywords: psi, psi-value, thermal bridge, linear thermal transmittance, junction, corner, parapet, fixing, point bridge, chi-value, chi, 3d, frsi, temperature factor, surface temperature, condensation, mould, mold, l2d, heat loss, iso 10211, u-value, detail
---

A U-value describes heat going straight through a wall, roof or floor. Where two of them meet, a little more (or less) is lost than the U-values and areas add up to. The **psi-value** (ψ, in W/(m·K)) is that difference for each meter of junction. Where the difference sits at one spot, such as a fixing through a wall or the corner where three elements meet, it is a **chi-value** (χ, in W/K).

:::warning
This is **a design aid**. The section is idealized and drawn from layer thicknesses alone. **An engineer or assessor must check the result** before it is relied on.
:::

## Work one out

1. Turn on {{ui:Draw}} and select the elements that meet. Hold {{key:Mod}} and click to add to the selection. They need **material layers**. A floor or roof has them when it has a layered type: see [Floors, ceilings and roofs](topic:floors-and-roofs).
2. In the Schedules list, choose the **Envelope** schedule and click {{ui:Junction heat loss (psi)…}}. You do not need to work out the heating and cooling loads first.
3. Choose the {{ui:Junction}}, and check which element is which.
4. Check the **order of the layers**. {{ui:Reverse the order}} turns a list round if the outside is at the wrong end.
5. Check every **conductivity** (λ). A material BimCraft does not know has an empty box: type the maker's figure. An air layer needs an equivalent conductivity (its thickness divided by its resistance).
6. Click {{ui:Work out}}.

Nothing in the model changes, and what you type in the dialog is not kept.

| Junction | Select | Drawn as |
|---|---|---|
| Outside corner | one or two outside walls | a plan section |
| Wall to floor | an outside wall and the floor | a vertical section, heated rooms above and below |
| Wall to flat roof | an outside wall and the roof | a vertical section |
| Inside wall | the outside wall and the inside wall | a plan section |
| Wall to flat roof, with a parapet | an outside wall and the roof | a vertical section, the wall carried on up past the roof |
| Corner of two walls and a flat roof | the outside walls and the roof | a three-dimensional block; no picture |
| Fixing through a wall or roof | the wall or roof | a three-dimensional block around one fixing; no picture |

For a floor or an inside wall, {{ui:How far it goes into the outside wall (mm)}} says how deep it reaches from the wall's inside face. Left empty, it goes through the layers inside the insulation (or half-way into a wall that has none). Enter the outside wall's whole thickness for a slab that runs right through, and 0 for one that only touches the inside face.

For a parapet, {{ui:Parapet height above the roof (mm)}} is 300 when left empty. The roof's layers under its insulation go into the wall as deep as the figure for how far it goes in.

For a fixing, give its diameter and conductivity and where it starts and ends, measured in millimeters from the outside face: 0 starts it at that face, and a negative start lets it stick out into the outside air. {{ui:Fixings per m²}} turns χ into a corrected U-value: U + number × χ.

The two three-dimensional ones take longer to work out, and the window does not respond while they do.

## Read the result

- **ψ on inside dimensions** and **ψ on outside dimensions** are the same heat flow with the elements' lengths measured along different faces. Use the one that matches how your areas are measured. A negative value on outside dimensions is normal at an outside corner.
- **Temperature factor fRsi** = (coldest inside surface − outside) ÷ (inside − outside). The higher it is, the less the risk of condensation and mould. What value is enough depends on the rules that apply to your building.
- The **picture** shows the temperatures in the section, with a ring on the coldest inside point. The three-dimensional ones have no picture.
- A **χ-value** for a corner is what is left after U × area for the three faces and ψ × length for the three edges, on the same dimensions. Use it only together with those ψ-values, which the dialog lists on inside dimensions.

## How it is worked out

Steady heat conduction, in two dimensions for the sections and in three for the corner and the fixing, on a grid that is made finer until the result settles. ψ is the heat flow through the whole section (L2D, per degree) minus U × length for each element, with the same U-values BimCraft works out from layers. A plain wall therefore gives ψ = 0. The method is checked against the two-dimensional validation cases of ISO 10211, and the three-dimensional one against its test case 4.

- Surface resistances for ψ: inside 0.13 (sideways), 0.10 (heat going up) or 0.17 (going down) m²K/W, outside 0.04. For the surface temperature: inside 0.25, as ISO 13788 uses for condensation and mould.
- The section is cut 1 m, or three wall thicknesses, from the junction.
- At a corner, or where a wall meets a roof, the layers outside the main insulation (the layer with the most resistance) wrap round and the insulation stays continuous. A real detail may differ.
- A floor or inside wall goes into the outside wall with all its layers.
- At a parapet the wall runs up with all its layers and the roof stops against it. No upstand or capping is drawn.
- A round fixing is taken as a square one with the same area of cross-section. Air gaps round it are not modelled.

## What it leaves out

Ground floors (the soil), floors over the open air, pitched roofs, window and door reveals, studs and other repeating bridges, other three-way junctions, and the requirements of any country. The psi- and chi-values are not added to the heating and cooling loads.

See also [Estimate heating and cooling loads](topic:heating-and-cooling-loads).
