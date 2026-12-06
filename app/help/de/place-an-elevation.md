---
title: Eine Ansicht platzieren und ihre Zeichnung öffnen
summary: Eine Ansichtsmarke im Grundriss setzen, in die Richtung zeigen, in der sie aussehen soll, dann ihre Zeichnung im Projektbrowser finden, darin bearbeiten und auf ein Blatt setzen. Schritte für die Menüband-Layouts und das klassische Layout.
keywords: Ansicht, Ansichtsfenster, Ansichtsmarke, Ansichtsmarkierung, Ansicht platzieren, neue Ansicht, Ansicht erstellen, Außenansicht, Seitenansicht, Vorderansicht, Blick von einem Punkt, wo ist meine Ansicht, Ansicht öffnen, Ansicht auf einem Blatt, Ansicht wenden, Ansicht umbenennen, Nordansicht, Ansichten kacheln, geteilte Ansicht, Grundriss und 3D nebeneinander
from: 17e1f7ee
---

## Was Sie tun

Erstellen Sie eine eigene Ansicht: eine Zeichnung des Gebäudes, von einem Punkt aus gesehen, den Sie wählen, in die Richtung, die Sie wählen. Es braucht zwei Klicks auf einen Grundriss. Die Zeichnung wird dann mit den übrigen Ansichten des Gebäudes aufgeführt.

:::note
Die vier Seiten sind schon da. Jedes Gebäude hat die Ansichten Nord, Ost, Süd und West im {{ui:Projektbrowser}} unter {{ui:Ansichten}}, ohne dass Sie etwas platzieren, und jeder Grundriss zeigt außerhalb des Gebäudes eine Marke für jede von ihnen (ein Kreis mit seinem Buchstaben und einem ausgefüllten Zeiger zur Fläche). Klicken Sie auf eine Marke, um diese Ansicht als Ansichtsfenster zu öffnen. Die Marken wandern nach außen, wenn das Gebäude wächst. Platzieren Sie eine eigene, wenn Sie eine Ansicht von woanders wollen: rechtwinklig zu einem schrägen Flügel, aus einem Innenhof oder eine einzelne Wand innerhalb eines Raums.
:::

## Wo das Werkzeug ist

- Menüband-Layouts: {{ui:Ansicht}} › **Erstellen** › {{ui:Ansicht}}.
- Klassisches Layout: Schalten Sie {{ui:Zeichnen}} ein. {{ui:Ansicht}} und {{ui:Schnitt}} sind Schaltflächen in der Zeile Zeichnen, neben {{ui:Decke}} und {{ui:Dach}}.
- Jeder Menüstil: Der Befehl heißt Ansicht; die Befehlsübersicht findet ihn, und die Befehlszeile nimmt ANSICHT.

## Schritte

1. Wählen Sie {{ui:Ansicht}}. Eine Ansicht wird in einem Grundriss platziert; wenn Sie in der 3D-Ansicht waren, zeigt BimCraft den Grundriss des Geschosses, auf dem Sie waren. Der Zeiger sagt **Klicken Sie, wo die Ansicht steht**.
2. Klicken Sie, wo die Ansicht aufgenommen wird. Für eine Außenansicht klicken Sie außerhalb des Gebäudes, ein Stück von der Wand entfernt, die Sie sehen wollen.
3. Der Zeiger sagt nun **Klicken Sie auf die Blickrichtung**. Bewegen Sie sich auf das Gebäude zu: Ein Pfeil zeigt die Richtung, und die kurze Linie quer zu Ihrem ersten Klick ist die Kante, von der die Ansicht blickt. Klicken Sie.
4. Auf dem Grundriss erscheint ein Kreis mit einer Nummer und einem Zeiger. Das ist die Ansichtsmarke. Die erste ist 1, die nächste 2.
5. Drücken Sie Esc, um abzuschließen, oder machen Sie weiter und platzieren Sie eine weitere.

Eine Marke zu platzieren ist ein Schritt: {{key:Mod+Z}} nimmt sie zurück.

## Die Zeichnung öffnen

Der Grundriss bleibt nach dem zweiten Klick vor Ihnen. Die Zeichnung ist im {{ui:Projektbrowser}}:

1. Klicken Sie auf die Marke im Grundriss oder öffnen Sie {{ui:Ansichten}}. Ihre steht nach den vier Seiten als **Ansicht 1**.
2. Klicken Sie auf ihre Zeile (oder den Stiftknopf {{ui:In dieser Ansicht bearbeiten}}), um die Zeichnung im Grundrissbereich zu sehen und darin zu arbeiten: Wände, Türen, Fenster und Geschosse verschieben, Hinweise und Bemaßungen hinzufügen. Siehe [In Ansichten und Schnitten bearbeiten](topic:edit-in-elevations).
3. Eine Grundrisszeile bringt Sie zurück in den Grundriss. Um die Ansicht auf ein eigenes Blatt zu setzen, siehe [Ansichten und Blätter](topic:views-and-sheets).

Im klassischen Layout ist der Projektbrowser im linken Bereich, während {{ui:Zeichnen}} eingeschaltet ist. In den Menüband-Layouts ist er der Reiter {{ui:Projektbrowser}} unter Eigenschaften.

## Was die Ansicht zeigt

- Alles vor der Marke, so weit das Gebäude reicht. Nichts dahinter.
- Die Geschosse mit ihren Namen und Höhen.
- Steht die Marke innerhalb des Gebäudes, wird, was dort steht, geschnitten, wie ein Schnitt es tut. Für eine saubere Außenansicht stehen Sie außerhalb.

## Sie ändern

Wählen Sie die Marke im Grundriss (halten Sie Strg oder Umschalt und klicken Sie mit {{ui:Wählen}} auf ihren Kreis; ein einfacher Klick öffnet ihre Ansicht). Die Eigenschaften haben:

- {{ui:Bezeichnung}}: ihre Nummer oder ein eigener Name, bis zu 8 Zeichen.
- {{ui:Die Ansicht umkehren}}: von derselben Stelle aus in die entgegengesetzte Richtung blicken.
- {{ui:Blickweite bis}}: wie weit vor der Marke die Ansicht reicht. 0 zeigt alles.

Drücken Sie Entf, um die Marke und ihre Zeichnung zu entfernen. Rückgängig stellt beides wieder her.

:::tip
Um während der Arbeit den Grundriss und die 3D-Ansicht gleichzeitig zu sehen, verwenden Sie {{ui:Ansicht}} › **Fenster** › {{ui:Ansichten kacheln}} in den Menüband-Layouts oder {{ui:Teilen}} im klassischen Layout. Ein Klick auf einen Ansichtsreiter führt zu einer Ansicht zurück.
:::

## Grenzen

- Eine Marke kann im Grundriss noch nicht gezogen oder gedreht werden. Löschen Sie sie und platzieren Sie sie erneut, oder verwenden Sie {{ui:Die Ansicht umkehren}}.
- In der Liste der Ansichten, die Sie einem Blatt hinzufügen können, wird eine eigene Ansicht bei den Schnitten aufgeführt.
- Tür- und Fenstermarken werden auf den vier Seitenansichten gezeichnet, nicht auf einer, die Sie platziert haben.

## Im IFC

Die Marke wird in der Datei als IfcAnnotation gespeichert, mit dem Namen „Ansicht 1“ und dem Objekttyp „Ansichtsmarke“, im Geschoss, auf dem sie platziert wurde. Ein anderes Programm zeigt sie als Beschriftung; die Zeichnung selbst erstellt BimCraft jedes Mal neu aus dem Modell.
