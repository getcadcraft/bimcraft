---
title: Rohre und Kanäle
summary: Rohr- und Kanalstrecken im Grundriss über ihre Mittellinien zeichnen; Bögen, T-Stücke, Reduzierungen und Übergänge entstehen für Sie, die Strecken gehören zu Systemen mit verbundenen Anschlüssen in der IFC-Datei, und sie erscheinen in Grundrissen, Listen und der Massenermittlung.
keywords: flexibler Kanal, Flexrohr, runder Kanal, Kanalart, Rohr, Rohre, Rohrleitung, Sanitär, Kanal, Kanäle, Lüftungsleitung, HLK, TGA, Bogen, T-Stück, Reduzierung, Übergang, Formstück, Formstücke, Ventil, Ventile, Absperrschieber, Kugelhahn, Durchgangsventil, Rückschlagventil, Steigleitung, Gefälle, Abfluss, Schmutzwasser, Regenwasser, Entlüftung, Kaltwasser, Warmwasser, Kaltwassersatz, Heizung, Gas, Brandschutz, Zuluft, Abluft, Fortluft, Außenluft, System, Systeme, Anschluss, Anschlüsse, Verbinder, Verbinder, Armatur, Armaturen, Sanitärobjekt, Waschbecken, Spüle, WC, Toilette, Dusche, Waschtrog, Fixture Units, UHC, DFU, Abflüsse bemessen, Abflussbemessung, Hauptabfluss, Abzweig, Ramal, Kollektor, Luftstrom, cfm, Reibung, gleiche Reibung, Bemessung, Liste, Massenermittlung, NBR, NBR 5648, NBR 5688, NBR 8160, PVC-Trinkwasser, Abwasser, DN
from: a4f6edfb
---

## Was Sie tun

Zeichnen Sie die Rohre und Kanäle eines Gebäudes wie Wände: Klicken Sie die Ecken der Mittellinie einer Strecke auf der Höhe, die Sie eingestellt haben. BimCraft erstellt die Formstücke, ordnet jedes Teil seinem System zu und verbindet sie, sodass andere Programme die Strecke als ein zusammenhängendes System lesen.

## Ein Rohr zeichnen

1. Schalten Sie {{ui:Zeichnen}} ein, öffnen Sie {{ui:Build}} und wählen Sie {{ui:Rohr}}.
2. Wählen Sie in der Leiste das **System** (Kaltwasser, Warmwasser, Schmutzwasserabfluss, Gas …). Es legt ein übliches Material fest: Kupfer für Wasser, PVC für Abflüsse und Entlüftungen, Stahl für Heizung, Kaltwassersätze, Gas und Brandschutz. Ändern Sie **Material**, **Klasse** und **Größe**, wenn Sie es brauchen. Größen und Wandstärken stammen aus öffentlichen Normen: Stahlrohr ASME B36.10M, Kupferrohr ASTM B88, PVC ASTM D1785 und PEX ASTM F876. Brasilianische Projekte können **PVC-Trinkwasserrohr (NBR 5648)** verwenden, das lösungsmittelgeschweißte PVC für Kaltwasser, und **PVC-Abflussrohr (NBR 5688)**, Normalreihe oder verstärkt, für Abflüsse und Entlüftungen: Ihre Größen werden mit DN benannt (DN 25, DN 100). Sobald Sie eines davon gewählt haben, bleibt die Wahl eines anderen Systems bei den brasilianischen Rohren (PVC-Abflussrohr für einen Schmutzwasserabfluss nach PVC-Trinkwasserrohr).
3. Setzen Sie **Auf**: die Höhe der Mittellinie des Rohrs über dem Geschoss.
4. Klicken Sie, wo das Rohr beginnt, dann jede Ecke. Doppelklicken Sie oder drücken Sie {{key:Enter}} am letzten Punkt. {{key:Backspace}} nimmt die letzte Ecke zurück; {{key:Esc}} verwirft die Strecke.

Das Rohr rastet wie Wände ein, und auch an andere Strecken: Beginnen Sie an einem Rohrende, um daran weiterzuzeichnen, oder enden Sie auf der Linie eines Rohrs, um davon abzuzweigen. Eine neue Strecke übernimmt die Höhe des Rohrs, auf das sie einrastet.

