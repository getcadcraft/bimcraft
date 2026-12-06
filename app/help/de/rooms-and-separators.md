---
title: Räume und Raumtrennlinien
summary: Einen Raum wählen, um ihn zu benennen und zu nummerieren, und seine Fläche, seinen Umfang und sein Volumen lesen. Eine Raumtrennlinie zeichnen, wo zwei Räume ohne Wand aneinandergrenzen.
keywords: Raumbegrenzung, IfcRelSpaceBoundary, Raumhöhe, Deckenhöhe, Raumvolumen, Raum, Räume, Raumtrennlinie, Trennlinie, Raum, IfcSpace, Name, Nummer, Fläche, Umfang, Volumen, offener Grundriss, Raum teilen, Küche und Wohnen, nicht umschlossen
from: 41febf9d
---

## Was Sie tun

Benennen Sie die Räume, die die Wände bilden, und teilen Sie einen offenen Raum ohne Wand in zwei.

## Wo die Werkzeuge sind

- Menüband-Layouts: {{ui:Architektur}} › **Raum und Fläche** › {{ui:Raum}} und {{ui:Raumtrennlinie}}.
- Klassisches Layout: die Leiste Zeichnen › Menü {{ui:Räume}}.
- Jeder Menüstil: Die Befehle heißen Raum und Raumtrennlinie; die Befehlsübersicht findet sie.

## Schritte

1. Zeichnen Sie die Wände. Jede geschlossene Wandschleife ist bereits ein Raum: BimCraft erstellt ihn, nummeriert ihn und gibt ihm seine Fläche, während Sie zeichnen.
2. Wählen Sie {{ui:Raum}}. Fahren Sie über den Grundriss: Der Raum unter dem Zeiger leuchtet mit seiner Fläche, seinem Umfang und seinem Volumen auf.
3. Um Räume schnell zu benennen, geben Sie zuerst in der Zeile einen {{ui:Name}} und eine {{ui:Nummer}} ein, dann klicken Sie in den Raum. Die Nummer zählt für den nächsten Raum um eins weiter (101, 102; A-09, A-10).
4. Oder klicken Sie einfach auf einen Raum: Er wird gewählt, und die Eigenschaften zeigen Name, Nummer, Fläche, Umfang, Volumen und seine Kennzeichnung.
5. Um einen offenen Raum zu teilen, wählen Sie {{ui:Raumtrennlinie}} und klicken Sie zwei Punkte an: von Wand zu Wand oder von Wand zu einer anderen Trennlinie. Klicken Sie weiter für eine Kette; Enter, Esc oder ein Doppelklick beendet sie.

## Was eine Trennlinie tut

- Sie begrenzt Räume wie eine Wand ohne Dicke. Die Flächen der beiden Räume ergeben zusammen genau den Raum, der vorher da war.
- Der Raum, der die Mitte des alten Raums enthält, behält seinen Namen und seine Nummer. Der andere ist neu.
- Eine Trennlinie, die im Freien endet und an einem Ende nichts berührt, teilt nichts. Verlängern Sie sie, dann tut sie es.
- Der Teil einer Trennlinie, der in einer Wand liegt, wird ignoriert, sodass Sie auf die Mittellinien der Wände einrasten können.
- Wählen Sie eine Trennlinie und drücken Sie Entf, um sie zu entfernen: Die beiden Räume werden wieder einer. Rückgängig stellt sie wieder her.

## Wenn dort, wo Sie klicken, kein Raum ist

Die Statuszeile sagt es: Die Wände schließen sich dort nicht. Schließen Sie die Lücke oder zeichnen Sie eine Trennlinie darüber. Nichts wird abgelehnt; es gibt nur noch keinen geschlossenen Raum.

## Im IFC

Ein Raum ist ein IfcSpace mit seiner Nummer (Name), seinem Namen (LongName) und Qto_SpaceBaseQuantities: NetFloorArea, NetPerimeter, Height, FinishCeilingHeight, NetVolume. Seine Höhe ist die Höhe der Decke, die darin gezeichnet ist ({{ui:Build}} › {{ui:Decke}}), wenn sie niedriger ist als das Geschoss, sonst die Höhe bis zum darüberliegenden Geschoss; das Volumen ist die Fläche mal diese Höhe. Ändern oder löschen Sie die Decke, und der Raum folgt.

Jeder Raum ist mit seinen Begrenzungen durch Raumbegrenzungen verbunden (IfcRelSpaceBoundary, benannt 1stLevel): eine für jede Wand, an der er entlang läuft (als EXTERNAL markiert für eine Wand an der Außenseite des Gebäudes, INTERNAL für eine innen), und je eine für seinen Boden und seine Decke, wenn sie gezeichnet sind. Jede trägt die Fläche als Geometrie: die Wandfläche bis zur Höhe des Raums, den Boden und die Decke als Umriss des Raums. Flächen- und Energiewerkzeuge lesen sie. Ein Modell, das mit einer älteren Version von BimCraft gespeichert wurde, erhält sie das nächste Mal, wenn sich auf diesem Geschoss etwas ändert.

Eine Raumtrennlinie ist ein IfcVirtualElement, die Entität, die IFC für eine Begrenzung hat, die nicht gebaut ist. Sie hat eine Linie und keinen Körper, daher liest ein anderes Programm keine Wand darin und zählt nichts dafür.

## Noch nicht umgesetzt

- Gekrümmte Trennlinien.
- Ein Raum, der einer geneigten Decke folgt: Das Volumen ist Fläche mal eine Höhe.
- Raumbegrenzungen für Raumtrennlinien (VIRTUAL) und Raumbegrenzungen zweiter Ebene (Wandflächen mit herausgeschnittenen Türen und Fenstern, geteilt, wo die andere Seite wechselt).

Siehe auch [Raum- und Flächenkennzeichnungen](topic:room-and-area-tags), [Flächen und Flächengrenzen](topic:areas-and-area-boundaries).
