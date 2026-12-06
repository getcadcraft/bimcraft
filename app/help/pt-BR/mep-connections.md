---
title: Conectar tubulações e dutos a equipamentos
summary: Inicie ou termine uma tubulação ou duto em um bocal para que ele assuma o tamanho e o sistema do bocal e permaneça fixo a ele; depois verifique as conexões — bocais abertos, incompatibilidades de tamanho e de sistema, e trechos sem origem.
keywords: mep, conectar, conexão, conexões, bocal, bocais, bocal aberto, incompatibilidade de tamanho, incompatibilidade de sistema, origem, verificar conexões, fixo, seguir, mover equipamento, ifcrelconnectsports, coordenação
from: 6e37ca65
---

## O que você vai fazer

Una os trechos aos equipamentos para que o modelo seja um sistema único e conectado: a saída de uma bomba com a tubulação que sai dela, o pescoço de um difusor com o seu ramal de duto. Depois, deixe o BimCraft listar o que não está ligado.

## Desenhar a partir de um bocal

1. Escolha {{ui:Tubulação}} ou {{ui:Duto}}.
2. Mova o ponteiro sobre um bocal de um equipamento (os pequenos círculos; um bocal aberto é desenhado na cor de aviso). O ponteiro se encaixa nele e diz **em um bocal**.
3. Clique: o trecho começa na altura do bocal e **assume o tamanho e o sistema dele** (a tubulação também assume o material habitual do sistema). A linha de status informa o que foi assumido.
4. Continue desenhando normalmente. Terminar um trecho em outro bocal fixa também essa extremidade.

A extremidade de um trecho em um bocal fica **fixa** a ele: mova ou gire o equipamento (em Propriedades) e a extremidade do trecho acompanha; edite o trecho e essa extremidade continua no bocal. Quando uma rede de dutos foi roteada a partir do equipamento, o restante acompanha: as curvas do duto principal permanecem em ângulo reto, as peças do principal se movem juntas, e os ramais apoiados no principal vão junto, com um desvio curto inserido em um trecho onde um difusor precisa permanecer no lugar. Quando esticar os trechos não consegue manter todos os ramais conectados (um deslocamento lateral maior do que um trecho consegue absorver, um trecho curto demais para as suas conexões, ou um movimento além de um tê), a rede de dutos entre o equipamento e seus difusores é roteada novamente com o mesmo roteador de Rotear dutos automaticamente. Tamanhos, sistema, isolamento e as demais configurações de cada trecho são mantidos, a linha de status informa que a rede foi roteada novamente, e um Desfazer desfaz o movimento e as novas rotas juntos. Se nenhuma rota puder ser encontrada, o movimento ainda acontece e os dutos permanecem conectados na medida do possível; a linha de status indica cada ramal deixado aberto e o motivo, e Verificar conexões lista as mesmas extremidades abertas com o motivo. Se mesmo assim algum trecho ficasse curto demais para as suas conexões, o movimento é recusado e nada muda. Os dutos são roteados novamente somente quando a rede inteira tem uma única origem; tubulações e trechos desenhados à mão com extremidades abertas próprias seguem como antes.

## Verificar as conexões

Abra {{ui:Build}} e clique em {{ui:Verificar conexões}}. A lista sob a barra mostra:

| Linha | O que significa |
|---|---|
| Um bocal não está conectado | Um equipamento tem uma conexão à qual nada está ligado |
| Nada na extremidade | Um trecho termina no ar |
| Bocais conectados de tamanhos diferentes | Um trecho de um tamanho encontra um bocal ou trecho de outro tamanho sem redução (o diâmetro nominal de uma tubulação, a forma e as dimensões de um duto) |
| Bocais conectados de sistemas diferentes | Por exemplo, um duto de retorno em um difusor de insuflamento |
| Uma tubulação conectada a um duto | Dois tipos diferentes de conexão se encontram |
| Nenhum equipamento em sua rede a alimenta | Nada ao qual um trecho está conectado, por mais distante que esteja, tem uma saída. Drenos, águas pluviais e ventilações não são verificados: a água deles vem dos aparelhos sanitários |
| Fixo a um bocal de equipamento que não está mais no modelo | O equipamento foi apagado; desenhe a extremidade novamente ou apague o trecho |

Os erros aparecem primeiro. Clique em uma linha para escolher o que ela indica. {{ui:Fechar}} oculta a lista. A verificação lê o modelo como desenhado: confere conexões e tamanhos, nunca vazões, pressões ou balanceamento.
