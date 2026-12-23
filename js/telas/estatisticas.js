/**
 * Tela 5. Estatísticas. Os números vêm dos resumos dos anos (estatisticas/{ano}), somados a cada OS gravada.
 * Filtro de meses (chips no começo da página): ano atual (janeiro a dezembro), 1 ano, 6 meses (o padrão) e 3 meses (o mês atual
 * e os anteriores) e Período (dois campos de mês e ano, ver escolherMes). Vale para tudo na tela.
 * Até 12 meses, gráficos de colunas; com mais de 12, de área (ver area).
 * Números do topo: serviços e clientes, das OS concluídas, no mês da conclusão; o valor é a soma do recebido (verde) do gráfico de valores.
 * Quadro "Quantidade de OS": toda OS (qualquer tipo, situação ou pagamento), pela conclusão ou, se não concluída,
 * pela expedição. "Por mês" (gráfico de serviços): azul = concluídas (mês da conclusão), laranja = abertas e reabertas (mês da expedição);
 * a sem cobrança fica listrada na cor da situação. Gráfico de valores: verde = recebido (no mês em que entrou), vermelho = o que falta
 * receber (mês da expedição), roxo = parcelas do cartão que caem depois do mês atual. Ver datasDaOS e lerPeriodo (modelo.js).
 * Tocar numa coluna abre a janela do mês: no de serviços, as OS com a situação; no de valores, o resumo e as OS
 * que faltam receber ou, num mês que ainda não chegou, as das parcelas futuras (lidas na hora, dados.osDoMes). Tocar numa OS abre a OS; voltar reabre a janela.
 */
import * as dados from '../dados.js';
import { esc, chip, barraInferior, registrarPopup } from '../ui.js';
import { escolherMes, MESES } from './comum.js';
import { marcasEscala, numeroEscala, maximoEscala, milComVirgula, formatarReais, tiposDaOS, pagamentoOS, maiusculas, numero } from '../regras.js';
import { seloSituacao, seloPagamento } from './os-lista.js';
import { lerPeriodo, numeroDoMes, mesDoNumero, resumoServicosMes, valorNoMes } from '../modelo.js';

/** Filtro: modo 'ano', '12', '6', '3' ou 'periodo' (de e ate: meses em número corrido, ver numeroDoMes). */
const PADRAO = { modo: '6', de: 0, ate: 0 };
let filtro = { ...PADRAO };
// Janela aberta quando o usuário tocou numa OS: ao voltar para as Estatísticas, ela reabre.
let reabrir = null; // { ano, mes, qual: 'servicos' | 'valor' }
/** Volta ao filtro padrão, 6 meses (tocar de novo na aba Estatísticas). */
export function zerarEstatisticas() { filtro = { ...PADRAO }; reabrir = null; }

const mesAtual = () => { const h = new Date(); return numeroDoMes(h.getFullYear(), h.getMonth() + 1); };
/** Primeiro e último mês do filtro. */
function intervalo() {
  const hoje = mesAtual();
  if (filtro.modo === 'periodo') return [filtro.de, filtro.ate];
  if (filtro.modo === 'ano') { const { ano } = mesDoNumero(hoje); return [numeroDoMes(ano, 1), numeroDoMes(ano, 12)]; }
  return [hoje - Number(filtro.modo) + 1, hoje];
}
const mesCurto = (n) => { const { ano, mes } = mesDoNumero(n); return MESES[mes - 1].slice(0, 3) + ' de ' + ano; };
const nomeDoMes = ({ ano, mes }) => MESES[mes - 1] + ' de ' + ano;

/**
 * Anos embaixo do gráfico, cada um na largura dos seus meses. O que não tem largura para o número fica só com a linha;
 * quando nem um ano inteiro tem, aparece o número de um ano a cada tantos, contando do último.
 */
function anosDoEixo(meses, longo) {
  const anos = [...new Set(meses.map((m) => m.ano))].map((ano) => [ano, meses.filter((m) => m.ano === ano).length]);
  const cada = Math.ceil(0.1 * meses.length / 12);
  const semNumero = (i, n) => longo && (cada > 1 ? (anos.length - 1 - i) % cada > 0 : n / meses.length < 0.1);
  return `<div class="anos-eixo${longo ? ' anos-eixo-longo' : ''}" aria-hidden="true">${anos.map(([ano, n], i) => `<span style="--n:${n}"><b>${semNumero(i, n) ? '' : ano}</b></span>`).join('')}</div>`;
}

