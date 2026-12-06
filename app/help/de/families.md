---
title: Familien und ihre Größen
summary: Türen, Fenster und Möbel gibt es in Familien. Jede Größe einer Familie ist ein Typ in der IFC-Datei, sodass die Typenliste in BimCraft kurz bleibt, während andere Programme einfache Typen lesen.
keywords: Familie, Familien, Typ, Typen, Größe, Größen, Türtyp, Fenstertyp, Möbel, Tisch, Regal, Schrank, neue Größe, duplizieren, Familie platzieren, Familiendatei, ccfamily, IFC-Bibliothek, Projektbibliothek, Gruppe, Sichtbarkeit, IfcDoorType, IfcWindowType, IfcGroup
from: 15adb031
---

## Was eine Familie ist

Eine Familie ist eine Art Ding in mehreren Größen: eine einflügelige Drehtür, die 32, 36 und 42 Zoll breit ist, oder ein Tisch, der lang und kurz kommt. In BimCraft sehen Sie die Familie einmal, mit ihren Größen darunter, statt einer langen Liste von Typen.

IFC kennt keine Familien. In der Datei ist jede Größe ein gewöhnlicher Typ (ein Türtyp, ein Fenstertyp, ein Möbeltyp …), und die Familie ist eine Gruppe, die ihre Größen auflistet. Andere BIM-Programme lesen die Typen und die Gruppe, wie sie sind; BimCraft liest die Familie aus ihnen zurück.

## Wo Sie sie finden

- Die Gruppe **Familien** im Projektbrowser listet die Familien in diesem Modell, mit der Anzahl ihrer Größen und der Anzahl der platzierten. Darunter stehen die **Startfamilien**: die Türen und Fenster der Werkzeuge Tür und Fenster sowie ein Tisch, eine Regaleinheit und ein Unterschrank.
- {{ui:Build}} › {{ui:Familien…}} zeigt dieselbe Liste in einem Fenster.
- Klicken Sie auf eine Familie, um sie zu öffnen: ihre Größen, die Werte jeder Größe und wie viele Elemente jede verwendet.

## Türen und Fenster

Die Werkzeuge Tür und Fenster listen die Familien dieser Art und daneben eine **Größenliste**. Wählen Sie eine Größe oder geben Sie **B** und **H** ein: Eine Breite und Höhe, die noch keine Größe hat, wird beim Platzieren der Tür zu einer neuen Größe der Familie. Türen derselben Größe teilen sich einen Typ.

In {{ui:Eigenschaften}} zeigt eine gewählte Tür oder ein gewähltes Fenster seine **Familie** und **Größe**. Wählen Sie eine andere Größe aus der Liste oder geben Sie eine neue Breite oder Höhe ein. {{ui:Die Familie öffnen}} öffnet die Familie, zu der es gehört.

Der Rahmen jeder Tür oder jedes Fensters folgt wie bisher der Wanddicke der eigenen Wand. Der Typ der Größe hält außerdem die Tür, die in einer 140 mm dicken Wand gezeichnet ist, für Programme, die Typen lesen.

## Neue Größe aus dieser Familie

1. Öffnen Sie die Familie.
2. Geben Sie unter **Neue Größe aus dieser Familie** ihre Werte ein (Breite, Höhe und die übrigen Parameter der Familie) und, wenn Sie möchten, einen Namen. Ohne Namen wird sie nach ihren Werten benannt.
3. Klicken Sie auf {{ui:Die Größe erstellen}}.

Zwei Größen können nicht dieselben Werte haben. **Umbenennen** ändert den Namen einer Größe; **Entfernen** nimmt eine Größe weg, die niemand verwendet; **Wählen** wählt die Elemente dieser Größe.

## Möbel platzieren

1. {{ui:Build}} › {{ui:Familie platzieren}} oder {{ui:Setzen}} im Fenster einer Familie.
2. Wählen Sie in der Leiste die Familie und ihre Größe.
3. Klicken Sie im Grundriss, um es auf dem Geschoss zu platzieren. Drücken Sie {{key:R}}, um es um 90° zu drehen, bevor Sie klicken. {{key:Esc}} hält an.

Die {{ui:Eigenschaften}} eines platzierten Teils zeigen seine Größe, wo es steht und wie weit es gedreht ist; {{key:Delete}} entfernt es. Jedes Teil einer Größe teilt sich die Form dieser Größe, sodass eine Änderung der Familie alle ändert.

## Kategorien

