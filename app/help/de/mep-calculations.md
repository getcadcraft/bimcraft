---
title: Rohre und Kanäle bemessen, Kabelfüllung und Beleuchtung prüfen
summary: Zuleitungsrohre und Kanalquerschnitte mit Druckverlust prüfen, Kabel durch Kabelrinnen und Leerrohre führen und ihre Füllung sehen, sowie die Beleuchtungsstärke in Räumen aus IES- oder EULUMDAT-Dateien berechnen. Vorgaben sind gekennzeichnet; geben Sie die Werte der gültigen Norm ein.
keywords: Bemessung, Rohrbemessung, Kanalbemessung, Druckverlust, Armaturenwerte, Bedarf, Hunter, Hazen-Williams, Geschwindigkeit, Reibung, gleiche Reibung, Ventilatordruck, Klappe, kritischer Pfad, Kabelrinne, Leerrohr, Füllung, Kabelliste, IES, LDT, EULUMDAT, Photometrie, Beleuchtungsstärke, lux, Gleichmäßigkeit, Beleuchtungsberechnung, Leistungsdichte, MEP, Berechnungen, Probleme
from: e0caeb28
---

## Was Sie tun

Zeichnen Sie Rohre, Kanäle, Kabelrinnen und Leerrohre wie gewohnt, dann öffnen Sie den Bereich **Berechnungen**. Jeder Reiter liest das Modell, zeigt eine Tabelle und listet auf, was nicht stimmt, als Probleme im Panel ⚠. Wenn eine Größe ein Problem beheben würde, ändert **Größen übernehmen** die Leitungen in einem Rückgängig-Schritt.

Dies sind Entwurfshilfen. Jede Vorgabe ist auf dem Bildschirm gekennzeichnet, und keine davon ist eine Normtabelle: Geben Sie die Zahlen aus der Norm ein, nach der Sie planen, und lassen Sie das Ergebnis von dem Ingenieur prüfen, der dafür einsteht.

## Rohre

1. Wählen Sie den Schlüssel des **Systems** (Kaltwasser ist `cw`, Warmwasser `hw`).
2. Legen Sie die höchste Geschwindigkeit fest und, wenn Sie den Druck prüfen lassen wollen, den Druck an der Quelle und den mindestens nötigen Druck einer Armatur.
3. Wählen Sie die **Bedarfskurve** (Armaturenwerte zu Durchfluss):
   - **Hunter 1940, Kurve 1 (Spülventile)**: Die eigenen veröffentlichten Werte von Roy B. Hunter aus dem Bericht BMS65 des National Bureau of Standards der USA (1940, Tabelle 9), der gemeinfrei ist. Wo Spülkästen überwiegen, gibt er etwas mehr als seine Spülkastenkurve: auf der sicheren Seite.
   - **Die Tabelle Ihrer Vorschrift**: Geben Sie die Bedarfstabelle der gültigen Installationsvorschrift ein oder fügen Sie sie ein, jeweils eine Zeile Armaturenwerte und Durchfluss (zum Beispiel `10, 14.6`), in US-Gallonen pro Minute oder Litern pro Sekunde. Die eigenen Tabellen der Vorschriftenbücher sind nicht eingebaut, weil ihre Verlage das Kopieren nicht erlauben.
   - **Beispielkurve**: Eine erfundene Kurve zum Ausprobieren des Werkzeugs. Bemessen Sie damit keine echten Rohre.
4. Klicken Sie auf {{ui:Prüfen}}.

Jedes Rohr trägt den Bedarf der Armaturenwerte darunter, gelesen aus der gewählten Kurve; das Ergebnis nennt die verwendete Kurve. Die Reibung ist Hazen-Williams, Formstücke sind Verlustbeiwerte, und ein Steigrohr kostet 9,8 kPa je Meter. Die Werte einer Armatur kommen aus ihrer Art oder aus der Zahl, die Sie mit dem Assistentenwerkzeug `loads_set` setzen.

## Kanäle

Legen Sie das System fest, die Reibungsrate (gleiche Reibung) oder eine Geschwindigkeit und jeden Verlust eines Registers, Filters oder Schalldämpfers. Endgeräte beziehen ihren Luftstrom vom Auslass oder Gitter: eingegeben in {{ui:Kanäle führen}} (er wird an jedem Endgerät gehalten) oder gesetzt mit `loads_set`. In einem Zuluftsystem beginnt die Luft am Auslass des Ventilators oder Lüftungsgeräts; in einem **Abluft-, Fortluft- oder Außenluftsystem** läuft sie andersherum, sodass die Prüfung am Einlass des Ventilators oder Lüftungsgeräts beginnt und die Gitter die Endgeräte sind. Es findet diesen Anschluss selbst und sagt, welchen es verwendet hat. Hinweise unter dem Ergebnis sagen in Worten, was es raten oder auslassen musste, etwa ein Gitter ohne Luftstrom. Die Tabelle zeigt Geschwindigkeit und Reibung je Stück, den **Ventilatordruck** am kritischen Pfad und den Druck, den die Klappe jedes anderen Endgeräts aufnehmen muss. Formstück-Verluste verwenden gerundete Standardbeiwerte, keine Formstückdatenbank.

## Kabelrinnen und Leerrohre

Zeichnen Sie sie mit dem Werkzeug Kanal: Die Systeme **Kabelrinne** und **Leerrohr** werden als Kabelträger gespeichert, sodass andere Programme sie als Rinnen und Rohre lesen. Fügen Sie im Reiter Kabel die Kabelliste ein (Kennzeichnung, Außendurchmesser in mm, Anzahl, von, nach). `von` und `nach` sind die Kennzeichnung eines Geräts oder ein Punkt `x,y,z` in Millimetern. Kabel folgen dem kürzesten durchgehenden Weg durch die Rinnen und Leerrohre; jede Leitung zeigt ihre Füllung gegen die Grenzwerte, die Sie eingeben, und die Liste speichert sich als CSV mit einer Länge, die einen Reserveanteil in Prozent und die Enden einschließt.

## Beleuchtung

Geben Sie jeder Leuchte ihre IES-Datei (LM-63) oder EULUMDAT-Datei mit dem Assistentenwerkzeug `photometry_set`. Geben Sie die Zielwerte, den Rasterabstand und die Höhe der Arbeitsfläche ein. Das Ergebnis ist nur die **direkte** Beleuchtungsstärke: keine Zwischenreflexion und keine Schatten; es ist daher eine untere Grenze in einem Raum.

## Feuerlöschsprinkler

Die **Feuerlöschsprinkler** haben ein eigenes Add-on mit einem eigenen Reiter; siehe dessen Hilfe.
