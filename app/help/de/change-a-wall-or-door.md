---
title: Eine Wand, Tür oder ein Fenster ändern
summary: Klicken Sie auf eine gezeichnete Wand, Tür oder ein Fenster und ändern Sie Typ, Größe, Höhe oder Platz in den Eigenschaften oder ziehen Sie es im Grundriss. Jede Änderung ist ein Rückgängig-Schritt.
keywords: Figur anklicken, Maß eingeben, temporäre Bemaßung, genauer Abstand, rechtwinklig ausrichten, quadratisch, 90, rechter Winkel, schief, Winkel, Ortho, Raummaß, Innenseite, Außenseite, Abstand messen ab, Verschiebemaß, eingegebener Abstand, gekrümmt, Bogen, Bogenhöhe, Radius, Ortungslinie, Ausrichtung, ändern, bearbeiten, Eigenschaften, Wandtyp, Dicke, Länge, Höhe, Sockelversatz, Oberkante, Geschoss, umkehren, außen, Türmaß, Fenstermaß, Brüstung, Abstand, verschieben, Griff, ziehen, Typ ändern, mehrere
from: 2189c3e2
---

## Was Sie tun

Ändern Sie, was Sie gezeichnet haben: Wählen Sie eine Wand, Tür oder ein Fenster und tippen Sie eine neue Zahl in **Eigenschaften** oder ziehen Sie es im Grundriss. Der Grundriss und die 3D-Ansicht folgen, die Ecken verbinden sich neu, und Türen und Fenster bleiben in ihren Wänden.

## Eine Wand ändern

1. Mit eingeschaltetem {{ui:Zeichnen}} und eingeschaltetem {{ui:Wählen}} klicken Sie auf die Wand im Grundriss (oder in der 3D-Ansicht).
2. **Eigenschaften** zeigt ein Feld mit den Zahlen der Wand. Ändern Sie eine und drücken Sie {{key:Enter}}:
   - **Wandtyp**: ein anderer der Standardtypen. Dicke und Schichten ändern sich mit ihm.
   - **Dicke**: jede beliebige Dicke. Der Typ behält seine übrigen Schichten, und seine Hauptschicht (die Ständer oder der Block) nimmt die Differenz auf, zum Beispiel „Außen 2×6, 200 mm“.
   - **Abstand messen ab**: **Mittellinie**, **Innenseite** oder **Außenseite**. **Länge** und **Raummaß** werden davon gelesen und gesetzt. Die Außenseite ist das, was die Bemaßungen des Grundrisses zeigen.
   - **Länge**: Das Wandende verschiebt sich entlang seiner Linie. Die Wand, die an diesem Ende anschließt, verschiebt sich rechtwinklig zu sich selbst und behält ihren Winkel.
   - **Raummaß** (wenn es eine parallele Wand über den Raum gibt): Geben Sie das gewünschte Maß ein. Diese Wand verschiebt sich rechtwinklig, und die angeschlossenen Wände werden gestreckt, um zu folgen.
   - **Rechtwinklig verschieben**: Geben Sie ein, wie weit die Wand rechtwinklig zu sich selbst verschoben werden soll: Eine einfache Zahl verschiebt sie nach außen, eine negative Zahl nach innen.
   - **Winkel zur angeschlossenen Wand**: der Winkel zur Wand, die an ihrem Anfang anschließt. Geben Sie 90 ein, um sie rechtwinklig zu setzen. Eine Wand, die an nichts angeschlossen ist, zeigt **Richtung**, in Grad von Osten aus.
   - {{ui:Rechtwinklig ausrichten}}: dreht die mit dieser verbundenen Wände zurück in rechte Winkel, entlang der Richtung, in der der größte Teil ihrer Länge verläuft. Es arbeitet an dem ganzen verbundenen Raum oder Grundriss, welche seiner Wände Sie auch wählen. Eine Wand, die mehr als 10 Grad von einem rechten Winkel abweicht, bleibt, wie sie ist; eine auf 45 Grad gesetzte ist also sicher. Ein {{ui:Rückgängig}} nimmt alles zurück.
   - **Wandhöhe**: **Bis zum darüberliegenden Geschoss** folgt diesem Geschoss, **Bis Geschoss 3** (und jedem weiter oben liegenden Geschoss) macht eine Wand, die durch die Geschosse dazwischen läuft; die Eingabe einer Höhe legt dann fest, wie weit unter oder über diesem Geschoss die Oberkante liegt. **Feste Höhe** behält die Zahl, die Sie eingeben. **Verläuft durch** listet die Geschosse auf, die eine solche Wand durchläuft: Sie wird in ihren Grundrissen heller gezeichnet, Räume dort schließen an sie an, und Türen und Fenster können aus diesen Grundrissen in sie gesetzt werden. Sie wird auf dem Geschoss verschoben und umgeformt, auf dem sie beginnt.
   - **Sockelversatz**: wie weit über dem Geschoss die Wand beginnt. Ihre Oberkante bleibt, wo sie war.
   - **Außen**: {{ui:Umkehren}} legt die Außenschichten auf die andere Seite.
   - **Ortungslinie**: **Mittellinie**, **Außenseite**, **Innenseite**, **Linke Seite** oder **Rechte Seite**. Das Ändern verschiebt nichts. Wenn die Wand später dicker wird (durch Typ oder **Dicke**) oder ihre Außenseite umgekehrt wird, bleibt die Ortungslinie stehen, und die Wand wächst oder kehrt sich um sie herum. Eine gerade Wand, die sie an einer Ecke trifft, folgt, sodass die Ecke geschlossen bleibt. Die Ortungslinie der gewählten Wand wird im Grundriss gestrichelt gezeichnet. Wählen Sie mehrere Wände, um sie für alle festzulegen.
   - **Bogenhöhe** (gekrümmte Wände): wie weit die Mitte von einer geraden Linie abweicht. 0 macht sie gerade; ein negativer Wert biegt sie zur anderen Seite. Der Radius steht daneben.
