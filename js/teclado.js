/**
 * Teclado virtual: fecha fácil.
 * - A tecla Enter dos campos de uma linha vira "concluído" (fecha o teclado) em vez de "próximo campo".
 * - Com um campo de texto em foco, o teclado fecha e o campo perde o foco quando o usuário:
 *   toca fora do campo, arrasta o dedo (mesmo em cima do próprio campo) ou faz o gesto/botão de voltar
 *   (o Android fecha o teclado sozinho; percebemos pela tela que volta a crescer e tiramos o foco).
 * - Campos com a classe "maiusc" ficam em caixa alta: o teclado já abre em maiúsculas e o que for
 *   digitado em minúsculas vira maiúscula (o CSS também mostra tudo em caixa alta).
 */

const SEM_TECLADO = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image', 'hidden', 'date', 'time', 'datetime-local', 'month', 'week']);

export function ehCampoTexto(el) {
  if (!el || el === document.body) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA') return !el.readOnly && !el.disabled;
  if (el.tagName === 'INPUT') return !SEM_TECLADO.has((el.type || 'text').toLowerCase()) && !el.readOnly && !el.disabled;
  return false;
}

function campoEmFoco() {
  const el = document.activeElement;
  return ehCampoTexto(el) ? el : null;
}

export function fecharTeclado() {
  const el = campoEmFoco();
  if (el) el.blur();
}

const ARRASTO_MIN = 10; // px: menos que isso é toque, não arrasto

/** Passa o valor do campo para caixa alta sem mexer no cursor (as letras do português não mudam de tamanho). */
function passarParaMaiusculas(el) {
  const v = el.value;
  const novo = v.toLocaleUpperCase('pt-BR');
  if (novo === v || novo.length !== v.length) return;
  const ini = el.selectionStart;
  const fim = el.selectionEnd;
  el.value = novo;
  if (ini !== null && document.activeElement === el) el.setSelectionRange(ini, fim);
}

const ehMaiusc = (el) => !!(el && el.classList && el.classList.contains('maiusc'));

export function ligarTeclado() {
  // Enter = concluído nos campos de uma linha (textarea continua quebrando linha).
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el.tagName === 'INPUT' && ehCampoTexto(el) && !el.hasAttribute('enterkeyhint')) el.setAttribute('enterkeyhint', 'done');
    if (ehMaiusc(el) && !el.hasAttribute('autocapitalize')) el.setAttribute('autocapitalize', 'characters');
  });
  // Caixa alta: na fase de captura, antes dos ouvintes das telas (que já leem o valor em maiúsculas).
  // Durante a composição do teclado (sugestões do Gboard) o valor não é trocado, para não duplicar letras;
  // a troca acontece quando a composição termina.
  document.addEventListener('input', (e) => {
    if (ehMaiusc(e.target) && !e.isComposing) passarParaMaiusculas(e.target);
  }, true);
  document.addEventListener('compositionend', (e) => {
    const el = e.target;
    if (!ehMaiusc(el) || el.value === el.value.toLocaleUpperCase('pt-BR')) return;
    passarParaMaiusculas(el);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    const el = e.target;
    if (el.tagName !== 'INPUT' || !ehCampoTexto(el)) return;
    // Dentro de <form> (tela da chave) o Enter ainda envia; nos demais só fecha o teclado.
    if (!el.form) e.preventDefault();
    el.blur();
  });

  // Toque fora do campo em foco. Usa o click (e não o início do toque) para o teclado só fechar depois
  // que o toque escolheu o alvo: assim o botão tocado não sai de baixo do dedo quando a tela cresce.
  // Tocar em outro campo de texto só passa o foco para ele (o teclado continua aberto).
  document.addEventListener('click', (e) => {
    const el = campoEmFoco();
    if (!el) return;
    const alvo = e.target;
    if (alvo === el || el.contains(alvo) || ehCampoTexto(alvo)) return;
    const caixa = el.closest && el.closest('.campo-reais, .campo-qtd');
    if (caixa && caixa.contains(alvo)) return; // R$, lápis ou unidade do próprio campo
    if (alvo.closest && alvo.closest('[data-teclado-proprio]')) return; // teclado de valores do app
    // Rótulo (nome) do próprio campo conta como fora: fecha, e o rótulo não devolve o foco ao campo.
    const rot = alvo.closest && alvo.closest('label');
    if (rot && rot.control === el) e.preventDefault();
    el.blur();
  }, true);

  // Arrastar o dedo em qualquer lugar (inclusive sobre o campo) fecha o teclado.
  let x0 = null;
  let y0 = null;
  document.addEventListener('touchstart', (e) => {
    if (!campoEmFoco() || e.touches.length !== 1 || (e.target.closest && e.target.closest('[data-teclado-proprio]'))) { x0 = null; return; }
    x0 = e.touches[0].clientX;
    y0 = e.touches[0].clientY;
  }, { passive: true, capture: true });
  document.addEventListener('touchmove', (e) => {
    if (x0 === null) return;
    const t = e.touches[0];
    if (Math.abs(t.clientX - x0) < ARRASTO_MIN && Math.abs(t.clientY - y0) < ARRASTO_MIN) return;
    x0 = null;
    fecharTeclado();
  }, { passive: true, capture: true });

  // Gesto/botão de voltar com o teclado aberto: o Android fecha o teclado sem avisar a página, e o campo
  // continuaria em foco. Percebemos o teclado fechando pela área visível que volta a crescer.
  const vv = window.visualViewport;
  if (vv) {
    let cheia = vv.height; // altura sem teclado
    let aberto = false;
    vv.addEventListener('resize', () => {
      const h = vv.height;
      if (!campoEmFoco()) { aberto = false; cheia = h; return; }
      if (h > cheia) cheia = h;
      if (h < cheia - 120) { aberto = true; return; }
      if (aberto && h >= cheia - 60) { aberto = false; fecharTeclado(); }
    });
    window.addEventListener('orientationchange', () => { aberto = false; cheia = 0; setTimeout(() => { cheia = vv.height; }, 400); });
  }
}
