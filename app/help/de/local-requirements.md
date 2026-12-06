---
title: Örtliche Vorgaben als Regelwerk-Packs
summary: Ein Regelwerk-Pack kann mehr enthalten als Regeln: das Genehmigungsverfahren, das Einreichungsformat, die einzureichenden Zeichnungen, Zeichenkonventionen und Standardnotizen eines Ortes.
keywords: Regelwerk-Pack, Genehmigungsverfahren, Einreichungsformat, Zeichenkonventionen, Standardnotizen, allgemeine Notizen, Texthöhe, Linienstärke, Nordpfeil, örtliche Vorgaben, Gemeinde, Land, Pack-Format
from: 3273ab61
---

## Was Sie tun

Finden Sie heraus, was Ihr Ort verlangt, und lassen Sie BimCraft es verwenden: die Schritte für eine Genehmigung, was einzureichen ist und in welchem Format, wie die Zeichnungen aussehen sollen und die Standardnotizen, die auf sie gehören. Ein Pack enthält das, neben den Bauregeln, und Sie wählen es einmal.

Ein Pack ist ein Leitfaden. Die Behörde und der zugelassene Planer entscheiden, was verlangt wird. Jedes Pack sagt, wie weit man ihm trauen kann: **ungeprüft** (niemand hat es bestätigt), **Entwurf** (aus veröffentlichten Seiten geschrieben, noch nicht von einem Fachmann geprüft) oder **geprüft**. Ein erfundenes Lehrbeispiel-Pack steht überall als ERFUNDEN.

## Schritte

1. Fügen Sie das Add-on Bauvorschriften hinzu und öffnen Sie {{ui:Einstellungen}} › {{ui:Bauvorschriften}}.
2. Aktivieren Sie das Pack für Ihren Ort. Öffnen Sie es: {{ui:Enthält außerdem}} listet, was es enthält.
3. Wählen Sie im Genehmigungspaket seine Liste: Die Schritte, das Format und die einzureichenden Zeichnungen erscheinen. Siehe [Das Genehmigungspaket](topic:permit-package).
4. In einem Blatt platziert {{ui:Standardnotizen}} die Notizen des Packs. Siehe [Blätter](topic:sheets).
5. Unter {{ui:Beschriftungsgrößen}} übernimmt {{ui:Größen eines Regelwerk-Packs verwenden}} die Texthöhen des Packs. Siehe [In voller Größe zeichnen, nach Maßstab beschriften](topic:annotation-sizes).

## Was ein Pack enthalten kann

- **Genehmigungsverfahren:** die Schritte in der Reihenfolge, wer jeden ausführt, was eingereicht wird, die Dokumente. Eine Gebühr oder ein Zeitrahmen erscheint nur mit der Seite, aus der er gelesen wurde, und dem Datum, an dem er gelesen wurde.
- **Einreichungsformat:** Blattgrößen, Ausrichtung, Dateiformate, Exemplare, Dateinamen, Felder des Schriftfelds und die Zeichnungen (mit Maßstäben) und Papiere, die eine Einreichung braucht. Ein fehlender Punkt ist eine Notiz in Probleme, nie ein Halt.
- **Zeichenkonventionen:** Texthöhen auf Papier, Linienstärken, eine Stifttabelle und Markierungen wie ein Nordpfeil oder ein Maßstabsbalken. Einige werden als Regeln geprüft.
- **Standardnotizen:** Notizen nach Fachgebiet, in den eigenen Worten des Packs, jede mit ihrer Klausel.

## Gut zu wissen

- Ein Stadt-Pack baut auf dem Pack seines Landes auf: Seine eigenen Schritte, Zeichnungen und Notizen gelten vor, die des Landes bleiben bestehen.
- Alles, was nicht aus einer amtlichen Seite gelesen wurde, ist im Pack und dort, wo es gezeigt wird, als Muster oder ungeprüft gekennzeichnet.
- Sie können ein Pack für Ihren Ort schreiben und es unter {{ui:Regelwerk-Datei hochladen}} hinzufügen; es wird immer als Ihres gezeigt, nie als geprüft.

## Pakete für das Vereinigte Königreich

Es gibt ein Pack für jede Nation des Vereinigten Königreichs, alle als **ungeprüft** gekennzeichnet und aus den veröffentlichten Dokumenten geschrieben:

- **England:** Building Regulations (Treppen, Türen, Rampen und Fluchtweg), und ein zweites Pack für die nationalen Informationsanforderungen des Baugenehmigungsantrags.
- **Wales:** Building Regulations (Treppen, Türen, Rampen und Fluchtweg).
- **Schottland:** Building Standards (Treppen, Türen und Rampen, Wohnbau).
- **Nordirland:** Building Regulations (Treppen, Türen, Rampen und Fluchtweg).

Wählen Sie die Nation, in der Sie bauen, unter {{ui:Bauvorschriften}}. Das Planungspack listet auf, was ein Antrag enthalten muss; es hat keine Regeln, daher wird nichts dagegen geprüft.

## Ein eigenes Pack schreiben

Ein Pack ist eine einzige JSON-Datei: für wen und wo es gilt, wie weit man ihm trauen kann (`review`), das Dokument, aus dem es gelesen wurde (`source`, mit seiner Webadresse und dem Tag, an dem Sie es gelesen haben), und eine Liste von Regeln. Jede Regel hat eine `id`, einen Operator (`<=`, `>=` oder `between`), eine Einheit, einen Wert, eine Bezeichnung und die Klausel, aus der sie stammt. Eine Regel, die BimCraft kennt, behält ihren eigenen Operator und ihre Einheit; ein Pack, das eine andere schreibt, wird mit dem Grund abgelehnt. Ein Pack enthält nie den Text einer Norm.

1. Schreiben Sie die Datei, mit einer Klausel bei jeder Regel.
2. Wählen Sie sie in {{ui:Einstellungen}} › {{ui:Bauvorschriften}} unter {{ui:Regelwerk-Datei hochladen}}. Wird sie abgelehnt, listet die Meldung jeden Grund.
3. Sie erscheint als {{ui:Ihr Pack}}; aktivieren Sie sie, öffnen Sie ein Modell und lesen Sie die Prüfungen im Bereich Probleme.

Jedes Feld, jede Art von Regel mit einem Beispiel und wie Sie ein Pack an die Bibliothek senden, stehen in [Ein Regelwerk-Pack schreiben und testen](topic:write-a-regulation-pack).
