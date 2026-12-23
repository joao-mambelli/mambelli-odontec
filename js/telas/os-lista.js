/** Telas 19. Ordens de Serviço (lista com resumo, busca e filtros) e 19b. OS excluídas. */
import * as dados from '../dados.js';
import { executar } from '../acoes.js';
import { tentar, textoErro } from '../app.js';
import { esc, icone, chip, barraInferior, pegarAviso, aviso, abrirFolha, cabecalho, mostrarErro } from '../ui.js';
import {
  tiposDaOS, pagamentoOS, faltaReceber, TEXTO_PAGAMENTO, formatarReais, numero,
} from '../regras.js';
import { redesenharMantendo, ligarResumoCompacto, painelFlutuante } from './comum.js';

const estado = { busca: '', aberto: false, situacao: [], pagamento: [], tipo: [], ano: [], mes: [] };
/** Volta busca e filtros ao começo (tocar de novo na aba Ordens de Serviço). */
export function zerarOrdens() {
  Object.assign(estado, { busca: '', aberto: false, situacao: [], pagamento: [], tipo: [], ano: [], mes: [] });
}
const SITUACOES = ['Aberta', 'Reaberta', 'Concluída'];
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const GRUPOS = ['situacao', 'pagamento', 'tipo', 'ano', 'mes'];

const alterna = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

export function seloSituacao(os, grande = false) {
  const classe = os.Situacao === 'Concluída' ? 'st-concluida' : 'st-aberta';
  return `<span class="selo ${classe}${grande ? ' selo-medio' : ''}">${esc(os.Situacao)}</span>`;
}

/** Chip de pagamento (contorno: Não pago, Pago em parte, Pago, Sem cobrança). */
export function seloPagamento(os, grande = false) {
  const pg = pagamentoOS(os);
  return `<span class="selo selo-pg pg-${pg}${grande ? ' selo-medio' : ''}">${esc(TEXTO_PAGAMENTO[pg])}</span>`;
}

/** Pagamento à esquerda da situação. */
export const selosOS = (os, grande = false) => `<span class="selos">${seloPagamento(os, grande)}${seloSituacao(os, grande)}</span>`;

const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);

/** "2 equipamentos · 5 procedimentos" (cada parte só aparece se houver). */
export function resumoOS(os) {
  const c = dados.osCompleta(os.ID);
  const nProcs = c.itens.reduce((s, x) => s + x.procs.length, 0) + c.gerais.length;
  return [
    c.itens.length ? plural(c.itens.length, 'equipamento', 'equipamentos') : '',
    nProcs ? plural(nProcs, 'procedimento', 'procedimentos') : '',
  ].filter(Boolean).join(' · ');
}

export function cartaoOS(os, { comCliente = true } = {}) {
  const resumo = resumoOS(os);
  const tipos = tiposDaOS(os).join(', ');
  return `<a href="#/os/${esc(os.ID)}" class="cartao cartao-lista">
    <div class="linha-topo">
      <strong class="forte texto">OS ${esc(os.Numero || '—')}</strong>
      ${selosOS(os)}
    </div>
    ${comCliente ? `<span class="nome">${esc(os.ClienteNome)}</span>` : ''}
    ${resumo ? `<span class="sub-peq">${esc(resumo)}</span>` : ''}
    ${tipos ? `<span class="sub-peq tipos-os">${esc(tipos)}</span>` : ''}
    <div class="linha-topo">
      <span class="sub-peq">${os.DataExpedicao ? 'Expedição ' + esc(os.DataExpedicao) : ''}</span>
      <span class="forte">${esc(formatarReais(numero(os.Total)))}</span>
    </div>
    ${pagamentoOS(os) === 'parte' ? `<span class="falta">Falta ${esc(formatarReais(faltaReceber(os)))}</span>` : ''}
  </a>`;
}

