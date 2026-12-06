---
title: Böden in beliebiger Form, erhöhte und abgesenkte Bereiche, Öffnungen und Rampen
summary: Einen Boden oder eine Platte über seinen Umriss zeichnen (einen Balkon, einen Kragarm, ein Podest, ein Flachdach), Öffnungen darin schneiden und Rampen mit ihren Podesten zeichnen.
keywords: erhöhter Boden, abgesenkter Boden, versenkt, Sitzgrube, Plattform, Podest, Stufe absenken, erhöhter Bereich, Treppenhaus, Rampenöffnung, lichte Höhe, gekrümmte Rampe, Wendelrampe, Rampe um eine Kuppel, Boden, Platte, Flachdach, Dachplatte, Umriss, Balkon, Kragarm, Podest, Terrasse, Bodenöffnung, Loch, Schacht, Hohlraum, Rampe, Gefälle, barrierefreie Rampe, Rollstuhlrampe, 1:12, IfcRamp, IfcSlab
from: 5d1745d3
---

## Was Sie tun

Erstellen Sie Böden, die sich nicht an Räume halten, etwa einen Balkon über die Wände hinaus, und zeichnen Sie Rampen zwischen Geschossen.

## Einen Boden über seinen Umriss zeichnen

1. Schalten Sie {{ui:Zeichnen}} ein, wählen Sie das Geschoss, dann {{ui:Build}} › {{ui:Boden nach Umriss}}.
2. In der Zeile unter den Werkzeugen wählen Sie die Art (Betonplatte oder Holzboden), ihre Verwendung (Boden, Podest oder Flachdach), ihre Dicke und wo ihre Oberseite über dem Geschoss liegt (0 = gleich mit dem Boden des Geschosses; ein negativer Wert setzt sie tiefer).
3. Klicken Sie die Ecken an. Das Werkzeug rastet an Wänden, Rasterlinien und ihren Schnittpunkten ein; halten Sie {{key:Shift}}, um eine Kante rechtwinklig zu halten. Die Länge jeder Kante und die Fläche werden mit angezeigt. {{key:Backspace}} nimmt die letzte Ecke zurück.
4. Klicken Sie die erste Ecke erneut an, doppelklicken Sie oder drücken Sie {{key:Enter}}, um abzuschließen.

## Einen Teil eines Bodens erhöhen oder absenken

Zeichnen Sie eine erhöhte Plattform oder einen abgesenkten Bereich auf einem Boden, den Sie schon haben, egal ob er mit {{ui:Decke}} oder nach seinem Umriss gezeichnet wurde.

1. Wählen Sie in der Gruppe Zeichnen {{ui:Decke}} und stellen Sie das erste Feld auf **Erhöhter oder abgesenkter Bereich**. (Dieselbe Wahl steht in **Boden nach Umriss** als Verwendung, und ein gewählter Boden nach Umriss hat in den {{ui:Eigenschaften}} eine Schaltfläche **Einen auf diesem Boden zeichnen**.)
2. Wählen Sie **Abgesenkt** oder **Erhöht** und geben Sie **Um** ein, wie viel. Lassen Sie die Dicke leer, um sie so dick zu machen wie den Boden darunter.
3. Klicken Sie die Ecken innerhalb des Bodens an und schließen Sie wie bei einem Boden ab. Der ganze Umriss muss auf einem Boden liegen; er darf den Rand dieses Bodens berühren.

Der Boden um ihn wird auf den Umriss geschnitten. Die Fläche ist ein eigenes Objekt: Klicken Sie darauf, um **Abgesenkt/Erhöht**, **Um**, seine Dicke, sein Material und die **Dicke der Randflächen** zu ändern. Verschieben Sie sie oder ziehen Sie ihre Griffe, und der Schnitt folgt; löschen Sie sie, und der Boden ist wieder ganz. Ändert sich die eigene Höhe des Bodens, behält der Bereich seine Stufe. Seine **Randflächen** sind die senkrechten Flächen zwischen den beiden Böden: die Seiten einer Plattform oder die Seiten eines abgesenkten Bereichs. Ein Bereich kann innerhalb eines anderen Bereichs gezeichnet werden. 12 Zoll ist der Ausgangswert für **Um**: Er ist unserer, nicht aus einer Norm.

