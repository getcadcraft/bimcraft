---
title: Viste, intervalli di vista e tavole proprie
summary: Trova ogni pianta, prospetto, sezione, vista 3D, abaco e tavola nel browser di progetto, imposta come viene tagliata ogni pianta e cosa mostra, crea ingrandimenti, disegna linee e tratteggi in una sola vista, conserva le impostazioni nei modelli di vista, e disponi tavole proprie.
keywords: solo annotazioni, verifica annotazioni, attenua il modello, nascondi il modello, isola annotazioni, ingrandimento, vista di ingrandimento, vista di dettaglio, pianta ingrandita, disegno, linee di dettaglio, linee di disegno, tratteggio, regione tratteggiata, regione riempita, motivo di riempimento, pianta del soffitto riflesso, rcp, pianta del soffitto, griglia del soffitto, apparecchi di illuminazione, browser di progetto, viste, intervallo di vista, ritaglio, regione di ritaglio, vista ritagliata, scala della vista, sottofondo, mostra un altro livello, retino, piano di taglio, altezza di taglio, alto, basso, profondità della vista, visibilità, categorie, nascondi nella vista, modello di vista, modelli, tavola, cartiglio, finestra di vista, scala, disponi tavole, layout, pdf, impostazioni della vista della pianta, browser
from: 5b2f8442
---

## Cosa farai

Lavori nel modo in cui sono organizzati i progetti BIM: ogni vista in un unico elenco, ogni pianta tagliata dove vuoi, le stesse impostazioni per più piante tramite un modello, e tavole che disponi da te.

## Il browser di progetto

1. Attiva {{ui:Draw}}. Il pannello a sinistra ha un {{ui:Project browser}} sotto i modelli.
2. Elenca:
   - **Floor plans**: ogni livello. Clicca su uno per vederne la pianta. Il pulsante a cursore accanto ad esso imposta il suo intervallo di vista (sotto). Una pianta che segue un modello mostra il nome del modello.
   - **Ceiling plans**: la pianta riflessa del soffitto di ogni livello (sotto).
   - **Callouts**: ogni ingrandimento con la vista su cui è disegnato, e {{ui:New callout}}. **Missing** elenca gli ingrandimenti la cui vista non esiste più.
   - **Elevations** e **Sections**: i quattro lati e ogni linea di sezione. Clicca su uno per aprirlo come vista nella stessa area di disegno in cui si mostrano le piante, come si apre una pianta. La vista aperta è contrassegnata come corrente, e un clic su una riga di pianta ti riporta alla pianta. Il set di disegni (le tavole su cui queste viste sono disegnate) ha un proprio pulsante, {{ui:Drawing set…}}, sotto **Sheets**. Vedi [Modifica in prospetti e sezioni](topic:edit-in-elevations).
   - **3D views**: le viste che hai salvato con {{ui:Views}}.
   - **Schedules**: clicca su uno per mostrarlo sotto la pianta.
   - **Sheets**: le tavole che hai creato, {{ui:New sheet}}, e {{ui:Drawing set…}} per l'intero set ricavato dal modello.
   - **View templates**, con {{ui:New template}}, e **Links** (i modelli collegati).
   - Molte viste? Tienile in cartelle proprie con {{ui:By folder}} (vedi Cartelle proprie, più sotto).

## Imposta l'intervallo di vista di una pianta

1. Clicca il pulsante a cursore accanto a un livello in **Floor plans**.
2. Imposta le altezze, sopra quel livello:
   - **Cut at**: dove la pianta taglia muri, porte e finestre (1200 mm, circa 4 ft, a meno che tu non lo cambi).
   - **Top**: gli elementi sopra il taglio e sotto la sommità sono disegnati tratteggiati (un mobile alto, una trave). Lascialo vuoto per l'altezza del livello.
   - **Bottom** e **Depth below the bottom**: gli elementi più bassi del taglio sono disegnati con linee sottili fino al fondo, e fin quanto è sotto di esso.
