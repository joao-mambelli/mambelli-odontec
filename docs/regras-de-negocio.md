# Regras de negócio (decididas com o usuário)

Resumo do que já foi combinado. Mudar qualquer regra daqui só com decisão do usuário; ao mudar, atualizar este arquivo.

## Ordem de serviço (OS) — o centro do app
- Número automático e sequencial, não editável. O documento `os/{número}` é gravado junto com `config/contador` numa gravação conjunta (funciona sem internet); as regras do Firestore só aceitam contador + 1 e número inexistente. Número nunca é reaproveitado; OS não pode ser apagada de verdade (só ir para a lixeira). Primeira OS do app: 1950.
- Uma OS tem: cliente, tipos (um ou mais: retirada, conserto local, manutenção corretiva, preventiva, cortesia, orçamento, garantia, instrução de uso), data, equipamentos do cliente (opcionais, cada um com seus procedimentos, defeito(s) relatado(s) e observações), procedimentos gerais (deslocamento, visita, pedágio…), desconto, acréscimo, pagamentos, quem acompanhou, observações.
- Situação: aberta → concluída → (reaberta → concluída). Pagamento separado: não paga / paga em parte / paga. A mesma OS pode ir ao cliente como orçamento, depois "a pagar" e por fim paga (serve de recibo).
- Concluir e registrar pagamento pedem a data (hoje já preenchida, pode mudar). Regras do pagamento na seção "Pagamentos".
- Cores no app todo: aberta/reaberta laranja, concluída azul, não pago vermelho, pago em parte roxo, pago verde, sem cobrança cinza. Na tela da OS, situação e pagamento ficam em quadros com o botão da ação.
- Estatísticas: os números do topo de serviços e de clientes contam as OS concluídas, no mês da conclusão; o do valor soma tudo o que o gráfico de valores mostra como recebido (verde) no período, de OS concluída ou não, paga toda ou em parte (versão 129; antes, o total das concluídas). Os valores em R$ mil são arredondados para baixo (3.382 → 3,3). Ordem da tela: filtro de meses, números do topo, gráfico de valores e o quadro "Quantidade de OS" (versão 110), com "Por mês" (o gráfico de serviços), "Por clientes", "Por tipo de OS" e "Por tipo de equipamento". Gráfico de serviços ("Por mês"): concluídas no mês da conclusão (azul), abertas e reabertas no mês da expedição (laranja); a sem cobrança entra na cor da sua situação, listrada em diagonal (versão 109; antes era cinza). Gráfico de valores (sem as sem cobrança, com abertas e concluídas): o recebido em cada mês em que entrou, já sem os juros pagos pelo técnico (verde); o que falta receber, no mês da expedição (vermelho); parcelas do cartão em meses que ainda não chegaram (roxo, "Parcelas futuras"), que ficam verdes sozinhas quando o mês chega. Sem data de conclusão ou de pagamento registrada (pagamentos de antes da versão 108), vale a expedição.
- Filtro de meses das Estatísticas (versão 119), em chips no começo da página, que rolam de lado se não couberem: ano atual (janeiro a dezembro), 1 ano, 6 meses (é o que vem escolhido) e 3 meses (o mês atual mais os anteriores) e Período ("De" e "Até", escolhidos numa folha com setas para o ano e os 12 meses; qualquer mês e ano, com ou sem OS (versão 120); só o "Até" não pode ser antes do "De"). Vale para os números do topo, os gráficos e as listas.
- Período com mais de 12 meses: os gráficos de colunas viram gráficos de área, com um ponto por mês no total, sem as letras dos meses e sem os números em cima; embaixo, só os anos. Tocar no gráfico abre a janela do mês do ponto mais perto.
- Escala do gráfico de área: linha pontilhada no maior valor e linhas cinza, por cima das áreas, em intervalos iguais. Intervalo = maior valor ÷ 4, arredondado para baixo: valores (R$ mil) para um número terminado em ,0 / ,25 / ,5 / ,75 (se der menos que 0,25, a mesma regra uma casa decimal depois, e assim por diante); quantidade de OS para um número inteiro, no mínimo 1. São 3 linhas cinza; enquanto o espaço até o maior valor for maior ou igual a 2 intervalos, entra mais uma. Ex.: 6,3 → 0 · 1,5 · 3 · 4,5 · 6,3; 7 OS → 0 a 7, de 1 em 1.
- Cortesia, orçamento e garantia ficam fora dos valores das estatísticas.
- Quadro "Quantidade de OS" (versão 110): conta toda OS (qualquer tipo, situação e pagamento; a da lixeira não), no ano da conclusão ou, se não concluída, no da expedição (o mesmo critério do "Por mês"). A OS conta 1 para o cliente, 1 em cada tipo de OS que tiver e 1 em cada tipo de equipamento que tiver (2 compressores = 1 em COMPRESSOR; 2 compressores e 1 autoclave = 1 em cada). Listas em barras horizontais (nome dentro da barra, em caixa alta): até 10 clientes, todos os tipos de OS e de equipamento. Antes da versão 110 as listas contavam só as concluídas e um por equipamento. "Procedimentos mais feitos" saiu da tela (versão 109); a contagem continua gravada em `porProc`.
- Tocar numa coluna (só meses com valor) abre a janela do mês: no gráfico de serviços, as OS do mês com o selo da situação (a sem cobrança mostra "—" no valor, sem selo próprio) e o texto "5 concluídos (1 sem cobrança), 2 abertos"; no de valores, pago (ou parcelas futuras), não pago, total e as OS que faltam receber (com o que falta e, na paga em parte, "de" quanto) ou as das parcelas futuras. Tocar numa OS abre a OS; voltar reabre a janela.

