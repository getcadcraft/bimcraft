---
title: Dateien, die BimCraft öffnet und speichert
summary: Jedes Format, das BimCraft öffnet, was es behält, was es speichert, wohin gespeicherte Dateien gehen, und was sich zwischen Browsern und bei Offline-Betrieb ändert.
keywords: Formate, öffnen, speichern, exportieren, herunterladen, ifc, ifcopenshell, Prüfer, gültiges IFC, Kennzeichnung, vordefinierter Typ, rvt, rfa, rte, rft, dwg, dxf, step, stp, csv, hochladen, Datenschutz, Dateigröße
from: da6d9d43
---

BimCraft liest Dateien auf Ihrem Computer, im Browserreiter. **Nichts wird hochgeladen** an CadCraft oder sonst jemanden. Beim Speichern gibt BimCraft dem Browser eine neue Datei zum Herunterladen; es überschreibt nie eine Datei, die Sie geöffnet haben.

## Was es öffnet

| Format | Erweiterungen | Was Sie bekommen |
|---|---|---|
| IFC | `.ifc` | Das Modell in 3D, Geschosse, Elementanzahlen und die Eigenschaften jedes Elements. Namen, Kennzeichnungen und einzelne Eigenschaftswerte können geändert werden. |
| Projekt- und Familiendateien | `.rvt` `.rfa` `.rte` `.rft` | Eine Dateikarte: Version, Build, Mehrbenutzerbetrieb, Projektangaben, Familienparameter, verknüpfte Dateien und das Vorschaubild. Keine 3D-Ansicht. |
| DWG | `.dwg` | Die Zeichnung in 2D: Modellbereich, jedes Blatt, Layer, verknüpfte Zeichnungen, Bilder und Druckansicht. Modellbereich auch in 3D. Geprüft sind Formate von AutoCAD 2000 bis 2018. |
| DXF | `.dxf` | Dasselbe wie DWG. |
| STEP | `.step` `.stp` | Ein Bauteil, ein Stück Ausstattung oder das Modell eines Lieferanten (AP203, AP214, AP242) in 3D: Jeder Körper wird ein Element (ein Gebäudeelement-Proxy) eines kleinen IFC-Modells auf einem Geschoss, als Dreiecke in ihrer wahren Größe gelesen, eine Baugruppe mit jedem Teil dort, wo die Datei es platziert. Ab dann funktioniert es wie jedes IFC: Eigenschaften, Schnitte, Messen, als IFC speichern. Farben und der Baugruppenbaum werden nicht gelesen. |
| Punktwolken | `.las` `.laz` `.e57` `.ply` `.pcd` `.ptx` `.pts` `.xyz` | Der Scan in der 3D-Ansicht, neben einem Modell oder allein: siehe [Eine Punktwolke neben dem Modell anzeigen](topic:point-clouds). |
| Projektpaket | `.ccbundle.zip` | Das Modell mit seinen Ansichten, Layouts und Eigenschaftsgruppen: siehe [Ein Projektpaket öffnen](topic:open-project-bundle). |
| Ein Ordner | beliebig | Ein Bericht über jedes Modell, jede Zeichnung und jedes Projektpaket darin. Jedes IFC, Modell, jede Zeichnung oder jedes Paket im Bericht öffnet sich mit einem Klick. |

[Was BimCraft aus jedem Format liest](topic:file-formats) beschreibt es im Detail.

BimCraft entscheidet, was eine Datei ist, indem es ihre ersten Bytes ansieht und nicht nur ihren Namen, sodass eine Projektdatei mit ungewöhnlicher Erweiterung trotzdem als Dateikarte öffnet.

### Was nicht geöffnet wird

- `.ifczip` und `.ifcxml`: BimCraft sagt „.ifczip wird noch nicht unterstützt. Speichern oder exportieren Sie das Modell als einfache .ifc-Datei.“ Entpacken Sie die `.ifczip` (sie enthält eine einfache `.ifc`) oder exportieren Sie erneut als einfaches IFC.
- DGN-Zeichnungen werden in einem Ordnerbericht aufgeführt, öffnen sich aber nicht.
- PDF, Bilder und Office-Dateien öffnen sich nicht von selbst. Bilder werden innerhalb einer DWG als Bilder verwendet, und {{ui:Build}} › {{ui:Aus einer Zeichnung…}} macht aus den Seiten eines PDFs oder Scans Wände: siehe [Wände aus einem Satz Pläne](topic:walls-from-plans).

## Was es speichert

