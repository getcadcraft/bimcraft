---
title: Composições de parede e cotas de referência
summary: Monte os seus próprios tipos de parede camada por camada, com um núcleo explícito, mantenha uma biblioteca de materiais do projeto, e cote até faces e linhas de eixo que permanecem presas quando a parede muda.
keywords: lod, nível de desenvolvimento, lod 200, lod 300, genérico, composição de parede, tipo de parede, camadas, núcleo, face do núcleo, eixo do núcleo, câmara de ar, vão de ar, membrana, manta de proteção, biblioteca de materiais, materiais, espessura, cota de referência, cota, associativa, linha de localização, revestimento externo, montante, gesso acartonado
from: 83c3f4d2
---

## O que você vai fazer

Crie um tipo de parede que corresponda à parede que você vai construir: um revestimento externo, um fechamento, um núcleo de montantes de 5½ polegadas e gesso acartonado, ou tijolo, um vão de ar e uma parede de madeira. Marque quais camadas são o núcleo, para que uma cota ou uma linha de localização possa manter o núcleo enquanto os acabamentos ao redor mudam. Depois cote as paredes até as faces e os eixos que você quer dizer.

## Crie um tipo de parede

1. Comece uma edificação ou abra um modelo IFC e ative {{ui:Desenhar}}, depois escolha a ferramenta {{ui:Parede}}.
2. Escolha um modelo inicial em {{ui:Tipo de parede}} e abra {{ui:Composições de parede…}}. Um modelo inicial abre como uma cópia; dê ao novo tipo um nome.
3. As camadas vão da face externa, no topo da lista, até a face interna, na base. Escolha o material de cada camada, digite a sua espessura (unidades do projeto, ou valores explícitos como `12.7 mm` ou `1/2"`), escolha a sua função (acabamento, substrato, estrutura, isolamento, membrana) e marque as camadas de **Núcleo**. O núcleo precisa ser um grupo contínuo.
4. {{ui:Adicionar camada}} acrescenta uma camada, {{ui:Adicionar câmara de ar}} acrescenta um vão de ar com a sua ventilação (não especificada, não ventilada, ventilada), {{ui:Adicionar membrana}} acrescenta uma camada sem espessura nominal, como uma manta de proteção. As setas movem uma camada para fora ou para dentro.
5. A prévia desenha as camadas em escala com o núcleo sublinhado, numeradas como as linhas, e cota cada camada, o núcleo e o total. {{ui:Salvar tipo}}.

O novo tipo fica na lista da ferramenta Parede e nas {{ui:Propriedades}} de uma parede selecionada. Salvar um tipo que você editou altera cada parede que o usa; {{ui:Duplicar tipo}} cria um separado e o dá apenas às paredes que você selecionou. Cada salvamento é uma etapa de desfazer, junto com as paredes que ele move, as portas e janelas nelas e as cotas que delas dependem.

Uma câmara de ar acrescenta largura. Uma membrana não acrescenta nenhuma: ela permanece no tipo para que uma tabela possa encontrá-la depois, e não conta para a espessura da parede ou do núcleo. Uma câmara de ar ou uma membrana nunca é contada como material sólido. Em um arquivo salvo como IFC2X3, uma membrana é mantida no registro do tipo, mas deixada de fora das suas camadas de material físicas.

## Marque um tipo com o seu nível de desenvolvimento (LOD)

Um tipo pode dizer o quanto ele está desenvolvido. No editor, **Nível de desenvolvimento (LOD)** oferece a escala fixa 100, 200, 300, 350, 400 e 500, ou **Não definido**. Uma parede genérica ("Parede 230 genérica") é LOD 100 ou 200; uma composição específica com as suas camadas reais ("230 tijolo cerâmico, revestido dos dois lados") é LOD 300 ou mais. A marca é sua para definir: o BimCraft não a calcula, e os tipos iniciais não têm nenhuma.

