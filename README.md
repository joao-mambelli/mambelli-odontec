# Mambelli Odontec

Aplicativo (PWA) para um técnico em manutenção de equipamentos odontológicos (autoclaves, compressores e outros) gerenciar clientes, equipamentos e manutenções, gerar os certificados de manutenção em PDF e ver estatísticas.

Feito como atividade extensionista da disciplina **Projeto de Extensão I** do curso de Análise e Desenvolvimento de Sistemas (Anhanguera).

## Como funciona

```
Celular (PWA, GitHub Pages)  ──POST {chave, acao, ...}──▶  Google Apps Script (app da Web)
                                                             ├─ Google Sheets: clientes, equipamentos, manutenções, config
                                                             └─ Google Drive: modelos dos certificados (privados) e PDFs
```

- **Frontend** (`index.html`, `css/`, `js/`): HTML, CSS e JavaScript puros, sem etapa de construção. As bibliotecas são o [pdfmake](http://pdfmake.org/) (MIT), carregado só quando um PDF é gerado, e o [pdf.js](https://mozilla.github.io/pdf.js/) (Apache-2.0), carregado só quando um PDF é aberto no visualizador do app; as duas ficam copiadas em `js/vendor/`. As telas mudam pelo endereço (`#/equipamentos`, `#/cliente/C0001`…), então o botão voltar do Android funciona.
- **Backend** (`backend/`): Google Apps Script ligado à planilha. Ações: `carregar`, `salvarCliente`, `excluirCliente`, `restaurarCliente`, `salvarEquipamento`, `excluirEquipamento`, `restaurarEquipamento`, `registrarManutencao`, `excluirManutencao`, `restaurarManutencao`, `gerarPdf`.
- **Instalável**: `manifest.webmanifest` e `sw.js` (o service worker guarda os arquivos do app; sem internet, o app mostra os últimos dados só para consulta).

## Segurança

- O backend só responde a quem envia a **chave de acesso**. A chave fica nas Propriedades do Script e é digitada uma vez no celular, que a guarda. **Ela nunca vai para este repositório.**
- Trocar a chave no backend bloqueia os aparelhos antigos: eles voltam para a tela de chave.
- Nenhum dado de cliente fica no repositório: os dados ficam na planilha do Google.
- `backend/Configurar.js` (IDs da pasta de PDFs e dos modelos) e `backend/.clasp.json` ficam fora do git.
- A OS em PDF e os certificados são montados no aparelho com o pdfmake. A arte e as posições do certificado ficam num modelo (JSON + imagem de fundo) no Drive, entregue pelo backend só com a chave: o repositório tem apenas o preenchedor genérico.

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `js/app.js` | Rotas, primeiro acesso e carga dos dados |
| `js/api.js` | Pedidos ao backend e chave guardada no aparelho |
| `js/dados.js` | Dados em memória, cópia para uso sem internet e consultas |
| `js/regras.js` | Regras puras: datas, validade, status, textos e estatísticas |
| `js/ui.js` | Peças de tela: ícones, cabeçalhos, folhas de confirmação, camada de carregamento |
| `js/pdf-os.js` | Layout da OS em PDF (pdfmake): página única com largura de celular e altura automática |
| `js/pdf-certificado.js` | Preenchedor genérico de certificados: o modelo (arte e posições) não fica aqui, vem do backend |
| `js/gerar-pdf.js` | Gera a via da OS e os certificados no aparelho (dados atuais, logo e assinatura do Perfil), manda em base64 ao backend com a impressão dos dados usados e diz se um PDF ficou desatualizado |
| `js/vendor/` | pdfmake (MIT) e a fonte padrão Helvetica dele; pdf.js (Apache-2.0) com as fontes Liberation Sans, para o visualizador |
| `fontes/` | Inter (OFL): `inter.woff2` para as telas e os `.woff` 400/600/700 para o PDF |
| `js/telas/` | Uma tela (ou par de telas) por arquivo |
| `js/config.js` | Endereço do backend (não é segredo) |
| `testes/` | Testes das regras (`npm test`, Node 20 ou mais novo) |
| `backend/` | Código do Apps Script (`clasp push`) e testes do backend |

## Regras principais

- **Status do equipamento**, pela manutenção mais recente não excluída: *Vencida*, *Vencendo* (dentro dos dias de alerta da aba Config), *Na validade*, *Sem validade* ou *Sem manutenção*.
- **Validade** = mês da manutenção + N meses; vale até o último dia desse mês e aparece só como MM/AAAA.
- Manutenções importadas da planilha antiga (Origem = Importado) aparecem só com mês e ano.
- **OS** automática: `UltimaOS + 1`, controlada pelo backend.
- Exclusões são lógicas (lixeiras com Restaurar). Ao excluir um cliente, dá para excluir junto os equipamentos e/ou as manutenções; o que foi junto volta quando o cliente é restaurado.
- CEP preenche o endereço pelo [ViaCEP](https://viacep.com.br/).

## Rodar no computador

```
python -m http.server 5173 --bind 127.0.0.1
```

Abra `http://127.0.0.1:5173/` e digite a chave de acesso.

## Testes

```
npm test
```

Testes do backend (pedem a URL do app da Web e um arquivo com a chave, fora do repositório):

```
node backend/testes/testar.mjs <url> <arquivo-da-chave>
```

## Créditos

Fonte [Inter](https://github.com/rsms/inter) (SIL Open Font License 1.1, ver `fontes/LICENCA-Inter-OFL.txt`).
