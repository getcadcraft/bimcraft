---
title: Listen, Bemaßungen und ein PDF des Grundrisses
summary: Tür-, Fenster-, Wand- und Raumlisten, die sich beim Zeichnen ändern, Bemaßungen im Grundriss und der Grundriss eines Geschosses als PDF in einem Standardmaßstab gespeichert.
keywords: Liste, Türenliste, Fensterliste, Wandliste, Raumliste, Mengen, Massenermittlung, Fläche, CSV, Tabellenkalkulation, Bemaßung, Maß, drucken, PDF, plotten, Maßstab, 1/4", 1:50, Blatt
from: 2167f7d9
---

## Was Sie tun

Sehen Sie, was das Gebäude, das Sie zeichnen, ergibt, während Sie es zeichnen: wie viele Türen und Fenster jeder Größe, wie viel Wand jeder Art, wie groß jeder Raum ist. Setzen Sie Bemaßungen in den Grundriss und speichern Sie ihn als PDF zum Drucken oder Senden.

## Listen

Mit eingeschaltetem {{ui:Zeichnen}} zeigt {{ui:Listen}} im linken Bereich jeweils eine Tabelle:

- **Türen** und **Fenster**: jede nach ihrer Marke (D1, D2 … und W1 …, so vergeben, wie Sie platzieren), ihrem Typ, ihrer Breite, Höhe (und Brüstung), ihrem Geschoss und der Wand, in der sie liegt.
- **Wände nach Typ**: für jeden Wandtyp, wie viele Wände, ihre Dicke, ihre Gesamtlänge und ihre Seitenfläche als **Bruttofläche**, **Abzüge** und **Nettofläche**, mit einer Summe.
- **Räume**: Nummer, Name, Geschoss, Fläche und Umfang, mit der Gesamtfläche.
- **Böden**: jeder Boden mit seinem Geschoss, seiner Art und Dicke sowie seiner Brutto-, Abzugs- und Nettofläche.
- **Spanndecken**: eine Zeile für jede Decke, die auf Spanndecke gesetzt ist: Geschoss und Raum, Folienbahnen, Nahtlänge, Folie zu bestellen, Profillänge und Stäbe, innere und äußere Ecken, Plattformen und die fertige Höhe, mit Summen. Wie diese gezählt werden, steht in [Räume, Böden, Decken und Dächer](topic:floors-and-roofs).
- **Balken-Stein-Decken**: eine Zeile für jeden Boden, der auf Balken und Stein gesetzt ist: Geschoss, Fläche, Balken, Gesamtlänge der Balken, Steine ganz und geschnitten und die Ausgleichsschicht in m3, mit Summen; und **Balken nach Länge zur Bestellung** für das ganze Projekt. Es zählt; es prüft nicht Spannweite, Last oder Durchbiegung. Siehe [Böden und Dächer](topic:floors-and-roofs).
- **Sonnenschutz**: eine Zeile für jedes Fenster mit einem Sonnenschutz: Fenstermarke, Ebene, Art, Breite, Vorsprung oder Lamellentiefe, das Maß für vollen Schatten, beschattet und die verwendete Sonnenhöhe. Nur für den Sonnenhöchststand am längsten Tag berechnet; es ist keine Energie- oder Tageslichtberechnung. Siehe [Türen und Fenster](topic:doors-and-windows).
- **Beläge**: jede Belagsschicht der Wandtypen (nach Material und Wandseite) und der Decken, mit der Anzahl der Flächen und Brutto, Abzügen und Netto.
- **Wandtypen: Massendaten**: was einmal für jeden Wandtyp eingegeben wurde (Einheit, Mörtel, Satz), mit der Anzahl der Wände, ihrer Länge und Nettofläche, und dem Satz mal der gemessenen Menge. Siehe [Wandaufbauten](topic:wall-assemblies).

- **Beläge nach Raum**, **Beläge nach Wand**, **Beläge nach Zone** und **Belagsmengen**: was jeden Raum bedeckt, mit Flächen, Fliesenanzahlen einschließlich Schnitten und Untergrundvolumen. Siehe [Raumbeläge und Belagslisten](topic:room-finishes).
- Ihre eigenen **Einrichtungen**: eine Liste, die Sie gruppiert, summiert und unter einem Namen gespeichert haben. Siehe [Eine Liste anlegen, speichern und exportieren](topic:schedule-layouts).

