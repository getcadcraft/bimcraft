---
title: Räume, Decken, Deckenverkleidungen und Dächer
summary: Räume entstehen, sobald Wände sie schließen; geben Sie einem Raum oder dem ganzen Gebäude einen Boden und eine Decke und setzen Sie ein Walm- oder Satteldach auf die Wände. Sie folgen alle, wenn sich die Wände bewegen.
keywords: Raum, Räume, Bereich, Fläche, Umfang, Boden, Decke, Rohdecke, Fußboden, Deckenverkleidung, Dach, Walmdach, Satteldach, Neigung, Überstand, Traufe, First, Kehle, 6/12
from: 20a6a03e
---

## Was Sie tun

Vollenden Sie die Hülle des Gebäudes. Räume entstehen von selbst aus den Wänden; Böden, Decken und das Dach brauchen jeweils einen Klick. Weil sie aus den Wänden gefunden werden, folgen sie, wenn sich die Wände bewegen.

## Räume

Jeder Bereich, der von gezeichneten Wänden umschlossen ist, ist ein Raum. Er erscheint, sobald die letzte Wand ihn schließt, mit einer Nummer (101, 102 … im ersten Geschoss, 201 … im nächsten) und einem Namen (**Raum 1**, **Raum 2** …), und seine Fläche wird in der Mitte im Grundriss angezeigt.

- Mit eingeschaltetem {{ui:Wählen}} klicken Sie innerhalb eines Raums, um ihn zu wählen. Ändern Sie in den **Eigenschaften** seinen **Namen** (zum Beispiel `Küche`) und seine **Nummer**; seine Fläche und sein Umfang werden angezeigt.
- Löschen Sie eine Wand zwischen zwei Räumen, und sie werden einer; zeichnen Sie eine Wand quer durch einen Raum, und er wird zwei. Ein Raum behält seinen Namen und seine Nummer, während sich die Wände um ihn bewegen.
- Ein Raum kann nicht für sich allein gelöscht werden: Er ist der Bereich, den die Wände bilden.

Flächen werden innerhalb der Wandflächen gemessen. Räume werden als IFC-Räume mit ihrer Bodenfläche, ihrem Umfang, ihrer Höhe und ihrem Volumen gespeichert, sodass die Listen sie lesen (siehe [Mengen summieren, Elemente auflisten und Räume in Listen führen](topic:quantity-totals)).

## Böden

1. Klicken Sie auf {{ui:Decke}}. (Ihr erstes Feld hat auch **Erhöhter oder abgesenkter Bereich**, für eine Plattform oder einen abgesenkten Teil eines Bodens, den Sie haben: siehe [Böden in beliebiger Form, erhöhte und abgesenkte Bereiche, Öffnungen und Rampen](topic:floors-by-outline-and-ramps).)
2. Wählen Sie **Dieser Raum** oder **Das ganze Gebäude**, die **Art** (Holzboden oder Betondecke) und ihre Dicke.
3. Zeigen Sie innerhalb eines Raums (oder irgendwo im Gebäude). Was der Boden abdecken würde, wird mit seiner Fläche hervorgehoben.
4. Klicken Sie. Die Oberseite des Bodens ist der Fußboden des Geschosses; er geht um seine Dicke nach unten. Ein Boden für das ganze Gebäude reicht bis zu den Außenflächen der Wände.

## Decken

1. Klicken Sie auf {{ui:Deckenverkleidung}}.
2. Wählen Sie **Dieser Raum** oder **Das ganze Gebäude** und ihre **Höhe** über dem Boden.
3. Zeigen Sie innerhalb und klicken Sie.
4. Um sie von unten zu sehen, mit ihrem Raster und den Leuchten darauf, schalten Sie den Grundriss auf seinen Deckenplan um: siehe [Ansichten, Ansichtsbereiche und Ihre eigenen Blätter](topic:views-and-sheets).

### Eine Decke nach Umriss und eine Decke in jedem Raum

