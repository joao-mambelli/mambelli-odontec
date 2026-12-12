/**
 * Tela 5. Estatísticas do ano: serviços (OS concluídas e não excluídas), pela data de expedição.
 * Os números vêm do resumo do ano (estatisticas/{ano}), somado a cada OS concluída, paga, reaberta ou excluída.
 * No gráfico de valores, a parte laranja de cada coluna é o que falta receber no mês.
 * Tocar numa coluna abre a janela do mês: no de serviços, a lista das OS; no de valores, o resumo e as OS que
 * faltam receber (lidas na hora, dados.osDoMes). Tocar numa OS abre a OS; voltar reabre a janela.
 */
import * as dados from '../dados.js';
import { esc, barraInferior, registrarPopup } from '../ui.js';
import { milComVirgula, formatarReais, tiposDaOS, pagamentoOS, TIPOS_SEM_VALOR } from '../regras.js';
import { lerEstatisticas } from '../modelo.js';

const SIGLAS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
let anoEscolhido = null;
// Janela aberta quando o usuário tocou numa OS: ao voltar para as Estatísticas, ela reabre.
let reabrir = null; // { ano, mes, qual: 'servicos' | 'valor' }
/** Volta ao ano atual (tocar de novo na aba Estatísticas). */
export function zerarEstatisticas() { anoEscolhido = null; reabrir = null; }

/** Gráfico de colunas. Cada coluna com valor é um botão que abre a janela do mês. */
function barras(valores, rotulo, classe, descricao, qual, partes = null) {
  const max = Math.max(...valores, 0);
  const alt = (v) => (max ? Math.round((v / max) * 100) : 0);
  return `<div class="grafico" role="group" aria-label="${esc(descricao)}">
      ${valores.map((v, i) => {
        const laranja = partes ? Math.min(v, partes[i]) : 0;
        const conteudo = `<span class="rot-barra">${v ? rotulo(v) : ''}</span>${laranja
          ? `<span class="barra-g barra-receber" style="height:${alt(laranja)}px"></span>` : ''}<span class="barra-g ${classe}${laranja ? ' sem-raio' : ''}" style="height:${alt(v) - alt(laranja)}px"></span>`;
        return v
          ? `<button type="button" class="coluna coluna-toque" data-mes="${i + 1}" data-qual="${qual}" aria-label="${esc(MESES[i] + ': ' + rotulo(v) + '. Ver o mês')}">${conteudo}</button>`
          : `<div class="coluna" aria-hidden="true">${conteudo}</div>`;
      }).join('')}
    </div>
    <div class="siglas" aria-hidden="true">${SIGLAS.map((s) => `<span>${s}</span>`).join('')}</div>`;
}