{{ui:Schließen}} (im Menü {{ui:Datei}}, im linken Bereich und in der Gruppe {{ui:Datei}} der Werkzeugleiste) schließt das geöffnete Modell oder die Zeichnung und kehrt zum Start zurück; es fragt vorher nach, wenn es nicht gespeicherte Änderungen gibt. Wenn Sie die Startkarte mit {{ui:Nicht mehr anzeigen}} weggelegt haben, zeigt die leere Bühne trotzdem {{ui:Neues Gebäude}} und {{ui:Öffnen}}, und das Menü {{ui:Datei}} hat beide.

| Sie klicken auf | Sie bekommen | Wo |
|---|---|---|
| {{ui:Als IFC speichern}} | Eine neue IFC-Datei mit Ihren Bearbeitungen, benannt „*ursprünglicher Name* (edited).ifc“ | Der Downloadordner Ihres Browsers |
| {{ui:CSV herunterladen}} in der Geräteliste | Eine CSV der Einträge der Liste, benannt „*Zeichnungsname* equipment.csv“ | Der Downloadordner Ihres Browsers |

### Was Als IFC speichern für strenge Leser prüft

Die Datei, die Sie speichern, ist so gemacht, dass sie den Prüfer von IfcOpenShell und die Prüfungen von buildingSMART besteht, damit andere Programme und Skripte sie lesen können:

- Kurze Texte wie die Kennzeichnung eines Elements werden als reiner Text geschrieben, wie das Schema es verlangt (nicht als getipptes Etikett).
- Ein Element mit Typ überlässt seinen vordefinierten Typ (Tür, Wand, WC, Heizkessel …) seinem Typ, und die Eigenschaftssätze eines Typs hängen am Typ selbst.
- Eine Form, die kein Element verwendet, wird ausgelassen.

Dies geschieht an der Datei, die geschrieben wird; das Modell, an dem Sie arbeiten, wird nicht verändert. Ein Modell ohne Kartenposition erhält einen Hinweis in der Statuszeile: {{ui:Messen}} › {{ui:Kartenursprung…}} fügt ein projiziertes Koordinatensystem und eine Kartenumrechnung hinzu (siehe [Georeferenzierung mit jeder Projektion](topic:georeference-any-projection)).

### Die IFC-Version

Neben {{ui:Als IFC speichern}} sagt eine Liste namens {{ui:IFC-Version}}, als welches IFC die Datei gespeichert wird. Eine Datei, die Sie geöffnet haben, wird in ihrer eigenen Version gespeichert: eine IFC4-Datei als IFC4, eine IFC2x3-Datei als IFC2x3, eine IFC-4.3-Datei als IFC 4.3 (sie wird nie auf eine ältere Version zurückgestuft). Für eine IFC4-Datei können Sie **IFC 4.3 (ADD2)** wählen: BimCraft schreibt das Modell als IFC4, hebt es dann auf 4.3 und prüft jeden Wert gegen das Schema 4.3. Lässt sich etwas nicht genau übernehmen (ein Wert, den 4.3 nicht erlaubt, eine Klasse, die 4.3 nicht mehr hat), wird zuerst eine Liste von Hinweisen gezeigt, und Sie können speichern oder abbrechen; nichts wird ohne Hinweis ausgelassen. Dieselbe Wahl gilt für das IFC im Übergabepaket, im Genehmigungspaket und in ausgegebenen Sätzen. Ihre Wahl von 4.3 wird für die nächste IFC4-Datei gemerkt.

Eine IFC2x3-Datei kann als IFC2x3, IFC4 oder IFC 4.3 gespeichert werden: BimCraft hebt sie jeweils um ein Schema an und prüft das Ergebnis gegen das genannte Schema. IFC2x3 speicherte Datumsangaben als getrennte Einträge, IFC4 hält sie als Text; eine Raumbegrenzung ohne Gebäudeelement wird ausgelassen (IFC4 verlangt eines), und eine Klasse, die IFC4 kein Gegenstück hat, stoppt das Speichern und wird in der Meldung genannt, sodass Sie nie eine halb umgewandelte Datei bekommen. Die Eigenschaftssätze der Georeferenzierung (ePSet_MapConversion, ePSet_ProjectedCRS) werden als die Eigenschaftssätze übernommen, die sie waren.

IFC-4.3-Dateien aus CivilCraft öffnen sich unverändert. Ihre Trassen (Achsen von Straßen und Schienen mit ihrer Stationierung) werden als Linien in der 3D-Ansicht gezeichnet und aufgelistet, mit der Anfangsstation, der Länge, der Angabe, ob sie ein Höhenprofil und eine Querneigung haben, unter {{ui:Mengensummen}} › {{ui:Infrastruktur (IFC 4.3)}}. BimCraft behält jede Trassenlinie beim Speichern genau so, wie sie war: Zeichnen und Bearbeiten von Trassen geschieht in CivilCraft.

