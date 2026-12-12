/**
 * Tela 5. Estatísticas do ano. Os números vêm do resumo do ano (estatisticas/{ano}), somado a cada OS gravada.
 * Números do topo: OS concluídas, no ano da conclusão.
 * Quadro "Quantidade de OS": toda OS (qualquer tipo, situação ou pagamento), pela conclusão ou, se não concluída,
 * pela expedição. "Por mês" (gráfico de serviços): azul = concluídas (mês da conclusão), laranja = abertas e reabertas (mês da expedição);
 * a sem cobrança fica listrada na cor da situação. Gráfico de valores: verde = pago (mês do pagamento), vermelho = não pago (mês da
 * expedição). Ver datasDaOS (modelo.js).
 * Tocar numa coluna abre a janela do mês: no de serviços, as OS com a situação; no de valores, o resumo e as OS
 * que faltam receber (lidas na hora, dados.osDoMes). Tocar numa OS abre a OS; voltar reabre a janela.
 */
import * as dados from '../dados.js';
import { esc, barraInferior, registrarPopup } from '../ui.js';
import { milComVirgula, formatarReais, tiposDaOS, pagamentoOS, maiusculas } from '../regras.js';
import { seloSituacao, seloPagamento } from './os-lista.js';
import { lerEstatisticas, resumoServicosMes } from '../modelo.js';

const SIGLAS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
let anoEscolhido = null;
// Janela aberta quando o usuário tocou numa OS: ao voltar para as Estatísticas, ela reabre.
let reabrir = null; // { ano, mes, qual: 'servicos' | 'valor' }
/** Volta ao ano atual (tocar de novo na aba Estatísticas). */
export function zerarEstatisticas() { anoEscolhido = null; reabrir = null; }

/**
 * Gráfico de colunas empilhadas. partes: [{ valores, classe }] de baixo para cima; o rótulo é a soma.
 * Cada coluna com valor é um botão que abre a janela do mês.
 */
function barras(partes, rotulo, descricao, qual) {
  const somas = Array.from({ length: 12 }, (_, i) => partes.reduce((t, p) => t + (p.valores[i] || 0), 0));
  const max = Math.max(...somas, 0);
  const alt = (v) => (max ? Math.round((v / max) * 100) : 0);
  return `<div class="grafico" role="group" aria-label="${esc(descricao)}">
      ${somas.map((v, i) => {
        // De cima para baixo no HTML; só o pedaço de cima tem os cantos arredondados.
        const visiveis = partes.filter((p) => p.valores[i] > 0).reverse();
        let acum = 0;
        const pedacos = visiveis.map((p, k) => {
          const antes = alt(v - acum);
          acum += p.valores[i];
          const h = antes - alt(v - acum);
          return `<span class="barra-g ${p.classe}${k ? ' sem-raio' : ''}" style="height:${h}px"></span>`;
        }).join('');
        const conteudo = `<span class="rot-barra">${v ? rotulo(v) : ''}</span>${pedacos}`;
        return v
          ? `<button type="button" class="coluna coluna-toque" data-mes="${i + 1}" data-qual="${qual}" aria-label="${esc(MESES[i] + ': ' + rotulo(v) + '. Ver o mês')}">${conteudo}</button>`
          : `<div class="coluna" aria-hidden="true">${conteudo}</div>`;
      }).join('')}
    </div>
    <div class="siglas" aria-hidden="true">${SIGLAS.map((s) => `<span>${s}</span>`).join('')}</div>`;
}

/**
 * Lista em barras horizontais: itens [[nome, n]] do maior para o menor; a maior barra ocupa a linha toda.
 * O nome fica dentro da barra, em duas camadas: preta embaixo e branca recortada no tamanho da barra
 * (o pedaço do nome sobre o verde fica branco; o que passa da barra, preto). O número fica à direita.
 */
