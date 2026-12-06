---
title: Split-, VRF- und Gebläsekonvektorgeräte
summary: Innengeräte für Wand, Kassette und Kanal, Split- und VRF-Außengeräte (Wärmepumpe oder Wärmerückgewinnung), Refnet-Verbindungsstücke, Gebläsekonvektoren mit 2 oder 4 Rohren, luftgekühlte und wassergekühlte Kältemaschinen sowie Luft-Wasser-Wärmepumpen platzieren, jeweils mit ihren Kältemittel-, Wasser-, Kondensat- und Kanalanschlüssen, und die Leitungssätze und Wasserleitungen zwischen ihnen zeichnen.
keywords: Kältemaschine, luftgekühlte Kältemaschine, wassergekühlte Kältemaschine, hydronische Kältemaschine, Luft-Wasser-Wärmepumpe, Monoblock, Wärmerückgewinnung, VRV, Kondensatorwasser, Kaltwasser, ifcchiller, Split, Mini-Split, Multi-Split, VRF, VRV, variabler Kältemittelstrom, Wärmepumpe, Innengerät, Außengerät, Verflüssigungssatz, Wandgerät, Hochwand, Kassette, Kanal, Unterdecke, Gebläsekonvektor, FCU, 2-Rohr, 4-Rohr, Refnet, Abzweigverbindung, Y-Stück, Leitungssatz, Kältemittel, Flüssigkeitsleitung, Gasleitung, Saugleitung, ACR, Kupfer, Kondensat, HLK, ifcunitaryequipment, splitsystem, ifcpipefitting
from: 5090bed4
---

## Was Sie tun

Setzen Sie die Geräte eines Split-, Multi-Split- oder VRF-Systems und seine Gebläsekonvektoren ins Modell und verbinden Sie sie mit Leitungssätzen: einer Flüssigkeits- und einer Gasleitung aus ACR-Kupfer, an die Anschlüsse der Geräte angeschlossen. Die Geräte funktionieren wie jedes andere Teil in [MEP-Ausstattung mit Anschlüssen](topic:mep-equipment): dieselbe Leiste, dieselben Eigenschaften, Anschlüsse und [Verbindungen](topic:mep-connections).

:::note
Dies ist eine Hilfe für Planung und Koordination. Die Geräte sind allgemeine Formen, die nach den Werten bemessen werden, die Sie eingeben, nicht Produkte eines Herstellers. Ihre Rohrgrößen stammen aus einer Tabelle mit **typischen Beispielwerten** für Geräte mit R410A und R32, nicht von einem Hersteller: Die Montageanleitung des Geräteherstellers bestimmt die tatsächlichen Größen, und lange Strecken oder große Höhenunterschiede ändern sie. Ändern Sie die Tabelle oder geben Sie die Größen ein, damit sie zu Ihren Geräten passen.
:::

## Ein Gerät platzieren

1. Schalten Sie {{ui:Zeichnen}} ein, öffnen Sie {{ui:Bauen}} und wählen Sie {{ui:Ausstattung}}.
2. Wählen Sie die Art und legen Sie ihre Werte fest:

