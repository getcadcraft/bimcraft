---
title: Einen KI-Assistenten mit Ihrem Modell arbeiten lassen
summary: Assistenten in den Einstellungen einschalten, damit ein Assistent oder ein Skript Elemente finden, ihre Eigenschaften lesen, sie in der Ansicht isolieren und Wände, Türen, Fenster, Decken, Geschosse, Raster, Stützen, Träger, Fundamente, Treppen, Dächer, Gründungen, Vorhangfassaden, Rampen, Geländer, Rohre, Kanäle und Ausstattung zeichnen kann. Bis Sie es einschalten, ist es aus.
keywords: KI, Assistent, MCP, Skript, Automatisierung, bimcraftControl, Skriptbrücke, Konsole, Stützen, Treppen, Dächer, Gründungen, Vorhangfassaden, Rampen, Geländer, Rohre, Kanäle, Ausstattung, Räume, Studio, Elemente finden, isolieren, Eigenschaften, Berechtigungen, trennen, Aktivität, Wände zeichnen, Türen hinzufügen, Fenster hinzufügen, Geschosse, Raster, Decken, rückgängig, speichern, Befehlszeile, CLI, ohne Oberfläche, mit KI-Assistenten verwenden
from: 30f16cb5
---

## Was Sie lernen

Wie Sie einem KI-Assistenten (jedem Assistenten, der MCP spricht) erlauben, in das geöffnete IFC-Modell zu sehen und darin zu zeichnen, was er darf und was nicht, und wie Sie ihn wieder stoppen.

## Was ein Assistent in BimCraft tun kann

