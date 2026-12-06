---
title: Bauelemente verschieben, kopieren, drehen, spiegeln, anordnen, ausrichten, verteilen und fixieren
summary: Wände, Böden, Stützen, Treppen und platzierte Bibliothekselemente verschieben, kopieren, drehen, spiegeln und wiederholen, sie ausrichten oder gleichmäßig verteilen und festhalten, was sich nicht bewegen darf; im Grundriss oder nach einer Auswahl in 3D.
keywords: verschieben, kopieren, drehen, wenden, spiegeln, umkehren, anordnen, wiederholen, fixieren, freigeben, sperren, ausrichten, verteilen, Abstand, Versatz, Basispunkt, Verschiebung, Wände, Stützen, Böden, MOVE, COPY, ROTATE, MIRROR, ARRAY, PIN, UNPIN, ALIGN, DISTRIBUTE, Shift+M, Shift+R, Shift+I
from: a235e7c2
---

## Was Sie tun

Verschieben Sie eine Wand, eine Stütze, einen Boden oder ein platziertes Bibliothekselement an eine neue Stelle, erstellen Sie Kopien davon oder richten Sie mehrere aus, ohne sie neu zu zeichnen.

## Namen und Tasten

Die Befehle heißen {{ui:Verschieben}}, {{ui:Kopieren}}, {{ui:Drehen}}, {{ui:Spiegeln}}, {{ui:Anordnung}}, {{ui:Ausrichten}}, {{ui:Verteilen}}, {{ui:Fixieren}} und {{ui:Freigeben}}. Sie können `MOVE`, `COPY`, `ROTATE`, `MIRROR`, `ARRAY`, `ALIGN`, `DISTRIBUTE`, `PIN`, `UNPIN` und `UNPINALL` in der Befehlszeile eintippen, wie in der Zeichen-App von CadCraft. Alle stehen im Menü {{ui:Ändern}} (neben {{ui:Bearbeiten}} in der Werkzeugleiste; ein Menü oder Reiter {{ui:Ändern}} in den anderen Layouts) und im Reiter {{ui:Ändern}} des angedockten Menübands. In BimCraft ist {{key:M}} Messen, daher hat Verschieben seine eigene Taste, {{key:Shift+M}}; Drehen ist {{key:Shift+R}} und Spiegeln ist {{key:Shift+I}} ({{key:R}} allein dreht weiterhin ein platziertes Element, und {{key:I}} allein ist Einfügen). Drücken Sie {{key:Esc}}, um einen Schritt zurückzugehen oder zu stoppen.

## Verschieben

1. Wählen Sie, was verschoben werden soll, im Grundriss oder in der 3D-Ansicht. Wände, Böden, Stützen und platzierte Bibliothekselemente können alle in einer Auswahl sein.
2. Drücken Sie {{key:Shift+M}} oder wählen Sie {{ui:Verschieben}}.
3. Klicken Sie auf einen Basispunkt, dann auf einen zweiten Punkt. Oder geben Sie nach dem Basispunkt eine Strecke ein und drücken {{key:Enter}}: Es geht in die Richtung, in die der Zeiger vom Basispunkt aus zeigt. Sie können auch `dx,dy` (oder `@dx,dy`) oder `Länge<Winkel` eintippen.
4. Drücken Sie {{key:C}}, um {{ui:Kopieren}} einzuschalten: Jedes Verschieben erstellt dann Kopien und bleibt für das nächste bereit. Drücken Sie {{key:Esc}}, um aufzuhören.

Beide Punkte können auch in der 3D-Ansicht angeklickt werden: Mit eingeschaltetem Verschieben trifft der Zeiger die Höhe des Bodens des Geschosses, sodass ein Klick dort ein Punkt des Grundrisses ist. Halten Sie {{key:Shift}} beim Klicken, um stattdessen ein anderes Element zu wählen. Verwenden Sie einen Grundriss, Oben, Vorne oder Seitlich, wie Sie möchten: Die Punkte liegen immer auf diesem Geschoss.

Eine Wand nimmt ihre Türen und Fenster mit. Ein gezeichneter Boden nimmt seine Öffnungen mit. Räume, Böden und Decken, die den Wänden folgen, werden aktualisiert. Wände, die an die verschobene Wand angeschlossen waren, bleiben, wo sie sind.

Jedes Verschieben ist eine Änderung: Ein {{key:Mod+Z}} macht sie rückgängig, und sie wird an alle in einer Live-TeamWork-Sitzung übermittelt. Kopieren funktioniert für Wände (mit ihren Türen und Fenstern), Böden, Stützen, Treppen, Rampen, Geländer, Dachflächen, Leuchten und andere Geräte, die nicht an einer Wand sind, Pflasterung und platzierte Bibliothekselemente. Ein Hintergrundbild wird nicht kopiert.

## Drehen

1. Wählen Sie, was gedreht werden soll, und drücken Sie {{key:Shift+R}} oder wählen Sie {{ui:Drehen}}.
2. Klicken Sie auf den Mittelpunkt der Drehung.
3. Entweder geben Sie einen Winkel in Grad ein und drücken {{key:Enter}} (ein positiver Winkel dreht gegen den Uhrzeigersinn, ein negativer im Uhrzeigersinn), oder Sie klicken eine Bezugsrichtung und dann die neue Richtung. Die Drehung folgt dem Zeiger in 15°-Schritten; halten Sie {{key:Shift}} für einen beliebigen Winkel. Die Leiste hat außerdem ein Feld {{ui:Winkel}} und eine Schaltfläche {{ui:Drehen}}.
4. Drücken Sie {{key:C}} (oder {{ui:Kopieren}} in der Leiste), um die Originale an ihrem Platz zu lassen und eine gedrehte Kopie zu machen.

