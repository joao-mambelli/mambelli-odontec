/**
 * Início do app: rotas (pelo endereço, #/...), login com o Google e leitura dos dados de cada tela.
 */
import * as dados from './dados.js';
import { aoErroTardio, definirEmbrulho } from './acoes.js';
import { db, entrar, sair, aoMudarUsuario } from './banco.js';
import {
  esc, ICONE_CARREGANDO, mostrarErro, fecharPopups, depoisDosPopups, tratarVoltaPopup, protegerTela, temAlteracoes, perguntarDescarte, sairSemPerguntar, entradaCriada,
  temAtivacao, frenteReaproveitavel, avancarReaproveitando,
  escurecerBarraStatus, definirBarraSemInternet, mostrarCarregando, esconderCarregando,
} from './ui.js';
import { mascaraReais, soDigitos, posicaoCursor } from './regras.js';
import { ligarTeclado } from './teclado.js';
import { ligarTecladoValor } from './teclado-valor.js';
import { telaEntrar } from './telas/entrar.js';
import { telaEquipamento } from './telas/equipamento.js';
import { telaFormEquipamento } from './telas/form-equipamento.js';
import { telaClientes, telaClientesExcluidos, zerarClientes } from './telas/clientes.js';
import { telaCliente, telaEquipamentosExcluidos } from './telas/cliente.js';
import { telaFormCliente } from './telas/form-cliente.js';
import { telaEstatisticas, zerarEstatisticas } from './telas/estatisticas.js';
import {
  telaAjustes, telaAjustesTipos, telaAjustesProcedimentos, telaAjustesPerfil, telaTipo, telaProcedimento,
  telaTiposExcluidos, telaProcedimentosExcluidos,
} from './telas/ajustes.js';
import { telaOrdens, telaOSExcluidas, zerarOrdens } from './telas/os-lista.js';
import { telaNovaOS, telaEditarOS, telaFormOS, telaItemOS, telaProcOS } from './telas/os-form.js';
import { telaOS } from './telas/os-detalhe.js';
import { telaPagamento } from './telas/pagamento.js';
import { telaHistorico } from './telas/arquivos.js';

const ROTAS = [
  [/^equipamento\/(\w+)$/, telaEquipamento],
  [/^equipamento\/(\w+)\/editar$/, (p) => telaFormEquipamento({ modo: 'editar', id: p.id }, p)],
  [/^clientes$/, telaClientes],
  [/^clientes\/excluidos$/, telaClientesExcluidos],
  [/^clientes\/novo$/, (p) => telaFormCliente({ modo: 'novo' }, p)],
  [/^cliente\/(\w+)$/, telaCliente],
  [/^cliente\/(\w+)\/editar$/, (p) => telaFormCliente({ modo: 'editar', id: p.id }, p)],
  [/^cliente\/(\w+)\/excluidos$/, telaEquipamentosExcluidos],
  [/^cliente\/(\w+)\/novo-equipamento$/, (p) => telaFormEquipamento({ modo: 'novo', clienteFixo: p.id }, p)],
  [/^estatisticas$/, telaEstatisticas],
  [/^os$/, telaOrdens],
  [/^os\/excluidas$/, telaOSExcluidas],
  [/^os\/nova$/, telaNovaOS],
  [/^os\/form$/, telaFormOS],
  [/^os\/form\/equip$/, telaItemOS],
  [/^os\/form\/proc\/(geral|item)$/, telaProcOS],
  [/^os\/(\w+)$/, telaOS],
  [/^os\/(\w+)\/editar$/, telaEditarOS],
  [/^os\/(\w+)\/pagamento(?:\/(\w+))?$/, telaPagamento],
  [/^os\/(\w+)\/historico\/(via|certificados)$/, telaHistorico],
  [/^ajustes$/, telaAjustes],
  [/^ajustes\/tipos$/, telaAjustesTipos],
  [/^ajustes\/procedimentos$/, telaAjustesProcedimentos],
  [/^ajustes\/perfil$/, telaAjustesPerfil],
  [/^ajustes\/tipos\/excluidos$/, telaTiposExcluidos],
  [/^ajustes\/procedimentos\/excluidos$/, telaProcedimentosExcluidos],
  [/^ajustes\/procedimento\/(\w+)$/, telaProcedimento],
  [/^ajustes\/tipo\/novo$/, (p) => telaTipo({ ...p, id: '' })],
  [/^ajustes\/tipo\/([^/]+)$/, telaTipo],
];

const raiz = () => document.getElementById('tela');
// Usuário logado com acesso aos dados (as escutas da configuração responderam).
let pronto = false;