| Art | Sie legen fest | Seine Anschlüsse |
|---|---|---|
| Split-Innengerät, Wand | Leistung, Flüssigkeits- und Gasleitung, Länge, Tiefe, Höhe, Kondensatgröße | Kältemittel Flüssigkeit und Gas, Kondensatablauf (am rechten Ende, nahe der Wand) |
| Split-Innengerät, Kassette | Leistung, Flüssigkeits- und Gasleitung, Paneel, Gehäuse, Höhe, Kondensatgröße | Kältemittel Flüssigkeit und Gas, Kondensatablauf (an einer Seite, nahe der Decke) |
| Split-Innengerät, Kanal | Leistung, Flüssigkeits- und Gasleitung, Länge, Breite, Höhe, Zu- und Abluftöffnungen, Kondensatgröße | Zuluftkanal aus, Rückluftkanal ein, Kältemittel Flüssigkeit und Gas, Kondensatablauf |
| Split-Außengerät | Leistung, Flüssigkeits- und Gasleitung, Breite, Tiefe, Höhe | Kältemittel Flüssigkeit und Gas (an der rechten Seite) |
| VRF-Außengerät | Leistung, Flüssigkeits- und Gasleitung, Breite, Tiefe, Höhe, **Typ** (nur Kühlung, Wärmepumpe, Wärmerückgewinnung) | Kältemittel Flüssigkeit und Gas (vorne, unten); ein Wärmerückgewinnungsgerät hat zusätzlich einen Hochdruck-Gasanschluss |
| Refnet-Verbindungsstück | Flüssigkeits- oder Gasleitung, die Last an jedem Abzweig, das Rohr an jedem Ende | Eingang, Abzweig A, Abzweig B |
| Gebläsekonvektor | 2-Rohr oder 4-Rohr, Länge, Breite, Höhe, Zu- und Abluftöffnungen, Spulenrohr und System, Heizrohr, Kondensatgröße | Zuluftkanal aus, Rückluftkanal ein, Spule ein und aus, Heizung ein und aus (4-Rohr), Kondensatablauf |
| Kältemaschine, luftgekühlt | Leistung (kW), Länge, Breite, Höhe, Wasserrohrgröße, elektrische Versorgung | Kaltwasser aus und ein (an einem Ende) |
| Kältemaschine, wassergekühlt | Leistung (kW), Länge, Breite, Höhe, Wasserrohrgröße, elektrische Versorgung | Kaltwasser aus und ein (ein Ende), Kondensatorwasser ein und aus (das andere Ende) |
| Wärmepumpe, Luft-Wasser (Monoblock) | Leistung (kW), Länge, Breite, Höhe, Wasserrohrgröße, System (Heizung oder Kaltwasser), Kondensatgröße, elektrische Versorgung | Wasser aus (Vorlauf) und ein (Rücklauf), Kondensatablauf |

3. Legen Sie **Auf Höhe** fest: die Höhe des Sockels des Geräts über dem Geschoss. Der Sockel eines Wandgeräts ist seine Unterkante (oft 2100 mm); der einer Kassette ist ihre Sichtfläche in der Decke; der eines Refnets ist die Höhe der Mittellinie seines Rohrs.
4. Klicken Sie, wo es hinkommt ({{key:R}} dreht es um 90°).

**Leistung** ist die Nennkühlleistung des Geräts in kW, mit Btu/h daneben. Bleiben **Flüssigkeitsleitung** und **Gasleitung** auf **Aus der Tabelle**, übernehmen die Anschlüsse des Geräts die Größen der Tabelle für diese Leistung; wählen Sie eine Rohrgröße, um Ihre eigene Größe des Geräts zu verwenden. Der Eingang eines Refnets ist für beide Abzweige zusammen bemessen, jeder Abzweig für seine eigene Last.

Kältemittelanschlüsse funktionieren in beide Richtungen (eine Wärmepumpe läuft in beiden Richtungen). Der Kondensatablauf ist eine Rohrgröße wie jeder Ablauf.

## Kältemaschinen und Luft-Wasser-Wärmepumpen

Platzieren Sie sie wie jedes andere Teil: {{ui:Zeichnen}} › {{ui:Bauen}} › {{ui:Ausstattung}}, wählen Sie **Kältemaschine, luftgekühlt**, **Kältemaschine, wassergekühlt** oder **Wärmepumpe, Luft-Wasser (Monoblock)**, legen Sie die Werte fest und klicken Sie, wo sie hinkommen.

- **Leistung** ist bei einer Kältemaschine die Nennkühlleistung in kW und bei der Wärmepumpe die Nennheizleistung.
- **Wasserrohrgröße** auf **Aus der Tabelle** übernimmt die Größe, die den Wasserstrom des Geräts mit höchstens 2,4 m/s in Stahlrohr nach Schedule 40 führt. Der Strom kommt aus der Leistung: Kaltwasser bei einer Temperaturspreizung von 5,5 K, das Wasser der Wärmepumpe bei 5 K und das Kondensatorwasser einer wassergekühlten Kältemaschine bei 5,5 K, mit der Leistung plus etwa 20 % für die abgegebene Wärme. Wählen Sie eine Größe, um Ihre eigene zu verwenden.
- Eine **Kältemaschine** hat Kaltwasser aus (Vorlauf) und ein (Rücklauf), im System Kaltwasser; eine **wassergekühlte** hat zusätzlich Kondensatorwasser ein und aus, in seinem eigenen System Kondensatorwasser. Die **Wärmepumpe** hat Wasser aus und ein im System Heizungswarmwasser (stellen Sie das **System** auf Kaltwasser für ein umkehrbares Gerät, das zum Kühlen genutzt wird) und einen Kondensatablauf.
- **Elektrische Versorgung** ist eine Eigenschaft (Spannung und Phasen), kein Anschluss: Anschlüsse sind Rohre und Kanäle. Zeichnen Sie das Kabel mit den Elektrowerkzeugen.

