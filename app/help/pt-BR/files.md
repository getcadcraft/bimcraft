---
title: Arquivos que o BimCraft abre e salva
summary: Cada formato que o BimCraft abre, o que ele mantém, o que salva, para onde vão os arquivos salvos, e o que muda entre navegadores e quando você está offline.
keywords: formatos, abrir, salvar, exportar, baixar, ifc, ifcopenshell, validador, ifc válido, etiqueta, tipo predefinido, rvt, rfa, rte, rft, dwg, dxf, step, stp, csv, enviar, privacidade, tamanho do arquivo
from: da6d9d43
---

O BimCraft lê arquivos no seu computador, na guia do navegador. **Nada é enviado** para a CadCraft ou para qualquer outra pessoa. Quando você salva, o BimCraft entrega ao navegador um novo arquivo para baixar; ele nunca sobrescreve um arquivo que você abriu.

## O que ele abre

| Formato | Extensões | O que você obtém |
|---|---|---|
| IFC | `.ifc` | O modelo em 3D, pavimentos, contagens de elementos e as propriedades de cada elemento. Nomes, etiquetas e valores únicos de propriedades podem ser alterados. |
| Arquivos de projeto e de família | `.rvt` `.rfa` `.rte` `.rft` | Uma ficha do arquivo: versão, compilação, trabalho compartilhado, informações do projeto, parâmetros da família, arquivos vinculados e a imagem de visualização. Sem 3D. |
| DWG | `.dwg` | O desenho em 2D: espaço modelo, cada prancha, camadas, desenhos vinculados, imagens e vista de impressão. Espaço modelo também em 3D. São verificados os formatos do AutoCAD 2000 até 2018. |
| DXF | `.dxf` | O mesmo que o DWG. |
| STEP | `.step` `.stp` | Uma peça, um equipamento ou o modelo de um fornecedor (AP203, AP214, AP242) em 3D: cada sólido vira um elemento (um elemento proxy de construção) de um pequeno modelo IFC em um pavimento, lido como triângulos no seu tamanho real, uma montagem com cada peça onde o arquivo a posiciona. A partir daí funciona como qualquer IFC: propriedades, cortes, medição, salvar como IFC. Cores e a árvore da montagem não são lidas. |
| Nuvens de pontos | `.las` `.laz` `.e57` `.ply` `.pcd` `.ptx` `.pts` `.xyz` | A varredura na vista 3D, ao lado de um modelo ou sozinha: veja [Mostrar uma nuvem de pontos ao lado do modelo](topic:point-clouds). |
| Pacote de projeto | `.ccbundle.zip` | O modelo com as suas vistas, layouts e grupos de propriedades: veja [Abrir um pacote de projeto](topic:open-project-bundle). |
| Uma pasta | qualquer | Um relatório de cada modelo, desenho e pacote de projeto nela. Qualquer IFC, modelo, desenho ou pacote no relatório abre com um clique. |

[O que o BimCraft lê de cada formato](topic:file-formats) detalha isso.

O BimCraft decide o que é um arquivo olhando os seus primeiros bytes além do nome, de modo que um arquivo de projeto com uma extensão incomum ainda abre como uma ficha do arquivo.

### Não abertos

- `.ifczip` e `.ifcxml`: o BimCraft diz ".ifczip ainda não é compatível. Salve ou exporte o modelo como um arquivo .ifc simples." Descompacte o `.ifczip` (ele contém um `.ifc` simples) ou exporte de novo como IFC simples.
- Desenhos DGN são listados em um relatório de pasta, mas não abrem.
- PDF, imagens e arquivos de escritório não abrem por conta própria. Imagens são usadas como figuras dentro de um DWG, e {{ui:Build}} › {{ui:A partir de um desenho…}} transforma as páginas de um PDF ou de uma digitalização em paredes: veja [Paredes a partir de um conjunto de plantas](topic:walls-from-plans).

## O que ele salva

