---
title: Aggiungi un motore di rendering con un add-on
summary: Che cosa può aggiungere un add-on all'elenco Engine della finestra Render, il permesso necessario per eseguire un programma, e che cosa Studio controlla e chiede.
keywords: add-on, addon, motore, motore di rendering, sviluppatore, engine.run, permesso, programma, script, firmato, studio, api
from: 01735b92
---

Un add-on (Impostazioni › Add-on) può aggiungere un motore all'elenco Engine di {{ui:Render}}. Per gli autori di add-on, [Scrivi un add-on per BimCraft](topic:addon-api) indica dove è descritta l'API; in breve:

- L'add-on registra un motore con un id che inizia con il proprio nome, un nome, impostazioni facoltative e **oppure** un programma da eseguire **oppure** una funzione in JavaScript che disegna l'immagine.
- Un motore che esegue un programma richiede il permesso **`engine.run`**, mostrato prima dell'installazione e in Impostazioni. Viene eseguito solo in Studio; nel browser appare come un file da salvare.
- L'add-on indica il programma (un semplice nome di file, mai una shell), uno script che si trova **all'interno dell'add-on firmato** e gli argomenti, composti da segnaposto e parole semplici. Studio trova il programma oppure ti chiede di indicarlo una volta.
- La prima volta che un add-on esegue un programma, **Studio ti chiede nella sua finestra**: quale add-on, quale programma, e che uno script può fare tutto ciò che può fare il programma. Consenti solo un add-on di cui ti fidi. La tua risposta viene ricordata per quell'add-on e quel programma.
- Il pacchetto (la scena in USD e un file di impostazioni, con il file glTF quando l'add-on lo richiede) e lo script dell'add-on vanno in una cartella temporanea nuova, il programma viene eseguito lì, e l'immagine torna contrassegnata con il nome del motore dell'add-on.

:::note
Gli add-on possono aggiungere motori di rendering solo dalla versione 1.4 dell'API degli add-on. Un esempio completo per un renderer open source a riga di comando è nel suo repository; non è ancora stato eseguito in quel renderer.
:::
