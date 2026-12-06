---
title: Einen Bauterminplan am Modell abspielen
summary: Eine Aufgabenliste als CSV öffnen, jede Aufgabe über eine Eigenschaft mit Bauteilen verknüpfen und durch die Termine blättern, um zu sehen, was gebaut ist, was in Arbeit ist und noch nicht begonnen hat.
keywords: Ressourcen, Kolonne, Ausstattung, Schalung, Histogramm, Nivellierung, Engpass, Spitze, 4D, Terminplan, Bauablauf, Zeitleiste, Phasierung, Programm, Gantt, Aufgaben, Termine, Simulation, Fortschritt, gebaut, CSV, Etappe, Phase, Arbeitspaket, PSP, Gruppe
from: 4332bc8b
---

## Was Sie tun

Sehen Sie zu, wie das Gebäude entsteht: Jede Aufgabe Ihres Terminplans ist mit den Bauteilen verknüpft, die sie erstellt, und wird Tag für Tag angezeigt.

## Schritte

1. Öffnen Sie ein IFC-Modell und öffnen Sie {{ui:4D-Terminplan}} im linken Bereich (auf der Registerkarte „Modell“ im Layout PRO-cad1).
2. Klicken Sie auf {{ui:Vorlage herunterladen}} für eine Aufgabenliste mit einer Woche pro Geschoss, und ändern Sie sie in einer Tabellenkalkulation. Oder schreiben Sie Ihre eigene.
3. Klicken Sie auf {{ui:Aufgabenliste öffnen…}} und wählen Sie die CSV-Datei.
4. Ziehen Sie den Datumsregler oder klicken Sie auf {{ui:Abspielen}}.

## Die Aufgabenliste

Eine CSV-Datei mit einer Kopfzeile und den Spalten **Task**, **Start**, **Finish**, **Field** und **Value**. Komma oder Semikolon funktionieren beide.

| Task | Start | Finish | Field | Value |
|---|---|---|---|---|
| Level 1 | 2026-11-02 | 2026-11-13 | Storey | Level 1 |
| Roof | 2026-11-16 | 2026-11-20 | Class | IfcRoof |
| Roof | 2026-11-16 | 2026-11-20 | Pset_WallCommon.IsExternal | Yes |

- Schreiben Sie Datumsangaben als JJJJ-MM-TT.
- Eine Zeile verknüpft die Aufgabe mit jedem Element, dessen **Field** genau diesen **Value** hat. Das Feld ist eine Eigenschaft wie Storey, Class, Name, Type, Material, Tag oder GlobalId oder eine Eigenschaft, die mit ihrem Satz und Namen geschrieben wird, zum Beispiel `Pset_WallCommon.FireRating`.
- Wiederholen Sie eine Aufgabe in mehreren Zeilen mit denselben Terminen, um weitere Elemente damit zu verknüpfen.

## Etappen und Arbeitspakete

Fügen Sie eine Spalte **Stage**, eine Spalte **Package** oder beide hinzu, um Aufgaben in Etappen und Arbeitspakete zu gruppieren. Phase und WBS funktionieren ebenfalls als Spaltennamen.

| Task | Start | Finish | Field | Value | Stage | Package |
|---|---|---|---|---|---|---|
| Level 1 slab | 2026-11-02 | 2026-11-04 | Class | IfcSlab | Structure | Frame |
| Level 1 walls | 2026-11-05 | 2026-11-13 | Storey | Level 1 | Structure | Frame |
| Doors | 2026-11-30 | 2026-12-04 | Class | IfcDoor | Fit-out | Joinery |

- Eine Aufgabe gehört zu einer Etappe und einem Arbeitspaket. Nennt eine spätere Zeile derselben Aufgabe ein anderes, wird diese Zeile mit ihrer Zeilennummer aufgeführt und ausgelassen.
- Derselbe Paketname in zwei Etappen ergibt zwei Pakete.

Wenn die Liste Gruppen hat, erscheint oberhalb des Datums eine Liste {{ui:Anzeigen}}. Wählen Sie eine Etappe oder ein Paket, und sie wird als Einheit abgespielt:

- Der Regler und {{ui:Abspielen}} laufen vom frühesten Beginn bis zum spätesten Ende der Gruppe,
- nur die Aufgaben der Gruppe werden aufgelistet und dargestellt, alles andere ist transparent,
- die Zeile unter der Liste nennt, wie viele ihrer Aufgaben an diesem Datum erledigt, in Arbeit und noch offen sind,
- {{ui:Seine Bauteile wählen}} wählt alle Elemente der Gruppe für {{ui:Anzeigen}}, {{ui:Schnitt}} oder eine Liste.

Wählen Sie **Alle Aufgaben**, um den gesamten Terminplan wieder zu sehen.

## Was Sie sehen sollten

- **Gebaut**: Elemente, deren Aufgaben alle abgeschlossen sind, in ihren eigenen Farben.
- **In Arbeit**: Elemente mit einer Aufgabe, die an diesem Tag läuft, in Ocker. Eine Aufgabe läuft vom Starttermin bis zum Endtermin.
- **Nicht begonnen**: transparent.
- Elemente ohne Aufgabe bleiben, wie sie sind. Die Liste zeigt, wie viele Elemente jede Aufgabe gefunden hat. Zeilen, die nicht gelesen werden konnten oder nichts gefunden haben, werden mit ihren Zeilennummern aufgeführt.

## Verknüpfungen, Gantt-Diagramm und MS Project

