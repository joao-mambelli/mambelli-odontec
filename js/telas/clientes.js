/** Telas 6. Clientes e 11. Clientes excluídos. */
import * as dados from '../dados.js';
import { tentar } from '../app.js';
import { esc, icone, cabecalho, barraInferior, aviso, pegarAviso } from '../ui.js';
import { normalizar, soDigitos } from '../regras.js';
import { redesenharMantendo } from './comum.js';

const estado = { busca: '' };
/** Volta a busca ao começo (tocar de novo na aba Clientes). */
export function zerarClientes() { estado.busca = ''; }

export function telaClientes({ raiz }) {
  const avisoTexto = pegarAviso();
  const clientes = dados.clientesAtivos().map((c) => {
    const equips = dados.equipamentosDoCliente(c.ID);
    let vencidas = 0, vencendo = 0;
    equips.forEach((e) => {
      const s = dados.status(e.ID).codigo;
      if (s === 'vencida') vencidas += 1;
      if (s === 'vencendo') vencendo += 1;
    });
    return { c, equips, nOS: dados.osDoCliente(c.ID).length, vencidas, vencendo };
  }).sort((a, b) => b.vencidas - a.vencidas || b.vencendo - a.vencendo || a.c.Nome.localeCompare(b.c.Nome, 'pt-BR'));

  function filtrados() {
    const q = normalizar(estado.busca);
    const qd = soDigitos(estado.busca);
    if (!q) return clientes;
    return clientes.filter(({ c }) => normalizar(c.Nome).includes(q) || (qd.length >= 3 && soDigitos(c.CNPJ).includes(qd)));
  }

  function itensHtml() {
    const itens = filtrados();
    if (!itens.length) return `<p class="vazio">${clientes.length ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado.'}</p>`;
    return itens.map(({ c, equips, nOS, vencidas, vencendo }) => `<a href="#/cliente/${esc(c.ID)}" class="cartao cartao-cliente">
      <div class="cartao-cliente-textos">
        <span class="nome">${esc(c.Nome)}</span>
        <span class="sub">Equipamentos: ${equips.length}</span>
        <span class="sub">Ordens de serviço: ${nOS}</span>
      </div>
      <div class="indicadores">
        ${vencidas ? `<span class="ind ind-vencida" title="${vencidas} ${vencidas === 1 ? 'vencida' : 'vencidas'}" aria-label="${vencidas} ${vencidas === 1 ? 'vencida' : 'vencidas'}">${vencidas}</span>` : ''}
        ${vencendo ? `<span class="ind ind-vencendo" title="${vencendo} vencendo" aria-label="${vencendo} vencendo">${vencendo}</span>` : ''}
      </div>
      ${icone.seta()}
    </a>`).join('');
  }

  raiz.innerHTML = `<div class="tela">
    <header class="cab-principal">
      <h1>Clientes</h1>
      <div class="cab-botoes">
        <a href="#/clientes/excluidos" class="btn-quadrado" aria-label="Clientes excluídos">${icone.lixeira(20)}</a>
        <a href="#/clientes/novo" class="btn-quadrado btn-quadrado-primario" aria-label="Novo cliente">${icone.mais()}</a>
      </div>
    </header>
    <div class="bloco-busca">
      <label for="busca-cli" class="so-leitor">Buscar cliente ou CNPJ</label>
      <div class="busca">${icone.busca()}<input id="busca-cli" type="search" placeholder="Buscar cliente ou CNPJ" value="${esc(estado.busca)}" autocomplete="off"></div>
      <div class="legenda">
        <span>${clientes.length} ${clientes.length === 1 ? 'cliente' : 'clientes'}</span>
        <span class="legenda-cores">
          <span><span class="quadradinho ind-vencida" aria-hidden="true"></span>vencidas</span>
          <span><span class="quadradinho ind-vencendo" aria-hidden="true"></span>vencendo</span>
        </span>
      </div>
    </div>
    ${aviso(avisoTexto)}
    <main class="lista">${itensHtml()}</main>
    ${barraInferior('clientes')}
  </div>`;
  raiz.querySelector('#busca-cli').addEventListener('input', (e) => {
    estado.busca = e.target.value;
    raiz.querySelector('main').innerHTML = itensHtml();
  });
  return { pai: 'clientes' };
}

export function telaClientesExcluidos({ raiz }) {
  let avisoTexto = '';

  function desenhar() {
    const itens = dados.clientesExcluidos().slice().sort((a, b) => String(b.ExcluidoEm).localeCompare(String(a.ExcluidoEm)));
    raiz.innerHTML = `<div class="tela">
      ${cabecalho('Clientes excluídos', { voltar: 'Voltar para clientes', tituloH1: true })}
      <p class="intro">Restaurar traz o cliente de volta com os equipamentos e OS excluídos junto com ele.</p>
      ${aviso(avisoTexto)}
      <main class="lista">
        ${itens.length ? itens.map((c) => {
          const nEq = dados.todosEquipamentos().filter((e) => e.ExcluidoComCliente === c.ID).length;
          const nMan = dados.todasOS().filter((o) => o.ExcluidoComCliente === c.ID).length;
          return `<div class="cartao item-lixeira">
            <div class="item-lixeira-textos">
              <span class="t">${esc(c.Nome)}</span>
              <span class="d">${esc(juntos(nEq, nMan))}</span>
              <span class="e">Excluído em ${esc(String(c.ExcluidoEm).slice(0, 10))}</span>
            </div>
            <button type="button" class="btn-restaurar" data-restaurar="${esc(c.ID)}" data-eq="${nEq}" data-man="${nMan}">Restaurar</button>
          </div>`;
        }).join('') : '<p class="vazio">Nenhum cliente excluído.</p>'}
      </main>
    </div>`;
    raiz.querySelectorAll('[data-restaurar]').forEach((b) => b.addEventListener('click', async () => {
      const ok = await tentar(() => dados.executar('restaurarCliente', { id: b.dataset.restaurar }));
      if (ok) {
        const nEq = Number(b.dataset.eq), nMan = Number(b.dataset.man);
        avisoTexto = nEq || nMan ? 'Cliente, ' + juntos(nEq, nMan, true) + ' restaurados.' : 'Cliente restaurado.';
        redesenharMantendo(raiz, desenhar);
      }
    }));
  }

  desenhar();
  return { pai: 'clientes' };
}

function juntos(nEq, nMan, curto = false) {
  const partes = [];
  if (nEq) partes.push(nEq + (nEq === 1 ? ' equipamento' : ' equipamentos'));
  if (nMan) partes.push(nMan + (nMan === 1 ? ' ordem de serviço' : ' ordens de serviço'));
  if (!partes.length) return 'Só o cliente';
  if (curto) return partes.join(' e ');
  // Concordância: só ordens de serviço → feminino; com equipamento → masculino.
  const feminino = !nEq;
  const plural = nEq + nMan > 1;
  const palavra = 'excluíd' + (feminino ? 'a' : 'o') + (plural ? 's' : '');
  return partes.join(' e ') + ' ' + palavra + ' junto';
}

