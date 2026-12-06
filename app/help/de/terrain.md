---
title: Gelände, Gebäudeplattform und Pflasterung des Grundstücks
summary: Das Gelände aus Vermessungspunkten, Höhenlinien, einem LAS- oder LAZ-Scan, einem GeoTIFF, einer LandXML-Fläche (von CivilCraft) oder einigen Höhenpunkten ins Modell holen; die Gebäudeplattform mit ihren Böschungen und Abtrag/Auftrag hineinschneiden; Zufahrten, Wege und Terrassen darauf legen; es als LandXML an CivilCraft übergeben.
keywords: Gelände, Boden, Grundstück, Topografie, Vermessung, Punkte, PNEZD, Höhenlinien, LAS, LAZ, LiDAR, GeoTIFF, DEM, Höhe, Höhenpunkt, Gefälle, Geländeausgleich, Plattform, Gebäudeplattform, Abtrag, Auftrag, Erdarbeiten, Böschung, Neigung, Zufahrt, Weg, Terrasse, Pflasterung, LandXML, CivilCraft
from: 56f6d085
---

## Was Sie tun

Setzen Sie das Haus auf sein Grundstück. Das Gelände wird Teil des Modells: in 3D gezeigt, in Schnitten und Ansichten geschnitten, mit Höhenlinien im Grundriss. Eine Gebäudeplattform wird darunter in das Gelände geschnitten, Zufahrten und Wege folgen ihm, und Fundamente werden mit ihm abgestuft.

## Das Gelände hereinholen

1. Öffnen Sie {{ui:Bauen}} und wählen Sie {{ui:Gelände}}.
2. Entweder:
   - **Vermessungsdatei öffnen…**: Vermessungspunkte (PNEZD, PENZD oder einfach Rechtswert, Hochwert, Höhe; durch Komma, Tabulator oder Leerzeichen getrennt), Höhenlinien in einer DXF- oder DWG-Datei (Polylinien auf ihrer Höhe, 3D-Polylinien), einen LAS- oder LAZ-Scan (Geländepunkte bleiben erhalten, auf etwa einen Punkt je Quadratmeter ausgedünnt), ein GeoTIFF oder ein ASCII-Höhenraster oder eine **LandXML**-Fläche, wie CivilCraft sie exportiert (ihre eigenen Punkte und Dreiecke bleiben erhalten; enthält die Datei mehrere Flächen, fragt BimCraft, welche das Gelände ist; ihre Einheiten kommen aus der Datei). Wählen Sie zuerst die Einheiten der Datei (LandXML gibt seine eigenen an).
   - Oder geben Sie einen **Höhenpunkt** ein (vom Boden dieses Geschosses aus, also bedeutet `-1'` einen Fuß darunter) und klicken Sie Punkte im Grundriss an, ändern Sie die Höhe und klicken Sie weitere, dann auf **Gelände erstellen**. Drei Punkte genügen zum Anfang.

Vermessungskoordinaten, die weit vom Modell entfernt liegen (Landeskoordinaten, UTM), werden auf das Haus verschoben, und die Höhen werden so gesetzt, dass das Gelände am Haus etwa 8" unter dem ersten Geschoss liegt. **Gelände anheben** unter **Eigenschaften** korrigiert das um einen beliebigen Betrag.

## Die Gebäudeplattform

