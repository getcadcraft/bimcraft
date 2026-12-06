---
title: Requisiti locali come pacchetti normativi
summary: Un pacchetto normativo può contenere più di regole: il processo di approvazione, il formato di presentazione, i disegni da consegnare, le convenzioni di disegno e le note standard di un luogo.
keywords: pacchetto normativo, processo di approvazione, formato di presentazione, convenzioni di disegno, note standard, note generali, altezza del testo, spessore di linea, freccia del nord, requisiti locali, comune, paese, formato del pacchetto
from: 3273ab61
---

## Cosa farai

Scopri cosa chiede il tuo luogo, e fai in modo che BimCraft lo usi: i passi per ottenere un permesso, cosa consegnare e in quale formato, come devono apparire i disegni, e le note standard da mettere su di essi. Un unico pacchetto contiene tutto ciò, accanto alle regole edilizie, e lo scegli una volta.

Un pacchetto è una guida. L'autorità e il professionista iscritto decidono ciò che è richiesto. Ogni pacchetto dichiara quanto è affidabile: **unchecked** (nessuno lo ha confermato), **draft** (scritto da pagine pubblicate, non ancora rivisto da un professionista) oppure **reviewed**. Un pacchetto didattico inventato dice MADE-UP ovunque.

## Passi

1. Aggiungi l'add-on Building regulations e apri {{ui:Settings}} › {{ui:Building regulations}}.
2. Spunta il pacchetto del tuo luogo. Aprilo: {{ui:Also holds}} elenca ciò che contiene.
3. Nel pacchetto del permesso scegli il suo elenco: compaiono i passi, il formato e i disegni da consegnare. Vedi [The permit package](topic:permit-package).
4. In un foglio, {{ui:Standard notes}} inserisce le note del pacchetto. Vedi [Sheets](topic:sheets).
5. In {{ui:Annotation sizes}}, {{ui:Use a regulation pack's sizes}} prende le altezze del testo del pacchetto. Vedi [Draw at full size, annotate by scale](topic:annotation-sizes).

## Cosa può contenere un pacchetto

- **Processo di approvazione:** i passi in ordine, chi fa ciascuno, cosa viene consegnato, i documenti. Una tassa o un termine compaiono solo con la pagina da cui sono stati letti e la data della lettura.
- **Formato di presentazione:** formati dei fogli, orientamento, formati dei file, copie, nomi dei file, campi del cartiglio, e i disegni (con le scale) e i fogli che una presentazione richiede. Una voce mancante è una nota in Problems, mai un blocco.
- **Convenzioni di disegno:** altezze del testo su carta, spessori di linea, una tabella di penne, e segni come la freccia del nord o una scala grafica. Alcuni vengono verificati come regole.
- **Note standard:** note per disciplina, con le parole del pacchetto, ciascuna con il suo articolo.

## Da sapere

- Un pacchetto comunale si basa sul pacchetto del suo paese: le sue proprie fasi, i suoi disegni e le sue note prevalgono, quelli del paese restano.
- Tutto ciò che non è letto da una pagina ufficiale è contrassegnato nel pacchetto e dove viene mostrato come esempio o non verificato.
- Puoi scrivere un pacchetto per il tuo luogo e aggiungerlo in {{ui:Upload a regulations file}}; viene sempre mostrato come tuo, mai come verificato.

## Pacchetti del Regno Unito

Esiste un pacchetto per ciascuna nazione del Regno Unito, tutti contrassegnati **unchecked** e scritti dai documenti pubblicati:

- **Inghilterra:** Building Regulations (scale, porte, rampe e distanza di fuga), e un secondo pacchetto per i requisiti informativi nazionali della domanda di pianificazione.
- **Galles:** Building Regulations (scale, porte, rampe e distanza di fuga).
- **Scozia:** Building Standards (scale, porte e rampe, residenziale).
- **Irlanda del Nord:** Building Regulations (scale, porte, rampe e distanza di fuga).

Spunta la nazione in cui costruisci sotto {{ui:Building regulations}}. Il pacchetto di pianificazione elenca ciò che una domanda deve contenere; non ha regole, quindi nulla viene verificato rispetto ad esso.

## Scrivi il tuo pacchetto

Un pacchetto è un file JSON: per chi e dove è, quanto fidarsi (`review`), il documento da cui è stato letto (`source`, con il suo indirizzo web e il giorno della lettura), e un elenco di regole. Ogni regola ha un `id`, un operatore (`<=`, `>=` o `between`), un'unità, un valore, un'etichetta e l'articolo da cui deriva. Una regola che BimCraft conosce mantiene il proprio operatore e la propria unità, e un pacchetto che ne scrive un'altra viene rifiutato con il motivo. Un pacchetto non contiene mai il testo di una norma.

1. Scrivi il file, con un articolo per ogni regola.
2. In {{ui:Settings}} › {{ui:Building regulations}}, scegli il file sotto {{ui:Upload a regulations file}}. Se viene rifiutato, il messaggio elenca ogni motivo.
3. Compare come {{ui:Your pack}}; spuntalo, apri un modello e leggi i controlli nel pannello Problems.

Ogni campo, ogni tipo di regola con un esempio, e come inviare un pacchetto alla Libreria sono in [Write a regulation pack and test it](topic:write-a-regulation-pack).