- **Nach Umriss.** Wählen Sie im ersten Feld des Werkzeugs Decke **Nach Umriss** (oder öffnen Sie das Menü der weiteren Werkzeuge und wählen Sie **Decke nach Umriss**). Klicken Sie die Ecken der Decke im Grundriss an, wo immer Sie möchten (ein Teil eines Raums, ein Dachboden, ein Technikraum über einem Flur); klicken Sie die erste Ecke erneut, doppelklicken Sie oder drücken Sie {{key:Enter}}, um abzuschließen; {{key:Backspace}} nimmt die letzte Ecke zurück und {{key:Esc}} beginnt von vorn. Die Höhe ist das Feld **Höhe**: wie weit die Unterseite der Decke über dem Boden des Geschosses liegt. Eine Decke nach Umriss ist eine IfcCovering CEILING wie jede andere: Wählen Sie sie und ändern Sie ihre Höhe, Dicke oder ihr Raster in den **Eigenschaften**, oder wählen Sie **Umriss neu zeichnen**. Ein Raum darunter ist so hoch wie die Decke.
- **Räume füllen.** Die Schaltfläche **Räume füllen** des Werkzeugs Decke setzt eine Decke auf der **Höhe** in jeden Raum des Geschosses, der noch keine hat, in einem Schritt (ein Rückgängig nimmt sie alle weg). Ein Raum, der schon eine Decke hat, behält sie, und das wird gesagt, wenn jeder Raum schon eine hat.
- Eine Decke nach Umriss bleibt dort, wo Sie sie gezeichnet haben, wenn sich die Wände bewegen; eine Decke nach Raum oder nach Gebäude folgt den Wänden.

### Der Deckenplan und ein Deckenraster

Die Deckenarbeit hat ihre eigene Ansicht. Wählen Sie in der Gruppe Ansicht in der zweiten Liste **Deckenplan**: Das Grundrissfenster zeigt das Geschoss von unten, und eine Gruppe **Decke** mit Werkzeugen erscheint in der Werkzeugleiste: **Decke**, **Decke nach Umriss**, **Räume füllen** und **Deckenraster**. Wechseln Sie zurück auf **Grundriss**, und die Gruppe verschwindet; die Werkzeuge des Grundrisses sind wie zuvor.

Um eine abgehängte Decke (Unterdecke) mit Platten einzuziehen:

1. Setzen Sie eine Decke in den Raum: **Räume füllen** oder **Decke nach Umriss**.
2. Wählen Sie **Deckenraster**. Wählen Sie in seiner Zeile die Plattengröße: 600 × 600, 600 × 1200, 2' × 2', 2' × 4' oder **Benutzerdefinierte Größe** und geben Sie die **Plattenbreite** und **Plattenlänge** ein. Geben Sie einen **Rasterwinkel** in Grad ein, wenn das Raster schräg laufen soll.
3. Klicken Sie im Deckenplan auf die Decke, an der Stelle, wo eine Plattenecke liegen soll. Das Raster beginnt dort, und die Platten erscheinen sofort. Platten, die der Rand der Decke schneidet, sind mit einer dünnen diagonalen Linie markiert, damit Sie sehen, welche geschnitten sind. Jeder Klick ist ein Rückgängig-Schritt; klicken Sie erneut, um den Anfang des Rasters zu verschieben.

Dieselben Platten werden auf den Deckenplan-Blättern gezeichnet. Eine Decke behält ihr Raster in der Datei (als einfache Eigenschaften der Decke), sodass es noch da ist, wenn Sie das Projekt wieder öffnen. Wählen Sie die Decke, um ihr Raster in den **Eigenschaften** zu sehen, zu ändern oder zu löschen: **Muster**, die benutzerdefinierte Größe, **Rasterwinkel**, **Rasterursprung** (mit **Raster zentrieren**, um einen gewählten Anfang zu löschen) und **Platten**, die Anzahl ganzer und geschnittener Platten. Leuchten werden aus der Bibliothek mit **Montage: Decke** platziert und erscheinen im Deckenplan.

### Spanndecken