Eine Strecke, die an einem Anschluss eines Ausstattungsstücks beginnt oder endet, übernimmt dessen Größe und System und bleibt daran fixiert: siehe [TGA-Ausstattung mit Anschlüssen](topic:mep-equipment) und [Rohre und Kanäle an Geräte anschließen](topic:mep-connections).

## Den Installationsstandard des Projekts festlegen

Die erste Liste in der Rohrleiste ist der **Installationsstandard** des Modells: **USA (IPC, Zoll)** oder **Brasilien (ABNT, DN)**. Er wird im Modell gespeichert, sodass alle, die die Datei öffnen, Strecken auf dieselbe Weise beginnen. Unter **USA** beginnt eine neue Strecke in Kupfer (Wasser) oder PVC Schedule 40 (Abflüsse), in Zoll, mit dem Gefälle des International Plumbing Code. Unter **Brasilien** beginnt Kaltwasser als PVC soldável DN 25, Schmutz- und Regenwasserabflüsse und Entlüftungen als PVC esgoto DN 100 mit dem Gefälle von NBR 8160, und Warmwasser in Kupfer. Es gilt auch für eine Strecke, die an einem Verbinder einer Armatur oder an einem Anschluss der Ausstattung beginnt. Bereits gezeichnete Rohre behalten ihr Material und ihre eigenen Tabellen; die Materialliste bleibt offen, sodass Sie in einem US-Modell absichtlich trotzdem eine brasilianische Strecke zeichnen können. Eine Datei ohne Wahl verhält sich wie bisher: Eine neue Strecke folgt dem gerade verwendeten Material.

## Einen Kanal zeichnen

1. Wählen Sie {{ui:Kanal}}. Wählen Sie das System (Zuluft, Abluft, Fortluft oder Außenluft) und die Form: rund, rechteckig oder flach oval.
2. Geben Sie Breite und Höhe ein (die Breite eines runden Kanals ist sein Durchmesser) und **Auf** für die Höhe der Mittellinie.
3. Um ihn aus dem Luftstrom zu bemessen, geben Sie den **Luftstrom** und die **Reibung** ein und klicken Sie auf {{ui:Größe bestimmen}}. Der Kanal wird nach gleicher Reibung bemessen, dem Verfahren im Kapitel über Kanalplanung des ASHRAE Handbook, und auf eine verfügbare Größe aufgerundet, sodass die Reibung bei oder unter der eingegebenen Rate liegt. Ohne eingegebene Rate gelten 0,08 in. Wassersäule je 100 ft (0,8 Pa/m). Ein rechteckiger Kanal behält die Höhe, die Sie eingegeben haben, und erhält eine Breite; BimCraft sagt es, wenn seine Seiten mehr als 4 zu 1 betragen.
4. Klicken Sie die Ecken wie bei einem Rohr.

## Flexibler Kanal

In der Leiste des Werkzeugs Kanal steht in der Liste Form jetzt **Flexibel rund** neben Rund, Rechteckig und Flach oval. Wählen Sie es, geben Sie den Durchmesser ein und klicken Sie die Strecke wie bei jedem Kanal; eine Strecke, die an einem Hals eines Auslasses oder Gitters beginnt, übernimmt dessen Größe und bleibt flexibel, wenn der Hals rund ist. Die Umlenkungen sind glatte Bögen mit einem Radius von einem Durchmesser, keine starren Bögen, und der Körper wird heller gezeichnet als ein starrer Kanal, damit Sie sie in 3D unterscheiden. Flexibler Kanal hat seine eigene Rauheit (3 mm, ganz gestreckt) in den Druckverlustwerten und in Größe bestimmen, daher verliert er mehr Druck als dieselbe Größe aus Blech. Er ist in der Kanalliste als Flexibel mit seiner Länge aufgeführt, und die Zuschnittsliste der Kanäle zählt jede Strecke als eine Länge statt als Stücke zu 1,5 m. In der IFC-Datei ist er ein IfcDuctSegment vom Typ FLEXIBLESEGMENT.

## Sanitärobjekte

{{ui:Build}} › {{ui:Familie platzieren}} bietet fünf Sanitärobjekte als Ausgangspunkt an, jedes mit einem Abfluss und einem Kaltwasseranschluss: ein **WC**, ein **Waschbecken**, eine **Küchenspüle**, eine **Duschwanne** und ein **Waschtrog**. Ihre Vorderseite zeigt zu Ihnen, wenn Sie sie platzieren, und ihre Rückseite steht an der Wand. Ihre Abflüsse liegen beim kleinsten Abflussdurchmesser der NBR 8160 (DN 100 für das WC, DN 50 für die Küchenspüle, DN 40 für die übrigen); Wasser ist DN 20. Ändern Sie ihre Größen oder bearbeiten Sie sie wie jede Familie: siehe [Familien und ihre Größen](topic:families).

