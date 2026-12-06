---
title: Menu, tasti e mouse
summary: Scegli uno stile di menu che corrisponda al modo in cui lavori già, assegna a ogni comando il tuo tasto, sposta i comandi tra i menu, e imposta cosa fanno la rotellina e ciascun pulsante del mouse.
keywords: stile dei menu, menu, barra dei menu, nastro, riga di comando, scorciatoie da tastiera, tasti di scelta rapida, tasti, personalizza, rimappa, riassegna, mouse, rotellina, inverti, direzione dello zoom, pulsante centrale, pan, orbita, tasti a due lettere, esporta, importa, cambio, familiare
from: 59bc3c0a
---

I comandi di BimCraft sono gli stessi qualunque strada tu scelga per raggiungerli. Uno **stile di menu** decide soltanto dove stanno sullo schermo, come si chiamano lì e con quali tasti vengono eseguiti, così puoi mantenere le abitudini che hai. Sceglilo in {{ui:Settings}} ({{key:Mod+,}}) › {{ui:BimCraft}} › {{ui:Menus, keys and mouse}}; il cambiamento è immediato, e questo browser lo ricorda.

## I cinque stili

| Stile | Cosa ottieni |
|---|---|
| {{ui:CadCraft}} | La barra degli strumenti e i tasti propri di BimCraft ({{key:W}} muro, {{key:D}} porta, {{key:N}} finestra, {{key:X}} sezione, {{key:F}} adatta). Il punto di partenza. |
| {{ui:Home design}} | Una barra dei menu (File, Edit, Build, Library, 3D, CAD, Tools, View) sopra una riga di strumenti da costruzione, come li dispongono i programmi di progettazione residenziale. Gli stessi tasti singoli, più {{key:Mod+L}} per la libreria, {{key:F9}} per la vista 3D, {{key:F10}} per la pianta e {{key:F11}} per entrambe. |
| {{ui:BIM ribbon}} | Schede di pulsanti grandi (Architecture, Insert, Annotate, Modify, View, Output) con un menu File e pulsanti rapidi a destra. Tasti a due lettere: {{key:W}} poi {{key:A}} per un muro, {{key:D}} {{key:R}} porta, {{key:W}} {{key:N}} finestra, {{key:S}} {{key:C}} sezione, {{key:Z}} {{key:F}} adatta. Il pulsante centrale sposta la vista; in 3D, {{key:Shift}} e il pulsante centrale orbitano, e un trascinamento con il pulsante sinistro o destro non fa nulla. |
| {{ui:Drafting classic}} | Un piccolo nastro e una riga di comando, per chi digita i comandi: WALL, DOOR, WINDOW, ROOF, U (annulla), ZOOM, SECTION, PLOT, INSERT, HELP. Inizia a digitare ovunque e le lettere vanno alla riga di comando; {{key:Enter}} esegue, {{key:Enter}} su nulla ripete l'ultimo comando, {{key:Esc}} la svuota. Il pulsante centrale sposta la vista; in 3D, {{key:Shift}} e il pulsante centrale orbitano, e un trascinamento con il pulsante sinistro o destro non fa nulla. |
| {{ui:Viewer}} | Per aprire e controllare i modelli più che per disegnarli: menu {{ui:File}}, {{ui:View}}, {{ui:Show}}, {{ui:Check}} ed {{ui:Edit}} sopra una riga di strumenti di visualizzazione (adatta, alto, fronte, lato, sezione, misura, nascondi, isola, rendi trasparente, mostra tutto, cammina). Gli strumenti da costruzione attendono in un menu {{ui:Model}} alla fine. Gli stessi tasti dello stile proprio di BimCraft. |

I menu e i nastri compaiono quando un modello è aperto o inizi un nuovo edificio; prima di allora, il pannello a sinistra apre file e avvia edifici.

:::tip
Un tasto che appartiene al layout proprio di BimCraft ma non allo stile che hai scelto non fa nulla, e la riga di stato indica dove è finito il suo comando ("In BIM ribbon, Section is SC"). {{key:Delete}}, {{key:Esc}}, {{key:Enter}}, {{key:Tab}}, {{key:Space}} e le frecce mantengono sempre il loro significato, e uno strumento in esecuzione mantiene i propri tasti: {{key:R}} e {{key:Tab}} mentre posizioni, {{key:W}} {{key:A}} {{key:S}} {{key:D}} mentre cammini, {{key:H}} con gli strumenti porta e finestra, i numeri mentre digiti una lunghezza.
:::

## Cosa cambia con lo stile