Eine Spanndecke ist eine Folie aus verschweißten Bahnen, die auf einem Profil um die Wände gespannt wird. Wählen Sie eine Decke und stellen Sie in den **Eigenschaften** den **Deckentyp** auf **Spanndecke**. Eine Spanndecke hat kein Plattenraster; ihre Einstellungen sind **Folienbreite** (zunächst 3,20 m), **Schrumpfzugabe** (7 %), **Profilstablänge** (2,50 m), **Absenkung unter der Konstruktion** (50 mm) und **Bahnen verlaufen**. Wählen Sie **Glatt oder Plattenraster**, und sie wird wieder eine gewöhnliche Decke.

Was die Eigenschaften und die Liste **Spanndecken** zeigen:

- **Folienbahnen und Nähte.** Die Bahnen werden in Streifen von der Folienbreite entlang der eigenen Achsen der Decke gelegt (der **Rasterwinkel** dreht sie). **Bahnen verlaufen: Wenigste Bahnen** wählt die Richtung, die weniger Bahnen braucht; brauchen beide gleich viele, die mit den kürzeren verschweißten Nähten. Oder wählen Sie **Entlang x** oder **Entlang y** selbst. Ein Raum, der schmaler ist als die Folie, hat eine Bahn und keine Naht. Beispiel: 5,00 × 4,00 m mit 3,20 m Folie sind in beiden Fällen 2 Bahnen; entlang y ist die Naht 4,00 m, entlang x 5,00 m, also verläuft Wenigste Bahnen entlang y mit einer Naht von 4,00 m.
- **Folie zu bestellen.** Die umschließenden Rechtecke der Bahnen (Breite × Länge) addiert, **abzüglich** des Schrumpfprozents: Die Folie wird kleiner geschnitten als die Decke und beim Spannen eingepasst. Der Raum 5,00 × 4,00 m: 20,00 m² Bahnen × (1 − 7 %) = 18,60 m².
- **Wandprofil.** Die Länge um den Umriss und um jede Stütze oder andere Öffnung sowie die Stäbe: diese Länge geteilt durch die Stablänge, aufgerundet (18,00 m mit 2,50 m Stäben sind 8 Stäbe).
- **Ecken.** Innenecken sind Ecken, an denen der Raum nach innen abbiegt, wie jede Ecke eines Rechtecks (4); Außenecken biegen die andere Richtung, wie die innere Ecke eines L-förmigen Raums (ein Rechteck: 4 und 0; ein L: 5 und 1). Eine Stütze im Raum fügt 4 Außenecken hinzu. Punkte in einer geraden Wand fügen keine hinzu.
- **Plattformen.** Eine für jedes an der Decke befestigte Gerät innerhalb der Decke und außerhalb jeder Stütze: jede Leuchte, die mit dem Werkzeug Elektro gemacht wurde (Leuchtkörper, Downlights, Linien-, Notbeleuchtungs- und Ausgangsleuchten) und die anderen Geräte, die es an eine Decke setzt (Bewegungsmelder, Rauch- und Wärmemelder, Verteildosen). Wird eines aus dem Raum herausbewegt, sinkt die Anzahl. Lüftungsauslässe und Armaturen aus anderen Programmen werden nicht gezählt.
- **Fertige Höhe.** Die **Höhe** der Decke über dem Boden.

Im Deckenplan werden die verschweißten Nähte als gestrichelte Linien dort gezeichnet, wo das Plattenraster wäre; ändern Sie **Bahnen verlaufen**, und sie drehen sich. Die Einstellungen werden in der Datei als einfache Eigenschaften der Decke gehalten. Nicht abgedeckt: Decken auf zwei Geschossen, gekrümmte Profile und bedruckte Folie; Räume mit gekrümmten Wänden werden nicht geprüft.

## Ein Dach

1. Klicken Sie auf dem Geschoss, dessen Wände das Dach tragen, auf {{ui:Dach}}.
2. Geben Sie die **Neigung** als Steigung über 12 (`6/12`) oder in Grad (`30`) ein und den **Überstand**.
3. Wählen Sie die **Enden**: **Walmdach** (jede Seite neigt sich), **Giebel an den kurzen Seiten** oder **Giebel an den langen Seiten** (ein Gebäude mit vier Seiten), oder **Pultdach**.
4. Zeigen Sie innerhalb des Gebäudes: Die Traufe und der First erscheinen im Grundriss. Klicken Sie.

