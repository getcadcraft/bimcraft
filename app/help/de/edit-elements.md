---
title: Bauelemente löschen, ausschneiden, kopieren und einfügen
summary: Wände, Türen, Möbel oder anderes in einem IFC-Modell wählen; sie löschen, ausschneiden oder dort einfügen, wo Sie klicken, an gleicher Position oder auf einem anderen Geschoss.
keywords: löschen, entfernen, Löschen, ausschneiden, kopieren, einfügen, duplizieren, verschieben, alles auswählen, alle wählen, Bauelement, Wand, Tür, Fenster, Treppe, Öffnung, rückgängig
from: 110a69eb
---

## Was Sie tun

Ändern Sie, was in einem IFC-Modell ist: Entfernen Sie Elemente, die Sie nicht wollen, kopieren Sie eine Wand oder eine Gruppe von Möbeln an eine andere Stelle, oder verschieben Sie Elemente durch Ausschneiden und Einfügen. Jede Änderung ist ein Schritt, den Sie rückgängig machen können, und Speichern schreibt eine neue Datei, sodass Ihr Original bleibt, wie es war.

## Schritte

1. Öffnen Sie ein IFC-Modell. Siehe [Ein IFC-Modell öffnen und in 3D umsehen](topic:open-ifc-model).
2. Wählen Sie, was Sie ändern möchten: Klicken Sie auf ein Element, halten Sie {{key:Mod}} oder {{key:Shift}} und klicken Sie, um weitere zu wählen, oder drücken Sie {{key:Mod+A}} ({{ui:Mehr}}, {{ui:Alles auswählen}}), um jedes angezeigte Element zu wählen.
3. Dann:
   - **Löschen:** Drücken Sie {{key:Delete}} oder {{ui:Mehr}}, {{ui:Löschen}}.
   - **Kopieren:** Drücken Sie {{key:Mod+C}} oder klicken Sie auf {{ui:Kopieren}}.
   - **Ausschneiden:** Drücken Sie {{key:Mod+X}} oder {{ui:Mehr}}, {{ui:Ausschneiden}}. Die Elemente verschwinden, und Sie können sie einfügen.
4. Zum Einfügen drücken Sie {{key:Mod+V}} oder klicken auf {{ui:Einfügen}}. Ein transparentes Feld in der Größe des Kopierten folgt dem Zeiger auf dem Geschoss, das in der Platzierungsleiste gewählt ist. Drücken Sie {{key:R}}, um es um 90° zu drehen, und klicken Sie dann, wo es hin soll. Jeder Klick setzt eine weitere Kopie; {{key:Esc}} beendet es.
5. Oder drücken Sie {{key:Mod+Shift+V}} ({{ui:Mehr}}, {{ui:An gleicher Position einfügen}}): Nach einem Ausschneiden kehren die Elemente genau an ihren Platz zurück; nach einem Kopieren liegt die Kopie direkt neben dem Original.
6. Klicken Sie auf {{ui:Als IFC speichern}}, um das bearbeitete Modell herunterzuladen.

## Rechtsklick für dieselben Werkzeuge

Klicken Sie rechts auf ein Element im Grundriss oder in der 3D-Ansicht, und am Zeiger öffnet sich ein Menü: {{ui:Verschieben}}, {{ui:Kopieren}}, {{ui:Drehen}}, {{ui:Spiegeln}}, {{ui:Ausrichten}}, {{ui:Anordnung}}, {{ui:Löschen}}, {{ui:Duplizieren}} und {{ui:Fixieren}} oder {{ui:Freigeben}} sowie {{ui:Wand teilen}}, wenn das Element eine Wand ist. Das Element unter dem Zeiger wird zuerst gewählt. Jeder Eintrag startet dasselbe Werkzeug wie die Werkzeugleiste. Rechtsklick auf freie Fläche zeigt {{ui:Einfügen}}, {{ui:An gleicher Position einfügen}}, {{ui:Alles auswählen}} und {{ui:Einpassen}}. Während ein Werkzeug läuft, funktioniert ein Rechtsklick wie bisher (im Grundriss beendet er die Wand, die Sie zeichnen), und Ziehen mit der rechten Taste verschiebt weiterhin die Ansicht, wo es Ihr Mausstil so vorsieht. {{key:Esc}} schließt das Menü.