1. Wählen Sie {{ui:Gebäudeplattform}}.
2. Legen Sie den **Rand** um das Haus fest, wie weit die **Plattform unter dem Boden liegt** (8" unter einer Bodenplatte, mehr unter einem Kriechkeller) und die **Böschungen** nach außen zum bestehenden Gelände (`2:1` = zwei Fuß nach außen für jeden Fuß nach oben oder unten).
3. Zeigen Sie innerhalb des Hauses und klicken Sie.

Das Gelände wird unter dem Haus eingeebnet und bis zum Rand, dann steigt es in den Hang an (Abtrag) und fällt zur tiefen Seite (Auftrag), bis es auf das bestehende Gelände trifft. Die **Eigenschaften** des Geländes und der Plattform geben die Abtrag- und Auftragsmengen. Verschieben Sie die Wände, folgt die Plattform.

## Zufahrten, Wege und Terrassen

Wählen Sie {{ui:Pflasterung}}, wählen Sie **Weg**, **Zufahrt** oder **Terrasse** und klicken Sie auf die Ecken. Klicken Sie auf die erste Ecke erneut, doppelklicken Sie oder drücken Sie {{key:Enter}}, um abzuschließen. Die Pflasterung folgt dem fertigen Gefälle; ändern Sie ihre Art oder Dicke unter **Eigenschaften**.

## Fundamente folgen dem Gefälle

Wenn das Gelände im Modell ist, folgen Streifenfundamente und Kriechkellerfundamente ihm: Entlang jeder Wand bleibt das Fundament seine Tiefe unter dem Gelände außen, und es stuft sich in ganzen Schritten von 8" ab, wo das Gelände fällt (siehe [Fundamente unter den Wänden](topic:foundations)).

## Aus einer Punktwolke oder CivilCraft zu bearbeitbarem Gelände

Das Gelände muss nicht von Hand zwischen den Apps neu aufgebaut werden. Wählen Sie den Weg, der zu dem passt, was Sie haben.

**Aus einem Scan, in einem Ablauf.** Öffnen Sie in der Erweiterung Punktwolken die Wolke (LAS, LAZ, E57, PLY, PCD, XYZ oder PTS) und führen Sie {{ui:Klassifizieren}} aus, um die Geländepunkte zu finden. Wählen Sie im Abschnitt {{ui:Gelände erstellen}} den {{ui:Detailgrad des Geländes}} und den {{ui:Körper}} und drücken Sie {{ui:Gelände erstellen}}. Das Gelände wird aus den Geländepunkten der Wolke erstellt, und BimCraft sagt, wie viele es behalten hat und wie weit die Geländepunkte der Wolke von der Fläche entfernt liegen. Das Werkzeug Gelände fragt dann nach Einheit, System und Bezugssystem, wie bei jeder Datei. Hat das Modell sein Gelände schon, werden Sie gefragt, bevor es ersetzt wird; die Plattform, die Pflasterung und die Bereiche bleiben. Siehe [Eine Punktwolke neben dem Modell zeigen](topic:point-clouds).

**Aus einer Datei.** {{ui:Vermessungsdatei öffnen…}} des Werkzeugs Gelände öffnet auch E57-, PLY-, PCD-, XYZ- und PTS-Scans sowie ein IFC-Modell, das eine Geländefläche enthält (ein Gelände mit einem trianguliertem Körper, wie das IFC-Gelände von CivilCraft).

**Detailgrad des Geländes.** Wählen Sie, wie viele Punkte das Gelände behält: 20.000, 50.000, 100.000 (der Start) oder 200.000 (als langsamer markiert). Eine Datei mit mehr Punkten wird auf den niedrigsten Punkt in jeder Zelle ausgedünnt, und das Ergebnis sagt, wie viele es von wie vielen gelesenen behalten hat und wie weit die weggelassenen Punkte vom Gelände entfernt liegen (typisch und größt). Mehr Punkte folgen dem Gelände genauer und machen jede Geländeänderung langsamer.

**Körper.** Das Gelände ist ein Volumenkörper. Wählen Sie unter {{ui:Körper}} {{ui:Bis zu einer Ebene unter dem tiefsten Punkt}} und geben Sie die {{ui:Tiefe unter dem tiefsten Punkt}} ein, oder {{ui:Konstante Dicke}} und geben Sie die {{ui:Geländedicke}} ein: Die Unterseite folgt dann dem Gelände in dieser Dicke. Eine konstante Dicke muss über null liegen.

**Teilbereiche.** Wählen Sie {{ui:Bereich}} in den Geländewerkzeugen und klicken Sie auf seine Ecken, um einen benannten Bereich des Geländes zu markieren: {{ui:Rasen}}, {{ui:Kies}}, {{ui:Bepflanzung}}, {{ui:Oberbodenstreifen}}, {{ui:Pflasterunterbau}} oder {{ui:Andere}}, jeweils mit eigenem {{ui:Name}} und eigener {{ui:Tiefe}} (über null). Er braucht mindestens drei Ecken und muss über dem Gelände liegen. Der Bereich folgt dem Gefälle, und {{ui:Eigenschaften}} gibt seine {{ui:Fläche (Grundriss)}}, {{ui:Fläche auf der Böschung}} und {{ui:Volumen}}. Bereiche bleiben erhalten, wenn Sie die Datei speichern und erneut öffnen.

**Aus CivilCraft.** Das Gelände von CivilCraft kommt über die Grundstücksverknüpfung (siehe [Nachbargebäude und Parzelle aus CivilCraft](topic:site-from-civilcraft)) als bearbeitbares Gelände an. Bei der Ankunft ersetzt es das Gelände an seiner Stelle und behält Ihre Plattformen, Pflasterungen und Bereiche; ein Schritt im Rückgängig stellt das vorherige Gelände wieder her.

## Gut zu wissen

- Das Gelände braucht ein IFC4-Modell, wie jedes neue Gebäude.
- Höhenlinien erscheinen im Grundriss des Geländegeschosses im Abstand, der in den **Eigenschaften** des Geländes eingestellt ist; jede fünfte ist stärker.
- Das Gelände wird als IFC-Geländeelement gespeichert (eine geschlossene trianguliert Fläche, damit Schnitte es schneiden); Plattform und Pflasterung werden mit ihm gespeichert. Löschen Sie das Gelände, um neu zu beginnen — seine Plattform und Pflasterung gehen mit.