Das Dach sitzt auf den Wänden, auf dem Geschoss über ihnen, und seine Unterseite trifft die Außenfläche der Wände. Giebelenden werden mit einer Giebelwand gefüllt, so dick wie die Wand darunter. Ein L-, T- oder U-förmiges Gebäude erhält ein Walmdach, dessen Flügel sich in Kehlen treffen.

## Ein Boden aus Balken

Ein Boden muss keine massive Platte sein. Setzen Sie in den **Eigenschaften** (oder in der Zeile des Werkzeugs Boden) die **Konstruktion** auf **Gerahmt: Balken**: Der Boden ist dann eine Beplankung auf Balken. Seine Dicke ist die Beplankung und die Balken zusammen, sodass jeder Schnitt, jede Liste und jede Raumhöhe, die die Dicke des Bodens liest, richtig bleibt.

- **Balkenhöhe**, **Balkenabstand** (Mitte zu Mitte), **Balken verlaufen bei** (die Richtung in Grad von der x-Achse; die Anfangsrichtung verläuft quer über die kürzere Seite), **Beplankung** und **Balkenbreite**.
- Die Ausgangswerte (Abstand 16 Zoll oder 400 mm, Balkenbreite 1,5 Zoll oder 38 mm, 3/4 Zoll Beplankung, eine Höhe, die den Boden 10 Zoll dick macht) sind unsere, **nicht aus einer Norm**: Geben Sie in jedem Feld Ihre eigenen ein. Hier wird weder eine Spannweite noch eine Festigkeit geprüft.
- **Balken in 3D** zeichnet jeden Balken als eigenen Körper; ohne das ist die Balkenzone ein einziger Block unter der Beplankung, sodass ein Schnitt noch zwei Schichten zeigt.
- Die Eigenschaften zählen die Balken und ihre Gesamtlänge, und die Datei führt sie in den Mengen des Bodens (`CadCraft_FloorFrameQuantities`: Anzahl der Balken, Balkenlänge, Beplankungsfläche, Balkenvolumen). Eine im Boden ausgeschnittene Öffnung schneidet die Balken quer durch. Die Böden der Kuppelgeneratoren verwenden dieselbe Konstruktion.
- **Betonplatte** macht den Boden wieder zu einem massiven Körper.

Eine Revisionsöffnung kann in eine Decke oder einen Boden geschnitten werden: siehe [Revisionsöffnungen in Decken und Böden](topic:access-hatches).

## Balken-Stein-Decken

Ein Erdgeschossboden kann aus Fertigteilbalken mit Füllsteinen dazwischen und einer darübergegossenen Ausgleichsschicht gebaut werden. Setzen Sie in den **Eigenschaften** die **Konstruktion** auf **Balken und Stein**. Der Boden bleibt eine Platte: Seine Dicke ist die Ausgleichsschicht plus das Tiefere von Balken und Stein, sodass jeder Schnitt, jede Liste und jede Raumhöhe, die ihn liest, richtig bleibt.

**Das zählt und zeichnet. Es prüft nicht Spannweite, Last oder Durchbiegung: Das machen die Tabellen des Balkenherstellers.** Jeder Ausgangswert ist unserer, **nicht von einem Hersteller oder aus einer Norm**: Balken 125 breit und 150 tief, 100 Auflager an jedem Ende, Stein 440 über die Lücke, 215 entlang des Balkens und 100 tief, Ausgleichsschicht 50, kleinster Streifen für geschnittene Steine 50, Bestelllängen in Schritten von 50 (alles in mm; gerundete Zollangaben in Fuß und Zoll). Geben Sie über jeden Ihren eigenen ein.

