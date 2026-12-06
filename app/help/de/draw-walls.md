---
title: Wände zeichnen
summary: Wände im Grundriss eines Geschosses zeichnen, indem Sie ihre Ecken anklicken oder Längen eingeben; die Ecken verbinden sich selbst, und die Wände werden als IFC gespeichert.
keywords: Verfolgung, Objektfang-Verfolgung, otrack, F11, gekrümmt, Bogen, Ortungslinie, Ausrichtung, Wand, Wände, zeichnen, Grundriss, Etagenplan, Raum, Ecke, verbinden, Wandtyp, 2x6, 2x4, Hohlblock, Beton, Höhe, Geschoss, Geschosse, Ebene, eingegebene Länge, Ortho, Fang
from: 5947040b
---

## Was Sie tun

Zeichnen Sie die Wände eines Gebäudes im Grundriss jedes Geschosses. Klicken Sie, wo eine Wand beginnt, und dann auf jede Ecke; BimCraft verbindet die Ecken für Sie, gibt jeder Wand ihre Schichten (Verkleidung, Beplankung, Ständer, Gipskarton …) und führt sie bis zum darüberliegenden Geschoss. Die 3D-Ansicht zeigt die Wände, während Sie zeichnen.

## Den Grundriss öffnen

1. Beginnen Sie ein neues Gebäude ([Ein neues Gebäude beginnen](topic:start-a-new-building)) oder öffnen Sie ein IFC-Modell.
2. Klicken Sie in der Werkzeugleiste auf {{ui:Zeichnen}}. Ein neues Gebäude öffnet sich mit ihm bereits eingeschaltet.
3. Der Grundriss eines Geschosses erscheint links und die 3D-Ansicht rechts. Wählen Sie das Geschoss in der Liste oben am Grundriss oder mit dem runden Knopf daneben im Bereich {{ui:Geschoss}}.
4. {{ui:Grundriss}}, {{ui:Teilen}} und {{ui:3D}} sind Werkzeuge in der Zeile {{ui:Ansicht}} der Werkzeugleiste (die Befehle PLAN, SPLIT und die Tasten funktionieren wie bisher). Verwenden Sie {{ui:Grundriss}} für den Grundriss allein, {{ui:Teilen}} für beide, {{ui:3D}}, um den Grundriss zu schließen. Ist das Fenster schmal (oder die Oberfläche groß eingestellt), setzt {{ui:Teilen}} den Grundriss über die 3D-Ansicht statt daneben.

Der Grundriss schneidet das Geschoss 4'-0" (1200 mm) über seinem Boden, wie ein Grundriss es tut. Scrollen Sie zum Zoomen, ziehen Sie mit der mittleren oder rechten Taste (oder halten Sie {{key:Space}} und ziehen), um zu verschieben; mit eingeschaltetem {{ui:Wählen}} verschiebt auch ein einfaches Ziehen. {{key:F}} bei Zeiger über dem Grundriss passt ihn ein.

## Einen Raum zeichnen

1. Klicken Sie auf {{ui:Wand}} (oder drücken {{key:W}}).
2. Wählen Sie den Wandtyp in der ersten Liste, zum Beispiel **Außen 2×6** oder **Innen 2×4**.
3. Wählen Sie ihre Höhe: **Bis zum darüberliegenden Geschoss** (die Wand folgt diesem Geschoss, wenn es sich verschiebt), **Bis** ein höheres Geschoss für eine Wand, die durch mehrere Geschosse läuft (eine Treppenhalle, ein Raum mit doppelter Höhe, ein hoher Giebel), oder **Feste Höhe** und geben Sie sie ein. Eine solche Wand gehört zu dem Geschoss, auf dem Sie sie gezeichnet haben; die Grundrisse der Geschosse, die sie durchläuft, zeigen sie heller, die Räume dort schließen an sie an, und Sie können Türen und Fenster aus diesen Grundrissen in sie klicken (eine Tür steht auf dem Boden dieses Geschosses). Um die Wand selbst zu verschieben oder umzuformen, gehen Sie in das Geschoss, auf dem sie beginnt.
4. Klicken Sie, wo die erste Wand beginnt.
5. Klicken Sie auf jede Ecke. Jeder Klick macht eine Wand; die nächste beginnt, wo die letzte endete. Länge und Winkel werden neben dem Zeiger angezeigt.
6. Klicken Sie wieder auf den ersten Punkt, um den Raum zu schließen. Die Statuszeile sagt, wie viele Wände der Raum hat, und im Modus Mittellinie erhält jede Wand ihre Außenschicht auf der Außenseite des Raumes.
7. Drücken Sie {{key:Esc}} (oder klicken Sie rechts, oder doppelklicken), um ohne Schließen aufzuhören.

