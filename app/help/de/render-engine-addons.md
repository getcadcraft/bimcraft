---
title: Eine Render-Engine mit einem Add-on hinzufügen
summary: Was ein Add-on zur Liste Engine des Dialogs Rendern hinzufügen kann, die Berechtigung, die es braucht, um ein Programm auszuführen, und was Studio prüft und fragt.
keywords: Add-on, Addon, Engine, Render-Engine, Entwickler, engine.run, Berechtigung, Programm, Skript, signiert, Studio, API
from: 01735b92
---

Ein Add-on (Einstellungen › Add-ons) kann der Liste Engine von {{ui:Rendern}} eine Engine hinzufügen. Für Add-on-Autoren beschreibt [Ein Add-on für BimCraft schreiben](topic:addon-api), wo die API beschrieben ist; kurz gesagt:

- Das Add-on registriert eine Engine mit einer Kennung, die mit seiner eigenen beginnt, einem Namen, optionalen Einstellungen und **entweder** einem auszuführenden Programm **oder** einer Funktion in JavaScript, die das Bild zeichnet.
- Eine Engine, die ein Programm ausführt, braucht die Berechtigung **`engine.run`**, die vor der Installation und in den Einstellungen angezeigt wird. Sie läuft nur in Studio; im Browser erscheint sie als Datei zum Speichern.
- Das Add-on nennt das Programm (einen einfachen Dateinamen, nie eine Shell), ein Skript, das **im signierten Add-on liegt**, und Argumente aus Platzhaltern und einfachen Wörtern. Studio findet das Programm oder bittet Sie einmal, darauf zu zeigen.
- Beim ersten Mal, dass ein Add-on ein Programm ausführt, **fragt Studio Sie in seinem eigenen Dialog**: welches Add-on, welches Programm, und dass ein Skript alles tun kann, was das Programm kann. Erlauben Sie es nur einem Add-on, dem Sie vertrauen. Ihre Antwort wird für dieses Add-on und dieses Programm gemerkt.
- Das Paket (die Szene als USD und eine Einstellungsdatei, mit der glTF-Datei, wenn das Add-on sie verlangt) und das Skript des Add-ons kommen in einen frischen temporären Ordner, das Programm läuft dort, und das Bild kommt zurück, markiert mit dem Namen der Engine des Add-ons.

:::note
Add-ons können nur dann Render-Engines hinzufügen, wenn sie die Add-on-API 1.4 verwenden. Ein ausgearbeitetes Beispiel für einen quelloffenen Renderer für die Befehlszeile steht in seinem eigenen Repository; es wurde mit diesem Renderer noch nicht ausgeführt.
:::
