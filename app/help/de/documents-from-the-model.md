---
title: Dokumente aus dem Modell
summary: Eine Leistungsbeschreibung oder Beschreibung einmal als Vorlage schreiben, mit Feldern für Mengen, Eigenschaften und Kennzeichnungen sowie Berechnungsblöcken mit Einheiten, und sie aus dem geöffneten IFC als PDF oder Word-Dokument füllen.
keywords: Berechnung, Berechnungen, Rechenblock, Formel, Einheiten, Mathcad, Dokument, Dokumente, Leistungsbeschreibung, Spezifikation, Beschreibung, Vorlage, Markdown, Bericht, Word, docx, PDF, Mengen, Liste, Gewerk, Türliste, Oberflächen, DocumentCAD
from: 0f9cd450
---

## Was Sie tun

Eine Vorlage ist ein Text in Markdown mit Feldern in doppelten geschweiften Klammern. BimCraft füllt die Felder aus dem geöffneten Modell (Anzahlen, Mengen nach Typ, Eigenschaften, Ihre [Kennzeichnungen](topic:tags-and-schedules)) und speichert das Ergebnis als PDF, Word-Dokument (.docx) oder Markdown.

## Schritte

1. Öffnen Sie ein IFC-Modell.
2. Öffnen Sie im linken Bereich unter {{ui:Mengen}} die Option {{ui:Dokumente aus dem Modell}}.
3. Wählen Sie eine Vorlage: {{ui:Türen und Beschläge}}, {{ui:Wände, Verkleidungen und Oberflächen}} oder {{ui:Berechnungsbeispiel}}, oder {{ui:Vorlage laden (.md)…}} für Ihre eigene.
4. Liest die Vorlage Kennzeichnungen, die das Modell noch nicht definiert, klicken Sie auf {{ui:Tags dieser Vorlage hinzufügen}} und kennzeichnen dann Elemente unter {{ui:Tags}}.
5. Ändern Sie den Text, wie Sie möchten, und klicken Sie auf {{ui:Das Dokument zeigen}}.
6. Klicken Sie auf {{ui:PDF}} (wählen Sie vorher A4 oder Letter) oder {{ui:Word (.docx)}}.

## Was Sie sehen sollten

- Das gefüllte Dokument unter den Schaltflächen, mit seinen Tabellen.
- Eine Liste von Warnungen, wenn ein Feld nicht gelesen werden kann (eine Kennzeichnung, die nicht definiert ist, eine Eigenschaft, die das Modell nicht hat, ein Block, der nie geschlossen wird); ein solches Feld wird als `[?…]` gedruckt.
- PDF-Seiten mit dem Titel des Dokuments und „Seite 1 von 3“ am Fuß jeder Seite; lange Tabellen werden mit ihrer Kopfzeile auf die nächste Seite übernommen.

## Felder

| Feld | Ergibt |
|---|---|
| `{{project}}`, `{{project description}}`, `{{file}}`, `{{date}}` | den Namen und die Beschreibung des Projekts, den Namen der Datei, heute |
| `{{count IfcDoor}}` | wie viele Türen |
| `{{sum IfcWall NetSideArea}}` | eine Summe, mit ihrer Einheit |
| `{{calc [sum IfcWall NetSideArea] * 1.1 round 1 unit m²}}` | Rechnung (`+ - * /` und Klammern) über Glieder in eckigen Klammern: `[sum …]`, `[count …]`, und innerhalb eines each `[qty Width]`. `round n` legt die Nachkommastellen fest, `unit` fügt eine Einheit hinzu. Etwas, das es nicht lesen kann, oder eine Division durch null, wird als `[?…]` gedruckt und gewarnt |
| `{{qty IfcWall NetSideArea by Type}}` | eine Tabelle: eine Zeile pro Typ mit Anzahl und Summe, und eine Summenzeile |
| `{{table IfcDoor cols Mark, Type, Width, tag:Fire rating}}` | eine Tabelle, eine Zeile pro Element |
| `{{tag Finish}}` | in einer Schleife der Wert des Elements; sonst jeder verwendete Wert (Eiche, Farbe) |
| `{{tags}}` | die Kennzeichnungsdefinitionen als Tabelle |
| `{{#each IfcDoor}} … {{else}} … {{/each}}` | der Text einmal pro Element; der Teil nach `{{else}}`, wenn es keine gibt |
| `{{#group IfcWall by Type}} … {{/group}}` | der Text einmal pro Typ, mit `{{value}}`, `{{count}}`, `{{sum Length}}` und einem einfachen `{{#each}}` darin |

Innerhalb von `{{#each}}`: `{{name}}`, `{{type}}`, `{{storey}}`, `{{class}}`, `{{material}}`, `{{mark}}` (die IFC-Kennzeichnung), `{{guid}}`, `{{n}}` (1, 2, 3 …), `{{prop Pset_DoorCommon.FireRating}}`, `{{qty Width}}` (das eigene Maß des Elements mit seiner Einheit).

Eine Klasse kann mehrere sein (`IfcDoor|IfcWindow`) oder alle Elemente (`*`). Schränken Sie jede mit `where` ein: `{{#each IfcDoor where Fire rating >= 60}}`, `{{count IfcWall where Wall finish hasnot}}`. Die Tests sind `=`, `!=`, `~` (enthält), `>`, `<`, `>=`, `<=`, `has` und `hasnot`; verbinden Sie mehrere mit `and`; einen Wert mit Leerzeichen setzen Sie in „Anführungszeichen“. `sort Name` ordnet eine Schleife.

## Berechnungen in einem Dokument