/**
 * Gráfico de colunas empilhadas. partes: [{ valores, classe }] de baixo para cima; o rótulo é a soma.
 * Cada coluna com valor é um botão que abre a janela do mês.
 */
function barras(meses, partes, rotulo, descricao, qual) {
  const somas = Array.from({ length: meses.length }, (_, i) => partes.reduce((t, p) => t + (p.valores[i] || 0), 0));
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
          ? `<button type="button" class="coluna coluna-toque" data-i="${i}" data-qual="${qual}" aria-label="${esc(nomeDoMes(meses[i]) + ': ' + rotulo(v) + '. Ver o mês')}">${conteudo}</button>`
          : `<div class="coluna" aria-hidden="true">${conteudo}</div>`;
      }).join('')}
    </div>
    <div class="siglas${meses.length > 6 ? '' : ' siglas-nomes'}" aria-hidden="true">${meses.map((m) => `<span>${MESES[m.mes - 1].slice(0, meses.length > 6 ? 1 : 3)}</span>`).join('')}</div>
    ${filtro.modo === 'ano' ? '' : anosDoEixo(meses, false)}`;
}

const listra = (id, cor, clara) => `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="${clara}"/><rect width="4" height="8" fill="${cor}"/></pattern>`;

/** Gráfico de área: só o lugar; quem desenha é desenharArea, que precisa da largura na tela. */
const area = (meses, descricao, qual) => `<div class="area-g" data-area="${qual}" role="img" aria-label="${esc(descricao)}"></div>${anosDoEixo(meses, true)}`;

/**
 * Desenha o gráfico de área: as partes empilhadas, um ponto por mês no total, a escala à esquerda (marcasEscala) e a
 * linha pontilhada no maior valor. partes: como em barras. Os tamanhos acompanham a letra do celular.
 */
function desenharArea(el, meses, partes, inteiro) {
  const largura = el.clientWidth;
  if (!largura) return;
  const k = Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16);
  const esq = 36 * k;
  const topo = 14 * k;
  const base = 140 * k;
  const passo = (largura - esq) / meses.length;
  const acum = [meses.map(() => 0)];
  partes.forEach((p, n) => acum.push(meses.map((_, i) => acum[n][i] + (p.valores[i] || 0))));
  const total = acum[partes.length];
  const max = Math.max(...total);
  const escala = inteiro ? 1 : 1000;
  const x = (i) => (esq + passo * (i + 0.5)).toFixed(1);
  const y = (v) => (base - (max ? v / max : 0) * (base - topo)).toFixed(1);
  const pontos = (lista) => lista.map((v, i) => x(i) + ' ' + y(v));
  const linha = 'M' + pontos(total).join('L');
  const bolas = pontos(total).map((p) => 'M' + p + 'h0.01').join('');
  const tam = passo < 5 ? 2 : passo < 11 ? 4 : 6;
  const marcas = marcasEscala(max / escala, inteiro).map((v) => v * escala);
  const numero = (v, texto, classe = '') => `<span class="area-n${classe}" style="top:${y(v)}px">${texto}</span>`;
  el.style.height = 150 * k + 'px';
  el.parentElement.style.setProperty('--area-esq', esq + 'px');
  el.innerHTML = `<svg width="${largura}" height="${150 * k}" aria-hidden="true">
      <defs>${listra('listra-concluida', '#3B78C4', '#B9CFEB')}${listra('listra-aberta', '#E08A1E', '#F5CF9E')}</defs>
      ${partes.map((p, n) => `<path class="area-${p.classe}" d="M${pontos(acum[n + 1]).join('L')}L${pontos(acum[n]).reverse().join('L')}Z"/>`).join('')}
      <path class="area-grade" d="${marcas.slice(1).map((v) => `M${esq} ${y(v)}H${largura}`).join('')}"/>
      <path class="area-base" d="M${esq} ${base}H${largura}"/>
      ${max ? `<path class="area-max" d="M${esq} ${topo}H${largura}"/>` : ''}
      <path class="area-linha" d="${linha}"/>
      <path class="area-aro" d="${bolas}" stroke-width="${tam * 1.5}"/><path class="area-pontos" d="${bolas}" stroke-width="${tam}"/>
      <g class="area-destaque"></g>
    </svg>
    ${marcas.map((v) => numero(v, numeroEscala(v / escala))).join('')}
    ${max ? numero(max, inteiro ? max : maximoEscala(max / escala), ' area-n-max') : ''}`;
  // Tocar em qualquer lugar do gráfico vale para o ponto mais perto (mês sem nada não abre, como nas colunas).
  el.pontoEm = (clienteX) => {
    const i = Math.max(0, Math.min(meses.length - 1, Math.floor((clienteX - el.getBoundingClientRect().left - esq) / passo)));
    return total[i] ? i : -1;
  };
  el.destacar = (i) => {
    el.querySelector('.area-destaque').innerHTML = i < 0 ? '' : `<path class="area-mes" d="M${x(i)} ${topo}V${base}"/><circle cx="${x(i)}" cy="${y(total[i])}" r="6"/>`;
  };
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
  const CHIPS = () => [['ano', String(new Date().getFullYear())], ['12', '1 ano'], ['6', '6 meses'], ['3', '3 meses'], ['periodo', 'Período']];
  let observador = null;

  /** Mostra inteiro o chip marcado, quando a linha não cabe na tela e rola de lado. */
  function mostrarChip(suave) {
    const linha = raiz.querySelector('.chips-periodo');
    const sel = linha && linha.querySelector('.sel');
    if (!sel || linha.scrollWidth <= linha.clientWidth + 1) return;
    const parado = !suave || matchMedia('(prefers-reduced-motion: reduce)').matches;
    linha.scrollTo({ left: sel.offsetLeft - linha.offsetLeft - (linha.clientWidth - sel.offsetWidth) / 2, behavior: parado ? 'auto' : 'smooth' });
  }

  function redesenhar() {
    const topo = raiz.querySelector('main').scrollTop;
    const lado = raiz.querySelector('.chips-periodo').scrollLeft;
    desenhar();
    raiz.querySelector('main').scrollTop = topo;
    raiz.querySelector('.chips-periodo').scrollLeft = lado;
    mostrarChip(true);
  }

  function trocarModo(modo) {
    if (modo === filtro.modo) return;
    if (modo === 'periodo') {
      // Começa com os meses que estavam na tela (sem os que ainda não chegaram).
      const [de, ate] = intervalo();
      filtro = { modo, de, ate: Math.min(ate, mesAtual()) };
    } else filtro = { ...filtro, modo };
    const saindo = raiz.querySelector('.campos-periodo');
    redesenhar();
    raiz.querySelector('.chips-periodo .sel').focus({ preventScroll: true });
    if (modo === 'periodo') animarCampos(raiz.querySelector('.campos-periodo'), true);
    else if (saindo) subirCampos(saindo);
  }

  /** Ao sair do Período, os campos (que já não fazem parte da tela) voltam só para subir e somem no fim. */
  function subirCampos(campos) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    campos.inert = true;
    raiz.querySelector('.chips-periodo').after(campos);
    animarCampos(campos, false).onfinish = () => campos.remove();
  }

  /** Os campos "De" e "Até" descem de trás dos chips (ou sobem de volta), e o resto da página acompanha. */
  function animarCampos(campos, descer) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    const gap = parseFloat(getComputedStyle(campos.parentElement).rowGap) || 0;
    const opcoes = { duration: 280, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: descer ? 'none' : 'forwards' };
    const ordem = (quadros) => (descer ? quadros : quadros.reverse());
    const a = campos.animate(ordem([
      { height: '0px', marginTop: -gap + 'px', opacity: 0, overflow: 'hidden' },
      { height: campos.offsetHeight + 'px', marginTop: '0px', opacity: 1, overflow: 'hidden' },
    ]), opcoes);
    [...campos.children].forEach((c) => c.animate(ordem([{ transform: 'translateY(-100%)' }, { transform: 'none' }]), opcoes));
    return a;
  }

  function trocarMes(qual) {
    // O campo tocado fica com a borda de destaque enquanto a folha está aberta (ver .campo-mes.ativo no CSS).
    raiz.querySelectorAll('.campo-mes').forEach((c) => c.classList.toggle('ativo', c.dataset.mesFiltro === qual));
    escolherMes({
      titulo: qual === 'de' ? 'A partir de que mês?' : 'Até que mês?',
      valor: filtro[qual],
      min: qual === 'ate' ? filtro.de : 0,
      aoEscolher: (n) => {
        filtro = qual === 'de' ? { ...filtro, de: n, ate: Math.max(n, filtro.ate) } : { ...filtro, ate: n };
        redesenhar();
      },
    });
  }

  function desenhar() {
    const [de, ate] = intervalo();
    const est = lerPeriodo(dados.estatisticas, de, ate, mesAtual());
    const { meses } = est;
    const longo = meses.length > 12;
    // Bloco do quadro "Quantidade de OS": subtítulo e, embaixo, a lista em barras.
    const ranking = (titulo, itens, vazio) => `<div class="bloco-painel">
          <h3 class="subtitulo-painel">${esc(titulo)}</h3>
          ${itens.length ? barrasHorizontais(itens) : `<p class="vazio vazio-peq">${vazio}</p>`}
        </div>`;
    const quando = nomeDoMes(meses[0]) + ' a ' + nomeDoMes(meses[meses.length - 1]);
    const GRAFICOS = {
      valor: {
        partes: [{ valores: est.pagoMes, classe: 'barra-pago' }, { valores: est.futurasMes, classe: 'barra-futuras' }, { valores: est.naoPagoMes, classe: 'barra-naopago' }],
        rotulo: milComVirgula,
        descricao: 'Valor dos serviços por mês, de ' + quando + ', em reais: pago, não pago e parcelas futuras. Toque num mês para ver os valores.',
      },
      servicos: {
        partes: [{ valores: est.concluidasMes, classe: 'barra-concluida' }, { valores: est.concluidasSemCobMes, classe: 'barra-concluida-semcob' },
          { valores: est.abertasMes, classe: 'barra-aberta' }, { valores: est.abertasSemCobMes, classe: 'barra-aberta-semcob' }],
        rotulo: (v) => v,
        descricao: 'OS por mês, de ' + quando + ': concluídas, abertas e sem cobrança. Toque num mês para ver a lista.',
      },
    };
    const grafico = (qual) => {
      const g = GRAFICOS[qual];
      return longo ? area(meses, g.descricao, qual) : barras(meses, g.partes, g.rotulo, g.descricao, qual);
    };
    const campoMes = (qual, rotulo) => `<div class="grupo"><span class="rotulo-mes" id="rot-${qual}">${rotulo}</span>
          <button type="button" class="campo campo-mes" id="mes-${qual}" data-mes-filtro="${qual}" aria-labelledby="rot-${qual} mes-${qual}">${mesCurto(filtro[qual])}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#56605B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/></svg></button></div>`;
    raiz.innerHTML = `<div class="tela">
      <header class="cab-principal cab-centro">
        <h1>Estatísticas</h1>
      </header>
      <main class="conteudo conteudo-est">
        <div class="chips-periodo" role="group" aria-label="Meses mostrados">${CHIPS().map(([id, r]) => chip(r, filtro.modo === id, `data-modo="${id}"`, 'chip-bloco')).join('')}</div>
        ${filtro.modo === 'periodo' ? `<div class="campos-periodo">${campoMes('de', 'De')}${campoMes('ate', 'Até')}</div>` : ''}
        <div class="numeros">
          <div class="cartao numero"><span class="n n-grande">${est.total}</span><span class="r">Serviços</span></div>
          <div class="cartao numero"><span class="n n-grande">${est.clientesAtendidos}</span><span class="r">Clientes atendidos</span></div>
          <div class="cartao numero"><span class="n n-grande sem-quebra">${milComVirgula(est.recebido)} mil</span><span class="r">Valor dos serviços (R$)</span></div>
        </div>
        <section aria-label="Valor dos serviços por mês" class="cartao painel">
          <h2 class="faixa-titulo">Valor dos serviços por mês</h2>
          <span class="dica dica-grafico">Em R$ mil. Valores recebidos em cada mês, excluindo cortesias, orçamentos e garantias.</span>
          ${legenda([['Pago', 'barra-pago'], ['Não pago', 'barra-naopago'], ['Parcelas futuras', 'barra-futuras']])}
          ${grafico('valor')}
        </section>
        <section aria-label="Quantidade de OS" class="cartao painel painel-lista">
          <h2 class="faixa-titulo">Quantidade de OS</h2>
          <div class="bloco-painel">
            <h3 class="subtitulo-painel">Por mês</h3>
            ${legenda([['Concluídas', 'barra-concluida'], ['Concluídas sem cobrança', 'barra-concluida-semcob'],
              ['Abertas', 'barra-aberta'], ['Abertas sem cobrança', 'barra-aberta-semcob']], 'legenda-quatro')}
            ${grafico('servicos')}
          </div>
          ${ranking('Por clientes', est.clientes.map((c) => [c.nome, c.n]), 'Nenhuma OS neste período.')}
          ${ranking('Por tipo de OS', est.porTipoOS, 'Nenhuma OS neste período.')}
          ${ranking('Por tipo de equipamento', est.equipamentos, 'Nenhum equipamento neste período.')}
        </section>
      </main>
      ${barraInferior('estatisticas')}
    </div>`;
    raiz.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => trocarModo(b.dataset.modo)));
    raiz.querySelectorAll('[data-mes-filtro]').forEach((b) => b.addEventListener('click', () => trocarMes(b.dataset.mesFiltro)));
    raiz.querySelectorAll('.coluna-toque').forEach((b) => b.addEventListener('click', () => {
      abrirMes(raiz, { ...meses[Number(b.dataset.i)], qual: b.dataset.qual }, est);
    }));
    // Gráficos de área: desenhados na largura da tela, e de novo se ela mudar.
    if (observador) observador.disconnect();
    observador = null;
    const areas = [...raiz.querySelectorAll('[data-area]')];
    if (areas.length) {
      const desenharUma = (el) => {
        if (el.larguraDesenhada === el.clientWidth) return;
        el.larguraDesenhada = el.clientWidth;
        desenharArea(el, meses, GRAFICOS[el.dataset.area].partes, el.dataset.area === 'servicos');
      };
      areas.forEach((el) => {
        desenharUma(el);
        el.addEventListener('click', (e) => {
          const i = el.pontoEm ? el.pontoEm(e.clientX) : -1;
          if (i >= 0) abrirMes(raiz, { ...meses[i], qual: el.dataset.area }, est);
        });
      });
      observador = new ResizeObserver((l) => l.forEach((x) => desenharUma(x.target)));
      areas.forEach((el) => observador.observe(el));
    }
    return est;
  }

  const est = desenhar();
  mostrarChip(false);
  // Voltando de uma OS aberta pela janela: a janela reabre (depois que a tela entrou).
  if (reabrir && est.meses.some((m) => m.ano === reabrir.ano && m.mes === reabrir.mes)) {
    const r = reabrir;
    reabrir = null;
    setTimeout(() => { if (raiz.isConnected) abrirMes(raiz, r, est); }, 0);
  }
  return { pai: 'estatisticas' };
}

