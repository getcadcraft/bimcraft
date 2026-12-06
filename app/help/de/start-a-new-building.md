---
title: Ein neues Gebäude beginnen
summary: Ein leeres Gebäudemodell mit seinen Ebenen anlegen, Wände zeichnen, Elemente aus der Bibliothek platzieren und es als IFC speichern.
keywords: neu, neues Gebäude, leer, unbeschrieben, von vorn beginnen, Vorlage, Ebenen, Geschosse, Etagen, anlegen, Modell
from: ecf4f0b8
---

## Was Sie tun

Beginnen Sie ein Gebäudemodell aus dem Nichts, statt eines zu öffnen. BimCraft legt ein leeres IFC-Modell an, mit einem Projekt, einem Grundstück, dem Gebäude und seinen Ebenen. Sie können Ausstattung und Möbel aus der Bibliothek auf den Ebenen platzieren und es als IFC-Datei speichern.

:::note
Wände können jetzt gezeichnet werden: siehe [Wände zeichnen](topic:draw-walls). Türen, Fenster, Decken und Dächer werden als Nächstes gebaut.
:::

## Schritte

1. Klicken Sie unter **Eine Datei oder einen Ordner öffnen** oder auf der Startseite auf {{ui:Neues Gebäude}}.
2. Geben Sie den **Gebäudenamen** ein.
3. Wählen Sie, wie viele **Ebenen** es hat (1 bis 200).
4. Geben Sie die **Ebenenhöhe** ein, von Boden zu Boden: zum Beispiel `10'-0"`, `10'6"` oder `3000 mm`. Eine reine Zahl bedeutet in den USA Fuß, sonst Millimeter.
5. Wählen Sie die **Einheiten**, in denen die neue Datei Längen anzeigt (metrisch oder imperial, aus den Einheiten, die Ihre Einstellungen anbieten). Das Ändern ändert auch die Ebenenhöhe, das Papier und den Maßstab, mit denen es beginnt, bis Sie Ihre eigene Ebenenhöhe eingeben. Eine Standardrichtlinie für die Einheiten legt die Wahl fest und sagt es. Die Datei wird trotzdem in Millimetern gespeichert.
6. Jedes Feld ist schon ausgefüllt, Sie können also alle lassen, wie sie sind. Darunter sagt das Feld, womit Sie beginnen: die Einheiten, den **Wandtyp**, den das Werkzeug Wand zuerst zeichnet (wählen Sie bei Bedarf einen anderen aus der Liste), und das erste Blatt.
7. Klicken Sie auf {{ui:Erstellen}}. Die Ebenen werden ab 0 gestapelt, jede eine Ebenenhöhe über der letzten, und heißen Ebene 1, Ebene 2 und so weiter. Sie erscheinen im Modellbaum, und der Grundriss von Ebene 1 öffnet neben der 3D-Ansicht mit eingeschaltetem {{ui:Zeichnen}}.
8. Zeichnen Sie die Wände: Klicken Sie auf {{ui:Wand}} und zwei Punkte. Siehe [Wände zeichnen](topic:draw-walls). Benennen Sie Ebenen um oder ändern Sie ihre Höhen im Bereich **Ebenen**.
9. Platzieren Sie Elemente: siehe [Ausstattung und Möbel aus der Bibliothek platzieren](topic:place-from-library). Die Platzierungsleiste listet jede Ebene auf.
10. Klicken Sie auf {{ui:Als IFC speichern}}. Die Datei heißt nach dem Gebäude, zum Beispiel `Smith's house.ifc`.

## Ein zweites Gebäude im selben Modell

Wenn ein Modell schon geöffnet ist, fragt {{ui:Neues Gebäude}} zuerst **Wohin es kommt**: **Zu diesem Modell hinzufügen** (der Standard) oder **Neue Datei beginnen**.

