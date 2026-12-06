---
title: Andere Modelle zur Koordination verknüpfen
summary: Ein anderes IFC-Modell neben Ihrem als Verweis anzeigen (nie zusammengeführt), es über gemeinsame Koordinaten, Kartenkoordinaten oder zwei Punkte platzieren, beim Zeichnen daran einrasten und es neu laden, wenn sich seine Datei ändert.
keywords: verknüpfen, verknüpftes Modell, Verweis, Xref, Koordination, Föderation, Tragwerk, MEP, Fachplaner, gemeinsame Koordinaten, Vermessung, Kartenkoordinaten, neu laden, entladen, Dokumentverweis, IfcDocumentReference
from: b66c30c6
---

## Was Sie tun

Zeichnen Sie gegen das Modell eines Fachplaners (das Tragwerk, die Versorgung, das Bestandsgebäude), ohne etwas in Ihre eigene Datei zu kopieren.

Ein **verknüpftes Modell** wird in der 3D-Ansicht gezeigt und in Ihren Grundrissen geschnitten, aber nie geändert und nie in Ihr Modell gespeichert. Ihr Modell behält nur die Verknüpfung: den Namen der Datei und wo sie liegt.

## Ein Modell verknüpfen

1. Klicken Sie im linken Bereich im Abschnitt {{ui:Verknüpfte Modelle}} auf {{ui:Modell verknüpfen…}} und wählen Sie die IFC-Datei. Sie wird sofort angezeigt, und ihre Zeile sagt **Angezeigt**.
2. Wählen Sie unter {{ui:Platzierung}}, wo sie hinkommt:
   - **Gemeinsame Koordinaten** (zum Start): Ihre Koordinaten sind die Ihren, so als wären beide Modelle vom selben Ursprung aus abgesteckt.
   - **Kartenkoordinaten**: Die Kartenkoordinaten beider Dateien richten sie aneinander aus (beide brauchen eine Kartenumrechnung; BimCraft sagt es, wenn eine keine hat).
   - **Über zwei Punkte…**: Klicken Sie einen Punkt im verknüpften Modell an, dann die Stelle in Ihrem; dann ein zweites Paar. Die Verknüpfung wird verschoben und gedreht (um die Senkrechte), um zu passen.
3. Jede Verknüpfung und jede Änderung der Platzierung ist ein Schritt: {{key:Mod+Z}} nimmt sie zurück.

## Damit arbeiten

- Die Grundrisse zeigen das verknüpfte Modell auf der Schnitthöhe des Geschosses in dünnen Linien, und das Werkzeug {{ui:Wand}} sowie die anderen Zeichenwerkzeuge rasten an seinen Ecken und Kanten ein.
- Wählen Sie seine Bauteile in der 3D-Ansicht, um ihre Eigenschaften zu lesen; ein verknüpftes Modell ist nie das, das Sie bearbeiten, daher ist sein Optionsfeld in {{ui:Modelle}} aus.
- **Hat sich die Datei geändert?** Wenn der Browser die Datei beobachten kann (eine Datei, die über seine Dateiauswahl geöffnet wurde, oder in Studio), lädt BimCraft die Verknüpfung einige Sekunden, nachdem die Datei erneut gespeichert wurde, selbst neu und sagt es. Sonst klicken Sie auf {{ui:Neu laden}}.
- {{ui:Entladen}} blendet sie aus und gibt den Speicher frei; die Verknüpfung bleibt in Ihrem Modell. {{ui:Laden…}} zeigt sie wieder (Sie wählen die Datei: Ein Browser kann eine Datei nicht von selbst über ihren Namen öffnen).
- Das × entfernt die Verknüpfung aus Ihrem Modell.

## Was Sie sehen sollten

- In Ihrer IFC-Datei: ein IfcDocumentReference für jede Verknüpfung (der Name der Datei), dem Projekt zugeordnet, und wo sie liegt, im Eigenschaftssatz CadCraft_Links des Projekts. Öffnen Sie Ihr Modell erneut, dann listet es seine Verknüpfungen als **Nicht geladen**, bis Sie sie laden.

:::note
Kollisionsprüfungen, Vergleichen und Suchen können eine geladene Verknüpfung wie jedes andere offene Modell verwenden: siehe [Mehrere IFC-Modelle zusammen ansehen](topic:several-models).
:::

:::tip
Ein Versorgungsmodell kann seine Steckdosen, Schalter und Verteiler an die Wände einer geladenen Verknüpfung setzen und die Beleuchtungsprüfung sowie die Last je Raum für die Räume der Verknüpfung ausführen: siehe [Die Räume und Wände eines verknüpften Modells verwenden](topic:linked-models-for-services).
:::
