/**
 * Service worker: guarda os arquivos do app para abrir rápido e funcionar sem internet.
 * Estratégia "rede primeiro": com internet, sempre pega a versão nova; sem internet, usa a guardada.
 * O GitHub Pages manda guardar os arquivos por 10 min (max-age=600). Por isso os pedidos ignoram
 * o cache HTTP do navegador (cache: 'no-cache' revalida com o servidor): senão, logo depois de
 * publicar, o celular podia montar a versão nova com arquivos antigos.
 * Os pedidos ao Firebase (Firestore e login, em outros endereços) e ao ViaCEP nunca passam por aqui: o Firestore
 * guarda a própria cópia dos dados no aparelho. O gerador de PDF (js/vendor/pdfmake*.js), o pdf.js (js/vendor/pdfjs:
 * imagem da OS e visualizador) e as fontes não entram na lista: são guardados na primeira vez em que a via da OS é gerada.
 */
const VERSAO = 'odontec-v131'; // mudar junto com VERSAO_APP em js/ui.js
const ARQUIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './fontes/inter.woff2',
  './icones/icone-192.png',
  './icones/icone-512.png',
  './js/app.js',
  './js/acoes.js',
  './js/banco.js',
  './js/comparar.js',
  './js/config.js',
  './js/dados.js',
  './js/modelo.js',
  './js/gerar-pdf.js',
  './js/pdf-certificado.js',
  './js/pdf-os.js',
  './js/regras.js',
  './js/teclado.js',
  './js/teclado-valor.js',
  './js/ui.js',
  './js/vendor/firebase.js',
  './js/telas/ajustes.js',
  './js/telas/arquivos.js',
  './js/telas/cliente.js',
  './js/telas/clientes.js',
  './js/telas/comum.js',
  './js/telas/entrar.js',
  './js/telas/equipamento.js',
  './js/telas/estatisticas.js',
  './js/telas/form-cliente.js',
  './js/telas/form-equipamento.js',
  './js/telas/modificacoes.js',
  './js/telas/os-detalhe.js',
  './js/telas/os-form.js',
  './js/telas/os-lista.js',
  './js/telas/pagamento.js',
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(VERSAO).then((cache) => cache.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith('odontec-') && n !== VERSAO).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET' || new URL(pedido.url).origin !== self.location.origin) return;
  evento.respondWith(
    // Pedido de navegação não aceita opções novas: refaz pelo endereço.
    fetch(pedido.mode === 'navigate' ? pedido.url : pedido, { cache: 'no-cache' })
      .then((resposta) => {
        if (resposta.ok) {
          const copia = resposta.clone();
          caches.open(VERSAO).then((cache) => cache.put(pedido, copia));
        }
        return resposta;
      })
      .catch(() => caches.match(pedido, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))),
  );
});