// ---------- Janela do mês ----------

/**
 * Linha da OS na janela: no de serviços (valor null), a situação (a sem cobrança se vê pelo "—" no valor); no de valores, o
 * pagamento e a parte da OS que conta no mês (valor), com o total dela embaixo quando não é tudo.
 */
function linhaOS(os, valor = null) {
  const noValor = valor !== null;
  const pg = pagamentoOS(os);
  const dia = String(os.DataExpedicao || '').slice(0, 5);
  const sub = ['OS ' + os.numero, dia, noValor ? '' : tiposDaOS(os).join(', ')].filter(Boolean).join(' · ');
  const selo = noValor ? seloPagamento(os) : seloSituacao(os);
  return `<a href="#/os/${esc(os.ID)}" class="linha-mes" data-os>
    <span class="linha-mes-textos"><span class="t">${esc(os.ClienteNome || dados.nomeCliente(os.ClienteID))}</span><span class="d">${esc(sub)}</span><span class="selos">${selo}</span></span>
    <span class="linha-mes-valor"><span class="v">${pg === 'semcobranca' ? '—' : esc(formatarReais(noValor ? valor : os.Total))}</span>${noValor && valor !== numero(os.Total) ? `<span class="sub-peq">de ${esc(formatarReais(os.Total))}</span>` : ''}</span>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#56605B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
  </a>`;
}

