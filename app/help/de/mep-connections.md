---
title: Rohre und Kanäle an Geräte anschließen
summary: Ein Rohr oder einen Kanal an einem Anschluss beginnen oder enden lassen, damit er dessen Größe und System übernimmt und daran festgehalten wird, dann die Verbindungen prüfen: offene Anschlüsse, Größen- und Systemunterschiede, Strecken ohne Quelle.
keywords: MEP, verbinden, Verbindung, Verbindungen, Anschluss, Anschlüsse, offener Anschluss, Größenunterschied, Systemunterschied, Quelle, Verbindungen prüfen, fixiert, folgen, Gerät verschieben, IfcRelConnectsPorts, Koordination
from: 6e37ca65
---

## Was Sie tun

Verbinden Sie die Leitungen mit den Geräten, sodass das Modell ein zusammenhängendes System ist: der Auslass einer Pumpe mit dem Rohr, das von ihr abgeht, der Hals eines Auslasses mit seinem Abzweigkanal. Dann lassen Sie BimCraft auflisten, was nicht zusammenhängt.

## Von einem Anschluss aus zeichnen

1. Wählen Sie {{ui:Rohr}} oder {{ui:Kanal}}.
2. Bewegen Sie den Zeiger auf einen Anschluss eines Geräts (die kleinen Kreise; ein offener Anschluss wird in der Warnfarbe gezeichnet). Der Zeiger rastet darauf ein und sagt **an einem Anschluss**.
3. Klicken Sie: Die Leitung beginnt auf der Höhe des Anschlusses und **übernimmt seine Größe und sein System** (ein Rohr übernimmt außerdem das übliche Material des Systems). Die Statuszeile sagt, was sie übernommen hat.
4. Zeichnen Sie wie gewohnt weiter. Endet eine Leitung an einem anderen Anschluss, wird auch dieses Ende fixiert.

Das Ende einer Leitung an einem Anschluss ist daran **fixiert**: Verschieben oder drehen Sie das Gerät (in den Eigenschaften), dann wandert das Ende der Leitung mit; bearbeiten Sie die Leitung, bleibt dieses Ende am Anschluss. Wurde ein Kanalnetz vom Gerät aus geführt, folgt der Rest: Die Ecken der Hauptleitung bleiben rechtwinklig, die Teile der Hauptleitung bewegen sich zusammen, und die Abzweige, die auf der Hauptleitung stehen, wandern mit, mit einem kurzen Versatz in einem Stutzen, wo ein Auslass an seinem Platz bleiben muss. Wenn das Strecken der Stutzen nicht alle Abzweige verbunden halten kann (eine seitliche Bewegung, die ein Stutzen nicht aufnehmen kann, ein Stutzen, der für seine Formstücke zu kurz wird, oder eine Bewegung über ein T hinaus), wird das Kanalnetz zwischen Gerät und seinen Auslässen mit demselben Verlegewerkzeug neu geführt wie bei {{ui:Kanäle automatisch führen}}. Größen, System, Dämmung und die übrigen Einstellungen jeder Leitung bleiben erhalten; die Statuszeile sagt, dass das Netz neu geführt wurde, und ein Rückgängig nimmt die Bewegung und die neuen Führungen zusammen zurück. Wird keine Führung gefunden, findet die Bewegung trotzdem statt, und die Kanäle bleiben so weit verbunden, wie es geht; die Statuszeile nennt jeden offenen Abzweig und warum, und {{ui:Verbindungen prüfen}} listet dieselben offenen Enden mit dem Grund auf. Würde selbst das einen Stutzen zu kurz für seine Formstücke lassen, wird die Bewegung abgelehnt und nichts ändert sich. Kanäle werden nur neu geführt, wenn das ganze Netz eine einzige Quelle hat; Rohre und von Hand gezeichnete Leitungen mit eigenen offenen Enden folgen wie bisher.

## Die Verbindungen prüfen

Öffnen Sie {{ui:Bauen}} und klicken Sie auf {{ui:Verbindungen prüfen}}. Die Liste unter der Leiste zeigt:

| Zeile | Was sie bedeutet |
|---|---|
| Ein Anschluss ist nicht verbunden | Ein Gerät hat eine Verbindung, zu der nichts gezeichnet ist |
| Nichts am Ende | Eine Leitung endet in der Luft |
| Verbundene Anschlüsse verschiedener Größe | Eine Leitung einer Größe trifft ohne Reduzierstück auf einen Anschluss oder eine Leitung einer anderen (die Nennweite eines Rohrs, die Form und Seiten eines Kanals) |
| Verbundene Anschlüsse verschiedener Systeme | Zum Beispiel ein Rücklaufkanal an einem Zuluftauslass |
| Ein Rohr an einen Kanal angeschlossen | Zwei Verbindungen verschiedener Art treffen sich |
| Keine Ausrüstung in seinem Netz versorgt es | Nichts, woran eine Leitung angeschlossen ist, so weit sie auch reicht, hat einen Auslass. Abflüsse, Regenwasser und Entlüftungen werden nicht gefragt: Ihr Wasser kommt von den Armaturen |
| Am Anschluss eines Geräts fixiert, das nicht mehr im Modell ist | Das Gerät wurde gelöscht; zeichnen Sie das Ende neu oder löschen Sie die Leitung |

Fehler stehen zuerst. Klicken Sie auf eine Zeile, um das zu wählen, was sie nennt. {{ui:Schließen}} blendet die Liste aus. Die Prüfung liest das Modell, so wie es gezeichnet ist: Sie prüft Verbindungen und Größen, nie Durchflüsse, Drücke oder Abgleich.
