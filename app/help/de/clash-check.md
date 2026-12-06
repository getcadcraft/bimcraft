---
title: Kollisionen prüfen
summary: Finden Sie Stellen, an denen Elemente der einen Menge in Elemente einer anderen laufen, etwa Kanäle durch Träger oder Wände in Decken, in einem Modell oder über mehrere hinweg, mit einer Toleranz, und machen Sie aus einer Kollision ein Thema.
keywords: Kollision, Kollisionserkennung, Kollisionsprüfung, harte Kollision, Durchdringung, Überschneidung, Koordination, Überlappung, Toleranz, MEP, Tragwerk
from: 58b7f619
---

## Was Sie tun

Finden Sie die Stellen, an denen zwei Mengen von Elementen einander treffen, zum Beispiel alles im Versorgungsmodell gegen das Tragwerk. Sehen Sie sich dann jede an und behalten Sie die, die wichtig sind, als Themen.

## Schritte

1. Öffnen Sie ein IFC-Modell und fügen Sie die anderen mit {{ui:Modell hinzufügen…}} hinzu, wenn Sie über mehrere Modelle prüfen. Siehe [Mehrere IFC-Modelle zusammen ansehen](topic:several-models).
2. Öffnen Sie {{ui:Kollisionsprüfung}} im linken Bereich.
3. Wählen Sie unter {{ui:Prüfen}} und {{ui:Gegen}} zwei Mengen: die Elemente, die Sie gewählt haben, eine Klasse (über alle geöffneten Modelle), eine gespeicherte Suchmenge (siehe [Elemente nach Klasse, Name oder Eigenschaft finden](topic:find)) oder alles.
4. Legen Sie fest, wie viel Überlappung ignoriert werden soll, in Metern. 0,01 ignoriert Elemente, die sich gerade eben berühren.
5. Lassen Sie {{ui:An einem Anschluss verbundene Teile auslassen}} aktiviert, um ein Formstück und das Rohr oder den Kanal, das es verbindet, zu überspringen: Sie treffen sich an ihrem gemeinsamen Anschluss, so ist es vorgesehen. Deaktivieren Sie es, um auch diese Paare zu prüfen.
6. Klicken Sie auf {{ui:Starten}}. Die Prüfung läuft im Hintergrund; {{ui:Abbrechen}} stoppt sie.
7. Klicken Sie auf ein Ergebnis, um es zu sehen: Die beiden Elemente werden gewählt und angezeigt, alles andere ist transparent, und die Ansicht zoomt auf sie.
8. Klicken Sie unter einem Ergebnis auf {{ui:Thema daraus machen}}, um es im Reiter {{ui:Themen}} festzuhalten. Siehe [Themen und BCF-Dateien](topic:issues-bcf).

## Einen Regelsatz verwenden

Ein Regelsatz hält eine ganze Einrichtung unter einem Namen fest, sodass ein Team dieselbe Prüfung jedes Mal ausführen kann.

1. Öffnen Sie in {{ui:Kollisionsprüfung}} {{ui:Regelsätze}} und klicken Sie auf {{ui:Neuer Regelsatz}}.
2. Geben Sie ihm einen Namen. Fügen Sie Paare hinzu: Jedes Paar prüft die erste Kategorie gegen die zweite ({{ui:Paar hinzufügen}}). Eine Kategorie ist eine der Auswahlmöglichkeiten des Formulars: eine Klasse, eine gespeicherte Suchmenge, die Tragwerksmengen oder alles.
3. Legen Sie die Toleranz fest und, falls Sie Freiraum-Kollisionen (weich) wollen, {{ui:Freihalten um}}: Teile, die sich näher als dieser Abstand kommen, ohne sich zu berühren, werden ebenfalls aufgeführt, markiert mit {{ui:Freiraum}}. 0 prüft nur Überlappungen.
4. Wählen Sie unter {{ui:Ignorieren}}, was ausgelassen wird: Teile, die an einem Anschluss verbunden sind, Teile derselben Anlage, ein Teil und das Element, das es aufnimmt (eine Tür und ihre Wand), und Überlappungen bis zu einer Größe, die Sie eingeben, für Dinge, die sich nur berühren.
5. Klicken Sie auf {{ui:Regelsatz speichern}}. Er wird mit der Datei gespeichert. Wählen Sie ihn unter {{ui:Regelsatz}} und klicken Sie auf {{ui:Starten}}: Die eigenen Auswahlen des Formulars werden durch die des Regelsatzes ersetzt.
6. {{ui:Kopieren}} erstellt eine zweite Menge zum Ändern; {{ui:Exportieren}} schreibt eine Menge (oder {{ui:Alle exportieren}}) in eine kleine JSON-Datei; {{ui:Importieren}} liest eine solche Datei in dieses Modell. Ein bereits verwendeter Name bekommt eine Nummer angehängt.

