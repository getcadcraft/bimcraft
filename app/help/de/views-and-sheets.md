---
title: Ansichten, Sichtbereiche und eigene Blätter
summary: Jeden Grundriss, jede Ansicht, jeden Schnitt, jede 3D-Ansicht, Liste und jedes Blatt im Projektbrowser finden, festlegen, wie jeder Grundriss geschnitten wird und was er zeigt, Detailausschnitte machen, Linien und Schraffuren in einer Ansicht zeichnen, Einstellungen in Ansichtsvorlagen halten und eigene Blätter anordnen.
keywords: nur Beschriftungen, Beschriftungen prüfen, Modell abblenden, Modell ausblenden, Beschriftungen isolieren, Detailausschnitt, Detailansicht, vergrößerter Grundriss, Zeichnen, Detaillinien, Zeichenlinien, Schraffur, Schraffurbereich, gefüllter Bereich, Füllmuster, Deckenspiegel, RCP, Deckenraster, Leuchten, Projektbrowser, Ansichten, Sichtbereich, Zuschnitt, Zuschnittbereich, Ansichtsmaßstab, Unterlage, anderes Geschoss zeigen, Halbton, Schnittebene, Schnitthöhe, oben, unten, Sichttiefe, Sichtbarkeit, Kategorien, in Ansicht ausblenden, Ansichtsvorlage, Vorlagen, Blatt, Blätter, Schriftfeld, Ansichtsfenster, Maßstab, Blätter anordnen, Layout, PDF, Grundrisseinstellungen, Browser
from: 5b2f8442
---

## Was Sie tun

Arbeiten Sie so, wie BIM-Projekte organisiert sind: jede Ansicht in einer Liste, jeder Grundriss dort geschnitten, wo Sie ihn wollen, dieselben Einstellungen für mehrere Grundrisse über eine Vorlage und Blätter, die Sie selbst anordnen.

## Der Projektbrowser

1. Schalten Sie {{ui:Zeichnen}} ein. Der linke Bereich hat einen {{ui:Projektbrowser}} unter den Modellen.
2. Er listet auf:
   - **Grundrisse**: jedes Geschoss. Klicken Sie auf einen, um seinen Grundriss zu sehen. Der Schieberknopf daneben legt seinen Sichtbereich fest (unten). Ein Grundriss, der einer Vorlage folgt, zeigt den Namen der Vorlage.
   - **Deckenspiegel**: der Deckenspiegel jedes Geschosses (unten).
   - **Detailausschnitte**: jeder Detailausschnitt mit der Ansicht, auf der er gezeichnet ist, und {{ui:Neuer Detailausschnitt}}. **Fehlend** listet Detailausschnitte auf, deren Ansicht nicht mehr da ist.
   - **Ansichten** und **Schnitte**: die vier Seiten und jede Schnittlinie. Klicken Sie auf eine, um sie als Ansicht im selben Zeichnungsbereich zu öffnen, in dem die Grundrisse erscheinen, so wie ein Grundriss sich öffnet. Die geöffnete ist als aktuell markiert, und ein Klick auf eine Grundrisszeile bringt Sie zurück zum Grundriss. Der Zeichnungssatz (die Blätter, auf denen diese Ansichten gezeichnet werden) hat seine eigene Schaltfläche {{ui:Zeichnungssatz…}} unter **Blätter**. Siehe [Ansichten und Schnitte bearbeiten](topic:edit-in-elevations).
   - **3D-Ansichten**: die Ansichten, die Sie mit {{ui:Ansichten}} gespeichert haben.
   - **Listen**: Klicken Sie auf eine, um sie unter dem Grundriss anzuzeigen.
   - **Blätter**: die Blätter, die Sie erstellt haben, {{ui:Neues Blatt}}, und {{ui:Zeichnungssatz…}} für den ganzen Satz aus dem Modell.
   - **Ansichtsvorlagen**, mit {{ui:Neue Vorlage}}, und **Verknüpfungen** (die verknüpften Modelle).
   - Viele Ansichten? Halten Sie sie in eigenen Ordnern mit {{ui:Nach Ordner}} (siehe Eigene Ordner, unten).

## Den Sichtbereich eines Grundrisses festlegen

