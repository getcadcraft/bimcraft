---
title: Menüs, Tasten und Maus
summary: Einen Menüstil wählen, der zu Ihrer bisherigen Arbeitsweise passt, jedem Befehl eine eigene Taste geben, Befehle zwischen Menüs verschieben und festlegen, was das Rad und jede Maustaste tun.
keywords: Menüstil, Menüs, Menüleiste, Menüband, Befehlszeile, Tastenkürzel, Hotkeys, Tasten, anpassen, neu belegen, Maus, Rad, umkehren, Zoomrichtung, mittlere Taste, Verschieben, Orbit, Zwei-Buchstaben-Tasten, exportieren, importieren, wechseln, vertraut
from: 59bc3c0a
---

Die Befehle von BimCraft sind dieselben, egal auf welchem Weg Sie sie erreichen. Ein **Menüstil** bestimmt nur, wo sie auf dem Bildschirm stehen, wie sie dort heißen und mit welchen Tasten sie laufen, sodass Sie Ihre Gewohnheiten behalten können. Wählen Sie einen in {{ui:Einstellungen}} ({{key:Mod+,}}) › {{ui:BimCraft}} › {{ui:Menüs, Tasten und Maus}}; die Änderung wirkt sofort, und dieser Browser merkt sie sich.

## Die fünf Stile

| Stil | Was Sie bekommen |
|---|---|
| {{ui:CadCraft}} | Die eigene Werkzeugleiste und Tasten von BimCraft ({{key:W}} Wand, {{key:D}} Tür, {{key:N}} Fenster, {{key:X}} Schnitt, {{key:F}} Einpassen). Der Anfang. |
| {{ui:Hausplanung}} | Eine Menüleiste (Datei, Bearbeiten, Bauen, Bibliothek, 3D, CAD, Werkzeuge, Ansicht) über einer Zeile mit Bauwerkzeugen, so wie Wohnungsplanungsprogramme sie anordnen. Dieselben einzelnen Tasten, dazu {{key:Mod+L}} für die Bibliothek, {{key:F9}} für die 3D-Ansicht, {{key:F10}} für den Grundriss und {{key:F11}} für beide. |
| {{ui:BIM-Menüband}} | Reiter mit großen Schaltflächen (Architektur, Einfügen, Beschriften, Ändern, Ansicht, Ausgabe) mit einem Menü Datei und Schnellschaltflächen rechts. Zwei-Buchstaben-Tasten: {{key:W}} dann {{key:A}} für eine Wand, {{key:D}} {{key:R}} Tür, {{key:W}} {{key:N}} Fenster, {{key:S}} {{key:C}} Schnitt, {{key:Z}} {{key:F}} Einpassen. Die mittlere Taste verschiebt; in 3D drehen {{key:Shift}} und die mittlere Taste die Ansicht, und ein Ziehen mit links oder rechts bewirkt nichts. |
| {{ui:Klassisches Zeichnen}} | Ein kleines Menüband und eine Befehlszeile, für Leute, die Befehle eintippen: WAND, TÜR, FENSTER, DACH, U (rückgängig), ZOOM, SCHNITT, PLOTTEN, EINFÜGEN, HILFE. Tippen Sie irgendwo los, und die Buchstaben gehen in die Befehlszeile; {{key:Enter}} führt aus, {{key:Enter}} ohne Eingabe wiederholt den letzten Befehl, {{key:Esc}} leert sie. Die mittlere Taste verschiebt; in 3D drehen {{key:Shift}} und die mittlere Taste die Ansicht, und ein Ziehen mit links oder rechts bewirkt nichts. |
| {{ui:Betrachter}} | Zum Öffnen und Prüfen von Modellen statt zum Zeichnen: Menüs {{ui:Datei}}, {{ui:Ansicht}}, {{ui:Anzeigen}}, {{ui:Prüfen}} und {{ui:Bearbeiten}} über einer Zeile mit Betrachtungswerkzeugen (einpassen, oben, vorne, seitlich, Schnitt, messen, ausblenden, isolieren, transparent, alles einblenden, gehen). Die Bauwerkzeuge warten in einem Menü {{ui:Modell}} am Ende. Dieselben Tasten wie im eigenen Stil von BimCraft. |

Die Menüs und Menübänder erscheinen, sobald ein Modell geöffnet oder ein neues Gebäude begonnen ist; davor öffnet der linke Bereich Dateien und beginnt Gebäude.

:::tip
Eine Taste, die zum eigenen Layout von BimCraft gehört, aber nicht zum gewählten Stil, tut nichts, und die Statuszeile sagt, wohin ihr Befehl gegangen ist („Im BIM-Menüband ist Schnitt SC“). {{key:Delete}}, {{key:Esc}}, {{key:Enter}}, {{key:Tab}}, {{key:Space}} und die Pfeiltasten behalten immer ihre Bedeutung, und ein laufendes Werkzeug behält seine eigenen Tasten: {{key:R}} und {{key:Tab}} beim Platzieren, {{key:W}} {{key:A}} {{key:S}} {{key:D}} beim Gehen, {{key:H}} bei den Werkzeugen Tür und Fenster, Zahlen, während Sie eine Länge eingeben.
:::

## Was der Wechsel des Stils ändert

