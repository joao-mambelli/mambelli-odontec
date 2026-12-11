/** Telas 19. Ordens de Serviço (lista com resumo, busca e filtros) e 19b. OS excluídas. */
import * as dados from '../dados.js';
import { tentar } from '../app.js';
import { esc, icone, chip, barraInferior, pegarAviso, aviso, abrirFolha, cabecalho, mostrarErro } from '../ui.js';
import {
  normalizar, tiposDaOS, pagamentoOS, TEXTO_PAGAMENTO, formatarReais, numero, lerData,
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
  const classe = os.Situacao === 'Concluída' ? 'st-ok' : os.Situacao === 'Reaberta' ? 'st-reaberta' : 'st-vencendo';
  return `<span class="selo ${classe}${grande ? ' selo-medio' : ''}">${esc(os.Situacao)}</span>`;
}

/** Chip de pagamento (contorno: Não pago, Pago, Sem cobrança). */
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
  </a>`;
}

function ordenar(lista) {
  return lista.slice().sort((a, b) => (parseInt(b.Numero, 10) || 0) - (parseInt(a.Numero, 10) || 0));
}

export function telaOrdens({ raiz }) {
  const avisoTexto = pegarAviso();
  const lista = ordenar(dados.osAtivas());
  // Mês e ano pela data de expedição (nas importadas, a data do serviço antigo).
  const data = new Map(lista.map((o) => [o.ID, lerData(o.DataExpedicao)]));
  const anos = [...new Set([...data.values()].filter(Boolean).map((d) => String(d.getFullYear())))].sort().reverse();

  function filtrados() {
    const q = normalizar(estado.busca);
    return lista.filter((o) => {
      const d = data.get(o.ID);
      if (estado.ano.length && !(d && estado.ano.includes(String(d.getFullYear())))) return false;
      if (estado.mes.length && !(d && estado.mes.includes(MESES[d.getMonth()]))) return false;
      if (estado.situacao.length && !estado.situacao.includes(o.Situacao)) return false;
      if (estado.pagamento.length && !estado.pagamento.includes(TEXTO_PAGAMENTO[pagamentoOS(o)])) return false;
      if (estado.tipo.length && !tiposDaOS(o).some((t) => estado.tipo.includes(t))) return false;
      if (!q) return true;
      return normalizar(o.ClienteNome).includes(q) || String(o.Numero).includes(q);
    });
  }

  // O resumo conta só as OS que passam pela busca e pelos filtros.
  function resumoHtml(itens) {
    const abertas = itens.filter((o) => o.Situacao !== 'Concluída').length;
    const pendentes = itens.filter((o) => pagamentoOS(o) === 'pendente').length;
    const concluidas = itens.filter((o) => o.Situacao === 'Concluída').length;
    return `<div class="resumo-item r-vencendo"><span class="n">${abertas}</span><span class="r">Abertas ou reabertas</span></div>
        <div class="resumo-item r-vencida"><span class="n">${pendentes}</span><span class="r">Não pagas</span></div>
        <div class="resumo-item r-ok"><span class="n">${concluidas}</span><span class="r">Concluídas</span></div>`;
  }

  function itensHtml(itens) {
    if (!itens.length) return `<p class="vazio">${lista.length ? 'Nenhuma OS encontrada.' : 'Nenhuma OS registrada.'}</p>`;
    return itens.map((o) => cartaoOS(o)).join('');
  }

  function desenhar() {
    const qtd = GRUPOS.reduce((n, g) => n + estado[g].length, 0);
    const destaque = estado.aberto || qtd > 0;
    const itens = filtrados();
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
      <section aria-label="Resumo" class="resumo">${resumoHtml(itens)}</section>
      <div class="linha-busca">
        <button type="button" class="btn-filtro${destaque ? ' sel' : ''}" data-filtros aria-expanded="${estado.aberto}" aria-label="Filtros">
          ${icone.filtro()}
          ${qtd ? `<span class="contagem-filtros">${qtd}</span>` : ''}
        </button>
        <label for="busca" class="so-leitor">Buscar cliente ou número da OS</label>
        <div class="busca">${icone.busca()}<input id="busca" type="search" placeholder="Buscar cliente ou nº da OS" value="${esc(estado.busca)}" autocomplete="off"></div>
      </div>
      </div>
      <main class="lista"><div class="espacador-topo" aria-hidden="true"></div>${aviso(avisoTexto)}<div class="itens-lista">${itensHtml(itens)}</div></main>
      </div>
      ${barraInferior('os')}
    </div>`;

    raiz.querySelector('[data-filtros]').addEventListener('click', () => {
      if (estado.aberto) filtros.fechar(); else filtros.abrir();
    });
    raiz.querySelector('#busca').addEventListener('input', (e) => {
      estado.busca = e.target.value;
      const itens = filtrados();
      raiz.querySelector('.resumo').innerHTML = resumoHtml(itens);
      raiz.querySelector('.itens-lista').innerHTML = itensHtml(itens);
    });
    ligarResumoCompacto(raiz);
  }

  const redesenhar = () => redesenharMantendo(raiz, desenhar);

  // Filtros numa janela flutuante, logo abaixo da busca (fica fora da tela: escolher um filtro
  // redesenha a lista sem reabrir a janela nem repetir a animação).
  const grupo = (titulo, chave, valores) => `<div class="grupo-filtro"><span class="rot-filtro">${titulo}</span>
    <div class="chips">${valores.map((v) => chip(v, estado[chave].includes(v), `data-f="${chave}" data-v="${esc(v)}"`)).join('')}</div></div>`;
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
  return { pai: 'os' };
}

