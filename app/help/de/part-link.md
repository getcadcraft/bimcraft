---
title: Ein Element an PartCraft oder ModelCraft senden und zurücknehmen
summary: Eine Stütze, Konsole, ein Geländer oder ein Ausstattungsstück wählen, es in PartCraft oder ModelCraft mit dem umgebenden Gebäude entwerfen und die neue Form ins Modell zurücknehmen.
keywords: partcraft, modelcraft, Bauteil, Extrusion, Volumenkörper, CSG, senden, verknüpfen, Element, Stütze, Konsole, Zaun, Geländer, Ausstattung, entwerfen, Hin und zurück, übernehmen, geändert, Bauteil-Verknüpfungen
from: 2c329bbe
---

## Was Sie tun

Entwerfen Sie ein Element des Gebäudes in einer anderen App: Senden Sie es an PartCraft (schneiden, hinzufügen, bohren, Größe ändern) oder ModelCraft (drücken, ziehen, darauf zeichnen), ändern Sie es dort und bringen Sie die neue Form ins Modell zurück.

## Schritte

1. Wählen Sie ein Element im Modell: ein allgemeines Element, eine Ausstattung, eine Stütze, einen Träger, ein Geländer oder ein Möbelstück.
2. Wählen Sie {{ui:Bauteil-Verknüpfungen}} in der Werkzeugleiste und dann {{ui:An PartCraft senden}} oder {{ui:An ModelCraft senden}}. Die App öffnet sich in einem neuen Reiter mit dem Element darin (ein Bauteil in PartCraft, eine Gruppe in ModelCraft). Die Elemente innerhalb von 3 m werden daneben grau gezeichnet, damit Sie an Ort und Stelle entwerfen können. Dort können sie nicht geändert werden.
3. Ändern Sie es dort, dann wählen Sie in dieser App {{ui:Datei}} › {{ui:Exportieren}} › {{ui:Zurück an BimCraft speichern}}. Sie können so oft zurückspeichern, wie Sie möchten.
4. Zurück in BimCraft zeigt die Schaltfläche {{ui:Bauteil-Verknüpfungen}} eine Anzahl, und die Karte führt das Element als {{ui:In PartCraft geändert}} (oder {{ui:In ModelCraft geändert}}) auf, mit der Änderung von Größe und Volumen in Worten.
5. Wählen Sie {{ui:Anzeigen}}, um es zu betrachten, dann {{ui:Übernehmen}}, um dem Element die neue Form zu geben, oder {{ui:Meine behalten}}, um es unverändert zu lassen.

## Was Sie sehen sollten

- Das Übernehmen ist ein Rückgängig-Schritt. Das Element behält seinen Platz, seine GlobalId, seinen Typ, sein Material und seine Eigenschaften. Nur sein Körper wird ersetzt.
- Das Element erhält einen Eigenschaftssatz {{ui:CadCraft_PartLink}} mit der Verknüpfung, ihrem Status und der Revision.
- {{ui:Erneut senden}} öffnet dasselbe Element noch einmal, auf derselben Verknüpfung, in der App, aus der es zuletzt zurückkam.

## Gut zu wissen

- Wände, Böden, Dächer, Türen, Fenster, Treppen, Rampen und Räume werden von den Gebäudewerkzeugen aus einem Umriss gezeichnet und nach jeder Änderung neu aufgebaut. Ein Körper aus einer anderen App würde darüber geschrieben; deshalb werden sie mit einem Grund abgelehnt.
- Die Form kommt als eigene Volumenkörper von IFC zurück, wenn sie eine solche ist. Ein Teil, das in PartCraft aus einem geraden Element mit Extrusionen und Löchern entstanden ist, kommt als Extrusion mit jedem hinzugefügten oder geschnittenen Merkmal zurück ({{ui:CSG}}). Eine Form, die ein einziges gerades Prisma ist, aus einer der beiden Apps, kommt als eine Extrusion zurück ({{ui:SweptSolid}}). Alles andere (Verrundungen, gekrümmte oder modellierte Formen) kommt als Netz zurück (eine IFC-Tessellation). Die Statuszeile nach {{ui:Übernehmen}} sagt, welches.
- BimCraft prüft, dass die Volumenkörper die gesendete Form ergeben (Volumen und Größe). Ist das nicht der Fall, schreibt es stattdessen das Netz und sagt es.
- Verrundungen, Muster und der übrige Verlauf des Bauteils bleiben in PartCraft.
- Hat sich das Element im Modell geändert, nachdem Sie es gesendet haben, sagt die Karte es, bevor Sie übernehmen: Übernehmen ersetzt diese Änderungen.
- Nichts wird hochgeladen. Die beiden Apps sind Seiten derselben Website und reichen das Element in diesem Browser zwischen sich weiter. Beide müssen im selben Browser geöffnet sein.
- Das Element muss in PartCraft einen geschlossenen Volumenkörper bilden. Ein Element, dessen Form große offene Lücken hat, wird dort mit der Anzahl offener Kanten abgelehnt.
- Um zu übernehmen, machen Sie das Modell, das das Element enthält, zum aktiven.