Die Freiraumprüfung misst von den Ecken jedes Teils zu den Flächen des anderen, in beide Richtungen. Sie ist für gewöhnliche Netze genau; zwei lange Kanten, die aneinander vorbeilaufen, ohne dass eine Ecke nahe ist, können übersehen werden, wenn sie nur knapp innerhalb des Abstands liegen.

## Mit dem letzten Lauf vergleichen

Jeder Lauf wird mit der Datei gespeichert und zeigt bei jeder Kollision, ob sie {{ui:Neu}}, {{ui:Noch aktiv}} oder in der Liste {{ui:Seit dem letzten Lauf behoben}}, verschwunden ist. Eine Kollision wird am Paar der Elemente erkannt; wurde ein Element neu gezeichnet und hat eine neue Kennung, wird die Kollision nach ihrem Ort innerhalb der Toleranz zugeordnet, sodass sie nicht als behoben und neu gezählt wird.

- {{ui:Diese Kollision genehmigen}} (unter dem geöffneten Ergebnis) markiert sie als so akzeptiert. Sie bleibt in den nächsten Läufen genehmigt, und die Genehmigung wird in der Datei gespeichert. {{ui:Genehmigung zurücknehmen}} macht das rückgängig.
- Schließen Sie die Datei und öffnen Sie sie erneut: Der letzte Lauf wird wieder aufgeführt, und ein neuer Lauf wird mit ihm verglichen.

## Kollisionen gruppieren

Mehrere Kollisionen mit einer gemeinsamen Ursache können als eine Gruppe behandelt werden. Eine Gruppe hat einen Namen, einen Status (offen, in Prüfung, genehmigt, behoben) und eine Anzahl.

- {{ui:Nach Bauteil gruppieren}}: Die Kollisionen eines Kanals, Rohrs oder einer Wand kommen zusammen.
- {{ui:Nach Geschoss gruppieren}}: eine Gruppe für jedes Geschoss.
- {{ui:Nach Nähe gruppieren}}: Kollisionen, die innerhalb des Abstands liegen, den Sie in Metern eingeben (eine nach der anderen), kommen zusammen.
- Von Hand: Haken Sie die Kollisionen in der Liste an, geben Sie einen Namen ein und klicken Sie auf {{ui:Gewählte Kollisionen gruppieren}}.
- {{ui:Anzeigen}} bei einer Gruppe zeigt alle ihre Elemente. Eine Gruppe auf genehmigt zu setzen, genehmigt alle ihre Kollisionen. Eine Gruppe, deren Kollisionen alle verschwunden sind, wird von selbst behoben.
- {{ui:Themen aus den Gruppen erstellen (BCF)}} fügt für jede Gruppe ein Thema hinzu, mit ihren Kollisionen in der Beschreibung, im Reiter {{ui:Themen}}, und speichert eine BCF-Datei. Eine Kollision außerhalb jeder Gruppe ist ein eigenes Thema; genehmigte Kollisionen bleiben weg.

## Was Sie sehen sollten

- Die Kollisionen, aufgeführt mit den Namen beider Elemente (und ihren Dateien, wenn mehrere Modelle offen sind) und wie tief sie sich überlappen, die tiefsten zuerst.
- Flächen, die sich nur berühren, etwa eine Wand, die auf einer Decke steht, oder eine Tür in ihrer Öffnung, sind keine Kollisionen.

## Gut zu wissen

- Dies ist eine einfache harte Kollisionsprüfung: Elemente, deren Oberflächen sich kreuzen. Ein Element, das ganz in einem anderen verborgen liegt (ein Rohr in einer Wand), wird noch nicht gefunden.
- Jeder Lauf wird in der IFC-Datei gespeichert und mit dem letzten gespeicherten verglichen: siehe unten Mit dem letzten Lauf vergleichen. Sonst ändert sich nichts am Modell.
- Die Tiefe ist, wie weit sich die Begrenzungen der beiden Elemente mindestens überlappen: ein Anhaltspunkt, keine genaue Messung.

## Weiter

- [Abstände, Flächen und Lagen in 3D messen](topic:measure)
- [Elemente ausblenden, isolieren und transparent machen](topic:hide-and-isolate)