| Er fragt nach | Was passiert | Benötigt |
|---|---|---|
| Elemente finden | Er erhält eine Liste von Elementen nach Klasse, Geschoss, Name oder Eigenschaftswert, so wie **Finden** es tut | Lesen |
| Eigenschaften lesen | Er erhält die Attribute, den Typ, die Eigenschaftssätze und Mengen eines Elements, so wie **Eigenschaften** sie anzeigt | Lesen |
| Das Modell beschreiben, Wände auflisten | Er erhält die Geschosse, Wände, Türen, Fenster, Räume, Decken, Raster und Stützen sowie die Enden, den Typ und die Höhe jeder Wand | Lesen |
| Isolieren, transparent machen, ausblenden oder einblenden | Die 3D-Ansicht ändert sich, als hätten Sie das Menü {{ui:Anzeigen}} benutzt | Ansicht ändern und zeichnen |
| Wände, Türen, Fenster, Decken, Geschosse oder Rasterlinien zeichnen | Das Modell ändert sich, als hätten Sie die Werkzeuge {{ui:Zeichnen}} benutzt: Wände verbinden sich, Räume, Decken und Dächer folgen | Ansicht ändern und zeichnen |
| Einen Namen oder einen Eigenschaftswert ändern | Name, Beschreibung, Objekttyp oder Kennzeichnung eines Elements oder ein Eigenschaftswert. Ein Wert, den es mit anderen Elementen teilt, wird vorher für es kopiert; ein Wert seines Typs ändert sich nur, wenn der Assistent es sagt, weil jedes Element dieses Typs folgt | Ansicht ändern und zeichnen |
| Stützen, Träger, Fundamente, Pfähle, Treppen, Dächer, Dachflächen, Gründungen, Vorhangfassaden, Rampen, Geländer, Rohr- und Kanalstrecken sowie MEP-Ausstattung platzieren | Dasselbe wie die Werkzeuge in {{ui:Build}}, Tragwerk und MEP: Stützen und Träger aus Beton, Holz oder Stahlprofil bis zum darüberliegenden Geschoss, Einzelfundamente und Pfahlkappen mit ihren Pfählen, eine Treppe mit ihren Geländern und dem Treppenloch in der Decke darüber, ein Walm-, Sattel- oder Pultdach über den Wänden, eine Gründung darunter, eine Strecke mit ihren Formstücken in ihrem System, Ausstattung mit ihren Anschlüssen. `building_elements_list` gibt jedes platzierte Element mit seiner GlobalId zurück | Ansicht ändern und zeichnen |
| Räume benennen und nummerieren | `rooms_list` gibt jedem Raum, den die Wände bilden, seine Fläche; `room_set` ändert seinen Namen oder seine Nummer, so wie es {{ui:Eigenschaften}} tut | Lesen; Ansicht ändern und zeichnen zum Festlegen |
| Verschieben, löschen, Wände, Türen und Fenster ändern | Elemente werden verschoben oder gelöscht, zusammen mit dem, was sie aufnehmen; mit den Werkzeugen {{ui:Zeichnen}} gezeichnete Wände ändern sich über ihre Enden oder ihren Typ, Türen und Fenster über ihren Platz, ihre Größe oder ihren Typ; Räume und Verbindungen folgen | Ansicht ändern und zeichnen |
| Eine Liste einrichten, anordnen und lesen | „Eine Türenliste nach Geschoss, mit Feuerwiderstand und Beschlägen“: Der Assistent benennt die Liste, ihre Spalten (eine Eigenschaft oder Kennzeichnung wird zu einer Spalte) und ihre Gruppierung; BimCraft füllt sie aus dem Modell und ordnet sie an, wobei es das, was der Assistent nicht angibt, aus der Büronorm übernimmt. Die Einrichtung erscheint in Ihrer Liste {{ui:Listen}}. Jede Zeile, die er zurückbekommt, nennt ihre Elemente, sodass er sie auswählen kann | Lesen zum Lesen; Ansicht ändern und zeichnen zum Speichern einer Einrichtung |
| Eine Liste exportieren | CSV, Excel oder tabulatorgetrennter Text zum Einfügen in Google Sheets (nichts wird an Google gesendet) | Exportieren |
| Raumbeläge lesen und festlegen | Die Belagsarten, Boden-, Wand- und Deckenbelag jedes Raums, Zonen; Flächen, Fliesenanzahl und Untergrundvolumen kommen dann aus den Belagslisten | Lesen; Ansicht ändern und zeichnen zum Festlegen |
| Kollisionen prüfen | Er führt dieselbe Prüfung wie das Panel {{ui:Kollision}} am geöffneten Modell aus, mit denselben Wahlmöglichkeiten (die beiden Mengen, die Toleranz, das Auslassen von an einem Anschluss verbundenen Teilen) und nennt Ihnen die Anzahl, welche Arten von Elementen kollidieren und die tiefsten Kollisionen, jede mit ihrem Ort, damit er sie beheben und erneut prüfen kann. Große Modelle werden in Teilen geprüft: Er sagt, wenn ein Ergebnis nicht das Ganze ist. Ihr Panel bleibt, wie es ist | Lesen |
| Gegen eine IDS prüfen | Er prüft das geöffnete Modell gegen die IDS, die Sie geladen haben ({{ui:Mit IDS prüfen}}), oder gegen einen IDS-Text, den Sie ihm geben, und nennt Ihnen, welche Vorgaben bestehen und welche Objekte scheitern, mit der Anforderung, die jeweils verfehlt wurde. Nichts wird gespeichert oder geändert | Lesen |
| Elemente auswählen, eigene Schritte rückgängig machen | Elemente werden in der Ansicht gewählt; sein letzter Schritt wird zurückgenommen | Ansicht ändern und zeichnen |
| Speichern | Eine neue IFC-Datei mit allen Änderungen, so wie {{ui:Als IFC speichern}} sie erstellt (das Original wird nie geändert) | Speichern |
| USD exportieren | Die geöffneten Modelle als OpenUSD (.usda, .usdc oder .usdz), so wie {{ui:USD}} in der Werkzeugleiste sie schreibt | Exportieren |
| Ein Bild rendern, die Renderwarteschlange ausführen | Ein Bild der 3D-Ansicht, so wie das Dialogfeld {{ui:Render}} es mit Ihren Rendereinstellungen erstellt, sofern es nicht andere verlangt, oder hochwertige Bilder, die dem Warteschlangen-Dialog hinzugefügt und nacheinander gerendert werden (die Warteschlange braucht WebGPU). Am Modell ändert sich nichts ([Ein Bild rendern](topic:render)) | Exportieren |