export function telaOSExcluidas({ raiz }) {
  let avisoTexto = '';

  function desenhar() {
    const itens = dados.osExcluidas();
    raiz.innerHTML = `<div class="tela">
      ${cabecalho('OS excluídas', { tituloH1: true, voltar: 'Voltar para as Ordens de Serviço' })}
      <p class="intro">Restaurar traz a OS de volta como estava, com os PDFs.</p>
      ${aviso(avisoTexto)}
      <main class="lista">
        ${itens.length ? itens.map((o) => `<div class="cartao item-lixeira">
          <div class="item-lixeira-textos">
            <span class="t">OS ${esc(o.Numero)} · ${esc(o.Situacao)}</span>
            <span class="d">${esc(o.ClienteNome)}</span>
            <span class="d">${esc([tiposDaOS(o).join(', '), resumoOS(o), formatarReais(numero(o.Total)), o.DataExpedicao].filter(Boolean).join(' · '))}</span>
            <span class="e">Excluída em ${esc(String(o.ExcluidoEm).slice(0, 10))}${o.ExcluidoComCliente ? ' (junto com o cliente)' : ''}</span>
          </div>
          <button type="button" class="btn-restaurar" data-restaurar="${esc(o.ID)}">Restaurar</button>
        </div>`).join('') : '<p class="vazio">Nenhuma OS excluída.</p>'}
      </main>
    </div>`;
    raiz.querySelectorAll('[data-restaurar]').forEach((b) => b.addEventListener('click', async () => {
      const o = dados.os(b.dataset.restaurar);
      if (o.ExcluidoComCliente && dados.cliente(o.ClienteID) && dados.cliente(o.ClienteID).ExcluidoEm) {
        const f = abrirFolha(`<h2 id="tit-cli" class="folha-titulo">O cliente desta OS está excluído</h2>
          <p class="folha-texto">Esta OS foi excluída junto com o cliente ${esc(o.ClienteNome)}. Para restaurar esta OS, restaure o cliente pela lixeira da tela Clientes.</p>
          <button type="button" class="btn btn-primario" data-ok>Entendi</button>`, { rotulo: 'tit-cli' });
        f.el.querySelector('[data-ok]').addEventListener('click', f.fechar);
        return;
      }
      let r;
      const ok = await tentar(async () => {
        // Os PDFs voltam da lixeira do Drive; o que não existir mais pode ser gerado de novo na tela da OS.
        r = await dados.executar('restaurarOS', { id: o.ID });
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