- **Zu diesem Modell hinzufügen** macht ein weiteres Gebäude unter demselben Grundstück, mit eigenen Ebenen, und nichts, was geöffnet ist, wird ersetzt. Eine Ebene, deren Name schon verwendet wird, erhält den Namen des Gebäudes dahinter („Ebene 1 (Scheune)“), weil der Bereich Ebenen jede Ebene des Modells nach Höhe aufführt. Ebenen werden zwischen Gebäuden nicht geteilt: In IFC gehört eine Ebene zu einem Gebäude, und ein Grundriss von „Ebene 1“ darf nicht die Wände zweier Gebäude unter einem Namen zeigen.
- **Startpunkt**: wo der eigene Ursprung des neuen Gebäudes auf dem Grundstück steht. Er liegt östlich von allem, was schon gezeichnet ist, mit einem freien Abstand (6 m, unser Ausgangswert, keine Norm); geben Sie einen anderen Ost- und Nordwert ein, um ihn anderswo zu setzen. BimCraft lehnt nur einen Startpunkt ab, der innerhalb des Umrisses eines anderen Gebäudes liegt (der Umriss ist der konvexe Umriss dessen, was das Modell von diesem Gebäude zeichnet, sodass eine Stelle in der Einbuchtung eines L-förmigen Gebäudes als innen zählt). In der Nähe zu stehen oder anzustoßen ist Ihre Sache. Ein Gebäude, das noch nichts zeichnet, hat keinen Umriss.
- Der Gebäudename muss sich von den Namen der anderen Gebäude unterscheiden.
- **Rückgängig** entfernt das hinzugefügte Gebäude und seine Ebenen in einem Schritt.
- **Neue Datei beginnen** schließt das geöffnete Modell für ein leeres. Wenn das geöffnete Modell ungespeicherte Änderungen hat, werden Sie zuerst danach gefragt, und nur dann.

Eine Gebäudemethode (die Betonschalenkuppel des Kuppelgenerators **Betonschalenkuppel**) funktioniert hiermit ebenfalls: Ihre Kuppel wird auf der untersten Ebene des neuen Gebäudes am Startpunkt platziert, und das erste Gebäude und seine Kuppel bleiben, wie sie waren. Eine Kuppel, die innerhalb eines anderen Gebäudes stehen würde, wird nicht platziert, und die Statuszeile sagt, welche.

## Gebäudemethoden aus Erweiterungen

Ohne eine hinzugefügte Erweiterung macht {{ui:Neues Gebäude}} das oben beschriebene konventionelle Gebäude. Eine Erweiterung kann im selben Dialog eine andere **Gebäudemethode** anbieten, als Reihe von Karten über den Ebenen dargestellt: **Konventionelles Gebäude** und eine Karte für jede Methode, die die Erweiterung bietet, mit ihrem Namen und ihrer Herkunft. Zum Beispiel macht **Betonschalenkuppel** bei eingeschaltetem Kuppelgenerator das Gebäude mit seiner ersten Ebene, öffnet den Kuppelgenerator mit ein paar Fragen (Grundriss, Größe, Sockelwand, Decken) und platziert die Kuppel; ihre Decken werden zu den übrigen Ebenen des Gebäudes. Eine Methode blendet die Felder Ebenen und Ebenenhöhe aus, weil sie die Ebenen selbst anlegt, und die Vorlagenzeile ebenfalls. Wählen Sie erneut **Konventionelles Gebäude**, um sie zurückzuholen. Wenn keine Erweiterung eine Methode anbietet, gibt es die Reihe nicht, und der Dialog ist genau wie vorher. Für Autoren von Erweiterungen: siehe `api.wizard.provide` in [Eine Erweiterung für BimCraft schreiben](topic:addon-api).

## Gut zu wissen

- Das Modell wird in Millimetern als IFC4 gespeichert. Andere BIM-Programme öffnen es.
- Ein neues Gebäude kommt mit einem Blatt, **A-101**, das den Grundriss der untersten Ebene hält: A3 im Maßstab 1:100, wenn Sie in metrischen Einheiten arbeiten, sonst Tabloid im Maßstab 1/8" = 1'-0". Es ist leer, bis die erste Wand entsteht, und zeigt dann den Grundriss, während Sie zeichnen. Öffnen Sie es unter **Blätter** im Projektbrowser, um Papier, Maßstab oder Titel zu ändern, Ansichten hinzuzufügen oder es zu löschen. Ein aus einer Vorlage begonnenes Gebäude bringt die Blätter der Vorlage mit.
- Um festzulegen, womit jedes neue Gebäude beginnt (den Wandtyp für metrische Projekte, die Ebenen, das erste Blatt, das Werkzeug, das nach Erstellen aktiv ist), siehe [Standardrichtlinien](topic:default-policies).
- Vor der ersten Wand muss nichts eingerichtet werden. Der Wandtyp, die Ebenenhöhen, die Einheiten und das Blatt lassen sich alle später ändern.
- **Geschosse** im linken Bereich listet nur Ebenen mit etwas darauf auf; der Modellbaum listet alle auf.
- Bis Sie speichern, zählt das neue Gebäude als ungespeicherte Arbeit. BimCraft fragt, bevor Sie eine andere Datei öffnen oder den Bereich verlassen, und bewahrt in diesem Browser eine Kopie auf, falls der Tab sich schließt.