Zeichnen Sie die Wasserleitungen mit {{ui:Rohr}}: Beginnen Sie an einem Anschluss oder enden Sie an einem, dann übernimmt der Strang dessen System und Größe und bleibt daran festgelegt. {{ui:Verbindungen prüfen}} listet die noch offenen Anschlüsse und jede Größe oder jedes System auf, das nicht passt.

Wählen Sie ein Gerät, um seine **typische elektrische Aufnahme** und die **Freiräume** zu sehen, die frei zu halten sind (neben ihm, an jedem Ende, darüber; die wassergekühlte Kältemaschine hält ein Ende frei, solange ihr Rohr gezogen werden muss). Dieselben Werte stehen in der Datei, im Eigenschaftssatz CadCraft_HvacPlant, mit der Nennleistung, der Versorgung und den Strömen, damit eine Liste oder das Anlagenverzeichnis sie aufführen kann.

:::note
Größen, Freiräume, Ströme und elektrische Aufnahme sind **allgemeine Ausgangswerte** für die Koordination, nicht Daten eines Herstellers. Die Zeichnung des Geräteherstellers und eine Fachperson bestimmen die tatsächlichen Werte: Überschreiben Sie sie oder ersetzen Sie das Gerät durch eine Familie eines Herstellers.
:::

### VRF-Außengeräte: Wärmepumpe und Wärmerückgewinnung

Ein **VRF-Außengerät** hat einen **Typ**. **Nur Kühlung**- und **Wärmepumpen**-Geräte verwenden zwei Rohre, Flüssigkeit und Gas, wie bisher. Ein Gerät mit **Wärmerückgewinnung** verwendet drei: Flüssigkeit, Niederdruckgas und eine Hochdruck-Gasleitung. {{ui:Leitungssatz}} zeichnet die Flüssigkeit und das Niederdruckgas; zeichnen Sie die dritte Leitung mit {{ui:Rohr}} vom Hochdruck-Gasanschluss des Geräts.

## Einen Leitungssatz zeichnen

1. Wählen Sie zwei Teile ({{key:Shift}}+Klick auf das zweite): ein Außengerät und ein Innengerät (ein Einzel-Split), oder ein Außengerät und ein Refnet, ein Refnet und ein Innengerät oder zwei Refnets (VRF).
2. Öffnen Sie {{ui:Bauen}} und wählen Sie {{ui:Leitungssatz}}.

BimCraft zeichnet die Flüssigkeits- und Gasstrecken zwischen ihren freien Anschlüssen, aus jedem Anschluss heraus und auf eine gemeinsame Höhe hinauf, in ACR-Kupfer (ausgeglühter Ring bis 1-5/8 in, gezogenes Rohr darüber), als ein Schritt von {{ui:Rückgängig}}. Ein Refnet nimmt nur seine eigene Leitung: in seinen Eingang von der Außenseite und aus einem Abzweig zu den Innengeräten hinaus. Jede Strecke übernimmt die Größe ihres nachgelagerten Endes (das Innengerät oder der Eingang des Refnets); wo der Anschluss am anderen Ende eine andere Größe hat, listet {{ui:Verbindungen prüfen}} es auf: Dort gehört ein Reduzierstück hin. Zwei Innengeräte brauchen ein Refnet dazwischen.

Verschieben Sie die Strecken danach wie jede Rohrstrecke; ihre Enden bleiben an den Anschlüssen. Strecken zwischen Geschossen zeichnen Sie mit {{ui:Rohr}}: Ein Rohr, das an einem Kältemittelanschluss beginnt, übernimmt dessen System, ACR-Kupfer und Größe.

