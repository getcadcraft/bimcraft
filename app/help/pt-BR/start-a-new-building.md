---
title: Comece uma nova edificação
summary: Crie um modelo de edificação em branco com os seus níveis, desenhe as suas paredes, posicione itens da biblioteca e salve-o como IFC.
keywords: novo, nova edificação, em branco, vazio, começar do zero, modelo, níveis, pavimentos, pisos, criar, modelo
from: 62dacbee
---

## O que você vai fazer

Comece um modelo de edificação a partir do nada, em vez de abrir um existente. O BimCraft cria um modelo IFC em branco com um projeto, um terreno, a edificação e os seus níveis. Você pode posicionar equipamentos e móveis da biblioteca nos níveis e salvar o modelo como um arquivo IFC.

:::note
As paredes já podem ser desenhadas: veja [Desenhar paredes](topic:draw-walls). Portas, janelas, pisos e telhados estão sendo construídos em seguida.
:::

## Passos

1. Clique em {{ui:Nova edificação}} em **Abrir um arquivo ou pasta**, ou na página inicial.
2. Digite o **Nome da edificação**.
3. Escolha quantos **Níveis** ela tem (de 1 a 200).
4. Digite a **Altura do nível**, de piso a piso: por exemplo `10'-0"`, `10'6"` ou `3000 mm`. Um número simples é em pés nos EUA, e em milímetros no resto do mundo.
5. Todos os campos já vêm preenchidos, então você pode deixá-los como estão. Abaixo deles, a caixa diz com o que você começa: as unidades, o **Tipo de parede** com que a ferramenta Parede começa (escolha outro na lista, se quiser) e a primeira folha.
6. Clique em {{ui:Criar}}. Os níveis são empilhados a partir de 0, cada um a uma altura de nível acima do anterior, e chamados Nível 1, Nível 2 e assim por diante. Eles aparecem na árvore do modelo, e a planta do Nível 1 abre ao lado da vista 3D com {{ui:Desenhar}} ligado.
7. Desenhe as paredes: clique em {{ui:Parede}} e dois pontos. Veja [Desenhar paredes](topic:draw-walls). Renomeie níveis ou altere as suas alturas no painel **Níveis**.
8. Posicione itens: veja [Posicione equipamentos e móveis da biblioteca](topic:place-from-library). A barra de posicionamento lista todos os níveis.
9. Clique em {{ui:Salvar como IFC}}. O arquivo recebe o nome da edificação, por exemplo `Casa dos Smith.ifc`.

## Uma segunda edificação no mesmo modelo

Com um modelo já aberto, {{ui:Nova edificação}} primeiro pergunta **Onde fica**: **Adicionar a este modelo** (o padrão) ou **Iniciar um novo arquivo**.

- **Adicionar a este modelo** faz mais uma edificação sob o mesmo terreno, com os seus próprios níveis, e nada do que está aberto é substituído. Um nível cujo nome já está em uso recebe o nome da edificação atrás dele ("Nível 1 (Galpão)"), porque o painel Níveis lista cada nível do modelo pela altura. Os níveis não são compartilhados entre edificações: no IFC um nível pertence a uma só edificação, e uma planta de "Nível 1" não pode mostrar as paredes de duas edificações sob um único nome.
- **Ponto de início**: onde a origem própria da nova edificação fica no terreno. Ela começa a leste de tudo o que já foi desenhado, com uma folga livre (6 m, um valor inicial nosso, não de uma norma); digite outro leste e norte para colocá-la em outro lugar. O BimCraft recusa apenas um ponto de início que esteja dentro do contorno de outra edificação (o contorno é o contorno convexo do que o modelo desenha daquela edificação, então um ponto no recorte de uma edificação em L conta como dentro). Estar perto, ou encostado, é uma decisão sua. Uma edificação que ainda não desenhou nada não tem contorno.
- O nome da edificação deve ser diferente dos nomes das outras edificações.
- **Desfazer** remove a edificação acrescentada e os seus níveis em um único passo.
- **Iniciar um novo arquivo** fecha o modelo aberto para abrir um em branco. Se o modelo aberto tiver alterações não salvas, você é perguntado sobre elas antes, e só então.

Um método de edificação (o **Concrete shell dome** do Gerador de Cúpulas) também funciona aqui: a cúpula é posicionada no nível mais baixo da nova edificação, no ponto de início, e a primeira edificação e a sua cúpula permanecem como estavam. Uma cúpula que ficaria dentro de outra edificação não é posicionada, e a linha de status diz qual.

## Métodos de edificação de complementos

Sem nada acrescentado, {{ui:Nova edificação}} faz a edificação convencional descrita acima. Um complemento pode oferecer outro **Método de edificação** na mesma caixa de diálogo, mostrado como uma fileira de cartões acima dos níveis: **Edificação convencional** e um cartão para cada método que o complemento oferece, com o seu nome e de quem vem. Por exemplo, com o Gerador de Cúpulas ligado, **Concrete shell dome** faz a edificação com o seu primeiro nível, abre o Gerador de Cúpulas com algumas perguntas (planta, tamanho, parede de embasamento, pisos) e posiciona a cúpula; os seus pisos se tornam os outros níveis da edificação. Um método esconde as caixas Níveis e Altura do nível, porque ele cria os níveis por si mesmo, e a fileira de modelos. Escolha **Edificação convencional** de novo para tê-las de volta. Sem nenhum complemento oferecendo um método, a fileira não aparece e a caixa de diálogo é exatamente como antes. Para autores de complementos: veja `api.wizard.provide` em [Escreva um complemento para o BimCraft](topic:addon-api).

## Bom saber

- O modelo é salvo em milímetros, como IFC4. Outros programas BIM o abrem.
- Uma nova edificação vem com uma folha, **A-101**, que contém a planta do nível mais baixo: A3 em 1:100 quando você trabalha em unidades métricas, Tabloide em 1/8" = 1'-0" nos outros casos. Ela fica vazia até a primeira parede e depois mostra a planta à medida que você desenha. Abra-a em **Folhas** no navegador de projeto para alterar o seu papel, escala ou legenda, acrescentar vistas ou excluí-la. Uma edificação começada a partir de um modelo traz as folhas do modelo.
- Para mudar com o que toda nova edificação começa (o tipo de parede para projetos métricos, os níveis, a primeira folha, a ferramenta ativa após Criar), veja [Políticas padrão](topic:default-policies).
- Nada precisa ser configurado antes da primeira parede. O tipo de parede, as alturas dos níveis, as unidades e a folha podem ser alterados depois.
- **Pavimentos** no painel esquerdo lista apenas os níveis que têm algo neles; a árvore do modelo lista todos.
- Até você salvar, a nova edificação conta como trabalho não salvo. O BimCraft pergunta antes de você abrir outro arquivo ou sair, e guarda uma cópia neste navegador caso a aba se feche.
