---
title: Pisos de qualquer forma, áreas elevadas e rebaixadas, aberturas e rampas
summary: Desenhe um piso ou laje pelo seu contorno (uma sacada, um balanço, um patamar, uma cobertura plana), recorte aberturas nele e desenhe rampas com os seus patamares.
keywords: piso elevado, piso rebaixado, rebaixado, poço de conversação, plataforma, estrado, degrau para baixo, área elevada, abertura de escada, abertura de rampa, pé-direito, rampa curva, rampa em espiral, rampa helicoidal, rampa ao redor de uma cúpula, piso, laje, cobertura plana, laje de cobertura, contorno, sacada, balanço, patamar, deck, abertura de piso, furo, poço, vazio, rampa, inclinação, rampa acessível, rampa para cadeira de rodas, 1:12, IfcRamp, IfcSlab
from: af1979a5
---

## O que você vai fazer

Faça pisos que não seguem os ambientes, como uma sacada além das paredes, e desenhe rampas entre níveis.

## Desenhe um piso pelo seu contorno

1. Ligue {{ui:Desenhar}}, escolha o nível e depois {{ui:Build}} › {{ui:Piso por contorno}}.
2. Na linha sob as ferramentas, escolha o tipo (laje de concreto ou piso de madeira), o seu uso (piso, patamar ou cobertura plana), a espessura e quanto a sua face superior fica acima do nível (0 = no mesmo nível do piso do nível; um valor negativo o põe mais abaixo).
3. Clique nos cantos. A ferramenta encaixa em paredes, linhas de eixo e nos seus cruzamentos; mantenha {{key:Shift}} pressionado para manter uma borda em esquadro. O comprimento de cada borda e a área aparecem à medida que você avança. {{key:Backspace}} desfaz o último canto.
4. Clique no primeiro canto de novo, dê um clique duplo ou pressione {{key:Enter}} para terminar.

## Eleve ou rebaixe parte de um piso

Desenhe uma plataforma elevada ou uma área rebaixada sobre um piso que você já tem, feito com {{ui:Piso}} ou desenhado pelo contorno.

1. No grupo Desenhar, escolha {{ui:Piso}} e defina a primeira caixa como **Área elevada ou rebaixada**. (A mesma escolha está em **Piso por contorno** como uso, e um piso por contorno selecionado tem um botão **Desenhar um sobre este piso** em {{ui:Propriedades}}.)
2. Escolha **Rebaixada** ou **Elevada** e digite **Em** quanto. Deixe a espessura em branco para torná-la tão espessa quanto o piso sob ela.
3. Clique nos cantos dentro do piso e termine como para um piso. O contorno inteiro deve estar sobre um piso; pode tocar a borda desse piso.

O piso ao redor é cortado pelo contorno. A área é um objeto próprio: clique nela para alterar **Rebaixada/Elevada**, **Em**, a sua espessura, o material e a **Espessura da face de borda**. Mova-a, ou arraste as suas pegas, e o corte acompanha; exclua-a e o piso fica inteiro de novo. Quando a altura do próprio piso muda, a área mantém o seu degrau. As suas **faces de borda** são as faces verticais entre os dois pisos: as laterais de uma plataforma, ou as laterais de uma área rebaixada. Uma área pode ser desenhada dentro de outra área. 12 polegadas é o valor inicial para **Em**: é nosso, não de uma norma.

**Proteger a borda** em {{ui:Propriedades}} acrescenta um guarda-corpo ou meia parede ao redor de toda a área, como um elemento comum próprio que você pode editar depois. Ele não acompanha a área depois; ele vai ao redor inteiro (exclua-o ou redesenhe-o onde deve haver uma passagem), e nada aqui diz se um guarda-corpo é necessário ou suficiente. Se uma área for arrastada parcialmente para fora do seu piso, só a parte sobre o piso é cortada. Se o piso sobre o qual ela foi desenhada for excluído, a área permanece como um piso sozinho.

## Recorte uma abertura

Clique no piso (na vista 3D, ou no seu contorno na planta); depois, em {{ui:Propriedades}}, clique em {{ui:Adicionar uma abertura}} e clique nos cantos da abertura dentro do piso, terminando como acima. As {{ui:Propriedades}} do piso listam as suas aberturas, cada uma com {{ui:Excluir}}, e a sua área sem elas.