/** Filtros da tela no formato da consulta (dados.listaOS): pagamento pela chave, ano e mês em número. */
export function filtrosConsulta(e = estado) {
  const chavePg = Object.fromEntries(Object.entries(TEXTO_PAGAMENTO).map(([k, v]) => [v, k]));
  return {
    busca: e.busca.trim(),
    situacao: e.situacao.slice(),
    pagamento: e.pagamento.map((t) => chavePg[t]).filter(Boolean),
    tipo: e.tipo.slice(),
    ano: e.ano.map(Number),
    mes: e.mes.map((m) => MESES.indexOf(m) + 1),
  };
}

const CARREGANDO_MAIS = '<div role="status" class="carregando-mais"><span class="gira-peq" aria-hidden="true"></span>Carregando mais OS…</div>';

export function telaOrdens({ raiz }) {
  const avisoTexto = pegarAviso();
  // Anos do filtro: os que têm OS concluída nas estatísticas, e o atual.
  const anoAtual = new Date().getFullYear();
  const anos = [...new Set([...dados.anosEstatisticas().map(Number), anoAtual])].sort((a, b) => b - a).map(String);
  let lista = dados.listaOS(filtrosConsulta());
  let observador = null;
  let espera = null;

  // O resumo conta, no servidor, só as OS que passam pela busca e pelos filtros ("–" sem internet).
  // Na linha de cima a situação (2 quadros), na de baixo o pagamento (3).
  function resumoHtml(r) {
    const n = (k) => (r ? r[k] : '–');
    return `<div class="resumo-item r-aberta"><span class="n">${n('abertas')}</span><span class="r">Abertas</span></div>
        <div class="resumo-item r-concluida"><span class="n">${n('concluidas')}</span><span class="r">Concluídas</span></div>
        <div class="resumo-item r-naopaga"><span class="n">${n('pendentes')}</span><span class="r">Não pagas</span></div>
        <div class="resumo-item r-parte"><span class="n">${n('emParte')}</span><span class="r">Em parte</span></div>
        <div class="resumo-item r-paga"><span class="n">${n('pagas')}</span><span class="r">Pagas</span></div>`;
  }

  function itensHtml() {
    const itens = dados.itensOS(lista);
    if (!itens.length) {
      if (!lista.iniciada || lista.carregando) return CARREGANDO_MAIS.replace('Carregando mais OS…', 'Carregando…');
      const filtrando = lista.filtros.busca || GRUPOS.some((g) => estado[g].length);
      return `<p class="vazio">${filtrando ? 'Nenhuma OS encontrada.' : 'Nenhuma OS registrada.'}</p>`;
    }
    return itens.map((o) => cartaoOS(o)).join('') + (lista.fim ? '' : '<div class="fim-lista" aria-hidden="true"></div>' + CARREGANDO_MAIS);
  }

  /** Lê a próxima página quando o fim da lista aparece na tela. */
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
    const el = raiz.querySelector('.itens-lista');
    if (!el) return;
    el.innerHTML = itensHtml();
    vigiarFim();
  }

  async function carregarMais({ reler = false } = {}) {
    const alvo = lista;
    try {
      await dados.maisOS(alvo, { reler });
    } catch (erro) {
      if (alvo === lista) mostrarErro(textoErro(erro));
      return;
    }
    if (alvo === lista && raiz.isConnected) atualizarItens();
  }

  async function atualizarResumo() {
    const alvo = lista;
    const versao = dados.versaoDados();
    if (alvo.resumo === undefined || alvo.resumoVersao !== versao || (alvo.resumo === null && dados.online())) {
      try {
        alvo.resumo = await dados.resumoOS(alvo.filtros);
      } catch (erro) {
        alvo.resumo = null;
      }
      alvo.resumoVersao = versao;
    }
    const el = raiz.querySelector('.resumo');
    if (alvo === lista && el) el.innerHTML = resumoHtml(alvo.resumo);
  }

  /** Busca ou filtros mudaram: lista nova (ou a mesma de antes, se nada mudou). */
  function trocarLista() {
    lista = dados.listaOS(filtrosConsulta());
    atualizarItens();
    if (!lista.iniciada || lista.versao !== dados.versaoDados()) carregarMais({ reler: lista.iniciada });
    atualizarResumo();
  }

  function desenhar() {
    const qtd = GRUPOS.reduce((n, g) => n + estado[g].length, 0);
    const destaque = estado.aberto || qtd > 0;
    raiz.innerHTML = `<div class="tela">
      <header class="cab-principal">
        <h1>Ordens de Serviço</h1>
        <div class="cab-botoes">
          <a href="#/os/excluidas" class="btn-quadrado" aria-label="OS excluídas">${icone.lixeira(20)}</a>
          <a href="#/os/nova" class="btn-quadrado btn-quadrado-primario" aria-label="Abrir nova OS" data-forcar>${icone.mais()}</a>
        </div>
      </header>
      <div class="area-lista">
      <div class="topo-lista">
      <section aria-label="Resumo" class="resumo resumo-cinco">${resumoHtml(lista.resumo)}</section>
      <div class="linha-busca">
        <button type="button" class="btn-filtro${destaque ? ' sel' : ''}" data-filtros aria-expanded="${estado.aberto}" aria-label="Filtros">
          ${icone.filtro()}
          ${qtd ? `<span class="contagem-filtros">${qtd}</span>` : ''}
        </button>
        <label for="busca" class="so-leitor">Buscar cliente ou número da OS</label>
        <div class="busca">${icone.busca()}<input id="busca" type="search" placeholder="Buscar cliente ou nº da OS" value="${esc(estado.busca)}" autocomplete="off"></div>
      </div>
      </div>
      <main class="lista"><div class="espacador-topo" aria-hidden="true"></div>${aviso(avisoTexto)}<div class="itens-lista">${itensHtml()}</div></main>
      </div>
      ${barraInferior('os')}
    </div>`;

    raiz.querySelector('[data-filtros]').addEventListener('click', () => {
      if (estado.aberto) filtros.fechar(); else filtros.abrir();
    });
    raiz.querySelector('#busca').addEventListener('input', (e) => {
      estado.busca = e.target.value;
      clearTimeout(espera);
      espera = setTimeout(trocarLista, 300);
    });
    ligarResumoCompacto(raiz);
    vigiarFim();
  }

  const redesenhar = () => { redesenharMantendo(raiz, desenhar); trocarLista(); };

  // Filtros numa janela flutuante, logo abaixo da busca (fica fora da tela: escolher um filtro
  // redesenha a lista sem reabrir a janela nem repetir a animação).
  // Situação e pagamento: um pontinho com a cor do selo antes do nome.
  const COR_FILTRO = { Aberta: 'aberta', Reaberta: 'aberta', 'Concluída': 'concluida', Pago: 'paga', 'Pago em parte': 'parte', 'Não pago': 'naopaga', 'Sem cobrança': 'semcobranca' };
  const chipFiltro = (chave, v) => {
    const sel = estado[chave].includes(v);
    const cor = (chave === 'situacao' || chave === 'pagamento') && COR_FILTRO[v];
    if (!cor) return chip(v, sel, `data-f="${chave}" data-v="${esc(v)}"`);
    return `<button type="button" class="chip chip-cor${sel ? ' sel' : ''}" aria-pressed="${sel}" data-f="${chave}" data-v="${esc(v)}"><i class="ponto-cor c-${cor}" aria-hidden="true"></i>${esc(v)}</button>`;
  };
  const grupo = (titulo, chave, valores) => `<div class="grupo-filtro"><span class="rot-filtro">${titulo}</span>
    <div class="chips">${valores.map((v) => chipFiltro(chave, v)).join('')}</div></div>`;
  const filtros = painelFlutuante({
    raiz,
    conteudo: () => {
      const qtd = GRUPOS.reduce((n, g) => n + estado[g].length, 0);
      return `${grupo('Ano da expedição', 'ano', anos)}
        ${grupo('Mês da expedição', 'mes', MESES)}
        ${grupo('Situação', 'situacao', SITUACOES)}
        ${grupo('Pagamento', 'pagamento', Object.values(TEXTO_PAGAMENTO))}
        ${grupo('Tipo da OS', 'tipo', dados.tiposOS())}
        ${qtd ? '<button type="button" class="btn-link" data-limpar>Limpar filtros</button>' : ''}`;
    },
    ligar: (painel, atualizar) => {
      painel.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => {
        estado[b.dataset.f] = alterna(estado[b.dataset.f], b.dataset.v);
        redesenhar();
        atualizar();
      }));
      const limpar = painel.querySelector('[data-limpar]');
      if (limpar) limpar.addEventListener('click', () => { GRUPOS.forEach((g) => { estado[g] = []; }); redesenhar(); atualizar(); });
    },
    aoMudar: (aberto) => { estado.aberto = aberto; redesenhar(); },
  });
  estado.aberto = false;
  desenhar();
  if (!lista.iniciada || lista.versao !== dados.versaoDados()) carregarMais({ reler: lista.iniciada });
  atualizarResumo();
  return { pai: 'os' };
}

