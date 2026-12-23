/**
 * Lista de modificações entre duas versões de um documento da OS (a comparação é feita em js/comparar.js): dentro do
 * aviso "Houve modificações…" da tela da OS e nos cartões entre as versões do histórico de compartilhamentos.
 */
import { esc } from '../ui.js';
import { tipoENome } from './comum.js';

const svg = (caminho, tam, traco = 2) => `<svg width="${tam}" height="${tam}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${traco}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${caminho}</svg>`;
const SETAS = '<path d="M5 9h13l-3.5-3.5M19 15H6l3.5 3.5"/>';
const ICONE_ALERTA = svg('<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/>', 18);
const ICONE_ABRIR = svg('<path d="M5 9l7 7 7-7"/>', 20, 2.4);
const ICONE_PARA = svg('<path d="M9 5l7 7-7 7"/>', 12, 2.8);
const ACAO = {
  inclusao: { nome: 'Inclusão', plural: 'Inclusões', icone: svg('<path d="M12 6v12M6 12h12"/>', 16, 2.6) },
  troca: { nome: 'Troca', plural: 'Trocas', icone: svg(SETAS, 16, 2.6) },
  remocao: { nome: 'Remoção', plural: 'Remoções', icone: svg('<path d="M6 12h12"/>', 16, 2.6) },
};

const quantas = (n) => n + (n === 1 ? ' modificação' : ' modificações');

const pedacos = (lista) => lista.map((p) => (p.mudou ? `<mark>${esc(p.t)}</mark>` : esc(p.t))).join('');
const quadroTexto = (rotulo, html, classe = '') => `<span class="mod-texto ${classe}"><span class="r">${rotulo}</span><span>${html}</span></span>`;

/** Uma troca: os quadros "Antes" e "Depois" lado a lado, da mesma altura. No texto comprido, com o que mudou marcado. */
function troca(t) {
  const rotulo = t.rotulo ? `<span class="mod-det">${esc(t.rotulo)}</span>` : '';
  const texto = (v) => (t.longo ? (v.some((p) => p.t) ? pedacos(v) : 'Vazio') : esc(v));
  return `${rotulo}<span class="mod-antes-depois">${quadroTexto('Antes', texto(t.de))}${ICONE_PARA}${quadroTexto('Depois', texto(t.para), t.longo ? '' : 'mod-novo')}</span>`;
}

const detalhes = (l) => l.map((d) => `<span class="mod-det">${esc(d)}</span>`).join('');
const comValor = (nome, valor, classe) => `<span class="mod-valor ${classe}"><span>${esc(nome)}</span>${valor ? `<span class="v">${esc(valor)}</span>` : ''}</span>`;

/** Equipamento ou certificado que entrou ou saiu, com os dados na mesma ordem do cartão da via da OS. */
const cartao = (c) => `<span class="mod-nome">${tipoENome(c.tipo, c.nome)}</span>
    ${detalhes([c.ident, c.info].filter(Boolean))}
    ${c.linhas.map((l) => `<span class="mod-linha-proc">${comValor(l.nome, l.valor, '')}${detalhes(l.detalhes)}</span>`).join('')}
    ${c.total ? `<span class="mod-linha-proc">${comValor('Valor do equipamento', c.total, 'mod-titulo')}</span>` : ''}
    ${c.extras.length ? `<span class="mod-linha-proc">${c.extras.map((e) => `<span class="mod-extra"><strong>${esc(e.rotulo)}:</strong>${e.texto.includes('\n') ? '\n' : ' '}${esc(e.texto)}</span>`).join('')}</span>` : ''}`;

/**
 * Troca: título e os quadros "Antes" e "Depois". Inclusão e remoção: o que entrou ou saiu num quadro branco; no texto
 * de um campo (observações, defeito relatado), o nome do campo fica fora, como nas trocas.
 */
function item(i) {
  const titulo = comValor(i.titulo, i.valor, 'mod-titulo');
  if (i.acao === 'troca') return `<li>${titulo}${i.trocas.map(troca).join('')}</li>`;
  if (i.campo && i.detalhes.length) return `<li>${titulo}<span class="mod-texto mod-sozinho">${esc(i.detalhes.join('\n'))}</span></li>`;
  return `<li class="mod-caixa">${i.cartao ? cartao(i.cartao) : titulo + detalhes(i.detalhes)}</li>`;
}

/** Um quadro para cada tipo de modificação, com tudo o que é daquele tipo: trocas, inclusões e, por último, remoções. */
const quadro = (lista, acao) => {
  const l = lista.filter((i) => i.acao === acao);
  if (!l.length) return '';
  return `<div class="mod-item mod-${acao}">
    <span class="mod-acao">${ACAO[acao].icone}${l.length === 1 ? ACAO[acao].nome : ACAO[acao].plural}</span>
    <ul>${l.map(item).join('')}</ul>
  </div>`;
};
const quadros = (lista) => ['troca', 'inclusao', 'remocao'].map((acao) => quadro(lista, acao)).join('');

