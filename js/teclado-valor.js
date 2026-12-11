/**
 * Teclado do app para números: no lugar do teclado do celular (os campos têm inputmode="none") sobe
 * este teclado, com Limpar, o valor e Pronto na barra. Dois modos:
 * - valor (.campo-reais input): 0–9, "00" e apagar; o valor enche da direita para a esquerda (máscara de
 *   regras.js);
 * - quantidade (.campo-qtd input): 0–9 e apagar, sem "00"; número inteiro de até 4 dígitos. A primeira tecla
 *   começa um número novo. Vazio ou 0 vira 1 ao sair do campo;
 * - dígitos (input[data-teclado]: CNPJ, telefone, CEP, ano e Nº do endereço): 0–9 e apagar, sem "00"; cada tecla entra no fim e o
 *   campo recebe a máscara do tipo (regras.js).
 * Ao tocar no campo para abrir o teclado, o cursor vai para o fim. Com o teclado aberto, tocar de novo no campo
 * muda a posição do cursor (ou seleciona): a tecla entra ali, "apagar" apaga o dígito antes dele (ou o selecionado)
 * e a máscara é refeita mantendo o cursor depois do mesmo dígito.
 *
 * Fecha como o teclado normal: Pronto, tocar fora, arrastar (teclado.js tira o foco) e o "voltar" do
 * Android (o teclado é um popup com entrada no histórico, ver registrarPopup).
 */
import { registrarPopup } from './ui.js';
import { ehCampoTexto } from './teclado.js';
import {
  mascaraReais, mascaraCnpj, mascaraTelefone, mascaraCep, soDigitos, teclarDigitos, posicaoCursor,
} from './regras.js';

/** Campos de dígitos: data-teclado="<tipo>" no input escolhe a máscara. */
const MASCARA_DIGITOS = {
  cnpj: mascaraCnpj, telefone: mascaraTelefone, cep: mascaraCep, ano: (d) => soDigitos(d).slice(0, 4), numero: (d) => soDigitos(d).slice(0, 6),
};

const TECLAS = {
  valor: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'apagar'],
  qtd: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'apagar'],
  digitos: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'apagar'],
};
const ICONE_APAGAR = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="M17 9l-6 6M11 9l6 6"/></svg>';
const SELETOR = '.campo-reais, .campo-qtd';

let painel = null;
let alvo = null;
let modo = '';
let substituir = false;
let soltar = null;
let esconderDepois = 0;

const modoDe = (el) => (el && el.tagName === 'INPUT' && el.closest
  ? (MASCARA_DIGITOS[el.dataset.teclado] ? 'digitos' : el.closest('.campo-qtd') ? 'qtd' : el.closest('.campo-reais') ? 'valor' : '') : '');
export const ehCampoValor = (el) => !!modoDe(el);

function criarPainel() {
  painel = document.createElement('section');
  painel.id = 'teclado-valor';
  painel.className = 'teclado-valor';
  painel.dataset.tecladoProprio = '';
  painel.hidden = true;
  painel.innerHTML = `<div class="tv-barra">
      <button type="button" class="tv-limpar" data-tecla="limpar">Limpar</button>
      <span class="tv-valor" aria-live="polite"></span>
      <button type="button" class="tv-pronto" data-tecla="pronto">Pronto</button>
    </div>
    <div class="tv-teclas"></div>`;
  // As teclas não tomam o foco do campo (o cursor continua nele).
  painel.addEventListener('pointerdown', (e) => e.preventDefault());
  painel.addEventListener('mousedown', (e) => e.preventDefault());
  painel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tecla]');
    if (b && b.dataset.tecla) apertar(b.dataset.tecla);
  });
  document.body.appendChild(painel);
}

function montarTeclas(m) {
  painel.setAttribute('aria-label', m === 'qtd' ? 'Teclado de quantidade' : m === 'digitos' ? 'Teclado numérico' : 'Teclado de valores');
  painel.querySelector('.tv-teclas').innerHTML = TECLAS[m].map((k) => (k
    ? `<button type="button" class="tv-tecla${k === '00' || k === 'apagar' ? ' tv-escura' : ''}" data-tecla="${k}"${k === 'apagar' ? ' aria-label="Apagar"' : ''}>${k === 'apagar' ? ICONE_APAGAR : k}</button>`
    : '<span class="tv-vazia" aria-hidden="true"></span>')).join('');
}

