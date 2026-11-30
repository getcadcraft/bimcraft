---
title: Escadas e guarda-corpos
summary: Desenhe escadas retas, em L, em U e de leque que dimensionam espelhos e pisos a partir da altura entre os pisos, com corrimãos e balaústres, e o vão da escada cortado no piso de cima; desenhe guarda-corpos e meias paredes ao longo de decks, em volta de aberturas e entre espaços.
keywords: meia parede, muro de meia altura, parede de meia altura, divisória, meia altura, peitoril, coroamento, subir um desnível, plataforma, meio nível, palco, degrau, escada de aço, longarina, grade, cerca, grades, tipo de cerca, caracol, escada, escadas, lance, espelho, piso, patamar, leque, escada em L, escada em U, corrimão, guarda-corpo, guarda, balaústre, montante, poste, vão, pé-direito, deck, sacada
from: a9ebc0ed
---

## O que você vai fazer

Acrescente escadas entre níveis e guarda-corpos onde as pessoas precisam deles. Uma escada calcula os seus próprios degraus a partir da altura entre os níveis, mantém-os dentro dos limites residenciais usuais, coloca corrimãos nos seus lados abertos e corta o seu vão no piso de cima.

## Desenhe uma escada

1. No nível de onde a escada parte, ligue {{ui:Desenhar}} e escolha {{ui:Escada}} (no menu **Escadas e rampas** do grupo Desenhar: Escada e Rampa dividem um mesmo menu, ambas inalteradas).
2. Escolha o tipo — **Reta**, **Em L com patamar**, **Em U com patamar** ou **Em L com degraus de leque** —, para qual lado ela **gira**, a sua **largura** e onde ficam os seus **corrimãos**.
3. Clique onde a escada começa: o meio da borda da frente do primeiro degrau.
4. Mova o ponteiro no sentido em que a escada sobe; os degraus acompanham, com o número de espelhos e de pisos. Ela encaixa nas paredes e em passos de 15°; mantenha {{key:Shift}} pressionado para mantê-la em esquadro.
5. Clique. {{key:Esc}} recomeça.

## Suba uma plataforma, um meio nível ou um palco

Uma escada normalmente sobe do seu nível até o nível acima. Para subir uma altura própria, sem que nenhum nível mude, defina **Topo** como **Subir um desnível** na linha sob as ferramentas e digite o **Desnível** (2 ft para uma plataforma, por exemplo). Os espelhos são calculados a partir desse desnível exatamente como a partir de uma altura entre pisos, e os pisos acompanham; a prévia diz quantos são. Uma escada que sobe um desnível não acompanha o nível acima quando ele se move e não corta vão algum, e as suas **Propriedades** têm as mesmas caixas **Topo** e **Desnível**, então você pode alterar uma escada de qualquer um dos dois modos depois. **Subir um desnível** funciona para os tipos Reta, em L, em U e Caracol; o tipo Aço (e a caixa) continua usando os níveis. Uma escada em L com degraus de leque precisa de pelo menos seis espelhos: em um desnível curto, ela informa isso, e você escolhe uma escada reta ou um desnível maior.

## Desenhe uma escada em caracol

1. Escolha {{ui:Escada}} no menu **Escadas e rampas** do grupo Desenhar, depois escolha **Caracol** como tipo.
2. Defina **Giro**, o sentido em que ela se enrola subindo (esquerda é anti-horário).
3. Clique no centro do seu poste.
4. Clique no sentido em que aponta o primeiro piso.

Ela começa com 30" de largura (o piso, do poste até o lado externo), com um poste de 4½". Os espelhos são calculados a partir da altura entre pisos, no máximo 9½" por padrão. Os pisos têm 7½" de profundidade na linha de caminhada, 12" para fora do poste. O corrimão corre pelo lado externo.

