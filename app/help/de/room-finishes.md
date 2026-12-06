---
title: Raumbeläge und Belagslisten
summary: Festlegen, was Boden, Wände und Decke jedes Raums bedeckt, Zonen wie einen gefliesten Spritzschutz hinzufügen und Belagslisten nach Raum, Wand und Zone erhalten, mit Flächen, Fliesenanzahlen einschließlich Schnitten und Untergrundvolumen.
keywords: Tapete, Tapetenrollen, Bahnen, Musterwiederholung, Halbversatz, Zuschnittplan, Belag, Beläge, Belagsliste, Raumbeläge, Bodenbelag, Wandbelag, Deckenbelag, Fußleiste, Fliese, Fliesen, geschnittene Fliesen, Fliesenanzahl, Verschnitt, Untergrund, Estrich, Trägerplatte, Putz, Zone, Spritzschutz, Sockelbereich, Nassbereich, Innenausbau, Mengen
from: 841852ec
---

## Was Sie tun

Sagen Sie BimCraft einmal, womit jeder Raum belegt ist. Die Belagslisten geben dann die Flächen, die zu bestellenden Fliesen und die Untergrundvolumen und ändern sich mit dem Modell.

## Schritte

1. Schalten Sie {{ui:Zeichnen}} ein, öffnen Sie im linken Bereich **Listen** und klicken Sie auf **Raumbeläge**.
2. Klicken Sie unter **Belagsarten** auf **Belagsart hinzufügen**. Geben Sie einen Namen, eine Art (Fliese, Bahn, Anstrich oder Platte) und eine Dicke ein. Bei einer Fliese geben Sie Fliesenlänge und -breite, die Fuge und einen Verschnitt in Prozent ein. Liegt etwas unter dem Belag (ein Estrich, eine Trägerplatte, eine Putzlage), benennen Sie es unter **Untergrund** und geben Sie seine Dicke ein.
3. Wählen Sie unter **Räumen** den Boden-, Wand- und Deckenbelag jedes Raums. Geben Sie einen Fußleistennamen und seine Höhe ein, falls der Raum eine hat.
4. Klicken Sie unter **Zonen** auf **Zone hinzufügen** für einen Teil eines Raums, der einen anderen Belag erhält:
   - eine **Wand**-Zone ist ein Band zwischen zwei Höhen über dem Boden (ein gefliester Spritzschutz von 0 bis 1200, ein Sockelbereich). Sie liegt auf jeder Wand des Raums, oder wählen Sie Wände dieses Raums im Modell und klicken Sie auf die Schaltfläche **Ein**, um sie auf diese zu beschränken;
   - eine **Boden**- oder **Decken**-Zone ist eine Fläche, die Sie eingeben. Sie wird vom eigenen Belag des Raums abgezogen.
5. Klicken Sie auf **Speichern**. Es ist ein Schritt im Rückgängig. Längen werden in den Einheiten des Projekts eingegeben.

## Die Listen

Vier Einträge kommen in die Liste Listen:

- **Beläge nach Raum**: jeder Raum mit seinem Boden-, Wand- und Deckenbelag, ihren Flächen und der Fußleiste mit ihrer Länge.
- **Beläge nach Wand**: jeder Wandabschnitt an der Seite eines Raums und das Band davon, das ein Belag bedeckt, mit seiner Länge, Bruttofläche, Abzügen, Nettofläche und bei Fliesen ganzen Fliesen, geschnittenen Fliesen und zu bestellenden Fliesen.
- **Beläge nach Zone**: jede Zone mit ihrem Belag, ihrer Nettofläche, ihren Fliesen und ihrem Untergrundvolumen.
- **Belagsmengen**: eine Zeile je Belag: Nettofläche, ganze und geschnittene Fliesen, zu bestellende Fliesen, der Untergrund und sein Volumen, und das eigene Volumen des Belags.

Gruppieren, summieren, speichern und exportieren Sie sie wie jede Liste: siehe [Eine Liste anlegen, speichern und exportieren](topic:schedule-layouts). Klicken Sie auf eine Zahl, um auszuwählen, woher sie stammt: Die Abzüge einer Wand wählen ihre Türen und Fenster.

## Wie Beläge gemessen werden

- **Wände**: jeder Wandabschnitt an der Seite des Raums, seine Länge entlang des Raums mal der Höhe, die der Belag bedeckt, abzüglich des Teils jeder Tür und jedes Fensters innerhalb dieser Höhe. Eine Wand, die niedriger ist als der Raum, wird bis zu ihrer eigenen Oberkante belegt. Die Aufmaßmethode des Projekts entscheidet, welche Öffnungen zu klein zum Abziehen sind ([Listen](topic:plan-schedules-and-pdf)).
- **Böden und Decken**: der Raum innerhalb seiner Wandflächen, abzüglich der Inseln darin.
- **Fußleisten**: die Wandlänge des Raums abzüglich der Breite seiner Türen.
- **Fliesen**: als Raster von einer Ecke der Fläche aus verlegt, mit einer Fuge zwischen den Fliesen. Eine Fliese, die ganz auf der Fläche liegt, ist eine ganze Fliese; eine, die teilweise darauf liegt (an einer Kante, um eine Öffnung), ist eine geschnittene Fliese. Zu bestellende Fliesen sind die ganzen plus die geschnittenen, plus die Verschnittzugabe, aufgerundet. Jede geschnittene Fliese wird als neue Fliese gezählt: Reststücke werden nicht wiederverwendet.
- **Untergrundvolumen**: die Nettofläche mal der Dicke des Untergrunds.
- **Tapete**: ein Bahnbelag, der in Rollen verkauft wird, wird nach Bahnen und Rollen gezählt, nicht nach Fläche: siehe „Tapete in Rollen“ unten.
- Eine Zahl mit **≈** wird aus der Fläche berechnet, statt Fliese für Fliese verlegt: eine Fläche, aus der eine eingegebene Zone herausgenommen ist, oder eine sehr große.

