---
title: Fehlerbehebung
summary: Meldungen, die BimCraft zeigt, ihre Ursachen und was zu tun ist, beim Öffnen von Dateien, Ordnern, 3D-Modellen, Zeichnungen und Bearbeitungen.
keywords: Problem, Fehler, funktioniert nicht, kann nicht öffnen, fehlgeschlagen, unvollständig, beschädigt, langsam, Absturz, leer, fehlend, Meldung, Hilfe
from: 5d2de915
---

Meldungen erscheinen in der Statuszeile unten im Arbeitsbereich, rot, wenn etwas fehlgeschlagen ist. Suchen Sie die Meldung unten.

## Dateien öffnen

**„*name* ist keine IFC-, RVT-, RFA-, DWG- oder DXF-Datei.“**
BimCraft hat die Datei nicht erkannt. Prüfen Sie die Dateiendung und dass die Datei nicht leer ist. PDF-, Bild- und Bürodateien lassen sich nicht öffnen.

**„.ifczip wird noch nicht unterstützt. Speichern oder exportieren Sie das Modell als reine .ifc-Datei.“** (auch für `.ifcxml`)
Entpacken Sie die `.ifczip` (sie ist ein gewöhnliches ZIP mit einer `.ifc` darin) oder exportieren Sie reines IFC.

**„… ist eine Projektdatei, die BimCraft noch nicht liest.“**
Eine `.pln`-, `.pla`-, `.tpl`- oder `.bpn`-Datei. Exportieren Sie IFC oder DWG daraus und öffnen Sie das: siehe [.pln- und .pla-Projektdateien öffnen](topic:pln-project-files).

**„Diese IFC-Datei konnte nicht gelesen werden.“**
Die IFC-Datei ist beschädigt oder keine echte IFC-Datei. Öffnen Sie sie in einem Texteditor: Eine echte IFC-Datei beginnt mit `ISO-10303-21;`. Exportieren Sie sie erneut.

**„Diese Datei ist unvollständig: Sie hat … MB, aber ihr eigenes Verzeichnis zeigt auf Daten, die mindestens … MB tief liegen. …“**
Die Projekt- oder Familiendatei wurde beim Kopieren, Hochladen oder Synchronisieren abgeschnitten. Eine Datei im Cloud-Laufwerk, die „nur online“ ist, sieht genauso aus. Eine Datei, die allein geöffnet wird, öffnet trotzdem, mit dieser Meldung oben auf der Karte und „Es wird angezeigt, was wiederhergestellt werden konnte; kopieren Sie das Original erneut für das vollständige Modell.“: Die Karte zeigt nur die Teile, deren jedes Byte in der Datei steht, und listet den Rest unter **Nicht in der Datei**. Machen Sie die Datei in Ihrem Cloud-Laufwerk offline verfügbar oder kopieren Sie das Original erneut und öffnen Sie es neu. In einem Ordner zeigt BimCraft stattdessen die neueste vollständige Sicherung.

**„… Das eigene Inhaltsverzeichnis der Datei liegt ebenfalls im fehlenden Teil, daher kann nichts darin geöffnet werden.“**
Die Datei wurde so früh abgeschnitten, dass nicht einmal ihr Inhaltsverzeichnis vorhanden ist. Aus dieser Kopie lässt sich nichts wiederherstellen. Kopieren Sie das Original erneut und öffnen Sie es.

**„Diese zusammengesetzte Datei hat keinen BasicFileInfo-Datenstrom, daher ist sie keine Revit-Datei.“**
Die Datei ist eine zusammengesetzte Datei einer anderen Art (alte Bürodokumente verwenden denselben Container). Prüfen Sie, ob Sie die richtige Datei gewählt haben.

**„Noch am letzten …“**
BimCraft arbeitet noch an der vorherigen Datei oder dem vorherigen Ordner. Warten Sie, bis die Statuszeile fertig ist, und versuchen Sie es dann erneut.

**Die Dateiauswahl blendet meine Datei aus.**
Die Auswahl bietet nur `.ifc`, `.rvt`, `.rfa`, `.rte`, `.rft`, `.dwg` und `.dxf` an. Ziehen Sie andere Dateien stattdessen auf die Seite, und BimCraft sagt Ihnen, ob es sie lesen kann.

## Ordner öffnen

**„Dieser Ordner hat mehr als 20.000 Dateien. Wählen Sie einen kleineren Ordner, etwa ein einzelnes Projekt.“**
Sie haben einen zu hoch liegenden Ordner gewählt, etwa ein ganzes Laufwerk. Wählen Sie einen Projektordner.

**„Der Browser hat keinen Zugriff auf *name* gewährt. Wählen Sie ihn erneut mit Ordner öffnen.“**
Sie haben auf {{ui:Erneut öffnen}} bei einem zuletzt verwendeten Ordner geklickt, und die Berechtigung des Browsers wurde verweigert oder ist abgelaufen. Wählen Sie den Ordner erneut oder ziehen Sie ihn hinein.