Em **Propriedades**, uma escada em caracol acrescenta **Poste central**, o seu diâmetro. O campo **Piso** é medido na linha de caminhada. As suas verificações são padrões identificados para escadas em caracol: 26" de largura livre, pelo menos 6¾" de piso na linha de caminhada, espelhos de no máximo 9½" e corrimãos de 34"–38". Não são engenharia; o responsável pela obra decide.

## Como os degraus são calculados

A altura entre o piso do nível e o nível acima é dividida em espelhos iguais de no máximo 7¾", e cada piso tem 10" de profundidade (ambos podem ser alterados em **Propriedades**). Um patamar conta como um degrau; degraus de leque são três degraus abertos em leque em volta do canto interno. Altere a altura de um nível e cada escada que sobe até o nível acima é recalculada; uma escada que sobe **um desnível** mantém o seu desnível.

:::warning
7¾" de espelho, 10" de piso, 36" de largura, 6'-8" de altura livre e corrimãos de 34"–38" são padrões identificados segundo o código residencial usual, não engenharia. **Propriedades** diz quais são atendidos; o responsável pela obra decide o que se aplica.
:::

## Altere uma escada

Escolha-a (clique nela na planta ou na vista 3D) e altere em **Propriedades**: o seu tipo e giro, a largura, o espelho mais alto, a profundidade do piso, os corrimãos e a sua altura, e **Recortar o piso acima** para o vão da escada. Os espelhos e pisos que ela acabou tendo aparecem embaixo.

## O vão da escada

Você desenha a escada; a abertura acima dela é calculada para você. Quando um piso do nível que a escada sobe deixa menos de 6'-8" de altura livre sobre os degraus, esse piso é cortado. Funciona em um piso feito com {{ui:Piso}} e em um piso desenhado pelo seu contorno, quer o piso já existisse, quer seja desenhado depois. O corte acompanha cada alteração da escada ou do piso, e desaparece quando a escada é excluída. Desmarque **Recortar o piso acima** em {{ui:Propriedades}} para deixar os pisos inteiros. Pisos de cobertura plana não são cortados, e uma escada que sobe **um desnível** não corta nada.

## Desenhe um guarda-corpo