Jede Änderung eines Assistenten ist ein Schritt in **Änderungen**, benannt „Assistent: …“ (zum Beispiel „Assistent: 4 Wände hinzufügen“). So nimmt {{key:Mod+Z}} seine ganze Aktion zurück, und Sie sehen, wessen Schritt es war. Im Fenster kann er keine Dateien öffnen: Sie öffnen das Modell, er arbeitet mit dem, das geöffnet ist.

## Einschalten

Assistenten erreichen BimCraft über CadCraft Studio auf Ihrem Computer; der reine Browser hat keinen Zugang.

1. Öffnen Sie {{ui:Einstellungen}} und wählen Sie die Registerkarte **BimCraft**.
2. Aktivieren Sie unter **Assistenten** das Kästchen **KI-Assistenten und Skripte BimCraft nutzen lassen**.
3. **Lesen** ist für Sie aktiviert. Aktivieren Sie **Ansicht ändern und zeichnen** ebenfalls, wenn der Assistent Elemente isolieren und ausblenden und zeichnen darf, und **Speichern**, wenn er das Modell als neue Datei speichern darf.
4. Verbinden Sie den Assistenten in Studio (Studio zeigt die Adresse und die Einstellungen, die Sie einfügen müssen).

## Während ein Assistent verbunden ist

Ein Hinweis oben im rechten Bereich sagt, welcher Assistent verbunden ist und was er darf. Klicken Sie auf {{ui:Trennen}}, um seine Sitzung sofort zu beenden; er muss sich neu verbinden, um weiterzumachen.

**Aktivität** unter **Assistenten** in den Einstellungen listet jeden Aufruf des Assistenten auf, den neuesten zuerst, mit der Angabe, ob er funktioniert hat.

:::tip
Fragen Sie in einfachen Worten, zum Beispiel „Isoliere die Außenwände im Geschoss 1“, „Welche Türen haben keinen Feuerwiderstand?“ oder „Zeichne einen 6 mal 4 Meter großen Raum im Geschoss 1 mit einer Tür in der Südwand“. Der Assistent findet die Elemente und zeigt sie in Ihrer Ansicht, oder er zeichnet sie.
:::

## Ohne Fenster: Skripte und die Befehlszeile

Dieselben Zeichenwerkzeuge funktionieren für IFC-Dateien in Ordnern, die Sie nennen, ohne geöffnetes Fenster: Der MCP-Server und die Befehlszeile von CadCraft können ein neues Gebäude beginnen oder eine IFC-Datei öffnen, sie beschreiben, Wände, Türen, Fenster, Decken, Geschosse, Raster, Stützen, Träger, Fundamente, Pfähle, Treppen, Dächer, Gründungen, Vorhangfassaden, Rampen, Geländer, Rohr- und Kanalstrecken und Ausstattung hinzufügen, sie rückgängig machen und als neue `.ifc`-Datei speichern. Jedes Werkzeug nimmt dieselben Argumente im Fenster und ohne Fenster; das einzige Zusätzliche ist `doc`, das Modell, mit dem es arbeitet. Vier weitere Werkzeuge eignen sich für Skripte: `ifc_batch` führt bis zu 200 Bearbeitungsschritte als einen aus (alles oder nichts: Ein Rückgängig nimmt den ganzen Stapel zurück, und ein abgelehnter Schritt macht den Rest rückgängig und nennt den Schritt); `ifc_describe` listet die Geschosse und jede Wand mit ihren Türen und Fenstern; `ifc_render_png` schreibt ein flach schattiertes Kontrollbild des Modells (ohne Materialien, Texturen oder Schatten) ohne Fenster; `usd_export` schreibt `.usda`, `.usdc` oder `.usdz`. In der Befehlszeile führt `cadcraft bim script.json --from model.ifc -o out.ifc` ein Skript aus Schritten aus, und `--usd`, `--png` und `--plan` schreiben aus demselben Lauf eine USD-Datei, ein Bild oder einen Plan. Sie entscheiden, welche Ordner es benutzen darf und ob es etwas ändern oder speichern darf.

## Aus einem Skript auf der Seite: `window.bimcraftControl`