**Die Kante sichern** in seinen {{ui:Eigenschaften}} fügt ringsum ein Geländer oder eine halbe Wand hinzu, als gewöhnliches eigenes Element, das Sie danach bearbeiten können. Es folgt dem Bereich danach nicht, es läuft ganz herum (löschen oder zeichnen Sie es neu, wo es einen Zugang geben soll), und hier wird nicht gesagt, ob ein Geländer nötig oder ausreichend ist. Wird ein Bereich teilweise von seinem Boden weggezogen, wird nur der Teil auf dem Boden geschnitten. Wird der Boden gelöscht, auf dem er gezeichnet wurde, bleibt der Bereich als eigener Boden bestehen.

## Eine Öffnung schneiden

Klicken Sie auf den Boden (in der 3D-Ansicht oder auf seinen Umriss im Grundriss) und klicken Sie dann in den **Eigenschaften** auf {{ui:Öffnung hinzufügen}}, dann die Ecken der Öffnung innerhalb des Bodens, und schließen Sie wie oben ab. Die {{ui:Eigenschaften}} des Bodens listen seine Öffnungen auf, jede mit {{ui:Löschen}}, und seine Fläche ohne sie.

## Einen Boden umformen

Klicken Sie im Grundriss auf einen Boden (bei eingeschaltetem {{ui:Wählen}}). Bei jeder Ecke erscheint ein quadratischer Griff, und in der Mitte jeder langen Kante ein runder Griff.

- **Eine Ecke verschieben:** Ziehen Sie ihren quadratischen Griff. Die beiden Kanten, die dort zusammenlaufen, folgen. Sie rastet wie beim Werkzeug Wand ein; halten Sie {{key:Shift}} für rechte Winkel. Die beiden Kantenlängen und die Fläche werden beim Ziehen angezeigt. Geben Sie eine Länge ein und drücken Sie {{key:Enter}}, um die Kante zu setzen, die gestreckt wird (gemessen von der vorigen Ecke; halten Sie {{key:Alt}}, um von der nächsten aus zu messen).
- **Eine Kante verschieben:** Ziehen Sie ihren runden Griff. Die ganze Kante verschiebt sich parallel zu sich selbst, und die Kanten daneben werden gestreckt; so machen Sie ein Rechteck breiter. Geben Sie eine Strecke ein und drücken Sie {{key:Enter}} für ein genaues Verschieben.
- **Eine Ecke hinzufügen:** Halten Sie {{key:Ctrl}} (oder {{key:Alt}}) und ziehen Sie den runden Griff einer Kante: Dort erscheint eine neue Ecke und folgt dem Zeiger. Ein {{key:Ctrl}}-Klick ohne Bewegen fügt die Ecke hinzu und lässt sie stehen.
- **Eine Ecke entfernen:** Ziehen Sie sie auf die Ecke daneben, oder klicken Sie auf ihren quadratischen Griff (er füllt sich aus) und drücken Sie {{key:Delete}}. Ein Boden behält immer mindestens drei Ecken.
- {{key:Esc}} bricht ein Ziehen ab. Jedes Ziehen ist ein Schritt: {{key:Mod+Z}} nimmt es zurück.

Eine Änderung, die den Umriss über sich selbst kreuzen, eine Öffnung außerhalb des Bodens lassen oder den Boden unter 0,1 m² (etwa 1 sq ft) verkleinern würde, wird mit einer Meldung abgelehnt, und der Umriss springt zurück. Öffnungen bleiben, wo sie sind. Die Dicke, Art, Verwendung, das Geschoss und **Oberseite über dem Geschoss** ändern sich nicht; der Körper, das Grundrisssymbol, die Fläche in Listen, die Räume, die er begrenzt, und was dem Boden folgt, werden wie nach jeder anderen Änderung aktualisiert.