{{ui:Fechar}} (no menu {{ui:Arquivo}}, no painel à esquerda e no grupo {{ui:Arquivo}} da barra de ferramentas) fecha o modelo ou desenho aberto e volta ao início, perguntando antes quando há alterações não salvas. Se você tiver guardado o cartão inicial com {{ui:Não mostrar novamente}}, a área vazia ainda mostra {{ui:Nova edificação}} e {{ui:Aberta}}, e o menu {{ui:Arquivo}} tem os dois.

| Você clica em | Você obtém | Onde |
|---|---|---|
| {{ui:Salvar como IFC}} | Um novo arquivo IFC com as suas edições, chamado "*nome original* (edited).ifc" | A pasta de downloads do seu navegador |
| {{ui:Baixar CSV}} na tabela de equipamentos | Um CSV dos itens da lista, chamado "*nome do desenho* equipment.csv" | A pasta de downloads do seu navegador |

### O que Salvar como IFC verifica para leitores rigorosos

O arquivo que você salva é feito para passar no validador do IfcOpenShell e nas verificações da buildingSMART, para que outros programas e scripts possam lê-lo:

- Textos curtos, como a Etiqueta de um elemento, são gravados como texto simples, como o esquema exige (e não como um rótulo tipado).
- Um elemento com tipo deixa o seu tipo predefinido (porta, parede, bacia sanitária, caldeira…) para o tipo, e os conjuntos de propriedades de um tipo ficam presos ao próprio tipo.
- Uma forma que nenhum elemento usa é deixada de fora.

Isso é feito no arquivo que está sendo gravado; o modelo com que você trabalha não é alterado. Um modelo sem posição no mapa recebe uma nota na linha de status: {{ui:Medir}} › {{ui:Origem no mapa…}} acrescenta um sistema de coordenadas projetado e uma conversão de mapa (veja [Georreferenciar com qualquer projeção](topic:georeference-any-projection)).

### A versão do IFC

Ao lado de {{ui:Salvar como IFC}} há uma lista chamada {{ui:Versão do IFC}} que diz em qual IFC o arquivo é salvo. Um arquivo que você abriu é salvo na sua própria versão: um arquivo IFC4 como IFC4, um IFC2x3 como IFC2x3, um IFC 4.3 como IFC 4.3 (nunca é levado de volta a uma versão mais antiga). Para um arquivo IFC4 você pode escolher **IFC 4.3 (ADD2)**: o BimCraft grava o modelo como IFC4, depois o passa para 4.3 e verifica cada valor contra o esquema 4.3. Se algo não puder ser transportado exatamente (um valor que o 4.3 não permite, uma classe que o 4.3 não tem mais), uma lista de notas é mostrada primeiro, e você pode salvar ou cancelar; nada é deixado de fora sem uma nota. A mesma escolha vale para o IFC dentro do pacote de entrega, do pacote de licença e dos conjuntos emitidos. A sua escolha de 4.3 fica lembrada para o próximo arquivo IFC4.

Um arquivo IFC2x3 pode ser salvo como IFC2x3, IFC4 ou IFC 4.3: o BimCraft o sobe um esquema por vez e verifica o resultado contra o esquema que ele indica. O IFC2x3 guardava datas como registros separados e o IFC4 as guarda como texto; um limite de espaço sem elemento de construção é deixado de fora (o IFC4 exige um), e uma classe que o IFC4 não tem equivalente interrompe o salvamento e é citada na mensagem, de modo que você nunca recebe um arquivo convertido pela metade. Os conjuntos de propriedades de georreferenciamento (ePSet_MapConversion, ePSet_ProjectedCRS) são mantidos como os conjuntos de propriedades que eram.

Arquivos IFC 4.3 do CivilCraft abrem como estão. Os seus alinhamentos (eixos de estradas e ferrovias com a sua estaqueamento) são desenhados como linhas na vista 3D e listados, com a estaca inicial, o comprimento, se têm perfil vertical e superelevação, em {{ui:Totais de quantitativos}} › {{ui:Infraestrutura (IFC 4.3)}}. O BimCraft mantém cada linha de alinhamento exatamente como estava quando você salva: o desenho e a edição de alinhamentos são feitos no CivilCraft.

