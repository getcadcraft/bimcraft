---
title: Reproduzir um cronograma de obra no modelo
summary: Abra uma lista de tarefas como CSV, vincule cada tarefa a elementos por uma propriedade e avance pelas datas para ver o que está construído, em andamento e ainda não iniciado.
keywords: recursos, equipe, equipamentos, fôrma, histograma, nivelamento, escassez, pico, 4d, cronograma, sequência construtiva, linha do tempo, faseamento, programação, gantt, tarefas, datas, simulação, progresso, construído, csv, etapa, fase, pacote de trabalho, wbs, grupo, programa
from: 4332bc8b
---

## O que você vai fazer

Acompanhe a obra avançar: cada tarefa do seu cronograma vinculada aos elementos que ela constrói, mostrada dia a dia.

## Passos

1. Abra um modelo IFC e abra {{ui:Cronograma 4D}} no painel esquerdo (na guia Modelo do layout PRO-cad1).
2. Clique em {{ui:Baixar um modelo de planilha}} para obter uma lista de tarefas com uma semana por pavimento e edite-a em uma planilha. Ou escreva a sua.
3. Clique em {{ui:Abrir uma lista de tarefas…}} e escolha o CSV.
4. Arraste o controle de datas ou clique em {{ui:Reproduzir}}.

## A lista de tarefas

Um CSV com linha de cabeçalho e as colunas **Task**, **Start**, **Finish**, **Field** e **Value**. Vírgulas ou ponto e vírgula funcionam.

| Task | Start | Finish | Field | Value |
|---|---|---|---|---|
| Level 1 | 2026-11-02 | 2026-11-13 | Storey | Level 1 |
| Roof | 2026-11-16 | 2026-11-20 | Class | IfcRoof |
| Roof | 2026-11-16 | 2026-11-20 | Pset_WallCommon.IsExternal | Yes |

- Escreva as datas como YYYY-MM-DD.
- Uma linha vincula a tarefa a todo elemento cujo **Field** tenha exatamente aquele **Value**. O campo é uma propriedade como Storey, Class, Name, Type, Material, Tag ou GlobalId, ou qualquer propriedade escrita com o seu conjunto e nome: `Pset_WallCommon.FireRating`.
- Repita uma tarefa em mais linhas, com as mesmas datas, para vincular mais elementos a ela.

## Etapas e pacotes de trabalho

Adicione uma coluna **Stage**, uma coluna **Package**, ou ambas, para reunir tarefas em etapas e pacotes de trabalho. Phase e WBS também funcionam como nomes de coluna.

| Task | Start | Finish | Field | Value | Stage | Package |
|---|---|---|---|---|---|---|
| Level 1 slab | 2026-11-02 | 2026-11-04 | Class | IfcSlab | Structure | Frame |
| Level 1 walls | 2026-11-05 | 2026-11-13 | Storey | Level 1 | Structure | Frame |
| Doors | 2026-11-30 | 2026-12-04 | Class | IfcDoor | Fit-out | Joinery |

- Uma tarefa pertence a uma etapa e a um pacote. Se uma linha posterior da mesma tarefa indicar outro, essa linha é listada com o seu número e deixada de fora.
- O mesmo nome de pacote em duas etapas são dois pacotes.

Quando a lista tem grupos, uma lista {{ui:Exibir}} aparece acima da data. Escolha uma etapa ou um pacote e ele é reproduzido como um só:

- o controle deslizante e {{ui:Reproduzir}} vão do primeiro início do grupo até a última conclusão,
- somente as tarefas do grupo são listadas e pintadas, e tudo o que estiver fora do grupo fica transparente,
- a linha abaixo da lista diz quantas tarefas do grupo estão concluídas, em andamento e por começar naquela data,
- {{ui:Selecionar os elementos}} seleciona todos os elementos do grupo, para {{ui:Exibir}}, {{ui:Corte}} ou uma tabela.

Escolha **Todas as tarefas** para ver todo o cronograma novamente.

## O que você deve ver

- **Construído**: elementos cujas tarefas estão todas concluídas, nas próprias cores.
- **Em andamento**: elementos com uma tarefa em curso naquele dia, em ocre. Uma tarefa está em curso da data de início até a data de término.
- **Não iniciado**: transparente.
- Elementos sem nenhuma tarefa permanecem como estão. A lista mostra quantos elementos cada tarefa encontrou. Linhas que não puderam ser lidas, ou que não encontraram nada, são listadas com os seus números de linha.

