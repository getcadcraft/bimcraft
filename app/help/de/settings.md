---
title: Einstellungen von BimCraft
summary: Festlegen, ob Räume und Bereiche angezeigt werden, ob Kanten gezeichnet werden und in welcher Ansicht ein Modell öffnet, und mit eingeschaltetem Wandeinrasten beginnen.
keywords: Einstellungen, Voreinstellungen, Optionen, Bereiche, Räume, ifcspace, Kanten, Linien, Leistung, großes Modell, Startansicht, Kamera, Draufsicht, Wandeinrasten, Einrasten, Einstellungen durchsuchen, Einstellung finden
from: 0963875b
---

Öffnen Sie {{ui:Einstellungen}} über das Zahnrad in der Anwendungsleiste oder mit {{key:Mod+,}}. Der erste Reiter, {{ui:BimCraft}}, enthält die Einstellungen, die zu dieser App gehören; {{ui:Allgemein}} enthält die, die alle CadCraft-Apps gemeinsam haben (Design, Werkzeugleiste, Bereiche). Die Einstellungen von BimCraft gibt es nur in der App: Sie ändern sie hier, und dieser Browser merkt sie sich. {{ui:BimCraft-Einstellungen zurücksetzen}} unten im Dialog setzt sie und die gemeinsamen auf den Ausgangszustand zurück.

## Menüs, Tasten und Maus

Der Menüstil (die eigene Werkzeugleiste von BimCraft, eine Menüleiste im Stil einer Haus-Planungssoftware, ein BIM-Menüband oder eine Befehlszeile für Zeichnungen), Ihre eigenen Tasten und Menüs sowie das, was das Mausrad und die Maustasten tun. Siehe [Menüs, Tasten und Maus](topic:menus-keys-and-mouse).

## Wenn ein Modell geöffnet wird

- **Räume und Bereiche anzeigen** (zu Beginn aus): Räume und Bereiche sind durchsichtige Kästen, die die Wände dahinter verdecken können, deshalb starten sie ausgeblendet. Die Schaltfläche {{ui:Bereiche}} über dem Modell schaltet sie für das geöffnete Modell trotzdem ein und aus.
- **Kanten**: {{ui:Kanten an}} (der Start) zeichnet die Kantenlinien, die den Zeichnungscharakter geben. {{ui:Nur kleine Modelle}} zeichnet sie nur für Modelle mit weniger als 300.000 Dreiecken, was große Modelle schneller umschaltbar hält. {{ui:Kanten aus}} startet jedes Modell ohne sie. Die Schaltfläche {{ui:Kanten}} schaltet sie für das geöffnete Modell weiterhin um. Oberhalb von 1,5 Millionen Dreiecken sind Kanten immer aus.

## Zeichnungen öffnen in

Wie eine DWG- oder DXF-Zeichnung zuerst angezeigt wird: {{ui:3D (am schnellsten)}} (der Start) zeichnet auch eine große Zeichnung schnell, oder {{ui:Modell (2D)}} öffnet die flache Ansicht des Modellbereichs. Die Reiter über der Zeichnung wechseln jederzeit zwischen {{ui:Modell}}, den Blättern und {{ui:3D}}. Eine Zeichnung ohne etwas im Modellbereich oder ein Browser, der 3D nicht zeigen kann, öffnet immer in 2D.

## Startansicht

Die Kamera, mit der ein Modell öffnet: {{ui:Einpassen}} (der Start, das ganze Modell von einer Ecke aus), {{ui:Oben}}, {{ui:Vorne}} oder {{ui:Seite}}. Die Schaltflächen über dem Modell ändern die Ansicht jederzeit.

**Ein Gebäude, das auf seinem Grundstück gedreht ist**: Viele Modelle kommen mit dem Gebäude in einem Winkel zu den Achsen der Datei (bei Vermessungs- oder gemeinsamen Koordinaten). {{ui:Quadratisch zum Gebäude}} (der Start) zeigt ein solches Gebäude quadratisch: {{ui:Einpassen}}, {{ui:Oben}}, {{ui:Vorne}}, {{ui:Seite}}, die Flächen des Ansichtswürfels und jeder neue Schnitt folgen seinen Wänden, und der Kompass des Ansichtswürfels zeigt weiterhin nach Norden des Modells. {{ui:Wie auf dem Grundstück platziert}} behält die Achsen der Datei bei. Ein Gebäude, dessen Wände entlang der Achsen verlaufen, sieht in beiden Fällen gleich aus.

## Einrasten

{{ui:Einrasten}} legt fest, worauf der Zeiger im Grundriss einrastet, in jedem Werkzeug: jede Art des Einrastens (Enden, Mitten, Zentren, Kreuzungen, senkrecht, nächster Punkt, Kanten von Türen und Fenstern, Raster, gescannte Punkte) an oder aus, die Winkelschrittweite, die Längenschrittweite, die Namen der Arten neben den Markierungen und ob die Verfolgung beim Start eingeschaltet ist. Jede Zeile kann **Die Studio-Einstellung verwenden** (aus {{ui:Global}}, {{ui:Einrasten}}) oder einen eigenen Wert haben. Siehe [Einrasten](topic:snapping).