## Pagamentos (versão 128)
- Registrar pagamento é uma tela própria. Uma OS tem um ou mais pagamentos (`Pagamentos`: valor, data, formas e, no cartão, parcelas, quem pagou os juros, valor recebido e como cai). Quando a soma chega ao total, a OS fica paga sozinha; antes disso, "Pago em parte".
- OS paga antes da versão 128 vale como um pagamento só, do total, na data que já tinha (nada foi convertido no banco).
- Desconto pode ser dado na tela do pagamento (é o mesmo da OS). Se ele cobrir tudo o que faltava, a OS fica paga sem novo pagamento.
- "Registrar pagamento parcial" (até a versão 128, "Pagamento parcelado") é o combinado direto com o cliente: pede o valor do pagamento parcial e, se houver, o acréscimo, que soma no total da OS. Sem ele, o pagamento é de tudo o que falta. Do segundo pagamento em diante a caixa vem marcada, a forma vem igual à última e o valor vazio. "Preencher com R$ X" põe tudo o que falta, e acompanha o desconto e o acréscimo até o valor ser digitado à mão.
- Valor acima do que falta: o app pergunta se a diferença é um acréscimo.
- Cartão: "Quem pagou os juros ou a taxa?" é obrigatória (débito e crédito). Se foi o técnico, informa o valor recebido, e é ele que conta nas estatísticas; a OS é paga pelo valor cheio. Crédito em 2x ou mais também pergunta como ele vai receber: à vista ou mês a mês (a partir da data da primeira parcela, um mês depois se não mudar; os centavos que sobram vão na primeira).
- Crédito em 2x ou mais fica sozinho no pagamento; com outra forma junto, o app oferece registrar um primeiro e o outro depois. Em 1x pode misturar.
- Tocar num pagamento abre para corrigir ou excluir. Excluir mantém o desconto e o acréscimo da OS.
- Total que aumenta depois de paga: volta a "Pago em parte". Total menor que o recebido: continua paga e mostra "Recebido a mais".
- Via da OS: desconto, acréscimo, pagamentos (data, formas e valor) e o restante a pagar. Juros pagos pelo técnico e valor recebido nunca aparecem.

