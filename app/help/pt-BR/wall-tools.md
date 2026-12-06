---
title: Formas de parede, dividir, deslocar, esticar e travar
summary: Desenhe paredes como retângulo, polígono, arco, sobre linhas escolhidas ou em volta de um contorno; divida-as, retire um pedaço, desloque-as, esticar por caixa, alinhe-as e trave-as umas às outras, a uma cota ou a uma linha de eixo. Cada alteração mantém as paredes unidas e é uma etapa de desfazer.
keywords: trocar tipo, mudar tipo, retipar, o que se moveu, lod, nível de desenvolvimento, estilo de união, meia-esquadria, mitra, topo, esquadrar, junções de parede, próxima, atravessa, proibir união, permitir união, prioridade de camada, núcleo, prioridade, junção, retângulo, retângulo girado, polígono, inscrito, circunscrito, arco, centro, arco tangente, linhas escolhidas, aba, traçar, contorno, varinha mágica, dividir, dividir com vão, vão, excluir segmento, reunir, deslocamento, copiar, esticar por caixa, janela de seleção, esticar, alinhar, travar, cadeado, restrição, travar cota, editar cota, eixo, travar na grade, mover linha de eixo, deslocamento de posicionamento, união desligada, livre, crescer a partir de, medir a partir de, linha de centro, face interna, face externa, desvincular, alt, linha central
from: c4369627
---

## O que você vai fazer

Crie e altere paredes com as receitas da ferramenta de parede. Cada uma termina do mesmo modo que desenhar uma parede pelos seus cantos: os cantos se unem sozinhos, as uniões são guardadas no arquivo, e a alteração inteira é uma etapa em **Alterações** que {{ui:Desfazer}} desfaz. As paredes mantêm a sua identidade: uma parede que você dividiu, deslocou ou esticou continua a mesma parede, com as suas portas, janelas e cotas.

## Desenhe um retângulo, um polígono ou um arco

Com {{ui:Desenhar}} ativado, abra {{ui:Formas}} no grupo Desenhar (ou escolha uma forma na lista **Forma** da linha Parede). A linha Parede mostra o tipo de parede, a referência de desenho, o lado externo e o topo, como para a ferramenta {{ui:Parede}}. Depois clique, ou digite os pontos (x,y · @dx,dy · @comprimento<ângulo · um comprimento ao longo do ponteiro):

- **Retângulo**: dois cantos opostos. Quatro paredes, quatro uniões de canto, uma etapa.
- **Retângulo girado**: onde o primeiro lado começa e termina (isso define o seu giro e o seu comprimento), depois um terceiro clique para o outro lado.
- **Polígono**: o centro, depois um canto (**Inscrito**) ou o meio de um lado (**Circunscrito**). Defina **Lados** (de 3 a 64) primeiro.
- **Arco, centro**: o centro, o início (isso define o raio), o fim. **Sentido**: o caminho mais curto, anti-horário ou horário. Uma varredura de três quartos de círculo é desenhada como duas paredes.
- **Arco tangente**: clique na extremidade de uma parede, e depois onde o arco termina. O arco sai da extremidade da parede na própria direção da parede.

Uma forma fechada tem o seu exterior voltado para fora. Desenhada na **Face externa** ou na **Face interna**, a face em que você clica é a face que permanece no lugar.

## Paredes sobre linhas que você já tem

- **Escolher linhas**: clique em uma linha e uma parede vai sobre ela. Pressione {{key:Tab}} (ou segure {{key:Shift}} ao clicar) para pegar a cadeia inteira de linhas unidas ponta a ponta. As linhas são as linhas de desenho desta vista, o decalque de referência e as linhas de eixo.
- **Contornar**: clique dentro de uma área fechada por essas linhas ou por paredes. As paredes contornam a menor área ao redor do clique.

## Defina antes de desenhar: deslocamento e união

A linha Parede tem dois campos a mais, usados pela ferramenta {{ui:Parede}} e pelas formas:

- **Deslocamento**: as paredes são desenhadas a essa distância da linha em que você clica: + à sua esquerda, − à sua direita, vistas do modo como você desenha.
- **União**: desmarque para desenhar paredes livres. As suas extremidades recebem **Proibir união** e permanecem livres onde quer que vão (veja [Alterar uma parede](topic:change-a-wall-or-door)).

