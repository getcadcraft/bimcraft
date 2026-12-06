---
title: Verificar interferências
summary: Encontre onde elementos de um conjunto invadem elementos de outro — dutos através de vigas, paredes em lajes — em um modelo ou em vários, com uma tolerância, e transforme uma interferência em uma ocorrência.
keywords: interferência, detecção de interferência, verificação de interferência, interferência rígida, colisão, coordenação, sobreposição, tolerância, mep, estrutura
from: 58b7f619
---

## O que você vai fazer

Encontre os lugares onde dois conjuntos de elementos se invadem, por exemplo tudo do modelo de instalações contra a estrutura; depois examine cada um e mantenha como ocorrências os que importam.

## Passos

1. Abra um modelo IFC e acrescente os outros com {{ui:Adicionar um modelo…}} se estiver verificando entre modelos. Veja [Ver vários modelos IFC juntos](topic:several-models).
2. Abra {{ui:Verificação de interferências}} no painel esquerdo.
3. Em {{ui:Verificar}} e {{ui:Contra}}, escolha dois conjuntos: os elementos que você selecionou, uma classe (em todos os modelos abertos), um conjunto de pesquisa salvo (veja [Encontrar elementos por classe, nome ou propriedade](topic:find)), ou tudo.
4. Defina quanta sobreposição ignorar, em metros. 0.01 ignora elementos que apenas se encostam.
5. Deixe {{ui:Deixar de fora peças conectadas em uma porta}} marcado para ignorar uma conexão e o tubo ou duto que ela liga: eles se encontram na porta comum por projeto. Desmarque para verificar também esses pares.
6. Clique em {{ui:Executar}}. A verificação roda em segundo plano; {{ui:Cancelar}} a interrompe.
7. Clique em um resultado para vê-lo: os dois elementos são selecionados e exibidos, todo o restante fica transparente, e a vista aproxima-se deles.
8. Clique em {{ui:Criar uma ocorrência com ela}} sob um resultado para descrevê-lo na guia {{ui:Ocorrências}}. Veja [Ocorrências e arquivos BCF](topic:issues-bcf).

## Use um conjunto de regras

Um conjunto de regras guarda toda uma configuração com um nome, para que uma equipe execute a mesma verificação sempre.

1. Em {{ui:Verificação de interferências}}, abra {{ui:Conjuntos de regras}} e clique em {{ui:Novo conjunto de regras}}.
2. Dê um nome. Acrescente pares: cada par verifica a primeira categoria contra a segunda ({{ui:Adicionar um par}}). Uma categoria é uma das opções que o formulário lista: uma classe, um conjunto de pesquisa salvo, os conjuntos de estrutura, ou tudo.
3. Defina a tolerância e, se quiser interferências de folga (suaves), {{ui:Manter afastado por}}: peças que se aproximam além dessa distância sem se tocar também são listadas, marcadas como {{ui:Folga}}. 0 verifica apenas sobreposições.
4. Em {{ui:Ignorar}}, escolha o que deixar de fora: peças conectadas em uma porta, peças do mesmo sistema, uma peça e o elemento que a hospeda (uma porta e a sua parede), e sobreposições até um tamanho que você digitar, que serve para coisas que apenas se encostam.
5. Clique em {{ui:Salvar conjunto de regras}}. Ele é salvo junto com o arquivo. Escolha-o em {{ui:Conjunto de regras}} e clique em {{ui:Executar}}: as escolhas do próprio formulário são substituídas pelas do conjunto de regras.
6. {{ui:Copiar}} cria um segundo conjunto para alterar; {{ui:Exportar}} grava um conjunto (ou {{ui:Exportar tudo}}) em um pequeno arquivo JSON; {{ui:Importar}} lê esse arquivo para este modelo. Um nome já usado recebe um número acrescentado.

A verificação de folga mede dos cantos de cada peça até as faces da outra, nos dois sentidos. É exata para malhas comuns; duas arestas longas que passam uma pela outra, sem nenhum canto por perto, podem não ser encontradas quando estão apenas um pouco dentro da distância.

## Compare com a última execução

Cada execução é salva junto com o arquivo e mostra, para cada interferência, se ela é {{ui:Nova}}, {{ui:Ainda ativa}} ou, na lista {{ui:Resolvida desde a última execução}}, desapareceu. Uma interferência é reconhecida pelo par de elementos; se um elemento foi redesenhado e recebeu um novo id, a interferência é identificada pelo seu lugar, dentro da tolerância, de modo que não é contada como resolvida e nova.

- {{ui:Aprovar esta interferência}} (sob o resultado aberto) a marca como aceita do jeito que está. Ela continua aprovada nas próximas execuções, e a aprovação é salva no arquivo. {{ui:Retirar aprovação}} a desfaz.
- Feche o arquivo e abra-o de novo: a última execução volta a ser listada, e uma nova execução é comparada com ela.

## Agrupe interferências

Várias interferências com uma mesma causa podem ser tratadas como um grupo. Um grupo tem um nome, um estado (aberto, em revisão, aprovado, resolvido) e uma contagem.

- {{ui:Agrupar por elemento}}: as interferências de um mesmo duto, tubo ou parede ficam juntas.
- {{ui:Agrupar por nível}}: um grupo para cada nível.
- {{ui:Agrupar por proximidade}}: interferências a uma distância que você digita, em metros, umas das outras (uma após a outra) ficam juntas.
- Manualmente: marque as interferências na lista, digite um nome e clique em {{ui:Agrupar as interferências escolhidas}}.
- {{ui:Exibir}} em um grupo mostra todos os seus elementos. Definir um grupo como aprovado aprova todas as suas interferências. Um grupo cujas interferências desapareceram passa a resolvido por conta própria.
- {{ui:Criar tópicos a partir dos grupos (BCF)}} acrescenta uma ocorrência para cada grupo, com as suas interferências listadas na descrição, à guia {{ui:Ocorrências}} e grava um arquivo BCF. Uma interferência fora de qualquer grupo vira uma ocorrência própria; as interferências aprovadas ficam de fora.

## O que você deve ver

- As interferências listadas com os nomes dos dois elementos (e os seus arquivos, quando vários modelos estão abertos) e quanto cada uma se sobrepõe, a mais profunda primeiro.
- Faces que apenas se encostam, como uma parede apoiada em uma laje ou uma porta na sua abertura, não são interferências.

## Bom saber

- Esta é uma verificação básica de interferência rígida: elementos cujas superfícies se cruzam. Um elemento totalmente escondido dentro de outro (um tubo embutido em uma parede) ainda não é encontrado.
- Cada execução é salva no arquivo IFC e comparada com a última salva: veja Comparar com a última execução, acima. Nada mais no modelo muda.
- A profundidade é o quanto os limites dos dois elementos se sobrepõem no mínimo: é uma orientação, não uma medida exata.

## Próximos passos

- [Medir distâncias, áreas de faces e localizações em 3D](topic:measure)
- [Ocultar, isolar e deixar elementos transparentes](topic:hide-and-isolate)
