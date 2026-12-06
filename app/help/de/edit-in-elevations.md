---
title: In Ansichten und Schnitten bearbeiten, Blattgrößen, Schriftfelder und Umbenennen
summary: Wände, Türen, Fenster und Geschosse verschieben und Wände, Öffnungen, Geschosse, Bemaßungen und Hinweise direkt in einer Ansicht oder einem Schnitt zeichnen; eigene Blattgrößen und Schriftfelder als Daten behalten und Familien, Größen und Elemente im Projektbrowser umbenennen.
keywords: neues Geschoss in Ansicht, Bemaßung in Ansicht, in Ansicht bearbeiten, in Schnitt bearbeiten, Ansichtsfenster, Schnittansicht, Wand in Ansicht verschieben, Fensterbrüstung, Geschosshöhe, Geschoss ziehen, Wand im Schnitt zeichnen, Hinweise auf Ansicht, Beschriftung, Blattgröße, eigene Blattgröße, Papierformat, Schriftfeld, Schriftfeldvorlage, Blattformat, Rahmen, Felder, Auftraggeber, gezeichnet von, Revision, Familie umbenennen, Typ umbenennen, Element umbenennen, Projektbrowser
from: 164a857c
---

## Was Sie tun

Ändern Sie das Gebäude dort, wo Sie es von der Seite sehen, richten Sie die Blätter ein, die Ihr Büro verwendet, und geben Sie Familien, Größen und Elementen die Namen, die Sie möchten.

## In einer Ansicht oder einem Schnitt bearbeiten

Eine Ansicht oder ein Schnitt ist eine Ansicht wie ein Grundriss. Sie öffnet sich im Zeichenbereich, wo die Grundrisse erscheinen, nicht in einem eigenen Fenster.

1. Schalten Sie {{ui:Zeichnen}} ein. Klicken Sie entweder auf eine Ansichtsmarke in einem Grundriss (jeder Grundriss hat eine Marke für Norden, Osten, Süden und Westen außerhalb des Gebäudes), oder öffnen Sie {{ui:Ansichten}} oder {{ui:Schnitte}} im {{ui:Projektbrowser}} und klicken Sie auf eine Zeile: Die Ansicht öffnet sich sofort zum Bearbeiten. Der kleine Druckerknopf am Ende der Zeile druckt sie: Ein neues Blatt öffnet sich mit dieser Ansicht bereits darauf. In einem Layout mit Ansichtsreitern hat jede Ansicht, die Sie öffnen, also ein Grundriss, ein Deckenplan, eine Ansicht, ein Schnitt oder die 3D-Ansicht, einen eigenen Reiter in der Ansichtsleiste: Schließen Sie ihn mit seinem x, und ziehen Sie einen Reiter (oder drücken Sie Alt+Links oder Alt+Rechts darauf), um ihn an eine andere Stelle zu setzen.
2. Die Ansicht öffnet sich so, wie die Blätter sie zeichnen, mit dem, was Sie ändern können, darüber. Ihre Zeile im Projektbrowser ist als aktuelle Ansicht markiert. {{ui:Zurück zum Grundriss}}, ein Klick auf eine Grundrisszeile, ein anderes Geschoss oder ein Zeichenwerkzeug bringen Sie zurück in den Grundriss.
3. Mit {{ui:Auswählen und verschieben}}:
   - ziehen Sie eine Wand, die zur Ansicht zeigt, entlang ihrer Wand;
   - ziehen Sie eine Tür oder ein Fenster entlang seiner Wand, und ein Fenster nach oben oder unten, um seine Brüstung zu ändern;
   - ziehen Sie die Linie eines Geschosses nach oben oder unten, um seine Höhe zu ändern;
   - ziehen Sie einen Hinweis.
