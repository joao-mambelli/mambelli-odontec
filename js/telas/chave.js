/** Primeiro acesso: pede a chave de acesso uma vez e guarda no aparelho. */
import { guardarChave } from '../api.js';
import { esc, icone } from '../ui.js';

export function telaChave(raiz, mensagem, aoEntrar) {
  raiz.innerHTML = `<div class="tela tela-centro">
    <div class="selo-chave">${icone.chave()}</div>
    <h1 class="titulo-centro">Mambelli Odontec</h1>
    <p class="texto-centro">Digite a chave de acesso. Ela é pedida só uma vez e fica guardada neste celular.</p>
    ${mensagem ? `<div role="alert" class="aviso aviso-erro">${esc(mensagem)}</div>` : ''}
    <form class="form-chave" novalidate>
      <label for="chave" class="rot">Chave de acesso</label>
      <div class="campo-com-botao">
        <input id="chave" class="campo" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required>
        <button type="button" class="btn-mostrar" data-mostrar aria-pressed="false">Mostrar</button>
      </div>
      <button type="submit" class="btn btn-primario">Entrar</button>
    </form>
  </div>`;
  const campo = raiz.querySelector('#chave');
  raiz.querySelector('[data-mostrar]').addEventListener('click', (e) => {
    const mostrar = campo.type === 'password';
    campo.type = mostrar ? 'text' : 'password';
    e.currentTarget.textContent = mostrar ? 'Ocultar' : 'Mostrar';
    e.currentTarget.setAttribute('aria-pressed', String(mostrar));
  });
  raiz.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const chave = campo.value.trim();
    if (!chave) {
      campo.focus({ preventScroll: true });
      return;
    }
    guardarChave(chave);
    aoEntrar();
  });
}