Andere Dinge werden dort gespeichert, wo sie entstehen, jeweils in einem eigenen Thema: {{ui:USD}} ([Das Modell als USD exportieren](topic:usd)), {{ui:Collada}} (.dae und das Google-Earth-.kmz: [Das Modell als Collada oder für Google Earth exportieren](topic:collada)), {{ui:FBX}} ([Das Modell als FBX exportieren](topic:fbx)), das .glb {{ui:Fürs Rendern}}, gerenderte Bilder, Blätter und Pläne als PDF, Pläne, Ansichten und Schnitte als DWG oder DXF ([Einen Grundriss, eine Ansicht oder einen Schnitt als DWG oder DXF speichern](topic:save-dwg-dxf)), Listen und Tabellen als CSV, BCF-Themen, die COBie-Tabelle, Familiendateien und registrierte Scans als LAS oder E57. BimCraft speichert keine Projektdateien, und es ändert nie die Dateien, die Sie geöffnet haben.

:::chromium
Chrome und Edge speichern Downloads in den Ordner, der in ihren Einstellungen festgelegt ist, meist Downloads. Um jedes Mal gefragt zu werden, wo gespeichert werden soll, aktivieren Sie in den Download-Einstellungen des Browsers „Vor dem Herunterladen fragen, wo jede Datei gespeichert werden soll“.
:::

:::firefox
Firefox speichert in den Ordner Downloads, sofern Sie es nicht in seinen Einstellungen auf „Immer fragen, wo Dateien gespeichert werden sollen“ setzen.
:::

:::safari
Safari speichert in Downloads, sofern Sie unter **Safari > Einstellungen > Allgemein > Speicherort für Dateidownloads** keinen anderen Ordner wählen.
:::

## Ein zweites Mal speichern

Jedes Speichern lädt das ganze Modell herunter, mit **jeder Bearbeitung seit dem Öffnen**, nicht nur den Bearbeitungen nach dem letzten Speichern. Die Liste {{ui:Änderungen}} beginnt nach jedem Speichern wieder leer, sodass Sie nicht über ein Speichern hinaus rückgängig machen können. Um von vorn mit dem Original zu beginnen, öffnen Sie die Originaldatei erneut.

## Große Dateien und Speicher

- **IFC**-Dateien werden vollständig in den Speicher des Reiters gelesen, und die 3D-Geometrie braucht zusätzlich Speicher. Ein Modell von einigen hundert Megabyte kann für einen Laptop zu viel sein. Über 1,5 Millionen Dreiecke werden die Kanten abgeschaltet, um Speicher zu sparen („Kanten sind bei sehr großen Modellen aus“).
- **Projektdateien** werden nicht vollständig gelesen. BimCraft liest nur die kleinen Teile, die es braucht, etwa 40 KB bis 100 KB, egal wie groß die Datei ist, sodass sich ein 500-MB-Zentralmodell auf einem Netzlaufwerk in einem Moment öffnet.
- **DWG- und DXF-**Dateien werden vollständig gelesen. Eine sehr große Zeichnung zeigt „Diese Zeichnung ist sehr groß; nur ein Teil wird angezeigt.“
- **Ordner** mit bis zu 20.000 Dateien öffnen sich. Es werden nur die wenigen Kilobyte gelesen, die jede Modellkarte braucht.

Siehe [Browser, Geräte und Speicher](topic:platforms) für mehr.

## Online und offline

Das Öffnen von Dateien braucht nie das Internet. Ein Leser lädt die erste Mal, wenn Sie ihn brauchen, von der Website: die IFC-Engine, beim ersten Öffnen eines IFC-Modells („IFC-Engine wird gestartet…“). Die Leser für DWG und DXF sind Teil der App.

:::offline
Sie sind offline. Zeigt die Schaltfläche in der App-Leiste {{ui:Offline bereit}}, öffnet sich jedes Format wie üblich. Wenn nicht, lässt sich ein IFC-Modell nur öffnen, wenn es schon einmal in diesem Reiter geöffnet wurde: Verbinden Sie sich zuerst neu. Siehe [Online und offline](topic:online-offline).
:::

Um BimCraft ohne Verbindung zu verwenden, klicken Sie während Sie online sind auf {{ui:Für Offline speichern}} in der App-Leiste und warten, bis {{ui:Offline bereit}} erscheint. Die gespeicherte Kopie ist etwa 33 MB groß; sie enthält die IFC-Engine, sodass IFC-Modelle auch offline öffnen. [Offline arbeiten](common:offline) erklärt gespeicherte Kopien allgemein.

## Cloud-Speicherung

Cloud-Speicherung ist noch nicht verfügbar. Speichern Sie Ihre bearbeiteten Kopien auf Ihrem eigenen Computer oder dem Dateiserver Ihres Büros, wie jede andere Datei. Siehe [Ihre Dateien](common:your-files).