Der Umriss eines gezeichneten Bodens besteht aus geraden Kanten, daher gibt es keine gekrümmten Kanten zu bearbeiten. Ein Boden mit vielen kurzen Kanten (die runden Böden der Kuppelgeneratoren haben 48) ist leichter zu handhaben nach **Umriss vereinfachen** in den {{ui:Eigenschaften}}: Geben Sie eine Toleranz ein und drücken Sie {{ui:Vereinfachen}}. Ecken, die innerhalb dieses Abstands zum neuen Umriss liegen, werden entfernt; nichts ändert sich, bis Sie die Schaltfläche drücken, und dieselben Ablehnungen gelten. Die {{ui:Eigenschaften}} zeigen auch die Anzahl der Ecken.

## Eine Rampe zeichnen

1. Schalten Sie {{ui:Zeichnen}} ein und wählen Sie {{ui:Rampe}} (im Menü **Treppen und Rampen** der Gruppe Zeichnen). Stellen Sie ihre Breite ein und ob sie **zum darüberliegenden Geschoss** oder **um eine Stufenhöhe nach oben**, die Sie eingeben, geht.
2. Wählen Sie, wie sie festgelegt wird: **nach Neigung** (zunächst 1:12; die Rampe ist so lang, wie es die Höhe braucht) oder **nach Länge** (Ihr zweiter Klick legt die Länge fest, und die Neigung folgt).
3. Klicken Sie auf den Fuß der Rampe (die Mitte ihrer unteren Kante), dann auf die Richtung nach oben. Die Vorschau zeigt ihre Länge, ihre Läufe und ihre Neigung.

Eine Höhe von mehr als 30 Zoll (760 mm) wird in Läufe mit einem 5 Fuß (1525 mm) langen Podest dazwischen geteilt. Dies sind übliche Planungswerte, nicht Ihre Vorschrift: Prüfen Sie die Regeln dort, wo Sie bauen. Eine Rampe, die steiler als 1:12 ist, wird in ihren {{ui:Eigenschaften}} markiert.

## Eine gekrümmte Rampe zeichnen

1. Wählen Sie {{ui:Rampe}} im Menü **Treppen und Rampen** der Gruppe Zeichnen und stellen Sie **Form** auf **Gekrümmt**. Ein Feld **Richtung** erscheint (**Wo ich klicke**, **Gegen den Uhrzeigersinn** oder **Im Uhrzeigersinn**). **Oben**, **Steigung** und **B** (Breite) funktionieren wie bei einer geraden Rampe.
2. Wählen Sie, wie sie festgelegt wird: **Neigung** (zunächst 1:12; die Rampe windet sich, so weit die Höhe es braucht) oder **Überstrichener Winkel** (der Winkel zwischen Ihrem zweiten und dritten Klick, mit Podesten; die Neigung folgt).
3. Klicken Sie auf den Mittelpunkt der Kurve, dann auf den Fuß der Rampe: Sein Abstand vom Mittelpunkt ist der Radius der Mittellinie, und die Linie vom Mittelpunkt durch den Fuß ist, wo die Rampe beginnt. Klicken Sie dann auf die Richtung der Windung. Bei Neigung wählt dieser Klick nur im oder gegen den Uhrzeigersinn; bei Winkel legt er außerdem fest, wie weit sich die Rampe windet.

Die Neigung wird auf der Mittellinie gemessen. Die innere Kante ist steiler (die Neigung der Mitte mal dem inneren Radius über den Radius) und die äußere flacher: Die Vorschau, der Grundriss und die {{ui:Eigenschaften}} zeigen die Neigung an der inneren Kante, und ein Hinweis erscheint, wenn sie steiler als 1:12 ist, einem üblichen Planungswert, nicht Ihrer Vorschrift. Ein Radius, so klein, dass die innere Kante steiler als 1:4 wäre, oder ein innerer Radius von null oder weniger wird mit einer Meldung abgelehnt. Eine Höhe von mehr als 30 Zoll (760 mm) wird in Läufe geteilt, mit einem 5 Fuß (1525 mm) langen Podest dazwischen, entlang der Mittellinie gemessen. Eine gekrümmte Rampe darf sich höchstens viermal um sich selbst winden.