A marca aparece ao lado do nome do tipo na lista de tipos da ferramenta Parede, nas Propriedades de uma parede e na lista [Trocar tipo](topic:wall-tools), e o relatório depois de uma troca informa se o nível subiu ou desceu. Para vê-la na tabela **Paredes por tipo** e no seu CSV, marque **Mostrar o LOD de cada tipo de parede na tabela de paredes** em Configurações › BimCraft › Paredes: uma última coluna, LOD, é acrescentada. Ela é salva no arquivo IFC com o tipo (no conjunto de propriedades `CadCraft_WallType` do tipo, como a propriedade `LOD` e dentro do registro do tipo), de modo que está ali quando você abre o arquivo de novo. Por enquanto a marca vale apenas para tipos de parede, não para elementos isolados ou outros tipos de elemento.

## Paredes genéricas para a fase de esboço

A lista de Tipo da ferramenta Parede começa com duas paredes **genéricas**: **Parede genérica 200 mm (externa)** e **Parede genérica 100 mm (interna)**. Cada uma é uma camada do material genérico, marcada LOD 200. Use-as quando você sabe onde as paredes vão e ainda não sabe do que são feitas.

Uma parede cujo tipo está marcado como **LOD 100** ou **LOD 200** é desenhada em toda planta como **uma faixa hachurada**, em todo nível de detalhe: sem camadas, sem linhas de camada. Isso vale para as paredes genéricas e para qualquer tipo seu que você marque LOD 100 ou 200. A própria parede é completa: tem a sua espessura, as suas portas e janelas, os seus ambientes e as suas quantidades.

Para desenvolvê-la, troque o seu tipo (Editar › Paredes › **Trocar tipo**, ou Tipo em Propriedades). A parede nunca é desenhada de novo: a mesma parede assume o novo tipo, e o relatório informa o que se moveu. Um tipo marcado LOD 300 ou superior é desenhado com as suas camadas, como antes.

Para desenhar cada parede por suas camadas, qualquer que seja a sua marca: Configurações › BimCraft › Paredes, desmarque **Desenhar paredes de um tipo LOD 100 ou LOD 200 como uma faixa hachurada**.

As portas e janelas iniciais também são tipos genéricos (um tamanho e um modo de abrir, não um produto). Com **Mostrar o LOD de cada tipo de parede na tabela de paredes** ativado, as tabelas de Portas e Janelas mostram LOD 200 para elas.

## Dê a um tipo os seus dados de levantamento

No editor de tipos de parede, **Dados de levantamento** guarda o que um orçamentista precisa saber sobre a parede, uma vez para o tipo: a **unidade** de que ela é feita (um tijolo ou um bloco: o seu nome, comprimento, altura e largura), a **argamassa** (nome e espessura da junta) e uma **taxa** com o seu código de moeda (três letras, como USD, EUR ou ZAR) e a que ela se refere: um metro quadrado ou pé quadrado de área líquida de parede, um metro ou pé de comprimento de parede, ou cada parede. Tudo é opcional.

Ele é salvo com o tipo no arquivo. Cada parede do tipo então informa esses dados: {{ui:Tabelas}} › **Tipos de parede: dados de levantamento** lista a unidade, a argamassa, a taxa e a taxa vezes a quantidade medida, e o levantamento enviado ao TakeoffCraft leva os dados no item daquele tipo de parede. Altere-os no tipo e cada parede acompanha.

Três campos a mais servem para contar tijolos ou blocos e argamassa:

- **Desperdício nas unidades, %** é acrescentado ao número de unidades. Deixe-o vazio para usar o valor do método de medição do projeto, ou nenhum se o método não tiver um. Digite 0 para não ter desperdício, seja qual for o método.
- **Argamassa extra, %** é para furos ou perfurações que recebem argamassa. É acrescentada ao volume de argamassa. Deixe-o vazio para nenhum.
- **Camadas feitas desta unidade**: marque cada camada que é uma folha deste tijolo ou bloco. Uma parede de cavidade tem duas. Com nenhuma marcada, as camadas do núcleo são contadas.