Eine Wand nimmt ihre Türen und Fenster mit sich herum. Eine Wand außerhalb der Auswahl, die an einem Ende einer gedrehten Wand endet, folgt diesem Ende, sodass ein Raum geschlossen bleibt. Stützen und Treppen drehen sich mit der Auswahl; ein Bibliothekselement dreht sich um den Mittelpunkt und wird um denselben Winkel gedreht. Die Einrastungen sind dieselben wie bei Verschieben. Es ist ein Schritt in **Änderungen**.

## Spiegeln

1. Wählen Sie, was gespiegelt werden soll, und drücken Sie {{key:Shift+I}} oder wählen Sie {{ui:Spiegeln}}.
2. Klicken Sie zwei Punkte an: Sie bilden die Spiegelachse. Oder halten Sie {{key:Alt}} und klicken Sie auf eine Wand, um um deren Mittellinie zu spiegeln.
3. {{ui:Kopieren}} ist eingeschaltet, sodass die Originale bleiben und das Spiegelbild hinzugefügt wird. Drücken Sie {{key:C}} vor dem zweiten Klick, um die Originale selbst zu spiegeln.

Eine gespiegelte Wand behält ihre Außenseite außen: Ihre Außenseite, eine linke oder rechte Ortungslinie und eine Krümmung tauschen die Seiten, sodass die Schichten einer Außenwand in der richtigen Reihenfolge bleiben. Türen und Fenster kommen mit, schwenken zur gespiegelten Fläche und behalten ihr Angelende. Eine Treppe läuft in gespiegelter Richtung hinauf (ihre Wendung und ihre Geländerseite tauschen), und eine gekrümmte Rampe windet sich in die andere Richtung.

Manche Dinge können noch nicht richtig gespiegelt werden: platzierte Bibliothekselemente, Hintergrundbilder und Wände mit einem bearbeiteten Profil, einem angebundenen Kopf oder einer Schräge. BimCraft sagt, welches es ist, und ändert nichts; nehmen Sie es aus der Auswahl und versuchen Sie es erneut.

## Anordnung

Wählen Sie, was wiederholt werden soll, und wählen Sie {{ui:Anordnung}}. Die Kopien sind einfache Kopien: Sie sind nicht miteinander verknüpft.

- **Reihe**: Setzen Sie {{ui:Anzahl}} (wie viele insgesamt, das Original eingerechnet) und den Abstand. Klicken Sie einen Basispunkt und einen zweiten Punkt, um den Abstand festzulegen, oder geben Sie ihn in {{ui:Abstand}} ein (`1000`, `dx,dy` oder `Länge<Winkel`) und drücken Sie {{ui:Übernehmen}}. Ist {{ui:Einpassen}} eingeschaltet, ist die Strecke, die Sie angeben, der ganze Lauf: Die letzte Kopie landet dort, und die übrigen werden gleichmäßig dazwischen verteilt.
- **Um einen Mittelpunkt**: Setzen Sie {{ui:Anzahl}} und {{ui:Füllwinkel}} (360 geht ganz herum), dann klicken Sie den Mittelpunkt an. Jede Kopie wird mit dem Mittelpunkt gedreht.

Die ganze Anordnung ist ein Schritt in **Änderungen**.

## Fixieren und freigeben

{{ui:Fixieren}} hält das Gewählte an seinem Platz fest. Ein fixiertes Element kann nicht verschoben, gedreht, gespiegelt, gestutzt, geteilt, durch eine Bearbeitung einer angeschlossenen Wand gestreckt oder gelöscht werden, bis Sie es mit {{ui:Freigeben}} lösen. Ein Versuch sagt zum Beispiel „Wand ist fixiert. Geben Sie sie zuerst frei.“ Ein fixiertes Element kann weiterhin kopiert werden, und sein Typ und seine Eigenschaften können weiterhin geändert werden.

Fixieren funktioniert bei allem, was Sie wählen können, auch bei Elementen, die ein anderes Programm gezeichnet hat. Eine kleine Fixiermarkierung erscheint an einem gewählten Element, das fixiert ist, und die {{ui:Eigenschaften}} haben ein Kästchen {{ui:Gelenkig}}. {{ui:Alle freigeben}} im Menü {{ui:Ändern}} gibt alle fixierten Elemente auf einmal frei. Die Fixierung wird in der Datei gehalten, sodass sie nach dem Speichern und erneuten Öffnen noch da ist.

## Ausrichten

Wählen Sie zwei oder mehr Elemente, wählen Sie {{ui:Ausrichten}}, dann eine Seite (links, Mitte, rechts, oben, Mitte oder unten) und woran ausgerichtet werden soll: die gewählte Menge, das zuerst gewählte, das zuletzt gewählte oder ein Punkt, den Sie anklicken. Drücken Sie in der Leiste {{ui:Ausrichten}}.

## Verteilen

Wählen Sie drei oder mehr Elemente, wählen Sie {{ui:Verteilen}}, dann eine Richtung (quer oder nach unten) und den Abstand: gleiche Zwischenräume zwischen ihnen oder gleiche Mittelpunkte. Die beiden an den Enden bleiben, wo sie sind.

Wände, die Ausrichten oder Verteilen verschiebt, behalten ihre Verbindungen, wie beim Verschieben: Eine Wand, die an eine verschobene Wand angeschlossen ist, gleitet mit ihrem Ende entlang der eigenen Linie, um angeschlossen zu bleiben; Trennwände, die in sie stoßen, kommen mit; und zwei verbundene Wände, die beide verschoben werden, behalten ihre Ecke, wo sich ihre neuen Linien treffen. Räume bleiben geschlossen. Es ist ein Schritt in **Änderungen**.