In den {{ui:Eigenschaften}} hat eine gekrümmte Rampe **Radius**, **Richtung**, **Neigung** oder **Überstrichener Winkel** und zeigt die Neigung an ihrer inneren Kante; jede Änderung zeichnet sie neu. In der IFC-Datei ist sie eine IfcRamp (Wendelrampe) aus IfcRampFlight-Körpern (Wendel) und Podestplatten.

## Der Schnitt in dem Boden darüber

Sie zeichnen die Rampe; die Öffnung darüber wird für Sie berechnet. Mit angehaktem **Boden darüber schneiden** (das ist es bei einer Rampe, die Sie zeichnen) wird jeder Boden auf einem höheren Geschoss über dem Teil der Rampe geschnitten, an dem der Raum zwischen Rampe und Unterseite dieses Bodens geringer ist als die **lichte Höhe**, die Sie eingeben. Es arbeitet an Böden, die mit {{ui:Decke}} gemacht wurden, und an Böden, die nach ihrem Umriss gezeichnet wurden, egal ob vor oder nach der Rampe. Ändern Sie die Rampe, ihre lichte Höhe oder die Böden, und der Schnitt folgt; entfernen Sie das Häkchen oder löschen Sie die Rampe, und die Böden sind wieder ganz. Der Grundriss des Geschosses darüber zeigt den Schnitt gestrichelt. Die Ausgangs-Lichthöhe von 7 Fuß ist unser Wert, nicht aus einer Norm.

Was es nicht tut: Böden auf dem eigenen Geschoss der Rampe (eine Plattform, auf die die Rampe führt) und Flachdächer werden nie geschnitten; der Schnitt ist so breit wie die Rampe, ohne zusätzlichen Rand; Wände, Decken und Träger im Weg werden nicht geschnitten oder gemeldet; und die Nettofläche des Bodens in Listen wird durch eine Treppen- oder Rampenöffnung nicht verringert. Eine Rampe, die vor dieser Version gemacht oder von einem Add-on erstellt wurde, schneidet nichts, bis Sie das Häkchen setzen.

## Was Sie sehen sollten

- Jeder Boden, jede Öffnung und jede Rampe ist ein Schritt: {{key:Mod+Z}} nimmt sie zurück.
- Im Grundriss der Umriss eines gezeichneten Bodens (eine Öffnung ist gekreuzt gezeichnet) und der Umriss einer Rampe, ihre Läufe, Podeste und ein Pfeil nach oben mit ihrer Neigung.
- Eigenschaften für einen gezeichneten Boden (Art, Verwendung, Dicke, Oberseite, Fläche, Ecken, Vereinfachen, Öffnungen); Griffe an einem gewählten Boden und an einer Rampe (Breite, Oberseite, Höhe, Neigung oder Länge; eine gekrümmte Rampe fügt Radius, Richtung und die Neigung an der inneren Kante hinzu); {{key:Delete}} entfernt beides.
- Eine Rampe zum darüberliegenden Geschoss, gerade oder gekrümmt, folgt diesem Geschoss, wenn sich seine Höhe ändert.
- In der IFC-Datei: Ein gezeichneter Boden ist eine Platte (IfcSlab, ein Boden, ein Podest oder, mit der Verwendung **Flachdach**, ein Dach: PredefinedType ROOF, benannt „Flachdach“, als außen markiert), mit ihren ausgeschnittenen Öffnungen (IfcOpeningElement); eine Rampe ist eine IfcRamp aus geneigten Läufen (IfcRampFlight) und Podestplatten, mit ihrer Neigung und Breite.

:::note
Auf diese Weise gezeichnete Böden bleiben dort, wo Sie sie gezeichnet haben. Böden, die mit {{ui:Decke}} gemacht wurden, folgen den Räumen, wenn sich die Wände bewegen: siehe [Räume, Böden, Decken und Dächer](topic:floors-and-roofs).
:::