## As mesmas ferramentas na faixa encaixada

Na faixa encaixada, a guia {{ui:Modificar}} tem {{ui:Deslocamento}} e {{ui:Dividir elemento}} ao lado de {{ui:Mover}}, {{ui:Girar}}, {{ui:Espelhar}}, {{ui:Alinhar}} e {{ui:Fixar}}. Elas iniciam as ferramentas de parede deste tópico: {{ui:Deslocamento}} é a receita Deslocamento abaixo e {{ui:Dividir elemento}} é Dividir. Quando uma parede está escolhida, a guia {{ui:Modificar | Paredes}} também mostra {{ui:Junções de parede}} no seu grupo de geometria, que inicia a ferramenta Estilo de união (clique em um canto para percorrer Meia-esquadria, Topo e os outros estilos), e {{ui:Anexar topo/base}} e {{ui:Editar perfil}}. O botão {{ui:Cota}} na guia {{ui:Anotar}} coloca uma cota alinhada entre quaisquer dois pontos: veja [Cotas na planta](topic:plan-dimensions).

## Dividir, retirar um pedaço, reunir

Abra {{ui:Paredes}} no grupo Editar.

- **Dividir**: clique em uma parede onde ela deve ser cortada, ou digite a distância a partir do seu início. Perto de uma parede que a cruza, o corte encaixa onde elas se encontram. As duas partes têm o mesmo tipo e permanecem unidas ponta a ponta. **Vão** deixa um espaço desse comprimento centrado no corte. **Extremidades livres** dá às pontas do corte a opção Proibir união (Configurações › BimCraft › Paredes › **Ao dividir uma parede** define qual fica marcada desde o início). Uma porta ou janela acompanha a parte em que está; um corte através de uma delas é recusado.
- **Excluir segmento**: clique onde o pedaço começa e onde termina. Uma porta no pedaço vai junto com ele.
- **Reunir**: clique nas duas partes de uma mesma parede (alinhadas, do mesmo tipo). Elas voltam a ser uma parede, a primeira em que você clicou, com as portas de ambas.

## Estilo de união, Proibir união, prioridade de camada

Abra {{ui:Paredes}} no grupo Editar.

- **Estilo de união**: clique em um canto onde duas paredes retas terminam. Cada clique passa para o próximo estilo: **Meia-esquadria** (ambas as extremidades cortadas na linha que vai do canto interno ao externo, com que todo canto começa), **Topo** (uma parede atravessa até a face externa da outra, que para contra o seu lado) e **Esquadrar** (como topo, e a parede que atravessa termina em esquadro; em ângulo reto parece topo). **Próxima**, ou {{key:Tab}}, faz a outra parede ser a que atravessa. A lista **Estilo** na barra mostra o canto em que você clicou por último. As mesmas duas escolhas estão em **Propriedades** de uma parede: **Estilo de união no início / no fim** e **Atravessa**. Cada alteração é uma etapa em **Alterações**. A planta, o corpo 3D, os ambientes e as quantidades acompanham.
- Em um T, a parede cujo lado é encontrado sempre atravessa. Onde duas paredes se cruzam, um clique (ou **Contínua onde cruza** em Propriedades) diz qual das duas é contínua; isso decide qual parede tem as suas camadas desenhadas através do cruzamento.
- O estilo pertence à união: ele permanece quando as paredes se movem e só sai quando a união sai (a parede é excluída, dividida naquela extremidade, ou a extremidade recebe Proibir união). Um canto com uma parede curva, ou onde três ou mais paredes se encontram, mantém a meia-esquadria. Um canto mais agudo que cerca de 30 graus, ou mais plano que cerca de 150, também volta para a meia-esquadria.
- **Proibir união**: clique perto de uma extremidade de parede. Essa extremidade é liberada: não se une a nada, onde quer que a parede vá, até você clicar nela de novo. Extremidades livres são marcadas com uma cruz enquanto a ferramenta está ativada. A mesma chave é **Unir no início / Unir no fim** em Propriedades.
- **Prioridade de camada**: onde paredes com camadas se encontram, a camada mais forte corta a mais fraca, de modo que os núcleos se unem aos núcleos e um acabamento para contra a camada mais forte. Cada camada tem uma prioridade de 0 a 999; por padrão ela vem da função da camada (estrutura 800, substrato 600, isolamento 400, membrana 300, acabamento 200, uma câmara de ar 100). {{ui:Prioridade de camada}} abre a composição de parede, onde a coluna **Prioridade** define o número próprio de uma camada. Camadas de prioridade igual param uma contra a outra, e uma linha é desenhada apenas entre materiais diferentes. Você a vê nas plantas com detalhe **Médio** ou **Fino**, nos cantos, nas junções em T e nos cruzamentos de duas paredes retas; Configurações › BimCraft › Paredes › **Limpar as camadas de parede onde as paredes se encontram** a desliga. Ela altera apenas o que é desenhado dentro das paredes: os contornos das paredes e as quantidades permanecem como o estilo de união os define.