## Procedimentos e valores
- Procedimento: nome, cobrado por (unidade), quantidade × valor, descrição e observações (várias linhas), garantia e validade.
- Valor do equipamento = soma dos procedimentos; o total pode ser editado ("Total editado"): aí a via da OS mostra só o valor do equipamento, mas os valores de cada procedimento continuam guardados. "Voltar ao cálculo automático" desfaz.
- Catálogo em Ajustes › Procedimentos: gerais e por tipo de equipamento, com valores, descrição, observações, garantia e validade padrão. Escolher um do catálogo preenche tudo (tudo editável).
- A OS guarda cópia dos dados do procedimento: mudar ou excluir o cadastro não altera OS antigas.
- Caixa "para ser reutilizado" na tela de procedimento da OS: cadastra, atualiza (só os campos marcados) ou restaura da lixeira o procedimento (e o tipo) do catálogo; o nome do cadastro só muda em Ajustes (nome diferente = cadastro novo). Grava ao tocar no botão do procedimento, mesmo que a OS seja descartada.

## Garantia e validade
- **São do procedimento**, não do equipamento nem do tipo.
- Garantia: Sem garantia, 1, 3, 6 meses ou Customizado (1–60). Uma opção sempre marcada. Fim da garantia em DD/MM/AAAA, contado da data do serviço.
- Validade: só em procedimentos de equipamento; **só um procedimento por equipamento na OS pode ter validade** (os outros ficam "Sem validade").
- Validade mostrada como MM/AAAA: vale até o último dia do mês (mês do serviço + N meses).
- O equipamento só conta a validade de uma OS **enquanto ela está concluída**; reabrir ou excluir a OS devolve a validade anterior; concluir de novo devolve. Estatísticas seguem a mesma regra.
- Listas mostram equipamentos na validade, vencendo (dias de alerta no Perfil) ou vencidos. O cartão só tem chip quando está vencido ou vencendo; na validade, sem validade e sem serviço ficam só com a linha de prazo (versão 124).
- Nome do equipamento nos cartões (versão 125; cliente, OS, soma, certificados e equipamentos excluídos): tipo pequeno em verde em cima, marca e modelo em destaque embaixo; sem marca e sem modelo, só o tipo. Desde a versão 126, o mesmo vale para os títulos de tela (equipamento, equipamento na OS e procedimento do equipamento) e para a pergunta ao excluir. Na via da OS também, mas sem marca e sem modelo o tipo fica em preto na linha do nome. Na lista de escolha da OS (nativa do Android, só texto), o nome fica numa linha, com " · " entre o tipo e a marca.
- Quadro no topo da tela do equipamento (versão 125): sem validade, diz só "Último serviço em … (OS …)", para qualquer tipo; sem nenhum serviço concluído, não aparece.
- Histórico de OS do equipamento (versão 125): nº da OS, situação só quando não concluída, validade, todos os procedimentos (um por linha), data e valor.

## Tipos de equipamento e certificados
- Cada tipo liga ou desliga "Gera certificado" (um tipo novo começa desligado); tipo com certificado exige validade. Modelos: Autoclave (só o tipo Autoclave) e Genérico (os demais).
- O certificado sai quando um procedimento com validade (ex.: emissão de laudo) entra na OS, para tipos que geram certificado.
- Texto do certificado: o primeiro de cada equipamento usa o texto modelo do tipo (campos [TIPO], [MARCA], [Nº DE SÉRIE], [MODELO], [OS]); as renovações reaproveitam o texto do último certificado, com a OS nova. Sai em negrito.
- Tipo do equipamento não muda depois do cadastro.
- Nome do tipo pode mudar mesmo com equipamentos (versão 123; precisa de internet, com confirmação): troca em tudo o que guarda o nome — procedimentos, equipamentos (também os da lixeira), OS e estatísticas. As vias de OS antigas passam a sair com o nome novo (as versões já compartilhadas ficam no histórico como foram). O texto dos certificados já feitos não muda; na renovação, o nome antigo é trocado pelo novo. O tipo Autoclave renomeado continua com o modelo de certificado Autoclave.