Die Seite enthält dieselben Werkzeuge als `window.bimcraftControl`, den Kanal, den Studio benutzt. Ein Skript, das Sie in der Konsole des Browsers ausführen (oder ein eigenes Lesezeichen), kann es aufrufen, sobald Assistenten in den Einstellungen eingeschaltet sind; solange sie aus sind, lehnt es jeden Aufruf ab. Es nimmt dieselben Nachrichten, die ein Assistent sendet (JSON-RPC 2.0):

```
const ask = (method, params) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method, params }, 'my-script');
const { result } = await ask('tools/list', {});
await ask('tools/call', { name: 'columns_add', arguments: { points: [[0, 0], [6000, 0]], width: 400 } });
```

- `tools/list` ist der Vertrag für die Version, die Sie ausführen: Name, Zweck und Argumente jedes Werkzeugs. Lesen Sie es, wenn Ihr Skript startet, statt eine Kopie zu behalten, denn Werkzeuge kommen von Version zu Version hinzu. Dieselben Namen und Argumente funktionieren im MCP-Server und in der Befehlszeile von CadCraft.
- Was die Berechtigungen erlauben, ist dasselbe wie für einen Assistenten: **Lesen**, **Ansicht ändern und zeichnen**, **Speichern**, **Exportieren**.
- Jeder Aufruf ist ein Schritt in **Änderungen** mit dem Namen „Assistent: …“ und wird unter **Aktivität** aufgeführt.
- Die Einheit ist Millimeter; Punkte sind `[x, y]` im Grundriss des Geschosses, Höhen über dem Geschoss.

## Ausschalten

Deaktivieren Sie das Kästchen **KI-Assistenten und Skripte BimCraft nutzen lassen**. Jeder Assistent wird sofort getrennt, und die Einstellung wird für das nächste Mal gespeichert.

## Mit dem Überblick beginnen, und lange Aufgaben

Bevor er beginnt, kann ein über Studio verbundener Assistent einen Überblick anfordern: welche Apps geöffnet sind und Assistenten annehmen, was Sie in jeder erlaubt haben, was die Werkzeuge jeder App lesen, ändern, speichern oder exportieren können (eine Zeile zu jeder), welche davon nur prüfen, die Einheiten, mit denen die App arbeitet, die fertigen Arbeitsabläufe dazu und welche Werkzeuge zusammengehören (zum Beispiel: eine Änderung zuerst mit einer Vorschau testen, dann eine Prüfung ausführen). Er wird aus dem zusammengestellt, was die Apps und Ihre erlaubten Add-ons im Augenblick anbieten, sodass er nie veraltet ist.

Der Assistent erfährt auch, wenn sich diese Liste ändert. Wenn Sie eine App öffnen, Assistenten ein- oder ausschalten, ändern, was erlaubt ist, oder die Werkzeuge eines Add-ons erlauben oder entziehen, wird ein über den Verbindungsbefehl von Studio verbundener Assistent innerhalb weniger Sekunden benachrichtigt und fordert die neue Liste selbst an. Einer, der sich über Adresse und Token verbindet, sieht die Änderung beim nächsten Abfragen.

Lange Aufgaben zeigen an, wie weit sie sind, und können gestoppt werden. Wenn ein Assistent das Warten auf einen langen Aufruf aufgibt, hört auch Studio auf zu warten und sagt der App, sie solle anhalten. Eine Änderung, die gerade gemacht wird, wird fertiggestellt und nie halb hinterlassen, sodass sie weiterhin ein Schritt ist, den Sie rückgängig machen können. Die Fortschrittsmeldungen erreichen Assistenten, die den Befehlszeilen-Server nutzen; über Studio noch nicht.

## Siehe auch

- [Rezepte für KI-Assistenten](common:assistants-recipes): ausgearbeitete Beispiele, jeweils mit den Werkzeugen, die sie aufrufen.
- [Elemente nach Klasse, Name oder Eigenschaft finden](topic:find)
- [Elemente ausblenden, isolieren und transparent machen](topic:hide-and-isolate)
- [Einstellungen von BimCraft](topic:settings)