**Ein Modell aus einem anderen Programm.** Wenn Sie eine IFC-Datei öffnen, statt das Modell zu zeichnen, listen **Türen**, **Fenster**, **Wände nach Typ** und **Räume** auch die eigenen Türen, Fenster, Wände und Räume der Datei auf. Ihre Größen kommen vom Element selbst (die Gesamtbreite und -höhe einer Tür), sonst aus den Mengensätzen der Datei, sonst werden sie aus der Form des Elements gemessen: Länge und Dicke einer Wand aus dem kleinsten Rechteck darum im Grundriss, ihre Höhe aus ihrer Form. Die Fläche eines Raums ist die eigene Nettobodenfläche der Datei, wenn sie eine angibt, sonst wird sie aus dem Umriss des Raums gemessen. Die Marke ist die Kennzeichnung des Elements oder sein Name.

Die Tabellen ändern sich bei jeder Bearbeitung. Klicken Sie auf eine Zeile oder auf eine einzelne Zahl, um die Elemente zu wählen, aus denen sie stammt. **CSV herunterladen** speichert die Tabelle, zum Öffnen in einer Tabellenkalkulation; **Excel herunterladen** und **Für Google Sheets kopieren** stehen darunter. **Raumbeläge** und **Leistungsbeschreibung** ([Die Leistungsbeschreibung aus dem Modell schreiben](topic:specification)) öffnen sich von derselben Stelle.

## Fläche und Volumen jeder Schicht

Wählen Sie **Schichten: Fläche und Volumen** in der Liste Listen. Sie hat eine Zeile für jede Schicht jedes Wand-, Boden-, Dach- und Deckentyps in Gebrauch: das Element, den Typ und seinen LOD, die Schicht (von der Außenseite einer Wand gezählt, von der Oberseite eines Bodens, Daches oder einer Decke), ihr Material und ihre Funktion, ihre Dicke, wie viele Elemente, die **Nettofläche** und das **Volumen**.

- Die Fläche ist die Nettofläche der Elemente dieses Typs, genau wie bei Wände nach Typ, Böden und Belägen gemessen, nach der Aufmaßmethode des Projekts. Ein Dach wird auf der Neigung gemessen; keine Aufmaßmethode hat eine Regel für Dächer.
- Das Volumen ist diese Fläche mal die eigene Dicke der Schicht.
- Ein Boden, ein Dach oder eine Decke ohne Typ ist eine Zeile: eine Schicht in ihrer eigenen Dicke.
- Ein Luftraum wird mit seiner Fläche aufgeführt und aus dem Gesamtvolumen ausgelassen. Eine Membran hat eine Fläche und kein Volumen.

Klicken Sie auf eine Zeile, um ihre Elemente zu wählen. **CSV herunterladen** speichert die Tabelle.

## Wie Flächen gemessen werden

Jede Fläche sind drei Zahlen, die sich addieren: Brutto abzüglich Abzüge ist Netto. Die Regel steht über jeder dieser Tabellen, und es ist eine einzige Regel: Die Listen, die in der IFC-Datei gespeicherten Mengen und die an TakeoffCraft übergebene Massenermittlung verwenden alle dieselbe.

- **Eine Wand**: Brutto ist eine Seite der Wand, ihre Länge entlang der Mittellinie mal ihrer Höhe (die wirkliche Fläche bei einer Wand mit geformter Ober- oder Unterkante). Jede Tür, jedes Fenster und jede andere Öffnung wird abgezogen, Breite mal Höhe, jede Öffnung einmal.
- **Ein Boden oder eine Decke**: Brutto ist die Fläche innerhalb ihres Umrisses. Jede Öffnung und jeder Ausschnitt darin wird einmal abgezogen.
- **Ein Wandbelag**: Jede Belagsschicht des Wandtyps deckt eine Seite der Wand, gemessen wie die Wand, mit denselben abgezogenen Öffnungen. Ein Belag ist eine Schicht der Wand: Er wird unter Beläge aufgeführt und nicht zur Wandfläche addiert, daher wird eine Wand mit einer Tür nie zweimal gezählt.

Das ist der **Standard von CadCraft**: Jede Öffnung wird abgezogen, egal wie groß sie ist; Wandlängen entlang der Mittellinie; Laibungen werden nicht gemessen. Es ist das, was jedes Projekt verwendet, bis Sie eine andere Methode wählen.

## Eine Aufmaßmethode wählen

Über der Liste steht **Aufmaßmethode**: Sie listet die Methoden, die mit BimCraft kommen, und **Eine Methodendatei laden** nimmt die eigene des Büros. Die Wahl wird in der IFC-Datei gespeichert, als ein Rückgängig-Schritt, und drei Dinge folgen ihr zugleich: die Listen, die Nettomengen, die in der Datei gespeichert sind, und die Massenermittlung an TakeoffCraft. Die Regel über jeder Tabelle beginnt dann mit der Methode, ihrer Quelle, dem Datum, an dem die Quelle gelesen wurde, und den Worten **Nicht von einem Mengenermittler geprüft**.

Eine Methode ist eine kleine Datei mit Fakten, kein Programmcode. Für jede Menge sagt sie:

- **die kleinste abgezogene Öffnung**: zum Beispiel bleibt eine Öffnung von 0,5 m² oder weniger in der Wandfläche;
- **wie Wandanschlüsse gemessen werden**: entlang der Mittellinie; oder bei einer Wand, die gegen eine andere endet, bis zur Fläche dieser Wand; oder bei jedem Wandende, das auf eine andere Wand trifft, bis zur nahen Fläche;
- **ob Laibungen für einen Belag gemessen werden** (die Rücksprünge des Belags in die Öffnungen), als Fläche oder, wenn flach, als Länge. Die Tiefe einer Laibung wird als halbe Wanddicke genommen;
- **was sie über Mauerwerk sagt**: wie es gemessen wird und welche Verschnitt- oder Mörtelzugabe sie angibt.

Die Methoden, die mit BimCraft kommen:

| Methode | Wände: kleinste abgezogene Öffnung | Wandbeläge | Decken | Mauerwerk |
|---|---|---|---|---|
| Standard von CadCraft | jede Öffnung | jede Öffnung | jede Aussparung | keine Zugaben |
| RICS NRM 2 (Vereinigtes Königreich), 2. Auflage 2021 | 0,5 m² oder weniger bleibt | 1 m² oder weniger bleibt | 1 m² oder weniger bleibt | nach Fläche; keine Prozentsätze angegeben |
| AAQS Standard Method for Africa 2015 | 0,5 m² oder weniger bleibt | 0,5 m² oder weniger bleibt | 0,5 m² oder weniger bleibt | nach Fläche; netto gemessen, 0 % Verschnitt |
| IS 1200 (Indien), 1976, Mauerwerk | 0,1 m² oder weniger bleibt | Standard (siehe unten) | Standard | nach Volumen |
| BIA Technical Note 10 (Vereinigte Staaten), 2009 | jede Öffnung | Standard | Standard | 5 % Verschnitt bei Steinen, 15 % bei Mörtel |

Lesen Sie diese Grenzen, bevor Sie sich auf eine Methode verlassen:

- **Keine Mengenermittlerin und kein Mengenermittler hat eine davon geprüft.** Jede wurde erstellt, indem die genannte Quelle gelesen und ihre Zahlen mit der Klausel festgehalten wurden, aus der sie stammen. Wenn Sie Mengenermittler sind und eine prüfen können, würden die Macher der App gern von Ihnen hören.
- Wo eine Regel nicht aus der Quelle gelesen werden konnte, sagt die Methode dafür **nicht bestätigt**, und der Standard von CadCraft wird verwendet. Keine der Methoden, die mit BimCraft kommen, hat eine bestätigte Regel für Wandanschlüsse, Laibungen oder Böden; diese werden daher unter allen auf die Standardweise gemessen.
- IS 1200 zieht Öffnungen im Putz in drei Bändern ab. Eine Methodendatei kann noch keine Bänder enthalten; daher verwenden Wandbeläge unter dieser Methode den Standard, und die Regel sagt es.
- Das Südafrikanische Standardsystem zum Aufmaß von Bauarbeiten ist **nicht** darunter: Sein Text konnte nicht gelesen werden. Die Methode AAQS für Afrika sagt, sie beruhe auf der Ausgabe 1991 dieses Systems, aber es ist ein anderes Dokument.
- BIA Technical Note 10 ist eine Kalkulationshilfe der Branche, keine Standardmethode des Aufmaßes.
- Eine Öffnung, die genau der kleinsten Größe entspricht, folgt den eigenen Worten der Methode („nicht überschreitend“, „kleiner als“). Größen innerhalb von 2 Teilen in 10 000 davon gelten als genau sie.
- Unter einer Methode folgen die Nettoseitenfläche einer Wand und die Nettofläche eines Bodens oder einer Decke der Datei der Methode, und der Mengensatz nennt sie. Die Bruttoflächen und die Volumina in der Datei bleiben, wie gezeichnet.

**Anmerkungen zu dieser Methode** unter dem Auswahlfeld sagen, was jede Quelle offen lässt. **Quelle öffnen** führt zum Dokument.

### Die eigene Aufmaßmethode des Büros

Eine Methodendatei ist JSON im Format `cadcraft-measurement-method`. Jeder Wert darin nennt die Klausel, aus der er stammt; ein Wert ohne Klausel wird abgelehnt. Die Datei wird beim Laden geprüft, ein falsches Feld wird benannt, und nichts wird aus einer Datei verwendet, die nicht besteht. Einmal gewählt, wird die Datei im Projekt gespeichert, sodass das Projekt auf einem anderen Computer gleich öffnet. Ihre Kennung ist ein eigener einfacher Name (sie darf nicht die Kennung einer Methode sein, die mit der App kommt).