export function telaEstatisticas({ raiz }) {
  const anoAtual = new Date().getFullYear();
  const anos = new Set([anoAtual, ...dados.anosEstatisticas().map(Number)]);
  const listaAnos = [...anos].sort((a, b) => b - a);
  if (!anoEscolhido || !anos.has(anoEscolhido)) anoEscolhido = anoAtual;

  function desenhar() {
    const ano = anoEscolhido;
    const est = lerEstatisticas(dados.estatisticas(ano));
    const ranking = (titulo, itens, vazio) => `<section aria-label="${esc(titulo)}" class="cartao por-tipo">
          <span class="forte">${esc(titulo)}</span>
          ${itens.length ? itens.map(([t, n]) => `<span>${esc(t)} <strong>${n}</strong></span>`).join('') : `<span class="mudo">${vazio}</span>`}
        </section>`;
    const maxCli = est.clientes.length ? est.clientes[0].n : 0;
    const descMeses = 'Serviços concluídos por mês em ' + ano + '. Toque num mês para ver a lista.';
    const descValor = 'Valor dos serviços por mês em ' + ano + ', em reais. Toque num mês para ver os valores.';
    const temReceber = est.aReceberMes.some((v) => v > 0);
    raiz.innerHTML = `<div class="tela">
      <header class="cab-principal cab-centro">
        <h1>Estatísticas</h1>
        <label for="ano" class="so-leitor">Ano</label>
        <select id="ano" class="seletor-ano">${listaAnos.map((a) => `<option value="${a}"${a === ano ? ' selected' : ''}>${a}</option>`).join('')}</select>
      </header>
      <main class="conteudo conteudo-est">
        <div class="numeros">
          <div class="cartao numero"><span class="n n-grande">${est.total}</span><span class="r">Serviços</span></div>
          <div class="cartao numero"><span class="n n-grande">${est.clientesAtendidos}</span><span class="r">Clientes atendidos</span></div>
          <div class="cartao numero"><span class="n n-grande sem-quebra">${milComVirgula(est.faturado)} mil</span><span class="r">Valor dos serviços (R$)</span></div>
        </div>
        <section aria-label="Serviços por mês" class="cartao painel">
          <h2>Serviços por mês</h2>
          ${barras(est.porMes, (v) => v, 'barra-1', descMeses, 'servicos')}
        </section>
        <section aria-label="Valor dos serviços por mês" class="cartao painel">
          <div class="painel-cab"><h2>Valor dos serviços por mês</h2></div>
          <span class="dica dica-grafico">Em R$ mil. Total das OS do mês, excluindo cortesias, orçamentos e garantias.</span>
          ${temReceber ? '<div class="legenda-grafico" aria-hidden="true"><span><i class="barra-2"></i>Recebido</span><span><i class="barra-receber"></i>A receber</span></div>' : ''}
          ${barras(est.valorMes, milComVirgula, 'barra-2', descValor, 'valor', est.aReceberMes)}
        </section>
        <section aria-label="Clientes mais atendidos" class="cartao painel">
          <h2>Clientes mais atendidos</h2>
          ${est.clientes.length ? est.clientes.map((c) => `<div class="ranking">
            <div class="ranking-linha"><span>${esc(c.nome)}</span><span class="forte">${c.n}</span></div>
            <div class="trilho"><div class="trilho-cheio" style="width:${Math.round((c.n / maxCli) * 100)}%"></div></div>
          </div>`).join('') : '<p class="vazio vazio-peq">Nenhum serviço neste ano.</p>'}
        </section>
        ${ranking('Por tipo de OS', est.porTipoOS, 'Nenhum serviço')}
        ${ranking('Por tipo de equipamento', est.equipamentos, 'Nenhum equipamento')}
        ${ranking('Procedimentos mais feitos', est.procedimentos, 'Nenhum procedimento')}
      </main>
      ${barraInferior('estatisticas')}
    </div>`;
    raiz.querySelector('#ano').addEventListener('change', (e) => {
      anoEscolhido = Number(e.target.value);
      desenhar();
    });
    raiz.querySelectorAll('.coluna-toque').forEach((b) => b.addEventListener('click', () => {
      abrirMes(raiz, { ano, mes: Number(b.dataset.mes), qual: b.dataset.qual }, est);
    }));
  }

  desenhar();
  // Voltando de uma OS aberta pela janela: a janela reabre (depois que a tela entrou).
  if (reabrir && reabrir.ano === anoEscolhido) {
    const r = reabrir;
    reabrir = null;
    setTimeout(() => { if (raiz.isConnected) abrirMes(raiz, r, lerEstatisticas(dados.estatisticas(r.ano))); }, 0);
  }
  return { pai: 'estatisticas' };
}

// ---------- Janela do mês ----------

/** Selo da OS na lista: falta receber, ou o tipo que deixa a OS sem cobrança (cortesia, orçamento, garantia). */
function selo(os) {
  const pg = pagamentoOS(os);
  if (pg === 'pendente') return '<span class="selo-mes selo-receber">A RECEBER</span>';
  if (pg === 'semcobranca') {
    const t = tiposDaOS(os).find((x) => TIPOS_SEM_VALOR.includes(x));
    return `<span class="selo-mes">${esc((t || 'Sem cobrança').toUpperCase())}</span>`;
  }
  return '';
}

function linhaOS(os, comTipo) {
  const semCobranca = pagamentoOS(os) === 'semcobranca';
  const dia = String(os.DataExpedicao || '').slice(0, 5);
  const sub = ['OS ' + os.numero, dia, comTipo ? tiposDaOS(os).join(', ') : ''].filter(Boolean).join(' · ');
  return `<a href="#/os/${esc(os.ID)}" class="linha-mes" data-os>
    <span class="linha-mes-textos"><span class="t">${esc(os.ClienteNome || dados.nomeCliente(os.ClienteID))}</span><span class="d">${esc(sub)}</span></span>
    <span class="linha-mes-valor"><span class="v">${semCobranca ? '—' : esc(formatarReais(os.Total))}</span>${selo(os)}</span>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#56605B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
  </a>`;
}

