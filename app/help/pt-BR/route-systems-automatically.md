---
title: Roteie dutos, esgotos, água e tubulações de refrigerante automaticamente
summary: Na verificação de interferências, o BimCraft encontra um caminho pelo modelo aberto para dutos, esgoto por gravidade, água fria e quente, e tubulações de refrigerante split ou multi-split, e desenha os trechos com as suas conexões em uma única etapa de desfazer. Um auxílio de desenho: dimensões, declividades e verificações vêm das tabelas do programa e dos números que você digita; nada aqui diz que um projeto atende a uma norma.
keywords: roteamento automático, autorroteamento, rotear dutos, rotear tubulações, esgoto, sanitário, gravidade, prumada, ventilação, sifão, água, água quente, circuito de retorno, recirculação, refrigerante, split, multi-split, vrf, comprimento equivalente, kit de derivação, y
from: 73ceac5b
---

## O que você vai fazer

Deixe o BimCraft montar uma rede de trechos entre conectores que já estão no modelo, contornando paredes e vigas, e depois verifique-a contra números que você pode ver.

## Passos

1. Abra o modelo e a verificação de interferências. Em **Rotear dutos automaticamente**, escolha uma unidade de tratamento de ar e os seus terminais, e digite a vazão de ar de cada terminal, ou em **Rotear outros sistemas automaticamente** escolha um sistema. A vazão de ar que você digita fica guardada em cada terminal (no modelo, e no arquivo IFC salvo), de modo que {{ui:Cálculos}} > **Dutos** a dimensiona sem que você a digite de novo.
2. **Esgoto sanitário por gravidade.** Digite a posição da saída e, se tiver, as posições das prumadas. Marque **Rotear todos os pavimentos de uma vez** para pegar cada pavimento que tem aparelhos: os ralos de cada pavimento se encontram com a prumada no seu próprio nível, e a prumada vai desde acima da torneira mais alta até o seu pé. Pressione {{ui:Rotear}}.
3. **Sifão até a ventilação.** O painel lista a distância de cada sifão até a sua ventilação. Digite o máximo que o seu código permite em **Máximo do sifão até a ventilação**; qualquer aparelho acima dele é listado como não feito, com os milímetros excedidos. Marque **Ventilar pela prumada** quando os aparelhos não tiverem um ramal de ventilação próprio: a distância é então medida até a prumada. O BimCraft não traz uma tabela de código para isso: você digita o número.
4. **Água fria e quente.** Escolha a fonte, digite a pressão na fonte e a pressão que você precisa em um aparelho. Marque **Água quente**, escolha a conexão quente do aquecedor, e marque **Circuito de retorno** para terminar uma linha de retorno na conexão de **retorno de água quente** do aquecedor, ou em qualquer outra conexão que você escolher (essa termina 150 mm antes, aberta, para você unir).
5. **Split, multi-split e VRF.** Escolha a unidade externa, marque as unidades internas e digite a capacidade de cada uma. Digite os limites dos dados do seu fabricante. Digite o **comprimento equivalente** de uma curva e de um kit de derivação (os valores do fabricante) e os comprimentos máximo e total são verificados sobre os comprimentos equivalentes.
6. Pressione {{ui:Rotear}}. O painel diz quantos trechos desenhou, e o que não pôde fazer e por quê. {{ui:Desfazer}} desfaz tudo em uma etapa.

## O que você deve ver

Tubulações com cotovelos, tês e reduções (um tronco de duto desce por degraus até o tamanho próprio de cada difusor, através de uma transição, de modo que Verificar conexões não encontra incompatibilidade de tamanho); ralos que descem pelo menos a menor declividade do seu tamanho; ramais de ventilação nos aparelhos; linhas de refrigerante como um par de líquido e gás que vira no mesmo sentido em cada canto, com um kit de derivação marcado onde uma derivação sai do tronco.

## Bom saber

- Quando um ralo encontra outro ralo, a derivação se inclina sobre ele a 45 graus no sentido do fluxo, e o modelo desenha ali uma **Y** (uma conexão IFC do tipo junção, chamada Y). Quando o ralo não tem espaço reto para isso (uma curva, uma mudança de tamanho ou outra derivação próxima), ou o braço inclinado encontraria algo no modelo, a derivação entra reta e o modelo desenha um tê. Se a distância do sifão até a ventilação é permitida é coisa que você deve verificar.
- A água quente usa a conexão quente própria do aparelho quando a sua família tem uma, e uma conexão a 100 mm ao lado da fria quando não tem.
- Os trechos de refrigerante começam entre as duas conexões de cada unidade. Quando as duas conexões de uma unidade ficam próximas demais para uma curva, o par permanece centralizado entre elas.
- A rede de água usa a curva de demanda e os números de atrito mostrados nos cálculos; substitua-os pelos da sua norma antes de confiar nas pressões.
- Casas grandes podem levar meio minuto ou mais, principalmente a rede quente.
- Este é um auxílio de desenho. Uma pessoa habilitada verifica dimensões, declividades, ventilações e pressões contra a norma que se aplica.

## Próximos passos

[Verificar interferências](topic:clash-check) · [Verifique tubulações e dutos contra a estrutura](topic:mep-against-structure) · [Conexões entre tubulações e equipamentos](topic:mep-connections)