3. Jede Änderung ist ein Schritt in **Änderungen**; {{ui:Rückgängig}} nimmt sie zurück.

## Eine Figur anklicken und eingeben

Wählen Sie eine Wand, und ihre Figuren werden zu Eingabefeldern. Der Grundriss zeigt den Abstand von der Wand zur nächsten parallelen Wand auf jeder Seite (und die Länge der Wand, wenn die eigenen Längen des Grundrisses ausgeschaltet sind); die Längenangaben, die der Grundriss ohnehin neben jeder Wand zeichnet, funktionieren genauso.

1. Klicken Sie auf die Figur. Ein weißes Feld öffnet sich darauf.
2. Geben Sie die gewünschte Länge in den Einheiten ein, die in der Werkzeugleiste gewählt sind (`3000`, oder `10'-0"` in einer Zeichnung in Fuß und Zoll), und drücken Sie {{key:Enter}}. Mit {{key:Esc}} oder einem Klick daneben bleibt sie, wie sie war.
3. Ein **Abstand** verschiebt die Wand rechtwinklig zu sich selbst, und die mit ihr verbundenen Wände folgen, sodass die Ecken geschlossen bleiben; die andere Wand bleibt, wo sie ist. Eine **Länge** verschiebt das Wandende, so wie das Feld **Länge** es tut.

Die Angaben lesen und setzen, was **Abstand messen ab** sagt (standardmäßig Mittellinie; siehe oben). Ein Rückgängig-Schritt. Eine fixierte Wand oder eine, die eine Sperre hält, lehnt mit der Meldung ab, die den Grund nennt.

## Eine Wand im Grundriss ziehen

Ist eine Wand gewählt, zeigt sie drei Griffe: ein Quadrat an jedem Ende und einen Kreis in der Mitte.

- Ziehen Sie ein Ende, um die Wand länger oder kürzer zu machen oder zu drehen. Sie rastet wie das Werkzeug Wand ein und richtet sich rechtwinklig an der Wand aus, die am anderen Ende anschließt, wenn Sie innerhalb von 3 Grad sind; {{key:Shift}} hält sie auf den Achsen des Grundrisses.
- Die Wände, die am gezogenen Ende anschließen, behalten ihren Winkel: Ihre Enden gleiten entlang ihrer eigenen Linien, bis sie die neue Linie der Wand treffen, sodass nichts schräg wird. Halten Sie {{key:Mod}} für ein freies Ziehen (das Ende der angeschlossenen Wand kommt mit Ihrem, und diese Wand dreht sich), oder {{key:Alt}}, um die Verbindungen an dieser Wand zu lösen.
- Ziehen Sie die Mitte, um die ganze Wand rechtwinklig zu sich selbst zu verschieben, egal in welche Richtung Sie ziehen. Ihre Ecken gleiten entlang der angeschlossenen Wände, sodass diese Wände ihren Winkel behalten.
- Halten Sie {{key:Mod}} beim Ziehen der Mitte für ein freies Verschieben, wenn Sie den Winkel wirklich lösen wollen. {{ui:Rechtwinklig ausrichten}} stellt ihn wieder her.
- Solange ein Griff gehalten wird, geben Sie einen Abstand ein und drücken {{key:Enter}} (oder lassen los): Die Wand geht genau so weit, in der Richtung, in die Sie ziehen, und die Zahl erscheint neben der Wand, während Sie tippen. Das funktioniert auch im Layout mit Menüband. {{key:Esc}} bricht das Verschieben ab.
- Eine gewählte gekrümmte Wand zeigt Griffe an ihren Enden und einen runden Griff in der Mitte ihres Bogens. Ziehen Sie den runden Griff, um sie zu biegen.
- Türen und Fenster bleiben in der Wand. Eine Wand, die zu kurz für das ist, was in ihr liegt, wird mit „Das passt nicht in diese Wand.“ abgelehnt.

