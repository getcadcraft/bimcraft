---
title: Raum- und Flächenkennzeichnungen
summary: Eine Kennzeichnung mit Nummer, Name und Fläche an einen Raum oder eine Fläche setzen. Die Kennzeichnung folgt ihm und ist über ihre Höhe auf dem Papier bemessen.
keywords: Kennzeichnung, Raumkennzeichnung, Flächenkennzeichnung, Raum kennzeichnen, Fläche kennzeichnen, alle kennzeichnen, alle unbeschrifteten kennzeichnen, Beschriftung, Texthöhe, Papierhöhe, Beschriftung
from: 83b52b07
---

## Was Sie tun

Kennzeichnen Sie Räume und Flächen einzeln oder alle auf einmal, und verschieben Sie eine Kennzeichnung dorthin, wo sie gut lesbar ist.

## Wo die Werkzeuge sind

- Menüband-Layouts: {{ui:Architektur}} › **Raum und Fläche** › {{ui:Raum kennzeichnen}} und {{ui:Fläche kennzeichnen}}.
- Klassisches Layout: die Leiste Zeichnen › Menü {{ui:Räume}}.
- Ein gewählter Raum oder eine gewählte Fläche: Eigenschaften › {{ui:Tag hinzufügen}}.

## Schritte

1. Wählen Sie {{ui:Raum kennzeichnen}} und klicken Sie in einen Raum, dort, wo die Kennzeichnung stehen soll.
2. Oder drücken Sie {{ui:Alle unbeschrifteten kennzeichnen}} in der Zeile: Jeder Raum auf diesem Geschoss, der keine Kennzeichnung hat, erhält eine in seiner Mitte. Es ist ein Rückgängig-Schritt.
3. Um eine Kennzeichnung zu verschieben, wählen Sie sie mit Wählen und ziehen Sie sie. Die Eigenschaften haben {{ui:Zurück in die Mitte setzen}}.
4. {{ui:Fläche kennzeichnen}} funktioniert für Flächen genauso.

## Was eine Kennzeichnung tut

- Sie nennt die Nummer, den Namen und die Fläche in Ihren Anzeigeeinheiten.
- Sie folgt ihrem Raum: Benennen Sie den Raum um oder verschieben Sie eine Wand, dann ändern sich Wortlaut und Ort der Kennzeichnung im selben Schritt.
- Sie ist auf dem Papier bemessen: {{ui:Texthöhe auf dem Papier}} ist in Millimetern (zunächst 2,5). Bei einem Ansichtsmaßstab von 1:50 ist eine Kennzeichnung von 2,5 mm im Modell 125 mm hoch; bei 1:100 sind es 250 mm.
- Ein Raum mit Kennzeichnung zeigt die Kennzeichnung anstelle seiner einfachen Beschriftung.
- Wenn sein Raum oder seine Fläche verschwindet, verschwindet die Kennzeichnung mit. Rückgängig stellt beides wieder her.

## Bei einem Modell aus einem anderen Programm

Wenn Sie eine IFC-Datei öffnen, statt das Modell zu zeichnen, sind ihre Räume die eigenen Räume der Datei. {{ui:Raum kennzeichnen}} und {{ui:Alle unbeschrifteten kennzeichnen}} kennzeichnen sie ebenfalls: Klicken Sie im Grundriss in einen Raum. Der Umriss des Raums wird aus seiner Form genommen, die Kennzeichnung steht in seiner Mitte, und die Fläche ist die eigene Nettobodenfläche der Datei, wenn sie eine angibt, sonst die Fläche dieses Umrisses. {{ui:Raum}} wählt einen solchen Raum und zeigt seine Fläche und seinen Umfang; sein Name und seine Nummer bleiben so, wie die Datei sie hat.

## Im IFC

Eine Kennzeichnung ist ein IfcAnnotation (ObjectType ROOMTAG oder AREATAG) mit ihrem Text als Textliteral und der GlobalId dessen, was sie bezeichnet. Der Text in der Datei gibt die Fläche in Quadratmetern an.

## Noch nicht umgesetzt

- Von Ihnen gezeichnete Kennzeichnungsformen und eine Führungslinie. Kennzeichnungsformen für Türen und Fenster sind umgesetzt: Rechteck, Kreis, Sechseck oder Kapsel, mit einer zweiten Zeile (siehe [Türen und Fenster](topic:doors-and-windows)). Kennzeichnungsformen für Räume und Flächen bleiben, wie sie sind.
- Kennzeichnungen an Wänden sind ein eigenes Werkzeug (siehe die Kennzeichnungsstile der Blätter).

Siehe auch [Räume und Raumtrennlinien](topic:rooms-and-separators).
