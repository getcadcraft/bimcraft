---
title: Der Elektroplan
summary: Steckdosen, Schalter, Leuchten, Sensoren, Verteildosen und Verteiler mit denselben Symbolen wie das Add-on Elektro von CadCraft im Grundriss platzieren, Schalter mit den Leuchten verknüpfen, die sie schalten, und Geräte und Stromkreise in den Listen aufführen.
keywords: Elektro, Elektroplan, Steckdose, Schuko, Doppelsteckdose, Schalter, Wechselschalter, Dimmer, Leuchte, Deckenleuchte, Einbauleuchte, Downlight, Bewegungsmelder, Verteildose, Verteiler, Unterverteiler, Stromkreis, Last, Watt, Ampere, Schalterleitung, Geräteliste, Verteilerliste
from: d42cd070
---

## Was Sie tun

Zeichnen Sie den Elektroplan des Hauses im Modell: Steckdosen, Schalter und Verteiler an den Wänden, Leuchten und Sensoren an der Decke. Jedes Gerät ist ein echtes Elektroelement in der IFC-Datei, mit seiner Kennzeichnung, seinem Stromkreis und seiner Last, und Schalter merken sich die Leuchten, die sie schalten.

## Geräte platzieren

1. Öffnen Sie auf einem Geschoss {{ui:Build}} und wählen Sie {{ui:Elektro}}.
2. Wählen Sie das Gerät: Steckdosen (Strom, Daten, Telefon, Audio-Video), Schalter und Sensoren (auch einen Thermostat und eine Zeitschaltuhr), Leuchten, Melder und Alarme, eine Verteildose, einen Verteiler oder einen Unterverteiler.
3. Geben Sie einen **Stromkreis** ein, wenn Sie ihn kennen (ein beliebiger Name: 1, 2, A-3). Lassen Sie **Montagehöhe** leer für die übliche Höhe dieses Geräts.
4. Klicken Sie auf den Grundriss. Steckdosen, Schalter und Verteiler kommen auf die Seite der nächsten Wand, zum Raum hin gerichtet; Leuchten, Sensoren und Verteildosen kommen an die Decke, wo Sie klicken.

Geräte werden beim Platzieren gekennzeichnet: **R** für Steckdosen, **S** für Schalter, **L** für Leuchten, **M** für Bewegungsmelder, **J** für Verteildosen, **P** für Verteiler. Geräte an einer Wand wandern mit ihr, wenn Sie die Wand verschieben.

Sie suchen lieber nach Bild? Öffnen Sie die **Symbolpalette** über {{ui:Build}}, um ein Gerät nach Namen zu finden, markieren Sie die, die Sie verwenden, und platzieren Sie es mit einem Klick: siehe [Die Symbolpalette](topic:symbol-palette).

## Schalter mit Leuchten verknüpfen

1. Wählen Sie einen Schalter (oder einen Bewegungsmelder) und klicken Sie in den **Eigenschaften** auf **Leuchten verknüpfen**.
2. Klicken Sie auf jede Leuchte, die er schaltet. Klicken Sie auf eine verknüpfte Leuchte erneut, um sie zu lösen.
3. Drücken Sie {{key:Enter}} oder klicken Sie auf **Fertig**.

Der Grundriss zeichnet vom Schalter zu jeder seiner Leuchten eine gestrichelte Kurve. Die **Eigenschaften** einer Leuchte zeigen, welche Schalter sie schalten.

## Der Raum, in dem ein Gerät steht

Jedes Gerät kennt den Raum, in dem es steht. Ein Gerät an einer Wand liegt im Raum, zu dem sie zeigt; ein Deckengerät liegt im Raum, über dem es hängt. Die Eigenschaften zeigen **Raum**, und die Liste **Elektrogeräte** hat eine Spalte **Raum** (Nummer und Name, etwa 101 Küche).