- **Was verlegt wird.** Die Balken verlaufen so, wie **Balken verlaufen bei** sagt (Grad von der x-Achse; die Anfangsrichtung liegt quer zur kürzeren Seite, sodass die Balken die kurze Strecke überspannen). Sie liegen in Achsabständen von einer Balkenbreite plus einer Steinlänge. **Mitte des ersten Balkens vom Rand** (der Ausgangswert ist eine halbe Balkenbreite) wird von der unteren Kante des Umrissrahmens gemessen, quer zu den Balken; bei 90 Grad ist diese Kante die mit dem größeren x. Jeder Balken wird am Umriss und dort geschnitten, wo seine Mittellinie eine Öffnung trifft, sodass ein Treppenloch über drei Balken sie in zwei schneidet.
- **Was gezählt wird.** Balken nach der Länge zur Bestellung: die beschnittene Länge plus das Auflager an beiden Enden, aufgerundet auf den Schritt. Steine in jedem Feld zwischen zwei benachbarten Balken: die Länge des Feldes geteilt durch die Steinbreite; die ganzen Steine und ein geschnittener Stein für den Rest. Der Streifen zwischen dem letzten Balken und dem Rand: eine lichte Breite vom kleinsten Streifen oder mehr (und weniger als ein Stein) sind geschnittene Steine, alle als geschnitten gezählt; ein schmalerer wird mit Ausgleichsschicht auf die volle Tiefe gefüllt. **Ausgleichsschicht** ist die Bodenfläche mal die Dicke der Ausgleichsschicht plus diese gefüllten Streifen. Das **Gewicht** je Quadratmeter ist eine obere Angabe: Ein Balken wird mit seiner vollen Breite mal seiner Tiefe gerechnet, ein geschnittener Stein als ganzer.
- **5,00 mal 4,00 m, Ausgangswerte.** Die Balken verlaufen die 4,00-m-Richtung: 9 Balken, jeder mit 4,20 m bestellt (4000 + 2 x 100); 8 Felder mit 18 ganzen und 1 geschnittenen Stein, und der 355-mm-Streifen am Rand als 19 geschnittene: 144 ganze, 27 geschnittene; Ausgleichsschicht 1,000 m3. Drehen Sie die Richtung auf 0, und die Balken verlaufen die 5,00-m-Richtung: 7 Balken, bestellt mit 5,20 m.
- **Balken in 3D** zeichnet jeden Balken als eigenen Körper; ohne das ist die Balken-Stein-Zone ein einziger Block unter der Ausgleichsschicht.
- **Katalog.** **Katalog laden…** liest eine CSV-Datei: eine erste Zeile mit den Spaltennamen `name`, `beamWidth`, `beamDepth`, `blockLength`, `blockWidth`, `blockDepth` und, wenn Sie möchten, `maxSpan` (in beliebiger Reihenfolge, beliebige Großschreibung, `,` oder `;` dazwischen, Größen in mm, höchstens 500 Zeilen). Zum Beispiel:

```
name,beamWidth,beamDepth,blockLength,blockWidth,blockDepth,maxSpan
A,100,150,440,215,100,4500
B,125,175,440,215,140,3500
C,150,200,500,215,140,6000
```

  Eine Zeile, die nicht gelesen werden kann, wird ausgelassen, und ihre Zeilennummer wird angezeigt; die guten Zeilen werden geladen. Wählen Sie eine Zeile, und die Einstellungen ändern sich, und die Zählungen folgen. Hat eine Zeile ein `maxSpan`, sagen die Eigenschaften, wie viele Balken länger sind; sonst wird nichts geprüft. Die Zeilen werden nur in diesem Browser gehalten, nicht im Projekt: Der Boden behält die Einstellungen, die Sie gewählt haben, nicht die Liste.
- Die Eigenschaften zeigen die Balken nach Länge zur Bestellung, die Steine ganz und geschnitten, die Ausgleichsschicht in m3 und das Gewicht. Die Datei führt sie im Eigenschaftssatz und in den Mengen des Bodens (`CadCraft_FloorFrame`, `CadCraft_FloorFrameQuantities`). Die Liste **Balken-Stein-Decken** führt sie für jedes Geschoss auf, mit einer zweiten Tabelle der Balken nach Länge über das ganze Projekt.
- Eine ältere Version des Programms öffnet eine solche Datei und zeigt den Boden als gewöhnliche Platte.
- Nicht umgesetzt: doppelte Balken unter Wänden, das Beschneiden von Balken um große Öffnungen, gedämmte Steine als eigene Schicht.