## Documentos e compartilhamentos
- **A via da OS sai em imagem (PNG)** desde a versão 127, para que todos os clientes consigam ver; os certificados continuam em PDF. O layout da via é o mesmo de antes, numa imagem só. As versões antigas do histórico também abrem e são compartilhadas como imagem.
- Os documentos são gerados **no aparelho, na hora** (pdfmake; a via vira imagem com o pdf.js), e mostrados no visualizador do app (só para ver: sem baixar, imprimir nem compartilhar; o compartilhar fica nos botões da tela). Nada é guardado em servidor de arquivos (o Spark não tem Storage).
- Compartilhar (compartilhar do Android, com o arquivo) é a única saída. Ao concluir um compartilhamento o app grava uma **foto** dos dados impressos (`os/{nº}/compartilhamentos`); imagens (logo, assinatura, artes) não são copiadas: a foto aponta para a versão em `imagens/{hash}`.
- Se os dados atuais diferem da última foto: aviso "Houve modificações depois do último compartilhamento, em … às …" e botão "Gerar nova versão e compartilhar". Histórico de compartilhamentos permite abrir/compartilhar versões antigas (compartilhar pelo histórico não grava foto nova). Vários certificados da mesma OS formam um documento só.
- **O que mudou entre versões** (versão 131): tocar no aviso "Houve modificações…" abre a lista do que mudou desde o último compartilhamento; no histórico, um cartão entre cada versão e a seguinte abre a mesma lista. Em cada parte da lista há no máximo um quadro de Trocas (azul), um de Inclusões (verde) e um de Remoções (vermelho), nessa ordem. As partes são separadas por ordem de serviço, equipamentos, procedimentos gerais, valores, pagamento, cliente e empresa. Em "Equipamentos", o que mudou aparece embaixo do nome do equipamento, com os procedimentos numa parte própria; o equipamento que entra ou sai aparece com os mesmos dados que a via da OS mostra dele. Versões iguais mostram "Sem modificações". Se há diferença mas não dá para dizer qual, ou a última versão não pôde ser lida (sem internet), aparece só o aviso, sem abrir: nunca "Sem modificações" por engano. Equipamentos são reconhecidos pelo cadastro e procedimentos pelo nome (procedimento renomeado sai como remoção e inclusão).
- Caracteres fora da fonte (ex.: "⁰") são trocados antes de gerar o PDF ("º", "ª").

## Cadastros
- Cliente: nome, CNPJ, WhatsApp e telefone (separados, opcionais), endereço pelo CEP (ViaCEP), formas de pagamento em ordem de preferência (Pix, Dinheiro, Boleto, Transferência, Cartão de débito/crédito, Cheque), observações.
- Equipamento: tipo (no cadastro começa sem escolha: o usuário escolhe), marca, modelo, nº de série ou patrimônio, tensão (127 V e/ou 220 V; as duas = bivolt), fabricação (ano obrigatório se preenchida, mês opcional), observações. Pode mudar de dono mantendo o histórico.
- Ajustes: menu com três botões grandes (Tipos de equipamento, Procedimentos, Perfil da empresa); cada um abre uma tela própria com a seta de voltar.
- Campos obrigatórios vazios ficam com a borda vermelha e "Obrigatório" embaixo, até serem preenchidos (o aviso desce de trás do campo e, ao preencher, sobe de volta); ao salvar sem eles, continua a folha "Falta …".
- Perfil da empresa (Ajustes): dados da empresa (nome, CNPJ, responsável, contatos, endereço), logo, assinatura, dias de alerta.

## Lixeiras (exclusão por marca; nada é apagado)
- Clientes, equipamentos, OS, tipos e procedimentos vão para a lixeira e podem ser restaurados; não há exclusão definitiva.
- Excluir cliente pergunta se leva junto equipamentos e/ou OS; o que foi junto volta com ele. Na lixeira, OS e equipamento que foram com o cliente mostram "Excluída/Excluído junto com o cliente" numa linha própria; cliente excluído sozinho não mostra nada a mais (versão 125).
- Excluir tipo **não** manda os procedimentos dele para a lixeira (a marca antiga `ExcluidoComTipo` é ignorada); equipamentos continuam com o tipo, que some da escolha de equipamento novo. Procedimento com `Ativo: false` (formato antigo) conta como excluído.
- Nome igual a um item da lixeira é recusado com aviso para restaurar.

## Dados e limites (Spark)
- Listas paginadas (20 por vez, rolagem infinita); busca pelo começo de qualquer palavra.
- Resumos (topo da lista de OS, estatísticas do ano em `estatisticas/{ano}`) contados no servidor / somados a cada mudança; sem internet mostram "–".
- Cache offline do Firestore ligado; faixa "Sem internet" e barra de status na cor dela.
