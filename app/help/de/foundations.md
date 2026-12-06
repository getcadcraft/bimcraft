---
title: Fundamente unter den Wänden
summary: Eine Bodenplatte, Fundamentmauern mit Platte, einen Kriechkeller oder einen Keller unter einem Gebäude mit einem Klick setzen; Einzelfundamente werden aus den Wänden und der Geschosszahl bemessen, und die Gründung folgt, wenn sich die Wände bewegen.
keywords: Fundament, Streifenfundament, Bodenplatte, verdickter Rand, monolithische Platte, Fundamentmauer, Kriechkeller, Keller, Kellerwand, Frost, Beton, Fundamentbreite
from: c23c837a
---

## Was Sie tun

Geben Sie dem Gebäude eine Gründung, die zu seinen Wänden passt. BimCraft folgt der Außenseite der Wände, bemisst die Fundamente nach dem Wandtyp und der Anzahl der Geschosse darauf und erstellt die Gründung neu, sobald sich die Wände ändern.

## Eine Gründung einsetzen

1. Auf dem Geschoss, dessen Wände darauf stehen (meist das erste), öffnen Sie {{ui:Build}} und wählen {{ui:Fundament}}.
2. Wählen Sie die Art:
   - **Bodenplatte**: eine 4-Zoll-Betonplatte, deren Oberseite der Boden ist, mit einem verdickten Rand unter den Wänden.
   - **Fundamentmauern und Platte**: Fundamentmauern bis zum Boden auf Einzelfundamenten, mit einer Platte innerhalb.
   - **Kriechkeller**: Fundamentmauern, die unter der Bodenkonstruktion enden, auf Einzelfundamenten, ohne Platte.
   - **Keller**: Fundamentmauern in voller Höhe auf Einzelfundamenten mit einer Kellerplatte, unter der Bodenkonstruktion.
3. Zeigen Sie innerhalb des Gebäudes: Die Einzelfundamente erscheinen gestrichelt mit ihrer Größe. Klicken Sie.

Ein Klick auf ein Gebäude, das schon eine Gründung hat, wählt sie, sodass Sie sie ändern können, statt eine zweite hinzuzufügen.

## Sie ändern

Wählen Sie die Gründung (klicken Sie mit {{ui:Fundament}} innerhalb des Gebäudes oder auf einen ihrer Teile in der 3D-Ansicht oder im Modellbaum) und ändern Sie sie in den **Eigenschaften**: die Art, die Breite und Tiefe des Einzelfundaments, wie weit tief dessen Unterseite liegt, die Wanddicke, wie weit unter dem Boden die Wände enden, die Kellerhöhe und die Dicke der Platte. Jede Änderung ist ein Rückgängig-Schritt.

Größen, die mit **auto** markiert sind, kommen aus den Wänden: Einzelfundamente 12, 15 oder 23 Zoll breit für ein, zwei oder drei Geschosse auf einer Platte oder Fundamentmauern, 18, 22 oder 27 Zoll über einem Kriechkeller oder Keller, und 4 Zoll breiter unter Mauerwerks- oder Betonwänden. Geben Sie eine Größe ein, um Ihre eigene festzulegen; geben Sie `0` ein, um zu auto zurückzukehren.

:::warning
Die automatischen Größen sind gekennzeichnete Vorgaben für typische leichte Holzbauhäuser, keine Statik. Ein Planer oder Ingenieur prüft Fundamente, Tiefen und Wände für den Baugrund, die Frosttiefe und die Lasten.
:::

## Was gespeichert wird

Eine Gründung wird als IFC-Elementbaugruppe („Foundation“) gespeichert, aus einem Einzelfundament (oder dem verdickten Rand einer Platte), einer Fundamentwand und einer Platte, je nach Art, alles aus Beton, jedes mit seinen Mengen: Längen, Breiten, Höhen, Flächen und Volumen, bereit für Mengenermittlungen.

## Gut zu wissen

- Verschieben, Hinzufügen oder Löschen von Wänden erstellt die Gründung darunter neu; zeichnen Sie Wände auf dem Geschoss darüber, und die Einzelfundamente darunter verbreitern sich für das zusätzliche Geschoss.
- {{key:Delete}} entfernt eine gewählte Gründung mit allen ihren Teilen.
- Mit dem Gelände des Grundstücks im Modell (siehe [Das Gelände des Grundstücks, die Bauplatte und Pflasterung](topic:terrain)) fallen Fundamentmauern und Kriechkeller-Einzelfundamente in 8-Zoll-Schritten mit ihm ab.
- Einzelfundamente unter Innenwänden sind noch nicht umgesetzt.
- Blockfundamente unter Stützen, Pfahlkappen und Pfähle werden mit {{ui:Build}} › {{ui:Fundament}} platziert; das Streifenfundament hier endet, wo ein Blockfundament übernimmt, und seine Oberseite kann festgelegt werden (siehe [Blockfundamente, Pfahlkappen und Pfähle](topic:footings-and-piles)).
- Das Streifenfundament hat einen Typ (IfcFootingType, STRIP_FOOTING) und Pset_FootingCommon, sodass es gefiltert und in Listen geführt werden kann.