Eine Familie sagt, welches Sanitärobjekt sie ist, unter {{ui:Sanitärobjekt}} im Reiter {{ui:Verbinder}} des Familieneditors. Ihr Abfluss wird dann in Armaturenwerten gezählt: 6 UHC für ein WC, 1 für ein Waschbecken, 3 für eine Küchenspüle oder einen Waschtrog, 2 für eine Dusche (NBR 8160), oder die Entwässerungswerte der Tabelle 709.1 des IPC.

## Von einem Verbinder einer Armatur aus

Elemente, die aus einer Familie mit Verbindern platziert werden (der Abfluss und die Armatur eines Waschbeckens, der Hals eines Luftauslasses: siehe [Eine Familie bearbeiten](topic:family-editor)), zeigen ihre freien Verbinder als Punkte, während {{ui:Rohr}} oder {{ui:Kanal}} eingeschaltet ist, und der Zeiger rastet auf sie ein.

- **Auf einem Verbinder beginnen**: Die Strecke übernimmt sein System und seine Größe (das Rohr des Materials der Leiste bei der Größe des Verbinders oder knapp darüber; ein runder Kanal mit seinem Durchmesser). Zeigt der Verbinder nach unten oder oben, wie ein Abfluss unter einem Waschbecken, geht die Strecke zuerst gerade nach unten oder oben auf die Höhe in **Auf**, dann weiter entlang Ihrer Klicks.
- **Auf einem Verbinder enden**: Die Strecke geht nach unten oder oben auf ihn und endet dort.

Die Strecke ist in der IFC-Datei mit dem Element verbunden, sodass andere Programme die Armatur als Teil ihres Systems sehen. Ein Element, das später mit einem Verbinder am Ende einer Strecke platziert wird, ist ebenfalls damit verbunden. Eine Strecke, die von einem Verbinder weg verschoben wird, ist nicht mehr mit ihm verbunden.

## Die Formstücke, für Sie erstellt

| Wo | Was BimCraft erstellt |
|---|---|
| Eine Strecke biegt ab | Ein Bogen. Stahlrohr mit dem langen Radius der ASME B16.9 (1,5 × die Größe), anderes Rohr mit einem Außendurchmesser, runder Kanal mit 1,5 Durchmessern, rechteckiger Kanal an der Seite, die in der Biegung liegt: seine Breite bei einer Biegung im Grundriss, seine Höhe bei einer Biegung nach oben oder unten, seine Breite wieder, wenn ein Steigschacht quer über seine breite Seite abbiegt |
| Eine Strecke endet auf der Linie einer anderen oder in ihr | Ein T-Stück; die andere Strecke wird dort geteilt. Ein Abflussabzweig, den das automatische Führen als **Einmündung** markiert hat und der mit der Strömung schräg kommt, bei 60 Grad oder weniger zum Abfluss, erhält stattdessen einen längeren Einmündungskörper. Ein Ende, das nur nahe an einer Strecke kommt (daneben oder darunter), wird nicht mit ihr verbunden |
| Zwei Strecken treffen Ende an Ende mit verschiedenen Größen | Eine Reduzierung (Rohre) oder ein Übergang (Kanäle); das gerade Stück wird um seine Länge verkürzt. An einer Ecke: ein Bogen der ersten Größe, dann die Reduzierung auf der Strecke, in die er abbiegt |
| Zwei Strecken derselben Größe treffen Ende an Ende in einem Winkel | Ein Bogen |

Wenn Sie eine Strecke ändern, verschieben oder löschen, werden alle Formstücke auf diesem Geschoss neu erstellt. Ist ein Stutzen zu kurz für die Formstücke an seinen Enden, sagt BimCraft es und ändert nichts. Die Meldung nennt den Stutzen, die Formstücke (T-Stücke, Bögen, Reduzierungen, Armaturen) und wie viel Platz sie brauchen, und der Grundriss markiert den Stutzen und jedes dieser Formstücke rot: Verschieben Sie eine Ecke oder ein T-Stück weiter weg.

