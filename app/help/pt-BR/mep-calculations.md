---
title: Dimensione tubulações e dutos, verifique o preenchimento de cabos e a iluminação
summary: Verifique o dimensionamento de tubulações de alimentação e de dutos com a perda de carga, passe cabos por eletrocalhas e eletrodutos e veja o seu preenchimento, e calcule a iluminância em ambientes a partir de arquivos IES ou EULUMDAT. Os valores padrão são identificados; digite os valores da norma em vigor.
keywords: dimensionamento, dimensionamento de tubulação, dimensionamento de duto, perda de carga, unidades de aparelho, demanda, hunter, hazen-williams, velocidade, atrito, atrito igual, pressão do ventilador, registro, caminho crítico, eletrocalha, eletroduto, preenchimento, tabela de cabos, ies, ldt, eulumdat, fotometria, iluminância, lux, uniformidade, cálculo de iluminação, densidade de potência, mep, cálculos, problemas
from: e0caeb28
---

## O que você vai fazer

Desenhe as tubulações, dutos, eletrocalhas e eletrodutos como de costume, depois abra o painel **Cálculos**. Cada guia lê o modelo, mostra uma tabela e lista o que está errado como Problemas no painel ⚠. Quando um dimensionamento resolveria um Problema, **Aplicar dimensões** altera os trechos em uma única etapa de desfazer.

Estes são auxílios de desenho. Cada valor padrão é identificado na tela, e nenhum é uma tabela de norma: digite os números da norma pela qual você projeta, e faça o resultado ser revisado pelo engenheiro responsável.

## Tubulações

1. Escolha a chave do **sistema** (água fria é `cw`, água quente `hw`).
2. Defina a velocidade máxima e, se quiser verificar a pressão, a pressão na origem e a pressão mínima que um aparelho precisa.
3. Escolha a **curva de demanda** (unidades de aparelho para vazão):
   - **Hunter 1940, curva 1 (válvulas de descarga)**: os valores publicados por Roy B. Hunter, do relatório BMS65 (1940, Tabela 9) do Bureau Nacional de Padrões dos EUA, que está em domínio público. Onde predominam caixas de descarga, dá um pouco mais que a sua curva de caixa de descarga: do lado da segurança.
   - **A tabela da sua norma**: digite ou cole a tabela de demanda do código de instalações hidráulicas em vigor, uma linha de unidades de aparelho e vazão por vez (por exemplo `10, 14.6`), em galões americanos por minuto ou litros por segundo. As tabelas próprias dos códigos não são embutidas, porque as suas editoras não permitem que sejam copiadas.
   - **Curva de exemplo**: uma curva inventada para experimentar a ferramenta. Não dimensione tubulações reais com ela.
4. Clique em {{ui:Verificar}}.

Cada tubulação carrega a demanda das unidades de aparelho abaixo dela, lida na curva escolhida; o resultado informa a curva usada. O atrito é Hazen–Williams, as conexões são coeficientes de perda, e uma subida custa 9.8 kPa por metro. As unidades de um aparelho vêm do seu tipo, ou do número que você define com a ferramenta de assistente `loads_set`.

## Dutos

Defina o sistema, a taxa de atrito (atrito igual) ou uma velocidade, e qualquer perda de serpentina, filtro ou silenciador. Os terminais tomam a sua vazão de ar do difusor ou da grelha: ela é digitada em {{ui:Rotear dutos}} (fica guardada em cada terminal) ou definida com `loads_set`. Em um sistema de insuflamento, o ar começa na saída do ventilador ou da unidade de tratamento de ar; em um sistema de **retorno, exaustão ou ar externo** ele corre no sentido oposto, de modo que a verificação começa na entrada do ventilador ou da unidade de tratamento de ar e as grelhas são os terminais. Ele encontra essa conexão sozinho e informa qual usou. Notas sob o resultado dizem, em palavras, o que precisou supor ou deixar de fora, como uma grelha sem vazão de ar. A tabela mostra a velocidade e o atrito de cada peça, a **pressão do ventilador** no caminho crítico, e a pressão que o registro de cada outro terminal precisa vencer. As perdas das conexões usam coeficientes padrão arredondados, não um banco de dados de conexões.

## Eletrocalhas e eletrodutos

Desenhe-os com a ferramenta Duto: os sistemas **Eletrocalha** e **Eletroduto** são salvos como condutores de cabos, para que outros programas os leiam como eletrocalhas e eletrodutos. Na guia Cabos, cole a lista de cabos (etiqueta, diâmetro externo em mm, quantidade, de, para). `from` e `to` são a etiqueta de um equipamento ou um ponto `x,y,z` em milímetros. Os cabos seguem o caminho contínuo mais curto pelas eletrocalhas e eletrodutos; cada trecho mostra o seu preenchimento contra os limites que você digitar, e a tabela é salva como CSV com um comprimento que inclui uma folga percentual e as extremidades.

## Iluminação

Dê a cada luminária o seu arquivo IES (LM-63) ou EULUMDAT com a ferramenta de assistente `photometry_set`. Digite as metas, o espaçamento da malha e a altura do plano de trabalho. O resultado é somente iluminância **direta**: sem inter-reflexão e sem sombras, de modo que é um limite inferior em um ambiente.

## Sprinklers de incêndio

O complemento **Sprinklers de incêndio** tem a sua própria guia; veja a sua ajuda.