Wenn Sie eine Familie erstellen ({{ui:Neue Familie}}), wählen Sie ihre Kategorie: Türen, Fenster, Möbel, Schreinerarbeiten, Geräte, Sanitärobjekte, Leuchten, elektrische Geräte und Installationen, mechanische Geräte, tragende Stützen, Rahmen und Fundamente, Spezialgeräte, Beschilderung, Gelände, Bepflanzung, Beiwerk oder **Allgemeines Modell**. Jede Kategorie trägt die IFC-Klasse und den vordefinierten Typ, als die die Familie geschrieben wird (eine Leuchtenfamilie wird zu einem IfcLightFixture, eine tragende Stütze zu einem IfcColumn), die Art, wie sie standardmäßig aufgenommen wird, und ob sie im Grundriss erscheint.

- Die Gruppe **Familien** im Projektbrowser und das Familienfenster listen die Familien nach Kategorie; die Liste **Kategorie anzeigen** im Fenster schränkt sie auf eine ein.
- {{ui:Familienliste speichern}} im Familienfenster speichert eine Tabelle der platzierten Familien, gezählt nach Kategorie, Familie und Größe.
- Eine Familie, die vor den Kategorien erstellt wurde, wird als **Allgemeines Modell** gelesen (oder als die Kategorie, für die ihre Art steht, etwa Türen) und behält die IFC-Klasse, die sie hatte.
- Eine Kategorie, die als eigene IFC-Klasse geschrieben wird, braucht eine Datei, die diese Klasse hat: In einer IFC2X3-Datei werden Klassen, die dieses Dateiformat nicht kennt (Steckdosen, Schilder, geografische Elemente), als Gebäudeelement-Proxys geschrieben.
- Die Liste ist eine einzige Datendatei (`family-categories.json` in der App); eine Kategorie wird hinzugefügt, indem Sie eine Zeile darin ergänzen.

## Eine Familie an einer Fläche anbinden

Beim Platzieren einer Familie folgt sie der Fläche unter dem Zeiger. Die Leiste zeigt, wie sie angebunden wird und was unter dem Zeiger liegt; die Schaltfläche für den Modus (oder {{key:H}}) wechselt zwischen vier Modi:

| Modus | Was er tut |
|---|---|
| Fläche unter dem Zeiger | Die Oberseite eines Bodens (gezeichnet oder über den Wänden erstellt), eine Dachfläche oder eine Bezugsebene unter dem Zeiger oder, bei Leuchten und Luftauslässen, die Decke (eine gezeichnete Decke, sonst die Unterseite des Bodens darüber, sonst die Höhe des Geschosses) |
| Geschoss | Das Geschoss selbst (oder die Arbeitsebene, wenn sie eine waagerechte Bezugsebene ist) |
| Senkrechte Fläche | Die Wandfläche (oder senkrechte Bezugsebene), die dem Zeiger am nächsten ist, mit dem Rücken zur Wand und nach außen gerichtet, in der Montagehöhe der Kategorie |
| Frei | Kein Träger: dort, wo der Zeiger ist, auf Bodenhöhe |

Jede Kategorie beginnt in ihrem eigenen Modus (Möbel auf dem Geschoss, Leuchten an der Decke, Steckdosen an einer Wandfläche). Eine Familie, die an einem Boden, einer Dachfläche, einer Wand oder einer Bezugsebene angebunden ist, bleibt verbunden: Wenn sich dieser Träger bewegt, bewegt sich die Familie mit. Wird der Träger gelöscht, bleibt die Familie dort, wo sie stand. Eine Dachfläche legt die Höhe fest, auf der die Familie steht; die Familie bleibt aufrecht.

Um eine platzierte Familie an einen anderen Träger zu bringen, wählen Sie sie und klicken in {{ui:Eigenschaften}} auf {{ui:Neuen Träger wählen}}, drücken {{key:H}}, um den Modus zu wählen, und klicken auf die Fläche. {{key:Esc}} hält an. Jede Änderung ist ein Rückgängig-Schritt.

## Größen aus einer Tabelle

{{ui:Größen aus einer Tabelle…}} im Fenster einer Familie liest eine CSV-Datei (Komma, Semikolon oder Tabulator). Die erste Zeile nennt die Spalten: den Namen oder die Bezeichnung eines Parameters und optional `Name`. Längen sind Millimeter, sofern Sie keine Einheit schreiben (`1.2 m`, `36 in`); Ja-/Nein-Spalten nehmen yes, no, true, false, 1 oder 0; ein Parameter ohne Spalte behält seinen Standardwert. Jede Zeile wird zu einer Größe, in einem Schritt, den Sie rückgängig machen können; eine Größe, die schon vorhanden ist, wird übersprungen. Eine Zeile, die nicht gelesen werden kann oder die die Familie nicht zeichnen kann, lehnt die ganze Tabelle ab und nennt ihre Zeile. Höchstens 200 Zeilen und 1 MB. {{ui:Die Größen als Tabelle speichern}} schreibt dieselbe Tabelle wieder heraus.