:::note
Die Formstücke und Armaturen sind allgemein: aus der Rohr- oder Kanalgröße gezeichnet, nicht aus einem Herstellerkatalog. Muffen-, Press- und Rillenformstücke, Armaturengehäuse und Ausstattung haben eigene Größen der Hersteller; prüfen Sie diese bei Ihrem Lieferanten, bevor Sie bestellen.
:::

## Steigleitungen

Geben Sie beim Zeichnen eine neue Höhe in **Auf** ein und drücken Sie {{key:Enter}}: Die Strecke geht an der letzten Ecke gerade nach oben oder unten, mit einem Bogen an jedem Ende. Eine Steigleitung kann in das darüberliegende Geschoss hinaufgehen. Jedes Geschoss zeigt die Teile einer Strecke, die sein Ansichtsbereich erreicht, mit **UP** oder **DN** an der Steigleitung.

## Abflüsse und ihr Gefälle

Schmutz- und Regenwasserabflüsse beginnen mit dem kleinsten Gefälle, das der International Plumbing Code für ihre Größe erlaubt: 1/4 Zoll je Fuß bis 2-1/2 Zoll, 1/8 Zoll je Fuß von 3 bis 6 Zoll, 1/16 Zoll je Fuß ab 8 Zoll. Brasilianisches PVC-Abflussrohr beginnt mit dem Gefälle der NBR 8160: 2 % bis DN 75, 1 % ab DN 100. Geben Sie ein anderes Gefälle in der Leiste oder in den Eigenschaften ein: `1/4"/ft`, `2 %` oder `1:50`. Die Strecke fällt von ihrem ersten Punkt aus, zeichnen Sie Abflüsse daher in der Richtung, in die sie fließen. Der Grundriss zeigt das Gefälle und einen Pfeil. Die Eigenschaften warnen, wenn ein Abfluss flacher ist als das Mindestgefälle der Vorschrift.

## Abflüsse nach Armaturenwerten bemessen

Wählen Sie einen Schmutzwasserabfluss: **Armaturenwerte** in den Eigenschaften sagt, wie viele er führt, und die kleinste Größe, die sie brauchen. Jedes Sanitärobjekt, dessen Abflussverbinder auf der Strecke liegt, zählt, und ebenso jeder Abfluss, der in ihn mündet: Zeichnen Sie Abflüsse in der Richtung, in die sie fließen, jeweils endend auf dem Abfluss, in den sie münden.

- Abflüsse aus brasilianischem PVC-Abflussrohr zählen **UHC** und folgen der NBR 8160; die übrigen zählen **DFU** und folgen dem International Plumbing Code.
- **Abfluss**: Ein **Abzweig** wird nach der Tabelle der Vorschrift für Armaturenabzweige bemessen; eine **Hauptleitung** nach ihrer Tabelle je Gefälle, daher ist ihr **Gefälle** wichtig.
- Ein Abfluss ist nie kleiner als die Armaturenabflüsse, die er bedient (ein WC braucht DN 100 oder 3 Zoll), auch nicht kleiner als ein Abfluss, der in ihn mündet. Nach der NBR 8160 ist eine Grundleitung mindestens DN 100.

{{ui:Abflüsse bemessen}} macht jeden Schmutzwasserabfluss des Modells, der für seine Armaturenwerte zu klein ist, auf die Größe, die er braucht, in einem Schritt, den Sie rückgängig machen können. Ein Abfluss, der größer gezeichnet ist als nötig, bleibt, wie er ist. Wenn ein Abfluss mehr führt, als die größte Größe seines Rohrs bei seinem Gefälle schafft, sagt BimCraft es: Geben Sie ihm ein steileres Gefälle oder ein anderes Rohr.

:::note
Die Tabellen gelten für waagerechte Abflüsse. Steigleitungen, Entlüftungen und Regenwasserabflüsse werden hier nicht bemessen: Prüfen Sie sie und den ganzen Entwurf gegen die Vorschrift, die für das Projekt gilt.
:::

## Armaturen

1. Wählen Sie {{ui:Armatur}} und die Art: Schieber, Kugelhahn, Durchgangsventil oder Rückschlagventil.
2. Klicken Sie auf ein Rohr, wo sie hinkommt. Das Rohr wird um sie herum geschnitten, und die Armatur ist auf beiden Seiten angeschlossen.

Die Eigenschaften der Strecke listen ihre Armaturen auf, jede mit {{ui:Entfernen}}.