/**
 * Janela no centro da tela com o mês tocado. Título, X e o resumo de valores ficam parados; só a lista rola.
 * A coluna do mês (ou o ponto, no gráfico de área) fica em destaque e as outras clareiam enquanto a janela está aberta.
 */
function abrirMes(raiz, { ano, mes, qual }, est) {
  const valor = qual === 'valor';
  const i = est.meses.findIndex((m) => m.ano === ano && m.mes === mes);
  const pago = est.pagoMes[i];
  const futuras = est.futurasMes[i];
  const aReceber = est.naoPagoMes[i];
  const titulo = nomeDoMes({ ano, mes });
  const sub = valor ? '' : resumoServicosMes(est, i);
  const resumo = valor ? `<div class="mes-resumo">
      ${futuras ? `<div class="mes-linha"><span><i class="barra-futuras"></i>Parcelas futuras</span><strong>${esc(formatarReais(futuras))}</strong></div>`
        : `<div class="mes-linha"><span><i class="barra-pago"></i>Pago</span><strong>${esc(formatarReais(pago))}</strong></div>`}
      <div class="mes-linha"><span><i class="barra-naopago"></i>Não pago</span><strong>${esc(formatarReais(aReceber))}</strong></div>
      <div class="mes-linha mes-total"><span>Total do mês</span><strong>${esc(formatarReais(pago + futuras + aReceber))}</strong></div>
    </div>
    <h3 class="mes-subtitulo" data-sub-lista>${aReceber ? 'Falta receber' : futuras ? 'Parcelas futuras' : 'Nada a receber neste mês.'}</h3>` : '';

  const coluna = raiz.querySelector(`.coluna-toque[data-qual="${qual}"][data-i="${i}"]`);
  const grafico = coluna && coluna.closest('.grafico');
  const areaG = raiz.querySelector(`[data-area="${qual}"]`);
  if (grafico) { grafico.classList.add('com-destaque'); coluna.classList.add('destaque'); }
  if (areaG && areaG.destacar) areaG.destacar(i);

  const fundo = document.createElement('div');
  fundo.className = 'folha-fundo janela-fundo';
  fundo.innerHTML = `<div class="janela" role="dialog" aria-modal="true" aria-labelledby="tit-mes">
      <div class="janela-cab">
        <div class="janela-titulos"><h2 id="tit-mes" class="folha-titulo">${esc(titulo)}</h2>${sub ? `<span class="janela-sub">${esc(sub)}</span>` : ''}</div>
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
    if (areaG && areaG.destacar) areaG.destacar(-1);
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
    const linhasDe = (campo) => lista.map((o) => [o, valorNoMes(o, ano, mes, campo)]).filter(([, v]) => v > 0);
    const faltam = valor ? linhasDe('naoPagoMes') : [];
    const cair = valor && futuras ? linhasDe('pagoMes') : [];
    const itens = valor ? [...faltam, ...cair] : lista;
    const h = fundo.querySelector('[data-sub-lista]');
    if (h && faltam.length) h.textContent = 'Falta receber de ' + faltam.length + ' OS';
    const linhas = (l) => l.map(([o, v]) => linhaOS(o, v)).join('');
    area.innerHTML = itens.length && valor
      ? linhas(faltam) + (faltam.length && cair.length ? '<h3 class="mes-subtitulo">Parcelas futuras</h3>' : '') + linhas(cair)
      : itens.length ? itens.map((o) => linhaOS(o)).join('')
      : valor && !aReceber && !futuras ? ''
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