1. Klicken Sie auf den Schieberknopf neben einem Geschoss unter **Grundrisse**.
2. Legen Sie die Höhen fest, über diesem Geschoss:
   - **Schnitt bei**: wo der Grundriss durch Wände, Türen und Fenster schneidet (1200 mm, etwa 4 ft, wenn Sie es nicht ändern).
   - **Oben**: Dinge über dem Schnitt und unter der Oberkante werden gestrichelt gezeichnet (ein hoher Schrank, ein Balken). Lassen Sie es leer für die Höhe des Geschosses.
   - **Unten** und **Tiefe unter Unten**: Dinge, die tiefer als der Schnitt liegen, werden in dünnen Linien bis nach unten und so weit darunter gezeichnet.
3. Wählen Sie unter **In diesem Grundriss angezeigt** ab, was dieser Grundriss weglässt: Möbel, Räume, Stützen und so weiter.
4. Um einzelne Elemente wegzulassen: Wählen Sie sie im Grundriss oder in der 3D-Ansicht, öffnen Sie den Dialog und klicken Sie auf {{ui:Auswahl hier ausblenden}}. {{ui:Alle anzeigen}} bringt sie zurück.
5. Klicken Sie auf {{ui:Diese Einstellungen verwenden}}.

Der Grundriss wird sofort neu geschnitten, und der Zeichnungssatz und Ihre Blätter folgen ihm. Der Schnitt einer Punktwolke folgt ebenfalls der Schnitthöhe.

## Einen Grundriss zuschneiden, ihm einen Maßstab geben, ein anderes Geschoss darunter zeigen

Alle drei stehen im selben Dialog (der Schieberknopf neben einem Geschoss):

- **Maßstab**: der Maßstab, in dem der Grundriss gedruckt wird ({{ui:Drucken}} in der Leiste des Grundrisses) und auf einem Blatt erscheint. **Einpassen** wählt den größten Standardmaßstab, der passt.
- **Zuschnittbereich**: Klicken Sie auf {{ui:Im Grundriss zeichnen…}}, dann auf eine Ecke und die gegenüberliegende Ecke im Grundriss ({{key:Esc}} hört auf). Der Grundriss außerhalb des Bereichs wird auf dem Bildschirm verschleiert, und Sie können dort trotzdem arbeiten; gedruckt, auf Blättern und im Zeichnungssatz zeigt der Grundriss nur, was innerhalb liegt. {{ui:Leeren}} entfernt den Zuschnitt. {{ui:Einpassen}} passt auf den Zuschnitt.
- **Unterlage**: wählen Sie ein anderes Geschoss. Seine Wände, geschnittenen Elemente, Türen und Fenster werden hell unter diesem Grundriss gezeichnet, um Dinge auf das Geschoss darunter oder darüber auszurichten. Sie können sie hier nicht wählen, und sie werden hellgrau gedruckt.

Eine Ansichtsvorlage führt den Maßstab mit den Höhen und Kategorien. Zuschnittbereich und Unterlage gehören immer zu dem einen Grundriss.

## Der Deckenspiegel eines Geschosses

Jedes Geschoss hat einen Deckenspiegel neben seinem Grundriss: den Grundriss von unten gesehen, zum Auslegen der Decken und dessen, was daran hängt.