A taxa também pode ser por unidade a encomendar, por 1000 unidades a encomendar ou por m³ de argamassa. Quando a unidade tem comprimento e altura, **Tabelas** › **Tipos de parede: dados de levantamento** mostra as unidades por m² (ou ft²) de uma folha, as unidades a encomendar e o volume de argamassa; as fórmulas estão em [Tijolos, blocos e argamassa](topic:plan-schedules-and-pdf#bricks-blocks-and-mortar). Um tipo tem uma unidade: duas folhas de unidades diferentes (uma folha externa de tijolo e uma folha interna de bloco) ainda não podem ser contadas em um só tipo.

## Mantenha o núcleo parado

Em **Propriedades**, defina a **Linha de localização** de uma parede como uma face do núcleo ou o eixo do núcleo. Quando você depois acrescenta ou engrossa um acabamento, essa linha permanece onde está e a parede cresce ao redor dela; as paredes que se encontram com ela em um canto a acompanham, de modo que cantos retos permanecem fechados.

## Materiais do projeto

{{ui:Biblioteca de materiais…}} lista os materiais do projeto: nome, categoria, a espessura com que uma camada começa, cor de exibição, padrão de preenchimento de corte e notas. A biblioteca é salva no IFC com o projeto. Escolher um material para uma camada dá a essa camada a espessura padrão do material, que você pode então alterar; editar a biblioteca depois nunca redimensiona paredes que você já desenhou. Você também pode criar um material pela lista de materiais da camada com {{ui:+ Novo material…}}.

## Cotas de referência

Para uma cota entre quaisquer dois pontos (a borda de uma porta, um pilar, uma linha de eixo), uma cadeia, um ângulo, uma cota de nível ou um texto, veja [Cotas e notas na planta](topic:plan-dimensions).

{{ui:Anotar}} › {{ui:Cota de referência}}: escolha horizontal, vertical ou alinhada, e uma referência: a face de acabamento externa ou interna, a face do núcleo externa ou interna, a linha de centro da parede ou a linha de centro do núcleo. Escolha a primeira parede, altere a referência se quiser, escolha a segunda e depois clique onde vai a linha de cota. Duas referências em uma parede medem o seu total ou a espessura do seu núcleo. {{ui:Cotas de referência…}} lista as cotas da vista, incluindo qualquer uma que tenha perdido uma parede, com Propriedades, Religar referências e Excluir.

### Cote a planta inteira por regras

{{ui:Anotar}} › {{ui:Cotar a planta…}} cota o exterior da planta baixa que você está vendo: o tamanho total em cada direção, uma fileira de cotas ao longo de cada borda externa (extremidades de paredes, paredes que encontram a borda, e as portas e janelas nela), com as fileiras colocadas livres da edificação. Marque o que quer, leia a contagem e depois clique em {{ui:Adicionar as cotas}}. São cotas de referência comuns, de modo que acompanham as paredes quando elas se movem, e você pode selecionar, mover ou excluir qualquer uma delas; o conjunto inteiro é uma etapa de desfazer, e executá-lo de novo não cria nenhuma em duplicidade.

Ele cota apenas o exterior: ambientes dentro da edificação, paredes curvas e paredes que não estão em esquadro com a planta são deixados para as ferramentas manuais, e linhas de eixo não são paredes, de modo que cotas entre eixos não são feitas aqui. O seu assistente conectado pode fazer o mesmo com `plan_dimension`.

A cota é presa às paredes, não a um ponto da tela: quando uma parede se move ou o seu tipo muda, o valor acompanha. Se uma parede for excluída, a cota informa que não está resolvida e não mostra número, até você religá-la ou desfazer. A caixa de comprimento também aceita coordenadas da planta, como `10',12'`, para uma linha de cota em um lugar exato.

As cotas são para paredes que o BimCraft desenhou, em vistas de planta. Ainda não construídas: cotas em cortes e elevações, até portas, janelas e outros componentes, e camadas de composições desenhadas na planta e no corte; veja [O que ainda não está construído](topic:not-built-yet).

## Veja também

[Desenhar paredes](topic:draw-walls), [Alterar uma parede, porta ou janela](topic:change-a-wall-or-door), [Propriedades](topic:properties-panel).
