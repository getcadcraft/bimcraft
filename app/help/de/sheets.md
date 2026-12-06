---
title: Ansichten, Schnitte und Blätter
summary: Schnittlinien im Grundriss zeichnen, dann unter Blätter einen druckfertigen Satz aus dem Modell öffnen: Grundrisse jedes Geschosses, die vier Ansichten, Gebäudeschnitte, Listen und Ständerwerk der Wände, mit Schriftfeldern und Maßstäben, als eine PDF-Datei.
keywords: Blätter, Zeichnungssatz, Ausführungsplanung, Drucken, Plotten, PDF, Ansicht, Ansichten, Nordansicht, Schnitt, Gebäudeschnitt, Schnittlinie, Schnitt, verdeckte Linien, Schriftfeld, Blattnummer, Maßstab, 1/4" = 1'-0", 1:50, 1:100, Papier, 11x17, 24x36, A3, A1, Genehmigungssatz
from: 3760e0f7
---

## Was Sie tun

Machen Sie aus dem Modell einen Zeichnungssatz: den Grundriss jedes Geschosses, die Nord-, Ost-, Süd- und Westansicht, einen Gebäudeschnitt für jede Schnittlinie, die Listen der Türen, Fenster, Räume und des Holzes sowie eine Ansicht jeder Wand mit Ständerwerk. Der Satz wird jedes Mal aus dem Modell neu gezeichnet, wenn Sie ihn öffnen, und passt deshalb immer zu dem, was Sie gebaut haben.

## Eine Schnittlinie zeichnen

1. Öffnen Sie auf einem Geschoss {{ui:Bauen}} und wählen Sie {{ui:Schnittlinie}}.
2. Klicken Sie, wo die Linie beginnt, und wo sie endet. Die kurze Linie in ihrer Mitte zeigt die Seite, zu der der Schnitt schaut: die linke Seite der Linie, wenn man vom ersten zum zweiten Klick geht.
3. Die Linie erscheint im Grundriss mit ihren Enden und ihrem Buchstaben (A, dann B und so weiter).

Wählen Sie die Linie, um sie unter **Eigenschaften** zu ändern: ihren Buchstaben, **Ansicht umkehren**, um in die andere Richtung zu sehen, und **Sicht reichen bis**, um die Ansicht eine festgelegte Strecke hinter dem Schnitt zu beenden (0 zeigt alles dahinter). Drücken Sie {{key:Delete}}, um sie zu entfernen.

## Die Blätter öffnen

1. Klicken Sie in der Modellleiste auf {{ui:Blätter}} (neben {{ui:Drucken}}).
2. Die Blätter stehen links aufgelistet: **A-101** und folgende für Grundrisse, **A-201** für Ansichten, **A-301** für Schnitte, **A-401** für Listen und **S-101** für das Ständerwerk der Wände. Klicken Sie auf eines, um es zu sehen.
3. Wählen Sie das **Papier**: Letter, Tabloid (11 × 17), Arch D (24 × 36), A3 oder A1. Das Papier behält seinen Standardnamen, und seine Größe wird in den **Einheiten** geschrieben, die Sie gewählt haben, zum Beispiel *Letter · 8.5 × 11 in* oder *A3 · 297 × 420 mm*.
4. Klicken Sie auf {{ui:Satz als PDF herunterladen}}: eine Seite je Blatt.
5. Oder klicken Sie auf {{ui:DWG oder DXF}} für jeden Grundriss, jede Ansicht und jeden Schnitt in einer CAD-Zeichnung in wahrer Größe: siehe [Einen Plan, eine Ansicht oder einen Schnitt als DWG oder DXF speichern](topic:save-dwg-dxf).

## Standardhinweise aus einem Vorschriftenpaket

In einem Blatt lassen sich mit {{ui:Standardnotizen}} Hinweise aus einem Vorschriftenpaket (nach Fachbereich) in der rechten Spalte des Blatts platzieren. Jeder Hinweis behält das Paket und die Klausel, aus denen er stammt, und das gedruckte Blatt sagt, wenn ein Paket nicht überprüft ist. Die Hinweise sind ein Ausgangspunkt: Die verantwortliche Person für die Zeichnung entscheidet, was sie sagen. Sie brauchen die Erweiterung Bauvorschriften.

## Was auf den Blättern steht

- **Grundrisse** zeigen Wände, Türen, Fenster, Räume mit ihren Flächen, Bemaßungen und Schnittlinien, im größten Standardmaßstab, der passt: 1/4" = 1'-0" oder kleiner (1:50 oder kleiner in Millimetern).
- **Ansichten** werden aus dem 3D-Modell mit entfernten verdeckten Linien gezeichnet, zwei je Blatt, alle im selben Maßstab, mit einer Geländelinie darunter. Dach, Fundamente und Gelände erscheinen so, wie sie modelliert sind.
- **Schnitte** füllen, was der Schnitt durchquert (Wände, Decken, Dach), und zeichnen, was dahinter zu sehen ist.
- **Ansichten und Schnitte tragen ihre Beschriftungen:** eine Marke für jedes Geschoss mit Namen und Höhe rechts, die Höhe zwischen den Geschossen links, und auf einer Ansicht die Breite des Gebäudes darunter sowie eine Kennzeichnung (D1, W1) an jeder Tür und jedem Fenster in einer Wand, die Ihnen zugewandt ist. Für die eigenen Wände eines Raums siehe [Innenansichten](topic:interior-elevations).
- **Listen** sind dieselben Tabellen wie {{ui:Listen}} in der Modellleiste.
- **Ständerwerk** zeigt die Ständer, Schwellen, Stürze und Brüstungen jeder Holzrahmenwand, von außen gesehen, damit eine Mannschaft sie abstecken kann. Siehe [Ständerwerk von Wänden, Decken und Dächern](topic:framing).
- **Jedes Geschoss mit etwas darauf hat seinen Grundriss**, auch in einem Modell, das aus einem anderen Programm geöffnet wurde (nicht nur die Geschosse mit Wänden, die Sie gezeichnet haben).
- **Tragwerkspläne:** Jedes Geschoss mit Balken, Trägern oder Stützen erhält einen Tragwerksplan (**S-1xx**, nach den Grundrissen): nur diese Elemente, von oben gesehen. Der DWG- oder DXF-Export führt Tragwerkspläne noch nicht mit.

Jedes Blatt hat ein Schriftfeld mit seiner Nummer, seinem Titel, dem Namen der Datei und dem Datum.

Auf einem eigenen Blatt doppelklicken Sie auf eine platzierte Ansicht, um sie zu öffnen, und benutzen {{ui:Auf Blatt}} über einer geöffneten Ansicht, um zurückzukehren (Hilfethema: Ansichten und Blätter).

:::tip
Blätter entstehen aus dem Modell: Wenn Sie eine Zeichnung ändern, ändern Sie das Modell und öffnen Sie {{ui:Blätter}} erneut.
:::

:::note
Ansichten und Schnitte zeigen nur Linien und Füllungen: Bemaßungen, Geschossmarken und Notizen darauf sind noch nicht umgesetzt.
:::

:::tip
Ein Schriftfeld, das Sie zeichnen, kann die eigenen Felder des Projekts drucken, etwa den Auftraggeber oder die Genehmigungsnummer, mit denselben Feldern in jedem Blatt (Hilfethema: Projektinformationen, mit eigenen Feldern und Gruppen).
:::
