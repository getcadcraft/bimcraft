---
title: Kanäle, Abflüsse, Wasser- und Kältemittelleitungen automatisch führen
summary: In der Kollisionsprüfung findet BimCraft für Kanäle, Schwerkraftentwässerung, Kalt- und Warmwasser sowie geteilte oder Multi-Split-Kältemittelleitungen einen Weg um das offene Modell herum und zeichnet die Strecken mit ihren Formstücken in einem Rückgängig-Schritt. Eine Entwurfshilfe: Größen, Gefälle und Prüfungen kommen aus den Tabellen des Programms und den Zahlen, die Sie eingeben; hier steht nicht, dass ein Entwurf eine Vorschrift erfüllt.
keywords: automatisch führen, Autoroute, Kanäle führen, Rohre führen, Entwässerung, Abwasser, Schwerkraft, Steigleitung, Entlüftung, Geruchverschluss, Wasser, Warmwasser, Zirkulationsschleife, Rücklaufschleife, Kältemittel, geteilt, Multi-Split, VRF, äquivalente Länge, Abzweigset, Einmündung
from: 73ceac5b
---

## Was Sie tun

Lassen Sie BimCraft ein Netz von Strecken zwischen den Verbindern planen, die schon im Modell stehen, um Wände und Träger herum, und prüfen Sie es dann anhand von Zahlen, die Sie sehen können.

## Schritte

1. Öffnen Sie das Modell und die Kollisionsprüfung. Wählen Sie unter **Kanäle automatisch führen** ein Lüftungsgerät und seine Endgeräte und geben Sie den Luftstrom jedes Endgeräts ein, oder wählen Sie unter **Andere Systeme automatisch führen** ein System. Der Luftstrom, den Sie eingeben, wird an jedem Endgerät gehalten (im Modell und in der gespeicherten IFC-Datei), sodass {{ui:Berechnungen}} > **Kanäle** aus ihm bemisst, ohne dass Sie ihn erneut eingeben.
2. **Schmutzwasser-Entwässerung nach Schwerkraft.** Geben Sie die Position des Auslaufs und, falls Sie sie haben, die Positionen der Steigleitungen ein. Aktivieren Sie **Jedes Geschoss in einem Zug führen**, um jedes Geschoss mit Armaturen einzubeziehen: Die Abflüsse jedes Geschosses treffen die Steigleitung auf ihrer eigenen Höhe, und die Steigleitung verläuft von oberhalb des höchsten Wasserhahns bis zu ihrem Fuß. Drücken Sie {{ui:Führen}}.
3. **Geruchverschluss zur Entlüftung.** Das Panel listet den Abstand jedes Geruchverschlusses zu seiner Entlüftung auf. Geben Sie unter **Größter Abstand von einem Geruchverschluss zu seiner Entlüftung** das Höchstmaß ein, das Ihre Vorschrift erlaubt; jede Armatur, die darüber liegt, wird als nicht erledigt aufgeführt, mit den Millimetern darüber. Aktivieren Sie **Über die Steigleitung entlüften**, wenn die Armaturen keinen eigenen Entlüftungsstutzen haben: Der Abstand wird dann bis zur Steigleitung gemessen. BimCraft liefert keine Vorschriftentabelle dafür mit: Sie geben die Zahl ein.
4. **Kalt- und Warmwasser.** Wählen Sie die Quelle, geben Sie den Druck an der Quelle und den Druck ein, den Sie an einer Armatur brauchen. Aktivieren Sie **Warmwasser**, wählen Sie den Warmanschluss des Heizgeräts und aktivieren Sie **Zirkulationsschleife**, um eine Rücklaufleitung am Anschluss **Warmrücklauf** des Heizgeräts oder an einem anderen Anschluss Ihrer Wahl enden zu lassen (dieser endet 150 mm kurz, offen, damit Sie ihn anschließen).
5. **Geteilt, Multi-Split und VRF.** Wählen Sie das Außengerät, aktivieren Sie die Innengeräte und geben Sie die Leistung jedes einzelnen ein. Geben Sie die Grenzwerte aus den Daten Ihres Herstellers ein. Geben Sie die **äquivalente Länge** eines Bogens und eines Abzweigsets (die Werte des Herstellers) ein; die längsten und die gesamten Längen werden dann anhand der äquivalenten Längen geprüft.
6. Drücken Sie {{ui:Führen}}. Das Panel sagt, wie viele Strecken es gezeichnet hat, und was es nicht tun konnte und warum. {{ui:Rückgängig}} nimmt alles in einem Schritt zurück.

## Was Sie sehen sollten

Rohre mit Bögen, T-Stücken und Reduzierungen (ein Kanalhauptstrang verjüngt sich über einen Übergang auf die eigene Größe jedes Auslasses, sodass Verbindungen prüfen keine nicht passenden Größen findet); Abflüsse, die mindestens das kleinste Gefälle für ihre Größe fallen; Entlüftungsstutzen an den Armaturen; Kältemittelleitungen als Paar aus Flüssigkeit und Gas, das an jeder Ecke gleich herum abbiegt, mit einem Abzweigset dort markiert, wo ein Abzweig vom Hauptstrang abgeht.

## Gut zu wissen

- Wo ein Abfluss auf einen anderen trifft, lehnt sich der Abzweig in Strömungsrichtung unter 45 Grad an, und das Modell zeichnet dort eine **Einmündung** (ein IFC-Rohrformstück der Art Verbindung, benannt Einmündung). Wo der Abfluss dafür keinen geraden Platz hat (ein Bogen, eine Größenänderung oder ein anderer Abzweig in der Nähe) oder der schräge Arm auf etwas im Modell stoßen würde, kommt der Abzweig rechtwinklig und das Modell zeichnet ein T-Stück. Ob der Abstand vom Geruchverschluss zur Entlüftung zulässig ist, müssen Sie prüfen.
- Warmwasser nutzt den eigenen Warmanschluss der Armatur, wenn ihre Familie einen hat, und einen Anschluss 100 mm neben dem Kaltanschluss, wenn nicht.
- Die Kältemittelleitungen beginnen zwischen den beiden Anschlüssen jedes Geräts. Stehen die beiden Anschlüsse eines Geräts zu nahe für einen Bogen, bleibt das Paar zwischen ihnen zentriert.
- Das Wassernetz verwendet die Bedarfskurve und die Reibungswerte, die in den Berechnungen gezeigt werden; ersetzen Sie sie durch die Ihrer Vorschrift, bevor Sie sich auf die Drücke verlassen.
- Große Häuser brauchen eine halbe Minute oder mehr, vor allem wegen des Warmwassernetzes.
- Dies ist eine Entwurfshilfe. Eine qualifizierte Person prüft Größen, Gefälle, Entlüftungen und Drücke gegen die Vorschrift, die gilt.

## Weiter

[Auf Kollisionen prüfen](topic:clash-check) · [Rohre und Kanäle gegen das Tragwerk prüfen](topic:mep-against-structure) · [Verbindungen zwischen Rohren und Ausstattung](topic:mep-connections)
