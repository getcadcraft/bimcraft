---
title: Innenwandansichten
summary: Ein Blatt erstellen, das die vier Wände eines Raums von innen zeigt, mit Maßen und Kennzeichnungen, und es als PDF speichern.
keywords: Innenwandansicht, Raum, Wand, Schrank, Küche, Ansicht, Blatt, PDF, Bemaßung, Kennzeichnung, Raum, A-501
from: 4dc3e4c3
---

## Was Sie tun

Wählen Sie einen Raum und erhalten Sie ein Blatt, das seine vier Wände so zeigt, wie Sie sie von innen sehen würden. Es ist für Küchen, Bäder und jeden Raum gemacht, in dem Sie die Schränke, Türen und Fenster an jeder Wand sehen müssen.

## Das Blatt erstellen

1. Wählen Sie den Raum. Im Grundriss klicken Sie bei eingeschaltetem {{ui:Zeichnen}} innerhalb des Raums. In der 3D-Ansicht oder im Modellbaum wählen Sie den Raum (einen IfcSpace).
2. Klicken Sie in den **Eigenschaften** auf {{ui:Innenwandansichten…}}.
3. Der Dialog öffnet sich mit dem Blatt.
4. Klicken Sie auf {{ui:PDF herunterladen}}, um es zu speichern. Die Datei heißt „<Datei> — Innenwandansichten — <Raum>.pdf“ und ist ein Vektor-PDF.
5. Klicken Sie auf {{ui:Schließen}}, wenn Sie fertig sind.

## Was das Blatt zeigt

Das Blatt hat vier Ansichten, zwei mal zwei, in einem Maßstab: dem größten Standardmaßstab, der passt. Sie heißen **Nordwand**, **Ostwand**, **Südwand** und **Westwand**. Ein Schriftfeld trägt die Blattnummer A-501, den Titel „Innenwandansichten — “ mit der Raumnummer und dem Namen, das Projekt und das Datum.

Jede Ansicht wird durch die Mitte des Raums geschnitten und blickt auf die Wand dieser Seite. Die Seitenwände und alles, was in ihnen geschnitten ist, etwa ein Fenster, erscheinen als graue Schnittflächen um die Ansicht herum. Die Ansicht endet kurz hinter der Wandfläche, sodass nichts hinter der Wand zu sehen ist.

Jede Ansicht zeigt:

- die Breite des Raums darunter, von Innenfläche zu Innenfläche;
- die Höhe des Raums daneben, vom Boden bis zum darüberliegenden Geschoss;
- eine Kennzeichnung an jeder Tür und jedem Fenster in dieser Wand, mit ihrer Marke (D1, W1 und so weiter): ein Rechteck bei Türen und ein Sechseck bei Fenstern, sofern das Projekt nichts anderes sagt (siehe [Türen und Fenster](topic:doors-and-windows), Kennzeichnungsformen);
- eine kreisförmige Kennzeichnung mit der Positionsnummer an jedem Bibliothekselement, das vor dieser Wand platziert ist: Schränke, Armaturen und Geräte.

:::note
Die Ansichten werden jedes Mal aus dem Modell erstellt, wenn Sie den Dialog öffnen, sodass sie immer dazu passen. Verschieben Sie einen Schrank und öffnen Sie den Dialog danach erneut.
:::

## Auf Ihren eigenen Blättern

Jede Wand jedes Raums ist auch eine Ansicht, die Sie auf ein selbst erstelltes Blatt setzen können: Klicken Sie im Projektbrowser auf {{ui:Neues Blatt}} und fügen Sie dann unter **Innenwandansichten** „101 Küche — Nordwand“ und die anderen hinzu. Sie kommt mit denselben Maßen und Kennzeichnungen.

## Noch nicht umgesetzt

Innenwandansichten im erzeugten Zeichnungssatz (sie entstehen aus den **Eigenschaften** eines Raums oder auf Ihren eigenen Blättern), Räume, die nicht überwiegend rechteckig sind (die Ansicht zeigt an jeder Seite des Raumkastens ein Quadrat), Zeichnen, Hinweise oder eigene Bemaßungen darauf und die Auswahl, welche Wände gezeigt werden. Siehe [Was noch nicht umgesetzt ist](topic:not-built-yet).