function barrasHorizontais(itens) {
  const max = itens[0][1];
  return `<div class="barras-h">${itens.map(([nome, n]) => {
    const p = Math.round((n / max) * 1000) / 10;
    const t = esc(maiusculas(nome));
    return `<div class="barra-h-linha">
      <div class="barra-h"><span class="barra-h-cheio" style="width:${p}%"></span><span class="barra-h-texto">${t}</span><span class="barra-h-texto barra-h-branco" style="clip-path:inset(0 ${Math.round((100 - p) * 10) / 10}% 0 0)" aria-hidden="true">${t}</span></div>
      <strong class="barra-h-n">${n}</strong>
    </div>`;
  }).join('')}</div>`;
}

const legenda = (itens, classe = '') => `<div class="legenda-grafico ${classe}" aria-hidden="true">${itens.map(([t, c]) => `<span><i class="${c}"></i>${t}</span>`).join('')}</div>`;

export function telaEstatisticas({ raiz }) {
  const anoAtual = new Date().getFullYear();
  const anos = new Set([anoAtual, ...dados.anosEstatisticas().map(Number)]);
  const listaAnos = [...anos].sort((a, b) => b - a);
  if (!anoEscolhido || !anos.has(anoEscolhido)) anoEscolhido = anoAtual;

  function desenhar() {
    const ano = anoEscolhido;
    const est = lerEstatisticas(dados.estatisticas(ano));
    // Bloco do quadro "Quantidade de OS": subtítulo e, embaixo, a lista em barras.
    const ranking = (titulo, itens, vazio) => `<div class="bloco-painel">
          <h3 class="subtitulo-painel">${esc(titulo)}</h3>
          ${itens.length ? barrasHorizontais(itens) : `<p class="vazio vazio-peq">${vazio}</p>`}
        </div>`;
    const descMeses = 'OS por mês em ' + ano + ': concluídas, abertas e sem cobrança. Toque num mês para ver a lista.';
    const descValor = 'Valor dos serviços por mês em ' + ano + ', em reais: pago e não pago. Toque num mês para ver os valores.';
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
        <section aria-label="Valor dos serviços por mês" class="cartao painel">
          <h2 class="faixa-titulo">Valor dos serviços por mês</h2>
          <span class="dica dica-grafico">Em R$ mil. Total das OS do mês, excluindo cortesias, orçamentos e garantias.</span>
          ${legenda([['Pago', 'barra-pago'], ['Não pago', 'barra-naopago']])}
          ${barras([{ valores: est.pagoMes, classe: 'barra-pago' }, { valores: est.naoPagoMes, classe: 'barra-naopago' }], milComVirgula, descValor, 'valor')}
        </section>
        <section aria-label="Quantidade de OS" class="cartao painel painel-lista">
          <h2 class="faixa-titulo">Quantidade de OS</h2>
          <div class="bloco-painel">
            <h3 class="subtitulo-painel">Por mês</h3>
            ${legenda([['Concluídas', 'barra-concluida'], ['Concluídas sem cobrança', 'barra-concluida-semcob'],
              ['Abertas', 'barra-aberta'], ['Abertas sem cobrança', 'barra-aberta-semcob']], 'legenda-quatro')}
            ${barras([{ valores: est.concluidasMes, classe: 'barra-concluida' }, { valores: est.concluidasSemCobMes, classe: 'barra-concluida-semcob' },
              { valores: est.abertasMes, classe: 'barra-aberta' }, { valores: est.abertasSemCobMes, classe: 'barra-aberta-semcob' }], (v) => v, descMeses, 'servicos')}
          </div>
          ${ranking('Por clientes', est.clientes.map((c) => [c.nome, c.n]), 'Nenhuma OS neste ano.')}
          ${ranking('Por tipo de OS', est.porTipoOS, 'Nenhuma OS neste ano.')}
          ${ranking('Por tipo de equipamento', est.equipamentos, 'Nenhum equipamento neste ano.')}
        </section>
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

/** Linha da OS na janela: no de serviços, a situação (a sem cobrança se vê pelo "—" no valor); no de valores, o pagamento. */
function linhaOS(os, valor) {
  const pg = pagamentoOS(os);
  const dia = String(os.DataExpedicao || '').slice(0, 5);
  const sub = ['OS ' + os.numero, dia, valor ? '' : tiposDaOS(os).join(', ')].filter(Boolean).join(' · ');
  const selo = valor ? seloPagamento(os) : seloSituacao(os);
  return `<a href="#/os/${esc(os.ID)}" class="linha-mes" data-os>
    <span class="linha-mes-textos"><span class="t">${esc(os.ClienteNome || dados.nomeCliente(os.ClienteID))}</span><span class="d">${esc(sub)}</span><span class="selos">${selo}</span></span>
    <span class="linha-mes-valor"><span class="v">${pg === 'semcobranca' ? '—' : esc(formatarReais(os.Total))}</span></span>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#56605B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
  </a>`;
}

const conta = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);

/**
 * Janela no centro da tela com o mês tocado. Título, X e o resumo de valores ficam parados; só a lista rola.
 * A coluna do mês fica em destaque e as outras clareiam enquanto a janela está aberta.
 */
function abrirMes(raiz, { ano, mes, qual }, est) {
  const valor = qual === 'valor';
  const i = mes - 1;
  const pago = est.pagoMes[i];
  const aReceber = est.naoPagoMes[i];
  const titulo = MESES[i] + ' de ' + ano;
  // Valores: as contagens vêm da lista (lida logo abaixo).
  const sub = valor ? '' : resumoServicosMes(est, i);
  const resumo = valor ? `<div class="mes-resumo">
      <div class="mes-linha"><span><i class="barra-pago"></i>Pago</span><strong>${esc(formatarReais(pago))}</strong></div>
      <div class="mes-linha"><span><i class="barra-naopago"></i>Não pago</span><strong>${esc(formatarReais(aReceber))}</strong></div>
      <div class="mes-linha mes-total"><span>Total do mês</span><strong>${esc(formatarReais(pago + aReceber))}</strong></div>
    </div>
    <h3 class="mes-subtitulo" data-sub-lista>${aReceber ? 'Falta receber' : 'Nada a receber neste mês.'}</h3>` : '';

  const coluna = raiz.querySelector(`.coluna-toque[data-qual="${qual}"][data-mes="${mes}"]`);
  const grafico = coluna && coluna.closest('.grafico');
  if (grafico) { grafico.classList.add('com-destaque'); coluna.classList.add('destaque'); }

  const fundo = document.createElement('div');
  fundo.className = 'folha-fundo janela-fundo';
  fundo.innerHTML = `<div class="janela" role="dialog" aria-modal="true" aria-labelledby="tit-mes">
      <div class="janela-cab">
        <div class="janela-titulos"><h2 id="tit-mes" class="folha-titulo">${esc(titulo)}</h2><span class="janela-sub" data-sub>${esc(sub)}</span></div>
        <button type="button" class="janela-x" data-fechar aria-label="Fechar"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>
      ${resumo}
      <div class="janela-lista" data-lista><p class="vazio vazio-peq">Carregando…</p></div>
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

  const area = fundo.querySelector('[data-lista]');
  dados.osDoMes(valor ? 'valor' : 'servicos', ano, mes).then((lista) => {
    if (!fundo.isConnected) return;
    const itens = valor ? lista.filter((o) => pagamentoOS(o) === 'pendente') : lista;
    if (valor && lista.length) {
      const nPagas = lista.filter((o) => pagamentoOS(o) === 'paga').length;
      fundo.querySelector('[data-sub]').textContent = conta(nPagas, 'pago', 'pagos') + ', ' + conta(itens.length, 'não pago', 'não pagos');
    }
    const h = fundo.querySelector('[data-sub-lista]');
    if (h && itens.length) h.textContent = 'Falta receber de ' + itens.length + ' OS';
    area.innerHTML = itens.length ? itens.map((o) => linhaOS(o, valor)).join('')
      : valor && !aReceber ? ''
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