## Troque o tipo de muitas paredes

Passar de plantas de esboço para desenhos de trabalho é sobretudo uma mudança de tipo: uma parede genérica se torna a composição específica. Você não redesenha nada.

1. Escolha as paredes (uma, ou várias com {{key:Ctrl}} ou {{key:Shift}}).
2. Em Propriedades, pressione **Trocar tipo…** sob Tipo de parede (ou abra {{ui:Paredes}} no grupo Editar e escolha {{ui:Trocar tipo}}, que abre a mesma lista). A lista se abre dentro de Propriedades, no bloco das paredes escolhidas. Não é um diálogo e não cobre nada: a planta, a vista 3D e a seleção continuam funcionando enquanto ela está aberta, e ela acompanha as paredes que você escolhe.
3. A lista mostra cada tipo de parede com a sua espessura e a sua marca de LOD, por exemplo "Parede 230 genérica, LOD 200" e "230 tijolo cerâmico, revestido dos dois lados, LOD 300". Os tipos que as paredes escolhidas têm agora estão marcados. Digite em **Localizar** para restringi-la: um nome, uma espessura ou `lod 300`.
4. Clique em um tipo. Cada parede escolhida muda para ele em uma etapa, de modo que um {{ui:Desfazer}} desfaz a troca inteira. O pequeno x fecha a lista.

Cada parede mantém a sua linha de localização. Uma parede na linha de centro cresce para os dois lados; uma parede cuja linha de localização é uma face mantém essa face e cresce para o outro lado, e as paredes unidas a ela a acompanham nos cantos. Paredes travadas a uma parede trocada também a acompanham. Portas e janelas permanecem nas suas paredes e são cortadas de novo para a nova espessura.

Depois da troca, a lista mostra **O que se moveu**: quantas paredes mudaram e para o quê, a espessura e o LOD antes e depois, as paredes que se moveram de lado para manter a sua linha de localização, as paredes unidas que acompanharam, as portas e janelas hospedadas de novo, e cada ambiente cuja área mudou, com a sua área antes e depois. A barra de status diz o mesmo em uma linha. O relatório apenas informa; nunca interrompe uma troca. Escolher um tipo em **Propriedades › Tipo de parede** faz a mesma troca e dá o mesmo relatório.

Duas coisas interrompem uma troca, e então nada é alterado: uma porta ou janela que não caberia mais na sua parede (uma parede fica mais curta onde um canto acompanha; torne a porta mais estreita ou afaste-a do canto primeiro), e uma trava que a troca quebraria (uma parede travada a uma linha de eixo pela sua linha de centro enquanto a sua linha de localização é uma face; destrave-a ou volte a linha de localização para a linha de centro).

Um assistente conectado ao BimCraft pode fazer a mesma troca (as ferramentas `wall_types_list` e `walls_swap_type`) e recebe o mesmo relatório de volta.

O LOD de um tipo é definido no editor de composições de parede: veja [Composições de parede](topic:wall-assemblies).

## Deslocamento e esticar por caixa

