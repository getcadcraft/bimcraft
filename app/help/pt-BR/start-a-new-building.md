---
title: Começar uma nova edificação
summary: Crie um modelo de edificação em branco com os seus níveis, desenhe as suas paredes, posicione itens da biblioteca e salve-a como IFC.
keywords: novo, nova edificação, em branco, vazio, começar do zero, modelo, níveis, pavimentos, pisos, criar, modelo
from: ecf4f0b8
---

## O que você vai fazer

Comece um modelo de edificação do nada, em vez de abrir um. O BimCraft cria um modelo IFC em branco com um projeto, um terreno, a edificação e os seus níveis. Você pode posicionar equipamentos e mobiliário dos níveis a partir da biblioteca e salvá-lo como um arquivo IFC.

:::note
As paredes já podem ser desenhadas: veja [Desenhar paredes](topic:draw-walls). Portas, janelas, pisos e coberturas estão sendo construídos a seguir.
:::

## Passos

1. Clique em {{ui:Nova edificação}} em **Abrir um arquivo ou pasta**, ou na página inicial.
2. Digite o **Nome da edificação**.
3. Escolha quantos **Níveis** ela tem (de 1 a 200).
4. Digite a **Altura do nível**, piso a piso: por exemplo `10'-0"`, `10'6"` ou `3000 mm`. Um número sem unidade é em pés nos Estados Unidos, e em milímetros em outros lugares.
5. Escolha as **Unidades** em que o novo arquivo mostra os comprimentos (métricas ou imperiais, a partir das unidades que as suas Configurações oferecem). Alterá-las também altera a altura do nível, o papel e a escala com que ele começa, até você digitar a sua própria altura do nível. Uma Política padrão para as unidades fixa a escolha e informa isso. O arquivo continua salvo em milímetros.
6. Todos os campos já estão preenchidos, de modo que você pode deixá-los como estão. Abaixo deles, a caixa diz com o que você começa: as unidades, o **Tipo de parede** que a ferramenta Parede desenha primeiro (escolha outro na lista, se quiser) e a primeira prancha.
7. Clique em {{ui:Criar}}. Os níveis são empilhados a partir de 0, cada um uma altura de nível acima do anterior, e recebem os nomes Nível 1, Nível 2 e assim por diante. Eles aparecem na árvore do modelo, e a planta do Nível 1 se abre ao lado da vista 3D com {{ui:Desenhar}} ativado.
8. Desenhe as paredes: clique em {{ui:Parede}} e em dois pontos. Veja [Desenhar paredes](topic:draw-walls). Renomeie os níveis ou altere as suas alturas no painel **Níveis**.
9. Posicione itens: veja [Posicionar equipamentos e mobiliário da biblioteca](topic:place-from-library). A barra de posicionamento lista cada nível.
10. Clique em {{ui:Salvar como IFC}}. O arquivo recebe o nome da edificação, por exemplo `Casa dos Smith.ifc`.

## Uma segunda edificação no mesmo modelo

Com um modelo já aberto, {{ui:Nova edificação}} primeiro pergunta **Onde ela vai**: **Adicionar a este modelo** (o padrão) ou **Começar um novo arquivo**.

- **Adicionar a este modelo** cria mais uma edificação sob o mesmo terreno, com os seus próprios níveis, e nada do que está aberto é substituído. Um nível cujo nome já está em uso recebe o nome da edificação depois dele ("Nível 1 (Galpão)"), porque o painel Níveis lista cada nível do modelo por altura. Os níveis não são compartilhados entre edificações: em IFC, um nível pertence a uma só edificação, e a planta de "Nível 1" não pode mostrar as paredes de duas edificações sob um mesmo nome.
- **Ponto de início**: onde a origem da nova edificação fica no terreno. Ela começa a leste de tudo o que já foi desenhado, com uma folga livre (6 m, nosso valor inicial, não de uma norma); digite outro leste e norte para colocá-la em outro lugar. O BimCraft recusa apenas um ponto de início que esteja dentro do contorno de outra edificação (o contorno é o contorno convexo do que o modelo desenha dessa edificação, de modo que um lugar no recorte de uma edificação em L conta como dentro). Estar perto, ou encostado, é uma decisão sua. Uma edificação que ainda não desenha nada não tem contorno.
- O nome da edificação deve ser diferente dos nomes das outras edificações.
- **Desfazer** retira a edificação acrescentada e os seus níveis em uma etapa.
- **Começar um novo arquivo** fecha o modelo aberto para um em branco. Se o modelo aberto tiver alterações não salvas, você é consultado sobre elas primeiro, e somente então.

Um método de edificação (o **Concrete shell dome** do gerador Cúpula) também funciona com isso: a sua cúpula é posicionada no nível mais baixo da nova edificação, no ponto de início, e a primeira edificação e a sua cúpula permanecem como estavam. Uma cúpula que ficaria dentro de outra edificação não é posicionada, e a linha de status informa qual.

## Métodos de edificação de complementos

Sem nenhum complemento acrescentado, {{ui:Nova edificação}} cria a edificação convencional descrita acima. Um complemento pode oferecer outro **Método de edificação** no mesmo diálogo, mostrado como uma fileira de cartões acima dos níveis: **Edificação convencional** e um cartão para cada método que o complemento oferece, com o seu nome e a sua origem. Por exemplo, com o gerador Cúpula ativado, **Concrete shell dome** cria a edificação com o seu primeiro nível, abre o gerador Cúpula com algumas perguntas (planta, tamanho, parede de embasamento, pisos) e posiciona a cúpula; os seus pisos se tornam os outros níveis da edificação. Um método oculta as caixas Níveis e Altura do nível, porque ele cria os níveis por conta própria, e a fileira de modelos. Escolha **Edificação convencional** de novo para tê-los de volta. Sem nenhum complemento oferecendo um método, a fileira não aparece e o diálogo é exatamente como antes. Autores de complementos: veja `api.wizard.provide` em [Escrever um complemento para o BimCraft](topic:addon-api).

## Bom saber

- O modelo é salvo em milímetros, como IFC4. Outros programas BIM o abrem.
- Uma nova edificação vem com uma prancha, **A-101**, com a planta do nível mais baixo: A3 em 1:100 quando você trabalha em unidades métricas, Tabloid em 1/8" = 1'-0" caso contrário. Ela fica vazia até a primeira parede e depois mostra a planta à medida que você desenha. Abra-a em **Pranchas** no navegador do projeto para alterar o seu papel, a escala ou o título, acrescentar vistas ou excluí-la. Uma edificação iniciada a partir de um modelo traz as pranchas desse modelo.
- Para alterar com o que toda nova edificação começa (o tipo de parede para projetos métricos, os níveis, a primeira prancha, a ferramenta ativa após Criar), veja [Políticas padrão](topic:default-policies).
- Nada precisa ser configurado antes da primeira parede. O tipo de parede, as alturas dos níveis, as unidades e a prancha podem ser alterados depois.
- **Pavimentos** no painel à esquerda lista apenas os níveis com algo sobre eles; a árvore do modelo lista todos.
- Até você salvar, a nova edificação conta como trabalho não salvo. O BimCraft pergunta antes de você abrir outro arquivo ou sair, e guarda uma cópia neste navegador caso a guia feche.
