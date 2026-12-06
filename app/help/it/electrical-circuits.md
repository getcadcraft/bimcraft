---
title: Circuiti, lo schema del quadro e la caduta di tensione
summary: Crea circuiti che appartengono a un quadro, ciascuno con il suo interruttore, il suo cavo e i dispositivi che alimenta; leggi lo schema del quadro che ne deriva; verifica il carico rispetto all'interruttore, la caduta di tensione e la sezione del conduttore; e salvali nel file IFC come veri oggetti di circuito.
keywords: circuito, circuito elettrico, interruttore, interruttore automatico, dispositivo di protezione, cavo, sezione del conduttore, conduttore, caduta di tensione, portata, capacità di corrente, schema del quadro, quadro di distribuzione, carico, ampere, fase, IfcDistributionCircuit, IfcProtectiveDevice, IfcCableSegment, rame, alluminio, AWG, mm2
from: d6278e42
---

## Cosa farai

Trasformi le etichette di circuito sui tuoi dispositivi in circuiti che si possono verificare. Un circuito appartiene a un quadro, ha un interruttore e un cavo, e alimenta dispositivi. Da ciò BimCraft calcola il carico e la corrente di ciascun circuito, quanto è lungo il suo cavo e la tensione che resta al suo ultimo dispositivo, ed elenca i circuiti di un quadro come uno schema.

Ti serve un quadro nel modello: posizionalo con {{ui:Build}}, {{ui:Electrical}}, **Panel**. Vedi [Il piano elettrico](topic:electrical-plan).

## Crea i circuiti

1. Apri la scheda {{ui:Calculations}} del pannello di destra e scegli {{ui:Circuits}}.
2. Scegli il **Panel**.
3. Clicca {{ui:Make circuits from the device labels}}. Ogni etichetta di circuito che i tuoi dispositivi già portano (la casella **Circuit** dello strumento Electrical) diventa un circuito su questo quadro, che alimenta i dispositivi che la portano. È un solo passo: {{key:Mod+Z}} lo annulla.
4. Oppure clicca {{ui:Add a circuit}} per un circuito vuoto, e spunta i suoi dispositivi.

## Imposta un circuito

Clicca un circuito nella tabella. Sotto la tabella puoi cambiare:

- il suo **name** e il suo **number** sul quadro (l'etichetta di circuito propria dei dispositivi segue il numero);
- la **breaker rating** in ampere, i **poles** (3 poli è un circuito trifase) e la **phase** su cui sta;
- i **volts** (lascia vuoto per la tensione abituale dei suoi dispositivi);
- il **conductor**: rame o alluminio, e la sua **size** in mm², come calibro AWG (12 AWG, 1/0) oppure in kcmil;
- la **cable length**. Lasciala vuota e BimCraft la calcola dalla pianta: dal quadro al dispositivo più vicino, poi al successivo più vicino, e così via, misurata perpendicolarmente all'edificio e con le altezze dei dispositivi. Digita una lunghezza per usare la tua.

Spunta o togli la spunta ai dispositivi che il circuito alimenta. Un dispositivo sta su un circuito alla volta: spuntarlo qui lo toglie dall'altro.

## Leggi lo schema del quadro

La tabella è lo schema del quadro: numero, circuito, interruttore, carico in watt, corrente, cavo, lunghezza del cavo, caduta di tensione e se passa. Sotto di essa c'è il carico su ogni fase. {{ui:Save the schedule (CSV)}} salva ogni colonna, con anche poli, fase, tensione e il numero di dispositivi.

Lo schema non è digitato: viene letto dai circuiti. Sposta un dispositivo su un altro circuito, cambia un carico, o sposta una presa lungo il suo muro, e lo schema segue.

## Verifica i circuiti

Clicca {{ui:Check}}. Ogni circuito viene verificato per:

- **Load.** La corrente dei suoi dispositivi rispetto alla portata dell'interruttore.
- **Voltage drop.** La caduta all'ultimo dispositivo rispetto al limite (3 % per cominciare).
- **Wire size against the breaker.** Solo quando hai inserito una tabella di portata (sotto).

I problemi sono elencati sotto la tabella e nel pannello Problems. Quando passerebbe un cavo più grande, {{ui:Use the proposed size}} lo cambia in un solo passo.

## Come si calcolano i numeri

Nulla di qui viene dalle tabelle di un prontuario normativo.

- **La resistenza** deriva dal metallo: rame 1,7241e-8 Ω·m e alluminio 2,8264e-8 Ω·m a 20 °C (i valori standard pubblicati), corretti alla temperatura del conduttore che imposti (75 °C per cominciare), sulla sezione nominale del conduttore.
- **La corrente** è il carico diviso la tensione su una fase, e diviso √3 per la tensione di linea su tre fasi.
- **La caduta di tensione** è 2 × corrente × lunghezza × resistenza per metro su una fase (andata e ritorno), e √3 × corrente × lunghezza × resistenza per metro su tre. Ogni dispositivo prende la sua corrente nel punto in cui si trova lungo il cavo, quindi un circuito con il carico distribuito cade meno di uno con tutto il carico all'estremità. Una lunghezza di cavo digitata prende tutto il carico alla sua estremità.
- **Le sezioni AWG** sono calcolate dalla definizione propria del calibro, e le sezioni metriche sono le sezioni nominali standard.

La resistenza è quella di un conduttore pieno della sezione nominale. Il cavo a fili ha qualche percento in più: imposta **Resistance factor** sotto {{ui:Limits and capacity table}} se ti serve. Lì puoi anche impostare il fattore di potenza e una reattanza del cavo.

## La tua tabella di portata

Quanta corrente può portare un cavo dipende dal suo isolamento, da come è installato, da quanti cavi corrono insieme e dalla temperatura attorno ad esso. Il tuo codice elettrico tabella questo, e BimCraft non include la tabella di alcun codice.

Apri {{ui:Limits and capacity table}}, scrivi di che tabella si tratta, e digita o incolla le sue righe, una sezione per riga: la sezione, una virgola, gli ampere. Per esempio una riga per 2,5 mm² e una riga per 4 mm², con le correnti della tua tabella. Clicca {{ui:Save in the model}}. La tabella è conservata nel file del modello, quindi chiunque lo apra verifica con la stessa.

Con una tabella, un conduttore che porta meno della portata del suo interruttore è un problema, e una sezione proposta porta anche la portata dell'interruttore. Senza tabella, BimCraft lo dice: le sezioni sono giudicate solo dalla caduta di tensione, e la portata non viene verificata.

## Cosa c'è nel file IFC

Salvando come IFC i circuiti sono oggetti che un altro programma può leggere:

- ogni circuito è un IfcDistributionCircuit (in un modello IFC2X3: IfcElectricalCircuit) che raggruppa i suoi dispositivi, il suo interruttore e il suo cavo;
- l'interruttore è un IfcProtectiveDevice, un interruttore automatico, che fa parte del quadro, con la sua corrente nominale, tensione e poli;
- il cavo è un IfcCableSegment con la sezione del suo conduttore, il suo materiale e la sua lunghezza; una porta lo unisce all'interruttore;
- il quadro ha un IfcDistributionSystem elettrico composto dai suoi circuiti, che serve l'edificio.

Ogni dispositivo porta ancora il suo numero di circuito come testo, così i file più vecchi e gli altri abachi leggono come prima.

## Lascia fare al tuo assistente

Con un assistente connesso (Settings, Assistants, con le modifiche consentite) puoi chiederlo a parole: "crea i circuiti dalle etichette sul quadro P1, dai ai circuiti delle prese interruttori da 16 A e rame da 2,5 mm², poi verificali". Gli strumenti sono `circuits_list`, `circuits_check`, `panel_schedule_get`, `circuit_add`, `circuit_change`, `circuit_devices_set`, `circuits_delete`, `circuits_convert` e `circuit_settings_set`. Ogni modifica è un passo di annullamento, e `circuits_check` dice quali verifiche ha eseguito e come.

:::warning
Questo è un ausilio di progetto, non un'approvazione. I carichi sono le cifre di pianificazione dei dispositivi finché non digiti quelli reali, non si applica alcuna diversità, il percorso del cavo è una stima finché non ne digiti la lunghezza, e la portata di corrente vale solo quanto la tabella che inserisci. L'elettricista o l'ingegnere dimensiona l'impianto e verifica il codice.
:::

:::note
Il cavo non ha un percorso disegnato né una forma nel modello: è un record con una lunghezza. Passerelle portacavi e canaline sono disegnate e verificate per riempimento nella scheda **Cables**.
:::