## Redesenhe um piso

Clique em um piso na planta (com {{ui:Selecionar}} ligado). Uma pega quadrada aparece em cada canto e uma pega redonda no meio de cada borda longa.

- **Mover um canto:** arraste a sua pega quadrada. As duas bordas que se encontram ali acompanham. Ele encaixa como a ferramenta Parede faz; mantenha {{key:Shift}} pressionado para ângulos retos. Os dois comprimentos das bordas e a área aparecem enquanto você arrasta. Digite um comprimento e pressione {{key:Enter}} para definir a borda que está sendo esticada (medida a partir do canto anterior; mantenha {{key:Alt}} para medir a partir do próximo).
- **Mover uma borda:** arraste a sua pega redonda. A borda inteira se move paralelamente a si mesma, e as bordas ao lado se esticam, que é como você alarga um retângulo. Digite uma distância e pressione {{key:Enter}} para um deslocamento exato.
- **Acrescentar um canto:** mantenha {{key:Ctrl}} (ou {{key:Alt}}) pressionado e arraste a pega redonda de uma borda: um novo canto aparece ali e segue o ponteiro. Um clique com {{key:Ctrl}} sem mover acrescenta o canto e o deixa no lugar.
- **Remover um canto:** arraste-o sobre o canto vizinho, ou clique na sua pega quadrada (ela se preenche) e pressione {{key:Delete}}. Um piso sempre mantém pelo menos três cantos.
- {{key:Esc}} desfaz um arraste. Cada arraste é um passo: {{key:Mod+Z}} o desfaz.

Uma alteração que cruzaria o contorno sobre si mesmo, deixasse uma abertura fora do piso ou reduzisse o piso a menos de 0.1 m² (cerca de 1 sq ft) é recusada com uma mensagem, e o contorno volta ao lugar. As aberturas permanecem onde estão. A espessura, o tipo, o uso, o nível e **Topo acima do nível** não mudam; o corpo, o símbolo da planta, a área nas tabelas, os ambientes que ele delimita e o que segue o piso são atualizados como após qualquer outra alteração.

O contorno de um piso desenhado é feito de bordas retas, então não há bordas curvas a editar. Um piso com muitas bordas curtas (os pisos redondos do Gerador de Cúpulas têm 48) é mais fácil de manejar depois de **Simplificar o contorno** em {{ui:Propriedades}}: digite uma tolerância e pressione {{ui:Simplificar}}. Os cantos que ficam dentro dessa distância do novo contorno são descartados; nada muda até você pressionar o botão, e as mesmas recusas se aplicam. {{ui:Propriedades}} também mostra o número de cantos.

## Desenhe uma rampa

1. Ligue {{ui:Desenhar}} e escolha {{ui:Rampa}} (no menu **Escadas e rampas** do grupo Desenhar). Defina a sua largura e se ela vai **até o nível acima** ou **subindo um desnível** que você digita.
2. Escolha como ela é definida: **por inclinação** (1:12 para começar; a rampa tem o comprimento que o desnível exigir) ou **por comprimento** (o seu segundo clique define o comprimento, e a inclinação segue).
3. Clique no pé da rampa (o meio da sua borda inferior) e depois clique no sentido da subida. A prévia mostra o seu comprimento, os seus lances e a sua inclinação.

Um desnível maior que 30 in (760 mm) é dividido em lances, com um patamar de 5 pés (1525 mm) entre eles. São valores comuns de planejamento, não o seu código: verifique as regras onde você constrói. Uma rampa mais íngreme que 1:12 é sinalizada em {{ui:Propriedades}}.

## Desenhe uma rampa curva

1. Escolha {{ui:Rampa}} no menu **Escadas e rampas** do grupo Desenhar e defina **Forma** como **Curva**. Aparece uma caixa **Sentido de giro** (**Onde eu clico**, **Anti-horário** ou **Horário**). **Topo**, **Desnível** e **L** (largura) funcionam como em uma rampa reta.
2. Escolha como ela é definida: **Inclinação** (1:12 para começar; a rampa gira o quanto o desnível exigir) ou **Ângulo varrido** (o ângulo entre o seu segundo e o terceiro cliques, patamares incluídos; a inclinação segue).
3. Clique no centro da curva e depois no pé da rampa: a sua distância do centro é o raio da linha de centro, e a linha do centro até o pé é onde a rampa começa. Depois clique no sentido do giro. Por inclinação, esse clique apenas escolhe horário ou anti-horário; por ângulo, também define quanto a rampa gira.

