---
title: TGA-Ausstattung mit Anschlüssen
summary: Allgemeine Lüftungsgeräte, Ventilatoren, Pumpen, Heizkessel, Warmwasserbereiter, Endgeräte, Auslässe, Gitter und Behälter platzieren, nach den Werten bemessen, die Sie eingeben, jeweils mit den Rohr- und Kanalanschlüssen, an die sich andere Leitungen anschließen.
keywords: Wandheizkessel, Gastherme, Kombi-Kessel, Verteiler, Fußbodenheizungsverteiler, 3D aus Zeichnung erstellen, CadCraft-Zeichnung, MEP, Ausstattung, Lüftungsgerät, RLT, Ventilator, Rohrventilator, Pumpe, Kessel, Warmwasserbereiter, Endgerät, VAV, Auslass, Gitter, Register, Behälter, Anschluss, Stutzen, Halsgröße, HLK, Sanitär, Technik, IFC, IfcPump, IfcAirTerminal, IfcUnitaryEquipment
from: 36e09d1c
---

## Was Sie tun

Stellen Sie die Ausstattung an die Enden Ihrer Rohre und Kanäle. Jedes Stück ist eine allgemeine Form, nach den Werten bemessen, die Sie eingeben, mit seinen Verbindungen als **Anschlüsse**: wo ein Rohr oder Kanal sich anschließt, welches System, in welche Richtung der Durchfluss geht und welche Größe. Rohre und Kanäle, die von einem Anschluss aus gezeichnet werden, übernehmen seine Größe und sein System und bleiben daran fixiert: siehe [Rohre und Kanäle an Geräte anschließen](topic:mep-connections).

:::note
Dies ist eine Entwurfs- und Koordinationshilfe, von einem Ingenieur bemessen. Die Ausstattung ist kein Herstellerprodukt: keine Leistungen, Gewichte oder Anschlussgrößen des Herstellers. Bringen Sie bei Bedarf ein Herstellermodell aus Ihrem TGA-Programm als IFC mit.
:::

## Ein Stück platzieren

1. Schalten Sie {{ui:Zeichnen}} ein, öffnen Sie {{ui:Bauen}} und wählen Sie {{ui:Ausstattung}}.
2. Wählen Sie in der Leiste die Art und geben Sie ihre Größen ein. Jede Art verlangt ihre eigenen:

| Art | Sie geben ein | Ihre Anschlüsse |
|---|---|---|
| Lüftungsgerät | Länge, Breite, Höhe; Zu- und Abluftöffnungen; Registerrohrgröße und System; Kondensatgröße | Zuluftkanal ab, Abluftkanal an, Register ein und aus, Kondensatablauf |
| Rohrventilator | Durchmesser, Länge, System | Kanal ein und aus |
| Pumpe | Rohrgröße, System | Eintritt und Austritt |
| Kessel | Länge, Breite, Höhe, Rohrgröße, Gasgröße, Abgasdurchmesser | Heizungsvorlauf ab und Rücklauf an, Gas ein, Abgas ab |
| Warmwasserbereiter | Durchmesser, Höhe, Rohrgröße, Gas oder elektrisch | Kaltwasser ein, Warmwasser ab (und Gas ein sowie ein Abgasrohr, wenn er mit Gas heizt) |
| Endgerät | Länge, Breite, Höhe, runder Eintritt, Austrittsbreite und -höhe | Zuluft ein und aus |
| Auslass | Frontmaß, Hals, System | sein Hals (Luft ein) |
| Gitter | Frontbreite und -höhe, Halsbreite und -höhe, System | sein Hals (Luft aus zum Rücklauf- oder Abluftkanal) |
| Behälter | Durchmesser, Höhe, Rohrgröße, System | Eintritt oben, Austritt nahe am Boden |
| Heizkörper | Länge, Höhe, Tiefe, Rohrgröße, System | Vorlauf ein oben an einem Ende, Rücklauf aus unten am anderen |
| Konvektor / Plattenheizkörper | Länge, Höhe, Tiefe, Rohrgröße, System | Vorlauf ein an einem Ende, Rücklauf aus am anderen |
| Familie des Herstellers | die Familie (siehe [Rohrspezifikationen, Ventile, Klappen und Herstellerfamilien](topic:pipe-specs)) | die Anschlüsse, die ihre Familie erhalten hat |

3. Setzen Sie **Auf**, die Höhe ihres Fußes über dem Geschoss. Die Höhe eines Auslasses oder Gitters ist seine Front: Geben Sie die Deckenhöhe ein.
4. Geben Sie eine **Kennzeichnung** ein, wenn Sie eine möchten (`AHU-1`); das nächste Stück derselben Art bekommt die nächste Nummer.
5. Bewegen Sie den Zeiger über den Grundriss: Die Aufstellfläche und ihre Anschlüsse folgen ihm. Drücken Sie {{key:R}}, um es um 90° zu drehen. Klicken Sie, wo es hingeht.