Uno stile non cambia solo dove stanno i pulsanti. Può anche cambiare le tue scorciatoie da tastiera e ciò che fanno i pulsanti del mouse. Sotto le schede degli stili, {{ui:Settings}} elenca ciò che fa lo stile che hai scelto: cosa c'è sullo schermo, cosa fa un trascinamento in 3D, quali pulsanti spostano la vista, la rotellina e la tastiera. La disposizione dello schermo sotto {{ui:Settings}} › {{ui:Global}} › {{ui:Layout}} è una scelta separata: un layout con "Ribbon" nel nome non è la stessa cosa di uno stile a nastro.

:::tip
**Un trascinamento con il sinistro non ruota più il modello 3D?** {{ui:BIM ribbon}} e {{ui:Drafting classic}} lo fanno di proposito, come fanno i programmi che seguono. In quegli stili, tieni premuto {{key:Shift}} e trascina con il pulsante centrale per orbitare, oppure usa il view cube. Per riavere l'orbita con il sinistro, scegli lo stile proprio dell'app (la prima scheda), oppure clicca su {{ui:Customize…}}, apri {{ui:Mouse}} e imposta il pulsante sinistro sotto {{ui:Drag in the 3D views}} su orbita.
:::

## Fatto a modo tuo

1. Scegli lo stile più vicino a ciò che vuoi, poi clicca su {{ui:Customize…}}.
2. In {{ui:Keys and menus}}, trova un comando (la casella di ricerca aiuta). {{ui:Add a key}} e premi il tasto, oppure due tasti di seguito per un tasto a due lettere. Clicca su un tasto per toglierlo.
3. Con una barra dei menu o un nastro, {{ui:Where it sits}} sposta il comando in un altro menu o pannello, oppure in {{ui:Keys only}}.
4. In {{ui:Mouse}}, imposta la rotellina, i pulsanti che spostano la pianta, e cosa fa ciascun pulsante nelle viste 3D.
5. Dagli un nome e clicca su {{ui:Save}}.

Salvare uno stile integrato crea una tua copia ("My Home design"); quello integrato non cambia mai. Un tasto assegnato a due comandi, o uno che verrebbe eseguito prima che un tasto a due lettere possa essere digitato, appare in rosso e va corretto prima che tu possa salvare.

## Mouse

- **Rotellina**: {{ui:Scroll up zooms in}} (l'inizio) oppure {{ui:Scroll up zooms out}}, e quanto velocemente. Un pizzico su un trackpad fa sempre lo zoom nel verso in cui si muovono le dita.
- **Sposta la pianta e i disegni con**: uno qualsiasi dei pulsanti sinistro, centrale e destro. {{key:Space}} e il trascinamento spostano anche la vista; un trascinamento con il sinistro sposta solo dove un clic non sceglierebbe o non disegnerebbe nulla.
- **Trascinamento nelle viste 3D**: {{ui:Each view's own}} mantiene i pulsanti di BimCraft (sinistro orbita, destro sposta). Oppure imposta ogni pulsante su orbita, spostamento, zoom o nulla; {{key:Shift}} con il pulsante scambia orbita e spostamento. Un clic senza trascinamento sceglie comunque.

## Aiuto e Info

{{key:F1}} o il pulsante {{ui:Help}} apre questo aiuto accanto al disegno. Il menu Help contiene anche {{ui:About BimCraft}}, che mostra la versione e l'edizione in uso, un collegamento alla pagina dell'app e un pulsante {{ui:Report a problem}}; anche la palette dei comandi lo trova.

## Portalo con te

{{ui:Export}} salva lo stile in uso come un piccolo file `.ccinput.json`; {{ui:Import…}} ne aggiunge uno, da un altro computer o da un collega. Un file importato può puntare solo ai comandi propri di BimCraft: ciò che vi è altro (un comando che questa versione non ha, un tasto che qui non funziona) viene escluso e contato nella riga di stato. {{ui:Delete this style}} rimuove uno dei tuoi.

:::note
Queste impostazioni restano in questo browser. {{ui:Use this style in every app}} sotto le schede degli stili fa aprire ogni app nel suo stile corrispondente (la sua barra degli strumenti, una barra dei menu, un nastro o Drafting classic; {{ui:Viewer}} è solo di BimCraft e non ha corrispondenza altrove), con le modifiche che hai fatto in ciascuna app; un'app senza uno stile corrispondente mantiene il proprio. Scegliere un altro stile in un'app cambia solo quella.
:::

Correlati: [Keyboard and mouse](topic:keyboard) · [BimCraft settings](topic:settings) · [Coming from other BIM and drawing programs](topic:coming-from)
