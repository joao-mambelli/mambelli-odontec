/**
 * Peças de tela reutilizadas: escape de HTML, ícones, cabeçalhos, barra inferior,
 * botões de escolha, folhas de confirmação e a camada de carregamento.
 */
import { corSobreposta } from './regras.js';

/** Versão do app mostrada em Ajustes › Perfil. Mudar junto com VERSAO no sw.js. */
export const VERSAO_APP = 129;

/** Escapa texto vindo da planilha antes de pôr no HTML. */
export function esc(valor) {
  return String(valor === undefined || valor === null ? '' : valor)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const svg = (d, { tam = 22, traco = 2, cor = 'currentColor', extra = '' } = {}) =>
  `<svg width="${tam}" height="${tam}" viewBox="0 0 24 24" fill="none" stroke="${cor}" stroke-width="${traco}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;

export const icone = {
  metade: () => '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#FFFFFF" stroke-width="2.6"/><path d="M12 3a9 9 0 0 1 0 18z" fill="#FFFFFF"/></svg>',
  voltar: () => svg('<path d="M15 5l-7 7 7 7"/>', { traco: 2.2 }),
  mais: (tam = 22) => svg('<path d="M12 5v14M5 12h14"/>', { tam, traco: 2.2 }),
  filtro: () => svg('<path d="M4 6h16M7 12h10M10 18h4"/>', { tam: 20 }),
  busca: () => svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', { tam: 18, cor: '#56605B' }),
  lixeira: (tam = 16) => svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>', { tam }),
  cadeado: () => svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', { tam: 16, cor: '#56605B' }),
  pdf: () => svg('<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/>', { tam: 16 }),
  lapis: () => svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', { tam: 16, cor: '#56605B' }),
  renovar: () => svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/>', { tam: 20, traco: 2.2 }),
  x: () => svg('<path d="M6 6l12 12M18 6L6 18"/>', { tam: 16, traco: 2.2, cor: '#56605B' }),
  seta: (tam = 18, cor = '#56605B') => svg('<path d="M9 5l7 7-7 7"/>', { tam, cor }),
  setaPequena: () => svg('<path d="M9 5l7 7-7 7"/>', { tam: 14, traco: 2.2 }),
  ok: (cor = '#0F5F5F') => svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>', { tam: 26, cor }),
  alerta: (cor) => svg('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>', { tam: 26, cor }),
  relogio: () => svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', { tam: 26, cor: '#56605B' }),
  feito: () => svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', { tam: 36, traco: 2.2, cor: '#0F5F5F' }),
  whatsapp: () => svg('<path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.8L4 20z"/><path d="M9.2 9.3c.3 1.6 1.9 3.3 3.6 3.9l1-1 1.6.7-.3 1.4c-2.9.1-6-3-5.9-5.9l1.4-.3.7 1.6-1 1"/>', { tam: 18, cor: '#1E8E4E' }),
  telefone: () => svg('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>', { tam: 18, cor: '#0F5F5F' }),
  mapa: () => svg('<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>', { tam: 18, cor: '#0F5F5F' }),
  externo: () => svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', { tam: 14, traco: 2.2 }),
  cartao: () => svg('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18"/>', { tam: 18, cor: '#56605B' }),
  marcado: () => svg('<path d="M5 12l5 5 9-10"/>', { tam: 14, traco: 3, cor: '#FFFFFF' }),
  // Ícones brancos dos quadros de situação e pagamento da OS.
  emAndamento: () => svg('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/>', { tam: 18, traco: 2.6, cor: '#FFFFFF' }),
  exclamacao: () => svg('<path d="M12 6v8M12 18.5v.01"/>', { tam: 18, traco: 3, cor: '#FFFFFF' }),
  engrenagem: () => svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', { tam: 20, cor: '#16201C' }),
  compartilhar: () => svg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>', { tam: 16 }),
  documento: () => svg('<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>', { tam: 20, cor: '#0F5F5F' }),
  chave: () => svg('<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M16 7l3 3"/>', { tam: 36, traco: 2, cor: '#0F5F5F' }),
  aba: {
    equipamentos: () => svg('<path d="M4 6h16M4 12h16M4 18h10"/>'),
    os: () => svg('<path d="M9 3h6v3H9z"/><path d="M9 4.5H6V21h12V4.5h-3"/><path d="M9 11h6M9 15h4"/>'),
    // Três pessoas: uma na frente, duas atrás.
    clientes: () => svg('<circle cx="12" cy="8" r="3"/><path d="M6.5 20v-.5a5.5 5.5 0 0 1 11 0v.5"/><circle cx="5" cy="9.5" r="2.2"/><path d="M1.5 18.5v-.3A3.6 3.6 0 0 1 6 14.7"/><circle cx="19" cy="9.5" r="2.2"/><path d="M22.5 18.5v-.3A3.6 3.6 0 0 0 18 14.7"/>'),
    estatisticas: () => svg('<path d="M5 20V11M12 20V5M19 20v-6"/>'),
    ajustes: () => icone.engrenagem().replace('width="20" height="20"', 'width="22" height="22"').replace('stroke="#16201C"', 'stroke="currentColor"'),
  },
};

// ---------- Cabeçalhos e barra inferior ----------

/** Cabeçalho das telas internas: voltar + título, e um conteúdo opcional à direita. */
export function cabecalho(titulo, { subtitulo = '', direita = '', voltar = 'Voltar', tituloH1 = false } = {}) {
  const tag = tituloH1 ? 'h1' : 'span';
  const textoTitulo = subtitulo
    ? `<div class="cab-titulos"><h1 class="cab-titulo">${esc(titulo)}</h1><span class="cab-sub">${esc(subtitulo)}</span></div>`
    : `<${tag} class="cab-titulo">${esc(titulo)}</${tag}>`;
  // Título no centro da tela: voltar à esquerda, título no meio e, à direita, a ação (ex.: Editar) ou um vazio
  // do mesmo tamanho, para o título não sair do centro.
  return `<header class="cab">
    <div class="cab-esq"><button type="button" class="btn-voltar" data-voltar aria-label="${esc(voltar)}">${icone.voltar()}</button></div>
    ${textoTitulo}
    <div class="cab-dir">${direita}</div>
  </header>`;
}

export function barraInferior(ativa) {
  const item = (id, rota, rotulo) => `<a href="#/${rota}" class="aba${ativa === id ? ' aba-ativa' : ''}"${ativa === id ? ' aria-current="page"' : ''}>${icone.aba[id]()}${rotulo}</a>`;
  const indice = ['os', 'clientes', 'estatisticas', 'ajustes'].indexOf(ativa);
  // Quadro de destaque atrás da aba atual; anda de uma aba para outra junto com a troca de tela.
  return `<nav class="barra" aria-label="Navegação" data-aba="${indice}" style="--aba:${indice}">
    <span class="barra-marca" aria-hidden="true"></span>
    ${item('os', 'os', 'Ordens de Serviço')}
    ${item('clientes', 'clientes', 'Clientes')}
    ${item('estatisticas', 'estatisticas', 'Estatísticas')}
    ${item('ajustes', 'ajustes', 'Ajustes')}
  </nav>`;
}

/** Botão de escolha (chip). sel: selecionado. */
export function chip(rotulo, sel, atributos = '', classe = 'chip') {
  return `<button type="button" class="${classe}${sel ? ' sel' : ''}" aria-pressed="${sel}" ${atributos}>${esc(rotulo)}</button>`;
}

/** Avisos de confirmação ("Alterações salvas." etc.) não aparecem mais no meio da tela (pedido do usuário). */
export function aviso() {
  return '';
}

// ---------- Aviso que passa de uma tela para a próxima ----------

let avisoPendente = '';
export function avisarNaProxima(texto) {
  avisoPendente = texto;
}
export function pegarAviso() {
  const t = avisoPendente;
  avisoPendente = '';
  return t;
}

// ---------- Camada de carregamento ----------

/**
 * Símbolo do carregando: o dente da Mambelli Odontec com a engrenagem girando (classe "eng"), envolvidos
 * por um contorno branco (sem bolha): fechado entre as raízes e redondo em volta da engrenagem.
 * Gerado por ferramentas/gerar_icones.py (pasta do trabalho), com o mesmo desenho do logo e dos ícones.
 */
export const ICONE_CARREGANDO = '<svg class="carregando-icone" viewBox="13 10 236 222" aria-hidden="true"><path fill="#FFFFFF" stroke="#FFFFFF" stroke-width="30" stroke-linejoin="round" d="M84,66 C84,42 102,28 124,28 C142,28 150,39 160,39 C170,39 180,32 198,33 C216,35 230,48 230,72 C230,90 222,97 212,112 C205,123 193,160 193,182 C193,196 180,207 170,213 Q167,214 167,208 L168,165 C168,151 161,145 152,145 C143,145 136,151 136,165 L136,208 Q136,214 133,213 C125,208 115,198 111,182 C108,166 106,150 102,130 C96,110 84,90 84,66Z"/><path fill="#FFFFFF" d="M96,150 L96,184 C98,210 116,228 140,228 L163,228 C188,228 207,207 208,182 L208,150Z"/><circle cx="84" cy="110" r="63" fill="#FFFFFF"/><path fill="#229c85" d="M84,66 C84,42 102,28 124,28 C142,28 150,39 160,39 C170,39 180,32 198,33 C216,35 230,48 230,72 C230,90 222,97 212,112 C205,123 193,160 193,182 C193,196 180,207 170,213 Q167,214 167,208 L168,165 C168,151 161,145 152,145 C143,145 136,151 136,165 L136,208 Q136,214 133,213 C125,208 115,198 111,182 C108,166 106,150 102,130 C96,110 84,90 84,66Z"/><g class="eng"><path fill="#229c85" stroke="#FFFFFF" stroke-width="19" stroke-linejoin="round" paint-order="stroke" d="M137.0,110.0L137.0,111.4L136.9,112.8L136.6,114.1L136.2,115.5L135.5,116.8L134.0,117.9L131.6,118.8L128.6,119.5L126.2,120.1L124.6,120.9L123.8,121.8L123.2,122.7L122.7,123.7L122.3,124.7L121.9,125.7L121.5,126.7L121.1,127.7L120.7,128.7L120.4,129.8L120.4,131.0L121.0,132.7L122.3,134.8L123.9,137.4L125.0,139.8L125.2,141.6L124.8,143.1L124.2,144.3L123.3,145.4L122.4,146.5L121.5,147.5L120.5,148.4L119.4,149.3L118.3,150.2L117.1,150.8L115.6,151.2L113.8,151.0L111.4,149.9L108.8,148.3L106.7,147.0L105.0,146.4L103.8,146.4L102.7,146.7L101.7,147.1L100.7,147.5L99.7,147.9L98.7,148.3L97.7,148.7L96.7,149.2L95.8,149.8L94.9,150.6L94.1,152.2L93.5,154.6L92.8,157.6L91.9,160.0L90.8,161.5L89.5,162.2L88.1,162.6L86.8,162.9L85.4,163.0L84.0,163.0L82.6,163.0L81.2,162.9L79.9,162.6L78.5,162.2L77.2,161.5L76.1,160.0L75.2,157.6L74.5,154.6L73.9,152.2L73.1,150.6L72.2,149.8L71.3,149.2L70.3,148.7L69.3,148.3L68.3,147.9L67.3,147.5L66.3,147.1L65.3,146.7L64.2,146.4L63.0,146.4L61.3,147.0L59.2,148.3L56.6,149.9L54.2,151.0L52.4,151.2L50.9,150.8L49.7,150.2L48.6,149.3L47.5,148.4L46.5,147.5L45.6,146.5L44.7,145.4L43.8,144.3L43.2,143.1L42.8,141.6L43.0,139.8L44.1,137.4L45.7,134.8L47.0,132.7L47.6,131.0L47.6,129.8L47.3,128.7L46.9,127.7L46.5,126.7L46.1,125.7L45.7,124.7L45.3,123.7L44.8,122.7L44.2,121.8L43.4,120.9L41.8,120.1L39.4,119.5L36.4,118.8L34.0,117.9L32.5,116.8L31.8,115.5L31.4,114.1L31.1,112.8L31.0,111.4L31.0,110.0L31.0,108.6L31.1,107.2L31.4,105.9L31.8,104.5L32.5,103.2L34.0,102.1L36.4,101.2L39.4,100.5L41.8,99.9L43.4,99.1L44.2,98.2L44.8,97.3L45.3,96.3L45.7,95.3L46.1,94.3L46.5,93.3L46.9,92.3L47.3,91.3L47.6,90.2L47.6,89.0L47.0,87.3L45.7,85.2L44.1,82.6L43.0,80.2L42.8,78.4L43.2,76.9L43.8,75.7L44.7,74.6L45.6,73.5L46.5,72.5L47.5,71.6L48.6,70.7L49.7,69.8L50.9,69.2L52.4,68.8L54.2,69.0L56.6,70.1L59.2,71.7L61.3,73.0L63.0,73.6L64.2,73.6L65.3,73.3L66.3,72.9L67.3,72.5L68.3,72.1L69.3,71.7L70.3,71.3L71.3,70.8L72.2,70.2L73.1,69.4L73.9,67.8L74.5,65.4L75.2,62.4L76.1,60.0L77.2,58.5L78.5,57.8L79.9,57.4L81.2,57.1L82.6,57.0L84.0,57.0L85.4,57.0L86.8,57.1L88.1,57.4L89.5,57.8L90.8,58.5L91.9,60.0L92.8,62.4L93.5,65.4L94.1,67.8L94.9,69.4L95.8,70.2L96.7,70.8L97.7,71.3L98.7,71.7L99.7,72.1L100.7,72.5L101.7,72.9L102.7,73.3L103.8,73.6L105.0,73.6L106.7,73.0L108.8,71.7L111.4,70.1L113.8,69.0L115.6,68.8L117.1,69.2L118.3,69.8L119.4,70.7L120.5,71.6L121.5,72.5L122.4,73.5L123.3,74.6L124.2,75.7L124.8,76.9L125.2,78.4L125.0,80.2L123.9,82.6L122.3,85.2L121.0,87.3L120.4,89.0L120.4,90.2L120.7,91.3L121.1,92.3L121.5,93.3L121.9,94.3L122.3,95.3L122.7,96.3L123.2,97.3L123.8,98.2L124.6,99.1L126.2,99.9L128.6,100.5L131.6,101.2L134.0,102.1L135.5,103.2L136.2,104.5L136.6,105.9L136.9,107.2L137.0,108.6Z"/><circle cx="84" cy="110" r="18" fill="#FFFFFF"/></g></svg>';

let carregando = null;
let soltarCarregando = null;
let vigia = null;

/**
 * CloseWatcher (Chrome do Android): enquanto o carregando está na tela, o gesto/botão de voltar vira um
 * pedido de "fechar" que o app ignora, em vez de voltar no histórico. Assim o Chrome não tem troca de página
 * para animar. Se o Chrome fechar o vigia mesmo assim (sem toque recente na tela), outro é criado na hora;
 * o cancelamento pela Navigation API e a trava do popstate continuam como reserva.
 * Devolve true quando o vigia está ativo.
 */
function vigiarVoltar() {
  if (typeof window.CloseWatcher !== 'function') return false;
  if (vigia) return true;
  try {
    vigia = new window.CloseWatcher();
    vigia.addEventListener('cancel', (e) => { if (carregando && carregando.isConnected) e.preventDefault(); });
    vigia.addEventListener('close', () => {
      vigia = null;
      if (carregando && carregando.isConnected) vigiarVoltar();
    });
  } catch (e) {
    vigia = null;
  }
  return !!vigia;
}

function pararDeVigiar() {
  const v = vigia;
  vigia = null;
  if (v) v.destroy();
}

// ---------- Barra de status do Android (theme-color) ----------
// A barra de notificações usa a cor do theme-color, que acompanha o que está no topo da tela:
// - o cabeçalho (#D1EDE9); sem internet, a faixa de aviso (#FDF1E0);
// - nas telas sem cabeçalho (entrar, falha ao carregar), o fundo da tela (#F4F5F3);
// - no visualizador de documentos, o cabeçalho branco dele.
// Cada fundo escuro aberto por cima (filtros, folhas e janelas, puxar para recarregar, "Carregando")
// escurece a barra na mesma medida que escurece a tela. A cor é recalculada sempre que um desses
// elementos entra, sai ou abre/fecha (vigia abaixo), então qualquer folha nova já escurece a barra.
const COR_CABECALHO = '#D1EDE9';
const COR_SEM_INTERNET = '#FDF1E0';
const COR_FUNDO_TELA = '#F4F5F3'; // --fundo
const COR_VISUALIZADOR = '#FFFFFF'; // .vis-cab
const COR_ESCURO = '#16201C'; // rgb(22, 32, 28), a dos fundos escuros do CSS
// Opacidade de cada fundo escuro (a mesma do CSS), na ordem em que se empilham (z-index).
const OPACIDADE_FILTROS = 0.35; // .filtros-fundo.aberto
const OPACIDADE_FOLHA = 0.45; // .folha-fundo.aberta (folhas e a janela das estatísticas)
const OPACIDADE_CARREGANDO = 0.55; // --fundo-carregando (puxar para recarregar e "Carregando")
let corBarraAtual = '';
let semInternet = false;
let fracaoPuxar = 0;

/** Com a faixa de sem internet na tela, a barra de notificações acompanha a cor dela. */
export function definirBarraSemInternet(sem) {
  semInternet = !!sem;
  atualizarBarraStatus();
}

/** Puxar para recarregar: fracao de 0 (cor normal) a 1 (igual ao fundo do "Carregando"). */
export function escurecerBarraStatus(fracao) {
  fracaoPuxar = Math.max(0, Math.min(1, Number(fracao) || 0));
  atualizarBarraStatus();
}

/** Calcula a cor da barra a partir do que está aberto na tela e aplica no theme-color. */
export function atualizarBarraStatus() {
  if (typeof document === 'undefined') return;
  const telaAtual = document.querySelector('#tela > .tela:not(.tela-saindo)');
  let base = semInternet ? COR_SEM_INTERNET
    : telaAtual && telaAtual.classList.contains('tela-centro') ? COR_FUNDO_TELA : COR_CABECALHO;
  let camadas = [];
  if (document.querySelector('.filtros-fundo.aberto')) camadas.push([COR_ESCURO, OPACIDADE_FILTROS]);
  // O visualizador cobre a tela inteira (inclusive a faixa e os filtros): a barra fica com o cabeçalho dele.
  if (document.querySelector('.visualizador')) { base = COR_VISUALIZADOR; camadas = []; }
  document.querySelectorAll('.folha-fundo.aberta').forEach(() => camadas.push([COR_ESCURO, OPACIDADE_FOLHA]));
  if (carregando && carregando.isConnected) camadas.push([COR_ESCURO, OPACIDADE_CARREGANDO]);
  else if (fracaoPuxar) camadas.push([COR_ESCURO, OPACIDADE_CARREGANDO * fracaoPuxar]);
  const cor = corSobreposta(base, camadas);
  if (cor === corBarraAtual) return;
  corBarraAtual = cor;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', cor);
}

// Vigia: folhas, filtros, janelas e o visualizador entram em #app; as telas, em #tela; o "Carregando", no body.
// A classe de abrir/fechar (aberta, aberto, tela-saindo) muda nesses próprios elementos.
if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
  const vigiaBarra = new MutationObserver(atualizarBarraStatus);
  const iniciarVigiaBarra = () => {
    const app = document.getElementById('app'); // #tela fica dentro dele
    if (app) vigiaBarra.observe(app, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    vigiaBarra.observe(document.body, { childList: true });
    atualizarBarraStatus();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarVigiaBarra);
  else iniciarVigiaBarra();
}

export function mostrarCarregando() {
  if (!carregando) {
    carregando = document.createElement('div');
    carregando.className = 'carregando';
    carregando.setAttribute('role', 'alertdialog');
    carregando.setAttribute('aria-modal', 'true');
    carregando.setAttribute('aria-busy', 'true');
    carregando.setAttribute('aria-label', 'Carregando');
    // Só o dente com a engrenagem girando (e o contorno branco) no centro da tela, sem texto. A camada é transparente,
    // mas cobre a tela: nada fica clicável.
    carregando.innerHTML = `<div class="carregando-bolha">${ICONE_CARREGANDO}</div>`;
    // Bloqueia toques e teclas enquanto espera.
    ['click', 'keydown', 'touchstart'].forEach((ev) => carregando.addEventListener(ev, (e) => e.stopPropagation()));
  }
  if (!carregando.isConnected) {
    document.body.appendChild(carregando);
    atualizarBarraStatus();
    // Com o CloseWatcher (Chrome do Android), o voltar nem chega ao histórico. Só onde ele não existe o
    // carregando ganha uma entrada própria no histórico, na mesma tela (como um popup), para o gesto de voltar
    // mostrar esta mesma tela. Com o CloseWatcher essa entrada sobrava depois do carregando e pedia
    // dois "voltar" para sair da tela (v80).
    if (!vigiarVoltar()) soltarCarregando = registrarPopup(() => esconderCarregando());
  }
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

/**
 * Com o "carregando" na tela, cancela o "voltar" antes de ele acontecer (Navigation API). Assim o Chrome
 * não chega a trocar de página na animação do gesto de voltar (da esquerda para a direita). Onde a API não
 * existe ou a volta não pode ser cancelada, vale a trava do popstate (tratarVoltaPopup).
 * Só a volta do usuário (gesto/botão, userInitiated) é cancelada. As voltas do próprio app (history.back
 * ao fechar uma folha logo antes do carregando, por exemplo "Excluir equipamento") precisam acontecer:
 * cancelá-las deixava o app esperando por elas para sempre, e o voltar (seta e Android) parava de funcionar.
 */
if (window.navigation && typeof window.navigation.addEventListener === 'function') {
  window.navigation.addEventListener('navigate', (e) => {
    if (e.navigationType !== 'traverse' || !e.cancelable || !e.userInitiated) return;
    if (carregando && carregando.isConnected) e.preventDefault();
  });
}

export function esconderCarregando() {
  if (carregando && carregando.isConnected) carregando.remove();
  escurecerBarraStatus(0);
  pararDeVigiar();
  const s = soltarCarregando;
  soltarCarregando = null;
  if (s) s();
}

// ---------- Popups e o "voltar" do Android ----------
// Cada popup aberto (folha, filtros) ganha uma entrada no histórico, no mesmo endereço da tela.
// Assim o "voltar" do Android fecha o popup em vez de sair da tela. Quando o popup fecha por
// conta própria (botão, toque fora), a entrada extra é desfeita com history.back().

const popups = [];
let voltasPendentes = 0; // voltas (e avanços) do próprio app ainda sem o popstate
let aoTerminarVolta = []; // o que fazer quando cada uma delas terminar (na ordem)
let desfazendoVolta = false;
let depoisDasVoltas = [];

// ---------- Entradas novas no histórico só com toque ----------
// O Chrome marca como "pular no voltar" as entradas de um documento que criou outra entrada (pushState) sem
// um toque ou tecla do usuário desde a última entrada criada. Como o app é um documento só, todas as telas
// ficam marcadas e o "voltar" do Android fecha o app (voltar de "Adicionar equipamento na OS", o "voltar" na
// pergunta "Descartar alterações?", trocar de aba arrastando). Por isso, sem toque desde a última entrada
// nova, o app não cria entrada: avança para a entrada que já está à frente (a que acabou de sair com o
// voltar) e a reescreve. Arrastar não conta como toque (nem o gesto de voltar do Android, que chega à página
// como um arraste a partir da borda; v112).

let ativacao = false;
let inicioToque = null;
const ARRASTE = 16; // px: acima disso o toque virou arraste, que o Chrome não conta
window.addEventListener('pointerdown', (e) => {
  if (e.isTrusted) inicioToque = { x: e.clientX, y: e.clientY };
}, true);
window.addEventListener('pointerup', (e) => {
  if (!e.isTrusted || !inicioToque) return;
  if (Math.hypot(e.clientX - inicioToque.x, e.clientY - inicioToque.y) < ARRASTE) ativacao = true;
  inicioToque = null;
}, true);
window.addEventListener('pointercancel', () => { inicioToque = null; }, true);
window.addEventListener('click', (e) => { if (e.isTrusted) ativacao = true; }, true);
window.addEventListener('keydown', (e) => {
  if (e.isTrusted && !['Escape', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) ativacao = true;
}, true);

/** Houve toque ou tecla desde a última entrada criada? (só então o app pode criar outra) */
export function temAtivacao() {
  return ativacao;
}

/** Chamado depois de cada pushState: o toque que permitia a entrada nova foi usado. */
export function entradaCriada() {
  ativacao = false;
}

/** Há uma entrada deste mesmo documento logo à frente no histórico? (Navigation API) */
export function frenteReaproveitavel() {
  const n = window.navigation;
  if (!n || !n.currentEntry || !n.canGoForward || typeof n.entries !== 'function') return false;
  const prox = n.entries()[n.currentEntry.index + 1];
  return !!(prox && prox.sameDocument);
}

/**
 * Avança para a entrada da frente e a troca por (estado, url), sem criar entrada nova. depois: roda quando
 * terminar. Só chamar com frenteReaproveitavel().
 */
export function avancarReaproveitando(estado, url, depois = null) {
  voltasPendentes += 1;
  aoTerminarVolta.push(() => {
    const titulo = document.title;
    history.replaceState(estado, '', url);
    // A entrada reaproveitada guarda o título da outra tela: reaplica o desta.
    document.title = titulo + ' ';
    document.title = titulo;
    if (depois) depois();
  });
  history.forward();
}

/**
 * Põe uma entrada de popup (estado, url) logo depois da atual. Com toque, pushState; sem toque, reaproveita a
 * entrada da frente. Sem toque e sem entrada à frente, não põe nada (devolve false): o popup fica sem entrada.
 */
function empilharEntrada(estado, url) {
  if (ativacao) {
    history.pushState(estado, '', url);
    entradaCriada();
    return true;
  }
  if (!frenteReaproveitavel()) return false;
  avancarReaproveitando(estado, url);
  return true;
}

// O avanço para reaproveitar uma entrada de outra tela dispara um hashchange que já não vale (o endereço
// voltou ao da tela atual com o replaceState): ele não chega às folhas, que fechariam com ele.
window.addEventListener('hashchange', (e) => {
  if (e.newURL !== location.href) e.stopImmediatePropagation();
}, true);

/** Um CloseWatcher novo, ou null onde ele não existe (aí o popup usa uma entrada no histórico). */
function criarVigia() {
  if (typeof window.CloseWatcher !== 'function') return null;
  try {
    return new window.CloseWatcher();
  } catch (e) {
    return null;
  }
}

/**
 * Registra um popup aberto. fechar: fecha o popup. Devolve soltar(), para chamar ao fechar.
 * aoVoltar (opcional): chamado no lugar de fechar quando o popup sai pelo "voltar" do Android.
 */
export function registrarPopup(fechar, aoVoltar = null) {
  const reg = { fechar, aoVoltar, empurrado: false, solto: false };
  popups.push(reg);
  // Com o CloseWatcher (Chrome), o popup não ganha entrada no histórico: o gesto/botão "voltar" vira um pedido
  // de "fechar" para o vigia, como no "Carregando". Sem troca de página, o Chrome não mostra a animação de
  // voltar para outra tela quando o que vai acontecer é só fechar o popup (ou abrir "Descartar alterações?").
  const vigia = criarVigia();
  if (vigia) {
    reg.vigia = vigia;
    vigia.addEventListener('close', () => {
      const i = popups.indexOf(reg);
      if (reg.solto || i < 0) return;
      popups.splice(i, 1);
      reg.solto = true;
      (reg.aoVoltar || reg.fechar)();
      // Sem troca no histórico não há popstate: a proteção de alterações (se a tela ainda tiver alterações)
      // é refeita aqui, senão o próximo "voltar" sairia da tela sem perguntar.
      agendarProtecao();
    });
    const soltarVigia = function soltar() {
      const i = popups.indexOf(reg);
      if (i < 0) return;
      popups.splice(i, 1);
      reg.solto = true;
      vigia.destroy();
    };
    soltarVigia.semEntrada = () => false;
    return soltarVigia;
  }
  // Com uma volta do app ainda em andamento (ex.: a folha "Excluir" acabou de fechar e o carregando abre
  // no mesmo toque), a entrada nova só entra depois dela. Um pushState no meio de uma volta pendente faz
  // o Chrome voltar uma entrada a mais (a volta é contada a partir da entrada de antes do pushState).
  const empurrar = () => {
    if (reg.solto) return;
    reg.empurrado = empilharEntrada({ ...(history.state || {}), popup: true }, location.href);
    reg.tentou = true;
  };
  if (voltasPendentes) depoisDasVoltas.push(empurrar);
  else empurrar();
  const soltar = function soltar() {
    const i = popups.indexOf(reg);
    if (i < 0) return;
    popups.splice(i, 1);
    reg.solto = true;
    if (!reg.empurrado) return;
    // history.state só muda quando a volta termina: com voltas pendentes ele ainda é o de antes.
    if (voltasPendentes || (history.state && history.state.popup)) {
      voltasPendentes += 1;
      aoTerminarVolta.push(null);
      history.back();
    }
  };
  /** Ficou sem entrada no histórico (aberto sem toque e sem entrada à frente)? */
  soltar.semEntrada = () => !!reg.tentou && !reg.empurrado && !reg.solto;
  return soltar;
}

/** Fecha todos os popups abertos (antes de trocar de tela). */
export function fecharPopups() {
  [...popups].reverse().forEach((p) => p.fechar());
}

/** Roda fn quando o histórico terminar de desfazer as entradas dos popups (na hora, se não houver). */
export function depoisDosPopups(fn) {
  if (voltasPendentes) depoisDasVoltas.push(fn);
  else fn();
}

/**
 * Chamado no início do popstate. Devolve true quando o evento era de um popup (já tratado):
 * a volta que desfaz a entrada de um popup fechado, ou o "voltar" do Android com popup aberto.
 */
export function tratarVoltaPopup() {
  agendarProtecao();
  if (voltasPendentes > 0) {
    voltasPendentes -= 1;
    const fim = aoTerminarVolta.shift();
    if (fim) fim();
    if (!voltasPendentes) {
      const fila = depoisDasVoltas;
      depoisDasVoltas = [];
      fila.forEach((fn) => fn());
    }
    return true;
  }
  // Com o "carregando" na tela, o "voltar" não faz nada: a volta é desfeita (history.forward) e a
  // volta de desfazer é ignorada. A trava se solta sozinha, caso o forward não gere evento.
  if (desfazendoVolta) { desfazendoVolta = false; return true; }
  if (carregando && carregando.isConnected) {
    desfazendoVolta = true;
    setTimeout(() => { desfazendoVolta = false; }, 1000);
    history.forward();
    return true;
  }
  const reg = popups[popups.length - 1];
  if (reg && reg.empurrado && !reg.vigia) {
    popups.pop();
    (reg.aoVoltar || reg.fechar)();
    return true;
  }
  // Popups sem entrada no histórico (abertos sem toque): o voltar já saiu da tela; eles só fecham.
  if (reg) [...popups].reverse().forEach((p) => p.fechar());
  return false;
}

// ---------- Alterações não salvas ----------
// A tela de edição informa (alterado) se há algo mudado e não salvo. Enquanto houver, ela ganha uma
// proteção registrada como um popup (com o CloseWatcher, um vigia do voltar; sem ele, uma entrada extra no
// histórico, na mesma tela): o gesto/botão "voltar" do Android para nela e abre a pergunta
// "Descartar alterações" / "Continuar alterando".
// O botão voltar do cabeçalho (e "Cancelar") faz a mesma pergunta (app.js). Salvar, ir para uma subtela
// ou outra ação da própria tela saem sem perguntar (ir() e voltar() fecham os popups, e esta entrada junto).

let alterado = null; // função da tela atual: true quando há alterações não salvas
let sairDaTela = null; // sai da tela atual (volta para a tela-mãe)
let soltarGuarda = null;
let saindo = false; // saindo da tela: não recoloca a proteção até a próxima tela

/** Fotografia comparável do estado de um formulário (sem os campos que só mudam a aparência). */
const SO_APARENCIA = new Set(['editandoTexto', 'textoOrigem', 'itemEditando', 'inicial', 'reabrirEscolha', 'equipEscolhido']);
export function foto(estado) {
  return JSON.stringify(estado, (k, v) => (SO_APARENCIA.has(k) ? undefined : v));
}

/** Chamado a cada tela desenhada pelo roteador. alteradoFn: da tela (ou nada); sair: volta à tela-mãe. */
export function protegerTela(alteradoFn, sair) {
  alterado = typeof alteradoFn === 'function' ? alteradoFn : null;
  sairDaTela = sair;
  saindo = false;
  agendarProtecao();
}

export function temAlteracoes() {
  try {
    return !!(alterado && alterado());
  } catch (e) {
    return false;
  }
}

/** A tela vai ser trocada pelo próprio app (salvar, subtela, descartar): para de proteger até a próxima. */
export function sairSemPerguntar() {
  saindo = true;
}

function agendarProtecao() {
  setTimeout(atualizarProtecao, 0);
}

/** Põe (ou tira) a entrada de proteção quando nada mais está aberto por cima e o histórico está parado. */
function atualizarProtecao() {
  if (saindo || voltasPendentes) return;
  const sujo = temAlteracoes();
  // Proteção que ficou sem entrada no histórico: com um toque, refaz (agora com entrada).
  if (soltarGuarda && soltarGuarda.semEntrada() && popups.length === 1 && temAtivacao()) {
    const s = soltarGuarda;
    soltarGuarda = null;
    s();
  }
  if (sujo && !soltarGuarda && !popups.length) {
    const fechar = () => {
      const s = soltarGuarda;
      soltarGuarda = null;
      if (s) s();
    };
    soltarGuarda = registrarPopup(fechar, () => {
      // A entrada já saiu do histórico com o "voltar".
      soltarGuarda = null;
      if (temAlteracoes()) perguntarDescarte();
      else if (sairDaTela) sairDaTela();
    });
  } else if (!sujo && soltarGuarda && popups.length === 1) {
    // Voltou tudo como estava: a entrada extra sai, e o voltar volta a sair direto.
    const s = soltarGuarda;
    soltarGuarda = null;
    s();
  }
}

/**
 * Pergunta se descarta as alterações. Descartar sai da tela (para a tela-mãe ou, com depois, faz o que
 * depois mandar: ir para outra aba, por exemplo); Continuar fecha a pergunta e segue na tela.
 */
export function perguntarDescarte(depois = null) {
  const f = abrirFolha(`<h2 id="tit-descartar" class="folha-titulo">Descartar alterações?</h2>
    <p class="folha-texto">As alterações feitas nesta tela ainda não foram salvas.</p>
    <button type="button" class="btn btn-perigo" data-descartar>Descartar alterações</button>
    <button type="button" class="btn btn-texto" data-continuar>Continuar alterando</button>`, { rotulo: 'tit-descartar' });
  const continuar = f.el.querySelector('[data-continuar]');
  continuar.addEventListener('click', f.fechar);
  continuar.focus({ preventScroll: true }); // Enter não descarta sem querer
  f.el.querySelector('[data-descartar]').addEventListener('click', () => {
    saindo = true;
    f.fechar();
    if (depois) depois();
    else if (sairDaTela) sairDaTela();
  });
}

// Depois de cada digitação ou toque, confere se a tela passou a ter (ou deixou de ter) alterações.
['input', 'change', 'click'].forEach((ev) => document.addEventListener(ev, agendarProtecao));

// ---------- Folhas (confirmações e mensagens) ----------

/**
 * Abre uma folha de baixo para cima. conteudo: HTML interno.
 * Devolve { el, fechar }. Toque fora ou "voltar" do Android fecham. aoFechar(): chamado ao fechar, por qualquer caminho.
 */
export function abrirFolha(conteudo, { rotulo = '', aoFechar = null } = {}) {
  const fundo = document.createElement('div');
  fundo.className = 'folha-fundo';
  fundo.innerHTML = `<div class="folha" role="dialog" aria-modal="true"${rotulo ? ` aria-labelledby="${rotulo}"` : ''}>${conteudo}</div>`;
  const anterior = document.activeElement;
  let soltar = null;
  let fechada = false;
  const fechar = () => {
    if (fechada || !fundo.isConnected) return;
    fechada = true;
    // Desce e some; sai do documento quando a animação termina (ou na hora, com "reduzir movimento").
    fundo.classList.remove('aberta');
    fundo.classList.add('fechando');
    const folha = fundo.querySelector('.folha');
    const tirar = () => fundo.remove();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) tirar();
    else {
      folha.addEventListener('transitionend', (e) => { if (e.target === folha) tirar(); }, { once: true });
      setTimeout(tirar, 400);
    }
    window.removeEventListener('hashchange', fechar);
    soltar();
    if (anterior && anterior.focus) anterior.focus({ preventScroll: true });
    if (aoFechar) aoFechar();
  };
  soltar = registrarPopup(fechar);
  fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });
  fundo.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
  window.addEventListener('hashchange', fechar);
  document.getElementById('app').appendChild(fundo);
  // Sobe de baixo para cima: a classe entra depois do primeiro desenho, para a transição acontecer.
  void fundo.offsetHeight;
  fundo.classList.add('aberta');
  const foco = fundo.querySelector('button');
  if (foco) foco.focus({ preventScroll: true });
  return { el: fundo, fechar };
}

/** Mensagem simples com um botão OK (para erros). */
export function mostrarErro(texto, titulo = 'Não deu certo') {
  const f = abrirFolha(`<h2 id="tit-erro" class="folha-titulo">${esc(titulo)}</h2>
    <p class="folha-texto">${esc(texto)}</p>
    <button type="button" class="btn btn-primario" data-ok>Entendi</button>`, { rotulo: 'tit-erro' });
  f.el.querySelector('[data-ok]').addEventListener('click', f.fechar);
}

// ---------- Campos obrigatórios ----------
// Campo obrigatório vazio fica com a borda vermelha e "Obrigatório" embaixo; ao preencher, volta ao normal.
// A mensagem desce de trás do campo e, ao preencher, sobe de volta.
// Nas telas: data-obrig no campo (input, select, textarea, ou a caixa .campo-reais em volta do input) ou, num grupo de chips, data-obrig-grupo no grupo
// (preenchido quando algum chip está marcado). A mensagem é posta logo depois do campo ou do grupo.

const ICONE_OBRIG = svg('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>', { tam: 16, traco: 2.2 });

function obrigVazio(el) {
  if (el.hasAttribute('data-obrig-grupo')) return !el.querySelector('.sel, [aria-pressed="true"], [aria-checked="true"]');
  const campo = el.matches('.campo-reais') ? el.querySelector('input') : el;
  return !String(campo.value || '').trim();
}

const DURACAO_OBRIG = 250;

/**
 * Mostra a mensagem descendo de trás do campo, ou a esconde subindo de volta (com o que está embaixo
 * acompanhando). Se o estado mudar no meio do movimento, ele volta de onde está.
 */
function animarObrig(msg, mostrar) {
  const atual = msg.animObrig;
  if (atual) {
    if (atual.mostrar !== mostrar) { atual.mostrar = mostrar; atual.movimentos.forEach((a) => a.reverse()); }
    return;
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { msg.hidden = !mostrar; return; }
  msg.hidden = false;
  const dentro = msg.firstElementChild;
  // O recorte começa na borda de baixo do campo: cobre também o espaço (gap) entre ele e a mensagem.
  const espaco = parseFloat(getComputedStyle(msg.parentElement).rowGap) || 0;
  const margem = parseFloat(getComputedStyle(msg).marginTop) || 0;
  const altura = msg.offsetHeight + espaco + margem;
  msg.style.overflow = 'hidden';
  msg.style.marginTop = -espaco + 'px';
  dentro.style.paddingTop = espaco + margem + 'px';
  const opcoes = { duration: DURACAO_OBRIG, easing: 'ease', direction: mostrar ? 'normal' : 'reverse', fill: 'both' };
  const movimentos = [
    msg.animate([{ height: '0px' }, { height: altura + 'px' }], opcoes),
    dentro.animate([{ transform: 'translateY(-100%)' }, { transform: 'none' }], opcoes),
  ];
  const estado = { mostrar, movimentos };
  msg.animObrig = estado;
  movimentos[0].onfinish = () => {
    msg.hidden = !estado.mostrar;
    movimentos.forEach((a) => a.cancel());
    msg.style.overflow = msg.style.marginTop = dentro.style.paddingTop = '';
    msg.animObrig = null;
  };
}

// Como cada campo estava (vazio ou não) na tela atual. Várias telas são redesenhadas inteiras a cada toque:
// é daqui que se sabe se o campo mudou (anima) ou se só foi redesenhado (não anima).
let obrigAntes = new Map();
let obrigRota = '';

/** Marca ou desmarca os campos obrigatórios da tela (idempotente). Ao abrir a tela, sem animação. */
export function atualizarObrigatorios(raiz = document) {
  if (obrigRota !== location.hash) { obrigRota = location.hash; obrigAntes = new Map(); }
  [...raiz.querySelectorAll('[data-obrig], [data-obrig-grupo]')].filter((el) => !el.closest('.tela-saindo')).forEach((el, i) => {
    const vazio = obrigVazio(el);
    const chave = el.id || 'grupo-' + i;
    const mudou = obrigAntes.has(chave) && obrigAntes.get(chave) !== vazio;
    obrigAntes.set(chave, vazio);
    el.classList.toggle('campo-obrig', vazio);
    let msg = el.nextElementSibling;
    if (!msg || !msg.classList.contains('msg-obrig')) {
      if (!vazio && !mudou) return;
      msg = document.createElement('span');
      msg.className = 'msg-obrig';
      msg.innerHTML = `<span class="msg-obrig-dentro">${ICONE_OBRIG}Obrigatório</span>`;
      el.after(msg);
    }
    if (mudou) animarObrig(msg, vazio);
    else if (!msg.animObrig && msg.hidden === vazio) msg.hidden = !vazio;
  });
}

let obrigAgendado = false;
function agendarObrigatorios() {
  if (obrigAgendado) return;
  obrigAgendado = true;
  setTimeout(() => {
    obrigAgendado = false;
    const tela = document.getElementById('tela');
    if (tela) atualizarObrigatorios(tela);
  }, 0);
}
if (typeof document !== 'undefined') {
  // Ao digitar, escolher ou tocar (chips), e quando a tela é redesenhada.
  ['input', 'change', 'click'].forEach((ev) => document.addEventListener(ev, agendarObrigatorios, true));
  const iniciar = () => {
    const tela = document.getElementById('tela');
    if (tela) new MutationObserver(agendarObrigatorios).observe(tela, { childList: true, subtree: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
}