/** Equipamento (ou certificado) que mudou: nome, dados dele e procedimentos. */
function equipamentoMudado(g) {
  const deProc = (i) => !!(i.parteAntes || i.parteDepois || i.ordem);
  const procs = g.itens.filter(deProc);
  return `<div class="mod-equip">
    <h4 class="mod-nome">${tipoENome(g.tipo, g.nome)}</h4>
    ${quadros(g.itens.filter((i) => !deProc(i)))}
    ${procs.length ? `<h5 class="mod-sub">Procedimentos</h5>${quadros(procs)}` : ''}
  </div>`;
}

/** Seção de equipamentos ou certificados: a ordem, os que mudaram, os que entraram e os que saíram. */
function secao(grupos) {
  const mudou = (g) => !!g.nome && !g.itens.some((i) => i.cartao);
  const soltos = grupos.filter((g) => !mudou(g)).flatMap((g) => g.itens);
  return quadro(soltos, 'troca') + grupos.filter(mudou).map(equipamentoMudado).join('') + quadro(soltos, 'inclusao') + quadro(soltos, 'remocao');
}

/** HTML da lista: um bloco por assunto (ordem de serviço, equipamentos, valores, pagamento…). */
export function listaModificacoes(r) {
  const blocos = [];
  r.grupos.forEach((g) => {
    const ultimo = blocos[blocos.length - 1];
    if (g.secao && ultimo && ultimo.secao === g.secao) ultimo.grupos.push(g);
    else blocos.push({ secao: g.secao, titulo: g.secao || g.nome, grupos: [g] });
  });
  return blocos.map((b) => `<div class="mod-grupo"><h3 class="mod-secao">${esc(b.titulo)}</h3>${b.secao ? secao(b.grupos) : quadros(b.grupos[0].itens)}</div>`).join('');
}

/** Parte que abre e recolhe (.desliza no CSS); começa fechada. */
const recolhido = (html) => `<div class="desliza" data-mod-corpo inert><div class="desliza-corte">${html}</div></div>`;

/** Aviso da tela da OS. r = comparar(...); sem a lista (null ou vazia), só o texto, que não abre. */
export function avisoModificacoes(texto, r) {
  const linha = `${ICONE_ALERTA}<span>${esc(texto)}</span>`;
  if (!r || !r.total) return `<div class="arq-aviso" role="status">${linha}</div>`;
  const fechado = r.total === 1 ? 'Ver a modificação' : 'Ver as ' + quantas(r.total);
  return `<div class="arq-aviso arq-aviso-abre">
    <button type="button" class="mod-botao" data-mod-abrir aria-expanded="false">
      <span class="mod-linha">${linha}</span>
      <span class="mod-ver"><span data-fechado="${fechado}" data-aberto="${r.total === 1 ? 'Esconder a modificação' : 'Esconder as modificações'}">${fechado}</span>${ICONE_ABRIR}</span>
    </button>
    ${recolhido(`<div class="mod-lista">${listaModificacoes(r)}</div>`)}
  </div>`;
}

/** Cartão entre duas versões do histórico. de e para: datas das versões, já em texto. */
export function entreVersoes(r, de, para) {
  let cartao;
  if (!r) cartao = '<div class="mod-nada">Houve modificações</div>';
  else if (!r.total) cartao = '<div class="mod-nada">Sem modificações</div>';
  else {
    cartao = `<div class="mod-cartao">
      <button type="button" class="mod-botao" data-mod-abrir aria-expanded="false"><span>${svg(SETAS, 18, 2.6)}${quantas(r.total)}</span>${ICONE_ABRIR}</button>
      ${recolhido(`<div class="mod-lista"><p class="mod-datas">De ${esc(de)}<br>para ${esc(para)}</p>${listaModificacoes(r)}</div>`)}
    </div>`;
  }
  return `<div class="mod-entre">${cartao}</div>`;
}

/** Liga os botões que abrem e recolhem as listas. */
export function ligarModificacoes(raiz) {
  raiz.querySelectorAll('[data-mod-abrir]').forEach((b) => b.addEventListener('click', () => {
    const corpo = b.parentElement.querySelector('[data-mod-corpo]');
    const abrir = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(abrir));
    corpo.classList.toggle('aberto', abrir);
    corpo.inert = !abrir;
    const t = b.querySelector('[data-fechado]');
    if (t) t.textContent = abrir ? t.dataset.aberto : t.dataset.fechado;
  }));
}