3. Sotto **Shown in this plan**, deseleziona ciò che questa pianta esclude: arredi, locali, pilastri e così via.
4. Per escludere singoli elementi: selezionali nella pianta o nella vista 3D, apri la finestra e clicca {{ui:Hide the selected here}}. {{ui:Show them all}} li riporta.
5. Clicca {{ui:Use these settings}}.

La pianta viene tagliata di nuovo subito, e il set di disegni e le tue tavole la seguono. La sezione di una nuvola di punti segue anch'essa l'altezza di taglio.

## Ritaglia una pianta, dalle una scala, mostra un altro livello sotto di essa

Tutte e tre stanno nella stessa finestra (il pulsante a cursore accanto a un livello):

- **Scale**: la scala con cui la pianta viene stampata ({{ui:Print}} sulla barra della pianta) e con cui entra in una tavola. **Fit** sceglie la scala standard più grande che entra.
- **Crop region**: clicca {{ui:Draw on the plan…}}, poi clicca un angolo e l'angolo opposto sulla pianta ({{key:Esc}} si ferma). La pianta fuori dalla regione è velata sullo schermo, e puoi comunque lavorarci; stampata, nelle tavole e nel set di disegni, la pianta mostra solo ciò che sta dentro. {{ui:Clear}} toglie il ritaglio. {{ui:Fit}} adatta il ritaglio.
- **Underlay**: scegli un altro livello. I suoi muri, gli elementi tagliati, porte e finestre vengono disegnati chiari sotto questa pianta, per allineare le cose con il livello sotto o sopra. Non puoi selezionarli qui, e si stampano in grigio chiaro.

Un modello di vista porta con sé la scala insieme alle altezze e alle categorie. La regione di ritaglio e il sottofondo appartengono sempre all'unica pianta.

## La pianta del soffitto di un livello

Ogni livello ha una pianta riflessa del soffitto accanto alla sua pianta: la pianta vista dal basso, per disporre i soffitti e ciò che vi è appeso.