## Ziegel, Steine und Mörtel

**Wandtypen: Massendaten** zählt die Steine und den Mörtel jedes Wandtyps, dessen Einheit eine Länge und eine Höhe hat (siehe [Einem Typ seine Massendaten geben](topic:wall-assemblies#give-a-type-its-takeoff-data)). Dies sind die Formeln, genau so berechnet:

- **Einheiten je Fläche einer Schale** = 1 / ((Einheitenlänge + Fuge) × (Einheitenhöhe + Fuge)). Ein Ziegel 215 × 65 mm mit 10 mm Fuge: 1 / (225 × 75 mm) = 59,26 je m².
- **Einheitenbreiten quer zu einer Schale** = (Schalendicke + Fuge) / (Einheitenbreite + Fuge), auf eine ganze Zahl gerundet, mindestens 1. Eine Schale von 102,5 mm aus Ziegeln von 102,5 mm ist 1; eine 215-mm-Wand aus denselben Ziegeln ist 2.
- **Einheiten** = Einheiten je Fläche × Einheitenbreiten quer × die Nettofläche der Wandfläche, addiert über die Mauerwerksschalen des Typs.
- **Einheiten zu bestellen** = Einheiten × (1 + Verschnitt % / 100), auf eine ganze Einheit aufgerundet. Der Verschnitt ist der, der beim Typ eingegeben wurde; ist keiner eingegeben, der der Methode, falls sie einen angibt; sonst 0 %.
- **Mörtel** = Nettofläche × Schalendicke, abzüglich des Volumens der Einheiten (Einheiten × Länge × Höhe × Breite), dann plus der Zusatzprozentsatz, der beim Typ für Griffe oder Lochungen eingegeben wurde, dann plus die Zugabe der Methode, falls sie eine angibt. Er braucht die Einheitenbreite.

Was angenommen wird: Jede Mauerwerksschale eines Typs ist aus der einen Einheit des Typs gebaut; eine Schale, die dicker ist als eine Einheitenbreite, wird als so viele Einheitenbreiten gezählt, jede wie eine Schale, die längs verlegt ist, sodass Schnittsteine, Abschlusssteine und Sonderformen nicht gesondert gezählt werden; wo keine Schicht als aus der Einheit gebaut angekreuzt ist, gelten die Kernschichten als Schalen, und die Anmerkung über der Tabelle sagt es. **Menge** ist der Satz mal dem, worauf der Satz bezogen ist, was jetzt auch eine Einheit zu bestellen, 1000 Einheiten zu bestellen oder ein m³ Mörtel sein kann.

Die Kennzeichnungen sind die IFC-Kennzeichnungen der Elemente: Ändern Sie eine in den **Eigenschaften** (Kennzeichnung), und die Liste folgt. Für jedes IFC-Modell, gezeichnet oder nicht, summiert [Mengen summieren, Elemente auflisten und Räume in Listen führen](topic:quantity-totals) jede beliebige Eigenschaft.

## Bemaßungen

Der Grundriss zeigt die Länge jeder gezeichneten Wand entlang ihrer Außenfläche (eine Innenwand: entlang einer Fläche) und, bei einer Wand mit Türen oder Fenstern, eine Kette von den Ecken zu jeder Öffnung. {{ui:Bemaßung}} in der Modelleiste blendet sie aus und wieder ein.

## Den Grundriss als PDF speichern

1. Zeigen Sie das gewünschte Geschoss und stellen Sie die Einheiten im Bereich {{ui:Geschosse}} ein.
2. Klicken Sie in der Modelleiste auf {{ui:Drucken}}.
3. BimCraft speichert „<Datei> — <Geschoss>.pdf“: den Grundriss in Schwarzweiß im größten Standardmaßstab, der auf die Seite passt (1/4" = 1'-0", 1/8" = 1'-0" … auf Letter in Fuß und Zoll; 1:50, 1:100 … auf A4 in Millimetern), mit ausgefüllten Wänden, Türen, Fenstern, Raumnamen und Flächen, Bemaßungen und einem Titelstreifen mit dem Geschoss, der Datei, der Schnitthöhe, dem Datum und dem Maßstab.

Das PDF wird aus Linien und Text gezeichnet, bleibt daher bei jeder Zoomstufe scharf, und sein Text kann durchsucht werden.

## Gut zu wissen

- Die Listen führen auf, was die Zeichenwerkzeuge erstellt haben. Türen und Fenster aus einem anderen Programm erscheinen stattdessen unter Mengensummen.
- Um den Auftrag zu bepreisen, übergeben Sie die Mengen an TakeoffCraft: siehe [Mengen an TakeoffCraft](topic:takeoff). Der CSV-Download bleibt für eine Tabellenkalkulation.
