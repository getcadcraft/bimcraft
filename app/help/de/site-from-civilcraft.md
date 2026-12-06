---
title: Nachbargebäude und Parzelle aus CivilCraft
summary: Die Gebäude und die Parzelle, die CivilCraft mit „Adresse zu Grundstück“ rund um eine Adresse gefunden hat, als Vorschläge übernehmen und die angekreuzten hinzufügen.
keywords: Grundstück, Adresse, Parzelle, Nachbarn, Umfeld, civilcraft, ccsite, Gebäude, Grundstücksumriss, vorschlagen, Nachbarn
from: 770e03cc
---

## Was es tut

In CivilCraft findet Oberfläche › Mehr › Adresse zu Grundstück die Gebäude, die Parzelle, die Bauleitplanung, die Hochwasserzone und den Boden rund um eine Adresse aus offenen Daten. Ihre Schaltfläche „An BimCraft als Vorschläge senden“ (oder „Grundstück als Datei speichern“, dann die Datei `.ccsite.json` hier öffnen) bringt sie zu BimCraft. Nichts wird hinzugefügt, bis Sie es sagen.

## So verwenden Sie es

1. Starten oder öffnen Sie ein Modell. Der Adresspunkt liegt am Ursprung des Geschosses, auf dem Sie sich befinden.
2. Ein Feld listet jedes Nachbargebäude und die Parzelle mit einem Kontrollkästchen auf. Entfernen Sie den Haken bei allem, was Sie nicht wollen.
3. Gebäude, deren Höhe die Quelle nicht angab, verwenden die Höhe, die oben im Feld eingetragen ist. Ein Gebäude, für das nur die Anzahl der Geschosse angegeben war, zählt 3 m je Geschoss, und das Feld sagt es.
4. Drücken Sie „Die angekreuzten hinzufügen“. Die Gebäude werden zu Wänden um ihre Grundflächen, so hoch wie angegeben, in einem Schritt im Rückgängig. Die Parzelle wird zum Grundstücksumriss, als zweiter Schritt im Rückgängig.

Bauleitplanung, Hochwasserzone und Boden sind nur zur Information aufgeführt; sie werden nicht gezeichnet.

## Was Sie wissen sollten

- Die Umrisse sind so gut wie die offenen Daten: OpenStreetMap und die Parzellenebenen der Landkreise unterscheiden sich von Ort zu Ort stark. Prüfen Sie, was wichtig ist, anhand einer Vermessung.
- Die Lagen sind Meter nach Osten und Norden vom Adresspunkt, auf einer flachen Näherung, auf einige Meter genau innerhalb weniger Kilometer.
- Die Daten tragen die Lizenzen ihrer Quellen (OpenStreetMap steht unter der ODbL); das Feld zeigt die Quellenangabe.

## Ein Grundstück, in beiden Apps bearbeitet

Neben den einmaligen Vorschlägen oben können BimCraft und CivilCraft ein gemeinsames Grundstück haben, das beide Apps auf dem neuesten Stand halten. Das ist die Grundstücksverknüpfung.

1. Öffnen Sie in CivilCraft {{ui:Grundstücksverknüpfung}} und drücken Sie {{ui:Verknüpfung starten und BimCraft öffnen}}. Das Gelände, Stützwände, Teile der Straße, Bordsteine, Parkplätze und Zäune werden gesendet. (Sie können auch in CivilCraft {{ui:Grundstücksverknüpfungsdatei speichern}} drücken und die Datei in BimCraft öffnen.)
2. In BimCraft kommen die Objekte als echte Elemente des Grundstücks an: Sie können sie wählen, im Grundriss und in 3D sehen und in Listen aufnehmen. Die Schaltfläche {{ui:Grundstücksverknüpfung}} listet auf, was verknüpft ist und was sich geändert hat, mit der Art jedes Objekts: {{ui:Vorhandenes Gelände}}, {{ui:Stützwand}}, {{ui:Straßenteil}}, {{ui:Bordstein}}, {{ui:Parkplatz}} und {{ui:Zaun}}.
3. Wenn CivilCraft das Grundstück erneut sendet, zeigt BimCraft eine Leiste: „Grundstück in CivilCraft geändert: N geändert, N neu, N entfernt.“ Drücken Sie {{ui:Aktualisieren}}, um es zu übernehmen, {{ui:Änderungen anzeigen}}, um es vorher zu sehen, oder setzen Sie den Haken bei {{ui:Automatisch aktualisieren}}.

Diese Objekte entstehen in CivilCraft und werden dort bearbeitet. Eine verknüpfte Wand oder Parzelle zeigt „In CivilCraft erstellt“ unter {{ui:Eigenschaften}} mit ihrem Zustand (verknüpft, in CivilCraft geändert, hier geändert und wartet, in CivilCraft entfernt). Einige Werte lassen sich aus BimCraft ändern: die {{ui:Dicke}} einer Stützwand sowie die Parkbereich- und der {{ui:Stellplatzwinkel}} eines Parkplatzes. Das Feld bittet CivilCraft um die Änderung ({{ui:CivilCraft um die Änderung bitten}}), und das Objekt zeigt die neue Fassung, wenn CivilCraft das Grundstück erneut sendet. Übernimmt CivilCraft eine Änderung nicht, sagt BimCraft es, und {{ui:Meine Änderung wiederherstellen}} bringt Ihre Bearbeitung zurück.

Was BimCraft in die andere Richtung sendet: Drücken Sie {{ui:Meine Gebäude und Bereiche an CivilCraft senden}}, um Ihre Gebäude, den Grundstücksumriss und Ihre Geländebereiche zu senden. CivilCraft kann daraus eine Plattform oder eine Parzelle machen.

Das Gelände von CivilCraft kommt als bearbeitbares Gelände an: siehe [Gelände, Gebäudeplattform und Pflasterung](topic:terrain).

## Parkplätze und Bordsteine, einschließlich britischer Stellplätze

Ein Parkplatz aus CivilCraft ist eine Menge von Stellplätzen in einem Bereich, dessen Größentabelle er folgt. Die Bereiche sind {{ui:Vereinigte Staaten}}, {{ui:Vereinigtes Königreich}}, {{ui:Vereinigtes Königreich (Surrey)}}, {{ui:Australien}} und {{ui:Europa}}; CivilCraft hat außerdem einen Satz für Buckinghamshire für barrierefreie Stellplätze. Jede Größe zeigt die Quelle, aus der sie gelesen wurde. Ändern Sie den Bereich des Parkplatzes unter {{ui:Eigenschaften}} in BimCraft (das Feld {{ui:Parkbereich}}), dann zeichnet CivilCraft die Stellplätze in den Größen dieses Bereichs neu. Bordsteine kommen als Bordsteinteile an und erscheinen in der Liste {{ui:Grundstücksverknüpfung}} als {{ui:Bordstein}}.
