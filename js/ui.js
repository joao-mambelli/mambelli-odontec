/**
 * Peças de tela reutilizadas: escape de HTML, ícones, cabeçalhos, barra inferior,
 * botões de escolha, folhas de confirmação e a camada de carregamento.
 */

/** Versão do app mostrada em Ajustes › Perfil. Mudar junto com VERSAO no sw.js. */
export const VERSAO_APP = 86;

/** Escapa texto vindo da planilha antes de pôr no HTML. */
export function esc(valor) {
  return String(valor === undefined || valor === null ? '' : valor)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const svg = (d, { tam = 22, traco = 2, cor = 'currentColor', extra = '' } = {}) =>
  `<svg width="${tam}" height="${tam}" viewBox="0 0 24 24" fill="none" stroke="${cor}" stroke-width="${traco}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;

export const icone = {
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
  engrenagem: () => svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', { tam: 20, cor: '#16201C' }),
  compartilhar: () => svg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>', { tam: 16 }),
  documento: () => svg('<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>', { tam: 20, cor: '#0F5F5F' }),
  chave: () => svg('<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M16 7l3 3"/>', { tam: 36, traco: 2, cor: '#0F5F5F' }),
  aba: {
    equipamentos: () => svg('<path d="M4 6h16M4 12h16M4 18h10"/>'),
    os: () => svg('<path d="M9 3h6v3H9z"/><path d="M9 4.5H6V21h12V4.5h-3"/><path d="M9 11h6M9 15h4"/>'),
    clientes: () => svg('<path d="M3 21V8l9-5 9 5v13"/><path d="M9 21v-6h6v6"/>'),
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

export function mostrarCarregando() {
  if (!carregando) {
    carregando = document.createElement('div');
    carregando.className = 'carregando';
    carregando.setAttribute('role', 'alertdialog');
    carregando.setAttribute('aria-modal', 'true');
    carregando.setAttribute('aria-busy', 'true');
    carregando.setAttribute('aria-label', 'Carregando');
    // Só o círculo girando no centro da tela, sem escurecer nem texto. A camada é transparente,
    // mas cobre a tela: nada fica clicável.
    carregando.innerHTML = '<div class="carregando-bolha"><div class="girando" aria-hidden="true"></div></div>';
    // Bloqueia toques e teclas enquanto espera.
    ['click', 'keydown', 'touchstart'].forEach((ev) => carregando.addEventListener(ev, (e) => e.stopPropagation()));
  }
  if (!carregando.isConnected) {
    document.body.appendChild(carregando);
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
let voltasPendentes = 0;
let desfazendoVolta = false;
let depoisDasVoltas = [];

/**
 * Registra um popup aberto. fechar: fecha o popup. Devolve soltar(), para chamar ao fechar.
 * aoVoltar (opcional): chamado no lugar de fechar quando o popup sai pelo "voltar" do Android.
 */
export function registrarPopup(fechar, aoVoltar = null) {
  const reg = { fechar, aoVoltar, empurrado: false, solto: false };
  popups.push(reg);
  // Com uma volta do app ainda em andamento (ex.: a folha "Excluir" acabou de fechar e o carregando abre
  // no mesmo toque), a entrada nova só entra depois dela. Um pushState no meio de uma volta pendente faz
  // o Chrome voltar uma entrada a mais (a volta é contada a partir da entrada de antes do pushState).
  const empurrar = () => {
    if (reg.solto) return;
    history.pushState({ ...(history.state || {}), popup: true }, '', location.href);
    reg.empurrado = true;
  };
  if (voltasPendentes) depoisDasVoltas.push(empurrar);
  else empurrar();
  return function soltar() {
    const i = popups.indexOf(reg);
    if (i < 0) return;
    popups.splice(i, 1);
    reg.solto = true;
    if (!reg.empurrado) return;
    // history.state só muda quando a volta termina: com voltas pendentes ele ainda é o de antes.
    if (voltasPendentes || (history.state && history.state.popup)) {
      voltasPendentes += 1;
      history.back();
    }
  };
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
  if (reg) {
    popups.pop();
    (reg.aoVoltar || reg.fechar)();
    return true;
  }
  return false;
}

// ---------- Alterações não salvas ----------
// A tela de edição informa (alterado) se há algo mudado e não salvo. Enquanto houver, ela ganha uma
// entrada extra no histórico, na mesma tela (como um popup): o gesto/botão "voltar" do Android para nela
// (o Chrome mostra a mesma tela no gesto) e abre a pergunta "Descartar alterações" / "Continuar alterando".
// O botão voltar do cabeçalho (e "Cancelar") faz a mesma pergunta (app.js). Salvar, ir para uma subtela
// ou outra ação da própria tela saem sem perguntar (ir() e voltar() fecham os popups, e esta entrada junto).

let alterado = null; // função da tela atual: true quando há alterações não salvas
let sairDaTela = null; // sai da tela atual (volta para a tela-mãe)
let soltarGuarda = null;
let saindo = false; // saindo da tela: não recoloca a proteção até a próxima tela

/** Fotografia comparável do estado de um formulário (sem os campos que só mudam a aparência). */
const SO_APARENCIA = new Set(['editandoTexto', 'textoOrigem', 'itemEditando', 'inicial']);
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

/** Pergunta se descarta as alterações. Descartar sai da tela; Continuar fecha a pergunta e segue na tela. */
export function perguntarDescarte() {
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
    if (sairDaTela) sairDaTela();
  });
}

// Depois de cada digitação ou toque, confere se a tela passou a ter (ou deixou de ter) alterações.
['input', 'change', 'click'].forEach((ev) => document.addEventListener(ev, agendarProtecao));

// ---------- Folhas (confirmações e mensagens) ----------

/**
 * Abre uma folha de baixo para cima. conteudo: HTML interno.
 * Devolve { el, fechar }. Toque fora ou "voltar" do Android fecham.
 */
export function abrirFolha(conteudo, { rotulo = '' } = {}) {
  const fundo = document.createElement('div');
  fundo.className = 'folha-fundo';
  fundo.innerHTML = `<div class="folha" role="dialog" aria-modal="true"${rotulo ? ` aria-labelledby="${rotulo}"` : ''}>${conteudo}</div>`;
  const anterior = document.activeElement;
  let soltar = null;
  const fechar = () => {
    if (!fundo.isConnected) return;
    fundo.remove();
    window.removeEventListener('hashchange', fechar);
    soltar();
    if (anterior && anterior.focus) anterior.focus({ preventScroll: true });
  };
  soltar = registrarPopup(fechar);
  fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });
  fundo.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
  window.addEventListener('hashchange', fechar);
  document.getElementById('app').appendChild(fundo);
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
