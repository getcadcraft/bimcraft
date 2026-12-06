---
title: Cammina dentro un modello
summary: Cammina dentro un modello IFC all'altezza degli occhi con la tastiera, con la gravità che ti tiene sul pavimento e i muri che ti fermano.
keywords: cammina, percorso, prima persona, vola, naviga, altezza degli occhi, gravità, collisione, wasd, dentro, giro
from: d8e169a4
---

## Cosa farai

Vedi un modello come lo vedrebbe qualcuno che vi sta in piedi: cammini in un corridoio, entri in un locale, sali una scala.

## Passi

1. Apri un modello IFC e clicca {{ui:Walk}} nella barra degli strumenti.
2. Clicca sul pavimento dove vuoi stare. Ti fermi lì con gli occhi all'altezza di {{ui:Eye height}} (1,6 m per cominciare, mostrata e digitata nelle {{ui:Units}} che hai scelto: 5'-3" in piedi e pollici, 1600 in millimetri; un numero semplice è in quella unità, oppure scrivi un'unità come 1.8 m), guardando nel verso in cui guardava la vista.
3. Muoviti con {{key:W}} {{key:A}} {{key:S}} {{key:D}} oppure i tasti freccia. Tieni premuto {{key:Shift}} per andare più veloce. Trascina nella vista per guardarti intorno.
4. Premi {{key:Esc}} oppure clicca {{ui:Done}} per fermarti. La vista resta dov'eri, pronta per essere ruotata.

## Cosa dovresti vedere

- La **gravità** ti tiene sul pavimento sotto di te e ti fa salire gradini e scale. Disattivala per volare: {{key:E}} oppure {{key:PageUp}} ti fa salire, {{key:Q}} oppure {{key:PageDown}} ti fa scendere.
- **Stop at walls** ti ferma poco prima di muri, porte e qualunque altra cosa sia sulla strada, e ti lascia scivolare lungo di essi. Disattivalo per camminare attraverso.
- **Doors open by themselves** (attivo all'inizio): una porta si apre quando le arrivi vicino, di fronte o appena oltre, e si richiude circa un secondo dopo che ti sei allontanato di più di 2 m. Una porta a un battente si apre nel verso in cui la disegna la pianta, una porta doppia apre entrambi i battenti, una porta scorrevole scorre lungo il muro, e ogni altra porta (pieghevole, girevole, a rullo, oppure una per cui il file non dà alcun modo di aprirla) sfuma e torna. La porta è l'intero pezzo di porta, telaio e battente insieme, quindi il telaio si muove con essa. Una porta aperta per più di quattro quinti non ti ferma; ti fermano il muro e ciò che resta del telaio.
- Con **Doors open by themselves** disattivato, una porta chiusa ti ferma. Premi {{key:F}} per aprire la porta davanti a te, oppure cliccala. Allontanarti di nuovo la richiude.
- Una porta la cui proprietà personalizzata **Locked** è Yes (oppure True, oppure 1; sulla porta o sul suo tipo, in un qualunque set di proprietà) resta chiusa, ti ferma, e lo dice quando premi {{key:F}} o la clicchi.
- Le porte si muovono solo nella vista: il modello, il file e Undo non cambiano, e quando premi {{key:Esc}} ogni porta torna dove il file la pone. Un percorso salvato si riproduce con le porte che si aprono al tuo passaggio, una volta che hai camminato in questo modello; un video renderizzato di un percorso non mostra ancora le porte aperte. Finestre, portoni di garage e ascensori non si muovono.
- Gli elementi nascosti e trasparenti, e ciò che una sezione taglia via, non ti fermano e non vi stai sopra.

## Errori comuni

- **Premo W e non succede nulla.** I tasti vanno a una casella in cui stai scrivendo: clicca prima nella vista.
- **Sono caduto da molto in alto.** Non c'era un pavimento sotto quel punto (un'apertura, oppure il pavimento è nascosto). Disattiva la gravità, oppure inizia su un pavimento.

## Avanti

- [Nascondi, isola e rendi trasparenti elementi](topic:hide-and-isolate)
- [Taglia un modello IFC con un piano di sezione](topic:section-plane)