Ein Stil ändert mehr als nur, wo die Schaltflächen stehen. Er kann auch Ihre Tastenkürzel und die Wirkung der Maustasten ändern. Unter den Stilkarten listet {{ui:Einstellungen}}, was der gewählte Stil tut: was auf dem Bildschirm ist, was ein Ziehen in 3D bewirkt, welche Tasten verschieben, das Rad und die Tastatur. Das Bildschirmlayout unter {{ui:Einstellungen}} › {{ui:Global}} › {{ui:Layout}} ist eine eigene Wahl: Ein Layout mit „Ribbon“ im Namen ist nicht dasselbe wie ein Menüband als Menüstil.

:::tip
**Ein Ziehen mit links dreht das 3D-Modell nicht mehr?** {{ui:BIM-Menüband}} und {{ui:Klassisches Zeichnen}} tun das absichtlich, wie die Programme, denen sie folgen. In diesen Stilen halten Sie {{key:Shift}} und ziehen mit der mittleren Taste, um zu drehen, oder benutzen den ViewCube. Um das Drehen mit Ziehen links zurückzubekommen, wählen Sie den eigenen Stil der App (die erste Karte) oder klicken Sie auf {{ui:Anpassen…}}, öffnen {{ui:Maus}} und stellen die linke Taste unter {{ui:Ziehen in den 3D-Ansichten}} auf Drehen.
:::

## Ihr eigener Stil

1. Wählen Sie den Stil, der Ihrem Wunsch am nächsten kommt, und klicken Sie auf {{ui:Anpassen…}}.
2. Suchen Sie unter {{ui:Tasten und Menüs}} einen Befehl (das Suchfeld hilft). Klicken Sie auf {{ui:Taste hinzufügen}} und drücken Sie die Taste, oder zwei Tasten hintereinander für eine Zwei-Buchstaben-Taste. Klicken Sie auf eine Taste, um sie zu entfernen.
3. Bei einer Menüleiste oder einem Menüband verschiebt {{ui:Wo er steht}} den Befehl in ein anderes Menü oder Bereich, oder zu {{ui:Nur Tasten}}.
4. Unter {{ui:Maus}} legen Sie das Rad, die Tasten, die den Grundriss verschieben, und die Wirkung jeder Taste in den 3D-Ansichten fest.
5. Geben Sie ihm einen Namen und klicken Sie auf {{ui:Speichern}}.

Ein eingebauter Stil zu speichern macht Ihre eigene Kopie („Meine Hausplanung“); der eingebaute ändert sich nie. Eine Taste, die zwei Befehlen zugewiesen ist, oder eine, die vor einer Zwei-Buchstaben-Taste laufen würde, die man tippen können müsste, wird rot angezeigt und muss behoben werden, bevor Sie speichern können.

## Maus

- **Mausrad**: {{ui:Nach oben scrollen vergrößert}} (der Anfang) oder {{ui:Nach oben scrollen verkleinert}}, und wie schnell. Ein Trackpad-Zoom mit zwei Fingern zoomt immer in die Richtung, in die sich Ihre Finger bewegen.
- **Grundriss und Zeichnungen verschieben mit**: jeder der linken, mittleren und rechten Tasten. {{key:Space}} und Ziehen verschiebt ebenfalls; ein Ziehen mit links verschiebt nur dort, wo ein Klick nichts wählen oder zeichnen würde.
- **Ziehen in den 3D-Ansichten**: {{ui:Eigene pro Ansicht}} behält die Tasten von BimCraft (links dreht, rechts verschiebt). Oder stellen Sie jede Taste auf Drehen, Verschieben, Zoomen oder nichts; {{key:Shift}} mit der Taste tauscht Drehen und Verschieben. Ein Klick ohne Ziehen wählt weiterhin.

## Hilfe und Info

{{key:F1}} oder die Schaltfläche {{ui:Hilfe}} öffnet diese Hilfe neben der Zeichnung. Das Menü Hilfe enthält außerdem {{ui:Über BimCraft}}, das die Version und Ausgabe zeigt, die Sie laufen lassen, einen Link zur Seite der App und eine Schaltfläche {{ui:Problem melden}}; die Befehlsübersicht findet es ebenfalls.

## Mitnehmen

{{ui:Exportieren}} speichert den verwendeten Stil als kleine `.ccinput.json`-Datei; {{ui:Importieren…}} fügt eine hinzu, von einem anderen Computer oder von einem Kollegen. Eine importierte Datei kann nur auf Befehle von BimCraft zeigen: Alles andere darin (ein Befehl, den diese Version nicht hat, eine Taste, die hier nicht funktioniert) wird ausgelassen und in der Statuszeile gezählt. {{ui:Diesen Stil löschen}} entfernt einen von Ihren eigenen.

:::note
Diese Einstellungen bleiben in diesem Browser. {{ui:Diesen Stil in jeder App verwenden}} unter den Stilkarten lässt jede App in ihrem passenden Stil öffnen (ihre eigene Werkzeugleiste, eine Menüleiste, ein Menüband oder Klassisches Zeichnen; {{ui:Betrachter}} gibt es nur in BimCraft und hat anderswo keine Entsprechung), mit den Änderungen, die Sie in jeder App gemacht haben; eine App ohne passenden Stil behält ihren eigenen. Wählen Sie einen anderen Stil in einer App, ändert das nur diese App.
:::

Siehe auch: [Tastatur und Maus](topic:keyboard) · [Einstellungen von BimCraft](topic:settings) · [Aus anderen BIM- und Zeichenprogrammen kommen](topic:coming-from)