1. Clicca il livello sotto **Ceiling plans** nel browser, oppure scegli {{ui:Ceiling plan}} accanto al livello sulla barra della pianta.
2. I muri sono tagliati a 2300 mm (circa 7'-6"). Si disegna ciò che sta sopra quel taglio e sotto l'altezza del livello: soffitti con la loro griglia e un'etichetta di altezza (`CLG 2438`), apparecchi di illuminazione, travi. Porte, finestre e ciò che sta sotto il taglio vengono esclusi.
3. Per creare un soffitto, usa {{ui:Ceiling}} come sulla pianta di piano, poi selezionalo e scegli il suo **Pattern** in Properties. Vedi [Locali, solai, soffitti e tetti](topic:floors-and-roofs).
4. Per appendervi un apparecchio, posiziona l'elemento dalla libreria mentre la pianta del soffitto è mostrata: va in **At the ceiling**. Vedi [Posiziona attrezzature e arredi dalla libreria](topic:place-from-library).
5. Il pulsante a cursore accanto a una pianta del soffitto imposta il suo taglio e la sua sommità, la scala, le categorie, la regione di ritaglio e il sottofondo, come per una pianta di piano. Le piante del soffitto non prendono un modello di vista.

Viene disegnata nello stesso verso della pianta di piano (una pianta riflessa, non un'immagine speculare). Un soffitto più basso del taglio non viene disegnato: abbassa il taglio per la pianta del soffitto di quel livello. Le piante del soffitto vanno sulle tue tavole come le piante; il set di disegni non le aggiunge da solo.

## Crea un ingrandimento

Un ingrandimento mostra una parte di una pianta più grande, alla propria scala, come vista propria: una cucina, una scala, lo spigolo di un muro.

1. Mostra la pianta, la pianta del soffitto o l'ingrandimento a cui appartiene.
2. Scegli {{ui:Annotate}} › {{ui:Callout}} sulla barra della pianta (oppure {{ui:New callout}} nel browser), poi clicca un angolo dell'area e l'angolo opposto. {{key:Esc}} si ferma.
3. L'ingrandimento viene creato a 1:20 (1/2" = 1'-0" in piedi e pollici). Il suo rettangolo e un'etichetta tonda vengono disegnati sulla pianta.
4. Clicca sull'etichetta con {{ui:Select}}, oppure sull'ingrandimento nel browser, per aprirlo: la pianta mostra solo quell'area, alla scala dell'ingrandimento. La barra dice {{ui:Callout:}} e il suo nome; {{ui:Up}} torna alla vista su cui è disegnato.
5. Il pulsante a cursore accanto ad esso (nel browser o sulla barra) lo rinomina, ne cambia la scala, ridisegna il suo rettangolo o lo elimina.

Un ingrandimento mostra ciò che mostra la sua vista: lo stesso taglio, le stesse categorie, i soffitti di una pianta del soffitto. Un ingrandimento di un ingrandimento funziona allo stesso modo. Metti un ingrandimento su una tavola come una pianta; la sua etichetta dice poi dove si trova (`1 / A-501`: la prima vista sulla tavola A-501). {{ui:Print}} in un ingrandimento stampa solo quell'area alla sua scala.

Eliminare un ingrandimento elimina anche gli ingrandimenti disegnati al suo interno, e le linee e i tratteggi disegnati in essi (ti viene chiesto prima). Se il livello su cui è disegnato un ingrandimento viene eliminato, l'ingrandimento resta sotto **Missing** finché non lo elimini, e le tavole su cui si trova lo segnalano come mancante.

## Disegna linee e tratteggi in una sola vista

Il disegno è un lavoro 2D che appartiene a una sola vista: note con linee, un'area tratteggiata di calcestruzzo o terra, una regione riempita. Non compare mai nella vista 3D e mai in un'altra pianta.

1. Mostra la pianta di piano, la pianta del soffitto o l'ingrandimento su cui disegnare.
2. Scegli tra {{ui:Annotate}} sulla barra della pianta:
   - {{ui:Line}}: clicca dove inizia e dove finisce. La linea successiva inizia dove è finita l'ultima; {{key:Enter}} ricomincia da capo.
   - {{ui:Polyline}}: clicca i suoi punti; {{key:Enter}} oppure un doppio clic la termina, un clic sul suo primo punto la chiude.
   - {{ui:Rectangle}}: due angoli opposti.
   - {{ui:Hatch region}}: scegli il **Pattern** (Solid, Diagonal, Cross-hatch, Concrete, Insulation, Earth) e la sua scala sulla barra, poi clicca gli angoli; {{key:Enter}}, un doppio clic o un clic sul primo angolo lo chiudono. Con {{ui:Fill a room}} spuntato, un clic in un locale tratteggia il suo contorno.
3. I punti si agganciano come fanno i muri; {{key:Shift}} mantiene una linea squadrata, e puoi digitare una lunghezza come per i muri. {{key:Backspace}} toglie l'ultimo punto.

Seleziona una linea o un tratteggio con {{ui:Select}} sulla pianta. Properties cambia il motivo e la scala di un tratteggio e ha {{ui:Move…}} (clicca il punto da cui spostare, poi dove va). {{key:Delete}} lo elimina. Ogni linea, tratteggio e modifica è un passo.

Linee e tratteggi si stampano con la pianta, vanno sulle tue tavole insieme ad essa e sono nel set di disegni. Deseleziona **Annotations** in un intervallo di vista per escluderli da quella vista.

## Scale in una vista

Le impostazioni di una pianta hanno **Stairs in questa view**: outline, simple, full oppure by scale, con i numeri delle pedate e una linea di interruzione. Vedi l'argomento Scale e parapetti, sezione Come sono disegnate le scale in una vista.

## Verifica le annotazioni di una vista

Prima di emettere una pianta puoi mettere da parte il modello per un minuto e guardare ciò che vi è scritto: ogni porta ha la sua etichetta, nessuna quota è duplicata, la nota è dove dovrebbe essere.

1. Mostra la pianta di piano, la pianta del soffitto o l'ingrandimento.
2. Accanto al tipo di vista, scegli **Annotations only**: **Model faded** disegna muri, porte, riempimenti e linee in un unico grigio chiaro e lascia le annotazioni per intero; **Model hidden** non disegna alcun modello. Le teste delle griglie e i segni di sezioni, prospetti e ingrandimenti restano in entrambi i casi. Un banner sulla pianta dice "Annotations only" e ha **Switch off**.
3. Scegli un tipo per guardare una sola cosa: **All annotations**, **Only dimensions**, **Only tags** (etichette di locali), **Only notes** oppure **Only marks**.
4. Tieni premuto {{key:Shift}} e trascina sulla pianta per prendere quote e note nel riquadro; un clic ne prende una. Vengono prese solo le annotazioni mentre l'interruttore è attivo. {{key:Delete}} le elimina, e {{key:Ctrl}}+{{key:Z}} le riporta.

L'interruttore vale per questa sessione e solo per questa vista. Non viene salvato nel file, in una copia della vista o in un modello di vista, e non cambia ciò che la vista esclude: **Switch off** restituisce la pianta esattamente com'era. Una vista che esclude le annotazioni nel proprio intervallo lo dice sul banner; **Show them for the check** le mostra fino a quando disattivi l'interruttore, senza cambiare le impostazioni della vista.

{{ui:Print}} con l'interruttore attivo chiede prima: **Print as shown** oppure **Print the full view**. Le tavole usano sempre la vista completa. Linee di dettaglio e tratteggi sono disegnati con il modello, quindi Model hidden li toglie anche loro.

## Conserva le impostazioni in un modello di vista

1. Clicca {{ui:New template}} nel browser, oppure {{ui:Save as a template…}} nell'intervallo di vista di una pianta (quella pianta poi lo usa).
2. Dagli un nome, imposta altezze e categorie, e clicca {{ui:Save the template}}.
3. Nell'intervallo di vista di una pianta qualsiasi, scegli il modello. La pianta prende le sue altezze e le sue categorie; cambia il modello per cambiare ogni pianta che lo usa. Gli elementi che hai nascosto uno per uno restano nascosti nella loro pianta.
4. Clicca su un modello nel browser per cambiarlo, rinominarlo o eliminarlo. Eliminandolo, le sue piante conservano le sue impostazioni come proprie.

## Disponi una tavola propria

1. Clicca {{ui:New sheet}}. Digita il suo numero e il suo titolo e scegli la carta.
2. Clicca {{ui:Add}} accanto a una pianta, una pianta del soffitto, un ingrandimento, un prospetto, una sezione o un abaco. Finisce al centro della tavola.
3. Trascinala dove va. Con essa selezionata, scegli una **Scale**, oppure lasciala sulla scala della pianta (quando la pianta ne ha una), altrimenti la scala che sta in un terzo della tavola. {{ui:Take off the sheet}} la rimuove.
4. Clicca {{ui:Save the sheet}}. Compare sotto **Sheets**; cliccaci per cambiarla in seguito.
5. {{ui:Download as PDF}} salva quella tavola come una pagina.

### Cartelle proprie

Un progetto con molte viste può tenerle insieme in cartelle che nomini: il set per la concessione, le viste della cucina, la fase 2. Una cartella può contenere qualunque tipo di vista, e gli elenchi per tipo restano come sono.

- Passa l'inizio del Project browser tra {{ui:By kind}} e {{ui:By folder}}. La scelta viene conservata in questo browser. By folder mostra prima le tue cartelle, poi **Not in a folder** con le altre viste, elencate per tipo.
- {{ui:New folder}} (oppure il clic destro) chiede un nome di 1–60 caratteri. Le cartelle vanno **al massimo tre livelli** in profondità e un progetto ne contiene fino a 200.
- **Trascina** una riga di vista su una cartella per inserirla. Una vista sta in una sola cartella al massimo. Trascina su un'altra vista in una cartella per metterla prima o dopo quella, e trascina una cartella per riordinarla o annidarla. Trascina una vista su **Not in a folder** per toglierla.
- **Clic destro** su una riga di vista (anche in By kind) per {{ui:Move to folder}}: la cartella in cui si trova è spuntata. Lo stesso menu ha {{ui:Move up}} e {{ui:Move down}}; {{key:Alt+Up}} e {{key:Alt+Down}} fanno lo stesso da tastiera.
- **Rinomina** una cartella sul posto con {{key:F2}} o dal suo menu. **Elimina** una cartella chiede prima e dice che le sue viste restano: tornano in **Not in a folder**, e una vista non viene mai eliminata con la sua cartella. Annulla riporta la cartella con ciò che conteneva.
- Il menu di una cartella ha {{ui:Open all views}} (con le schede delle viste attive, una scheda per ciascuna; senza, si apre la prima e la riga di stato nomina le altre) e {{ui:Place all on a new sheet}}, che apre una nuova tavola con le viste della cartella. Sono incluse le viste nelle sue sottocartelle.
- Una vista che duplichi finisce nella stessa cartella della vista da cui è nata. Una vista che elimini lascia la sua cartella.
- Le cartelle sono elementi di albero con uno stato espanso: usa i tasti freccia per muoverti tra le righe, Destra e Sinistra per aprire e chiudere una cartella.
- Le cartelle sono conservate nel file di progetto insieme alle viste, quindi tornano quando lo apri, e i file più vecchi si aprono senza cartelle. Servono solo per le viste; le tavole e le cartelle che si riempiono da sole secondo una regola non sono ancora realizzate.

### Apri una vista posizionata su una tavola

- **Doppio clic** su una vista posizionata nell'editor di tavole (oppure selezionala e premi Invio) per aprirla. Un trascinamento la sposta e non la apre mai.
- **Clic destro** su di essa per {{ui:Open view}} oppure {{ui:Open all views of this sheet}}. Nel Project Browser, il piccolo pulsante sulla riga di una tavola, {{ui:Open its views}}, fa lo stesso.
- Con le schede delle viste attive, ogni vista si apre in una scheda propria; senza, si apre la prima e la riga di stato nomina le altre.
- Un abaco posizionato apre l'abaco. Un cartiglio, un'immagine o un blocco di note non hanno vista, e la riga di stato lo dice.
- L'editor di tavole si chiude per mostrare la vista: le modifiche alla tavola non salvate non vengono conservate. Aprire una vista non cambia nulla nel modello e non aggiunge alcun passo di annullamento.
- **On sheet**: una vista aperta che è posizionata su una tavola mostra {{ui:On sheet A-101}} sopra di sé (più tavole: un breve elenco). Cliccaci per aprire quella tavola; il riquadro della vista lampeggia.

## Cosa dovresti vedere

- Piante tagliate alle tue altezze, con ciò che sta sopra il taglio tratteggiato e ciò che hai tolto escluso.
- Una pianta ritagliata velata fuori dalla sua regione sullo schermo e tagliata su di essa sulla carta, alla scala che le hai dato.
- Una pianta del soffitto con le griglie dei soffitti e le etichette di altezza, e gli apparecchi al soffitto.
- Ingrandimenti con il loro rettangolo ed etichetta sulla pianta, ciascuno che si apre alla propria scala.
- Linee e tratteggi solo nella vista in cui li hai disegnati.
- Le tue tavole ridisegnate dal modello ogni volta che le apri, così corrispondono sempre ad esso. Una vista il cui livello o la cui linea di sezione è stata eliminata viene segnalata, non disegnata.
- Ogni modifica qui è un passo: {{key:Mod+Z}} la riporta indietro.

:::note
Tutto questo è conservato nel file IFC come set di proprietà che gli altri programmi non toccano: l'intervallo di vista di ogni livello e la sua pianta del soffitto sul livello, i modelli, gli ingrandimenti e le tue tavole sul progetto. Linee e tratteggi sono annotazioni IFC nel loro livello, quindi gli altri programmi li vedono come curve 2D e aree tratteggiate (il loro disegno di ogni motivo), ma non sanno a quale vista appartengono.
:::

:::tip
Altri programmi BIM chiamano il taglio intervallo di vista o piano di taglio, i modelli modelli di vista o impostazioni di vista, le linee di disegno linee di dettaglio, e le regioni tratteggiate regioni riempite. Le idee sono le stesse; le impostazioni di vista non viaggiano verso di essi.
:::