/** Cartão da lixeira, parecido com o da lista: número e selos; cliente e resumo com o Restaurar; datas e valor. */
function cartaoOSExcluida(o) {
  const resumo = resumoOS(o);
  const tipos = tiposDaOS(o).join(', ');
  return `<div class="cartao cartao-lista os-excluida">
    <div class="linha-topo">
      <strong class="forte texto">OS ${esc(o.Numero || '—')}</strong>
      ${selosOS(o)}
    </div>
    <div class="linha-topo">
      <div class="os-excluida-textos">
        <span class="nome">${esc(o.ClienteNome)}</span>
        ${resumo ? `<span class="sub-peq">${esc(resumo)}</span>` : ''}
        ${tipos ? `<span class="sub-peq tipos-os">${esc(tipos)}</span>` : ''}
      </div>
      <button type="button" class="btn-restaurar" data-restaurar="${esc(o.ID)}">Restaurar</button>
    </div>
    <div class="linha-topo os-excluida-fim">
      <div class="os-excluida-textos">
        ${o.DataExpedicao ? `<span class="sub-peq">Expedição ${esc(o.DataExpedicao)}</span>` : ''}
        <span class="sub-peq">Excluída em ${esc(String(o.ExcluidoEm).slice(0, 10))}</span>
        ${o.ExcluidoComCliente ? '<span class="sub-peq">Excluída junto com o cliente</span>' : ''}
      </div>
      <span class="forte sem-quebra">${esc(formatarReais(numero(o.Total)))}</span>
    </div>
  </div>`;
}

