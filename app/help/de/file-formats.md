---
title: Was BimCraft aus jedem Format liest
summary: Genau was BimCraft aus IFC-, Projekt- und Familiendateien, DWG und DXF liest und was es unberührt lässt.
keywords: Formate, ifc, ifc2x3, ifc4, rvt, rfa, rte, rft, dwg, dxf, dgn, ifczip, Versionen, Kompatibilität, was gelesen wird
from: 2df1a0b8
---

## IFC

| Gelesen | Einzelheiten |
|---|---|
| Geometrie | Jedes Element mit einer Form, gefärbt, wie die Datei es angibt. Räume und Bereiche werden transparent gezeichnet und zunächst ausgeblendet |
| Geschosse | Gebäudegeschosse in der Reihenfolge der Höhenlage und welche Elemente auf jedem liegen. Elemente auf keinem Geschoss werden als „Nicht auf einem Geschoss“ gruppiert |
| Elementanzahlen | Wie viele Elemente jeder Art (Wände, Türen, Decken …), angezeigt in {{ui:Elemente}} |
| Projektangaben | Projektname, langer Name und Phase; Schema; das exportierende Programm, Autor und Exportdatum aus dem Dateikopf |
| Elementdaten | Name, Typ, Objekttyp, Kennzeichnung, Beschreibung, GlobalId; jeder Eigenschaftssatz und Mengensatz am Element und an seinem Typ |

Bearbeitbar: Name, Objekttyp, Kennzeichnung, Beschreibung und einzelne Eigenschaftswerte. Gespeichert als neue IFC-Datei. Die Schemata IFC2X3, IFC4 und IFC4X3 öffnen sich und werden von der eigenen IFC-Engine von BimCraft gelesen; was es noch nicht zeichnen kann, wird im Bereich {{ui:Datei}} unter **Noch nicht gezeichnet** aufgeführt. Das Modell wird beim Öffnen in den Ursprung verschoben, sodass ein Modell, das weit davon platziert ist, trotzdem in der Mitte des Bildschirms erscheint. `.ifczip` und `.ifcxml` öffnen sich nicht.

## Projekt- und Familiendateien

`.rvt`-Projekte, `.rte`-Projektvorlagen, `.rfa`-Familien und `.rft`-Familienvorlagen.

| Gelesen | Einzelheiten |
|---|---|
| Dateiangaben | Version und Build, Mehrbenutzerbetrieb, Pfad des Zentralmodells, Pfad der letzten Speicherung, Benutzername, Gebietsschema, Dokument-GUID |
| Projektangaben | Die eigenen Felder des Projekts (Name, Nummer, Auftraggeber, Adresse, Status …), ohne Vorgaben für neue Projekte |
| Familienangaben | Familienname, Kategorie, Version, letzte Aktualisierung und ihre Parameter nach Gruppen |
| Verknüpfungen | Die Liste der verknüpften Modelle, CAD-Verknüpfungen, Bilder und Schlüsseltabellen, auf die die Datei verweist |
| Vorschaubild | Das Miniaturbild, das in der Datei gespeichert ist |

Nicht gelesen: das 3D-Modell, Elemente, Ansichten, Blätter und Listen. Sie sind in einem undokumentierten Format gespeichert. BimCraft liest nur einige zehn Kilobyte aus jeder Datei, sodass die Dateigröße kaum eine Rolle spielt.

## .pln-, .pla-, .tpl- und .bpn-Projektdateien

Noch nicht gelesen: BimCraft sagt es, wenn Sie eine öffnen. Exportieren Sie IFC für das Modell und DWG für die Zeichnungen; siehe [.pln- und .pla-Projektdateien öffnen](topic:pln-project-files).

## DWG und DXF

| Gelesen | Einzelheiten |
|---|---|
| Bereiche | Modellbereich und jedes Blatt (Layout), in der Reihenfolge der Reiter |
| Ansichtsfenster | Die Ansichtsfenster jedes Blattes, mit ihrem Maßstab, ihrer Drehung und ihren eingefrorenen Layern |
| Layer | Name, Farbe, ein/aus, eingefroren, Plot-Kennzeichen und Linienstärke |
| Objekte | Linien, Polylinien, Bögen, Kreise, Ellipsen, Splines, Schraffuren und Volumenkörper, Text und mehrzeiliger Text, Blöcke und Attribute, Bemaßungen, Führungslinien und Multi-Führungslinien, Tabellen, Punkte, Bilder |
| Verknüpfte Zeichnungen | Gezeichnet dort, wo sie eingefügt sind, wenn ihre Dateien gefunden werden |
| Bilder | Gezeichnet aus den Bilddateien, wenn sie gefunden werden (PNG, JPEG, GIF, BMP, WebP; nicht TIFF) |
| Gerätekennzeichnungen | Kennzeichnungen von Küchengeräten (`KCL-ITEM`-Attribute) für die Geräteliste |

Alles andere wird unter **Noch nicht gezeichnet** gezählt, nie erraten. Geprüft sind DWG-Formate von AutoCAD 2000 bis 2018 (R13- und R14-Dateien werden ebenfalls angenommen, aber keine war im Testsatz; ältere DWG öffnen sich nicht); das Panel {{ui:Zeichnung}} zeigt den Formatcode (etwa AC1032). DXF-Dateien jeder Version öffnen sich, auch R12. Beide werden von den eigenen Lesern von BimCraft gelesen, in diesem Reiter. Eine geöffnete Zeichnung wird nie zurückgespeichert; die eigenen Grundrisse, Ansichten und Schnitte von BimCraft können als neue DWG- oder DXF-Dateien gespeichert werden: siehe [Einen Grundriss, eine Ansicht oder einen Schnitt als DWG oder DXF speichern](topic:save-dwg-dxf).

## In einem Ordner

| Art | Erweiterungen | Im Bericht |
|---|---|---|
| Modelle | `.rvt` `.rfa` `.rte` `.rft` | Gruppiert mit nummerierten Sicherungen, auf Zustand geprüft, Kartenangaben gelesen, Verknüpfungen geprüft |
| IFC | `.ifc` | Aufgelistet; öffnet sich in 3D |
| CAD | `.dwg` `.dxf` `.dgn` | Aufgelistet mit den Modellen, die sie verknüpfen; DWG und DXF öffnen sich in 2D, DGN nicht |
| Reste | `.dwl` `.dwl2` `.bak` `.err` `.log` `.tmp` `.sv$` `.ac$` `.lck` `.slog` | Aufgelistet unter **Beiseitegelegt** |
| Verwaltungsordner | `*_backup`, `*_log`, `Revit_temp`, versteckte Ordner | Aufgelistet unter **Beiseitegelegt**, nicht gelesen |

Siehe [Ordnerbericht: Rollen, Status und Verknüpfungen](topic:folder-roles).