/**
 * Janela no centro da tela com o mês tocado. Título, X e o resumo de valores ficam parados; só a lista rola.
 * A coluna do mês fica em destaque e as outras clareiam enquanto a janela está aberta.
 */
function abrirMes(raiz, { ano, mes, qual }, est) {
  const valor = qual === 'valor';
  const i = mes - 1;
  const total = valor ? est.valorMes[i] : est.porMes[i];
  const aReceber = est.aReceberMes[i];
  const titulo = MESES[i] + ' de ' + ano;
  const sub = valor ? 'Valor dos serviços' : total + (total === 1 ? ' serviço concluído' : ' serviços concluídos');
  const resumo = valor ? `<div class="mes-resumo">
      <div class="mes-linha"><span><i class="barra-2"></i>Recebido</span><strong>${esc(formatarReais(total - aReceber))}</strong></div>
      <div class="mes-linha"><span><i class="barra-receber"></i>A receber</span><strong>${esc(formatarReais(aReceber))}</strong></div>
      <div class="mes-linha mes-total"><span>Total do mês</span><strong>${esc(formatarReais(total))}</strong></div>
      <span class="dica">Sem cortesias, orçamentos e garantias.</span>
    </div>
    <h3 class="mes-subtitulo" data-sub-lista>${aReceber ? 'Falta receber' : 'Nada a receber neste mês.'}</h3>` : '';

  const coluna = raiz.querySelector(`.coluna-toque[data-qual="${qual}"][data-mes="${mes}"]`);
  const grafico = coluna && coluna.closest('.grafico');
  if (grafico) { grafico.classList.add('com-destaque'); coluna.classList.add('destaque'); }

  const fundo = document.createElement('div');
  fundo.className = 'folha-fundo janela-fundo';
  fundo.innerHTML = `<div class="janela" role="dialog" aria-modal="true" aria-labelledby="tit-mes">
      <div class="janela-cab">
        <div class="janela-titulos"><h2 id="tit-mes" class="folha-titulo">${esc(titulo)}</h2><span class="janela-sub">${esc(sub)}</span></div>
        <button type="button" class="janela-x" data-fechar aria-label="Fechar"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>
      ${resumo}
      <div class="janela-lista" data-lista>${valor && !aReceber ? '' : '<p class="vazio vazio-peq">Carregando…</p>'}</div>
    </div>`;
  let soltar = null;
  let indoParaOS = false;
  const fechar = () => {
    if (!fundo.isConnected || fundo.classList.contains('fechando')) return;
    fundo.classList.remove('aberta');
    fundo.classList.add('fechando');
    if (grafico) { grafico.classList.remove('com-destaque'); coluna.classList.remove('destaque'); }
    const tirar = () => fundo.remove();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) tirar();
    else setTimeout(tirar, 220);
    window.removeEventListener('hashchange', fechar);
    if (!indoParaOS) reabrir = null;
    soltar();
  };
  soltar = registrarPopup(fechar);
  window.addEventListener('hashchange', fechar);
  fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });
  fundo.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
  fundo.querySelector('[data-fechar]').addEventListener('click', fechar);
  document.getElementById('app').appendChild(fundo);
  void fundo.offsetHeight;
  fundo.classList.add('aberta');
  fundo.querySelector('[data-fechar]').focus({ preventScroll: true });

  if (valor && !aReceber) return;
  const area = fundo.querySelector('[data-lista]');
  dados.osDoMes(ano, mes).then((lista) => {
    if (!fundo.isConnected) return;
    const itens = valor ? lista.filter((o) => pagamentoOS(o) === 'pendente') : lista;
    const h = fundo.querySelector('[data-sub-lista]');
    if (h && itens.length) h.textContent = 'Falta receber de ' + itens.length + ' OS';
    area.innerHTML = itens.length ? itens.map((o) => linhaOS(o, !valor)).join('')
      : `<p class="vazio vazio-peq">${dados.online() ? 'Nenhuma OS encontrada.' : 'Sem internet: as OS deste mês não estão no aparelho.'}</p>`;
    // A OS abre pelo roteador (link #/os/…); ao voltar, a janela reabre.
    area.querySelectorAll('[data-os]').forEach((a) => a.addEventListener('click', () => {
      indoParaOS = true;
      reabrir = { ano, mes, qual };
    }));
  }).catch((erro) => {
    console.error(erro);
    if (fundo.isConnected) area.innerHTML = '<p class="vazio vazio-peq">Não foi possível carregar as OS deste mês.</p>';
  });
}