Weitere Armaturenarten, ein Schmutzfänger, Klappen in Kanälen, eigene Rohrspezifikationen und Herstellerfamilien: siehe [Rohrspezifikationen, Ventile, Klappen und Herstellerfamilien](topic:pipe-specs).

## Eine Strecke ändern

Wählen Sie einen beliebigen Teil einer Strecke, im Grundriss oder in der 3D-Ansicht. In den Eigenschaften:

- **System**, **Material**, **Klasse** und **Größe** (Rohre), oder **Form**, **Breite**, **Höhe** (Kanäle).
- **Höhe über dem Geschoss** verschiebt die ganze Strecke nach oben oder unten.
- **Dämmung**: ihre Dicke, gehalten für die Freiraumprüfung und die Liste der Öffnungen (dafür wird nichts gezeichnet): siehe [Rohre und Kanäle gegen das Tragwerk prüfen](topic:mep-against-structure).
- Stahlrohr: **In Stücke schneiden**: siehe [Stahlrohrstücke und Stückblätter](topic:pipe-spools).
- **Gefälle** (Rohre).
- **Durchfluss** mit {{ui:Größe bestimmen}}: für Wasser die kleinste Größe, die das Wasser bei 8 ft/s (2,4 m/s) hält, oder bei warmem Wasser 5 ft/s (1,5 m/s); bei 3 m/s für das brasilianische PVC-Trinkwasserrohr (NBR 5626). Für Kanäle die Geschwindigkeit und Reibungsrate des Kanals, wie er gezeichnet ist. Schmutzwasserabflüsse werden stattdessen nach ihren Armaturenwerten bemessen: siehe unten **Abflüsse nach Armaturenwerten bemessen**.

Jede Änderung ist ein Schritt von {{ui:Rückgängig}}. {{key:Delete}} entfernt die ganze Strecke.

## Grundrisse

- Rohre kleiner als 150 mm (etwa 6 Zoll) werden als eine Linie auf ihrer Mittellinie gezeichnet, größere Rohre und alle Kanäle als zwei Linien in ihrer Breite.
- Jedes System hat seine eigene Farbe; das PDF des Grundrisses druckt sie in Schwarz.
- Jede Strecke ist mit ihrer Größe und ihrem System beschriftet (zum Beispiel `2" CW` oder `16×10 SA`).
- Der Ansichtsbereich eines Grundrisses bestimmt, welche Strecken er zeigt, und {{ui:In diesem Grundriss angezeigt}} kann **Rohre** oder **Kanäle** weglassen: siehe [Ansichten, Ansichtsbereiche und Ihre eigenen Blätter](topic:views-and-sheets).

## Listen und Massenermittlung

Das Panel {{ui:Listen}} fügt **Rohre** (nach System, Material und Größe, mit ihren Längen), **Kanäle** (nach System, Form und Größe, mit Längen und der äußeren Oberfläche) und **Formstücke und Armaturen** (nach Art und Größe, gezählt) hinzu. Klicken Sie auf eine Zeile, um zu wählen, was sie auflistet; {{ui:CSV herunterladen}} lädt sie herunter.

{{ui:Massenermittlung}} übernimmt die Strecken für TakeoffCraft: Rohre und Kanäle nach Größe als Strecken, die im Grundriss gezeichnet sind (schräg verlaufende Abflüsse entlang ihres Gefälles gemessen), Formstücke und Armaturen gezählt, wo sie sind: siehe [Mengen des Modells an TakeoffCraft senden](topic:takeoff). Steigleitungen bleiben aus diesem Blatt weg, weil ein Grundriss sie nicht messen kann; die Liste Rohre hat ihre Länge.

## In der IFC-Datei

Jede Strecke ist eine Baugruppe, die ihre Teile enthält: Rohr- und Kanalstücke, Formstücke und Armaturen, jedes mit seinem Typ, Material, einer Farbe für sein System und seinen Anschlüssen. Sich berührende Anschlüsse sind verbunden, und jedes Teil gehört zu seinem Verteilsystem (IFC2X3-Dateien erhalten dasselbe als Durchflussstücke, Formstücke und Regler in einem System). Andere Programme, die IFC-Systeme lesen, sehen eine verbundene Strecke je System. Die Definition der Strecke bleibt bei ihr erhalten, sodass BimCraft sie beim Ändern auf dieselbe Weise neu erstellt.
