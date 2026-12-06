---
title: Alterar uma parede, porta ou janela
summary: Clique em uma parede, porta ou janela desenhada e altere o seu tipo, tamanho, altura ou lugar em Propriedades, ou arraste-a na planta; cada alteração é uma etapa de desfazer.
keywords: clicar numa figura, digitar uma cota, cota temporária, distância exata, esquadrar, quadrado, 90, ângulo reto, enviesar, ângulo, orto, tamanho do ambiente, face interna, face externa, medir a partir de, distância de movimento, distância digitada, curva, arco, altura do arco, raio, linha de localização, justificação, alterar, editar, propriedades, tipo de parede, espessura, comprimento, altura, deslocamento da base, topo, nível, inverter, externo, tamanho da porta, tamanho da janela, peitoril, distância, mover, grip, arrastar, alterar tipo, vários
from: 2189c3e2
---

## O que você vai fazer

Altere o que você desenhou: selecione uma parede, porta ou janela e digite um novo número em **Propriedades**, ou arraste-a na planta. A planta e a vista 3D acompanham, os cantos se unem de novo, e portas e janelas permanecem nas suas paredes.

## Altere uma parede

1. Com {{ui:Desenhar}} e {{ui:Selecionar}} ativados, clique na parede na planta (ou na vista 3D).
2. **Propriedades** mostra uma caixa com os números da parede. Altere um e pressione {{key:Enter}}:
   - **Tipo de parede**: outro dos tipos iniciais. A espessura e as camadas mudam com ele.
   - **Espessura**: qualquer espessura. O tipo mantém as outras camadas e a sua camada principal (os montantes ou o bloco) absorve a diferença, por exemplo "Exterior 2×6, 200 mm".
   - **Medir a partir de**: **Linha de centro**, **Face interna** ou **Face externa**. **Comprimento** e **Tamanho do ambiente** leem e definem a partir dele. A face externa é o que as cotas da planta mostram.
   - **Comprimento**: a extremidade da parede se move ao longo da sua linha. A parede unida a essa extremidade se move em esquadro com ela mesma e mantém o seu ângulo.
   - **Tamanho do ambiente** (quando há uma parede paralela do outro lado do ambiente): digite o tamanho desejado. Esta parede se move em esquadro e as paredes unidas se estendem para acompanhar.
   - **Mover em esquadro**: digite a distância para mover a parede em esquadro com ela mesma: um número positivo a move para fora, um número negativo a move para dentro.
   - **Ângulo com a parede unida**: o ângulo com a parede unida no seu início. Digite 90 para deixá-lo em esquadro. Uma parede não unida a nada mostra **Direção**, em graus a partir do leste.
   - {{ui:Esquadrar}}: devolve às paredes ligadas a esta o ângulo reto, na direção em que a maior parte do comprimento delas segue. Funciona no ambiente ou layout conectado inteiro, qualquer que seja a parede escolhida. Uma parede mais de 10 graus fora do ângulo reto permanece como está, de modo que uma parede a 45 graus é segura. Um {{ui:Desfazer}} desfaz tudo.
   - **Altura da parede**: **Até o nível acima** segue esse nível; **Até o Nível 3** (e qualquer nível mais alto) cria uma parede que atravessa os níveis intermediários; digitar uma altura define então quanto acima ou abaixo desse nível fica o topo. **Altura fixa** mantém o número que você digitar. **Atravessa** lista os níveis que essa parede atravessa: ela é desenhada mais clara nas plantas deles, os ambientes ali se fecham contra ela, e portas e janelas podem ser posicionadas nela a partir dessas plantas. Ela é movida e remodelada no nível em que começa.
   - **Deslocamento da base**: a altura acima do nível em que a parede começa. O topo permanece onde estava.
   - **Externo**: {{ui:Inverter}} coloca as camadas externas na outra face.
   - **Linha de localização**: **Linha de centro**, **Face externa**, **Face interna**, **Face esquerda** ou **Face direita**. Alterá-la não move nada. Depois, quando a parede engrossar (pelo tipo ou pela **Espessura**) ou seu externo for invertido, a linha de localização permanece no lugar e a parede cresce ou inverte em torno dela. Uma parede reta que a encontre em um canto acompanha, de modo que o canto continua fechado. A linha de localização da parede selecionada é desenhada tracejada na planta. Selecione várias paredes para definir a linha em todas elas.
   - **Altura do arco** (paredes curvas): quanto o meio se afasta de uma linha reta. 0 a deixa reta; um valor negativo a curva para o outro lado. O raio aparece ao lado.
3. Cada alteração é uma etapa em **Alterações**; {{ui:Desfazer}} a desfaz.

## Clique em uma figura e digite

Selecione uma parede e as suas figuras se tornam campos. A planta mostra a distância da parede até a parede paralela mais próxima de cada lado (e o comprimento da parede, quando as cotas próprias da planta estão desligadas); as cotas de comprimento que a planta já desenha ao lado de cada parede funcionam do mesmo modo.

1. Clique na figura. Um campo branco se abre sobre ela.
2. Digite o comprimento desejado, nas unidades escolhidas na barra de ferramentas (`3000`, ou `10'-0"` em um desenho em pés e polegadas), e pressione {{key:Enter}}. {{key:Esc}}, ou um clique em outro lugar, deixa tudo como estava.
3. Uma **distância** move a parede em esquadro com ela mesma, e as paredes unidas a ela acompanham, de modo que os cantos continuam fechados; a outra parede permanece onde está. Um **comprimento** move a extremidade da parede, como faz a caixa **Comprimento**.

