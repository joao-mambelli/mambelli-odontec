# Mambelli Odontec

PWA de gestão de ordens de serviço (OS), equipamentos, clientes e certificados de manutenção para a **MAMBELLI ODONTEC**, empresa de um técnico em manutenção de equipamentos odontológicos (autoclaves, compressores etc.). O usuário principal é o técnico, **pai do João**: pessoa idosa, com dificuldade com tecnologia, usando o app num celular Android (Chrome, app instalado). O João (dono do repositório) conduz a evolução e acompanha o pai no uso.

- App publicado: https://joao-mambelli.github.io/mambelli-odontec/ (GitHub Pages, branch `main`, raiz).
- Repositório **público**: https://github.com/joao-mambelli/mambelli-odontec
- Banco: Firebase, projeto `mambelli-odontec` (plano gratuito Spark: só Authentication + Firestore). **É o banco de produção, com dados reais do pai.** Não há projeto de teste: o teste é feito nos emuladores.

## Arquivos de referência
- `CLAUDE.md` (este): contexto fixo e regras.
- `docs/regras-de-negocio.md`: regras do domínio já decididas com o usuário (OS, validade, garantia, lixeiras, compartilhamentos…). Consultar antes de mudar comportamento.
- `README.md`: arquitetura, coleções do Firestore, estrutura de pastas, como rodar, testar e publicar.
- `segredos/contexto-local.md` (fora do git): referências privadas (links do canvas de design, contas, aparelho de teste).

## Regras de trabalho (pedidas pelo usuário)
- **Qualquer alteração neste CLAUDE.md exige aprovação prévia do usuário.** Claude pode sugerir (mostrando o texto proposto) e só edita depois do "ok" explícito.
- **Executar o máximo possível**: o usuário prefere delegar; Claude faz, testa e apresenta para aprovação.
- **Perguntar sempre que faltar contexto**; não inventar dados nem decisões de negócio.
- Escrita em português (código, comentários, commits e textos do app), norma padrão.
- **Publicar só com o "publique" do usuário.** Implementar, testar e mostrar; commit + push (que publica no GitHub Pages) só depois da ordem explícita. O mesmo para `firebase deploy` (regras e índices).
- **Mudanças grandes de tela: desenhar antes no canvas de design** (artifact do tipo Design, link em `segredos/contexto-local.md`) e implementar só após aprovação. No canvas, a tela mostra só o app como ele é; explicações, comparações e opções vão em **post-its** ao lado, nunca dentro das telas. Cada estado que precise ser mostrado vira uma tela própria.
- **Navegador: usar o Chrome do usuário (Claude in Chrome)**, não o navegador embutido, para olhar o app e o canvas.

## Privacidade e segurança (repositório público)
- **Nenhum dado de cliente no repositório** (nomes, CNPJs, endereços, OS, PDFs gerados), nem em testes, exemplos, commits ou issues. Dados de exemplo só fictícios (ver `ferramentas/semear-emulador.mjs`).
- Nenhum e-mail no repositório: as contas autorizadas ficam em `firestore.rules` **por UID**, com comentário "Pai" / "João".
- Arte dos certificados, logo e assinatura vêm do Firestore, nunca do repositório.
- `js/config.js` (apiKey do Firebase) **não é segredo** (o alerta do GitHub sobre "Google API Key" é esperado).
- Segredos e arquivos locais em `segredos/` (fora do git). Chave de conta de serviço do Firebase em `segredos/firebase-admin.json`: fica guardada (não apagar). Usar no banco real só com autorização a cada vez.
- **Tudo o que for gravado no app publicado (ou em `localhost?producao`) vai para o banco real.** Testar sempre nos emuladores. Ler o banco real só com autorização do usuário, e nunca gravar nele sem pedido explícito.

## Fluxo de uma mudança
1. Entender o pedido; se mexer em regra de negócio, conferir `docs/regras-de-negocio.md` e perguntar o que faltar. Mudança visual relevante → canvas primeiro.
2. Implementar (HTML/CSS/JS puros, módulos ES, sem etapa de build). Regras puras em `js/regras.js` e `js/modelo.js`; gravações em `js/acoes.js` (gravações conjuntas/batch, que funcionam sem internet); leituras em `js/dados.js`.
3. **Subir a versão**: `VERSAO` em `sw.js` (`odontec-vN`) junto com `VERSAO_APP` em `js/ui.js` (N). Arquivo novo em `js/` entra na lista `ARQUIVOS` do `sw.js`.
4. Testes: `npm test` (sobe os emuladores; se já estiverem abertos, as portas ficam ocupadas e é preciso rodar os testes contra os que estão abertos). Teste novo para cada regra nova. Mudou `firestore.rules` → teste em `testes/firestore.test.mjs`.
5. Conferir no Chrome com os emuladores (ver README: `npm run emuladores`, `node ferramentas/semear-emulador.mjs`, `npx http-server . -p 5500 -c-1`; o `python -m http.server` não serve o `.mjs` do pdf.js direito). Usar viewport de celular, olhar o console. Comportamentos do teclado do Android, compartilhar e gestos só se confirmam no celular: dizer isso claramente.
6. Apresentar ao usuário o que mudou e o que não foi testado.
7. Com o "publique": commit (mensagem "Versão N: …"), push para `main`, conferir que o GitHub Pages já serve o `sw.js` com `odontec-vN`.

## Diretrizes de interface (usuário idoso)
- Botões grandes, textos curtos e diretos, confirmação nas ações importantes (folhas que sobem de baixo).
- **Sem avisos de "salvo com sucesso"** (pedido do usuário); o sinal de que algo aconteceu é o "Carregando", exibido por **no mínimo 500 ms** em toda gravação e no puxar para recarregar (`MINIMO_CARREGANDO` em `js/app.js`).
- Campos numéricos (valores, quantidade, CNPJ, telefones, CEP, ano, Nº) usam o **teclado do app** (`js/teclado-valor.js`), não o do celular; campos `type="text"` com `inputmode="none"` (o `type="tel"` faz o Android abrir o teclado dele junto).
- Campos em **caixa alta** (classe `maiusc`) onde o usuário escolheu (nomes, endereço, marca/modelo/nº de série, textos de certificado…).
- Voltar do Android sempre funciona (rotas por hash; folhas e teclado entram no histórico como popup). Com alterações não salvas, voltar pergunta "Descartar alterações?".
- Animações respeitam "reduzir movimento".
- Cores: cabeçalho `#D1EDE9`, destaque `#229c85`; a barra de status do Android (`theme-color`) acompanha o "Carregando" e o modo sem internet.