1. Klicken Sie unter **Deckenspiegel** im Browser auf das Geschoss oder wählen Sie {{ui:Deckenspiegel}} neben dem Geschoss in der Leiste des Grundrisses.
2. Die Wände werden auf 2300 mm (etwa 7'-6") geschnitten. Gezeichnet wird, was über diesem Schnitt und unter der Höhe des Geschosses liegt: Decken mit ihrem Raster und einer Höhenmarkierung (`CLG 2438`), Leuchten, Balken. Türen, Fenster und was unter dem Schnitt liegt, werden weggelassen.
3. Um eine Decke zu machen, verwenden Sie {{ui:Decke}} wie im Grundriss, dann wählen Sie sie und wählen Sie ihr **Muster** unter Eigenschaften. Siehe [Räume, Böden, Decken und Dächer](topic:floors-and-roofs).
4. Um eine Leuchte daran aufzuhängen, platzieren Sie das Element aus der Bibliothek, während der Deckenspiegel angezeigt wird: Es kommt unter **An der Decke**. Siehe [Ausstattung und Möbel aus der Bibliothek platzieren](topic:place-from-library).
5. Der Schieberknopf neben einem Deckenspiegel legt seinen Schnitt und seine Oberkante, Maßstab, Kategorien, Zuschnittbereich und Unterlage fest, wie bei einem Grundriss. Deckenspiegel nehmen keine Ansichtsvorlage.

Er wird genauso herum gezeichnet wie der Grundriss (ein gespiegelter Plan, kein Spiegelbild). Eine Decke, die niedriger als der Schnitt liegt, wird nicht gezeichnet: Senken Sie den Schnitt für den Deckenspiegel dieses Geschosses. Deckenspiegel kommen wie Grundrisse auf Ihre eigenen Blätter; der Zeichnungssatz fügt sie nicht von selbst hinzu.

## Einen Detailausschnitt machen

Ein Detailausschnitt zeigt einen Teil eines Grundrisses größer, in seinem eigenen Maßstab, als eigene Ansicht: eine Küche, eine Treppe, eine Wandecke.

1. Zeigen Sie den Grundriss, den Deckenspiegel oder den Detailausschnitt, zu dem er gehört.
2. Wählen Sie {{ui:Beschriften}} › {{ui:Detailausschnitt}} in der Leiste des Grundrisses (oder {{ui:Neuer Detailausschnitt}} im Browser), dann klicken Sie auf eine Ecke des Bereichs und die gegenüberliegende Ecke. {{key:Esc}} hört auf.
3. Der Detailausschnitt wird im Maßstab 1:20 (1/2" = 1'-0" in Fuß und Zoll) erstellt. Sein Rechteck und eine runde Markierung werden im Grundriss gezeichnet.
4. Klicken Sie mit {{ui:Wählen}} auf die Markierung oder auf den Detailausschnitt im Browser, um ihn zu öffnen: Der Grundriss zeigt nur diesen Bereich, im Maßstab des Detailausschnitts. Die Leiste sagt {{ui:Detailausschnitt:}} und seinen Namen; {{ui:Nach oben}} geht zurück zur Ansicht, auf der er gezeichnet ist.
5. Der Schieberknopf neben ihm (im Browser oder auf der Leiste) benennt ihn um, ändert seinen Maßstab, zeichnet sein Rechteck neu oder löscht ihn.

Ein Detailausschnitt zeigt, was seine Ansicht zeigt: denselben Schnitt, dieselben Kategorien, die Decken eines Deckenspiegels. Ein Detailausschnitt eines Detailausschnitts funktioniert genauso. Setzen Sie einen Detailausschnitt wie einen Grundriss auf ein Blatt; seine Markierung sagt dann, wo er ist (`1 / A-501`: die erste Ansicht auf dem Blatt A-501). {{ui:Drucken}} in einem Detailausschnitt druckt nur diesen Bereich in seinem Maßstab.

Das Löschen eines Detailausschnitts löscht auch die Detailausschnitte, die in ihm gezeichnet sind, und die Linien und Schraffuren, die in ihnen liegen (Sie werden vorher gefragt). Wird das Geschoss gelöscht, auf dem ein Detailausschnitt gezeichnet ist, bleibt der Detailausschnitt unter **Fehlend**, bis Sie ihn löschen, und die Blätter, auf denen er liegt, melden ihn als fehlend.

## Linien und Schraffuren in einer Ansicht zeichnen

Zeichnen ist 2D-Arbeit, die nur zu einer Ansicht gehört: Notizen in Linien, eine schraffierte Fläche aus Beton oder Erde, ein gefüllter Bereich. Sie ist nie in der 3D-Ansicht und nie in einem anderen Grundriss.

1. Zeigen Sie den Grundriss, den Deckenspiegel oder den Detailausschnitt, in dem Sie zeichnen wollen.
2. Wählen Sie aus {{ui:Beschriften}} in der Leiste des Grundrisses:
   - {{ui:Linie}}: klicken Sie, wo sie beginnt und endet. Die nächste Linie beginnt, wo die letzte endete; {{key:Enter}} beginnt neu.
   - {{ui:Polylinie}}: klicken Sie ihre Punkte an; {{key:Enter}} oder ein Doppelklick beendet sie, ein Klick auf ihren ersten Punkt schließt sie.
   - {{ui:Rechteck}}: zwei gegenüberliegende Ecken.
   - {{ui:Schraffurbereich}}: wählen Sie das **Muster** (Voll, Diagonal, Kreuzschraffur, Beton, Dämmung, Erde) und seinen Maßstab in der Leiste, dann klicken Sie die Ecken an; {{key:Enter}}, ein Doppelklick oder ein Klick auf die erste Ecke schließt ihn. Mit angehaktem {{ui:Raum füllen}} schraffiert ein Klick in einem Raum dessen Umriss.
3. Punkte rasten wie bei Wänden ein; {{key:Shift}} hält eine Linie rechtwinklig, und Sie können eine Länge eingeben wie bei Wänden. {{key:Backspace}} nimmt den letzten Punkt zurück.

Wählen Sie eine Linie oder eine Schraffur mit {{ui:Wählen}} im Grundriss. Eigenschaften ändert das Muster und den Maßstab einer Schraffur und hat {{ui:Verschieben…}} (klicken Sie auf den Punkt, von dem aus verschoben wird, dann wohin er soll). {{key:Delete}} löscht sie. Jede Linie, Schraffur und Änderung ist ein Schritt.

Linien und Schraffuren werden mit dem Grundriss gedruckt, kommen mit ihm auf Ihre Blätter und sind im Zeichnungssatz. Deaktivieren Sie **Beschriftungen** in einem Sichtbereich, um sie aus dieser Ansicht herauszulassen.

## Treppen in einer Ansicht

Die Einstellungen eines Grundrisses haben **Treppen in dieser Ansicht**: Umriss, einfach, vollständig oder nach Maßstab, mit Auftrittsnummern und einer Bruchlinie. Siehe das Thema Treppen und Geländer, Abschnitt Wie Treppen in einer Ansicht gezeichnet werden.

## Die Beschriftungen einer Ansicht prüfen

Bevor Sie einen Grundriss herausgeben, können Sie das Modell einen Moment aus dem Weg räumen und sich ansehen, was darauf geschrieben steht: jede Tür hat ihre Markierung, keine Bemaßung ist doppelt, die Notiz steht, wo sie stehen soll.

1. Zeigen Sie den Grundriss, den Deckenspiegel oder den Detailausschnitt.
2. Wählen Sie neben der Art der Ansicht **Nur Beschriftungen**: **Modell abgeblendet** zeichnet Wände, Türen, Füllungen und Linien in einem hellen Grau und lässt Beschriftungen voll; **Modell ausgeblendet** zeichnet kein Modell. Rasterköpfe und die Marken von Schnitten, Ansichten und Detailausschnitten bleiben in beiden. Ein Banner auf dem Grundriss sagt „Nur Beschriftungen“ und hat {{ui:Ausschalten}}.
3. Wählen Sie eine Art, um nur eine Sache anzusehen: **Alle Beschriftungen**, **Nur Bemaßungen**, **Nur Kennzeichnungen** (Raumkennzeichnungen), **Nur Notizen** oder **Nur Markierungen**.
4. Halten Sie {{key:Shift}} und ziehen Sie über den Grundriss, um Bemaßungen und Notizen in das Feld zu nehmen; ein Klick nimmt eine. Es werden nur Beschriftungen genommen, solange der Schalter an ist. {{key:Delete}} löscht sie, und {{key:Ctrl}}+{{key:Z}} bringt sie zurück.

Der Schalter gilt nur für diese Sitzung und diese Ansicht. Er wird weder in der Datei, in einer Kopie der Ansicht noch in einer Ansichtsvorlage gespeichert, und er ändert nicht, was die Ansicht weglässt: **Ausschalten** gibt den Grundriss genau so zurück, wie er war. Eine Ansicht, die Beschriftungen in ihrem Bereich weglässt, sagt es auf dem Banner; **Zur Prüfung anzeigen** zeigt sie, bis Sie ausschalten, ohne die Einstellungen der Ansicht zu ändern.

{{ui:Drucken}} mit eingeschaltetem Schalter fragt zuerst: **Wie angezeigt drucken** oder **Ganze Ansicht drucken**. Blätter verwenden immer die ganze Ansicht. Detaillinien und Schraffuren werden mit dem Modell gezeichnet, also nimmt Modell ausgeblendet sie ebenfalls heraus.

## Die Einstellungen in einer Ansichtsvorlage halten

1. Klicken Sie im Browser auf {{ui:Neue Vorlage}} oder in der Sichtbereichs-Einstellung eines Grundrisses auf {{ui:Als Vorlage speichern…}} (dieser Grundriss verwendet sie dann).
2. Geben Sie ihr einen Namen, legen Sie die Höhen und Kategorien fest und klicken Sie auf {{ui:Vorlage speichern}}.
3. Wählen Sie in der Sichtbereichs-Einstellung eines beliebigen Grundrisses die Vorlage. Der Grundriss übernimmt ihre Höhen und Kategorien; ändern Sie die Vorlage, um jeden Grundriss zu ändern, der sie verwendet. Elemente, die Sie einzeln ausgeblendet haben, bleiben in ihrem eigenen Grundriss ausgeblendet.
4. Klicken Sie im Browser auf eine Vorlage, um sie zu ändern, umzubenennen oder zu löschen. Das Löschen lässt ihre Grundrisse mit ihren Einstellungen als eigene zurück.

## Ein eigenes Blatt anordnen

1. Klicken Sie auf {{ui:Neues Blatt}}. Geben Sie seine Nummer und seinen Titel ein und wählen Sie das Papier.
2. Klicken Sie neben einem Grundriss, Deckenspiegel, Detailausschnitt, einer Ansicht, einem Schnitt oder einer Liste auf {{ui:Hinzufügen}}. Er landet in der Mitte des Blatts.
3. Ziehen Sie ihn dorthin, wo er hingehört. Wenn er gewählt ist, wählen Sie einen **Maßstab**, oder lassen Sie ihn beim eigenen Maßstab des Grundrisses (wenn er einen hat), sonst beim Maßstab, der ein Drittel des Blatts füllt. {{ui:Vom Blatt nehmen}} entfernt ihn.
4. Klicken Sie auf {{ui:Blatt speichern}}. Es steht unter **Blätter**; klicken Sie darauf, um es später zu ändern.
5. {{ui:Als PDF herunterladen}} speichert dieses Blatt als eine Seite.

### Eigene Ordner

Ein Projekt mit vielen Ansichten kann sie in Ordnern zusammenhalten, die Sie benennen: den Genehmigungssatz, die Küchenansichten, Phase 2. Ein Ordner kann jede Art von Ansicht enthalten, und die Listen nach Art bleiben wie sie sind.

- Schalten Sie den oberen Teil des Projektbrowsers zwischen {{ui:Nach Art}} und {{ui:Nach Ordner}} um. Die Wahl wird in diesem Browser gehalten. Nach Ordner zeigt zuerst Ihre Ordner, dann **Nicht in einem Ordner** mit den übrigen Ansichten, nach Art aufgelistet.
- {{ui:Neuer Ordner}} (oder Rechtsklick) fragt nach einem Namen von 1 bis 60 Zeichen. Ordner gehen höchstens **drei Ebenen tief**, und ein Projekt hat bis zu 200.
- **Ziehen** Sie eine Ansichtszeile auf einen Ordner, um sie hineinzulegen. Eine Ansicht liegt höchstens in einem Ordner. Ziehen Sie auf eine andere Ansicht in einem Ordner, um sie davor oder danach einzuordnen, und ziehen Sie einen Ordner, um ihn neu zu ordnen oder zu verschachteln. Ziehen Sie eine Ansicht auf **Nicht in einem Ordner**, um sie herauszunehmen.
- **Rechtsklick** auf eine Ansichtszeile (auch bei Nach Art) für {{ui:In Ordner verschieben}}: Der Ordner, in dem sie liegt, ist angehakt. Dasselbe Menü hat {{ui:Nach oben}} und {{ui:Nach unten}}; {{key:Alt+Up}} und {{key:Alt+Down}} tun das über die Tastatur.
- **Benennen** Sie einen Ordner direkt mit {{key:F2}} oder über sein Menü um. **Löschen** eines Ordners fragt zuerst und sagt, dass seine Ansichten bleiben: Sie gehen zurück nach **Nicht in einem Ordner**, und eine Ansicht wird nie mit ihrem Ordner gelöscht. {{ui:Rückgängig}} bringt den Ordner mit seinem Inhalt zurück.
- Das Menü eines Ordners hat {{ui:Alle Ansichten öffnen}} (mit eingeschalteten Ansichtsreitern je ein Reiter; ohne sie öffnet die erste, und die Statuszeile nennt die übrigen) und {{ui:Alle auf einem neuen Blatt platzieren}}, das ein neues Blatt mit den Ansichten des Ordners öffnet. Dazu gehören die Ansichten in seinen Unterordnern.
- Eine Ansicht, die Sie duplizieren, landet im selben Ordner wie die Ansicht, von der sie stammt. Eine Ansicht, die Sie löschen, verlässt ihren Ordner.
- Ordner sind Baumelemente mit einem Aufklappzustand: Verwenden Sie die Pfeiltasten, um zwischen den Zeilen zu wechseln, Rechts und Links, um einen Ordner zu öffnen und zu schließen.
- Ordner werden mit den Ansichten in der Projektdatei gehalten, sodass sie beim Öffnen wiederkommen; ältere Dateien öffnen ohne Ordner. Sie sind nur für Ansichten; Blätter und Ordner, die sich nach einer Regel selbst füllen, sind noch nicht umgesetzt.

### Eine auf einem Blatt platzierte Ansicht öffnen

- **Doppelklicken** Sie auf eine platzierte Ansicht im Blatteditor (oder wählen Sie sie und drücken Sie Enter), um sie zu öffnen. Ein Ziehen verschiebt sie und öffnet sie nie.
- **Rechtsklick** darauf für {{ui:Ansicht öffnen}} oder {{ui:Alle Ansichten dieses Blatts öffnen}}. Im Projektbrowser öffnet die kleine Schaltfläche an der Zeile eines Blatts, {{ui:Ansichten öffnen}}, dasselbe.
- Mit eingeschalteten Ansichtsreitern öffnet jede Ansicht in einem eigenen Reiter; ohne sie öffnet die erste, und die Statuszeile nennt die anderen.
- Eine platzierte Liste öffnet die Liste. Ein Schriftfeld, ein Bild oder ein Notizfeld hat keine Ansicht, und die Statuszeile sagt es.
- Der Blatteditor schließt, um die Ansicht zu zeigen: Änderungen am Blatt, die Sie nicht gespeichert haben, bleiben nicht erhalten. Das Öffnen einer Ansicht ändert nichts am Modell und fügt keinen Schritt im Rückgängig hinzu.
- **Auf Blatt**: Eine geöffnete Ansicht, die auf einem Blatt platziert ist, zeigt {{ui:Auf Blatt A-101}} über sich (mehrere Blätter: eine kurze Liste). Klicken Sie darauf, um dieses Blatt zu öffnen; der Rahmen der Ansicht blinkt.

## Was Sie sehen sollten

- Grundrisse, geschnitten auf Ihren Höhen, mit dem, was über dem Schnitt liegt, gestrichelt, und dem, was Sie abgewählt haben, weggelassen.
- Ein zugeschnittener Grundriss, auf dem Bildschirm außerhalb seines Bereichs verschleiert und auf dem Papier darauf geschnitten, im Maßstab, den Sie ihm gegeben haben.
- Ein Deckenspiegel mit den Rastern der Decken und Höhenmarkierungen und den Leuchten an der Decke.
- Detailausschnitte mit ihrem Rechteck und ihrer Markierung auf dem Grundriss, jeder öffnet in seinem eigenen Maßstab.
- Linien und Schraffuren nur in der Ansicht, in der Sie sie gezeichnet haben.
- Ihre Blätter, jedes Mal aus dem Modell neu gezeichnet, wenn Sie sie öffnen, sodass sie immer dazu passen. Eine Ansicht, deren Geschoss oder Schnittlinie gelöscht wurde, wird gemeldet, nicht gezeichnet.
- Jede Änderung hier ist ein Schritt: {{key:Mod+Z}} nimmt sie zurück.

:::note
All dies wird in der IFC-Datei als Eigenschaftssätze gehalten, die andere Programme in Ruhe lassen: der Sichtbereich und der Deckenspiegel jedes Geschosses am Geschoss, die Vorlagen, die Detailausschnitte und Ihre Blätter am Projekt. Linien und Schraffuren sind IFC-Beschriftungen in ihrem Geschoss, sodass andere Programme sie als 2D-Kurven und schraffierte Flächen sehen (in deren eigener Zeichnung jedes Musters), aber nicht, zu welcher Ansicht sie gehören.
:::

:::tip
Andere BIM-Programme nennen den Schnitt Sichtbereich oder Schnittebene, Vorlagen Ansichtsvorlagen, Zeichenlinien Detaillinien und Schraffurbereiche gefüllte Bereiche. Die Ideen sind dieselben; die Ansichtseinstellungen wandern nicht zu ihnen.
:::