Ein Berechnungsblock ermittelt Werte mit Einheiten aus dem Modell und aus Zahlen, die Sie eingeben, und druckt sie als Tabelle im Dokument, im PDF und in der Word-Datei. Er verwendet dieselbe Engine wie das Panel {{ui:Berechnungen}}, sodass Einheiten und Funktionen gleich sind.

```
{{#calc Farbbedarf}}
# eine Zeile, die mit # beginnt, ist eine Notiz
wall_area = [sum IfcWall NetSideArea]
coats = 2
coverage = 10 m^2/L
litres = wall_area * coats / coverage to L
tins = ceil(litres / 5 L)
{{/calc}}
```

- Jede Zeile ist ein **Name**, ein Gleichheitszeichen und eine **Formel**. Eine Formel kann die Namen darüber verwenden, Zahlen mit Einheiten (`6 m`, `10 m^2/L`, `5 kN/m`), `+ - * / ^`, Klammern, `to`, um die Antwort in einer anderen Einheit zu zeigen, und Funktionen wie `sqrt`, `min`, `max`, `round`, `ceil`, `floor`, `if`.
- **Glieder in eckigen Klammern lesen das Modell**: `[count IfcDoor]`, `[sum IfcWall NetSideArea]`, mit `where` wie überall (`[count IfcDoor where Fire rating >= 60]`), und innerhalb eines `{{#each}}` das eigene `[qty Width]` des Elements. Eine Menge kommt mit der Einheit, die die Datei verwendet. Ein `{{count IfcDoor}}`- oder `{{sum …}}`-Feld innerhalb des Blocks wird zuerst gefüllt und funktioniert ebenfalls.
- Die Tabelle enthält den Namen, die Formel, wie Sie sie geschrieben haben, und das Ergebnis mit seiner Einheit. Meter zu Kilonewton addieren, ein Name, der nicht existiert, oder eine Menge, die das Modell nicht hat, druckt `[?…]` in dieser Zeile und erscheint in den Warnungen; die anderen Zeilen funktionieren weiter.
- Der Titel nach `{{#calc` ist optional und wird über der Tabelle gedruckt. Ein Block ändert das Modell nie.

Die Vorlage {{ui:Berechnungsbeispiel}} enthält eine Farbmengenberechnung, Türbeschläge und einen Block pro Tür, den Sie ändern können.

Noch nicht umgesetzt: das Lesen der Zeilen Ihrer gespeicherten Blätter {{ui:Berechnungen}} aus einem Dokument, eine Summe über die Zeilen pro Element in einem each, und Diagramme der Ergebnisse.

## Listen und die Leistungsbeschreibung in einem Dokument

`{{schedule doors}}` druckt eine Modellliste als Tabelle in Ihrem Büro-Layout: `doors`, `windows`, `walls`, `rooms`, `floors`, `roomfinishes`, `wallfinishes`, `zonefinishes`, `finishtotals`, `layers` oder den Namen einer Einrichtung, die Sie unter Listen gespeichert haben. `{{specification}}` druckt die Leistungsbeschreibung des Projekts. Die Vorlagen **Werkplanlisten** und **Leistungsbeschreibung** verwenden sie. In der Vorschau klicken Sie auf eine Zahl einer solchen Liste, um die Elemente zu wählen, aus denen sie stammt. Siehe [Liste anlegen, speichern und exportieren](topic:schedule-layouts) und [Leistungsbeschreibung aus dem Modell schreiben](topic:specification).

## Gut zu wissen

- Ein Feld nennt eine eingebaute Eigenschaft (Name, Typ, Geschoss, Klasse, Material, Kennzeichnung), eine Kennzeichnung (`tag:Fire rating` oder ihr Name), eine Eigenschaft (`Pset_WallCommon.FireRating`) oder nur den Namen einer Eigenschaft (`NetSideArea`, `Width`): Ein bloßer Name liest den eigenen Satz jedes Elements, Mengensätze zuerst, sodass `Width` bei einer Tür das Maß der Tür ist, nicht die Wanddicke. Innerhalb von `where` liest ein bloßer Name den Satz, den die meisten gewählten Elemente haben.
- Mengen sind, was die Mengensätze der Datei sagen (BimCraft schreibt sie für das, was es zeichnet); Einheiten kommen aus den Einheiteinstellungen der Datei.
- Die Feldwörter (`count`, `sum`, `qty`, `by`, `cols`, `where`, `each`, `group` …) bleiben in jeder Sprache auf Englisch. Die Beispielvorlagen sind auf Englisch.
- Text aus dem Modell wird nie zu Formatierung: Ein Name mit einem `*` oder `|` wird so gedruckt, wie er ist.
- Behalten Sie eine geänderte Vorlage mit {{ui:In diesem Browser behalten}} (nur dieser Browser hat sie) oder {{ui:Die Vorlage herunterladen}}.
- PDF-Text verwendet die Standard-PDF-Schriften: Ein Zeichen außerhalb des westeuropäischen Textes wird als „?“ gedruckt, und die Statuszeile sagt, wie viele es sind.
- Vorlagen je Gewerk liegen in der Bibliothek (Art Dokumentvorlage). Wählen Sie unter Dokumente aus dem Modell die Option {{ui:Aus der Bibliothek…}}, wählen Sie eine aus, und ihr Text sowie die Kennzeichnungen, die sie liest, werden übernommen; bearbeiten Sie sie, wie Sie möchten. Eine eigene Vorlage in der Bibliothek zu veröffentlichen ist derselbe Upload wie bei jedem anderen Element.