## Je Element festgelegt

Ein Parameter, der im Editor als **Je Element** markiert ist (ein Ja/Nein, das ein Oberlicht, eine Beschriftung oder ein Material hinzufügt), ist kein Teil einer Größe: Zwei Türen einer Größe können sich unterscheiden. Wählen Sie das Element, und **Eigenschaften** zeigen diese Parameter; ändern Sie einen, und dieses Element wird mit seiner eigenen Form neu gezeichnet (Möbel und Geräte erhalten eine eigene Form, Türen und Fenster werden in ihren Wänden neu erstellt). Setzen Sie alle auf ihre Standardwerte zurück, und es kehrt zur Form seiner Größe zurück.

## Detailgrad

{{ui:Build}} › {{ui:Familien…}} › **Detailgrad** legt für jede Familie im Modell fest, was in den Körpern gespeichert und in den Grundrisssymbolen gezeichnet wird: **Fein** behält alles, **Mittel** und **Grob** lassen die Teile weg, die der Editor als feiner markiert (kleinere Dateien, schnellere Ansichten). **Automatisch** speichert alles, und die Ansicht eines Blattes wählt nach ihrem Maßstab: 1:50 und größer fein, 1:100 mittel, 1:200 und kleiner grob. Ein Schritt, den Sie rückgängig machen können.

## Eine Familie duplizieren

Sie müssen nicht bei null anfangen. {{ui:Duplizieren}} kopiert eine Familie mit ihren Parametern, Körpern und Größen unter einem neuen Namen. Ändern Sie die Kopie im Editor; das Original bleibt, wie es war.

## Familiendateien

- {{ui:Die Familiendatei speichern}} speichert eine `.ccfamily.json`: die Parameter, Körper und Größen der Familie. Öffnen Sie sie in einem anderen Modell mit {{ui:Eine Familiendatei öffnen…}} in der Gruppe Familien.
- {{ui:Als IFC speichern}} speichert die Familie als kleine IFC-Datei: die Typen ihrer Größen und ihre Gruppe, erklärt durch eine IFC-Projektbibliothek. Andere Programme öffnen sie als Satz von Typen; BimCraft öffnet sie wieder als Familie.

Eine hier geöffnete Familiendatei wird als Daten gelesen und geprüft, bevor etwas geschrieben wird. Eine Familie, deren Schlüssel bereits im Modell vorhanden ist, kommt als eigene Familie hinzu. Eine Familie, die andere enthält (siehe Familien in der Familie im Editor-Hilfetext), bringt sie mit: Die Datei listet sie auf, und das Modell behält die, die es bereits hat.

## Familien in der Bibliothek

Öffnen Sie {{ui:Familien…}} und wählen Sie {{ui:Aus der Bibliothek…}}, um die Familien zu sehen, die in der Bibliothek geteilt wurden. {{ui:Diesem Projekt hinzufügen}} liest eine davon wie eine Familiendatei: BimCraft prüft jedes Feld, bevor es etwas erstellt; die Familie kommt als eigene Familie hinzu und öffnet sich im Editor. Das Hinzufügen ist ein Rückgängig-Schritt. Um Ihre eigenen zu teilen, verwenden Sie {{ui:Alle als Bibliothek speichern}} und senden die Datei an die Bibliothek (die Mitarbeiter der Bibliothek veröffentlichen eine Familiendatei mit einem Befehl, und jede Familie ist ein eigenes Element mit seinen Größen). Ist die Bibliothek nicht erreichbar, sagt die Liste es, und nichts ändert sich.

## Typen anderer Programme

Typen, die andere Programme erstellt haben, erscheinen ebenfalls in der Gruppe Familien, gruppiert nach einer Vermutung: nach dem Teil des Namens ihrer Elemente vor dem ersten Doppelpunkt, sonst nach Typnamen, die sich nur durch ihre Zahlen unterscheiden. Das Familienfenster sagt, welche Vermutung es verwendet hat. Sie werden aufgelistet, und Sie können ihre Elemente wählen, aber sie werden hier nicht bearbeitet: Sie haben kein Familienrezept.

:::note
Die Starttüren und -fenster werden genau so gezeichnet, wie sie vor den Familien gezeichnet wurden. Dateien, die vor den Familien erstellt wurden, öffnen sich unverändert: Ihre Türen und Fenster erscheinen unter ihrer Familie mit den verwendeten Größen und wechseln beim ersten Ändern auf eine eigene Größe.
:::

Siehe auch [Eine Familie bearbeiten](topic:family-editor) und [Türen und Fenster](topic:doors-and-windows).