Outras coisas são salvas onde são feitas, cada uma no seu próprio tópico: {{ui:USD}} ([Exportar o modelo como USD](topic:usd)), {{ui:Collada}} (.dae e o .kmz do Google Earth: [Exportar o modelo como Collada ou para o Google Earth](topic:collada)), {{ui:FBX}} ([Exportar o modelo como FBX](topic:fbx)), o .glb de {{ui:Para renderização}}, imagens renderizadas, pranchas e plantas em PDF, plantas, elevações e cortes como DWG ou DXF ([Salvar uma planta, elevação ou corte como DWG ou DXF](topic:save-dwg-dxf)), tabelas e listas em CSV, tópicos BCF, a planilha COBie, arquivos de família e as varreduras registradas como LAS ou E57. O BimCraft não salva arquivos de projeto, e nunca altera os arquivos que você abriu.

:::chromium
O Chrome e o Edge salvam downloads na pasta definida nas suas configurações, normalmente Downloads. Para ser perguntado onde salvar cada arquivo, ative "Perguntar onde salvar cada arquivo antes de baixar" nas configurações de download do navegador.
:::

:::firefox
O Firefox salva em Downloads, a menos que você tenha definido "Sempre perguntar onde salvar arquivos" nas suas configurações.
:::

:::safari
O Safari salva em Downloads, a menos que você escolha outra pasta em **Safari > Ajustes > Geral > Local de download de arquivos**.
:::

## Salvar uma segunda vez

Cada salvamento baixa o modelo inteiro com **todas as edições desde que você o abriu**, não apenas as feitas depois do último salvamento. A lista {{ui:Alterações}} começa vazia de novo depois de cada salvamento, então você não pode desfazer além de um salvamento. Para recomeçar do original, abra o arquivo original de novo.

## Arquivos grandes e memória

- Arquivos **IFC** são lidos por completo na memória da guia, e a geometria 3D ocupa mais memória por cima. Um modelo de algumas centenas de megabytes pode ser demais para um notebook. Acima de 1.5 milhão de triângulos, as arestas são desligadas para economizar memória ("As arestas estão desligadas para modelos muito grandes").
- Arquivos de **projeto** não são lidos por inteiro. O BimCraft lê apenas as pequenas partes de que precisa, cerca de 40 KB a 100 KB, por maior que seja o arquivo, de modo que um modelo central de 500 MB em uma unidade de rede abre em um instante.
- Arquivos **DWG e DXF** são lidos por inteiro. Um desenho muito grande mostra "Este desenho é muito grande; somente parte dele é mostrada."
- **Pastas** com até 20 000 arquivos são abertas. Somente os poucos kilobytes que cada cartão de modelo precisa são lidos.

Veja [Navegadores, dispositivos e memória](topic:platforms) para mais.

## Online e offline

Abrir arquivos nunca precisa da internet. Um leitor carrega do site na primeira vez em que você precisa dele: o mecanismo IFC, na primeira vez em que você abre um modelo IFC ("Iniciando o mecanismo IFC…"). Os leitores de DWG e DXF fazem parte do aplicativo.

:::offline
Você está offline. Se o botão da barra do aplicativo disser {{ui:Pronto para uso off-line}}, todos os formatos abrem normalmente. Se não, um modelo IFC não pode abrir, a menos que um já tenha sido aberto nesta guia: reconecte primeiro. Veja [Online e offline](topic:online-offline).
:::

Para usar o BimCraft sem conexão, clique em {{ui:Salvar para uso off-line}} na barra do aplicativo enquanto estiver online e aguarde {{ui:Pronto para uso off-line}}. A cópia salva tem cerca de 33 MB; ela inclui o mecanismo IFC, então os modelos IFC também abrem offline. [Trabalhar offline](common:offline) explica as cópias salvas em geral.

## Salvamento na nuvem

O salvamento na nuvem ainda não está disponível. Salve as suas cópias editadas no seu próprio computador ou no servidor de arquivos do seu escritório, como faria com qualquer outro arquivo. Veja [Seus arquivos](common:your-files).
