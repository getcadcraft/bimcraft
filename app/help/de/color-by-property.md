---
title: Elemente nach einer Eigenschaft färben
summary: Jedes Element nach dem Wert einer Eigenschaft färben, etwa Klasse, Typ, Geschoss, Material, Feuerwiderstand oder Kosten, die Legende lesen, auf einen Wert klicken, um nur diese Elemente zu zeigen, und die Farben als Schema für andere Modelle speichern.
keywords: weißes Modell, Pastell, fertige Ansicht, Farbe, färben nach, Legende, intelligente Ansicht, Erscheinungsbild, Eigenschaft, Typ, Material, Feuerwiderstand, Filter, isolieren, Thema, Werte, Schema, Farbschema, Farben speichern, wiederverwenden, Team, JSON, Farbfeld
from: ac361a23
---

## Was Sie tun

Erkennen Sie auf einen Blick, wie eine Eigenschaft über das Modell verteilt ist: welche Wände außen liegen, welche Materialien wo verwendet werden, welche Elemente keinen Feuerwiderstand haben. Jedes Element übernimmt die Farbe seines Wertes, und die Legende sagt, was jede Farbe bedeutet und wie viele Elemente sie haben.

## Schritte

1. Öffnen Sie ein IFC-Modell.
2. Klicken Sie rechts auf den Reiter {{ui:Farbe}}.
3. Wählen Sie eine Eigenschaft in der Liste. Die ersten gehören zu jedem Element ({{ui:Klasse}}, {{ui:Typ}}, {{ui:Geschoss}}, {{ui:Material}}, {{ui:Name}} …); die übrigen stammen aus den Eigenschaftssätzen und Mengensätzen des Modells, unter dem Namen des Satzes. Die Zahl hinter jeder ist, wie viele Elemente sie haben.
4. Lesen Sie die Legende: eine Farbe, den Wert und wie viele Elemente ihn haben.
5. Klicken Sie auf einen Wert, um nur diese Elemente zu zeigen. Halten Sie {{key:Mod}} und klicken Sie, um weitere Werte hinzuzufügen. Drücken Sie {{key:Shift+H}}, um wieder alles zu zeigen.
6. Klicken Sie auf {{ui:Aus}}, um zu den eigenen Farben des Modells zurückzukehren.

## Was Sie sehen sollten

- Bis zu sieben Werte erhalten je eine eigene Farbe, der häufigste Wert zuerst. Mehr Werte teilen sich ein Grau, aufgeführt als **andere Werte**.
- Eine Zahl mit vielen verschiedenen Werten wird in sechs gleiche Bereiche geteilt, von hell (niedrig) bis dunkel (hoch).
- Elemente ohne die Eigenschaft sind hellgrau und heißen **Kein Wert**, damit die farbigen hervorstechen.
- Die Farben wechseln mit Papier und Modell und bleiben erhalten, während Sie das Modell bearbeiten.
- Die Eigenschaft eines Typs gilt für jedes Element dieses Typs; hat ein Element einen eigenen Wert für dieselbe Eigenschaft, gewinnt sein eigener Wert.

## Farben ändern und als Schema behalten

- Klicken Sie in der Legende auf das Farbfeld eines Wertes, um eine andere Farbe zu wählen. Das Modell wird sofort neu gefärbt.
- {{ui:Schema speichern}} lädt die Farben als kleine `.json`-Datei herunter, benannt nach der Eigenschaft, zum Beispiel `Class colors.json`.
- Auf einem anderen Modell oder auf dem Computer eines Kollegen klicken Sie auf {{ui:Schema öffnen…}} und wählen diese Datei. Jeder Wert im Schema erhält seine Farbe, sodass derselbe Feuerwiderstand oder dasselbe System in jedem Modell dieselbe Farbe hat.
- Ein Wert, den das Schema nicht hat, wird grau gemalt und als „nicht im Schema“ aufgeführt; Werte im Schema, die dieses Modell nicht hat, bleiben mit 0 aufgeführt, sodass Sie das ganze Schema sehen.
- Ein Schema behält seine Farben in beiden Designs. Wenn Sie eine Eigenschaft in der Liste wählen, beginnt es wieder mit den automatischen Farben.

## Häufige Fehler

- **„Dieses Modell hat keine … Werte.“** Das Schema wurde für eine Eigenschaft gespeichert, die dieses Modell nicht hat (zum Beispiel ein anderer Name eines Eigenschaftssatzes). Öffnen Sie ein Schema, das für diese Art Modell gemacht wurde, oder wählen Sie eine Eigenschaft in der Liste.
- **Eine Eigenschaft fehlt in der Liste.** Kein Element mit einer Form im Modell hat sie. Eigenschaften von Geschossen und Räumen selbst werden nicht aufgeführt.
- **Alles hat dieselbe Farbe.** Jedes Element hat denselben Wert oder keinen: Sehen Sie sich die Anzahlen in der Legende an.

## Fertige Ansichten: Weißes Modell und Pastell nach Art

Der Anfang der Eigenschaftsliste enthält zwei fertige Ansichten, vor den Eigenschaften.

- **Weißes Modell.** Jedes Element hat eine Farbe, auf Papier weiß und auf Modell ein helles Grau, damit es sichtbar bleibt. Aktivieren Sie **Glas behalten** (standardmäßig an), dann bleiben Fenster und Vorhangfassaden durchsichtig; deaktivieren Sie es, und sie werden ebenfalls weiß.
- **Pastell nach Art.** Weiche Farben nach Art: Wände, Böden und Decken, Dächer, Türen, Fenster, Treppen und Geländer, Möbel, Tragwerk, Versorgung, Gelände und Sonstiges. Die Legende listet die Arten mit Anzahlen; klicken Sie auf eine, um nur diese Elemente zu zeigen, Shift+H bringt sie zurück.

Ändern Sie eine Farbe mit ihrem Farbfeld, und **Schema speichern** behält die Ansicht mit Ihren Farben; **Schema öffnen…** wendet sie in einem anderen Modell an. Eine ältere Version lehnt eine solche Datei mit „keine BimCraft-Farbschema-Datei“ ab. **Aus** stellt die eigenen Farben des Modells wieder her.

Diese Ansichten färben die 3D-Ansicht. Grundrisse, Schnitte, Ansichten, Blätter und das PDF übernehmen sie noch nicht, und die Ansicht wird noch nicht pro Ansicht oder in der gespeicherten Datei festgehalten.

## Weiter

- [Elemente ausblenden, isolieren und transparent machen](topic:hide-and-isolate)
- [Im Modellbaum navigieren](topic:model-tree)
