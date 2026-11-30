---
title: 由模型生成文档
summary: 将规格说明或描述写成一个模板，其中包含工程量、属性和标记字段以及带单位的计算块，然后用打开的 IFC 文件填充，生成 PDF 或 Word 文档。
keywords: 计算, 计算书, 计算块, 公式, 单位, mathcad, 文档, 规格说明, 说明, 描述, 模板, markdown, 报告, word, docx, pdf, 工程量, 明细表, 装修, 门表, 五金, documentcad
from: 6a53226e
---

## 你将完成的工作

模板是一段使用 Markdown 编写的文本，字段放在双花括号中。BimCraft 会根据打开的模型填充这些字段（数量、按类型统计的工程量、属性、你的[标记](topic:tags-and-schedules)），并将结果保存为 PDF、Word 文档（.docx）或 Markdown。

## 步骤

1. 打开一个 IFC 模型。
2. 在左侧面板的 {{ui:工程量}} 下，打开 {{ui:由模型生成文档}}。
3. 选择一个模板：{{ui:门和五金}}、{{ui:墙、内衬和饰面}} 或 {{ui:计算示例}}，或选择 {{ui:加载模板（.md）……}} 使用你自己的模板。
4. 如果模板读取了模型中尚未定义的标记，点击 {{ui:添加此模板的标记}}，然后在 {{ui:标记}} 下为构件添加标记。
5. 按需修改文本，然后点击 {{ui:显示文档}}。
6. 点击 {{ui:PDF}}（先选择 A4 或 Letter）或 {{ui:Word（.docx）}}。

## 你应该看到

- 按钮下方显示已填充的文档，包括其中的表格。
- 当某个字段无法读取时，会列出警告（例如未定义的标记、模型中不存在的属性、未闭合的块）；此类字段会打印为 `[?…]`。
- PDF 各页的页脚显示文档标题和“第 1 页，共 3 页”；长表格会延续到下一页，并重复表头行。

## 字段

| 字段 | 结果 |
|---|---|
| `{{project}}`、`{{project description}}`、`{{file}}`、`{{date}}` | 项目名称和说明、文件名、当天日期 |
| `{{count IfcDoor}}` | 门的数量 |
| `{{sum IfcWall NetSideArea}}` | 总计，并带单位 |
| `{{calc [sum IfcWall NetSideArea] * 1.1 round 1 unit m²}}` | 对方括号中的项进行运算（`+ - * /` 和括号）：`[sum …]`、`[count …]`，以及在循环中使用的 `[qty Width]`。`round n` 设置小数位数，`unit` 添加单位。无法读取的内容或除以零的情况会打印 `[?…]` 并给出警告 |
| `{{qty IfcWall NetSideArea by Type}}` | 表格：每种类型一行，包含数量和合计，末尾为总计行 |
| `{{table IfcDoor cols Mark, Type, Width, tag:Fire rating}}` | 表格，每个构件一行 |
| `{{tag Finish}}` | 在循环中为该构件的值；在其他位置为所用的全部值（如 Oak、Paint） |
| `{{tags}}` | 以表格形式列出标记定义 |
| `{{#each IfcDoor}} … {{else}} … {{/each}}` | 每个构件输出一次文本；若无构件，则输出 `{{else}}` 之后的部分 |
| `{{#group IfcWall by Type}} … {{/group}}` | 每种类型输出一次文本，其中可使用 `{{value}}`、`{{count}}`、`{{sum Length}}` 以及普通的 `{{#each}}` |

在 `{{#each}}` 内：`{{name}}`、`{{type}}`、`{{storey}}`、`{{class}}`、`{{material}}`、`{{mark}}`（IFC 标记）、`{{guid}}`、`{{n}}`（1、2、3……）、`{{prop Pset_DoorCommon.FireRating}}`、`{{qty Width}}`（构件自身的值，带单位）。

类别可以是多个（`IfcDoor|IfcWindow`），也可以是所有构件（`*`）。可用 `where` 缩小范围：`{{#each IfcDoor where Fire rating >= 60}}`、`{{count IfcWall where Wall finish hasnot}}`。判断条件包括 `=`、`!=`、`~`（包含）、`>`、`<`、`>=`、`<=`、`has` 和 `hasnot`；多个条件用 `and` 连接；含空格的值须加引号。`sort Name` 可对循环排序。