A inclinação é medida na linha de centro. A borda interna é mais íngreme (a inclinação do centro vezes o raio interno sobre o raio) e a externa, mais suave: a prévia, a planta e {{ui:Propriedades}} mostram a inclinação na borda interna, e uma nota aparece quando ela é mais íngreme que 1:12, um valor comum de planejamento, não o seu código. Um raio tão pequeno que a borda interna ficaria mais íngreme que 1:4, ou um raio interno zero ou negativo, é recusado com uma mensagem. Um desnível maior que 30 in (760 mm) é dividido em lances, com um patamar de 5 pés (1525 mm) de comprimento, medido ao longo da linha de centro, entre eles. Uma rampa curva pode girar até quatro voltas.

Em {{ui:Propriedades}} uma rampa curva tem **Raio**, **Sentido de giro**, **Inclinação** ou **Ângulo varrido**, e mostra a inclinação na sua borda interna; alterar qualquer um deles a desenha de novo. No arquivo IFC ela é um IfcRamp (rampa em espiral) de sólidos IfcRampFlight (em espiral) e lajes de patamar.

## O recorte no piso acima

Você desenha a rampa; a abertura acima dela é calculada para você. Com **Recortar o piso acima** marcado (está, para uma rampa que você desenha), cada piso de um nível mais alto é cortado sobre a parte da rampa em que o espaço entre a rampa e a face inferior daquele piso é menor que a **Altura livre** que você digita. Funciona em pisos feitos com {{ui:Piso}} e em pisos desenhados pelo contorno, desenhados antes ou depois da rampa. Altere a rampa, a sua altura livre ou os pisos, e o corte acompanha; desmarque a caixa ou exclua a rampa, e os pisos voltam inteiros. A planta do nível acima mostra o corte tracejado. A altura livre inicial de 7 pés é um valor nosso, não de uma norma.

O que ele não faz: pisos no próprio nível da rampa (uma plataforma para a qual a rampa sobe) e coberturas planas nunca são cortados; o corte tem a largura da rampa, sem margem extra; paredes, forros e vigas no caminho não são cortados nem informados; e a área líquida do piso nas tabelas não é reduzida por uma abertura de escada ou rampa. Uma rampa feita antes desta versão, ou feita por um complemento, não corta nada até você marcar a caixa.

## O que você deve ver

- Cada piso, abertura e rampa é um passo: {{key:Mod+Z}} o desfaz.
- Na planta, o contorno de um piso desenhado (uma abertura é desenhada cruzada), e o contorno de uma rampa, com os seus lances, patamares e uma seta para cima com a sua inclinação.
- {{ui:Propriedades}} de um piso desenhado (tipo, uso, espessura, topo, área, cantos, simplificar, aberturas); pegas em um piso escolhido e em uma rampa (largura, topo, desnível, inclinação ou comprimento; uma rampa curva acrescenta raio, sentido de giro e a inclinação na borda interna); {{key:Delete}} remove qualquer um dos dois.
- Uma rampa até o nível acima, reta ou curva, acompanha esse nível quando a sua altura muda.
- No arquivo IFC: um piso desenhado é uma laje (IfcSlab, um piso, um patamar ou, com o uso **Cobertura plana**, uma cobertura: PredefinedType ROOF, chamada "Flat roof", marcada como externa) com as suas aberturas recortadas (IfcOpeningElement); uma rampa é um IfcRamp feito de lances inclinados (IfcRampFlight) e lajes de patamar, com a sua inclinação e largura.

:::note
Pisos desenhados desta forma permanecem onde você os desenhou. Pisos feitos com {{ui:Piso}} acompanham os ambientes quando as paredes se movem: veja [Ambientes, pisos, forros e telhados](topic:floors-and-roofs).
:::