Das wird aktuell gehalten: Benennen Sie den Raum um oder nummerieren Sie ihn neu, verschieben Sie das Gerät oder verschieben Sie eine Wand, und der Raum folgt im selben Schritt. Ein Gerät an der Außenfläche des Gebäudes oder in einem Bereich, der kein Raum ist, meldet, dass es in keinem Raum liegt.

Der Raum wird auch in die Datei geschrieben, in den Eigenschaftssatz `CadCraft_Location` des Geräts (Room, RoomNumber, RoomName), sodass Suchen, Färben nach Eigenschaft und eine Kennzeichnungsliste ihn verwenden können, und ebenso ein anderes Programm. Grundrisssymbole und Elemente, die mit einem Symbol verknüpft sind, erhalten denselben Satz; siehe [Symbolpalette](topic:symbol-palette).

## Den Assistenten platzieren lassen

Mit einem verbundenen Assistenten (Einstellungen › Assistenten, mit erlaubten Änderungen) können Sie Geräte mit Worten verlangen: „Setze alle 2 m entlang der Wohnzimmerwände eine Doppelsteckdose, 300 mm hoch, auf Stromkreis 3“ oder „Füge eine Deckenleuchte mit ihrem Schalter an der Tür hinzu“. Der Assistent verwendet fünf Werkzeuge: `devices_add`, `device_change`, `lights_set`, `devices_delete` und `devices_list`. Sie erzeugen dieselben Geräte wie das Werkzeug Elektro, an denselben Wänden und mit denselben Kennzeichnungen, Stromkreisen, Lasten und Höhen, und jeder Aufruf ist ein Rückgängig-Schritt.

Ein Gerät erhält nie eine Art, die das Werkzeug Elektro nicht hat: Eine unbekannte Art wird abgelehnt, und der Assistent bekommt die Liste. Eine Steckdose oder ein Schalter muss innerhalb von 600 mm zu einer Wandfläche stehen, wie ein Klick, oder der Aufruf wird abgelehnt und nichts wird platziert. Standardhöhen sind in Millimetern: 300 für Steckdosen, 1100 für Schalter; ein Deckengerät hängt an der Decke.

## Ändern und auflisten

Wählen Sie ein Gerät, um seine Kennzeichnung, seinen Stromkreis, seine Last (Watt) und seine Montagehöhe zu ändern. Wählen Sie mehrere, um sie alle gleichzeitig auf einen Stromkreis zu legen. Drücken Sie {{key:Delete}}, um eines zu entfernen; eine gelöschte Leuchte wird aus ihren Schaltern genommen.

Ein Stromkreis kann mehr als eine Bezeichnung sein: Er kann zu einem Verteiler gehören, mit Sicherungsautomat und Leitung, und auf Last und Spannungsabfall geprüft werden. Siehe [Stromkreise, Verteilerliste und Spannungsabfall](topic:electrical-circuits). Wenn Ihre Wände in einem verknüpften Modell liegen, siehe [Die Räume und Wände eines verknüpften Modells verwenden](topic:linked-models-for-services).

Unter {{ui:Listen}} wählen Sie **Elektrogeräte** für jedes Gerät mit seinem Geschoss, Stromkreis, seiner Last, Höhe und den Leuchten, die jeder Schalter schaltet, oder **Stromkreise** für die Geräte jedes Stromkreises, seine Gesamtlast und seinen Strom. Beide stehen auch auf der Blattliste des Zeichnungssatzes: siehe [Ansichten, Schnitte und Blätter](topic:sheets).

:::note
Montagehöhen und Lasten sind Planungsvorgaben (eine Steckdose 16" hoch und 200 W, ein Schalter auf 48", eine Deckenleuchte 60 W), kein Entwurf: Der Elektriker oder Ingenieur bemisst die Stromkreise und prüft die Vorschriften.
:::

:::tip
Die Symbole sind dieselben, die das Add-on Elektro von CadCraft auf Installationsplänen zeichnet, sodass ein Plan aus beiden Apps gleich gelesen wird.
:::
