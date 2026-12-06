---
title: Eine Liste anlegen, speichern und exportieren
summary: Group a schedule, give it subtotals and totals, add a column read from a property, save it as a set-up in the file, and export it as a spreadsheet workbook (.xlsx), as text to paste into an online sheet, or as CSV. The office standard fills in what a schedule does not state.
keywords: Listenlayout, gruppieren nach, Zwischensumme, Summe, Überschriften, Büro-Standard, Standardrichtlinien, Einstellung, Türenliste nach Geschoss, Feuerwiderstand, Beschläge, xlsx, Arbeitsmappe, Online-Tabelle, einfügen, csv, Export, Tabellenkalkulation, Elemente, aus Liste wählen, Zahl
from: c1cf27d8
---

## Was Sie tun

Machen Sie aus einer einfachen Liste die, die Ihr Büro herausgibt: nach Geschoss, Typ oder Raum gruppiert, mit Zwischensummen und einer Gesamtsumme, mit den Spalten, die Sie brauchen, und unter ihrem eigenen Namen. Senden Sie sie dann an eine Tabellenkalkulation. Jede Zeile und jede Zahl kennt weiterhin die Elemente, aus denen sie stammt.

## Schritte

1. Schalten Sie {{ui:Zeichnen}} ein und öffnen Sie **Listen** im linken Bereich. Wählen Sie eine Liste, zum Beispiel **Türen**.
2. Wählen Sie oberhalb der Tabelle **Gruppieren nach** (eine Spalte der Liste, etwa Geschoss oder Typ, oder **Keine Gruppierung**) und **Summen** (**Keine Summen**, **Eine Summe** oder **Zwischensummen und Gesamtsumme**). **Wie eingestellt** überlässt die Wahl der gespeicherten Einstellung oder dem Büro-Standard.
3. Um eine Spalte hinzuzufügen, die aus den Elementen gelesen wird, geben Sie unter der Tabelle einen Eigenschafts- oder Markierungsnamen ein (zum Beispiel `FireRating`, `Pset_DoorCommon.FireRating` oder den Namen einer Markierung wie `Ironmongery`) und klicken Sie auf **Spalte hinzufügen**. BimCraft liest zuerst die eigenen Eigenschaftssätze des Elements, dann die seines Typs. Hat noch kein Element einen Wert, sagt BimCraft das; die Spalte füllt sich von selbst, sobald ein Wert gesetzt ist.
4. Geben Sie einen Namen ein (zum Beispiel „Türliste nach Geschoss“) und klicken Sie auf **Als Einstellung speichern**. Die Einstellung wird in der Gebäudedatei gehalten und erscheint unter ihrem Namen in der Liste **Listen**. Sie folgt jeder Änderung des Modells. **Diese Einstellung entfernen** nimmt sie wieder heraus. Beides ist ein Schritt im Rückgängig.

## Auf eine Zahl klicken, um ihre Herkunft zu wählen

Klicken Sie auf eine Zeile oder auf eine einzelne Zahl, um die Elemente dahinter im Grundriss und in 3D zu wählen:

- eine Zeile wählt die Elemente dieser Zeile;
- eine Zwischensumme oder eine Gesamtsumme wählt alles, was sie addiert, eine Gruppenüberschrift ihre Gruppe;
- eine Zahl mit eigenen Elementen wählt diese: die **Abzüge** eines Wandtyps wählen seine Türen und Fenster, die Wandfläche eines Raums seine Wände.

Dasselbe gilt für ein Dokument aus dem Modell: Klicken Sie in der Vorschau auf eine Zahl einer Liste.

## Exportieren

- **Excel herunterladen** speichert eine .xlsx-Arbeitsmappe. Längen, Flächen, Volumen und Anzahlen sind echte Zahlen in der Einheit, die die Spalte zeigt (Fuß und Zoll bleiben Text). Ein zweites Blatt, **Elemente**, listet zu jeder Zeile die GlobalIds der Elemente dahinter.
- **Für Google Tabellen kopieren** legt die Liste als tabulatorgetrennten Text in Ihre Zwischenablage. Klicken Sie in einer Google-Tabelle auf Zelle A1 und fügen Sie ein. **Neue Google-Tabelle öffnen** öffnet `sheets.new`, die eigene Adresse von Google für eine leere Tabelle, in Ihrem eigenen Google-Konto. BimCraft meldet sich nicht bei Google an und sendet dorthin nichts: Das Einfügen liegt bei Ihnen.
- **CSV herunterladen** speichert die Tabelle so, wie sie auf dem Bildschirm angeordnet ist.

## Der Büro-Standard

Ein Büro kann einmal festlegen, wie seine Listen angeordnet sind. Schalten Sie die Erweiterung **Standardrichtlinien** ein ([Standardrichtlinien](topic:default-policies)) und stellen Sie unter **Einstellungen › Global › Standardrichtlinien › Listenlayout (der Büro-Standard)** ein:

| Richtlinie | Was sie bewirkt |
|---|---|
| Listen gruppieren nach | Geschoss, Typ, Raum oder keine Gruppierung, für jede Liste mit einer solchen Spalte |
| Summen in Listen | Keine Summen, eine Summe am Ende oder eine Zwischensumme unter jeder Gruppe und eine Gesamtsumme |
| Listentitel | Ein Muster, zum Beispiel `{project}: {schedule}` |
| Spaltenüberschriften | Wie geschrieben, in GROSSBUCHSTABEN oder Mit Großbuchstaben |

Der Standard gilt für jede Liste, wer auch immer sie anlegt: die einfachen Listen im Bereich, eine gespeicherte Einstellung, eine Liste, die ein Assistent anlegt, die Exporte und die Listen in einem Dokument. Eine Einstellung, die ihre eigene Gruppierung, Summen oder ihren Titel angibt, behält sie; der Standard ergänzt den Rest. Der Bereich zeigt, welche Teile der Büro-Standard festgelegt hat. Die Richtlinien wandern mit der Datei Standardrichtlinien zusammen mit den anderen.

## Gut zu wissen

- Eine Einstellung nennt ihre Quellliste und ihre Spalten; sie enthält keine Zahlen. Die Zahlen werden jedes Mal aus dem Modell gelesen.
- Listen, die keine Zeilen von Elementen sind (die Wandaufbauten und die Materialübersicht), haben hier kein Layout und keinen Export.
- Ein Assistent kann all das für Sie tun: siehe [Einen KI-Assistenten mit Ihrem Modell arbeiten lassen](topic:assistants).

Vorhänge und Jalousien mit Stange, Stoffbreiten, Band, Haken und Jalousiegrößen für jedes Fenster sind ebenfalls eine Liste: siehe [Vorhänge und Jalousien für jedes Fenster](topic:curtains-and-blinds).