## 文档中的计算

计算块会根据模型和你输入的数字计算带单位的数值，并以表格形式打印在文档、PDF 和 Word 文件中。它使用与 {{ui:计算}} 面板相同的计算引擎，因此单位和函数完全一致。

```
{{#calc Paint estimate}}
# a line starting with # is a note
wall_area = [sum IfcWall NetSideArea]
coats = 2
coverage = 10 m^2/L
litres = wall_area * coats / coverage to L
tins = ceil(litres / 5 L)
{{/calc}}
```

- 每一行都是一个**名称**、一个等号和一个**公式**。公式中可使用上方已定义的名称、带单位的数字（如 `6 m`、`10 m^2/L`、`5 kN/m`）、`+ - * / ^`、括号、用于将结果换算为其他单位的 `to`，以及 `sqrt`、`min`、`max`、`round`、`ceil`、`floor`、`if` 等函数。
- **方括号中的项读取模型**：如 `[count IfcDoor]`、`[sum IfcWall NetSideArea]`，与其他位置一样可使用 `where`（如 `[count IfcDoor where Fire rating >= 60]`）；在 `{{#each}}` 中可使用构件自身的 `[qty Width]`。工程量以文件所用的单位读入。块内的 `{{count IfcDoor}}` 或 `{{sum …}}` 字段会先被填充，同样有效。
- 表格包含名称、你所写的公式以及带单位的结果。若将米与千牛相加、名称不存在或模型中没有某项工程量，则该行打印 `[?…]` 并在警告中列出；其他行仍正常工作。
- `{{#calc` 之后的标题可省略，若有则打印在表格上方。计算块从不更改模型。

模板 {{ui:计算示例}} 中包含一份涂料估算、门五金以及一个可修改的按门计算块。

尚未实现：从文档中读取你保存的 {{ui:计算}} 表格的各行；each 循环中逐构件行的合计；结果图表。

## 文档中的明细表与规格说明

`{{schedule doors}}` 以表格形式打印模型明细表，并采用你的办公室格式：`doors`、`windows`、`walls`、`rooms`、`floors`、`roomfinishes`、`wallfinishes`、`zonefinishes`、`finishtotals`、`layers`，或你在明细表中保存的某个设置名称。`{{specification}}` 打印项目的规格说明。模板 **工作图明细表** 和 **规格说明** 使用了这些字段。在预览中，点击此类明细表中的数字即可选中其来源的构件。参见[整理、保存和导出明细表](topic:schedule-layouts)以及[根据模型编写规格说明](topic:specification)。

## 注意事项

- 字段名可以是内置项（名称、类型、楼层、类别、材料、标记）、标记（`tag:Fire rating` 或其名称）、属性（`Pset_WallCommon.FireRating`），或仅为属性名（`NetSideArea`、`Width`）。单独的名称会读取各构件自身的属性集，且工程量集优先，因此门上的 `Width` 是门的宽度，而非墙的厚度。在 `where` 中，单独的名称读取所选构件大多数所具有的属性集。
- 工程量即文件中工程量集所记录的内容（BimCraft 为其绘制的构件写入这些数据）；单位取自文件的单位设置。
- 字段关键词（`count`、`sum`、`qty`、`by`、`cols`、`where`、`each`、`group` 等）在所有语言中均保持英文。示例模板为英文。
- 模型中的文本不会变为格式：名称中的 `*` 或 `|` 会原样打印。
- 使用 {{ui:保存在此浏览器中}}（仅此浏览器保存）或 {{ui:下载模板}} 保存你修改过的模板。
- PDF 文本使用标准 PDF 字体：西欧文字以外的字符会打印为“?”，状态行会显示数量。
- 各专业的模板保存在库中（类型为文档模板）。在“由模型生成文档”中选择 {{ui:来自库……}}，挑选一个模板，其文本及其读取的标记即会导入；之后可按需编辑。将你自己的模板发布到库的操作与上传其他库项目相同。