function apertar(tecla) {
  if (tecla === 'pronto') { fechar(); return; }
  if (!alvo || !alvo.isConnected) { fechar(); return; }
  // Texto e seleção de onde a tecla parte. A quantidade começa um número novo na primeira tecla e, se o valor
  // guardado tiver casas decimais, passa a ser o número inteiro com o cursor no fim.
  let texto = alvo.value;
  let ini = alvo.selectionStart ?? texto.length;
  let fim = alvo.selectionEnd ?? texto.length;
  if (modo === 'qtd') {
    const inteiro = String(Math.floor(Number(String(texto).replace(',', '.')) || 0) || '');
    if (substituir || inteiro !== texto) {
      texto = substituir ? '' : inteiro;
      ini = texto.length;
      fim = texto.length;
    }
  }
  const { digitos: d, depois } = tecla === 'limpar' ? { digitos: '', depois: 0 } : teclarDigitos(texto, ini, fim, tecla);
  let novo;
  if (modo === 'digitos') {
    novo = MASCARA_DIGITOS[alvo.dataset.teclado](d);
    if (soDigitos(novo).length < d.length) return; // já está completo
  } else if (modo === 'qtd') {
    novo = d.replace(/^0+(?=\d)/, '');
    if (novo.length > 4) return;
    substituir = false;
  } else {
    const n = d.replace(/^0+/, '');
    if (n.length > 11) return; // limite da máscara
    novo = mascaraReais(n);
  }
  alvo.value = novo;
  const pos = posicaoCursor(novo, depois);
  alvo.setSelectionRange(pos, pos);
  alvo.dispatchEvent(new Event('input', { bubbles: true }));
  atualizarBarra();
}

function atualizarBarra() {
  if (!painel || !alvo) return;
  let txt = 'R$ ' + (alvo.value || '0,00');
  if (modo === 'digitos') txt = alvo.value || alvo.placeholder || '';
  else if (modo === 'qtd') {
    const unid = alvo.closest('.campo-qtd').querySelector('[data-unid-txt]');
    txt = (alvo.value || '0') + (unid ? ' ' + unid.textContent : '');
  }
  painel.querySelector('.tv-valor').textContent = txt;
}

function abrir(el) {
  if (!painel) criarPainel();
  const m = modoDe(el);
  if (m !== modo) { modo = m; montarTeclas(m); }
  alvo = el;
  substituir = m === 'qtd';
  cursorNoFim(el);
  atualizarBarra();
  if (!painel.classList.contains('aberto')) {
    clearTimeout(esconderDepois);
    painel.hidden = false;
    void painel.offsetHeight; // desenha fora da tela antes, para a subida animar
    painel.classList.add('aberto');
    document.body.classList.add('com-teclado-valor');
    document.documentElement.style.setProperty('--altura-teclado-valor', painel.offsetHeight + 'px');
    soltar = registrarPopup(() => fechar());
  }
  requestAnimationFrame(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }));
}

export function fechar() {
  if (!painel || !painel.classList.contains('aberto')) return;
  // Desce e depois some de vez (hidden), para leitores de tela e para não ocupar a tela.
  painel.classList.remove('aberto');
  clearTimeout(esconderDepois);
  const rapido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  esconderDepois = setTimeout(() => { if (!painel.classList.contains('aberto')) painel.hidden = true; }, rapido ? 0 : 260);
  document.body.classList.remove('com-teclado-valor');
  const el = alvo;
  alvo = null;
  const s = soltar;
  soltar = null;
  if (s) s();
  if (el && document.activeElement === el) el.blur();
}

let esperandoTeclado = null;

/** Espera o teclado do celular descer (a área visível cresce); no máximo 400 ms. */
function esperarTecladoDoCelularFechar() {
  return new Promise((ok) => {
    const vv = window.visualViewport;
    let feito = false;
    const fim = () => {
      if (feito) return;
      feito = true;
      if (vv) vv.removeEventListener('resize', aoMudar);
      ok();
    };
    const h0 = vv ? vv.height : 0;
    const aoMudar = () => { if (vv.height > h0 + 60) setTimeout(fim, 50); };
    if (vv) vv.addEventListener('resize', aoMudar);
    setTimeout(fim, 400);
  });
}

/** Cursor depois do número (ao abrir o teclado pelo toque no campo). */
function cursorNoFim(el) {
  const fim = el.value.length;
  if (el.selectionStart !== fim || el.selectionEnd !== fim) el.setSelectionRange(fim, fim);
}