**Der Browser sagt, er werde Dateien „hochladen“.**
Das ist die eigene Formulierung des Browsers für die Übergabe von Dateien an eine Seite. BimCraft sendet sie nirgendwohin. Ziehen Sie den Ordner hinein, um die Frage zu vermeiden.

**Auf einem Telefon oder Tablet geschieht nichts.**
Viele mobile Browser können keine Ordner wählen. Öffnen Sie einzelne Dateien oder verwenden Sie einen Computer.

## BimCraft startet nicht vollständig

**Eine Karte sagt „BimCraft konnte den Start nicht abschließen. Eine benötigte Datei wurde nicht geladen“.**
Ein Teil der App ist nicht im Browser angekommen, also kann sie nicht laufen. Die Karte nennt die Datei. Die übliche Ursache ist ein Werbe- oder Trackerblocker (eine Browsererweiterung wie uBlock Origin oder AdGuard, oder die eigene Sperre des Browsers): Er kann eine Datei wegen ihres Namens anhalten. Erlauben Sie getcadcraft.com im Blocker oder öffnen Sie BimCraft in einem Fenster ohne Erweiterungen und drücken Sie dann {{ui:Neu laden}}. Hält es weiter an, ist die Verbindung beim Laden der App vielleicht abgebrochen: Laden Sie einmal mehr neu.

## Die IFC-Engine lädt beim ersten Mal

**Die Statuszeile bleibt bei „IFC-Engine wird gestartet…“ oder zeigt einen Fehler wie „Failed to fetch“.**
Die IFC-Engine konnte nicht heruntergeladen werden. Sie sind vielleicht offline, oder eine Firewall oder ein Inhaltsfilter blockiert sie.

:::offline
Sie sind offline. Wenn die Schaltfläche in der Anwendungsleiste nicht {{ui:Offline bereit}} sagt, wurde die IFC-Engine in diesem Browser nie gespeichert. Verbinden Sie sich wieder, öffnen Sie die Datei erneut und klicken Sie dann auf {{ui:Für offline speichern}}, damit sie beim nächsten Mal offline funktioniert. Siehe [Online und offline](topic:online-offline).
:::

:::online
Laden Sie die Seite neu und versuchen Sie es erneut. Bitten Sie in einem Firmennetz Ihr IT-Team, die `.wasm`-Dateien der Seite zu erlauben.
:::

## Offline-Nutzung speichern

**Die Schaltfläche sagt {{ui:Speichern nicht möglich}}.**
Einige Dateien wurden nicht heruntergeladen, meist weil die Verbindung abbrach. Prüfen Sie Ihre Verbindung und klicken Sie erneut auf die Schaltfläche. Eine frühere Offline-Kopie bleibt erhalten, bis eine neue vollständig ist.

**Die Schaltfläche sagt {{ui:Offline nicht verfügbar}}.**
Dieses Fenster kann keine Offline-Kopie speichern, zum Beispiel ein privates Fenster oder ein verwalteter Arbeitsplatzrechner. Siehe [Arbeiten offline](common:offline).

**Die Schaltfläche bleibt eine Weile bei „*n* von *m* werden gespeichert“.**
Die Kopie von BimCraft ist etwa 11 MB groß, das meiste davon die IFC-Engine. Lassen Sie den Tab offen, bis er {{ui:Offline bereit}} sagt.

**BimCraft öffnete offline, sieht aber veraltet aus.**
Ihre gespeicherte Kopie stammt von einem früheren Besuch. Wenn Sie online sind, klicken Sie auf {{ui:Offline bereit}} und wählen Sie {{ui:Erneut speichern (neueste Version holen)}}.

## 3D-Ansicht

**Das Modell ist nicht dort, wo ich es erwartet habe, oder es ist winzig.**
Drücken Sie {{key:F}} oder klicken Sie auf {{ui:Einpassen}}. Einpassen erfasst immer alles im Modell, einschließlich der Geschosse, die Sie abgewählt haben, und einzelner Elemente weit weg vom Gebäude, sodass das Gebäude klein wirken kann. Zoomen Sie von dort aus hinein.

**Klicken wählt nichts aus.**
Halten Sie die Maus beim Klicken still: Eine kleine Bewegung dreht die Ansicht. Elemente auf abgewählten Geschossen lassen sich nicht wählen. Ist {{ui:Bereiche}} eingeschaltet, werden die durchsichtigen Bereiche vor dem gewählt, was in ihnen liegt.

**Die Schaltfläche {{ui:Kanten}} ist ausgegraut: „Kanten sind bei sehr großen Modellen aus“.**
Das Modell hat mehr als 1,5 Millionen Dreiecke. Kanten sind aus, um Speicher zu sparen.