## Vínculos, gráfico de Gantt e MS Project

- Abra um arquivo XML do Microsoft Project (`.xml`) ou um CSV que tenha a coluna `Predecessors`. Os vínculos podem ser término-início, início-início, término-término ou início-término, cada um com antecipação ou atraso em dias.
- Abaixo da lista de tarefas, o gráfico de Gantt desenha cada tarefa como uma barra, com setas para os vínculos. As tarefas do caminho crítico ficam em vermelho. Um ciclo de vínculos ou um predecessor que não existe é listado no painel.
- {{ui:Salvar como XML do MS Project}} e {{ui:Salvar CSV com vínculos}} gravam o cronograma de volta com os seus vínculos.

## Equipes, equipamentos e fôrmas

Informe quanto existe de cada recurso, informe o que cada tarefa precisa, e o painel mostra a demanda dia a dia.

- **A lista de recursos.** Abaixo do gráfico de Gantt, clique em {{ui:Adicionar um recurso}} e informe um nome, um tipo (equipe, equipamento ou fôrma), a quantidade disponível e um custo por dia. {{ui:Salvar recursos}} grava um CSV com o cabeçalho `Resource,Kind,Count,Cost per day` (vírgulas ou ponto e vírgula); {{ui:Abrir recursos…}} lê o arquivo de volta. Os nomes são únicos, sem distinguir maiúsculas de minúsculas; podem ser até 60.
- **O que uma tarefa precisa.** Cada tarefa tem um campo Needs. Escreva o nome, dois-pontos e a quantidade, com uma barra vertical entre as partes: `Carpenters:2|Crane:1`. Só o nome significa 1. Uma parte que não pode ser lida é recusada com uma frase, e o campo permanece como estava. Uma necessidade que cite algo que não está na lista aparece como desconhecida e fica de fora dos gráficos.
- **Coluna Resources.** {{ui:Salvar CSV com vínculos}} acrescenta uma coluna `Resources` quando alguma tarefa tem necessidades, escrita na primeira linha da tarefa. Uma lista sem necessidades é salva exatamente como antes. Um CSV com coluna `Resources` abre com as necessidades já no lugar. O XML do Microsoft Project não traz necessidades: elas são salvas somente pelo CSV.
- **Os gráficos.** Um gráfico por recurso, na mesma escala de dias do gráfico de Gantt: uma barra para cada dia, uma linha tracejada na quantidade disponível e, em vermelho, as barras acima da linha. Abaixo dele: o pico, os dias acima do limite e o custo (a quantidade necessária a cada dia multiplicada pelo custo por dia, somada). Uma tarefa precisa dos seus recursos todos os dias, da data de início até a data de término, nas datas que o gráfico de Gantt mostra.
- **Faltas.** Dias seguidos acima do limite são listados juntos com as tarefas que os causam. Clique em um deles para mover o controle de datas até o primeiro dia.
- **Nivelar.** Nivelar propõe mudanças em passos simples: percorra os dias em ordem; em um dia acima do limite, observe as tarefas que usam esse recurso e ainda têm folga (float), começando pela de maior folga; mova a primeira que puder ser movida, pelo menor número de dias após o qual ela cabe abaixo de todas as quantidades que usa e sem ultrapassar a sua folga; mova tudo o que deve segui-la, para que todos os vínculos se mantenham; passe ao dia seguinte. Nunca altera a data de término, nunca quebra um vínculo e nunca move uma tarefa do caminho crítico. A proposta é mostrada como uma tabela (tarefa, de, para) com a data de término, e o que não pôde ser resolvido é listado abaixo. {{ui:Aplicar}} altera as datas das tarefas em uma única etapa; o gráfico de Gantt, os gráficos e a reprodução no modelo acompanham. {{ui:Desfazer nivelamento}} restaura as datas anteriores. {{ui:Cancelar}} descarta a proposta. {{ui:Salvar CSV com vínculos}} então grava as datas movidas.
- **Ainda não implementado.** Calendários de trabalho e dias de folga, divisão de uma tarefa, nivelamento que deixe a data de término escorregar, e recursos no XML do Microsoft Project ou no IFC.

## Próximos passos

- [Encontrar elementos por classe, nome ou propriedade](topic:find)
- [Colorir elementos por uma propriedade](topic:color-by-property)
