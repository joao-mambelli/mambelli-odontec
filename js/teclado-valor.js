/**
 * Teclado do app para números: no lugar do teclado do celular (os campos têm inputmode="none") sobe
 * este teclado, com Limpar, o valor e Pronto na barra. Dois modos:
 * - valor (.campo-reais input): 0–9, "00" e apagar; o valor enche da direita para a esquerda (máscara de
 *   regras.js);
 * - quantidade (.campo-qtd input): 0–9 e apagar, sem "00"; número inteiro de até 4 dígitos. A primeira tecla
 *   começa um número novo. Vazio ou 0 vira 1 ao sair do campo;
 * - dígitos (input[data-teclado]: CNPJ, telefone, CEP e ano): 0–9 e apagar, sem "00"; cada tecla entra no fim e o
 *   campo recebe a máscara do tipo (regras.js).
 * Nos dois, o cursor fica sempre depois do número (não dá para mudar a posição nem selecionar).
 *
 * Fecha como o teclado normal: Pronto, tocar fora, arrastar (teclado.js tira o foco) e o "voltar" do
 * Android (o teclado é um popup com entrada no histórico, ver registrarPopup).
 */
import { registrarPopup } from './ui.js';
import { mascaraReais, mascaraCnpj, mascaraTelefone, mascaraCep, soDigitos } from './regras.js';

/** Campos de dígitos: data-teclado="<tipo>" no input escolhe a máscara. */
const MASCARA_DIGITOS = { cnpj: mascaraCnpj, telefone: mascaraTelefone, cep: mascaraCep, ano: (d) => soDigitos(d).slice(0, 4) };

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

const digitos = (s) => String(s || '').replace(/\D/g, '').replace(/^0+/, '');

function apertar(tecla) {
  if (tecla === 'pronto') { fechar(); return; }
  if (!alvo || !alvo.isConnected) { fechar(); return; }
  if (modo === 'digitos') {
    let d = soDigitos(alvo.value);
    if (tecla === 'limpar') d = '';
    else if (tecla === 'apagar') d = d.slice(0, -1);
    else d += tecla;
    const novo = MASCARA_DIGITOS[alvo.dataset.teclado](d);
    if (soDigitos(novo).length < d.length) return; // já está completo
    alvo.value = novo;
  } else if (modo === 'qtd') {
    const base = substituir ? '' : String(Math.floor(Number(String(alvo.value).replace(',', '.')) || 0) || '');
    let d = base;
    if (tecla === 'limpar') d = '';
    else if (tecla === 'apagar') d = base.slice(0, -1);
    else d = (base + tecla).replace(/^0+(?=\d)/, '');
    if (d.length > 4) return;
    substituir = false;
    alvo.value = d;
  } else {
    let d = digitos(alvo.value);
    if (tecla === 'limpar') d = '';
    else if (tecla === 'apagar') d = d.slice(0, -1);
    else d = (d + tecla).replace(/^0+/, '');
    if (d.length > 11) return; // limite da máscara
    alvo.value = mascaraReais(d);
  }
  alvo.setSelectionRange(alvo.value.length, alvo.value.length);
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

/** O cursor fica sempre depois do número: não dá para pôr o cursor em outro lugar nem selecionar. */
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
  // Toque, arraste ou toque longo dentro do campo não tiram o cursor do fim.
  const prenderCursor = () => {
    const el = document.activeElement;
    if (ehCampoValor(el)) cursorNoFim(el);
  };
  document.addEventListener('selectionchange', prenderCursor);
  ['pointerup', 'mouseup', 'keyup', 'select'].forEach((ev) => document.addEventListener(ev, () => requestAnimationFrame(prenderCursor), true));
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!ehCampoValor(el)) return;
    if (el.getAttribute('inputmode') !== 'none') el.setAttribute('inputmode', 'none');
    abrir(el);
  });
  // Ao sair do campo: se o foco foi para outro campo de número, o teclado só troca de alvo.
  document.addEventListener('focusout', (e) => {
    if (!ehCampoValor(e.target)) return;
    corrigirQtd(e.target);
    setTimeout(() => {
      if (ehCampoValor(document.activeElement)) return;
      if (alvo && alvo.isConnected && document.activeElement === alvo) return;
      fechar();
    }, 0);
  });
}
