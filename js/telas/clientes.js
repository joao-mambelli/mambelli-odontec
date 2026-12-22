/** Telas 6. Clientes e 11. Clientes excluídos. */
import * as dados from '../dados.js';
import { executar } from '../acoes.js';
import { tentar, textoErro } from '../app.js';
import { esc, icone, cabecalho, barraInferior, aviso, pegarAviso, mostrarErro } from '../ui.js';
import { redesenharMantendo } from './comum.js';

const estado = { busca: '' };
/** Volta a busca ao começo (tocar de novo na aba Clientes). */
export function zerarClientes() { estado.busca = ''; }

const CARREGANDO_MAIS = '<div role="status" class="carregando-mais"><span class="gira-peq" aria-hidden="true"></span>Carregando mais clientes…</div>';

/**
 * Lista de clientes, 20 por vez (rolagem infinita): primeiro o vencimento mais próximo, depois o nome.
 * Os quadradinhos contam as validades vencidas e vencendo, guardadas no próprio cliente.
 */
export function telaClientes({ raiz }) {
  const avisoTexto = pegarAviso();
  let lista = dados.listaClientes(estado.busca.trim());
  let observador = null;
  let espera = null;
  let total = undefined;

  function cartao(c) {
    const { vencidas, vencendo } = dados.vencimentosCliente(c);
    return `<a href="#/cliente/${esc(c.ID)}" class="cartao cartao-cliente">
      <div class="cartao-cliente-textos">
        <span class="nome">${esc(c.Nome)}</span>
        <span class="sub">Equipamentos: ${c.nEquipamentos || 0}</span>
        <span class="sub">Ordens de serviço: ${c.nOS || 0}</span>
      </div>
      <div class="indicadores">
        ${vencidas ? `<span class="ind ind-vencida" title="${vencidas} ${vencidas === 1 ? 'vencida' : 'vencidas'}" aria-label="${vencidas} ${vencidas === 1 ? 'vencida' : 'vencidas'}">${vencidas}</span>` : ''}
        ${vencendo ? `<span class="ind ind-vencendo" title="${vencendo} vencendo" aria-label="${vencendo} vencendo">${vencendo}</span>` : ''}
      </div>
      ${icone.seta()}
    </a>`;
  }

  function itensHtml() {
    const itens = dados.itensClientes(lista);
    if (!itens.length) {
      if (!lista.iniciada || lista.carregando) return CARREGANDO_MAIS.replace('Carregando mais clientes…', 'Carregando…');
      return `<p class="vazio">${lista.busca ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado.'}</p>`;
    }
    return itens.map(cartao).join('') + (lista.fim ? '' : '<div class="fim-lista" aria-hidden="true"></div>' + CARREGANDO_MAIS);
  }

  const textoTotal = () => (typeof total === 'number' ? `${total} ${total === 1 ? 'cliente' : 'clientes'}` : '');

  function vigiarFim() {
    if (observador) observador.disconnect();
    const fimEl = raiz.querySelector('.fim-lista');
    if (!fimEl || !('IntersectionObserver' in window)) return;
    observador = new IntersectionObserver((entradas) => {
      if (entradas.some((x) => x.isIntersecting)) carregarMais();
    }, { rootMargin: '400px 0px' });
    observador.observe(fimEl);
  }

  function atualizarItens() {
    const el = raiz.querySelector('main');
    if (!el) return;
    el.innerHTML = itensHtml();
    vigiarFim();
  }

  async function carregarMais({ reler = false } = {}) {
    const alvo = lista;
    try {
      await dados.maisClientes(alvo, { reler });
    } catch (erro) {
      if (alvo === lista) mostrarErro(textoErro(erro));
      return;
    }
    if (alvo === lista && raiz.isConnected) atualizarItens();
  }

  function trocarLista() {
    lista = dados.listaClientes(estado.busca.trim());
    atualizarItens();
    if (!lista.iniciada || lista.versao !== dados.versaoDados()) carregarMais({ reler: lista.iniciada });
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
        <span data-total>${textoTotal()}</span>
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
    clearTimeout(espera);
    espera = setTimeout(trocarLista, 300);
  });
  vigiarFim();
  if (!lista.iniciada || lista.versao !== dados.versaoDados()) carregarMais({ reler: lista.iniciada });
  dados.totalClientes().then((n) => {
    total = n;
    const el = raiz.querySelector('[data-total]');
    if (el) el.textContent = textoTotal();
  });
  return { pai: 'clientes' };
}

export function telaClientesExcluidos({ raiz }) {
  let avisoTexto = '';

  function desenhar() {
    const itens = dados.excluidos('clientes');
    raiz.innerHTML = `<div class="tela">
      ${cabecalho('Clientes excluídos', { voltar: 'Voltar para clientes', tituloH1: true })}
      <p class="intro">Restaurar traz o cliente de volta com os equipamentos e OS excluídos junto com ele.</p>
      ${aviso(avisoTexto)}
      <main class="lista">
        ${itens.length ? itens.map((c) => {
          const junto = c.excluidosJunto || {};
          const nEq = junto.equipamentos || 0;
          const nMan = junto.os || 0;
          return `<div class="cartao item-lixeira">
            <div class="item-lixeira-textos">
              <span class="t">${esc(c.Nome)}</span>
              ${nEq || nMan ? `<span class="d">${esc(juntos(nEq, nMan))}</span>` : ''}
              <span class="e">Excluído em ${esc(String(c.ExcluidoEm).slice(0, 10))}</span>
            </div>
            <button type="button" class="btn-restaurar" data-restaurar="${esc(c.ID)}" data-eq="${nEq}" data-man="${nMan}">Restaurar</button>
          </div>`;
        }).join('') : '<p class="vazio">Nenhum cliente excluído.</p>'}
      </main>
    </div>`;
    raiz.querySelectorAll('[data-restaurar]').forEach((b) => b.addEventListener('click', async () => {
      const ok = await tentar(() => executar('restaurarCliente', { id: b.dataset.restaurar }));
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

/** "2 equipamentos e 1 ordem de serviço excluídos junto" (chamar só quando algo foi junto). */
function juntos(nEq, nMan, curto = false) {
  const partes = [];
  if (nEq) partes.push(nEq + (nEq === 1 ? ' equipamento' : ' equipamentos'));
  if (nMan) partes.push(nMan + (nMan === 1 ? ' ordem de serviço' : ' ordens de serviço'));
  if (curto) return partes.join(' e ');
  // Concordância: só ordens de serviço → feminino; com equipamento → masculino.
  const feminino = !nEq;
  const plural = nEq + nMan > 1;
  const palavra = 'excluíd' + (feminino ? 'a' : 'o') + (plural ? 's' : '');
  return partes.join(' e ') + ' ' + palavra + ' junto';
}