## Eine Tür oder ein Fenster ändern

1. Klicken Sie im Grundriss auf die Tür oder das Fenster.
2. In **Eigenschaften**: **Typ** (eine andere Tür oder ein anderes Fenster derselben Art), **Breite**, **Höhe**, **Brüstung** (bei Fenstern), **Vom Anfang** und **Vom Ende** (der Abstand von jedem Ende der Wandfläche bis zu seiner Kante), **Angeschlagen** {{ui:Umkehren}} (Türen mit einem Flügel und Drehfenster; Schiebe-, Schiebetaschen-, Scheunen- und Falttüren sagen stattdessen **Öffnet nach**; Fest-, Hänge- und Bildfenster sowie zweiflügelige Türen haben keines), und **Schwenkt nach** (Türen) oder **Rahmenseite** (Fenster) {{ui:Umkehren}}.
3. Oder klicken Sie in Eigenschaften auf die Stelle im **Bild**, an der die Angeln und der Schwenk liegen sollen: siehe [Türen und Fenster](topic:doors-and-windows).
4. Oder ziehen Sie es entlang seiner Wand oder auf eine andere Wand: siehe [Türen und Fenster](topic:doors-and-windows).

## Ein weiteres gleiches zeichnen

Haben Sie eine Blockwand gezeichnet, 2,7 m hoch, an ihrer Innenseite, und möchten drei weitere? Wählen Sie sie und drücken Sie {{ui:Ähnliches erstellen}} (in **Eigenschaften**, in der Modelleiste oder {{key:Shift}}+{{key:C}}). Das Werkzeug, das diese Art Element zeichnet, beginnt mit den Einstellungen des gewählten, und die Statuszeile sagt, was übernommen wurde:

- **Wand**: Typ, Höhe (oder „bis zum nächsten Geschoss“), Ortungslinie (Mitte, Innenseite, Außenseite), Außenseite und gerade oder gekrümmt.
- **Tür** und **Fenster**: Typ, Breite, Höhe, die Brüstung eines Fensters, die Angelseite und die Schwenkseite.
- **Decke**: Typ, Dicke, ob sie einen Raum oder das ganze Gebäude abdeckt, massiv oder als Rahmen.
- **Stütze**: Form, Größe oder Stahlprofil, Material, Sockelversatz und ihre Höhe oder „bis zum nächsten Geschoss“.
- **Träger**: Beton, Holz oder Stahlprofil, Größe und seine Oberkante.

Dann zeichnen Sie wie gewohnt. Die Einstellungen bleiben, wie übernommen, bis Sie sie ändern, als hätten Sie sie von Hand gesetzt. {{key:Esc}} verlässt das Werkzeug, und {{ui:Rückgängig}} nimmt nur zurück, was Sie gezeichnet haben.

Nichts wird begonnen, wenn nichts gewählt ist, wenn eine Wand und eine Tür (oder zwei beliebige Arten) zusammen gewählt sind oder wenn das Element aus einer Datei eines anderen Programms stammt. Ein Raum, eine Decke oder ein Dach hat noch keine Einstellungen zum Übernehmen, und eine Tür oder ein Fenster, das aus der Bibliothek platziert wird, wird aus der Bibliothek abgelegt.

## Mehrere auf einmal ändern

Wählen Sie mehrere Wände (oder mehrere Türen oder mehrere Fenster) mit {{key:Shift}}+Klick oder {{key:Mod}}+Klick. **Eigenschaften** bietet an, was sie gemeinsam haben: **Typ ändern…**, die Höhe, die Größe. Eine Änderung setzt alle, und ein {{ui:Rückgängig}} nimmt alles davon zurück.

## Gut zu wissen

- Die Zahlen werden in der {{ui:Einheiten}} angezeigt, die in der Werkzeugleiste gewählt sind.
- Wände, Türen und Fenster aus anderen Programmen zeigen ihre IFC-Daten wie bisher in **Eigenschaften**, ohne dieses Feld.