- Öffnen Sie eine Microsoft-Project-XML-Datei (`.xml`) oder eine CSV-Datei mit einer Spalte `Predecessors`. Verknüpfungen können Ende-Anfang, Anfang-Anfang, Ende-Ende oder Anfang-Ende sein, jeweils mit einem Vorlauf oder Nachlauf in Tagen.
- Unter der Aufgabenliste zeichnet das Gantt-Diagramm jede Aufgabe als Balken mit Pfeilen für die Verknüpfungen. Aufgaben auf dem kritischen Pfad sind rot. Eine Verknüpfungsschleife oder ein nicht vorhandener Vorgänger wird im Bereich aufgelistet.
- {{ui:Als MS-Project-XML speichern}} und {{ui:CSV mit Verknüpfungen speichern}} schreiben den Terminplan mit seinen Verknüpfungen zurück.

## Kolonnen, Ausstattung und Schalung

Geben Sie an, wie viel von jedem vorhanden ist, und geben Sie an, was jede Aufgabe braucht. Das Panel zeigt den Bedarf Tag für Tag.

- **Die Ressourcenliste.** Unter dem Gantt-Diagramm fügen Sie mit {{ui:Ressource hinzufügen}} eine Ressource hinzu und geben ihr einen Namen, eine Art (Kolonne, Ausstattung oder Schalung), eine Anzahl und Kosten pro Tag. {{ui:Ressourcen speichern}} schreibt eine CSV-Datei mit der Kopfzeile `Resource,Kind,Count,Cost per day` (Komma oder Semikolon); {{ui:Ressourcen öffnen…}} liest sie wieder ein. Namen sind ohne Rücksicht auf Groß- und Kleinschreibung eindeutig; es können 60 sein.
- **Was eine Aufgabe braucht.** Jede Aufgabe hat ein Feld Needs (Bedarf). Schreiben Sie den Namen, einen Doppelpunkt und die Anzahl, Teile durch einen Strich getrennt: `Carpenters:2|Crane:1`. Ein Name allein bedeutet 1. Ein Teil, das nicht gelesen werden kann, wird mit einem Satz abgelehnt, und das Feld bleibt unverändert. Ein Bedarf, der auf etwas verweist, das nicht in der Liste steht, wird als unbekannt angezeigt und aus den Diagrammen ausgelassen.
- **Spalte Resources.** {{ui:CSV mit Verknüpfungen speichern}} fügt eine Spalte `Resources` hinzu, sobald eine Aufgabe Bedarf hat; sie wird in der ersten Zeile der Aufgabe geschrieben. Eine Liste ohne Bedarf wird genau wie bisher gespeichert. Eine CSV-Datei mit einer Spalte `Resources` wird mit dem Bedarf an seinem Platz geöffnet. Microsoft-Project-XML enthält keinen Bedarf: Er wird nur über die CSV-Datei gespeichert.
- **Die Diagramme.** Ein Diagramm pro Ressource, auf derselben Tagesskala wie das Gantt-Diagramm: ein Balken für jeden Tag, eine gestrichelte Linie bei der vorhandenen Anzahl, Balken über der Linie in Rot. Darunter stehen: die Spitze, die Tage darüber und die Kosten (die je Tag benötigte Anzahl mal Kosten pro Tag, zusammengezählt). Eine Aufgabe benötigt ihre Ressourcen an jedem Tag von ihrem Starttermin bis zu ihrem Endtermin, zu den Terminen, die das Gantt-Diagramm zeigt.
- **Engpässe.** Benachbarte Tage, an denen der Bedarf über dem Vorhandenen liegt, werden zusammen mit den Aufgaben aufgeführt, die sie verursachen. Klicken Sie darauf, um den Datumsregler auf den ersten dieser Tage zu setzen.
- **Ausgleichen.** {{ui:Ausgleichen}} schlägt Verschiebungen in einfachen Schritten vor: Gehen Sie die Tage der Reihe nach durch; an einem Tag, an dem der Bedarf über dem Vorhandenen liegt, sehen Sie sich die Aufgaben an, die diese Ressource verwenden und noch Puffer (Float) haben, zuerst die mit dem größten Puffer. Verschieben Sie die erste, die sich verschieben lässt, um so wenige Tage wie nötig, bis sie unter jede Anzahl passt, die sie verwendet, und nicht weiter als ihr Puffer; verschieben Sie alles, was ihr folgen muss, damit jede Verknüpfung erhalten bleibt; gehen Sie dann zum nächsten Tag. Der Ausgleich verschiebt nie den Endtermin, unterbricht nie eine Verknüpfung und verschiebt nie eine Aufgabe auf dem kritischen Pfad. Der Vorschlag wird als Tabelle (Aufgabe, von, bis) mit dem Endtermin angezeigt; was nicht gelöst werden konnte, wird darunter aufgeführt. {{ui:Übernehmen}} ändert die Aufgabentermine in einem Schritt; das Gantt-Diagramm, die Diagramme und die Modellwiedergabe folgen. {{ui:Ausgleich rückgängig machen}} stellt die früheren Termine wieder her. {{ui:Abbrechen}} verwirft den Vorschlag. {{ui:CSV mit Verknüpfungen speichern}} schreibt danach die verschobenen Termine.
- **Nicht umgesetzt.** Arbeitskalender und arbeitsfreie Tage, das Teilen einer Aufgabe, ein Ausgleich, der das Ende verschiebt, und Ressourcen in Microsoft-Project-XML oder IFC.

## Weiter

- [Elemente nach Klasse, Name oder Eigenschaft finden](topic:find)
- [Elemente nach einer Eigenschaft färben](topic:color-by-property)
