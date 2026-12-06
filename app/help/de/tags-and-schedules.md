---
title: Elemente mit Markierungen versehen und nach Markierung listen
summary: Eigene Markierungen definieren (ein Name, ein Typ, die erlaubten Werte, welche Klassen), viele Elemente auf einmal markieren und Listen erstellen, deren Spalten, Filter und Gruppen die Markierungen lesen. Die Markierungen werden in der IFC-Datei gehalten.
keywords: Markierungen, Markierung, Kennzeichnung, eigene Eigenschaften, Parameter, gemeinsame Parameter, Eigenschaftssatz, Pset, Liste, Filter, gruppieren nach, Oberfläche, Feuerwiderstand, Massenbearbeitung, csv
from: 42520a94
---

## Was Sie tun

Eine Markierung ist eine eigene Eigenschaft, etwa *Oberfläche* oder *Feuerwiderstand*. Sie definieren sie einmal für das Projekt, setzen sie auf viele Elemente auf einmal, und jede Liste in BimCraft kann sie lesen: die Markierungsliste hier, {{ui:Mengen}}, Suchen, Farbe nach Eigenschaft und [Dokumente aus dem Modell](topic:documents-from-the-model).

## Schritte

1. Öffnen Sie ein IFC-Modell oder beginnen Sie ein neues Gebäude.
2. Öffnen Sie im linken Bereich unter {{ui:Mengen}} {{ui:Markierungen}}.
3. Klicken Sie auf {{ui:Markierung hinzufügen}}. Geben Sie einen Namen ein, wählen Sie ihren Typ und listen Sie, wenn Sie möchten, die erlaubten Werte (mit Kommas) und die Klassen, für die sie gilt (`IfcDoor`, `IfcWall` …) auf. Klicken Sie auf {{ui:Markierung anlegen}}.
4. Wählen Sie die Elemente im Modell (Suchen hilft: wählen Sie alle Türen auf einmal).
5. Geben Sie unter {{ui:Auswahl markieren}} für jede Markierung, die Sie setzen wollen, einen Wert ein oder wählen Sie einen; die anderen lassen Sie, wie sie sind, und klicken Sie auf {{ui:Auf … ausgewählte Elemente anwenden}}.
6. Setzen Sie unter {{ui:Markierungsliste}} die Häkchen für die Spalten, fügen Sie Filter hinzu, wählen Sie {{ui:Gruppieren nach}} und dann {{ui:CSV herunterladen}}.

## Was Sie sehen sollten

- Ein Schritt in der Änderungsliste für jede gespeicherte Definition und jede Markierung; {{ui:Rückgängig}} nimmt ihn zurück.
- Elemente einer Klasse, für die eine Markierung nicht gilt, werden bei dieser Markierung ausgelassen, und die Statuszeile sagt, wie viele es sind.
- Die Markierungsliste führt eine Zeile je Element auf, gruppiert nach dem Feld, das Sie gewählt haben; klicken Sie auf die erste Zelle einer Zeile, um dieses Element zu wählen.
- {{ui:Mengen}} führt die Markierungen unter `CadCraft_Tags` auf, sodass Sie dort Flächen oder Anzahlen nach einer Markierung summieren können.

## Typen

Die Typen sind dieselbe Liste wie bei Familienparametern: Länge (Millimeter), Winkel (Grad), Zahl, Ganzzahl, Ja / Nein, Stift (1–16), Text, Material und Füllung. Ein Wert, der nicht zu seinem Typ passt oder nicht zu den erlaubten Werten gehört, wird mit einer Meldung abgelehnt, und nichts ändert sich.

## Gut zu wissen

- Alles ist einfaches IFC, sodass andere Programme die Werte lesen: Die Definitionen stehen im Eigenschaftssatz `CadCraft_TagDefs` am Projekt, die Werte im Eigenschaftssatz `CadCraft_Tags` an jedem Element (eine Eigenschaft je Markierung). Längen werden in der Längeneinheit der Datei geschrieben.
- `IfcWall` in den Klassen einer Markierung umfasst auch Standardwände und zusammengesetzte Wände.
- Das Umbenennen einer Markierung benennt ihre Werte an jedem Element im selben Schritt um. Das Entfernen einer Markierung entfernt nur ihre Definition: Werte, die schon gesetzt sind, bleiben als einfache Eigenschaften an den Elementen. Leeren Sie sie zuerst (wählen Sie {{ui:Leeren}}), um sie zu entfernen.
- Markierungen in der CadCraft-Zeichen-App (Blockattribute) sind noch nicht umgesetzt.
- Die Kopfzeile einer Liste kann Felder des Projekts tragen, etwa die Auftragsnummer (Hilfethema: Projektinformationen, mit eigenen Feldern und Gruppen).