function rotaAtual() {
  const h = location.hash.replace(/^#\/?/, '');
  const [caminho, busca = ''] = h.split('?');
  return { caminho: caminho || 'os', busca: new URLSearchParams(busca) };
}

// ---------- Telas principais (as da barra de baixo) ----------
// Ordem da barra. As seções dos Ajustes (tipos, procedimentos, perfil) são telas internas, com a seta de voltar.
const ABAS = ['os', 'clientes', 'estatisticas', 'ajustes'];
const indiceAba = (caminho) => ABAS.indexOf(caminho);
/** Animação entre duas telas principais diferentes: 'aba-dir' (vai para a direita da barra) ou 'aba-esq'. */
function animacaoAbas(de, para) {
  const a = indiceAba(de);
  const b = indiceAba(para);
  if (a < 0 || b < 0 || a === b) return null;
  return b > a ? 'aba-dir' : 'aba-esq';
}
const caminhoDoHash = (h) => (h.replace(/^#\/?/, '').split('?')[0] || 'os');
// Como cada tela principal estava ao sair dela (rota, rolagem, resumo compacto), para voltar igual.
const memoriaAbas = new Map(); // índice da barra → { rota, tops, compacto }
const ZERAR = [zerarOrdens, zerarClientes, zerarEstatisticas, () => {}];

// ---------- Histórico: posição de cada tela, rolagem guardada e animação ----------

// Cada entrada do histórico leva a sua posição (pos). Comparando posições sabemos se o usuário
// avançou ou voltou, e guardamos a rolagem de cada tela para devolvê-la ao voltar.
let posAtual = (history.state && history.state.pos) || 0;
let semAnimAtual = !!(history.state && history.state.semAnim);
let hashAtual = location.hash;
const ROLAVEIS = ['main', '.painel-filtros'];
const rolagens = new Map(); // pos → { hash, tops }
// Endereço de cada entrada do histórico desta sessão (pos → hash). Serve para ir() voltar a uma tela que já
// está logo atrás no histórico, em vez de criar outra igual (ex.: salvar a edição e voltar ao cliente).
const hashesPorPos = new Map([[posAtual, location.hash]]);

function guardarRolagem() {
  const el = raiz();
  const guardada = { hash: hashAtual, compacto: !!el.querySelector(':scope > .tela .resumo.compacto'), tops: ROLAVEIS.map((sel) => { const x = el.querySelector(':scope > .tela ' + sel); return x ? x.scrollTop : 0; }) };
  rolagens.set(posAtual, guardada);
  const aba = indiceAba(caminhoDoHash(hashAtual));
  if (aba >= 0) memoriaAbas.set(aba, { ...guardada, rota: hashAtual.replace(/^#\/?/, '') || 'os' });
}

/** Vai para uma tela principal como ela estava (rota, rolagem). deslocamento: arraste do dedo. */
function irParaAba(indice, deslocamento = 0, opcoes = {}) {
  const m = memoriaAbas.get(indice);
  ir(m ? m.rota : ABAS[indice], { deslocamento, memoria: m || { tops: [], compacto: false }, ...opcoes });
}

// ---------- O "voltar" nas telas principais ----------
// Nas telas principais o "voltar" do Android passa por um vigia (CloseWatcher, que não precisa de toque) e o
// próprio app troca a tela, correndo de lado na ordem da barra. Sem ele, o gesto de voltar (da esquerda para a
// direita) mostraria a animação do Chrome de voltar para a esquerda, mesmo quando a tela de antes fica à direita.
// Arrastar não conta como toque, e sem toque o app não cria entrada (ver ui.js): sem entrada à frente para
// reaproveitar, a troca de aba arrastando substitui a entrada atual. Para o "voltar" ainda voltar à aba de
// antes, as abas deixadas assim ficam numa pilha da entrada (pos → índices das abas).
const abasArrastadas = new Map(); // pos → [índices das abas, da mais antiga à mais recente]
let vigiaAbas = null;

/** Troca de aba arrastando que substituiu a entrada atual: guarda a aba de antes (ou tira, se voltou a ela). */
function guardarAbaArrastada(de, para) {
  const pilha = abasArrastadas.get(posAtual) || [];
  if (pilha[pilha.length - 1] === para) pilha.pop();
  else pilha.push(de);
  if (pilha.length) abasArrastadas.set(posAtual, pilha);
  else abasArrastadas.delete(posAtual);
}

/** Há uma tela do app atrás da entrada atual no histórico? (sem ela, o "voltar" sai do app) */
function temTelaAtras() {
  const n = window.navigation;
  if (n && n.currentEntry && typeof n.entries === 'function') {
    const ant = n.entries()[n.currentEntry.index - 1];
    return !!(ant && ant.sameDocument);
  }
  return hashesPorPos.has(posAtual - 1);
}

/**
 * Liga o vigia numa tela principal que tem para onde voltar dentro do app (aba arrastada ou tela atrás no
 * histórico), e o desliga fora disso. Sem nada atrás, o "voltar" fica com o Chrome e sai do app.
 */
function atualizarVigiaAbas() {
  const pilha = abasArrastadas.get(posAtual);
  const ligar = (pilha && pilha.length) || (indiceAba(rotaAtual().caminho) >= 0 && temTelaAtras());
  if (!ligar) {
    if (vigiaAbas) { vigiaAbas.destroy(); vigiaAbas = null; }
    return;
  }
  if (vigiaAbas || typeof window.CloseWatcher !== 'function') return;
  try {
    vigiaAbas = new window.CloseWatcher();
  } catch (e) {
    return;
  }
  const vigia = vigiaAbas;
  vigia.addEventListener('close', () => {
    if (vigiaAbas !== vigia) return;
    vigiaAbas = null;
    const p = abasArrastadas.get(posAtual);
    if (p && p.length) {
      const anterior = p.pop();
      if (!p.length) abasArrastadas.delete(posAtual);
      irParaAba(anterior, 0, { substituir: true, voltarAtras: false });
      return;
    }
    // Volta pelo histórico, pelo app: o popstate troca a tela com a animação de lado (ou a de voltar).
    if (temTelaAtras()) history.back();
    else atualizarVigiaAbas();
  });
}

/** Tocar na aba em que já está: a tela volta ao começo (sem busca, filtros nem rolagem). */
function zerarAba(indice) {
  ZERAR[indice]();
  memoriaAbas.delete(indice);
  // Troca a entrada atual (sem procurar a mesma tela mais atrás no histórico: voltar até ela animaria a
  // troca e devolveria a rolagem antiga).
  ir(ABAS[indice], { substituir: true, animacao: null, voltarAtras: false });
}

/** Desenha a tela da rota em el (sem mexer no histórico). Devolve o resultado da tela, ou null. */
function renderizarEm(caminho, busca, el) {
  for (const [padrao, tela] of ROTAS) {
    const m = caminho.match(padrao);
    if (m) return tela({ id: m[1], parte: m[2], busca, raiz: el }) || {};
  }
  return null;
}

function aplicarRolagem(tela, tops) {
  ROLAVEIS.forEach((sel, i) => { const x = tela.querySelector(sel); if (x && tops[i]) x.scrollTop = tops[i]; });
}

/**
 * Vai para outra tela. substituir: troca a tela atual no histórico (depois de salvar, por exemplo).
 * animacao: 'avanca' (padrão ao abrir), 'volta' ou null (sem animação, padrão ao substituir).
 */
export function ir(rota, { substituir = false, animacao, deslocamento = 0, memoria = null, voltarAtras = true } = {}) {
  // Com popup aberto, fecha-o e espera o histórico desfazer a entrada dele antes de trocar de tela.
  sairSemPerguntar();
  fecharPopups();
  let esperou = false;
  depoisDosPopups(() => { esperou = true; });
  if (!esperou) {
    depoisDosPopups(() => ir(rota, { substituir, animacao, deslocamento, memoria, voltarAtras }));
    return;
  }
  const url = '#/' + rota;
  // Trocar a tela atual por uma que já está atrás no histórico (salvar uma edição, excluir): volta até
  // ela. Se trocasse, o histórico ficaria com a mesma tela duas vezes seguidas e o "voltar" pediria dois
  // gestos para sair dela.
  if (substituir && voltarAtras) {
    for (let k = posAtual - 1; k >= 0 && hashesPorPos.has(k); k--) {
      if (hashesPorPos.get(k) === url) {
        guardarRolagem();
        history.go(k - posAtual);
        return;
      }
    }
  }
  // Entre telas principais (barra de baixo), as telas correm de lado, na ordem da barra.
  const anim = animacaoAbas(rotaAtual().caminho, rota.split('?')[0]) || (animacao === undefined ? (substituir ? null : 'avanca') : animacao);
  guardarRolagem();
  // Sem toque (ex.: trocar de aba arrastando), uma entrada nova faria o Chrome pular o app inteiro no voltar:
  // reaproveita a entrada da frente ou, sem ela, troca a atual.
  if (!substituir && !temAtivacao()) {
    if (frenteReaproveitavel()) {
      posAtual += 1;
      for (const k of [...rolagens.keys()]) if (k >= posAtual) rolagens.delete(k);
      for (const k of [...hashesPorPos.keys()]) if (k > posAtual) hashesPorPos.delete(k);
      for (const k of [...abasArrastadas.keys()]) if (k >= posAtual) abasArrastadas.delete(k);
      hashesPorPos.set(posAtual, url);
      semAnimAtual = !anim;
      avancarReaproveitando({ app: true, pos: posAtual, semAnim: !anim }, url, () => { desenhar({ animacao: anim, deslocamento, memoria }); atualizarVigiaAbas(); });
      return;
    }
    substituir = true;
    // Troca de aba sem entrada nova: a aba de antes fica guardada para o "voltar".
    const de = indiceAba(rotaAtual().caminho);
    const para = indiceAba(rota.split('?')[0]);
    if (de >= 0 && para >= 0 && de !== para) guardarAbaArrastada(de, para);
  }
  if (substituir) {
    history.replaceState({ app: true, pos: posAtual, semAnim: !anim }, '', url);
    rolagens.delete(posAtual);
    hashesPorPos.set(posAtual, url);
    // Trocada por uma tela que não é principal, a entrada deixa de ter abas para voltar.
    if (indiceAba(rota.split('?')[0]) < 0) abasArrastadas.delete(posAtual);
  } else {
    posAtual += 1;
    history.pushState({ app: true, pos: posAtual, semAnim: !anim }, '', url);
    entradaCriada();
    for (const k of [...rolagens.keys()]) if (k >= posAtual) rolagens.delete(k);
    for (const k of [...hashesPorPos.keys()]) if (k > posAtual) hashesPorPos.delete(k);
    for (const k of [...abasArrastadas.keys()]) if (k >= posAtual) abasArrastadas.delete(k);
    hashesPorPos.set(posAtual, url);
  }
  semAnimAtual = !anim;
  desenhar({ animacao: anim, deslocamento, memoria });
  atualizarVigiaAbas();
}

/** Botão voltar do cabeçalho: volta no histórico se veio de dentro do app, senão vai para a tela-mãe. */
export function voltar(pai) {
  // Fecha os popups (e a proteção de alterações) e espera o histórico desfazer as entradas deles
  // (e a do carregando) antes de voltar de tela.
  sairSemPerguntar();
  fecharPopups();
  depoisDosPopups(() => {
    if (history.state && history.state.app) history.back();
    else ir(pai || 'os', { substituir: true, animacao: 'volta' });
  });
}

function aoVoltarOuAvancar() {
  if (tratarVoltaPopup()) return;
  const estado = history.state || {};
  const nova = estado.pos || 0;
  // Entrada de um popup que já fechou (ou volta para a mesma tela): nada muda na tela.
  if (nova === posAtual && location.hash === hashAtual) return;
  guardarRolagem();
  const direcao = nova < posAtual ? 'volta' : 'avanca';
  // Abas de Ajustes trocam sem deslizar, nos dois sentidos; telas principais correm de lado.
  const semAnim = direcao === 'volta' ? semAnimAtual : !!estado.semAnim;
  const abas = animacaoAbas(caminhoDoHash(hashAtual), rotaAtual().caminho);
  posAtual = nova;
  hashesPorPos.set(posAtual, location.hash);
  semAnimAtual = !!estado.semAnim;
  desenhar({ animacao: abas || (semAnim ? null : direcao), restaurar: true });
  atualizarVigiaAbas();
}

const DURACAO = 280;
const CURVA = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

/** Desliza a tela nova por cima da antiga (avança) ou tira a atual para a direita (volta). */
function animarTroca(el, velha, nova, direcao, topsVelha, deslocamento = 0) {
  if (!velha || !nova || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  velha.classList.add('tela-saindo');
  el.appendChild(velha);
  aplicarRolagem(velha, topsVelha);
  if (direcao === 'aba-dir' || direcao === 'aba-esq') return animarAbas(velha, nova, direcao, el.clientWidth, deslocamento);
  const avanca = direcao === 'avanca';
  const deCima = avanca ? nova : velha;
  const deBaixo = avanca ? velha : nova;
  deCima.style.zIndex = '2';
  deBaixo.style.zIndex = '1';
  deCima.classList.add('tela-sombra');
  const opcoes = { duration: DURACAO, easing: CURVA };
  const fora = 'translateX(100%)';
  const atras = 'translateX(-25%)';
  const a = deCima.animate(avanca ? [{ transform: fora }, { transform: 'none' }] : [{ transform: 'none' }, { transform: fora }], opcoes);
  deBaixo.animate(avanca ? [{ transform: 'none' }, { transform: atras }] : [{ transform: atras }, { transform: 'none' }], opcoes);
  const fim = () => {
    velha.remove();
    nova.style.zIndex = '';
    nova.classList.remove('tela-sombra');
  };
  a.onfinish = fim;
  a.oncancel = fim;
}

/**
 * Troca entre telas principais: as duas correm de lado juntas, como páginas vizinhas; a barra de
 * baixo fica parada. deslocamento: quanto o dedo já arrastou a tela (o movimento continua dali).
 */
function animarAbas(velha, nova, direcao, largura, deslocamento) {
  const sinal = direcao === 'aba-dir' ? -1 : 1; // para onde a tela velha sai
  const inicioNova = deslocamento - sinal * largura;
  const falta = Math.abs(inicioNova) / largura;
  const opcoes = { duration: Math.max(140, Math.round(320 * falta)), easing: CURVA };
  const barraVelha = velha.querySelector('.barra');
  if (barraVelha) barraVelha.style.visibility = 'hidden';
  velha.style.transform = '';
  velha.classList.add('tela-lado');
  nova.classList.add('tela-lado');
  nova.style.zIndex = '2';
  const a = nova.animate([{ transform: `translateX(${inicioNova}px)` }, { transform: 'none' }], opcoes);
  velha.animate([{ transform: `translateX(${deslocamento}px)` }, { transform: `translateX(${sinal * largura}px)` }], opcoes);
  // A barra da tela nova anda ao contrário da tela: na soma, fica parada.
  const barra = nova.querySelector('.barra');
  if (barra) barra.animate([{ transform: `translateX(${-inicioNova}px)` }, { transform: 'none' }], opcoes);
  // O quadro de destaque anda da aba de antes (ou de onde o dedo o deixou) até a nova, no mesmo ritmo,
  // e a cor branca passa de um texto para o outro.
  const marca = barra && barra.querySelector('.barra-marca');
  if (marca && barraVelha) {
    const de = Number(barraVelha.dataset.aba);
    const para = Number(barra.dataset.aba);
    const inicio = de - deslocamento / largura;
    marca.animate([{ transform: `translateX(${inicio * 100}%)` }, { transform: `translateX(${para * 100}%)` }], opcoes);
    const abas = barra.querySelectorAll('.aba');
    if (abas[de] && abas[para]) {
      abas[para].classList.remove('aba-ativa');
      abas[de].classList.add('aba-ativa');
      void barra.offsetWidth;
      abas[de].classList.remove('aba-ativa');
      abas[para].classList.add('aba-ativa');
    }
  }
  const fim = () => {
    velha.remove();
    nova.style.zIndex = '';
    nova.classList.remove('tela-lado');
  };
  a.onfinish = fim;
  a.oncancel = fim;
}

/** Texto de um erro para o usuário (o Firestore manda mensagens em inglês). */
export function textoErro(erro) {
  if (dados.semAcesso(erro)) return 'Esta conta não tem acesso aos dados.';
  if (erro && erro.code === 'unavailable') return 'Sem conexão com o servidor. Tente de novo em instantes.';
  return (erro && erro.message) || String(erro);
}

/** Executa uma ação com tratamento de erro padrão. Devolve true se deu certo. */
export async function tentar(fn) {
  try {
    await fn();
    return true;
  } catch (erro) {
    console.error(erro);
    mostrarErro(textoErro(erro));
    return false;
  }
}

/** Faixa de sem internet no topo e a cor da barra de notificações do Android junto com ela. */
function faixaSemInternet() {
  const faixa = document.getElementById('faixa');
  const sem = pronto && !dados.online();
  if (sem) {
    faixa.hidden = false;
    faixa.textContent = 'Sem internet. O que você salvar será enviado quando a conexão voltar.';
  } else {
    faixa.hidden = true;
    faixa.textContent = '';
  }
  definirBarraSemInternet(sem);
}

let desenhando = 0;

/**
 * Desenha a tela do endereço atual. Antes, lê os dados que ela mostra (dados.carregarRota); se a leitura
 * demorar, o "Carregando" cobre a tela. cobrir: false quando quem chama já cuida do "Carregando" (puxar).
 */
export async function desenhar({ animacao = null, restaurar = false, deslocamento = 0, memoria = null, cobrir = true } = {}) {
  if (!pronto) return;
  const { caminho, busca } = rotaAtual();
  const minha = ++desenhando;
  let cobriu = false;
  const demora = cobrir ? setTimeout(() => { cobriu = true; mostrarCarregando(); }, 250) : null;
  let falha = null;
  try {
    await dados.carregarRota(caminho, busca);
  } catch (erro) {
    falha = erro;
  } finally {
    clearTimeout(demora);
    if (cobriu) esconderCarregando();
  }
  if (minha !== desenhando) return;
  if (falha) {
    console.error(falha);
    if (dados.semAcesso(falha)) return semAcesso();
    return telaFalha(textoErro(falha));
  }
  for (const [padrao, tela] of ROTAS) {
    const m = caminho.match(padrao);
    if (m) {
      const el = raiz();
      const anterior = el.querySelector(':scope > .tela:not(.tela-saindo)');
      const velha = animacao && anterior ? anterior : null;
      const topsVelha = velha ? ROLAVEIS.map((sel) => { const x = velha.querySelector(sel); return x ? x.scrollTop : 0; }) : [];
      el.innerHTML = '';
      const guardada = memoria || (restaurar && rolagens.get(posAtual));
      const devolver = !!memoria || (guardada && guardada.hash === location.hash);
      // Resumo que estava compacto volta compacto (lido por ligarResumoCompacto), para a lista não pular.
      if (devolver && guardada.compacto) el.dataset.manterCompacto = '1';
      const resultado = tela({ id: m[1], parte: m[2], busca, raiz: el }) || {};
      delete el.dataset.manterCompacto;
      hashAtual = location.hash;
      const nova = el.querySelector(':scope > .tela');
      if (nova && devolver) aplicarRolagem(nova, guardada.tops);
      animarTroca(el, velha, nova, animacao, topsVelha, deslocamento);
      el.dataset.pai = resultado.pai || 'os';
      // Telas de edição: voltar com alterações não salvas pergunta antes (ui.js).
      protegerTela(resultado.alterado, () => voltar(resultado.pai || 'os'));
      faixaSemInternet();
      const titulo = el.querySelector('h1');
      document.title = (titulo ? titulo.textContent.trim() + ' · ' : '') + 'Mambelli Odontec';
      return;
    }
  }
  ir('os', { substituir: true });
}

// ---------- Login e início ----------

let usuario = null;
let mensagemEntrar = '';

function mostrarEntrar(contaErrada = '') {
  pronto = false;
  faixaSemInternet();
  telaEntrar(raiz(), {
    contaErrada,
    mensagem: mensagemEntrar,
    aoEntrar: async (trocar) => {
      mensagemEntrar = '';
      try {
        if (trocar) await sair();
        await entrar({ trocar });
      } catch (erro) {
        if (erro && /popup-closed|cancelled-popup/.test(erro.code || '')) return;
        console.error(erro);
        mensagemEntrar = erro && erro.code === 'auth/network-request-failed'
          ? 'Sem internet. Conecte-se para entrar pela primeira vez.'
          : 'Não foi possível entrar: ' + textoErro(erro);
        mostrarEntrar();
      }
    },
  });
}

/** A conta logada não está nas regras do Firestore. */
function semAcesso() {
  dados.zerar();
  mostrarEntrar(usuario && usuario.email ? usuario.email : 'usada');
}

function telaFalha(texto) {
  raiz().innerHTML = `<div class="tela tela-centro">
    <h1 class="titulo-centro">Não foi possível carregar</h1>
    <p class="texto-centro">${esc(texto)}</p>
    <button type="button" class="btn btn-primario" data-tentar>Tentar de novo</button>
  </div>`;
  raiz().querySelector('[data-tentar]').addEventListener('click', () => (pronto ? desenhar() : comecar()));
}

/** Liga as escutas da configuração (com a cópia do aparelho, responde mesmo sem internet) e desenha. */
async function comecar() {
  try {
    await dados.iniciar(db, (erro) => { if (dados.semAcesso(erro)) semAcesso(); });
  } catch (erro) {
    if (dados.semAcesso(erro)) return semAcesso();
    console.error(erro);
    return telaFalha(textoErro(erro));
  }
  pronto = true;
  faixaSemInternet();
  desenhar();
}

/** Meio segundo: o mínimo que o "Carregando" fica na tela (gravações e puxar para recarregar). */
const MINIMO_CARREGANDO = 500;
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * Puxar para recarregar: as listas leem de novo e a tela atual também. Ao soltar o dedo, o desenho do gesto
 * some e o "Carregando" assume no mesmo lugar; ele fica pelo menos meio segundo, mesmo quando a leitura
 * vem do aparelho na hora (antes só aparecia se a leitura passasse de 250 ms, e sumia na hora).
 */
async function carregarDados() {
  dados.marcarParaReler();
  mostrarCarregando();
  try {
    await Promise.all([desenhar({ restaurar: true, cobrir: false }), esperar(MINIMO_CARREGANDO)]);
  } finally {
    esconderCarregando();
  }
  return true;
}

function iniciar() {
  aoMudarUsuario((u) => {
    const mesmo = usuario && u && usuario.uid === u.uid;
    usuario = u;
    if (mesmo) return;
    dados.zerar();
    if (!u) return mostrarEntrar();
    comecar();
  });
  // Cada gravação mostra o "Carregando" por pelo menos meio segundo: é o sinal de que salvou (os avisos de
  // confirmação não aparecem mais, e a gravação no Firebase costuma ser instantânea).
  definirEmbrulho(async (f) => {
    mostrarCarregando();
    const inicio = Date.now();
    try {
      return await f();
    } finally {
      const falta = MINIMO_CARREGANDO - (Date.now() - inicio);
      if (falta > 0) await esperar(falta);
      esconderCarregando();
    }
  });
  aoErroTardio((erro) => mostrarErro('Uma alteração feita sem internet não foi aceita pelo servidor e foi desfeita: ' + textoErro(erro)));
  const conexao = () => {
    dados.definirConexao(navigator.onLine);
    faixaSemInternet();
  };
  window.addEventListener('online', conexao);
  window.addEventListener('offline', conexao);
}

// Links internos (#/...) passam pelo histórico do app; o botão voltar do cabeçalho usa a tela-mãe.
document.addEventListener('click', (e) => {
  const voltarBtn = e.target.closest('[data-voltar]');
  if (voltarBtn) {
    e.preventDefault();
    if (temAlteracoes()) perguntarDescarte();
    else voltar(raiz().dataset.pai);
    return;
  }
  const link = e.target.closest('a[href^="#/"]');
  if (link && !e.defaultPrevented && e.button === 0 && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    const rota = link.getAttribute('href').slice(2);
    // Barra de baixo: outra aba abre como estava; a aba atual volta ao começo.
    if (link.matches('.aba')) {
      const destino = indiceAba(rota);
      const trocar = () => (destino === indiceAba(rotaAtual().caminho) ? zerarAba(destino) : irParaAba(destino));
      // Com alterações não salvas, trocar de aba pergunta antes.
      if (temAlteracoes()) perguntarDescarte(trocar);
      else trocar();
      return;
    }
    if (rota !== rotaAtual().caminho || link.hasAttribute('data-forcar')) ir(rota);
  }
});
window.addEventListener('popstate', aoVoltarOuAvancar);

// Trava de segurança: o documento e a moldura do app nunca ficam rolados (só as áreas internas rolam).
// Se algo (foco, teclado, mudança de tamanho da janela) deslocar a tela, ela volta ao lugar.
function desfazerRolagem() {
  if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
  ['app', 'tela'].forEach((id) => { const el = document.getElementById(id); if (el && el.scrollTop) el.scrollTop = 0; });
}
window.addEventListener('scroll', desfazerRolagem, { passive: true });
window.addEventListener('resize', desfazerRolagem);
if (window.visualViewport) window.visualViewport.addEventListener('resize', desfazerRolagem);

// Teclado virtual: Enter fecha; tocar fora, arrastar ou voltar também fecham (ver teclado.js).
ligarTeclado();
ligarTecladoValor(); // campos em reais usam o teclado de valores do app

// Campos em reais: formata enquanto digita, da direita para a esquerda. Roda antes dos ouvintes das telas.
document.addEventListener('input', (e) => {
  const t = e.target;
  if (!t.matches || !t.matches('.campo-reais input')) return;
  const novo = mascaraReais(t.value);
  if (novo === t.value) return; // já formatado (o teclado do app já pôs o cursor no lugar)
  const depois = soDigitos(t.value.slice(t.selectionEnd ?? t.value.length)).length;
  t.value = novo;
  const pos = posicaoCursor(novo, depois);
  t.setSelectionRange(pos, pos);
}, true);

// Textos grandes crescem com o conteúdo (o usuário não redimensiona).
function ajustarAltura(t) {
  t.style.height = 'auto';
  t.style.height = t.scrollHeight + (t.offsetHeight - t.clientHeight) + 'px';
}
document.addEventListener('input', (e) => { if (e.target.tagName === 'TEXTAREA') ajustarAltura(e.target); });
new MutationObserver(() => document.querySelectorAll('#app textarea').forEach(ajustarAltura))
  .observe(document.getElementById('app'), { childList: true, subtree: true });

// Segurar o dedo não abre o menu do navegador (abrir link em nova aba, baixar imagem etc.),
// exceto nos campos de digitação, onde o menu serve para copiar e colar.
document.addEventListener('contextmenu', (e) => {
  if (!e.target.closest('input, textarea, [contenteditable="true"]')) e.preventDefault();
});

// Puxar para recarregar: o documento não rola, então o gesto do Chrome não existe; este o substitui.
// Vale quando a área rolável tocada está no topo e não há folha ou carregamento abertos.
(function puxarParaRecarregar() {
  // Resistência progressiva: cada pixel do dedo vale menos que o anterior. O avanço é
  // 1 - e^(-d/RESISTENCIA) e recarrega a partir de PRONTO, o que pede uns 290 px de dedo
  // (antes, 90 px em linha reta), para não recarregar sem querer.
  const RESISTENCIA = 180;
  const PRONTO = 0.8;
  const avanco = (d) => 1 - Math.exp(-d / RESISTENCIA);
  const ind = document.createElement('div');
  ind.className = 'puxar';
  ind.setAttribute('aria-hidden', 'true');
  // O mesmo desenho do "Carregando" (dente com engrenagem), no mesmo tamanho.
  ind.innerHTML = ICONE_CARREGANDO;
  // Janela fixa na tela inteira com máscara: nos 20 px de cima o desenho vai sumindo, para a entrada
  // pelo topo (logo abaixo da barra de notificações) não mostrar a borda cortada.
  const janela = document.createElement('div');
  janela.className = 'puxar-janela';
  janela.setAttribute('aria-hidden', 'true');
  janela.appendChild(ind);
  document.body.appendChild(janela);
  const fundo = document.createElement('div');
  fundo.className = 'puxar-fundo';
  fundo.setAttribute('aria-hidden', 'true');
  document.body.appendChild(fundo);
  let y0 = null;
  let xPuxar = 0;
  let dy = 0;
  let ocupado = false;

  const rolavel = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const o = getComputedStyle(n).overflowY;
      if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n;
    }
    return null;
  };
  // O dente com a engrenagem desce do topo da tela e a engrenagem gira aos poucos com a puxada
  // (uma volta inteira até o ponto de recarregar). Ele anda só até 75% do caminho; no finalzinho
  // da puxada pula para o centro da tela, como um ímã, e só recarrega se o dedo for solto com ele
  // lá. Voltando a puxada, ele se solta. Ao soltar, o "Carregando" aparece no mesmo lugar, com a
  // engrenagem na mesma posição (volta inteira = 0°), e ela passa a girar sozinha.
  const engrenagem = () => ind.querySelector('.eng');
  let preso = false;
  const posicionar = (d, solto) => {
    const p = Math.min(avanco(d) / PRONTO, 1);
    const agoraPreso = p >= 1 && !solto ? true : solto ? preso && d > 0 : false;
    if (agoraPreso !== preso) {
      // Pulo para o centro (ou de volta) com um leve "passar do ponto".
      ind.classList.add('pulando');
      clearTimeout(ind._pulo);
      ind._pulo = setTimeout(() => ind.classList.remove('pulando'), 280);
      if (agoraPreso && navigator.vibrate) navigator.vibrate(12);
    }
    preso = agoraPreso;
    ind.classList.toggle('solto', solto);
    ind.classList.toggle('pronto', preso);
    const alto = ind.offsetHeight;
    const centro = window.innerHeight / 2 - alto / 2;
    const topo = -alto - 8;
    const y = preso ? centro : topo + (centro - topo) * 0.75 * p;
    ind.style.transform = `translateY(${y}px)`;
    ind.style.opacity = d > 8 ? '1' : '0';
    fundo.classList.toggle('solto', solto);
    fundo.style.opacity = String(preso ? 1 : p * 0.85);
    // A barra de notificações escurece junto com o fundo (o "Carregando" assume ao recarregar).
    if (!document.querySelector('.carregando')) escurecerBarraStatus(preso ? 1 : p * 0.85);
    engrenagem().style.transform = `rotate(${360 * (preso ? 1 : p)}deg)`;
  };
  const DEDO_PRONTO = -RESISTENCIA * Math.log(1 - PRONTO);
  // Só nas telas principais com dados que mudam: Ordens de Serviço, Clientes e Estatísticas.
  const TELAS = /^(os|clientes|estatisticas)$/;

  document.addEventListener('touchstart', (e) => {
    y0 = null;
    if (ocupado || e.touches.length !== 1) return;
    if (document.querySelector('.folha-fundo:not(.fechando), .carregando, .filtros-fundo')) return;
    if (!TELAS.test(rotaAtual().caminho)) return;
    // Com os quadros do resumo compactos, puxar no topo expande os quadros (não recarrega).
    if (document.querySelector('.resumo.compacto')) return;
    // Título, resumo e busca também rolam a lista (data-rola-lista): vale a posição dela.
    const area = e.target.closest('[data-rola-lista]') ? document.querySelector('main.lista') : rolavel(e.target);
    if (area && area.scrollTop > 0) return;
    y0 = e.touches[0].clientY;
    xPuxar = e.touches[0].clientX;
    dy = 0;
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (y0 === null) return;
    // Gesto mais de lado que para baixo é a troca de tela, não puxar para recarregar.
    const lado = Math.abs(e.touches[0].clientX - xPuxar);
    if (lado > 10 && lado > e.touches[0].clientY - y0) { y0 = null; posicionar(0, true); return; }
    dy = Math.max(0, e.touches[0].clientY - y0);
    posicionar(dy, false);
  }, { passive: true });

  document.addEventListener('touchend', async () => {
    if (y0 === null) return;
    y0 = null;
    if (!preso) { posicionar(0, true); return; }
    ocupado = true;
    posicionar(DEDO_PRONTO, true);
    ind.classList.add('recarregando');
    fundo.classList.add('recarregando'); // o "Carregando" assume com o mesmo fundo
    try {
      await carregarDados();
    } finally {
      preso = false;
      posicionar(0, false); // volta escondido para o topo, sem animar
      ind.classList.remove('recarregando');
      fundo.classList.remove('recarregando');
      ocupado = false;
    }
  });
})();

// Deslizar o dedo para o lado nas telas principais passa para a tela vizinha da barra de baixo.
// A tela acompanha o dedo, com a vizinha (como estava ao sair dela) aparecendo ao lado; soltando
// depois de 1/4 da largura (ou num gesto rápido) troca de tela, senão volta ao lugar. Na primeira
// e na última tela, o arraste tem resistência.
(function deslizarEntreAbas() {
  const BORDA = 24; // perto das bordas fica o gesto de voltar do Android
  let x0 = null;
  let y0 = 0;
  let t0 = 0;
  let dx = 0;
  let modo = null; // null: ainda decidindo; 'lado': arrastando; 'nada': é rolagem
  let tela = null;
  let barra = null;
  let indice = -1;
  let largura = 0;
  let previas = new Map(); // índice da vizinha → elemento com a tela dela

  const rolaDeLado = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const o = getComputedStyle(n).overflowX;
      if ((o === 'auto' || o === 'scroll') && n.scrollWidth > n.clientWidth + 1) return true;
    }
    return false;
  };

  /** Desenha a vizinha (como estava ao sair dela) ao lado da tela atual, sem mexer no histórico. */
  function previa(i) {
    if (previas.has(i)) return previas.get(i);
    const m = memoriaAbas.get(i);
    const [caminho, q = ''] = (m ? m.rota : ABAS[i]).split('?');
    const div = document.createElement('div');
    div.className = 'previa-aba';
    div.setAttribute('aria-hidden', 'true');
    raiz().appendChild(div);
    if (m && m.compacto) div.dataset.manterCompacto = '1';
    renderizarEm(caminho, new URLSearchParams(q), div);
    delete div.dataset.manterCompacto;
    const t = div.querySelector(':scope > .tela');
    if (t && m) aplicarRolagem(t, m.tops);
    previas.set(i, div);
    return div;
  }
  function limparPrevias() {
    previas.forEach((d) => d.remove());
    previas = new Map();
  }

  const mover = (x) => {
    tela.classList.toggle('tela-lado', !!x);
    tela.style.transform = x ? `translateX(${x}px)` : '';
    if (barra) {
      barra.style.transform = x ? `translateX(${-x}px)` : '';
      // O quadro de destaque acompanha o dedo rumo à aba vizinha.
      barra.style.setProperty('--aba', String(Math.min(ABAS.length - 1, Math.max(0, indice - x / largura))));
    }
    const vizinha = x < 0 ? indice + 1 : x > 0 ? indice - 1 : -1;
    previas.forEach((d, i) => { if (i !== vizinha) d.style.visibility = 'hidden'; });
    if (vizinha >= 0 && vizinha < ABAS.length) {
      const d = previa(vizinha);
      d.style.visibility = '';
      d.style.transform = `translateX(${x < 0 ? x + largura : x - largura}px)`;
    }
  };

  document.addEventListener('touchstart', (e) => {
    x0 = null;
    if (e.touches.length !== 1) return;
    indice = indiceAba(rotaAtual().caminho);
    if (indice < 0) return;
    if (document.querySelector('.folha-fundo:not(.fechando), .carregando, .filtros-fundo, .tela-saindo, .previa-aba')) return;
    const t = e.touches[0];
    if (t.clientX < BORDA || t.clientX > window.innerWidth - BORDA) return;
    if (e.target.closest('input, textarea, select, .barra') || rolaDeLado(e.target)) return;
    // Com alterações não salvas (Perfil), deslizar não troca de tela: as abas perguntam antes de sair.
    if (temAlteracoes()) return;
    tela = raiz().querySelector(':scope > .tela');
    if (!tela) return;
    barra = tela.querySelector('.barra');
    largura = raiz().clientWidth;
    x0 = t.clientX;
    y0 = t.clientY;
    t0 = performance.now();
    dx = 0;
    modo = null;
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (x0 === null) return;
    const t = e.touches[0];
    const mx = t.clientX - x0;
    const my = t.clientY - y0;
    if (modo === null) {
      if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
      modo = Math.abs(mx) > Math.abs(my) * 1.2 ? 'lado' : 'nada';
      if (modo === 'nada') { x0 = null; return; }
      x0 = t.clientX; // começa do ponto em que o gesto foi reconhecido (sem salto)
      guardarRolagem(); // a tela atual fica lembrada, caso a troca aconteça
    }
    e.preventDefault();
    dx = t.clientX - x0;
    const semVizinha = (dx > 0 && indice === 0) || (dx < 0 && indice === ABAS.length - 1);
    mover(semVizinha ? dx * 0.25 : dx);
  }, { passive: false });

  const soltar = () => {
    if (x0 === null || modo !== 'lado') { x0 = null; return; }
    x0 = null;
    const rapido = Math.abs(dx) > 40 && Math.abs(dx) / Math.max(1, performance.now() - t0) > 0.35;
    const destino = dx < 0 ? indice + 1 : indice - 1;
    if ((Math.abs(dx) > largura / 4 || rapido) && destino >= 0 && destino < ABAS.length) {
      limparPrevias(); // a tela de verdade continua o movimento do mesmo ponto
      irParaAba(destino, dx);
      return;
    }
    // Volta ao lugar (a vizinha volta junto para fora).
    const atual = Number((tela.style.transform.match(/-?[\d.]+/) || [0])[0]);
    const vizinha = previas.get(atual < 0 ? indice + 1 : indice - 1);
    mover(0);
    if (!atual || matchMedia('(prefers-reduced-motion: reduce)').matches) { limparPrevias(); return; }
    const op = { duration: 200, easing: CURVA };
    const t = tela;
    t.classList.add('tela-lado');
    const a = t.animate([{ transform: `translateX(${atual}px)` }, { transform: 'none' }], op);
    if (barra) {
      barra.animate([{ transform: `translateX(${-atual}px)` }, { transform: 'none' }], op);
      const marca = barra.querySelector('.barra-marca');
      const de = Math.min(ABAS.length - 1, Math.max(0, indice - atual / largura));
      if (marca) marca.animate([{ transform: `translateX(${de * 100}%)` }, { transform: `translateX(${indice * 100}%)` }], op);
    }
    if (vizinha) {
      const fora = atual < 0 ? largura : -largura;
      vizinha.style.visibility = '';
      vizinha.style.transform = `translateX(${fora}px)`;
      vizinha.animate([{ transform: `translateX(${atual + fora}px)` }, { transform: `translateX(${fora}px)` }], op);
    }
    a.onfinish = a.oncancel = () => { t.classList.remove('tela-lado'); limparPrevias(); };
  };
  document.addEventListener('touchend', soltar, { passive: true });
  document.addEventListener('touchcancel', soltar, { passive: true });
})();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  // Quando uma versão nova do app assume (service worker novo), recarrega uma vez para usá-la já,
  // em vez de só na próxima abertura. Na primeira instalação não há versão anterior: não recarrega.
  const tinhaVersao = !!navigator.serviceWorker.controller;
  let recarregou = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!tinhaVersao || recarregou) return;
    recarregou = true;
    location.reload();
  });
}

iniciar();