## Was zu einem Element gehört

- **Teile:** Eine Treppe nimmt ihre Läufe mit, eine Vorhangfassade ihre Felder, und alles, was aus Teilen besteht, nimmt sie alle mit.
- **Öffnungen:** Eine Wand nimmt die Öffnungen mit, die in ihr ausgeschnitten sind. Löschen einer Tür oder eines Fensters nimmt auch die Öffnung mit, die sie ausfüllte, sodass sich die Wand schließt, wie in einem Autorenprogramm. Das Löschen einer in BimCraft gezeichneten Wand löscht auch ihre Türen und Fenster und verbindet die übrigen Wände neu. Das Löschen einer Wand aus einer anders erstellten Datei lässt ihre Türen und Fenster, wo sie waren.
- **Daten:** Eine Kopie hat denselben Typ, dieselben Materialien, Eigenschaftssätze und Mengen wie das Original und eine neue GlobalId. Wenn Sie später einen Wert an der Kopie ändern, bleibt das Original unberührt.
- **Bibliothekselemente** behalten ihre Bibliotheksdaten; eine Kopie bekommt die nächste freie Elementnummer, und ein ausgeschnittenes Element, das zurückeingefügt wird, behält seine eigene.

## Was Sie sehen sollten

- „Gelöscht: …“ oder „Eingefügt: …“ in der Liste {{ui:Änderungen}}. {{key:Mod+Z}} nimmt die letzte Änderung zurück; {{key:Mod+Y}} stellt sie wieder her.
- Nach einem Löschen sagt die Statuszeile, wie viele Teile und Öffnungen mit entfernt wurden.
- Eingefügte Elemente sind gewählt, sodass Sie wieder an gleicher Position einfügen können, um eine Reihe zu erstellen, oder sie löschen können.

## Gut zu wissen

- Kopien verwenden dieselbe Geometrie wie das Original (IFC erlaubt es Elementen, sie zu teilen), sodass die Datei kaum wächst.
- Bauelemente werden in das Modell eingefügt, aus dem sie kopiert wurden, im selben Reiter. Um platzierte Bibliothekselemente in einem anderen Modell zu verwenden, kopieren Sie jeweils ein Element: siehe [Bibliothekselemente kopieren, einfügen und duplizieren](topic:copy-paste).
- Geschosse, Räume, Gebäude und das Grundstück können nicht gelöscht oder kopiert werden. Wählen Sie stattdessen die Elemente darin. Ein in BimCraft gezeichneter Raum entsteht aus den Wänden um ihn herum: Löschen Sie eine Wand, um zwei Räume zu verbinden.
- Wände, Türen und Fenster, die mit den eigenen Werkzeugen von BimCraft gezeichnet wurden, können noch nicht kopiert, ausgeschnitten oder dupliziert werden; die Statuszeile sagt es. Zeichnen Sie sie neu. Löschen funktioniert.
- Kopieren legt auch die Namen und Eigenschaften des Kopierten als Text in Ihre Zwischenablage, zum Einfügen in eine Tabellenkalkulation oder eine E-Mail.

## Häufige Fehler

- **{{ui:Löschen}} ist ausgegraut.** Nichts ist gewählt, oder nur Geschosse oder Räume sind gewählt. Zeigen Sie darauf, um den Grund zu lesen.
- **Einfügen sagt, die Elemente stammen aus einem anderen Modell.** Sie haben seit dem Kopieren ein anderes Modell geöffnet. Öffnen Sie das erste Modell erneut und kopieren Sie die Elemente dort.
- **Die eingefügte Kopie liegt auf einem anderen Geschoss.** Die Platzierungsleiste unter {{ui:Geschoss}} entscheidet, wohin sie kommt; wählen Sie das Geschoss, bevor Sie klicken.

## Verwandt

- [Elemente ausblenden, isolieren und transparent machen](topic:hide-and-isolate)
- [Tasten und Maus](topic:keyboard#edit)
