---
title: Estilo de trabalho, vistas duplicadas, canetas no papel, Reportar como e modelos
summary: Escolha como o BimCraft se comporta para a forma como você trabalha, duplique qualquer vista como cópia própria ou vinculada, mantenha as substituições de caneta no arquivo e imprima como mostrado ou por uma tabela de canetas, informe um elemento como outra classe IFC, e comece projetos a partir dos seus próprios modelos.
keywords: estilo de trabalho, vista duplicada, duplicar, copiar vista, vista dependente, vista vinculada, cópia própria, cópia de vista, substituições de caneta, canetas, espessuras de linha, imprimir como mostrado, tabela de canetas, plot style, ctb, monocromático, escala de cinza, reportar como, classe IFC, reclassificar, tipo predefinido, modelo genérico, laje como estrada, parede como painel, telhado como rampa, modelo de projeto, modelo, novo a partir de modelo, salvar como modelo, padrão do escritório
from: 07c04d2b
---

## O que você vai fazer

Configure o BimCraft para a forma como você trabalha, duplique vistas, imprima-as como espera e conte elementos como o que realmente são, e comece todo projeto a partir do modelo do seu escritório.

## Escolha um estilo de trabalho

1. Abra {{ui:Configurações}} e a guia **BimCraft**. Encontre {{ui:Estilo de trabalho}}.
2. Escolha um:
   - {{ui:Cada uma com a sua}} (a primeira opção): uma vista duplicada copia as suas anotações, e elas continuam sendo dessa vista; as folhas são impressas como a tela as mostra.
   - {{ui:Anotações e tabelas de canetas compartilhadas}}: vistas duplicadas compartilham as anotações; a impressão passa por uma tabela de canetas.
3. Abaixo da escolha estão as quatro coisas que ela define. Altere qualquer uma delas isoladamente; o estilo então passa a ler {{ui:Personalizado}}.

O estilo de trabalho fica guardado neste navegador, como o estilo da interface. Um modelo o leva para os novos modelos.

## Duplique uma vista

1. No {{ui:Navegador de projeto}}, cada planta, plano de forro, chamada, elevação e corte tem um botão {{ui:Duplicar}} (duas folhas).
2. Dê nome à cópia e escolha como ela se comporta:
   - {{ui:Cópia própria}}: os seus desenhos, cotas, recorte, elementos ocultos e canetas são copiados e continuam sendo dela. Editar qualquer uma das vistas nunca altera a outra, então uma vista em uma folha emitida permanece como foi emitida.
   - {{ui:Vinculado}}: mostra a mesma vista, com um só conjunto de anotações e configurações.
3. A cópia é listada em {{ui:Vistas duplicadas}}. Clique nela para abri-la; a barra acima da planta diz que é uma cópia, com {{ui:Subir}} de volta à sua vista.
4. O botão de controle deslizante dela abre as suas configurações: o nome, o {{ui:Alcance da vista}} (uma cópia própria tem o seu), {{ui:Tornar cópia própria}} para uma vinculada, e {{ui:Excluir}}.

Cópias de elevações e cortes vão para as suas próprias folhas, como as vistas de onde vieram. Duplicar é um único passo de desfazer, e as cópias são mantidas no IFC junto às chamadas.

## Canetas mantidas com a vista, e impressas como mostradas

1. Ligue {{ui:Desenhar}} e escolha {{ui:Canetas}}.
2. {{ui:Para}} agora lista todas as categorias: paredes, portas e janelas, lajes, coberturas, pilares, escadas, mobiliário e o restante, além de desenho e cotas.
3. {{ui:Aplicar}} mantém a caneta no IFC, com a vista que ela mostra: uma planta, um plano de forro, uma chamada ou uma vista duplicada. Canetas feitas antes da versão 0.9 eram mantidas no navegador; {{ui:Manter estas no arquivo}} as move.
4. Folhas e o PDF desenham cada caneta como a tela a mostra.

Para imprimir por uma tabela de canetas, defina {{ui:Imprimir}} na linha de Canetas como {{ui:Por uma tabela de canetas}}, depois escolha uma tabela (colorida, monocromática, escala de cinza) ou {{ui:Editar tabela de canetas…}}: cada cor recebe a cor, a espessura e a retícula com que é impressa. A tabela é o arquivo de estilo de plotagem do CadCraft, então {{ui:Importar…}} aceita uma tabela feita no aplicativo CadCraft, e {{ui:Exportar}} gera uma de volta. O modelo mantém a sua escolha; sem nenhuma, o estilo de trabalho decide.

## Reporte um elemento como outra classe

Uma laje desenhada como estrada, uma parede usada como painel, um telhado com forma de rampa: mantenha a ferramenta com que você o desenhou e reporte-o como o que ele é.

1. Escolha o elemento e abra {{ui:Propriedades}}. Abra {{ui:Reportar como}}.
2. Digite na caixa de busca para encontrar uma classe que se encaixe na forma, escolha-a e o seu tipo predefinido. Para um tipo próprio, escolha USERDEFINED e dê-lhe um nome.
3. {{ui:Aplicar}} (um passo de desfazer). {{ui:Limpar}} o reporta como desenhado de novo.

Você continua editando-o com a ferramenta com que foi desenhado. O IFC salvo o grava como a classe reportada, então outros programas, o levantamento de {{ui:Quantidades}}, Localizar, Colorir por, verificações de modelo e {{ui:Problemas}} o contam como essa classe. As tabelas deixam uma parede reportada como painel fora da tabela de paredes, e {{ui:Elementos por classe reportada}} lista todos eles. Funciona em arquivos IFC4 e IFC2X3; a lista oferece apenas as classes que a versão IFC do arquivo tem. Portas, janelas, escadas, ambientes e níveis mantêm a sua própria classe.

## Salve um projeto como modelo, e comece a partir dele

1. Com um projeto aberto, clique em {{ui:Salvar como modelo}} ao lado de {{ui:Salvar}}.
2. Dê um nome. Marque {{ui:Também baixar o arquivo do modelo}} para compartilhá-lo como arquivo IFC, e {{ui:Começar novos modelos a partir dele}} para torná-lo o seu padrão.
3. Um modelo guarda os níveis, os modelos de vista e as configurações de vista, as vistas duplicadas e as chamadas, os desenhos, as canetas e a tabela de canetas, as etiquetas, as famílias e os tipos, as folhas, os tamanhos de folha, as legendas e o estilo de trabalho. Paredes, pisos, portas e todos os outros elementos do modelo são deixados de fora.
4. Clique em {{ui:Nova edificação}} e escolha-o em {{ui:Começar a partir de}}, ou escolha {{ui:Um arquivo de modelo…}} para um que lhe enviaram. O novo projeto recebe o seu próprio nome e a sua própria identidade de projeto; tudo o mais é como o modelo o tem.

:::note
Os modelos ficam guardados neste navegador. Modelos de equipe compartilhados pelo CadCraft Studio ainda não estão implementados: envie o arquivo do modelo.
:::
