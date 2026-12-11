---
title: Development appraisal
summary: Set the areas of a massing option, or of the model, against your own rates and see what it costs, what it is worth, the profit and the land price that breaks even.
section: tasks
order: 23
keywords: appraisal, development appraisal, pro forma, feasibility, residual, residual land value, land value, land price, profit, profit on cost, yield, rent, sale price, build cost, break even, massing option, compare, rates, csv
---

## What you'll do

Load your own rates once and read, for each massing option: the cost to build, the value, the profit, and the most you could pay for the land.

{{ui:Development appraisal}} is a simple appraisal from typed figures: not a month-by-month cash flow and not advice.

## Open it

- Choose {{ui:Development appraisal…}} in the Tools menu (or search the commands for appraisal), or
- choose {{ui:Appraisal}} on a row of {{ui:Massing options in the model}} to open it for that option.

## Steps

1. Under {{ui:Areas from}}, pick a [kept massing option](topic:massing-options), or the model's drawn areas or rooms.
2. Check {{ui:Net share of gross, %}}. It starts at the room program's usable share. Net area is what is sold or let.
3. For each use, type {{ui:Build per m²}}, then either {{ui:Sale per m²}}, or {{ui:Rent per m² a year}} with a {{ui:Yield, %}}. If you type a sale price, the rent is not used.
4. Type the {{ui:Land price}}, the percentages, the yearly finance rate and the number of months. A currency symbol is whatever text you type; it starts empty.
5. Read the results. {{ui:Compare with…}} puts a second option beside the first.

No rate, price or percentage comes with BimCraft. A use that lacks a rate is named and left out of every total, cost and value alike. A typed 0 counts as a figure. An empty percentage or number of months counts as nothing, and the panel says which. With no land price there is no finance, total cost or profit, but the break-even land price is still shown.

## The sums

- Build cost = build per m² × gross area.
- Value = sale per m² × net area, or rent per m² a year × net area ÷ yield.
- Fees, other costs and contingency are percentages of the build cost.
- Finance = (land + half of build, fees, other costs and contingency) × yearly rate × months ÷ 12. It is a simple charge, not compounded.
- Profit = value − total cost. Profit on cost = profit ÷ total cost.
- Break-even land price = the land price at which the profit is 0, with the finance on the land included. Below zero means the scheme loses money even with free land.

## More than one use

A massing option has one use. To have several, tick {{ui:Split an option's area into uses from the room program}} and type a use beside each room. The option's area is shared out in the proportions of the room areas in the [room program](topic:massing-options) as it is typed now. Rooms with no use stay under the option's own use.

From the model: areas drawn with the [Area tool](topic:areas-and-area-boundaries) are grouped by their type (or name). Gross building areas give the gross area and Rentable areas the net. With no drawn areas, rooms are grouped by name. Where only one of gross and net is known, the other is worked out with the net share.

## Your figures

The figures are kept in this browser, for every model you open in it. They are never written into the model, the saved file or a shared session. On another computer or browser, load your rates from a CSV.

- {{ui:Save rates as CSV}} writes the columns `use, build_per_m2, sale_per_m2, rent_per_m2_year, yield_pct`.
- {{ui:Load rates from CSV}} reads that file. It replaces the rates of the uses named in it.
- {{ui:Clear rates}} forgets every rate.

{{ui:Print…}} and {{ui:Save CSV}} give the whole appraisal: every input, the areas, the results and the sums used.

## Good to know

- Areas and rates are in square meters, also when the model shows feet and inches.
- Tax, phases and a month-by-month cash flow are not part of it.