**Der Tab wird langsam, weiß oder zeigt die Absturzseite des Browsers.**
Das Modell ist zu groß für den Speicher, den der Browser dem Tab gibt. Schließen Sie andere Tabs und laden Sie neu. Exportieren Sie eine kleinere IFC-Datei: ein Gebäude, eine Disziplin oder weniger Geschosse. Siehe [Browser, Geräte und Speicher](topic:platforms).

**Die 3D-Ansicht bleibt leer.**
WebGL ist vielleicht ausgeschaltet oder blockiert. Schalten Sie in den Einstellungen des Browsers die Hardwarebeschleunigung (oder Grafikbeschleunigung) ein und starten Sie den Browser neu.

## IFC bearbeiten

**„Bitte eine Zahl eingeben.“** Der Wert ist numerisch. Geben Sie eine reine Zahl ohne Einheiten ein, etwa `2,4`.

**„Bitte eine ganze Zahl eingeben.“** Der Wert ist eine Anzahl oder Ganzzahl. Entfernen Sie die Dezimalstellen.

**„Nur Eigenschaften mit einem einzelnen Wert können bearbeitet werden.“** Listen, Aufzählungen und Mengen sind nur lesbar.

**{{key:Mod+S}} öffnet das Fenster „Seite speichern“ des Browsers.**
Es gibt keine ungespeicherten Änderungen, also hat BimCraft die Taste dem Browser überlassen. Schließen Sie das Fenster.

**{{key:Mod+Z}} tut nichts.**
Es funktioniert nur, solange Sie ungespeicherte Änderungen haben und nicht in einem Feld tippen. Nach dem Speichern gibt es nichts mehr rückgängig zu machen.

**Die Liste {{ui:Änderungen}} zeigt noch Bearbeitungen, nachdem ich sie verworfen und eine Zeichnung oder einen Ordner geöffnet habe.**
Wenn Sie die Frage „Verwerfen?“ mit OK beantworten und dann etwas anderes als ein IFC-Modell öffnen, bleiben die alten Bearbeitungen im Speicher, und {{ui:Als IFC speichern}} würde sie weiterhin speichern. Um wirklich neu zu beginnen, öffnen Sie das ursprüngliche IFC erneut oder laden Sie die Seite neu.

**Meine Bearbeitung hat mehr Elemente geändert, als ich gewählt habe.**
Sie haben eine Eigenschaft in einem Satz geändert, der mit „(Typ)“ markiert ist. Typ-Eigenschaften gelten für jedes Element des Typs. Klicken Sie auf {{ui:Rückgängig}}. Siehe [Eine Typ-Eigenschaft für jedes Element eines Typs ändern](topic:type-vs-instance).

## Zeichnungen

**„*name* konnte nicht gelesen werden. Sie ist vielleicht beschädigt oder in einem Format gespeichert, das der Leser noch nicht verarbeitet (…).“**
Speichern Sie die Zeichnung aus dem Programm, das sie erstellt hat, als älteres DWG (2018 oder früher) oder als DXF, und versuchen Sie es erneut.

**„Diese Zeichnung hat nichts anzuzeigen.“** oder **„*name* ist eine leere Zeichnung: Sie enthält keine Linien, keinen Text und keine Blöcke.“**
Die Zeichnung ist leer oder enthält nur Dinge, die BimCraft noch nicht zeichnet (siehe **Noch nicht gezeichnet** rechts).

**„Diese Zeichnung ist sehr groß; nur ein Teil wird angezeigt.“**
BimCraft hat das Zeichnen angehalten, um reaktionsfähig zu bleiben. Schalten Sie Ebenen aus, die Sie nicht brauchen, oder öffnen Sie die Blätter, die Sie aus einer kleineren Zeichnung brauchen.

**Teile eines Blattes fehlen.**
Verknüpfte Zeichnungen fehlen vielleicht: Sehen Sie unter **Verknüpfte Zeichnungen** rechts nach. Siehe [Verknüpfte Zeichnungen und Bilder finden](topic:dwg-linked-files). Ebenen können auch ausgeschaltet sein: Klicken Sie auf {{ui:Alle an}}.

**Ein Bild erscheint als leerer Rahmen.**
Seine Datei wurde nicht gefunden, oder es ist ein TIFF („TIFF kann im Browser nicht angezeigt werden“). Fügen Sie eine PNG- oder JPEG-Kopie mit {{ui:Bilder hinzufügen…}} hinzu.

**Scrollen mit dem Trackpad zoomt, statt die Zeichnung zu verschieben.**
So funktionieren Zeichnungen in BimCraft. Klicken und ziehen Sie, um zu verschieben.

## Immer noch festgefahren

Lesen Sie [Was noch nicht umgesetzt ist](topic:not-built-yet): Das, was Sie suchen, gibt es in diesem Stand vielleicht nicht.
