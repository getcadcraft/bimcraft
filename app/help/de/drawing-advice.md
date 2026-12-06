---
title: Zeichenhinweis: ungewöhnliche Größen werden erstellt, mit einer Warnung
summary: BimCraft erstellt, was Sie verlangen. Eine Größe außerhalb des Üblichen wird zu einer Warnung in Probleme; sie hält Sie nie vom Zeichnen oder Speichern ab.
keywords: Hinweis, Warnung, Probleme, abgelehnt, wird nicht gezeichnet, zu klein, zu schmal, Minimum, Grenze, Treppenbreite, Steigung, Auftritt, Stütze, Rampe, Türgröße, Rasterlinie, Geschosshöhe, Gaube, Wendeltreppe, Plattenneigung, kurze Wand, keine Sperren
from: 2755dfe2
---

## Was Sie tun

Zeichnen Sie eine Größe, die nicht die übliche ist, und sehen Sie, wo BimCraft Sie darauf hinweist.

## Schritte

1. Zeichnen oder ändern Sie das Element, wie Sie es möchten, zum Beispiel eine Treppe von 400 mm Breite.
2. BimCraft erstellt sie, wie verlangt.
3. Öffnen Sie {{ui:Probleme}} in der oberen Leiste. Unter **Zeichenhinweis** steht eine Warnung, die das Element nennt, die Größe, die Sie angegeben haben, und den üblichen Bereich.
4. Klicken Sie auf die Warnung, um das Element zu wählen. Ändern Sie die Größe, wenn es ein Versehen war, oder lassen Sie sie: Eine Warnung kann mit oder ohne Begründung angenommen werden.

## Was ein Hinweis ist

Dies wurde früher abgelehnt. Jetzt wird es erstellt, jeweils mit einer Warnung:

- **Treppen**: schmaler als 500 mm oder breiter als 5 m; Steigungen außerhalb von 100 bis 300 mm; Auftritte außerhalb von 150 bis 600 mm.
- **Wendeltreppen**: ein Pfosten außerhalb von 40 bis 400 mm; Auftritte unter 100 mm Tiefe auf der Gehlinie.
- **Stützen**: unter 50 mm Durchmesser oder unter 300 mm hoch.
- **Rampen**: unter 300 mm breit. Eine gekrümmte Rampe warnt außerdem, wenn ihre Mittellinie oder ihre innere Kante (die steilere) steiler als 1:12 ist.
- **Türen und Fenster**: unter 100 mm breit oder hoch.
- **Rasterlinien**: unter 100 mm lang.
- **Wände**: eine Wand, die auf unter 50 mm Länge kommt, zum Beispiel durch ein Stutzen.
- **Geschosse**: unter 1 m oder über 100 m hoch (neues Gebäude, versetzte Geschosse, Höhe eines Geschosses).
- **Gauben**: außerhalb von 600 mm bis 12 m breit, eine Vorderwand außerhalb von 300 mm bis 4 m, ein Überstand über 1 m, Wände außerhalb von 50 bis 400 mm.
- **Gebäudeplateaus**: Seitenneigungen außerhalb von 1:1 bis 10:1.

## Was noch abgelehnt wird

Nur was nicht gebaut oder nicht gefunden werden kann, jeweils mit einer Meldung, die den Grund nennt:

- Eine Größe unter 10 mm (eine Wand unter 1 mm): Es gibt nichts zu bauen.
- Eine Gaube, die nicht breiter ist als das Zweifache ihrer Wanddicke: Ihre beiden Seitenwände würden sich treffen.
- Ein Gebäudeplateau mit Seitenneigungen steiler als 0,1:1 (das ist eine Stützwand) oder flacher als 100:1 (das Gelände liefe endlos weiter).
- Etwas, das dort, wo Sie es hingesetzt haben, nicht passt, ein Umriss, der sich selbst kreuzt, oder ein Element, das nicht mehr im Modell ist.

## Gut zu wissen

- Der Hinweis wird aus dem Modell berechnet, sodass er auch wieder da ist, wenn Sie die Datei später öffnen, und verschwindet, sobald die Größe richtig ist.
- Modellprüfungen, Regelwerk-Packs und IDS-Prüfungen listen ebenfalls nur auf, was sie finden. Nichts in {{ui:Probleme}} hält Sie vom Zeichnen oder Speichern ab.
- Die üblichen Bereiche sind allgemeine Praxis, keine Bauvorschrift. Für eine Vorschrift fügen Sie das Add-on Bauvorschriften hinzu und wählen Ihren Ort.

## Weiter

- [Ein Modell auf häufige Probleme prüfen](topic:model-checks)
- [Treppen und Geländer](topic:stairs-and-railings)