Rohrgrößen sind Stahlrohrgrößen (ASME B36.10M). Ein Rohr, das von einer Pumpe aus einem anderen Material gezeichnet wird, nimmt dieselbe Nennweite in seinem eigenen Material.

## Wandheizkessel und Verteiler

**Wandheizkessel:** ein Kessel, der an einer Wand hängt. Seine Rückseite ist die Wandfläche (drehen Sie ihn, damit die Rückseite an der Wand ist); er beginnt 1200 mm über dem Geschoss (ändern Sie die Höhe) und hat Vorlauf, Rücklauf, Gas, Warmwasser kalt ein, Warmwasser warm aus und ein Abgasrohr oben, alles wie jeder Anschluss verbunden. Er ist ein IfcBoiler vom Typ WATER mit dem Objekttyp „Wandheizkessel“. **Verteiler:** ein Verteiler mit einer Vorlaufschiene und einer Rücklaufschiene, 2 bis 12 Auslasspaare, und ein Hauptvorlauf und Hauptrücklauf an einem Ende; die Auslässe heißen Vorlauf-1, Rücklauf-1 und so weiter. Er ist ein IfcPipeFitting vom Typ JUNCTION mit dem Objekttyp „Verteiler“, der Klasse, die die Verbindung refnet verwendet. Beide sind allgemein, nach eingegebenen Werten bemessen; der Ingenieur bestimmt die echte Einheit. Jedes Stück Ausstattung, auch diese beiden, ist unter Listen, TGA-Ausstattung aufgeführt.

## 3D aus einer CadCraft-Zeichnung erstellen

Im MEP-Menüband liest **3D aus Zeichnung erstellen** eine Zeichnung, die mit dem MEP-Zeichen-Add-on von CadCraft gemacht wurde (eine DXF oder eine JSON-Liste seiner Datensätze), und platziert ihre Ausstattung (Heizkörper, Kessel, Wandheizkessel, Verteiler, Gebläsekonvektor, Lüftungsgerät, Kältemaschine, Behälter, Auslässe, Gitter, Register) und ihre Rohr- und Kanalstrecken auf dem aktuellen Geschoss, in einem Schritt von {{ui:Rückgängig}}. Strecken übernehmen die Höhe, die die Zeichnung gespeichert hat, sonst die Höhen, die im Dialog eingegeben wurden (Kanäle 2700 mm, Rohre 300 mm); Streckenenden, die an einem Anschluss der Ausstattung lagen, werden an diesen Anschluss gebunden. Der Dialog listet auf, was ausgelassen wurde und warum: Wärmetauscher (hier nicht entsprechend), Kältemittel und Ihre eigenen Leitungen (kein System) sowie Symbole von Ventilen oder Klappen in der Leitung. Prüfen Sie das Ergebnis: Es ist eine Entwurfshilfe.

## Ändern oder entfernen

Wählen Sie sie im Grundriss oder in der 3D-Ansicht. Die Eigenschaften zeigen jede eingegebene Größe, ihre Kennzeichnung, X, Y, Höhe und Drehung und jeden Anschluss: seine Größe, sein System, in welche Richtung der Durchfluss geht und ob etwas angeschlossen ist. Jede Änderung ist ein Schritt von {{ui:Rückgängig}}; Leitungen, die an ihren Anschlüssen fixiert sind, wandern mit. {{key:Delete}} entfernt sie; Leitungen, die an ihr fixiert waren, bleiben und die Prüfung der Verbindungen listet sie auf.

## In der IFC-Datei

Jede Art wird als ihre IFC-Klasse gespeichert: IfcUnitaryEquipment (Lüftungsgerät), IfcFan (Ventilator), IfcPump (Pumpe), IfcBoiler (Kessel; ein Warmwasserbereiter ist ein IfcBoiler vom Typ water mit dem Objekttyp „Warmwasserbereiter“), IfcAirTerminalBox (Endgerät), IfcAirTerminal (Auslass, Gitter) und IfcTank (Behälter), mit einem Typ, der von jedem Stück derselben Art und Größen geteilt wird. IFC2X3-Dateien erhalten IfcEnergyConversionDevice, IfcFlowMovingDevice, IfcFlowController, IfcFlowTerminal und IfcFlowStorageDevice mit den passenden Typen. Jeder Anschluss ist ein IfcDistributionPort, dort platziert, wo die Verbindung ist, nach außen gerichtet, mit seiner Durchflussrichtung und seinem System; andere Programme lesen, welche Leitung mit welchem Anschluss verbunden ist. Das Stück tritt dem System jedes seiner Anschlüsse bei und trägt die Bibliothekseigenschaftssätze, die jedes platzierte Bibliothekselement hat.