As figuras leem e definem o que **Medir a partir de** indicar (linha de centro por padrão; veja acima). Uma etapa de desfazer. Uma parede fixada, ou uma que um bloqueio segure, recusa e mostra a mensagem que explica o motivo.

## Arraste uma parede na planta

Quando uma parede está selecionada, ela mostra três grips: um quadrado em cada extremidade e um círculo no meio.

- Arraste uma extremidade para alongar, encurtar ou girar a parede. Ela encaixa como a ferramenta Parede, e se prende em esquadro com a parede unida na outra extremidade quando você estiver a até 3 graus; {{key:Shift}} a mantém nos eixos da planta.
- As paredes unidas à extremidade que você arrasta mantêm o seu ângulo: as extremidades deslizam ao longo das próprias linhas até encontrar a nova linha da parede, de modo que nada fica inclinado. Segure {{key:Mod}} para um arrasto livre (a extremidade da parede unida acompanha a sua e aquela parede gira), ou {{key:Alt}} para romper as uniões nesta parede.
- Arraste o meio para mover a parede inteira em esquadro com ela mesma, qualquer que seja o sentido do arrasto. Seus cantos deslizam ao longo das paredes unidas, de modo que essas paredes mantêm o seu ângulo.
- Segure {{key:Mod}} enquanto arrasta o meio para um movimento livre, quando você realmente quiser romper o ângulo. {{ui:Esquadrar}} o devolve.
- Enquanto um grip é mantido, digite uma distância e pressione {{key:Enter}} (ou solte): a parede vai exatamente essa distância, no sentido em que você arrastava, e o número aparece ao lado da parede enquanto você digita. Isso também funciona no layout de faixa de opções. {{key:Esc}} cancela o movimento.
- Uma parede curva selecionada mostra grips nas extremidades e um grip redondo no meio do arco. Arraste o grip redondo para curvá-la.
- Portas e janelas permanecem na parede. Uma parede curta demais para o que ela contém é recusada com a mensagem "Não cabe nessa parede."

## Altere uma porta ou janela

1. Clique na porta ou janela na planta.
2. Em **Propriedades**: **Tipo** (outra porta ou janela do mesmo tipo), **Largura**, **Altura**, **Peitoril** (janelas), **A partir do início** e **A partir do fim** (a distância de cada extremidade da face da parede até a sua borda), **Dobradiças** {{ui:Inverter}} (portas de uma folha e janelas de abrir; portas de correr, embutidas, de celeiro e sanfonadas dizem **Abre para** em vez disso; janelas fixas, basculantes e de quadro e portas duplas não têm nenhuma), e **Abre para** (portas) ou **Lado do batente** (janelas) {{ui:Inverter}}.
3. Ou clique no ponto da **Imagem** em Propriedades onde estariam as dobradiças e o sentido de abertura: veja [Portas e janelas](topic:doors-and-windows).
4. Ou arraste-a ao longo da parede, ou para outra parede: veja [Portas e janelas](topic:doors-and-windows).

## Desenhe outra igual

Desenhou uma parede de bloco, com 2.7 m de altura, pela face interna, e quer mais três? Selecione-a e pressione {{ui:Criar semelhante}} (em **Propriedades**, na barra do modelo, ou {{key:Shift}}+{{key:C}}). A ferramenta que desenha esse tipo de elemento começa com as configurações da que você selecionou, e a linha de status diz o que foi aproveitado:

- **Parede**: tipo, altura (ou "até o próximo nível"), linha de localização (centro, face interna, face externa), lado externo e reta ou curva.
- **Porta** e **Janela**: tipo, largura, altura, o peitoril de uma janela, o lado das dobradiças e o lado de abertura.
- **Piso**: tipo, espessura, se cobre um ambiente ou o edifício inteiro, laje ou estrutural.
- **Pilar**: forma, tamanho ou perfil de aço, material, deslocamento da base, e sua altura ou "até o próximo nível".
- **Viga**: concreto, madeira ou perfil de aço, tamanho e topo.

Depois, desenhe como de costume. As configurações permanecem como foram aproveitadas até você alterá-las, como se as tivesse definido à mão. {{key:Esc}} sai da ferramenta, e {{ui:Desfazer}} desfaz apenas o que você desenhou.

Nada é iniciado quando nada está selecionado, quando uma parede e uma porta (ou quaisquer dois tipos) estão selecionadas juntas, ou quando o elemento vem de um arquivo feito em outro programa. Um ambiente, forro ou cobertura não tem configurações a copiar ainda, e uma porta ou janela colocada a partir da Biblioteca é posta a partir da Biblioteca.

## Altere vários de uma vez

Selecione várias paredes (ou várias portas, ou várias janelas) com {{key:Shift}}+clique ou {{key:Mod}}+clique. **Propriedades** oferece o que elas têm em comum: **Alterar tipo…**, a altura, o tamanho. Uma alteração define todas, e um {{ui:Desfazer}} desfaz tudo.

## Bom saber

- Os números aparecem na {{ui:Unidades}} escolhida na barra de ferramentas.
- Paredes, portas e janelas vindas de outros programas mostram os seus dados IFC em **Propriedades**, como antes, sem esta caixa.
