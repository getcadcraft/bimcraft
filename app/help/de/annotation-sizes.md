---
title: In voller Größe zeichnen, nach Maßstab beschriften
summary: Das Gebäude wird immer in voller Größe gezeichnet. Text, Bemaßungen, Kennzeichnungen, Raumnamen, Rasterblasen und Symbole werden auf dem Papier in Millimetern, wie gedruckt, bemessen und behalten diese Größe, wenn sich der Maßstab einer Zeichnung von 1:100 auf 1:50 ändert.
keywords: Beschriftungsmaßstab, beschriftungsfähig, Textgröße, Texthöhe, Papierhöhe, Bemaßungstextgröße, Kennzeichnungsgröße, Raumnamengröße, Rasterblase, Symbolgröße, Zeichnungsmaßstab, 1:50, 1:100, Büronorm, Beschriftung, 1:1 zeichnen, volle Größe, Blatttext
from: eb90ac5d
---

## Was Sie tun

Legen Sie einmal für das Gebäude fest, wie hoch die Schrift Ihrer Zeichnungen auf dem Papier ist. Sie skalieren das Modell nie und ändern die Textgröße nie für einen Maßstab: BimCraft berechnet die Größe aus der Papierhöhe und dem Maßstab der Zeichnung.

## So funktioniert es

- Das Modell ist in voller Größe. Eine Wand von 10 m Länge ist in jedem Maßstab 10 000 mm lang.
- Eine Beschriftung hat eine **Papierhöhe**: die Höhe eines Großbuchstabens auf dem gedruckten Blatt, in Millimetern.
- Bei einem Maßstab von 1:100 ist ein Text von 2,5 mm im Modell 250 mm hoch; bei 1:50 sind es 125 mm. Auf dem Papier sind es in beiden Fällen 2,5 mm.
- Grundrisssymbole (Elektro, Sanitär) werden in Papier-Millimetern gezeichnet und folgen derselben Regel.

## Schritte

1. Öffnen Sie den Projektbrowser. Klicken Sie unter {{ui:Blätter}} auf {{ui:Beschriftungsgrößen…}}.
2. Geben Sie eine Höhe in Millimetern für die Arten ein, die Sie festlegen möchten: {{ui:Notizen und Beschriftungen}}, {{ui:Bemaßungstext}}, {{ui:Kennzeichnungen und Geschossnamen}}, {{ui:Raumnamen}}, {{ui:Buchstaben der Rasterblasen}}, {{ui:Ansichtstitel auf Blättern}} und {{ui:Text in Listen}}. Ein leeres Feld behält die eigene Größe von BimCraft, grau dargestellt.
3. Klicken Sie auf {{ui:Speichern}}. Das ist ein einziger Schritt, den Sie rückgängig machen können.

Derselbe Dialog legt Form und zweite Zeile der Kennzeichnungen für Türen und Fenster fest: siehe [Türen und Fenster](topic:doors-and-windows), Kennzeichnungsformen.

Ab dann verwenden jedes Blatt, der Zeichnungssatz, das PDF des Grundrisses sowie die Ansichten und Schnitte diese Größen. Der Abstand zwischen einer Maßlinie und ihrem Text, die Größe einer Rasterblase und die Höhe einer Listenzeile wachsen mit ihrem Text.

## Ein Grundriss mit eigenem Maßstab

Geben Sie einem Grundriss in seinem Ansichtsbereich einen Maßstab ({{ui:Maßstab}}; siehe [Ansichten und Blätter](topic:views-and-sheets)). Dann gilt:

- Auf dem Bildschirm werden Raumnamen, Kennzeichnungen, Bemaßungstext und Rasterblasen in ihrer gedruckten Größe im Verhältnis zum Modell gezeichnet, sodass Sie sehen, was das Blatt zeigen wird;
- Grundrisssymbole und ihre Kennzeichnungen sind für diesen Maßstab bemessen. Ändern Sie den Maßstab von 1:100 auf 1:50, sind sie im Modell halb so groß und auf dem Papier gleich groß.

Ein Grundriss ohne eigenen Maßstab behält seinen festen Bildschirmtext, und seine Symbole sind wie bisher für 1:50 bemessen (1/4" = 1'-0" in Fuß und Zoll).

## Die Größen Ihres Büros

Ist das Add-on Standardrichtlinien eingeschaltet, legen Sie die Höhen des Büros in den Einstellungen unter Global › Standardrichtlinien › {{ui:Beschriftungsgrößen auf Papier}} fest. Ein neues Gebäude übernimmt sie, wenn Sie auf {{ui:Erstellen}} klicken. In einem bereits begonnenen Gebäude hat der Dialog {{ui:Größen meines Büros verwenden}}. Siehe [Standardrichtlinien](topic:default-policies).

## Die Größen eines Regelwerk-Packs

Ein Regelwerk-Pack kann die Texthöhen vorgeben, die sein Ort verlangt (das Add-on Bauvorschriften, Zeichenkonventionen). Aktivieren Sie das Pack unter Einstellungen › {{ui:Bauvorschriften}} und klicken Sie dann im Dialog auf {{ui:Größen eines Regelwerk-Packs verwenden}}: Die Felder füllen sich, Sie prüfen sie und speichern. Eine Größe, die ein Pack in Punkt angibt, ist eine Schriftgröße und wird in eine Großbuchstabenhöhe umgerechnet; prüfen Sie sie. Erst beim Speichern wird etwas festgelegt.

## Was Sie sehen sollten

- Dieselbe Texthöhe in Millimetern auf einem Blatt bei 1:100 und auf einem Blatt bei 1:50, während der Grundriss bei 1:50 doppelt so groß ist.
- Die Größen gehen mit dem Gebäude mit: Sie werden in seiner IFC-Datei gespeichert.

## Gut zu wissen

- Die eigenen Größen von BimCraft sind die, die seine Blätter schon immer verwendet haben (etwa 1,5 mm Großbuchstaben für Bemaßungstext). Sie sind keine Zeichennorm; legen Sie die Ihres Büros fest.
- Eine Höhe muss zwischen 0,5 und 50 mm liegen.
- Schriftfelder des Schriftfeldes und Legenden von Stichworten sind davon nicht betroffen: Sie behalten ihre eigenen Größen.
