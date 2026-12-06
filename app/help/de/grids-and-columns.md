---
title: Raster und Stützen
summary: Rasterlinien mit nummerierten und buchstabierten Blasen anlegen, nach Abstand oder einzeln, Wände und Stützen entlang von ihnen zeichnen und sie in Grundrissen, Ansichten und Schnitten sehen.
keywords: Raster, Rasterlinie, Stützenraster, Achse, Achsen, Blase, Rasterkopf, Rasterlinie, Tragwerksraster, 1 2 3, A B C, Stütze, Stützen, Pfeiler, Pfosten, Einrasten, IfcGrid, IfcColumn
from: 23d81fc1
---

## Was Sie tun

Stecken Sie ein Gebäude auf einem Raster ab, dann zeichnen Sie Wände und platzieren Stützen entlang seiner Linien.

## Ein ganzes Raster platzieren

1. Schalten Sie {{ui:Zeichnen}} ein, dann wählen Sie {{ui:Build}} › {{ui:Raster}}.
2. Klicken Sie auf {{ui:Raster platzieren…}}. Geben Sie an, wie viele **nummerierte Linien** (1, 2, 3 …) und **buchstabierte Linien** (A, B, C …) Sie möchten und wie weit sie auseinanderliegen. Geben Sie einen Abstand ein oder mehrere, durch Kommas getrennt, für ungleiche Felder (zum Beispiel `20', 24', 20'`). {{ui:Über die letzten Linien hinaus}} ist, wie weit jede Linie über die äußeren Linien der anderen Art hinausläuft, und {{ui:Gedreht (Grad)}} dreht das ganze Raster.
3. Klicken Sie auf {{ui:Platzieren}}, dann klicken Sie, wo der erste Kreuzungspunkt (1 / A) hinkommt. Die Vorschau folgt dem Zeiger.

Nummerierte Linien laufen den Grundriss hinauf und sind über ihn verteilt; buchstabierte Linien laufen quer über den Grundriss und sind ihn hinauf verteilt. Buchstaben überspringen I und O, wie in Zeichnungen, damit sie nie als 1 und 0 gelesen werden.

## Rasterlinien einzeln zeichnen

Bei eingeschaltetem {{ui:Raster}} klicken Sie, wo eine Linie beginnt und wo sie endet. Sie erhält die nächste Bezeichnung der Linien, an denen sie entlang läuft (nach 3 kommt 4; nach B kommt C). Drücken Sie {{key:Esc}}, um aufzuhören.

## Eine Rasterlinie ändern

Bei eingeschaltetem {{ui:Raster}} klicken Sie auf eine Linie, um sie zu wählen. Geben Sie eine neue {{ui:Bezeichnung}} ein und drücken Sie {{key:Enter}}, oder klicken Sie auf {{ui:Diese Linie löschen}} (oder drücken Sie {{key:Delete}}). {{ui:Blasen}} setzt die Blasen an beide Enden, an Anfang oder Ende jeder Linie, oder nirgends. Jede Änderung ist ein Schritt: {{key:Mod+Z}} nimmt sie zurück.

## Rasterlinien im Grundriss wählen, verschieben und löschen

Das Werkzeug {{ui:Raster}} brauchen Sie dafür nicht. Mit eingeschaltetem {{ui:Wählen}} klicken Sie auf eine Rasterlinie, um sie zu wählen (eine Linie aus einem anderen Programm kann nicht gewählt werden). Halten Sie {{key:Shift}} und ziehen Sie einen Rahmen, um mehrere zu wählen: von links nach rechts wählt die Linien und Wände, die ganz darin liegen; von rechts nach links wählt alles, was der Rahmen berührt. Um einen Rahmen ohne {{key:Shift}} zu ziehen, wie in anderen CAD-Programmen, stellen Sie in den {{ui:Einstellungen}} › {{ui:BimCraft}} › {{ui:Ziehen auf leerer Fläche im Grundriss}} auf {{ui:Wählt (Fenster oder Kreuzen)}}; dann verschieben Sie die Ansicht mit der mittleren oder rechten Maustaste oder halten {{key:Space}} und ziehen.

Um die nächste Rasterlinie mit den Enden der ersten auszurichten, schalten Sie {{ui:Verfolgung}} ein (die Zielschaltfläche in der Werkzeugleiste des Grundrisses oder {{key:F11}} über dem Grundriss), ruhen Sie den Zeiger auf einem Ende der ersten Linie, bis ein kleines Kreuz erscheint, und bewegen Sie sich dann entlang: Eine gepunktete Linie läuft durch dieses Ende, und der Zeiger rastet darauf ein.