## Die Tabelle der Leitungssätze ändern

Öffnen Sie {{ui:Bauen}} und wählen Sie {{ui:Größen der Leitungssätze}}. Jede Zeile sagt: bis zu dieser Leistung (kW), diese Flüssigkeitsleitung und diese Gasleitung.

| Bis | Flüssigkeit | Gas |
|---|---|---|
| 2,8 kW | Ø6,35 (1/4") | Ø9,52 (3/8") |
| 5,6 kW | Ø6,35 (1/4") | Ø12,7 (1/2") |
| 16 kW | Ø9,52 (3/8") | Ø15,88 (5/8") |
| 22,4 kW | Ø9,52 (3/8") | Ø19,05 (3/4") |
| 33 kW | Ø9,52 (3/8") | Ø22,22 (7/8") |
| 47 kW | Ø12,7 (1/2") | Ø28,58 (1-1/8") |
| 71 kW | Ø15,88 (5/8") | Ø28,58 (1-1/8") |
| 104 kW | Ø19,05 (3/4") | Ø34,92 (1-3/8") |
| 180 kW | Ø19,05 (3/4") | Ø41,28 (1-5/8") |

Dies sind die typischen Ausgangswerte. Ändern Sie eine Zeile, fügen Sie Zeilen hinzu oder entfernen Sie sie und wählen Sie {{ui:Speichern}}: Die Tabelle wird im Modell gehalten, damit alle, die an der Datei arbeiten, sie verwenden, und {{ui:Rückgängig}} nimmt sie zurück. {{ui:Die typischen Werte verwenden}} stellt die Ausgangstabelle wieder her. Bereits platzierte Teile behalten ihre Anschlüsse, bis Sie sie ändern.

## In der IFC-Datei

Innen- und Außengeräte von Split- und VRF-Systemen sind IfcUnitaryEquipment vom Typ SPLITSYSTEM, wobei der Objekttyp angibt, welches („Split-Innengerät, Wandmontage“, „Split-Innengerät, Deckenkassette“, „Split-Innengerät, Kanal“, „Split-Außengerät“, „VRF-Außengerät“). Ein Gebläsekonvektor ist ein IfcUnitaryEquipment vom Typ AIRHANDLER mit dem Objekttyp „Fan coil unit“: IFC4 hat keinen Typ für Gebläsekonvektoren, und ein Ventilator, eine Spule und ein Filter für einen Raum beschreibt AIRHANDLER. Ein Refnet-Verbindungsstück ist ein IfcPipeFitting vom Typ JUNCTION („Refnet joint“). IFC2X3-Dateien erhalten IfcEnergyConversionDevice und IfcFlowFitting mit den passenden Typen.

Kältemaschinen und die Luft-Wasser-Wärmepumpe sind IfcChiller (IFC2X3: IfcEnergyConversionDevice mit einem IfcChillerType): AIRCOOLED oder WATERCOOLED, mit dem Objekttyp „Air-cooled chiller“, „Water-cooled chiller“ oder „Air-to-water heat pump“. IFC4 hat keine Klasse für Wärmepumpen, und eine Wärmepumpe ist eine umkehrbare luftgekühlte Kältemaschine, also ist sie eine luftgekühlte IfcChiller, die als Wärmepumpe benannt ist; der Eigenschaftssatz sagt Heizung. Kondensatorwasser ist ein System CONDENSERWATER.

Kältemittelanschlüsse und -strecken liegen in REFRIGERATION-Systemen (eines für die Flüssigkeitsleitungen, eines für die Gasleitungen), das Kondensat in einem DRAINAGE-System. ACR-Strecken werden nach dem Außendurchmesser benannt. Die Tabelle der Leitungssätze ist der Eigenschaftssatz CadCraft_HvacLineSets am Projekt.

Siehe auch [MEP-Ausstattung mit Anschlüssen](topic:mep-equipment), [Rohre und Kanäle an Ausstattung anschließen](topic:mep-connections) und [Rohre und Kanäle](topic:pipes-and-ducts).
