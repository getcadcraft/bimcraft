---
title: Embodied carbon and costs on the schedule
summary: Add up the embodied carbon of the model from an open, editable factor table, and spread prices over the 4D schedule into a cost and cash-flow curve. Both start from values you type or import.
section: tasks
order: 39
keywords: classification sums, cost by code, uniclass, omniclass, resources, labor, material resource, cost versions, baseline, compare cost plans, embodied carbon, carbon, co2, kgco2e, emissions, factor table, epd, 5d, cost, cash flow, s curve, schedule cost, prices, takeoff prices, time-related cost, preliminaries, site cabins, crane, supervision, month table, ifc cost schedule, work schedule, price list, xlsx price list, spreadsheet prices, waste, waste factor, chapter, estimate by chapter, column guess
---

## Embodied carbon

On the **Energy/Cost** tab of the right panel, open **Embodied carbon**. Each element's quantity (volume, area or length) is multiplied by a factor from the table, by life-cycle module: the product stage is required, transport and waste are optional. Totals come by material, class and storey, and per square meter of floor. Where the file states no volume, a circle or hollow circle section and a round hole are worked out from the true circle; other shapes are measured from the drawn shape.

**The factor table is yours.** The rows that come with BimCraft are generic starter values of the right order of magnitude. They are not from a database, are marked unchecked, and need replacing with the source you use (an EPD, a national database, or your firm's figures). Edit rows in the pane, or import and export the table as CSV or JSON. Rows you add override the starter row with the same id. The table is saved in the model.

Elements with no match, or with no quantity, are listed as Problems rather than counted as zero.

## Costs on the 4D schedule

On the **Energy/Cost** tab of the right panel, open **Costs over the 4D schedule** (load the schedule in **4D schedule** first). Give it prices (type them, import a CSV or JSON, or bring TakeoffCraft's lines), map each price to model materials with keywords, and it prices every task's elements. A task's cost is spread over its start to finish days (even, or front or back loaded), and the pane draws the cumulative cash-flow curve by day, week or month, with cost by stage and package and what is planned against what is built on a date. CSV out. Nothing is priced until you give prices: none are shipped.

A family's dialog shows what its placed elements add up to at these prices: see [What a family adds up to](topic:families#what-a-family-adds-up-to).

## Price lists from a spreadsheet

This section, **Waste** and **By chapter** are in the lab build.

Under **Price table**, press **Open price list (XLSX or CSV)** and choose the list your office keeps, as it is. A CSV may use commas, semicolons or tabs, and decimal commas or points; both are detected. A box shows the first ten rows with a choice above each column: **Article number**, **Text**, **Unit**, **Unit price**, **Chapter**, **Waste %** or **Keywords**. The program guesses them from the heading words (in the languages of the app) and, when there are no headings, from what the columns hold: a column of numbers with two decimals is the price, a short repeating word is the unit. Change any column, choose another **Sheet** if the workbook has several, or set the **First data row**, then press **OK**. The columns you chose are remembered for the next list with the same headings.

Rows with no price are skipped and counted in the message. A row whose unit is not one the program knows (m3, m2, m, kg, item, and the feet and yard units) is not read and is counted too. The price is read as the material price per unit; a kg price also needs a density, so give it in the table after reading. The words in the text column become the keywords that map the price to the model, unless there is a **Keywords** column (separate words with a bar). Edit the keywords afterwards if the model's materials are named differently. A family size can instead have a [cost recipe](topic:families#the-cost-recipe-of-a-size), a list of the price rows one element takes; such elements are priced by it, not by the keywords.

## Waste

Each price has a **Waste %** box in the price table (0 by default, or the list's own column). The bought quantity is the model quantity times (1 + waste); the lines under **By price** show the model quantity, the waste and the bought quantity. Waste adds to the **material** price only. Labor is priced on the model quantity, and time lines have no waste. Setting 10 % on a price whose price is all material raises that line by a tenth.

## By chapter

Type a **Chapter** on a price, for example `03.20 Masonry`: a code, then the title. A dot or a dash in the code splits the levels (up to three), so `03.20` sits under `03`. After **Cost the schedule**, **By chapter** shows a tree with a subtotal and a share of the total for each chapter; each chapter folds. Prices with no chapter, and the time lines, are under **No chapter**, so the chapters add up to the total. **Export estimate (CSV)** and **Export estimate (XLSX)** write the chapter row, its lines, then its subtotal, in that order, and the total last. The chapter and the waste are kept in the model with the price table; a copy opened by an older version drops the chapter and keeps the rest.

The same price table also prices the difference between two versions of the model: [Compare two versions of a model](topic:compare-versions) shows cost before, now and difference (in the lab, 0.16).

## Costs that run with time

Cabins, a crane or supervision cost money for as long as the work lasts. This is in the lab build, as are the month table and the IFC export below. In **Costs over the 4D schedule**, under **Costs that run with time**, give each one a name, a rate, and what the rate is per: **Day**, **Working day**, **Week** or **Month**. Then say what it runs over: the whole schedule, chosen tasks, a stage or a work package.

The cost is the rate times the time from the earliest start to the latest finish of those tasks, worked out from the schedule loaded at that moment. If a task slips and you load the new schedule, the line costs more without being edited. Weeks and months can be fractions: 10 days is 10/7 weeks, and a month counts as a calendar month. Working days are Monday to Friday; holidays are not read. A time line spreads evenly over its span (over the working days only, for a working-day rate); the choice of spread for task costs does not apply to it.

Time lines are saved in the model as soon as you add, change or delete them, one undo step each. A line whose tasks are not in the schedule says so and is not priced.

### Try it

You need an open model and no prices.

1. In **4D schedule**, open a CSV with the header `Task,Start,Finish,Field,Value` and, on the next line, `Works,2026-11-02,2027-01-10,Class,IfcWall`.
2. In **Costs over the 4D schedule**, add a line named **Site cabins**, rate **400**, per **Week**, over the whole schedule.
3. Click **Cost the schedule**. The total is 4,000.00 (70 days, so 10 weeks), and **By month** shows November, December and January.
4. Change the finish in the CSV to `2027-01-24`, open it again and cost it again. The total is 4,800.00, and you have not touched the line.

## The month table

Under the curve, **By month** lists each month with its cost, the running total, and how much of it is model lines and how much time lines. Cost that is priced but in no task has no date: it is a last row of its own, so the running total ends at the plan's total. **Export costs (CSV)** has the same rows.

## By classification code

When the project uses a classification system (switch one on in **Project classification**), the estimate also has a heading **By classification code**. Each element takes its own code, else its type's code, else the project default; the cost of every priced line goes under that code, and the codes sit under their parent levels (for Uniclass, Ss_25_10 is under Ss_25 under Ss). Elements with no code, and the costs that run with time, are under **No code**. The subtotals and No code add up to the By price total to the cent. With several systems in use, a list picks which one is shown; each adds up to the same total. With no system in use there is one line saying so and nothing else changes.

**Export estimate (XLSX)** gains one more sheet per system in use, with the same columns, and the estimate sheet gets one column per system at the right end: the code of the line when every element of that price shares one, or "varies" when they differ. The CSV gets the same columns. Cost the schedule again after you change a code.

## The cost plan and schedule in IFC

At the foot of the section, **Export IFC** writes a copy of the model as IFC4 or IFC 4.3; the open model is not changed. Tick **Cost plan and schedule** (off until you tick it) and the copy also carries a cost schedule, with one cost item for each price line and time line tied to its elements or tasks, and a work schedule with your tasks, their dates and their elements. It carries your price table and time lines too, so anyone you send it to can read your rates.

Opening a file that has a work schedule brings its tasks into the **4D schedule** without a CSV. When the file also has your price table, the prices and time lines come back as they were. A file with a cost schedule but no price table gives its cost items as fixed amounts, since the unit prices behind them cannot be recovered; importing prices replaces them. Models in IFC2x3 cannot carry the plan.

Each price-table cost item also carries a **material resource** (the material rate with waste, per unit) and a **labor resource** (the labor rate per unit), each with the item's quantity, so that material plus labor add up to the item's amount. A price with no labor rate has no labor resource; time lines and fixed amounts have none. Opening the file again reads the plan as before: resources are not counted as elements. Cost schedules made by other programs have not been tried.

## Versions, baseline and Compare

**Versions** keeps the cost plan as it is now. Cost the schedule, type a name and press **Save version**: the name, the date, your prices and time lines, the cost of every task, the points of the curve, the month table and the priced lines are kept as they were. A version is a frozen result, so it does not change when the model or the schedule changes later. Up to 20 versions are kept; when the limit is reached the box says so and you delete one first. Versions are kept in the model file beside your price table (one undo step each). They are not written to the cost-plan IFC copy, which carries the present plan only. A file opened in an older build shows its cost plan as before and ignores them.

**Set as baseline** shows one version behind the curve as a second, lighter dashed line on the same axes (the axes grow to hold both). The month table gains **Baseline** and **Difference** columns and a Total row, and the CSV export gains the same two columns. Differences are worked in whole cents, so the months add up to the total difference exactly. If the baseline is in another currency than the present prices, nothing is drawn and the reason is shown.

**Compare** takes two versions, or one version and the present plan. It lists the lines added and removed, lines repriced (the unit price changed), lines whose quantity changed (the model changed), tasks whose dates moved, tasks added or removed, and the totals per month side by side with the difference. **Export comparison (CSV)** writes the same rows. Two versions in different currencies are not compared.

Not tried: several thousand lines in one version, and versions across a change of currency.

## Costs as colors

{{ui:Tools}} › {{ui:Status and cost…}} colors the model by cost on a chosen day, from these prices or from a status file: see [Status, cost and dates from another system](topic:4d-schedule#status-cost-and-dates-from-another-system).

## Currency

A price table can say what currency its prices are in (three letters, such as USD or EUR). The 5D pane has a box for it, it is kept in the file with the prices, and JSON exports carry it. A table made before this, or one where you left it empty, has no currency: its costs are shown as USD, the shell's default, and the pane and the running totals say so. Nothing is converted between currencies.