/** Quantidade não aceita 0 nem vazio: volta para 1. */
function corrigirQtd(el) {
  if (modoDe(el) !== 'qtd' || !el.isConnected) return;
  if (Number(String(el.value).replace(',', '.')) > 0) return;
  el.value = '1';
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

export function ligarTecladoValor() {
  // Tocar no R$, no lápis ou na unidade do campo também abre o teclado (vale como tocar no próprio campo).
  document.addEventListener('click', (e) => {
    const caixa = e.target.closest && e.target.closest(SELETOR);
    if (!caixa || e.target.tagName === 'INPUT') return;
    const el = caixa.querySelector('input');
    if (el && !el.disabled && document.activeElement !== el) el.focus();
  });
  // O toque que abre o teclado deixa o cursor no fim: até o dedo sair da tela (ou, se o foco veio sem toque,
  // por um instante) o cursor é preso no fim. Depois disso, tocar no campo muda a posição do cursor.
  let dedoNaTela = false;
  let prender = null; // campo cujo cursor está preso no fim
  let soltarDepois = 0;
  const prenderCursor = () => {
    const el = document.activeElement;
    if (ehCampoValor(el) && el === prender) cursorNoFim(el);
  };
  const soltarCursor = () => requestAnimationFrame(() => { prenderCursor(); prender = null; });
  document.addEventListener('pointerdown', () => { dedoNaTela = true; }, true);
  ['pointerup', 'pointercancel'].forEach((ev) => document.addEventListener(ev, () => {
    dedoNaTela = false;
    if (prender) soltarCursor();
  }, true));
  document.addEventListener('focusin', (e) => {
    if (!ehCampoValor(e.target)) return;
    prender = e.target;
    clearTimeout(soltarDepois);
    if (!dedoNaTela) soltarDepois = setTimeout(() => { if (!dedoNaTela && prender === e.target) soltarCursor(); }, 350);
  }, true);
  document.addEventListener('focusout', (e) => { if (e.target === prender) prender = null; }, true);
  document.addEventListener('selectionchange', () => {
    prenderCursor();
    // Na quantidade, mudar o cursor de lugar desliga "a primeira tecla começa um número novo".
    const el = document.activeElement;
    if (modo === 'qtd' && el === alvo && el !== prender && (el.selectionStart !== el.value.length || el.selectionEnd !== el.value.length)) substituir = false;
  });
  ['mouseup', 'select'].forEach((ev) => document.addEventListener(ev, () => requestAnimationFrame(prenderCursor), true));
  // O Android não esconde um teclado já aberto quando o foco passa para um campo com inputmode="none": ele
  // continua aberto e troca para o tipo do campo (o numérico do celular, nos campos tel). Por isso, vindo de um
  // campo de texto (direto ou logo depois de sair dele, como ao tocar num rótulo), o campo larga o foco, o
  // teclado do celular desce e só então o foco volta e o teclado do app sobe.
  let saiuDoTexto = 0;
  document.addEventListener('focusout', (e) => {
    if (ehCampoTexto(e.target) && !ehCampoValor(e.target)) saiuDoTexto = Date.now();
  }, true);
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!ehCampoValor(el)) return;
    if (el.getAttribute('inputmode') !== 'none') el.setAttribute('inputmode', 'none');
    if (Date.now() - saiuDoTexto < 500 && matchMedia('(pointer: coarse)').matches) {
      saiuDoTexto = 0;
      esperandoTeclado = el;
      el.blur();
      esperarTecladoDoCelularFechar().then(() => {
        if (esperandoTeclado !== el) return;
        esperandoTeclado = null;
        const livre = !document.activeElement || document.activeElement === document.body;
        if (el.isConnected && !el.disabled && livre) el.focus({ preventScroll: true });
      });
      return;
    }
    abrir(el);
  });
  // Ao sair do campo: se o foco foi para outro campo de número, o teclado só troca de alvo.
  document.addEventListener('focusout', (e) => {
    if (!ehCampoValor(e.target) || esperandoTeclado === e.target) return;
    corrigirQtd(e.target);
    setTimeout(() => {
      if (ehCampoValor(document.activeElement)) return;
      if (alvo && alvo.isConnected && document.activeElement === alvo) return;
      fechar();
    }, 0);
  });
}