## Bibliothekselemente platzieren

**Mit eingeschaltetem Wandeinrasten starten** (zu Beginn aus): Wenn das Platzieren oder Einfügen eines Bibliothekselements beginnt, rastet seine Rückseite an der nächsten Wand ein und zeigt zum Raum. {{key:Tab}} oder {{ui:Wandeinrasten}} in der Platzierungsleiste schaltet es für den Moment aus. Ein Geschoss ohne Wände startet ohne es.

## Schnittkasten

{{ui:Raum um die Auswahl}} gibt an, wie viel Platz {{ui:Schnittkasten um die Auswahl}} auf jeder Seite der gewählten Elemente lässt, in Millimetern: zu Beginn 300, bis 5000. Siehe [Eine IFC-Datei mit einer Schnittebene schneiden](topic:section-plane).

## Standort

{{ui:Breiten- und Längengrad in}} wählt das System, in dem {{ui:Messen}} › {{ui:Standort}} Breiten- und Längengrade angibt: WGS 84 (EPSG:4326, der Start, wie GPS und Webkarten es verwenden), {{ui:Das eigene Bezugssystem der Datei}} oder eines von ETRS89, NAD83, GDA94, GDA2020, NZGD2000, JGD2011 und CGCS2000. Das eigene Kartensystem und Bezugssystem der Datei werden immer ebenfalls angezeigt. Siehe [Abstände, Flächen und Standorte in 3D messen](topic:measure).

## Eckanzeige

Was in der unteren rechten Ecke der 3D-Ansichten steht (ein IFC-Modell und eine auf 3D geschaltete Zeichnung): {{ui:Ansichtswürfel}} (der Start), {{ui:Achsensymbol}} (ein kleines X, Y und Z) oder {{ui:Keines}}. Die Änderung wirkt sofort. Die 2D-Zeichnungsansicht zeigt nie eine.

Am Ansichtswürfel klicken Sie auf eine Fläche, eine Kante oder eine Ecke, um von dieser Seite zu sehen, ziehen den Würfel, um ihn zu drehen, ziehen den Ring, um ihn zu wenden, und klicken auf das Haus für die Startansicht.

## Ihr Name bei Problemen

Angemeldet tragen Probleme den Namen Ihres Kontos, und BimCraft fragt nichts ab: Dieser Teil zeigt {{ui:Aus Ihrem Konto (<name>)}}. {{ui:Anderen Namen verwenden}} öffnet ein Feld für einen anderen Namen, der gilt, bis Sie {{ui:Meinen Kontonamen verwenden}} wählen. Abgemeldet fragt das Formular für Probleme wie bisher nach einem Namen. Siehe [Probleme und BCF-Dateien](topic:issues-bcf).

## Assistenten

**KI-Assistenten und Skripte BimCraft verwenden lassen** (zu Beginn aus) erlaubt einem Assistenten auf Ihrem Computer, über CadCraft Studio das geöffnete Modell zu erreichen: **Lesen** findet Elemente und liest ihre Eigenschaften, **Ansicht ändern** isoliert, blendet aus und blendet ein. **Aktivität** listet seine Aufrufe. Siehe [Einen KI-Assistenten mit Ihrem Modell arbeiten lassen](topic:assistants).

:::note
Die übrigen Einstellungen gelten, wenn ein Modell geöffnet wird oder das Platzieren beginnt. Ein bereits geöffnetes Modell behält sein Aussehen, bis Sie die Schaltflächen der Werkzeugleiste benutzen oder es erneut öffnen.
:::

## Einstellungen durchsuchen

Geben Sie in das Feld **Einstellungen durchsuchen** oben in {{ui:Einstellungen}} ein (oder drücken Sie {{key:Ctrl+F}}, während die Einstellungen offen sind), um eine Einstellung zu finden, ohne zu wissen, in welchem Reiter oder Abschnitt sie liegt. Die Suche sieht auf den Namen der Einstellung, ihren Hilfetext und den Namen des Abschnitts, in dem sie liegt, in beiden Reitern. Jedes Wort, das Sie eingeben, engt die Liste ein; ein Abschnitt, dessen eigener Name passt, zeigt alles darin. Während Sie suchen, weicht die Liste der Abschnitte zurück, und jeder Treffer wird nacheinander gezeigt, wobei zusammenklappbare Teile mit einem Treffer geöffnet sind. Passt nichts, zeigen die Einstellungen „Keine Einstellung passt“. Drücken Sie {{key:Esc}}, um das Feld zu leeren (drücken Sie es erneut, um die Einstellungen zu schließen), oder wählen Sie einen Reiter, um zur normalen Ansicht zurückzukehren.

## Siehe auch

- [Kopieren, Einfügen und Duplizieren von Bibliothekselementen](topic:copy-paste)
- [Ausstattung und Möbel aus der Bibliothek platzieren](topic:place-from-library)
- [Der Bildschirm von BimCraft](topic:workspace)
- [Einen KI-Assistenten mit Ihrem Modell arbeiten lassen](topic:assistants)