4. {{ui:Tür}} und {{ui:Fenster}}: Klicken Sie auf eine Wand, wo sie hinkommen (ein Fenster in der Höhe, die Sie anklicken).
5. {{ui:Wand}} (Schnitte): Klicken Sie, wo sie auf der Schnittebene beginnt und endet; sie wird auf dem Geschoss unter Ihrem ersten Klick gezeichnet, bis zum nächsten Geschoss.
6. {{ui:Hinweis}}: Klicken Sie und schreiben Sie in das Feld, das sich in der Ansicht öffnet. Hinweise werden in der Datei gehalten und auf jedem Blatt gezeichnet, das die Ansicht zeigt.
7. {{ui:Geschoss}}: Klicken Sie auf die Höhe, wo ein neues Geschoss hinkommt. Es ist so hoch wie der Abstand zum darüberliegenden Geschoss (oben 3000 mm); ziehen Sie seine Linie, um es zu ändern. Ein zweites Geschoss innerhalb von 50 mm eines anderen wird abgelehnt.
8. {{ui:Maß}}: Klicken Sie, wo es beginnt und wo es endet. Die Klicks fangen Kanten von Wänden, Türen, Fenstern und Geschossen ein, und die Bemaßung ist waagerecht oder senkrecht, je nachdem, wie Sie sich bewegen. Sie wird in der Datei gehalten und mit ihrer Länge auf jedem Blatt gezeichnet, das die Ansicht zeigt. Klicken Sie mit {{ui:Auswählen und verschieben}} darauf, um sie zu wählen.
9. {{ui:Belagzone}}: Setzen Sie einen Wandbelag auf die Fläche, die diese Ansicht zeigt. Wählen Sie die Belagsart neben der Schaltfläche (legen Sie zuerst eine in {{ui:Wandoberflächen}} an, Reiter {{ui:Oberflächenarten}}), klicken Sie auf eine Ecke einer Wand und dann auf die gegenüberliegende Ecke. Die Zone wird entlang der Wand und von ihrem Sockel nach oben gemessen, und sie ist ein Rückgängig-Schritt. Die Belagzonen dieser Fläche werden in der Ansicht gezeichnet, und ein Fliesenbelag zeigt seine Fliesen bis zur Schnittlinie: die ganzen Fliesen im Umriss, die geschnittenen schattiert. {{ui:Beläge anzeigen}} schaltet die Zeichnung aus.
10. {{ui:Löschen}} oder die Entf-Taste entfernt die gewählte Wand, Tür, das Fenster, die Bemaßung oder den Hinweis. Strg+Z nimmt die letzte Änderung zurück, solange die Ansicht offen ist. Esc geht zurück zu {{ui:Auswählen und verschieben}}; ein zweites Mal kehrt es in den Grundriss zurück.

Jede Änderung ist dieselbe Änderung, die der Grundriss macht, ein Rückgängig-Schritt: Der Grundriss, die 3D-Ansicht und die Blätter folgen.

## Blattgrößen und Schriftfelder

1. Öffnen Sie ein Blatt ({{ui:Neues Blatt}} oder eines Ihrer eigenen unter {{ui:Blätter}}). Neben {{ui:Papier}} finden Sie {{ui:Schriftfeld}} und {{ui:Formate…}}.
2. {{ui:Papier}} listet jede Standardgröße (Letter bis Arch E, A4 bis A0) und Ihre eigenen.
3. {{ui:Schriftfeld}}: {{ui:Leiste (unten)}}, {{ui:Spalte (rechts)}} mit den üblichen Feldern oder ein eigenes. Die Felder des gewählten erscheinen unter dem Namen des Blatts: Tragen Sie den Auftraggeber, den Zeichner und die Revision ein.
4. {{ui:Formate…}} erstellt Ihre eigenen: eine Blattgröße (Name, Breite, Höhe, Rahmen) und ein Schriftfeld (wo es liegt, seine Breite, seine Felder, eines pro Zeile; beenden Sie ein Feld mit * , um es groß zu machen).
5. {{ui:Exportieren}} speichert sie als Bibliotheksdatei, und {{ui:Importieren…}} fügt eine einem anderen Modell hinzu. Sie werden im Modell gehalten, sodass eine Vorlage sie mitführt.

## Familien, Größen und Elemente umbenennen

1. Öffnen Sie im {{ui:Projektbrowser}} {{ui:Familien}}.
2. Der Stift neben einer Familie benennt sie um; der Typ jeder Größe erhält den neuen Namen.
3. Öffnen Sie die Größen einer Familie, um eine Größe umzubenennen oder ein Element, das aus ihr platziert wurde (bis zu 40 pro Größe werden aufgeführt).

Jedes Umbenennen ist ein Rückgängig-Schritt.
