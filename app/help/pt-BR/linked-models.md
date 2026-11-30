---
title: Vincule outros modelos para coordenação
summary: Mostre outro modelo IFC ao lado do seu por referência (nunca mesclado), posicione-o por coordenadas compartilhadas, coordenadas de mapa ou dois pontos, encaixe-se nele ao desenhar e recarregue-o quando o seu arquivo mudar.
keywords: vínculo, modelo vinculado, referência, xref, coordenação, federação, estrutura, MEP, consultor, coordenadas compartilhadas, levantamento, coordenadas de mapa, recarregar, descarregar, referência de documento, IfcDocumentReference
from: b66c30c6
---

## O que você vai fazer

Desenhar sobre o modelo de um consultor (a estrutura, as instalações, a edificação existente) sem copiar nada para o seu arquivo.

Um **modelo vinculado** é mostrado na vista 3D e cortado nas suas plantas, mas nunca é alterado e nunca é salvo no seu modelo. O seu modelo guarda apenas o vínculo: o nome do arquivo e onde ele vai.

## Vincule um modelo

1. Na seção {{ui:Modelos vinculados}} do painel esquerdo, clique em {{ui:Vincular um modelo…}} e escolha o arquivo IFC. Ele aparece de imediato, e a sua linha diz **Mostrado**.
2. Escolha onde ele vai em {{ui:Posicionamento}}:
   - **Coordenadas compartilhadas** (para começar): as coordenadas dele são as suas, como se os dois modelos tivessem sido locados a partir da mesma origem.
   - **Coordenadas de mapa**: as coordenadas de mapa dos dois arquivos os alinham (ambos precisam de uma conversão de mapa; o BimCraft informa quando um deles não tem).
   - **Por dois pontos…**: clique em um ponto no modelo vinculado e depois em onde ele vai no seu; depois um segundo par. O vínculo é movido e girado (em torno da vertical) para se ajustar.
3. Cada alteração de vínculo e de posicionamento é um passo: {{key:Mod+Z}} a desfaz.

## Trabalhe com ele

- As plantas mostram o modelo vinculado cortado na altura de corte do nível, como linhas finas, e a ferramenta {{ui:Parede}} e as outras ferramentas de desenho encaixam nos seus cantos e bordas.
- Escolha os seus elementos na vista 3D para ler as propriedades deles; um modelo vinculado nunca é o que você edita, então o seu botão de opção em {{ui:Modelos}} fica desligado.
- **O arquivo mudou?** Quando o navegador pode observar o arquivo (um arquivo aberto pelo seletor de arquivos do navegador, ou no Studio), o BimCraft recarrega o vínculo sozinho alguns segundos depois de o arquivo ser salvo de novo, e informa isso. Caso contrário, clique em {{ui:Recarregar}}.
- {{ui:Descarregar}} o oculta e libera a memória; o vínculo permanece no seu modelo. {{ui:Carregar…}} o mostra de novo (você escolhe o arquivo: um navegador não consegue abrir um arquivo pelo nome sozinho).
- O × remove o vínculo do seu modelo.

## O que você deve ver

- No seu arquivo IFC: um IfcDocumentReference para cada vínculo (o nome do arquivo), relacionado ao projeto, e onde ele vai no conjunto de propriedades do projeto CadCraft_Links. Ao abrir o modelo de novo, os vínculos aparecem como **Não carregado** até que você os carregue.

:::note
Verificações de interferência, Comparar e Localizar podem usar um vínculo carregado como qualquer outro modelo aberto: veja [Veja vários modelos IFC juntos](topic:several-models).
:::

:::tip
Um modelo de instalações pode colocar as suas tomadas, interruptores e quadros nas paredes de um vínculo carregado, e executar a verificação de iluminação e a carga por ambiente nos ambientes do vínculo: veja [Use os ambientes e as paredes de um modelo vinculado](topic:linked-models-for-services).
:::