## Sie ändern

Wählen Sie einen Boden, eine Decke oder ein Dach (in der 3D-Ansicht, im Modellbaum oder ein Dach durch Klick innerhalb seines Umrisses auf dem Geschoss darüber) und ändern Sie es in den **Eigenschaften**: die Art, Dicke und wie weit seine Oberseite über dem Geschoss liegt, beim Boden; die Höhe, Dicke und das **Muster** (das Raster, das ein Deckenplan darauf zeichnet: keines, 600 × 600, 600 × 1200, 2' × 2', 2' × 4' oder eine benutzerdefinierte Größe, mit ihrem Winkel, ihrem Anfangspunkt und einer Plattenanzahl), bei der Decke; die Neigung, den Überstand, die Enden und die Dicke, beim Dach. Jede Änderung ist ein Rückgängig-Schritt.

## Einem Boden, einer Decke oder einem Dach einen Typ mit Schichten geben

Ein Boden, eine Decke und ein Dach können einen **Typ** erhalten, wie eine Wand: einen benannten Aufbau aus Schichten, jede mit ihrem Material und ihrer wirklichen Dicke.

- **Beim Platzieren.** Die Werkzeuge Boden, Decke, Dach und Boden zeichnen haben in ihrer Zeile eine Liste **Typ**. **Kein Typ** platziert es wie bisher mit seiner eigenen Dicke. Ein Typ platziert es so dick, wie die Schichten des Typs zusammen sind.
- **Später.** Wählen Sie den Boden, die Decke oder das Dach und wählen Sie **Typ** in den Eigenschaften. Das Element bleibt dasselbe Element: Sein Platz, sein Raum und seine Daten bleiben, und nichts wird neu gezeichnet. Nur sein Typ, seine Dicke und sein Material ändern sich. So wird ein Element aus der Skizzenphase ein ausgearbeitetes: Tauschen Sie seinen allgemeinen Typ gegen einen echten.
- **Typ bearbeiten…** öffnet den Typeditor für diesen Typ: die Schichten von **oben** nach unten, den Kern, die Funktion jeder Schicht und die LOD-Kennzeichnung des Typs. Speichern ändert jedes Element des Typs in einem Schritt, und ein Rückgängig nimmt es zurück. Ändern Sie einen Starttyp, wird eine Kopie als Ihr eigener Typ gespeichert.
- Solange ein Element einen Typ hat, gehört seine **Dicke** dem Typ und kann nicht eingegeben werden. Wählen Sie einen anderen Typ oder **Kein Typ**, um sie zu ändern.

Die Starttypen sind je ein **allgemeiner** Typ (eine Schicht des allgemeinen Materials, mit LOD 200 gekennzeichnet) und zwei geschichtete (mit LOD 300 gekennzeichnet): ein Holzbalkenboden und ein Betonboden mit Estrich; ein Holzdach und ein Beton-Flachdach; eine Gipskartondecke und eine abgehängte Fliesendecke. Es sind Ausgangswerte, keine geprüften Konstruktionen: Prüfen Sie die Schichten, bevor Sie sich darauf verlassen.

Die Liste **Schichten: Fläche und Volumen** führt jede Schicht jedes Typs in Gebrauch auf; siehe [Listen, Bemaßungen und PDF](topic:plan-schedules-and-pdf). Boden-, Dach- und Deckentypen wandern zwischen Projekten in einem Typpaket oder als Bibliothekselement; siehe [Typpakete](topic:type-packs).

## Gut zu wissen

- Das Verschieben, Hinzufügen oder Löschen von Wänden macht die Räume, Böden, Decken und das Dach darüber neu.
- Ein Dach passt zu jedem Umriss. Um jeder Wand eine eigene Neigung, einen eigenen Giebel- oder Pultabschluss, eine erhöhte Schwelle, eine Stirnbrett und eine Untersicht zu geben oder eine einzelne Dachfläche zu zeichnen, siehe [Dächer: eine Neigung für jede Wand, Giebel, Pultdächer und Dachflächen](topic:roofs).
- {{key:Delete}} löscht einen gewählten Boden, eine Decke oder ein Dach.
