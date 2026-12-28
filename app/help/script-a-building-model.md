---
title: Script a building model
summary: With no window, from a shell, JavaScript or Python, open an IFC model, find elements, read their properties, check it against an IDS, ask one line for a table or a sum, edit it and save or export it.
section: tasks
order: 61
keywords: script, scripting, command line, shell, cli, headless, no window, library, javascript, node, python, ifc, ids, check, query, eval, sum, report, batch, automation, checkIds, props, export, exit code
---

## What you'll do

Run BimCraft's own code on a model file without opening a window: find elements, check an IDS, work out a number, change something and save.

## Before you start

- You need Node.js 20.19 or newer. Python examples also need Python 3.8 or newer.
- The package is built from the CadCraft repository: `node tools/mcp/pack.mjs` makes a folder that `npm install <folder>` accepts. It is not on a package registry.
- For Python, put `cadcraft.py` (in `lib/python` of the repository) beside your script, and set the environment variable `CADCRAFT_MCP` to the server's command, for example `node /path/to/package/mcp/server.mjs`.
- The examples use the sample house saved as `house.ifc` and an IDS file `rules.ids` with three specifications: walls need a fire rating, doors need a name, columns need a name.

## In a shell

Find walls, read one element, and check the model:

```sh
cadcraft query house.ifc --class IfcWall --limit 3
cadcraft props house.ifc '09PEepFfD64vJu8$1r96$9'
cadcraft ids house.ifc rules.ids --html report.html --xlsx report.xlsx
```

`cadcraft ids` lists each specification with its applicable, passed and failed objects, then the failing objects by GlobalId, name and reason. Several models and several IDS files can be given in one call; each report then carries both names. `--only failed` leaves out what passed, `--csv` writes the failures as a table and `--json` writes everything. The HTML and XLSX reports are the ones {{ui:Save report}} writes in the window (see [Check a model against an IDS](topic:check-against-ids)).

The exit code is 0 when every specification passed, 1 when one failed and 2 when a file could not be read.

Ask one line for a table or a number:

```sh
cadcraft eval house.ifc "select level, count, sum area from walls group by level"
cadcraft eval house.ifc "sum(walls.area) / count(spaces)"
cadcraft eval house.ifc "select name, level from doors order by name" --csv
```

Change one thing, save a copy and plot a level:

```sh
cadcraft bim --step element_set 'guid=09PEepFfD64vJu8$1r96$9' attribute=Name value="Garden wall" --from house.ifc -o edited.ifc
cadcraft plot edited.ifc level1.pdf --level "Level 1"
```

## The line you can ask

A line that starts with `select` is the window's query language:

`select <columns> from <kind> [join <kind> on host|contains|level|type|room] [where <conditions>] [group by <columns>] [order by <column>] [limit n]`

Any other line is a plain sum. It is arithmetic (`+ - * / ^`, brackets, `round`, `min`, `max` and the other functions of parameter expressions) over:

- `count(walls)` or `count(walls where height > 2.5 m)`
- `sum(walls.area)`, `avg(…)`, `min(…)`, `max(…)`, each also with `where`

Columns and kinds are the query language's. `spaces` or `rooms` means the rooms. Lengths, areas and volumes are in metres, square metres and cubic metres, so a number you type in a sum has no unit. When a line cannot be read, the message names the line and column, and the exit code is 2.

## In JavaScript

`open()` returns the model with `query`, `props`, `checkIds`, `eval`, `edit` and `save`. Each runs the tool of the same job that AI assistants use, and `call()` still runs any tool by name.

```js
import { open } from '@getcadcraft/mcp';

const model = await open('house.ifc');
const walls = await model.query({ class: 'IfcWall' });
const one = await model.props(walls.elements[0].id);
console.log(walls.total, one.class);

const check = await model.checkIds('rules.ids');
console.log(check.failed, check.failingObjects);

const table = await model.eval('sum(walls.area) / count(spaces)');
console.log(table.rows[0][0]);

await model.edit([{ tool: 'element_set', args: { guid: walls.elements[0].guid, attribute: 'Name', value: 'Garden wall' } }]);
await model.save('edited-js.ifc', { overwrite: true });
await model.close();
```

## In Python

`cadcraft.open()` gives the same names.

```python
import cadcraft

with cadcraft.open('house.ifc') as model:
    walls = model.query(cls='IfcWall')
    one = model.props(walls['elements'][0]['id'])
    print(walls['total'], one['class'])

    check = model.checkIds('rules.ids')
    print(check['failed'], check['failingObjects'])

    table = model.eval('sum(walls.area) / count(spaces)')
    print(table['rows'][0][0])

    model.edit([{'tool': 'element_set', 'args': {'guid': walls['elements'][0]['guid'], 'attribute': 'Name', 'value': 'Garden wall'}}])
    model.save('edited-py.ifc', overwrite=True)
```

## Good to know

- `cadcraft ids` takes plain `.ifc` models and `.ids` or `.xml` rule files.
- Files are reachable only in the current folder and the model's folder, unless you name others (`roots` in JavaScript, `root` in Python).
- Your own program may edit, save and export. Pass `allow: ['read']` (JavaScript) or `allow=('read',)` (Python) to stop that.
- Unsaved edits are lost when the model is closed.
- An answer over 64 KB is refused: page with `limit` and `offset`.

## See also

- [Use with AI assistants](topic:assistants)
- [The command line in the status strip](topic:command-line)
- [Check a model against an IDS](topic:check-against-ids)