Die Ecken verbinden sich selbst: Zwei Wände treffen sich auf Gehrung, eine Wand, die an einer anderen endet, hält an deren Fläche (ein T), und drei oder mehr Wände an einem Punkt teilen sich die Ecke. Wände, die einander kreuzen, bleiben, wie sie sind.

Einen ganzen Raum auf einmal: Öffnen Sie {{ui:Formen}} für ein Rechteck, ein gedrehtes Rechteck, ein Polygon, Bögen, Wände auf gewählten Linien oder um einen Umriss (siehe [Wandformen, Teilen, Versetzen, Strecken und Sperren](topic:wall-tools)).

## Den Zeichenbezug wählen

Wählen Sie **Mittellinie**, **Innenseite** oder **Außenseite**, bevor Sie das erste Mal klicken. Mit gewählter Seite beschreiben Ihre Klicks und eingegebenen Längen diese Seite; BimCraft versetzt die Wandmittellinie um die halbe Gesamtdicke und verbindet aufeinanderfolgende Ecken. Wählen Sie **Außen links** oder **Außen rechts** relativ zur Zeichenrichtung. Für einen geschlossenen Umriss gegen den Uhrzeigersinn ist die Außenseite rechts; im Uhrzeigersinn links. Bei **Innenseite** geht der Körper der Wand auf die Außenseite Ihrer Linie, bei **Außenseite** auf die andere Seite. Die Zeichnung über die Fläche behält Ihre gewählte Außenseite, wenn Sie die Schleife schließen. Auf der Mittellinie übernehmen Wände, die keinen Raum schließen, die Außenseite, die Sie gewählt haben; wenn Sie einen Raum schließen, setzt sich die Außenseite jeder Wand von selbst auf die Außenseite des Raumes, egal in welche Richtung Sie gezeichnet haben.

Wenn Sie den Wandtyp, den Bezug oder die Außenseite ändern, endet die aktuelle Kette. Nahe einer Umkehrecke werden lange Gehrungen gekappt, indem die Enden rechtwinklig bleiben.

Beim Zeichnen kann ein Endpunkt über leerem Raum sich waagerecht oder senkrecht mit einem Wandende oder einer früheren Ecke ausrichten. Eine gestrichelte Hilfslinie verbindet diesen Punkt mit dem eingerasteten Zeiger. Umschalt hält die Zeichenrichtung rechtwinklig; die Ausrichtung hört dann entlang dieser Richtung auf. Nahe Endpunkte, Mittelpunkte und Wandschnittpunkte haben Vorrang vor einer entfernten Ausrichtung.

## Von einer Ecke aus verfolgen

Schalten Sie {{ui:Verfolgung}} ein (die Zielschaltfläche in der Zeile {{ui:Ansicht}} des Grundrisses oder {{key:F11}} bei Zeiger über dem Grundriss), um Punkte an Ecken auszurichten, auf denen Sie geruht haben, ohne Hilfslinien zu zeichnen. Es funktioniert in {{ui:Wand}}, den Zeichenwerkzeugen ({{ui:Linie}}, {{ui:Polylinie}}, {{ui:Rechteck}}, {{ui:Schraffurbereich}}) und den anderen Werkzeugen, die am Grundriss einrasten.

1. Starten Sie ein Werkzeug, dann ruhen Sie den Zeiger eine halbe Sekunde auf einem Wandende, einer Flächenecke, einer Mitte oder einem Rasterkreuz, ohne zu klicken. Ein kleines Kreuz markiert es: Es ist übernommen. Ruhen Sie wieder darauf, um es abzugeben.
2. Bewegen Sie sich direkt davon weg, quer oder auf und ab. Eine gepunktete Linie läuft durch ihn und den Zeiger, und das Etikett zeigt `Verfolgung: 1200 < 0°`. Klicken Sie oder geben Sie eine Länge ein und drücken {{key:Enter}}: Die Länge wird entlang der gepunkteten Linie vom übernommenen Punkt gemessen.
3. Übernehmen Sie einen zweiten Punkt und bewegen Sie sich dorthin, wo eine Linie durch den einen und eine Linie durch den anderen sich trifft (oder eine Linie von dem letzten Punkt, den Sie geklickt haben): Der Zeiger rastet auf diesen Schnittpunkt ein.

