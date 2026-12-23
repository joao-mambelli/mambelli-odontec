# Mambelli Odontec

Aplicativo (PWA) para um técnico em manutenção de equipamentos odontológicos (autoclaves, compressores e outros) organizar o trabalho a partir da **ordem de serviço (OS)**: clientes, equipamentos, procedimentos e valores, a via da OS (imagem) e os certificados de manutenção (PDF), validade e garantia, histórico de serviços e estatísticas de faturamento.

Feito como atividade extensionista da disciplina **Projeto de Extensão I** do curso de Análise e Desenvolvimento de Sistemas (Anhanguera), para a MAMBELLI ODONTEC.

## O que o app faz

- **Ordens de serviço**: número automático e sequencial; tipos (retirada, conserto local, manutenção corretiva e preventiva, cortesia, orçamento, garantia, instrução de uso); um ou mais equipamentos do cliente, cada um com seus procedimentos, e procedimentos gerais (deslocamento, visita, pedágio…); quantidade × valor, valor customizado por equipamento e total.
- **Situação e pagamento**: OS aberta, concluída ou reaberta; pagamento a pagar ou pago, com a data de cada um (hoje já preenchida, pode mudar). A mesma OS pode ir ao cliente como orçamento, depois "a pagar" e por fim paga, servindo de recibo.
- **Documentos** gerados no próprio celular: a via da OS em imagem (PNG) e os certificados de manutenção em PDF (com ou sem assinatura). O botão Compartilhar envia o arquivo pelo compartilhar do Android.
- **Histórico de compartilhamentos**: cada envio guarda uma "foto" dos dados impressos. Se algo muda depois, o app avisa e oferece uma nova versão; as versões antigas podem ser abertas de novo.
- **Validade e garantia**: concluir uma OS preventiva ou corretiva renova a validade do equipamento; a lista mostra o que está na validade, vencendo ou vencido.
- **Cadastros**: clientes (endereço pelo CEP, WhatsApp, formas de pagamento), equipamentos (tipo, marca, modelo, nº de série ou patrimônio, tensão, fabricação) e, em Ajustes, tipos de equipamento, catálogo de procedimentos e o perfil da empresa (logo e assinatura).
- **Lixeiras**: excluir nunca apaga; clientes, equipamentos, OS, tipos e procedimentos podem ser restaurados.
- **Estatísticas do ano**: OS concluídas (no mês da conclusão) e valor recebido (a soma do pago do gráfico de valores), gráfico de serviços (concluídas, abertas e sem cobrança) e de valores (pago e não pago), cada OS no mês da conclusão, do pagamento ou da expedição (ver `datasDaOS` em `js/modelo.js`), serviços por tipo e procedimentos mais feitos. Tocar num mês do gráfico abre a janela do mês (lista das OS ou os valores e o que falta receber).
- **Funciona sem internet**: o Firestore guarda uma cópia no aparelho; o que for gravado offline sobe quando a conexão volta.
- **Feito para um usuário idoso no celular**: teclado numérico próprio para valores e telefones, botões grandes, confirmação nas ações importantes e o "Carregando" sempre visível.

## Como funciona

```
Celular (PWA no GitHub Pages)
   ├─ Firebase Authentication: login com a conta Google (uma vez no aparelho)
   ├─ Cloud Firestore: todos os dados, com cópia no aparelho para uso sem internet
   └─ pdfmake / pdf.js: gera e mostra os documentos no próprio celular (nada é guardado em servidor de arquivos)
```

- **Sem backend próprio e sem etapa de construção**: HTML, CSS e JavaScript puros (módulos ES), servidos como estão. As telas mudam pelo endereço (`#/os`, `#/cliente/…`), então o voltar do Android funciona.
- **Plano gratuito do Firebase** (Spark): só Authentication e Firestore. Os documentos não são guardados; logo, assinatura e artes dos certificados ficam em documentos do Firestore (`imagens/{hash}`, uma vez por versão).
- **Instalável**: `manifest.webmanifest` e `sw.js` (o service worker guarda os arquivos do app).
- **Listas paginadas** (20 por vez, com rolagem infinita) e busca pelo começo de qualquer palavra.

## Segurança

- Quem lê e grava é decidido pelas **regras do Firestore** (`firestore.rules`): só as contas autorizadas, identificadas pelo UID (nenhum e-mail no repositório).
- A configuração do app da Web em `js/config.js` (inclusive a `apiKey`) **não é segredo**: ela só identifica o projeto; sem uma conta autorizada não se lê nada.
- As regras também garantem a numeração das OS: uma OS só nasce com o número seguinte ao do contador, gravada junto com ele, e não pode ser apagada.
- **Nenhum dado de cliente fica no repositório**, nem a arte dos certificados: o `js/pdf-certificado.js` é só o preenchedor genérico; o modelo vem do Firestore.
- Chaves de conta de serviço e outros arquivos locais ficam fora do git (`.gitignore`).

## Dados (Cloud Firestore)