## Tapete in Rollen

Setzen Sie bei einem Belag **Bahn** das Häkchen bei **In Rollen verkauft** und geben Sie die **Rollenbreite**, die **Rollenlänge**, die **Wiederholung** des Musters (0 für ein einfarbiges Papier), wie das Muster angepasst wird (**Ohne Anpassung**, **Gerade** oder **Halbversatz**) und einen **Zuschnitt** ein, der jeder Bahn hinzugefügt wird. Ein Raum, der diesen Belag an seinen Wänden hat, erhält eine Wahl **Beginnen bei**: die Wandkante, an der die erste Bahn beginnt (standardmäßig die erste Kante). Sobald irgendein Belag in Rollen verkauft wird, kommt ein Eintrag **Tapete** in die Liste Listen; ohne einen ist er nicht da.

- **Bahnen**: Die Wände werden ab der Startecke um die Ecken herum abgegangen, in Bahnen von einer Rollenbreite. Die letzte Bahn eines Umlaufs zählt ganz. Eine Bahn ist so lang wie die Höhe, die der Belag bedeckt, plus Zuschnitt.
- **Türen und Fenster**: Eine Bahn, die ganz in einer Tür liegt, ist ein kurzes Stück darüber; ganz in einem Fenster ist sie zwei Stücke, darüber und darunter bis zur Brüstung. Eine Bahn, die eine Öffnung nur teilweise berührt, ist voll lang.
- **Zonen**: Eine Wand, die ein anderer Belag ganz bedeckt, verliert ihre Bahnen; wo eine Zone nur einen Teil der Höhe bedeckt, wird die Bahn auf die verbleibende Höhe zugeschnitten.
- **Muster**: Eine volle Bahn beginnt auf der Rolle beim nächsten Vielfachen der Wiederholung. Beim Halbversatz beginnt jede zweite Bahn eine halbe Wiederholung später.
- **Rollen**: Volle Bahnen werden zuerst geschnitten, in Wandfolge, und eine neue Rolle wird geöffnet, wenn die nächste Bahn nicht mehr passt. Jedes kurze Stück wird dann aus dem geschnitten, was am Ende der früheren Rollen übrig ist, an einer passenden Markierung, oder aus einer neuen Rolle. Das Ergebnis ist jedes Mal dasselbe.
- **Liste**: je Raum und Belag die Bahnen, die kurzen Stücke, die geschnittene Länge und die Rollen, die sie berühren; je Belag eine Summenzeile mit den zu kaufenden Rollen, dem Verschnitt in der Länge und in Prozent.
- **Zuschnittplan (CSV)**: Die Schaltfläche unter der Liste speichert eine Zeile je Stück: Belag, Rolle, Stück, Raum, Wand, Länge und Startmarkierung auf der Rolle. Ist eine Rolle kürzer als eine Bahn, sagt es die Anmerkung der Liste, und es wird kein Plan erstellt.

Nicht berechnet: geneigte oder gekrümmte Wände, Decken, Bahnen, die auf Ansichten gezeichnet sind. Imperiale Rollengrößen werden wie jede Länge eingegeben.

## Gut zu wissen

- Die Beläge werden in der Gebäudedatei gehalten (Eigenschaftssatz `CadCraft_Finishes` am Projekt). Jeder Raum, der einen Belag hat, erhält außerdem den Standard-IFC-Eigenschaftssatz `Pset_SpaceCoveringRequirements`, sodass andere Programme die Namen lesen.
- Die Fliesenverlegung beginnt an einer Ecke. Eine Verlegung in der Mitte des Raums, ein Muster (Fischgrät, Läuferverband) und die Wiederverwendung von Reststücken werden nicht berechnet.
- Eine gekrümmte Wand und eine Raumbegrenzung, die keine Wand ist (eine Raumtrennlinie), werden als **Andere Begrenzung** mit ihrer Länge und ohne Öffnungen aufgeführt.
- Der **Belags**-Eintrag, der schon da war, listet die Belagsschichten der Wandtypen; **Schichten: Fläche und Volumen** listet jede Schicht jedes geschichteten Typs. Die Raumbeläge hier werden auf den Raum angewendet, zusätzlich zu diesen.
- Ein Assistent kann Beläge für Sie mit `finishes_set` festlegen: siehe [Einen KI-Assistenten mit Ihrem Modell arbeiten lassen](topic:assistants).
- Vorhänge und Jalousien für die Fenster jedes Raums haben eine eigene Liste: siehe [Vorhänge und Jalousien für jedes Fenster](topic:curtains-and-blinds).