1. Abra {{ui:Build}} e escolha {{ui:Guarda-corpo ou meia parede}}.
2. Escolha **Guarda-corpo** (36" de altura) ou **Corrimão** e a sua altura.
3. Clique ao longo da borda — um deck, uma sacada, em volta de um vão de escada — e dê um clique duplo ou pressione {{key:Enter}} para terminar.

Os guarda-corpos recebem postes nas suas extremidades e nos cantos, e balaústres com vãos menores que 4". Escolha um para alterar o seu tipo, altura ou quanto ele começa acima do piso.

## Desenhe uma meia parede

Uma meia parede separa espaços como um guarda-corpo, e é desenhada da mesma forma.

1. Abra {{ui:Build}}, escolha {{ui:Guarda-corpo ou meia parede}} e defina o tipo como **Meia parede**.
2. Digite a sua **Altura** e **Espessura**. Deixe **Coroamento** marcado para um coroamento no topo. Marque **Delimita ambientes** apenas se a meia parede deve dividir um ambiente em dois.
3. Clique ao longo do seu percurso e dê um clique duplo, ou pressione {{key:Enter}}.

Ela começa com 36" de altura e 4½" de espessura, com um coroamento de 1½" que se projeta ¾" de cada lado. São valores iniciais nossos, não de uma norma: digite os seus. Uma meia parede é uma parede real: ela está na tabela de paredes, nas quantidades e no arquivo IFC, e você pode escolhê-la, movê-la, aparar e alterar a sua altura e espessura em {{ui:Propriedades}} como qualquer parede. As suas {{ui:Propriedades}} acrescentam **Delimita ambientes**, **Coroamento**, **Espessura do coroamento** e **Projeção do coroamento de cada lado**; essas valem para todo trecho desenhado no mesmo percurso. O coroamento permanece na parede quando ela muda, e é excluído com ela. Onde uma ponta do percurso começa na extremidade de uma parede de altura total, essa ponta fica reta, para que a parede alta mantenha o seu canto.

Um percurso que você desenha é feito de uma parede para cada trecho reto, então altura e espessura são alteradas trecho a trecho (escolha vários para alterar a altura deles juntos). O coroamento é uma parte separada: ele não recebe meia-esquadria nos cantos, onde dois coroamentos se sobrepõem. Nada aqui diz que uma meia parede é um guarda-corpo suficientemente resistente ou alto.

## Desenhe uma cerca

Escolha **Cerca** no mesmo {{ui:Guarda-corpo ou meia parede}}, defina a sua altura (1800 mm para começar) e o seu estilo (**Painéis**, **Travessas** ou **Grades**), clique ao longo da linha da cerca e pressione {{key:Enter}}.

- A cerca recebe um poste em cada extremidade e em cada canto, e um poste a no máximo cada 2.4 m entre eles. Uma cerca de painéis tem um painel entre os postes; uma cerca de travessas tem duas travessas; uma cerca de grades tem grades entre duas travessas. Essas medidas são escolhas usuais, não exigência de código: as regras locais limitam a altura de uma cerca.
- Cada parte é um elemento próprio: postes, travessas e grades são membros IFC, cada painel é um corrimão IFC. Cada parte leva o conjunto de propriedades {{ui:CadCraft_Fence}} (o nome da cerca, a parte e o tipo). A cerca inteira é um único passo de desfazer.
- **Tipo de cerca da Biblioteca (Tipos, Barreiras)** toma o estilo, altura, espaçamento de postes e travessas de um tipo de cerca. Tipos de cerca são Tipos da Biblioteca na categoria Barreiras, com o subtipo cerca. Escolha um que a Biblioteca liste, ou **De um arquivo de item da Biblioteca…** para ler um tipo de cerca que você salvou da Biblioteca. Enquanto um tipo está escolhido, a sua altura é usada, não o campo de altura. Tipos de guarda-corpo, corrimão, balaustrada e guarda-rail rodoviário em Barreiras ainda não são usados pela ferramenta Corrimão.
- Não desenhados aqui: portões (o gerador do CivilCraft os dispõe) e terreno (a cerca fica sobre o nível).

## Desenhe uma escada de aço

1. Escolha {{ui:Escada}} no menu **Escadas e rampas** do grupo Desenhar, depois escolha **Aço (gerador)** como tipo.
2. Escolha o **Conjunto de regras** que limita o espelho e o passo, o **Piso do degrau** (chapa dobrada, chapa xadrez ou grade), a largura e onde ficam os corrimãos.
3. Clique no meio da base da escada, depois clique no sentido em que ela sobe.

O gerador de escadas de aço (o mesmo que o DetailCraft usa) calcula os espelhos e o passo a partir da altura entre pisos e do conjunto de regras, e acrescenta um patamar onde o conjunto de regras limita o desnível de um lance. A escada é uma única escada IFC cujo corpo contém todas as partes: longarinas, pisos, quadros de patamar, postes, corrimãos e balaústres. O seu conjunto de propriedades {{ui:CadCraft_SteelStair}} guarda as configurações da escada, o conjunto de regras, o peso de aço e os valores da regra que não foram lidos no próprio texto da norma.

:::warning
Os conjuntos de regras limitam apenas a forma da escada; nada é verificado quanto à resistência. Alguns valores neles foram tirados de guias ou lembrados, não lidos na norma, e a propriedade os lista. Peças de fabricação, cortes de ponta e furos são feitos no DetailCraft.
:::

## O que é salvo

Uma escada é salva como uma escada IFC feita de lances (com os seus espelhos, pisos, altura de espelho e comprimento de piso), patamares, degraus de leque e corrimãos; o vão da escada é uma abertura na laje do piso acima. Guarda-corpos são corrimãos IFC com o seu comprimento e o número de balaústres e postes.