- **Deslocamento**: clique em uma parede, depois no lado para o qual movê-la, ou digite a distância. A parede se move em esquadro consigo mesma e as paredes unidas a ela se esticam. Marque **Copiar** para uma cópia paralela, no lugar (ela não é unida ao original).
- **Esticar por caixa**: clique em dois cantos de uma caixa, depois em um ponto de onde mover e em um ponto para onde mover. Cada extremidade de parede dentro da caixa se move; uma parede inteiramente dentro se move, e as paredes que nela encostam vêm junto; paredes que cruzam a caixa se esticam.

## Edite uma cota e trave-a

Escolha uma cota de referência (Anotar › {{ui:Cota de referência}}) e digite o seu valor em **Propriedades**: a parede da sua segunda referência se move em esquadro consigo mesma, a primeira referência se mantém e as paredes unidas a acompanham. Marque **Travar esta cota** para manter o valor: quando qualquer uma das paredes se move depois, a outra a acompanha. Um valor travado não pode ser digitado por cima até você desmarcá-lo.

## Alinhe e trave

**Alinhar e travar**: clique em uma face de parede (ou na linha de centro, perto do meio da parede) ou em uma linha de eixo, depois na face da parede a trazer para essa linha. A parede se move em esquadro até ela. Marque **Travar** primeiro para mantê-las alinhadas: um cadeado aparece na planta, e quando uma parede se move a outra a acompanha. **Propriedades** de uma parede lista as suas **Travas**, cada uma com **Destravar**.

## Trave paredes a linhas de eixo

Escolha uma parede que corre ao longo de uma linha de eixo, ou cuja extremidade está sobre uma, e escolha a linha de eixo em **Propriedades** › **Travar na grade**. Depois escolha a linha de eixo com a ferramenta {{ui:Eixos}} e digite uma distância em **Mover em**: a linha se move em esquadro consigo mesma e as paredes travadas a ela a acompanham, com as suas paredes unidas, em uma etapa. Uma parede travada a uma linha de eixo não pode sair dela sozinha (mova a linha, ou destrave a parede); uma linha de eixo girada de modo que uma parede travada não consiga permanecer em esquadro sobre ela é recusada. Renomear a linha mantém a trava; excluí-la remove a trava.

## Comprimento: qual lado permanece, e o que ele mede

- **Crescer a partir de** (Propriedades de uma parede): **Início permanece** (a extremidade se move), **Fim permanece** (o início se move) ou **Centro permanece** (ambas as extremidades se movem pela metade). Enquanto você digita o Comprimento, a planta marca o ponto que permanece. A parede unida na extremidade que se move, se move em esquadro consigo mesma e mantém o seu ângulo.
- **Medir a partir de** (ao lado de Cotas na planta, em Propriedades e em Configurações › BimCraft › Paredes): a linha de centro, a face interna ou a face externa. A caixa Comprimento e as cotas de parede da planta leem o mesmo, de modo que concordam. Começa na linha de centro.
- Para mover uma parede livre das suas uniões (elas se quebram, a parede mantém a sua identidade), segure {{key:Alt}} enquanto arrasta a sua alça do meio.

## Bom saber

- Essas receitas são as da especificação da ferramenta de parede (páginas 4 a 9). Estilo de união e prioridade de camada são construídos para paredes retas; a prioridade de camada aparece apenas na planta (não em cortes, elevações ou 3D, onde uma parede é um só corpo), não em nós de três ou mais paredes, e as membranas não são levadas adiante.
- O estilo de uma união é guardado no seu registro no arquivo IFC (o nome do `IfcRelConnectsPathElements`, por exemplo `CadCraft join L butt 1`), de modo que outros programas ainda leem a união, e um arquivo mais antigo abre com meias-esquadrias.
- As travas e as uniões são guardadas no arquivo IFC (as travas como `CadCraft_WallHolds` no projeto, as uniões como `IfcRelConnectsPathElements`), de modo que estão ali quando você abre o arquivo de novo.
- Paredes curvas podem ser divididas, reunidas e ter um pedaço retirado; não são deslocadas nem travadas.
- Veja também [Desenhar paredes](topic:draw-walls), [Alterar uma parede, porta ou janela](topic:change-a-wall-or-door) e [Dar forma a uma parede](topic:wall-shape).
