---
title: Edifici vicini e lotto da CivilCraft
summary: Prendi gli edifici e il lotto che Address to site di CivilCraft ha trovato attorno a un indirizzo come suggerimenti, e aggiungi quelli che spunti.
keywords: sito, indirizzo, lotto, vicini, contesto, civilcraft, ccsite, edifici, contorno del sito, suggerisci, vicini
from: 770e03cc
---

## Cosa fa

In CivilCraft, Surface › More › Address to site trova gli edifici, il lotto, la zonizzazione, la zona alluvionale e il suolo attorno a un indirizzo, da dati aperti. Il suo pulsante "Send to BimCraft as suggestions" (oppure "Save the site as a file", poi apri il file `.ccsite.json` qui) li porta a BimCraft. Non viene aggiunto nulla finché non lo dici tu.

## Come si usa

1. Avvia o apri un modello. Il punto dell'indirizzo si trova all'origine del livello in cui sei.
2. Una finestra elenca ogni edificio vicino e il lotto, con una casella di controllo. Togli la spunta da ciò che non vuoi.
3. Gli edifici la cui altezza non è stata indicata dalla fonte usano l'altezza digitata in cima alla finestra. Un edificio che ha dato solo il numero di piani conta 3 m per piano, e la finestra lo dice.
4. Premi "Add the ticked ones". Gli edifici diventano muri attorno alle loro impronte, alti quanto indicato, in un solo passo di annullamento. Il lotto diventa il contorno del sito, come secondo passo di annullamento.

Zonizzazione, zona alluvionale e suolo sono elencati solo a titolo informativo; non vengono disegnati.

## Da sapere

- I contorni sono buoni quanto i dati aperti: OpenStreetMap e i livelli catastali comunali differiscono molto da luogo a luogo. Verifica ciò che conta con un rilievo.
- Le posizioni sono metri a est e a nord del punto dell'indirizzo, su un'approssimazione piana, accurate a qualche metro entro pochi chilometri.
- I dati portano le licenze delle loro fonti (OpenStreetMap è ODbL); la finestra mostra la riga di attribuzione.

## Un sito, modificato in entrambe le app

Oltre ai suggerimenti una tantum qui sopra, BimCraft e CivilCraft possono condividere un unico sito che entrambe le app tengono aggiornato. Questo è il collegamento al sito.

1. In CivilCraft, apri {{ui:Site link}} e premi {{ui:Start a link and open BimCraft}}. Vengono inviati il terreno, i muri di sostegno, le parti di strada, i cordoli, i parcheggi e le recinzioni. (Puoi anche premere {{ui:Save site link file}} in CivilCraft e aprire il file in BimCraft.)
2. In BimCraft gli oggetti arrivano come elementi reali del sito: puoi selezionarli, vederli in pianta e in 3D, e inserirli negli abachi. Il pulsante {{ui:Site link}} elenca ciò che è collegato e ciò che è cambiato, con il tipo di ogni oggetto: {{ui:Existing ground}}, {{ui:Retaining wall}}, {{ui:Road part}}, {{ui:Curb}}, {{ui:Parking lot}} e {{ui:Fence}}.
3. Quando CivilCraft invia di nuovo il sito, BimCraft mostra una barra: "Site changed in CivilCraft: N changed, N new, N removed." Premi {{ui:Update}} per accettarlo, {{ui:Show what changed}} per vederlo prima, oppure spunta {{ui:Update automatically}}.

Questi oggetti sono fatti in CivilCraft e modificati lì. Un muro o un lotto collegato mostra "Made in CivilCraft" in {{ui:Properties}} con il suo stato (collegato, cambiato in CivilCraft, cambiato qui e in attesa, rimosso in CivilCraft). Alcuni valori si possono cambiare da BimCraft: lo {{ui:Thickness}} di un muro di sostegno, e la regione di parcheggio e il {{ui:Bay angle}} di un parcheggio. Il campo chiede a CivilCraft di fare la modifica ({{ui:Ask CivilCraft to change it}}), e l'oggetto mostra la nuova versione quando CivilCraft invia di nuovo il sito. Se CivilCraft non accetta una modifica, BimCraft lo dice, e {{ui:Restore my change}} riporta indietro la tua modifica.

Ciò che BimCraft invia nell'altra direzione: premi {{ui:Send my buildings and regions to CivilCraft}} per inviare i tuoi edifici, il contorno del sito e le tue regioni di terreno. CivilCraft può creare una piattaforma o un lotto a partire da essi.

Il terreno di CivilCraft arriva come terreno modificabile: vedi [Il terreno del sito, la piattaforma dell'edificio e le pavimentazioni](topic:terrain).

## Parcheggi e cordoli, inclusi gli stalli britannici

Un parcheggio di CivilCraft è un insieme di stalli in una regione la cui tabella di dimensioni viene seguita. Le regioni sono {{ui:United States}}, {{ui:United Kingdom}}, {{ui:United Kingdom (Surrey)}}, {{ui:Australia}} ed {{ui:Europe}}; CivilCraft ha anche un insieme del Buckinghamshire per gli stalli accessibili. Ogni dimensione mostra la fonte da cui è stata letta. Cambia la regione del parcheggio nelle {{ui:Properties}} di BimCraft (il campo {{ui:Parking region}}) e CivilCraft ridisegna gli stalli alle dimensioni di quella regione. I cordoli arrivano come parti di cordolo e compaiono nell'elenco di {{ui:Site link}} come {{ui:Curb}}.
