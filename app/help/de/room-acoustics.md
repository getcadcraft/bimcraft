---
title: Den Nachhall eines Raums prüfen und ihn anhören
summary: Nachhallzeit je Oktavband für jeden Raum (Sabine und Eyring) aus seiner Größe und seinen Oberflächen, ein eigener Zielwert, und eine Stimme, ein Klatschen oder Musik, die durch eine berechnete Impulsantwort des Raums gespielt werden.
keywords: Akustik, Strahlverfolgung, verfolgt, Raumform, L-förmiger Raum, C80, D50, EDT, Nachhall, Nachhallzeit, RT60, Sabine, Eyring, Absorption, Echo, Schall, anhören, Impulsantwort, Sprache, Klassenzimmer, Büro, Teppich, Deckenplatte, Lärm
from: 4e737c10
---

Der Bereich {{ui:Raumakustik}} des linken Bereichs berechnet, wie lange Schall in jedem Raum nachklingt. Er liest die Bodenfläche, Höhe, Wände, Türen und Fenster jedes Raums aus dem geöffneten IFC-Modell. Am Modell wird nichts geändert.

## Die Oberflächen wählen

Wo das Modell sagt, was auf einer Fläche liegt, liest der Raum es: die Innenschicht des Typs jeder Wand (Gips, Putz, Ziegel, Beton und Hohlblock sind bekannt), die Art des Bodens (Holz oder Beton) und ob eine Decke gefliest ist. Die Beschriftung neben jeder Wahl sagt, ob sie aus dem Modell, einem Vorgabewert oder Ihrer Auswahl stammt; wählen Sie einen anderen Belag, um sie zu überschreiben. Alles, was das Modell nicht sagt, bleibt auf dem Vorgabewert. Die Koeffizienten sind **typische veröffentlichte Werte**; ersetzen Sie sie durch die Prüfdaten eines Produkts, sobald Sie sie haben. Geben Sie ein **Ziel** ein (die längste mittelfrequente Nachhallzeit, die Sie wollen), und jeder Raum darüber wird als Warnung angezeigt, mit der Absorption, die ihn darunter bringen würde.

## Die Tabelle lesen

Der Nachhall wird für 125 Hz bis 4 kHz angegeben. Sabine passt zu lebendigen Räumen und Eyring zu toten; die Zeile mit der Markierung *Verwendet* nimmt Eyring, wo die mittlere Absorption über 0,2 liegt. Die Luftabsorption ist enthalten (sie verkürzt die hohen Bänder in großen Räumen). Es ist ein statistisches Modell: Es setzt voraus, dass sich der Schall gleichmäßig verteilt; lange oder flache Räume und sehr kleine Räume sind eine grobe Richtlinie, und Möbel, Personen und offene Türen werden nicht gezählt.

## Anhören

{{ui:In diesem Raum abspielen}} spielt eine Stimme (hier erzeugt), ein Klatschen, gezupfte Töne oder **Ihre eigene Tondatei** (sie bleibt auf Ihrem Computer) durch eine Impulsantwort, die für den Raum berechnet wurde: der Direktschall, die ersten Reflexionen eines Quaders dieser Größe und ein Nachklang, der in jedem Band mit der eigenen Nachhallzeit des Raums abklingt. {{ui:Trocken abspielen}} spielt denselben Ton auf demselben Pegel ohne den Raum. Sie können die Impulsantwort oder den Ton im Raum als WAV-Dateien speichern. Es klingt wie ein Raum dieser Größe und Oberfläche, nicht wie ein bestimmter echter Raum.

## Personen und Möbel

Geben Sie die Anzahl der **Personen in diesem Raum** ein, um ihre Absorption hinzuzufügen. Möbel, die das Modell enthält (Sofas, Betten, Stühle, Tische, Schränke, anhand des Namens gefunden), fügen ihre eigene Absorption hinzu. Die Werte sind grobe Planungswerte, gerundet; ersetzen Sie sie durch Messungen für einen Raum, auf den es ankommt.

## Schallquelle und Hörer