Bis zu sieben Punkte werden gehalten, bis Sie das Werkzeug wechseln. {{key:Shift}} hält die Richtung stattdessen vom letzten Punkt rechtwinklig. Die Einstellung wird in diesem Browser gemerkt.

## Ortungslinie

Mit **Bezug** auf **Außenseite** oder **Innenseite** behält die Wand diese Fläche als ihre Ortungslinie. Wenn die Wand später dicker wird oder ihre Außenseite umgekehrt wird, bleibt diese Fläche, wo sie ist, und die Wand wächst oder kehrt sich um sie herum. Eine gerade Wand, die sie an einer Ecke trifft, folgt, sodass die Ecke geschlossen bleibt. Sie können die Ortungslinie danach in **Eigenschaften** ändern: siehe [Eine Wand, Tür oder ein Fenster ändern](topic:change-a-wall-or-door).

## Eine gekrümmte Wand zeichnen

1. Klicken Sie auf {{ui:Wand}} und wählen Sie dann **Gekrümmt** in der Liste **Form** der Optionszeile.
2. Klicken Sie, wo die Wand beginnt, dann, wo sie endet.
3. Klicken Sie auf einen Punkt ihres Bogens. Oder geben Sie die Bogenhöhe ein und drücken {{key:Enter}}.
4. Die Kette geht am Ende der Wand weiter. Drücken Sie {{key:Esc}}, um sie zu beenden.

Eine gekrümmte Wand verbindet sich an ihren Enden mit den Wänden (Ecken und T-Verbindungen funktionieren), bildet Räume und nimmt Türen und Fenster entlang ihres Bogens auf. Sie bleiben gerade Einheiten, rechtwinklig zur Wand an ihrer Mitte, und ihr Abstand wird entlang des Bogens gemessen. Eine Wand kann sich höchstens um drei Viertel eines Kreises drehen. Sie rastet an ihren Enden und an der Mitte ihres Bogens ein.

Für gekrümmte Wände noch nicht umgesetzt: {{ui:Stutzen / Dehnen}} und {{ui:Ecke}}, Rahmenbau, automatische Bemaßung im Grundriss und Einrasten entlang des Bogens. Siehe [Was noch nicht umgesetzt ist](topic:not-built-yet).

## Eine Länge eingeben statt zu klicken

Nach dem ersten Klick geben Sie ein und drücken {{key:Enter}}:

| Eingabe | Zeichnet |
|---|---|
| `12'6"` oder `3810` | eine Wand dieser Länge, in die Richtung, die der Zeiger zeigt |
| `12'6"<90` | diese Länge, in diesem Winkel (Grad, gegen den Uhrzeigersinn von rechts) |
| `@3000,0` | zu einem Punkt, der so weit vom letzten entfernt ist, quer und nach oben |
| `1200,3400` | zu diesem Punkt im Grundriss |

Wenn das Wandwerkzeug eingeschaltet ist, geht die Eingabe einer Zahl direkt in das Feld {{ui:Länge}}. Bei Fuß und Zoll ist eine einfache Zahl Zoll; in Millimetern ist sie Millimeter. Sie können die Einheit immer angeben: `3.5 m`, `10 ft`, `6 1/2"`.

## Einrasten

Jedes Werkzeug, das einen Punkt im Grundriss wählt (Wand, {{ui:Verschieben}}, {{ui:Drehen}}, {{ui:Spiegeln}}, {{ui:Anordnung}}, die Bemaßungs- und Textwerkzeuge, Zeichenlinien, Stützen, Träger, Decken), rastet nach einer Liste ein. Siehe [Einrasten](topic:snapping) für jede Art, ihre Markierung und die Einstellungen. Für Wände:

- Wandenden und Flächenecken sowie die Mitte einer Wand rasten ein, wenn der Zeiger nahe ist (ein Quadrat, ein Dreieck).
- Wo sich zwei Wände kreuzen, Mittellinie zu Mittellinie oder Fläche zu Fläche, rastet der Zeiger auf den Schnittpunkt (ein Kreuz in einem Quadrat) ein. Der Schnittpunkt gewinnt gegen die Mitte einer Wand und gegen den nächsten Punkt auf einer Wand.
- Vom letzten Punkt aus rastet der Zeiger auf den Lotfußpunkt auf einer Wand, sodass eine neue Wand sich mit 90 Grad trifft (ein rechter Winkel).
- Der Zeiger rastet auf die Mittellinie einer Wand oder auf eine ihrer Flächen (ein Kreuz).
- Vom letzten Punkt aus hält die Richtung bei jeweils 15 Grad, wenn sie nahe ist (den Schritt ändern Sie in {{ui:Einstellungen}}, {{ui:Einrasten}}); halten Sie {{key:Shift}}, um sie bei 0, 90, 180 oder 270 Grad zu halten.
- Freie Richtungen runden die Länge auf 1/2" (oder 10 mm); einen eigenen Schritt legen Sie in {{ui:Einstellungen}}, {{ui:Einrasten}} fest.

## Ändern, rückgängig machen, löschen

- Jede Wand ist ein Schritt in **Änderungen**: {{ui:Rückgängig}} und {{ui:Wiederholen}} nehmen Wände zurück und stellen sie wieder her.
- Mit eingeschaltetem {{ui:Wählen}} klicken Sie im Grundriss auf eine Wand, um sie zu wählen; die 3D-Ansicht und **Eigenschaften** folgen. {{key:Delete}} löscht die gewählten Wände, und die Wände, mit denen sie verbunden waren, werden wieder bereinigt.

## Geschosse

Der Bereich **Geschosse** listet jedes Geschoss mit seiner Höhenlage und Höhe auf.

- Geben Sie einen neuen Namen, eine Höhenlage oder eine Höhe ein und drücken {{key:Enter}}. Ändern Sie die Höhe (oder Höhenlage) eines Geschosses, verschieben sich die darüberliegenden Geschosse um den gleichen Betrag, und Wände, die bis zu einem Geschoss reichen, folgen.
- {{ui:Oben ein Geschoss hinzufügen}} fügt ein Geschoss über dem obersten hinzu, so hoch wie dieses.
- {{ui:Ebene darunter hinzufügen}} fügt ein Geschoss unter dem untersten hinzu (ein Keller), so hoch wie dieses: Seine Höhenlage ist negativ, wenn das unterste auf 0 liegt, und kein anderes Geschoss verschiebt sich. Rückgängig nimmt es wieder weg.
- {{ui:Dieses Geschoss kopieren…}} zeichnet neu, was auf dem Geschoss liegt, das Sie betrachten, auf einem anderen Geschoss oder auf einem neuen darüber: seine Wände mit ihren Türen und Fenstern, Decken und Deckenverkleidungen (keine Dächer). Wände, die bis zum darüberliegenden Geschoss reichten, reichen bis zum darüberliegenden Geschoss des neuen; Räume erscheinen von selbst. Ein {{ui:Rückgängig}} nimmt alles zurück. Hat das andere Geschoss bereits Wände, wird die Kopie zu ihnen hinzugefügt.
- {{ui:Einheiten}} in der Werkzeugleiste wählt die Einheiten (Fuß und Zoll, Zoll, Dezimalfuß, Millimeter, Zentimeter oder Meter) für alles, was die Zeichenwerkzeuge zeigen und lesen.

## Speichern

Klicken Sie auf {{ui:Als IFC speichern}}. Jede Wand ist eine IFC-Wand mit ihrer Mittellinie, ihrer verbundenen Form, ihrem Typ und ihren Schichten, `Pset_WallCommon` und Basismengen (Länge, Höhe, Flächen und Volumen), sodass andere BIM-Programme sie öffnen und in einer Liste führen können.

## Gut zu wissen

- Wände werden auf ihrer Mittellinie gezeichnet. Die Dicke kommt aus dem Wandtyp.
- Der Grundriss zeigt hier gezeichnete Wände ausgefüllt und alles andere (Bibliothekselemente, Modelle aus anderen Programmen), das von derselben Ebene geschnitten wird, mit dem, was unter dem Schnitt liegt, in dünnen Linien.
- Wände, die von anderen Programmen erstellt wurden, erscheinen im Grundriss, können mit diesen Werkzeugen aber noch nicht geändert werden.
