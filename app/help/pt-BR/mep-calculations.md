---
title: Dimensione tubulações e dutos, verifique o preenchimento de cabos e a iluminação
summary: Verifique o dimensionamento de tubos e dutos de suprimento com a perda de carga, passe cabos por eletrocalhas e eletrodutos e veja o seu preenchimento, e calcule a iluminância em ambientes a partir de arquivos IES ou EULUMDAT. Os padrões são identificados; digite os valores do código em vigor.
keywords: dimensionamento, dimensionamento de tubulação, dimensionamento de duto, perda de carga, unidades de aparelho, demanda, hunter, hazen-williams, velocidade, atrito, atrito igual, pressão do ventilador, registro, caminho crítico, eletrocalha, eletroduto, preenchimento, tabela de cabos, ies, ldt, eulumdat, fotometria, iluminância, lux, uniformidade, cálculo de iluminação, densidade de potência, mep, cálculos, problemas
from: 7f885db8
---

## O que você vai fazer

Desenhe as tubulações, dutos, eletrocalhas e eletrodutos como de costume e, depois, abra o painel {{ui:Cálculos}}. Cada aba lê o modelo, mostra uma tabela e lista o que está errado como Problemas no painel ⚠. Quando um tamanho resolveria um Problema, **Aplicar tamanhos** altera os trechos em um único passo de desfazer.

São auxílios de desenho. Cada padrão é identificado na tela, e nenhum é uma tabela de código: digite os números da norma que você segue, e faça o resultado ser revisado pelo engenheiro que responde por ele.

## Tubulações

1. Escolha a chave do **sistema** (água fria é `cw`, água quente `hw`).
2. Defina a maior velocidade e, se quiser que a pressão seja verificada, a pressão na fonte e a menor pressão que um aparelho precisa.
3. Escolha a **curva de demanda** (unidades de aparelho para vazão):
   - **Hunter 1940, curva 1 (válvulas de descarga)**: os valores publicados por Roy B. Hunter, do relatório BMS65 (1940, Tabela 9) do National Bureau of Standards dos EUA, que está em domínio público. Onde predominam caixas de descarga, dá um pouco mais que a curva de caixa dele: do lado seguro.
   - **A tabela do seu código**: digite ou cole a tabela de demanda do código de instalações em vigor, uma linha de unidades de aparelho e vazão por vez (por exemplo `10, 14.6`), em galões americanos por minuto ou litros por segundo. As tabelas dos próprios códigos não são incluídas, porque as suas editoras não permitem que sejam copiadas.
   - **Curva de exemplo**: uma curva inventada para experimentar a ferramenta. Não dimensione tubos reais com ela.
4. Clique em {{ui:Verificar}}.

Cada tubo carrega a demanda das unidades de aparelho abaixo dele, lida da curva escolhida; o resultado nomeia a curva que usou. O atrito é Hazen–Williams, as conexões são coeficientes de perda, e uma subida custa 9.8 kPa por metro. As unidades de um aparelho vêm da sua espécie, ou do número que você define com a ferramenta de assistente `loads_set`.

## Dutos

Defina o sistema, a taxa de atrito (atrito igual) ou uma velocidade, e qualquer perda de serpentina, filtro ou silenciador. Os terminais tiram a vazão de ar de `loads_set` no difusor ou na grelha. Em um sistema de insuflamento, o ar começa na saída do ventilador ou da unidade de tratamento de ar; em um sistema de **retorno, exaustão ou ar externo**, ele corre no sentido contrário, então a verificação começa na entrada do ventilador ou da unidade de tratamento de ar, e as grelhas são os terminais. Ele encontra essa conexão sozinho e diz qual usou. Notas sob o resultado explicam, em palavras, qualquer coisa que ele teve de supor ou deixar de fora, como uma grelha sem vazão de ar. A tabela mostra velocidade e atrito por peça, a **pressão do ventilador** no caminho crítico, e a pressão que o registro de cada outro terminal tem de absorver. As perdas das conexões usam coeficientes padrão arredondados, não um banco de dados de conexões.

## Eletrocalhas e eletrodutos

Desenhe-os com a ferramenta Duto: os sistemas **Eletrocalha** e **Eletroduto** são salvos como condutores de cabos, então outros programas os leem como eletrocalhas e eletrodutos. Na aba Cabos, cole a lista de cabos (etiqueta, diâmetro externo em mm, quantidade, de, para). `de` e `para` são a etiqueta de um equipamento ou um ponto `x,y,z` em milímetros. Os cabos seguem a rota contínua mais curta pelas eletrocalhas e eletrodutos; cada trecho mostra o seu preenchimento contra os limites que você digitar, e a tabela é salva como CSV, com um comprimento que inclui um percentual de folga e as extremidades.

## Iluminação

Dê a cada luminária o seu arquivo IES (LM-63) ou EULUMDAT com a ferramenta de assistente `photometry_set`. Digite as metas, o espaçamento da malha e a altura do plano de trabalho. O resultado é apenas iluminância **direta**: sem reflexão entre superfícies e sem sombras, então é um limite inferior em um ambiente.

## Sprinklers contra incêndio

O complemento **Sprinklers contra incêndio** tem a sua própria aba; veja a ajuda dele.