Unter {{ui:Schallquelle und Hörer}} drücken Sie {{ui:Die Quelle platzieren}} oder {{ui:Den Hörer platzieren}} und klicken Sie auf den Grundriss des Raums. Der Ton, den Sie abspielen, wird dann von dort aus gehört: Der Direktschall kommt nach der Entfernung an, und der Nachhallanteil liegt auf dem Pegel für diese Entfernung. Heben Sie beides auf, um zum Feld Abstand zurückzukehren.

## Den Raum in seiner wirklichen Form verfolgen

Unter {{ui:Mit der wirklichen Form des Raums verfolgt}} drücken Sie {{ui:Diesen Raum verfolgen}}. BimCraft erstellt ein geschlossenes Modell des Raums aus seinem Umriss im Grundriss, der Oberfläche jeder Wand, an der er steht, und seinen Türen und Fenstern an ihrem Platz, und verfolgt dann Strahlen von der Quelle zu dem Hörer, den Sie platziert haben (oder zwei Punkte quer durch den Raum). Ein L-förmiger oder vielseitiger Raum behält hier seine Form, während die Tabelle oben jeden Raum als einen gleichmäßigen Raum behandelt.

Die Tabelle gibt T30, EDT, C80 und D50 für jedes Oktavband an, mit zwei Zeilen zum Vergleich: Sabine und Eyring auf genau denselben Flächen, und der eigene Wert des Raums mit Personen und Möbeln. Wenn Boden und Decke viel mehr absorbieren als die Wände, ist die verfolgte Zeit länger als nach Sabine und Eyring, weil der Schall zwischen den harten Wänden weiterwandert; Fitzroy und Arau-Puchades unten zeigen dasselbe.

{{ui:Ecken enger als (mm) auslassen}} vereinfacht das Modell: Eine Ecke, die näher als dieser Wert an der Linie ihrer Nachbarn liegt, etwa eine flache Laibung oder ein Wandpfeiler, wird ausgelassen, und eine Anmerkung sagt, wie viel Boden sich dadurch geändert hat. Verwenden Sie 0, um jede Ecke zu behalten. Eine Schallquelle oder ein Hörer, der auf oder hinter einer Wand platziert ist, wird knapp in den Raum gerückt, und eine Anmerkung sagt es.

Das Verfolgen ist eine Entwurfshilfe; die Ergebnisse sind Vorhersagen, keine Messungen. Es gilt nicht unterhalb der Frequenz, die die Zeile der Raummoden angibt; es bildet nicht ab, dass sich Schall um Ecken biegt, und es setzt 10 % Streuung auf jeder Fläche voraus. Personen und Möbel sind nicht im verfolgten Modell.

## Ungleichmäßige Absorption und Raummoden

Unter {{ui:Ungleichmäßige Absorption (Kastenraum)}} geben Sie den Raum als Quader ein und wählen Boden-, Decken- und Wandbeläge. Die Tabelle fügt Fitzroy und Arau-Puchades zu Sabine und Eyring hinzu: Sie behandeln die drei Paare gegenüberliegender Flächen getrennt, sodass ein Raum mit Teppich und harter Decke nicht zu kurz gelesen wird. Wenn sich die Paare stark unterscheiden, sagt eine Anmerkung, welchem zu trauen ist. Unter der Tabelle listet **Raummoden** die niedrigsten stehenden Wellen des Quaders und die Frequenz, unterhalb derer der Raum eigene Moden statt eines gleichmäßigen Schallfelds hat. Dies sind Vorhersagen für einen Kastenraum, eine Entwurfshilfe und keine Messung.

## Einheiten

Raumflächen, Höhen, Volumina und Abstände werden in den {{ui:Einheiten}} angezeigt, die Sie gewählt haben (Quadrat- und Kubikfuß, Zoll, Millimeter, Zentimeter oder Meter). Die Berechnung selbst bleibt im SI; nur die Anzeige ändert sich. Zeiten (Sekunden), Frequenzen und Pegel bleiben unverändert.