export function telaOSExcluidas({ raiz }) {
  let avisoTexto = '';

  function desenhar() {
    const itens = dados.excluidos('os');
    raiz.innerHTML = `<div class="tela">
      ${cabecalho('OS excluídas', { tituloH1: true, voltar: 'Voltar para as Ordens de Serviço' })}
      <p class="intro">Restaurar traz a OS de volta como estava.</p>
      ${aviso(avisoTexto)}
      <main class="lista">
        ${itens.length ? itens.map(cartaoOSExcluida).join('') : '<p class="vazio">Nenhuma OS excluída.</p>'}
      </main>
    </div>`;
    raiz.querySelectorAll('[data-restaurar]').forEach((b) => b.addEventListener('click', async () => {
      const o = dados.os(b.dataset.restaurar);
      if (o.ExcluidoComCliente) {
        const f = abrirFolha(`<h2 id="tit-cli" class="folha-titulo">O cliente desta OS está excluído</h2>
          <p class="folha-texto">Esta OS foi excluída junto com o cliente ${esc(o.ClienteNome)}. Para restaurar esta OS, restaure o cliente pela lixeira da tela Clientes.</p>
          <button type="button" class="btn btn-primario" data-ok>Entendi</button>`, { rotulo: 'tit-cli' });
        f.el.querySelector('[data-ok]').addEventListener('click', f.fechar);
        return;
      }
      let r;
      const ok = await tentar(async () => {
        // Os PDFs voltam da lixeira do Drive; o que não existir mais pode ser gerado de novo na tela da OS.
        r = await executar('restaurarOS', { id: o.ID });
      });
      if (ok) {
        if (r.pdfErro) mostrarErro('OS ' + o.Numero + ' restaurada, mas ' + r.pdfErro.replace(/^A OS foi salva, mas /, ''), 'PDF não gerado');
        redesenharMantendo(raiz, desenhar);
      }
    }));
  }

  desenhar();
  return { pai: 'os' };
}
