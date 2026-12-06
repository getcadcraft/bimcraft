---
title: Organizar, salvar e exportar uma tabela
summary: Agrupe uma tabela, dê-lhe subtotais e totais, acrescente uma coluna lida de uma propriedade, salve-a como uma configuração no arquivo e exporte-a como uma pasta de trabalho de planilha (.xlsx), como texto para colar em uma planilha online, ou como CSV. O padrão do escritório preenche o que a tabela não informa.
keywords: layout de tabela, agrupar por, subtotal, total, cabeçalhos, padrão do escritório, políticas padrão, configuração, tabela de portas por pavimento, resistência ao fogo, ferragens, xlsx, pasta de trabalho, planilha online, colar, csv, exportar, planilha, elementos, selecionar a partir da tabela, figura
from: c1cf27d8
---

## O que você vai fazer

Transforme uma tabela simples na que o seu escritório emite: agrupada por nível, tipo ou ambiente, com subtotais e um total, com as colunas de que você precisa, sob o seu próprio nome. Depois envie-a a uma planilha. Cada linha e cada número ainda sabe os elementos de onde vieram.

## Passos

1. Ative {{ui:Desenhar}} e abra **Tabelas** no painel esquerdo. Escolha uma tabela, por exemplo **Portas**.
2. Acima da tabela, escolha **Agrupar por** (uma coluna da tabela, como Nível ou Tipo, ou **Sem agrupamento**) e **Totais** (**Sem totais**, **Um total**, ou **Subtotais e um total**). **Como definido** deixa a escolha para a configuração salva ou para o padrão do escritório.
3. Para acrescentar uma coluna lida dos elementos, digite o nome de uma propriedade ou etiqueta sob a tabela (por exemplo `FireRating`, `Pset_DoorCommon.FireRating` ou o nome de uma etiqueta como `Ironmongery`) e clique em **Adicionar coluna**. O BimCraft lê primeiro os conjuntos de propriedades do próprio elemento, depois os do seu tipo. Quando nenhum elemento tem valor ainda, ele informa isso; a coluna se preenche sozinha quando um valor é definido.
4. Digite um nome (por exemplo "Tabela de portas por pavimento") e clique em **Salvar como uma configuração**. A configuração fica guardada no arquivo do edifício e se junta à lista de Tabelas com o seu nome. Ela acompanha cada alteração do modelo. **Remover esta configuração** a retira de novo. Ambas são uma etapa de desfazer.

## Clique em uma figura para selecionar o que a originou

Clique em qualquer linha, ou em qualquer número isolado, para selecionar na planta e na 3D os elementos por trás dele:

- uma linha seleciona os elementos daquela linha;
- um subtotal ou um total seleciona tudo o que ele soma, e um cabeçalho de grupo seleciona o seu grupo;
- um número com elementos próprios seleciona esses: as **Deduções** de um tipo de parede selecionam as suas portas e janelas, a área de parede de um ambiente, as suas paredes.

O mesmo funciona em um documento feito a partir do modelo: na prévia, clique em um número de uma tabela.

## Exportar

- **Baixar Excel** salva uma pasta de trabalho .xlsx. Comprimentos, áreas, volumes e contagens são números reais na unidade que a coluna mostra (pés e polegadas continuam como texto). Uma segunda planilha, **Elements**, lista para cada linha os GlobalIds dos elementos por trás dela.
- **Copiar para o Google Sheets** coloca a tabela na sua área de transferência como texto separado por tabulações. Em uma planilha do Google, clique na célula A1 e cole. **Abrir uma nova planilha do Google** abre `sheets.new`, o endereço do próprio Google para uma planilha vazia, na sua conta Google. O BimCraft não entra na sua conta Google e não envia nada para lá: a colagem é sua.
- **Baixar CSV** salva a tabela exatamente como está disposta na tela.

## O padrão do escritório

Um escritório pode dizer uma vez como as suas tabelas são dispostas. Ative o complemento **Políticas padrão** ([Políticas padrão](topic:default-policies)) e defina, em **Configurações › Global › Políticas padrão › Layout de tabela (o padrão do escritório)**:

| Política | O que faz |
|---|---|
| Agrupar tabelas por | Nível, Tipo, Ambiente ou sem agrupamento, para cada tabela que tem essa coluna |
| Totais nas tabelas | Sem totais, um total no fim, ou um subtotal sob cada grupo e um total |
| Título da tabela | Um padrão, por exemplo `{project}: {schedule}` |
| Cabeçalhos de coluna | Como escrito, EM MAIÚSCULAS ou Com Maiúsculas |

O padrão se aplica a toda tabela, quem a tenha configurado: as tabelas simples do painel, uma configuração salva, uma tabela que um assistente configura, as exportações e as tabelas de um documento. Uma configuração que informa o seu próprio agrupamento, totais ou título os mantém; o padrão preenche o resto. O painel diz quais partes o padrão do escritório definiu. As políticas viajam no arquivo de Políticas padrão, junto com as outras.

## Bom saber

- Uma configuração informa a sua tabela de origem e as suas colunas; ela não tem números. Os números são lidos do modelo a cada vez.
- Listas que não são linhas de elementos (as composições de parede e a legenda de materiais) não têm layout nem exportação aqui.
- Um assistente pode fazer tudo isso para você: veja [Deixe um assistente de IA trabalhar com o seu modelo](topic:assistants).

Cortinas e persianas, com a barra, os tecidos, as fitas, os ganchos e os tamanhos das persianas de cada janela, também são uma tabela: veja [Cortinas e persianas de cada janela](topic:curtains-and-blinds).