- **Verschieben:** Ziehen Sie den Griff in der Mitte, und die Linie gleitet rechtwinklig zu sich selbst, oder ziehen Sie einen Endgriff, um sie länger oder kürzer zu machen. Wände, die an die Linie gebunden sind (siehe [Wandwerkzeuge](topic:wall-tools)), wandern mit. Während eine Linie gewählt ist, zeigen Bemaßungen ihren Abstand zur Linie auf jeder Seite: Klicken Sie auf eine, geben Sie den gewünschten Abstand ein (zum Beispiel `2500` oder `8'-3"`) und drücken Sie {{key:Enter}}. Diese Linie verschiebt sich rechtwinklig zu sich selbst, die anderen Linien bleiben, und die an sie gebundenen Wände folgen. {{key:Esc}} lässt die Zahl, wie sie war. Es ist ein Rückgängig-Schritt. Das Werkzeug {{ui:Verschieben}} verschiebt auch gewählte Linien, und mit {{key:C}} (Kopieren) erstellt es eine neue Linie mit der nächsten Bezeichnung.
- **Ändern in den {{ui:Eigenschaften}}:** die Bezeichnung, der Abstand zu ihrem Nachbarn, ein Verschieben rechtwinklig zur Linie und ihre Länge.
- **Löschen:** Drücken Sie {{key:Delete}} oder verwenden Sie {{ui:Bearbeiten}} › {{ui:Löschen}}. Jede Änderung ist ein Schritt: {{key:Mod+Z}} nimmt sie zurück.
- Die Enden von Rasterlinien können angefangen werden, und das Werkzeug Wand und andere Zeichenwerkzeuge können von ihnen aus verfolgen (die Schaltfläche Verfolgung in der Modelleiste).

## Entlang des Rasters zeichnen

Das Werkzeug {{ui:Wand}}, das Werkzeug {{ui:Stütze}} und die anderen Zeichenwerkzeuge rasten auf Rasterlinien und auf ihre Kreuzungen ein (die Einrastmarke ist ein kleiner Kreis mit einem Kreuz).

**Stützen:** Wählen Sie {{ui:Build}} › {{ui:Stütze}}, wählen Sie die Form (rechteckig, rund oder ein **Stahlprofil**), die Größe und ob die Stütze **bis zum darüberliegenden Geschoss** oder bis zu einer festen Höhe reicht, und klicken Sie dann. Bei einem Stahlprofil wählen Sie die Familie (W, HSS, IPE, HEA, HEB, UB, UC und die übrigen im Profilkatalog) und dann die Größe; bei einer rechteckigen oder runden Stütze wählen Sie Beton oder Holz. {{ui:Fuß}} ist, wo die Stütze beginnt, gemessen von ihrem Geschoss: Geben Sie `-300` ein, um sie 300 mm unter dem Boden auf einem Fundament beginnen zu lassen (siehe [Blockfundamente, Pfahlkappen und Pfähle](topic:footings-and-piles)). {{ui:An jeder Rasterkreuzung}} platziert eine Stütze an jeder Kreuzung, die noch keine hat. Klicken Sie auf eine Stütze, um ihre Form, ihr Profil, ihr Material, ihre Größe, Höhe, {{ui:Fußversatz}} oder {{ui:Kopfversatz}} in den {{ui:Eigenschaften}} zu ändern; {{key:Delete}} entfernt sie. Träger zwischen den Stützen zeichnen Sie mit {{ui:Build}} › {{ui:Träger}} (siehe [Träger](topic:beams)). Stützen, die bis zum darüberliegenden Geschoss reichen, folgen ihm, wenn sich seine Höhe ändert.

## Was Sie sehen sollten

- Das Raster im Grundriss jedes Geschosses, mit einer Blase und ihrer Bezeichnung an den Enden jeder Linie.
- Rasterlinien im Zeichnungssatz: in den Grundrissen und in Ansichten und Schnitten, wo eine Linie von der Kante gesehen wird, mit ihrer Blase über dem Gebäude. Siehe [Ansichten, Schnitte und Blätter](topic:sheets).
- In der IFC-Datei: ein Raster für das Gebäude (IfcGrid, seine nummerierten Linien in einer Liste und seine buchstabierten Linien in der anderen), und Stützen als IfcColumn mit ihrer Größe, Höhe und ihren Mengen. Jede Stütze hat einen Typ (IfcColumnType), benannt nach ihrer Größe, etwa `W10x49` oder `Beton 300 x 300`, mit ihrem Profil und Material (ein IfcMaterialProfileSet), damit andere BIM- und Berechnungsprogramme sie in Listen führen können. Andere BIM-Programme zeigen beides.

:::note
Ein Raster, das aus einer Datei eines anderen Programms kam, wird angezeigt, und die Werkzeuge rasten darauf ein, aber seine Linien können hier nicht geändert werden.
:::
