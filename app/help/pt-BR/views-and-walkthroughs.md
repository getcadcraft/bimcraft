---
title: Salvar vistas e percursos
summary: Guarde vistas de câmera do modelo pelo nome, volte a elas, reproduza-as uma após outra, e grave um percurso pelo edifício para reproduzir depois.
keywords: vistas, vistas salvas, câmera, câmeras, ponto de vista, cena, cenas, tour, apresentação, percurso, passeio, sobrevoo, gravar, reproduzir, caminho, animação
from: 5846c948
---

{{ui:Vistas}} na barra de ferramentas guarda câmeras da vista 3D no arquivo do modelo, para que você e quem você enviar o arquivo possam voltar a elas diretamente.

## Salve uma vista

1. Ajuste a vista 3D: oriente, aproxime, oculte o que não quer.
2. Clique em {{ui:Vistas}}, digite um nome (ou mantenha o sugerido) e clique em {{ui:Salvar vista}} ou pressione {{key:Enter}}.

Salvar com um nome que já está na lista atualiza essa vista. Clique no nome de uma vista para voltar a ela; a câmera se move até lá suavemente.

As setas mudam a ordem, o lápis renomeia, a lixeira exclui. Cada alteração é uma etapa, de modo que {{key:Ctrl+Z}} a desfaz.

## Reproduza as vistas

{{ui:Reproduzir as vistas}} passa da vista para a seguinte na ordem da lista, parando um instante em cada uma. {{key:Esc}} ou {{ui:Parar}} a encerra.

## Grave um percurso

1. Ative [Caminhar](topic:walk) e comece a caminhar dentro do edifício.
2. Em {{ui:Vistas}}, clique em {{ui:Gravar um percurso}}.
3. Caminhe com {{key:W}} {{key:A}} {{key:S}} {{key:D}} e olhe ao redor com o mouse.
4. Clique em {{ui:Parar a gravação}}. O percurso é salvo como "Walk 1", com a sua duração.

Clique em um percurso para reproduzi-lo como você o caminhou. {{key:Esc}} o interrompe. As portas se abrem para quem caminha à medida que você as [atravessa](topic:walk) (o vídeo abaixo ainda não mostra as portas abertas).

## Renderize um percurso como vídeo

Clique no ícone de filme ao lado de um percurso. O diálogo de vídeo desenha cada quadro do percurso com as configurações de Renderização que você escolheu por último, no tamanho, na taxa de quadros e na qualidade que você escolher aqui. Salve como um vídeo WebM ou MP4, ou como um ZIP com uma imagem por quadro. Os quadros levam o mesmo tempo que as imagens levam, por isso comece com {{ui:Rápida}}.

## Narre um percurso

Clique no ícone de balão de fala ao lado de um percurso. Escreva uma linha para cada coisa dita, e comece uma linha com o instante em que ela começa (`12`, `0:12` ou `1:02.5`); uma linha sem instante segue a linha de cima, depois do tempo que leva para dizê-la. Escolha o idioma, no idioma do cliente se for ele quem vai assistir. {{ui:Pré-visualizar}} reproduz as palavras com a voz deste computador e as mostra como legendas; o mesmo acontece sempre que o percurso é reproduzido. {{ui:Salvar com o percurso}} mantém a narração no IFC junto com o percurso.

O seu assistente conectado pode escrever a narração para você: peça que ele olhe o percurso e as vistas salvas, e ele define as linhas no idioma que você indicar, como uma etapa de desfazer.

O vídeo renderizado não tem som próprio, porque um navegador não consegue gravar a sua própria voz. Salve as legendas (`.srt` ou `.vtt`) e adicione-as ao vídeo no seu reprodutor ou editor de vídeo. As vozes que você pode escolher dependem do computador; um idioma sem voz instalada ainda recebe as legendas.

## No arquivo

Vistas e percursos são guardados no IFC como o conjunto de propriedades `CadCraft_Views` no projeto: IFC comum que outros programas ignoram. Eles estão nas coordenadas do primeiro modelo, de modo que continuam ajustados depois que o modelo é recarregado ou que outro modelo é acrescentado.

:::tip
Para renderizar uma imagem a partir de uma vista salva, vá até a vista e depois clique em [Renderizar](topic:render).
:::
