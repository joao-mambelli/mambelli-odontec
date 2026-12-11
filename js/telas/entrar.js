/**
 * Primeiro acesso: login com a conta Google, uma vez no celular (fica guardado). Se a conta não tem acesso
 * (as regras do Firestore recusam a leitura), mostra o e-mail dela e o botão para entrar com outra conta.
 */
import { esc } from '../ui.js';

const ICONE_PESSOA = '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#0F5F5F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>';

/** contaErrada: e-mail da conta sem acesso (ou ''). mensagem: erro do login (ou ''). aoEntrar(trocar): abre o login. */
export function telaEntrar(raiz, { contaErrada = '', mensagem = '', aoEntrar }) {
  raiz.innerHTML = `<div class="tela tela-centro tela-entrar">
    <div class="selo-chave">${ICONE_PESSOA}</div>
    <h1 class="titulo-centro">Mambelli Odontec</h1>
    ${contaErrada
      ? `<div role="alert" class="aviso aviso-erro">A conta ${esc(contaErrada)} não tem acesso a este aplicativo. Entre com a conta autorizada.</div>
        <button type="button" class="btn btn-primario btn-entrar" data-entrar>Entrar com outra conta</button>`
      : `<p class="texto-centro texto-entrar">Entre com a sua conta Google. O login é pedido só uma vez e fica guardado neste celular.</p>
        ${mensagem ? `<div role="alert" class="aviso aviso-erro">${esc(mensagem)}</div>` : ''}
        <button type="button" class="btn btn-primario btn-entrar" data-entrar>Entrar com o Google</button>`}
  </div>`;
  raiz.querySelector('[data-entrar]').addEventListener('click', () => aoEntrar(!!contaErrada));
  document.title = 'Mambelli Odontec';
}