| Coleção | Conteúdo |
|---|---|
| `config/perfil`, `config/contador` | Dados da empresa (nome, CNPJ, contato, logo, assinatura, dias de alerta) e o número da última OS |
| `clientes`, `equipamentos` | Cadastros, com campos de busca e as validades calculadas |
| `os/{número}` | A OS com os equipamentos e procedimentos dentro, as datas de conclusão e de pagamento (`ConcluidaEm`, `DataPagamento`) e os campos derivados para as consultas (`mesServ` e `mesValor`: o mês da OS em cada gráfico); `os/{número}/compartilhamentos` guarda as fotos dos envios |
| `tipos`, `procedimentos` | Tipos de equipamento (gera certificado, validade e garantia padrão, texto modelo) e o catálogo de procedimentos |
| `modelos`, `imagens/{hash}` | Modelos dos certificados e as versões das imagens (logo, assinatura, artes) |
| `estatisticas/{ano}` | Resumo do ano, somado a cada OS gravada: `total`, `faturado`, `porCliente`… (concluídas, no ano da conclusão); `qtdOS`, `qtdCliente`, `qtdTipoOS`, `qtdEquip` (quadro "Quantidade de OS": toda OS, no ano da conclusão ou da expedição; versão 110); `concluidasMes`, `concluidasSemCobMes`, `abertasMes`, `abertasSemCobMes`, `pagoMes`, `naoPagoMes` (gráficos; formato da versão 109); `totalPorMes`, `faturadoPorMes`, `porClientePorMes`, `qtdOSPorMes`, `qtdClientePorMes`, `qtdTipoOSPorMes`, `qtdEquipPorMes` (as mesmas somas separadas por mês, para o filtro de meses: chave `5` ou `5\|chave`; versão 119) |

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `index.html`, `css/`, `icones/`, `fontes/` | Página, estilos, ícones do app e a fonte Inter |
| `js/app.js` | Rotas, login e leitura dos dados de cada tela |
| `js/banco.js` | Firebase: login com o Google e Firestore com cópia no aparelho |
| `js/dados.js` | Leituras por tela, listas paginadas, buscas e resumo do topo |
| `js/acoes.js` | Gravações (cliente, equipamento, OS, pagamento, lixeiras, compartilhamentos, Ajustes), cada uma numa gravação conjunta |
| `js/modelo.js` | Validações e campos derivados guardados nos documentos |
| `js/regras.js` | Regras puras: datas, validade, valores, textos e máscaras |
| `js/gerar-pdf.js`, `js/pdf-os.js`, `js/pdf-certificado.js` | Geração da via da OS (montada em PDF e convertida em imagem) e dos certificados (PDF) |
| `js/teclado.js`, `js/teclado-valor.js` | Comportamento do teclado do celular e o teclado numérico do app |
| `js/comparar.js` | O que mudou entre duas versões de um documento compartilhado (aviso da OS e histórico) |
| `js/ui.js`, `js/telas/` | Peças de tela e uma tela (ou grupo de telas) por arquivo |
| `js/config.js` | Configuração pública do Firebase; em `localhost` o app usa os emuladores |
| `js/vendor/` | Firebase (empacotado com esbuild), pdfmake e pdf.js |
| `firestore.rules`, `firestore.indexes.json` | Regras de segurança e índices compostos |
| `testes/` | Testes das regras puras, do modelo, dos PDFs, do teclado e do Firestore (no emulador) |
| `ferramentas/` | Empacotar o Firebase, gerar os índices, semear o emulador, a carga inicial e `atualizar-estatisticas.mjs` (refaz os resumos das estatísticas e os campos derivados das OS a partir das OS; `--emulador` ou a pasta de segredos, e `--gravar`) |
| `backend/` | Versão antiga (Google Apps Script + Google Sheets), substituída pelo Firebase na versão 94; mantida só como histórico |

## Rodar no computador

Precisa de Node 20 ou mais novo e de Java (para os emuladores do Firebase).

```
npm install
npm run emuladores                      # Firestore e Authentication locais (projeto demo-mambelli)
node ferramentas/semear-emulador.mjs    # em outro terminal: dados de exemplo e a conta de teste
npx http-server . -p 5500 -c-1          # em outro terminal
```

Abra `http://localhost:5500/` e entre com a conta de teste do emulador. Em `localhost` o app usa sempre os emuladores; para usar o projeto de verdade no computador, acrescente `?producao` ao endereço.

## Testes

```
npm test           # sobe os emuladores e roda todos os testes
npm run test:puros # sem emulador
```

## Publicar

- O site é publicado pelo **GitHub Pages** a partir da branch `main` (raiz).
- A cada versão, mudar `VERSAO` em `sw.js` junto com `VERSAO_APP` em `js/ui.js`, para os celulares baixarem os arquivos novos.
- Regras e índices do Firestore: `npx firebase deploy --only firestore:rules` e `npx firebase deploy --only firestore:indexes` (os índices são gerados por `npm run indices`).
- Atualizar o pacote do Firebase só quando a versão do SDK mudar: `npm run vendor`.

## Créditos

- Fonte [Inter](https://github.com/rsms/inter) (SIL Open Font License 1.1, ver `fontes/LICENCA-Inter-OFL.txt`).
- [pdfmake](http://pdfmake.org/) (MIT), [pdf.js](https://mozilla.github.io/pdf.js/) (Apache-2.0) e o SDK do [Firebase](https://firebase.google.com/) (Apache-2.0), em `js/vendor/`.
- CEP pelo [ViaCEP](https://viacep.com.br/).
