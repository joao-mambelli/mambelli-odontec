/**
 * Registrar pagamento (#/os/N/pagamento) e Editar pagamento (#/os/N/pagamento/ID).
 *
 * Em cima, a conta da OS ao vivo. Desconto e acréscimo são da OS (o acréscimo só aparece no pagamento parcial).
 * Sem "Registrar pagamento parcial", o pagamento é de tudo o que falta; com ele, do valor digitado. "Preencher com R$ X" põe
 * no campo tudo o que falta, e o valor acompanha o desconto e o acréscimo até ser digitado à mão.
 * Com cartão entre as formas, pergunta quem pagou os juros ou a taxa e, no crédito em 2x ou mais, como o dinheiro vai
 * cair. O crédito em 2x ou mais fica sozinho no pagamento: com outra forma junto, uma folha separa os dois.
 */
import * as dados from '../dados.js';
import { executar } from '../acoes.js';
import { tentar, ir } from '../app.js';
import { esc, icone, chip, cabecalho, abrirFolha, mostrarErro, foto } from '../ui.js';
import {
  dataIso, hojeMeioDia, lerData, lerDataIso, listaSeparada, numeroValor, formatarReais, formatarData, numero,
  pagamentosDaOS, subtotalOS, pagamentoOS,
} from '../regras.js';
import { ehCartao, ehCredito, MAX_PARCELAS, somarMeses, recebimentosDoPagamento } from '../modelo.js';

const reais = (n) => formatarReais(n || 0);
const lerDigitado = (t) => numeroValor(String(t || '').trim()) || 0;
/** Número → texto do campo, como a máscara do teclado do app ("1.234,50"); zero fica vazio. */
const paraCampo = (n) => (numero(n) ? reais(numero(n)).replace(/[^\d.,]/g, '') : '');
const arredondar = (n) => Math.round(n * 100) / 100;
const CREDITO = 'Cartão de crédito';

/** Formas no meio da frase: "do Pix", "a transferência". */
const NOME_FORMA = {
  Pix: ['o', 'Pix'], Dinheiro: ['o', 'dinheiro'], Cheque: ['o', 'cheque'], Boleto: ['o', 'boleto'],
  'Transferência': ['a', 'transferência'], 'Cartão de débito': ['o', 'cartão de débito'],
};

export function telaPagamento({ id, parte, raiz }) {
  const os = dados.os(id);
  const lista = os ? pagamentosDaOS(os) : [];
  const atual = parte ? lista.find((p) => p.ID === parte) : null;
  const titulo = parte ? 'Editar pagamento' : 'Registrar pagamento';
  if (!os || os.ExcluidoEm || (parte && !atual)) {
    raiz.innerHTML = `<div class="tela">${cabecalho(titulo)}<main class="conteudo"><p class="vazio">Pagamento não encontrado.</p></main></div>`;
    return { pai: os ? 'os/' + id : 'os' };
  }

  const subtotal = subtotalOS(os);
  const outros = lista.filter((p) => p !== atual);
  const somaOutros = arredondar(outros.reduce((s, p) => s + numero(p.Valor), 0));
  const r = estadoInicial();
  r.inicial = foto(r);

  function estadoInicial() {
    const comum = { descontoTxt: paraCampo(os.Desconto), acrescimoTxt: paraCampo(os.Acrescimo), segueFalta: false };
    if (atual) {
      const c = atual.Cartao || {};
      const falta = Math.max(0, arredondar(numero(os.Total) - somaOutros));
      return {
        ...comum,
        parcelado: outros.length > 0 || numero(atual.Valor) !== falta,
        valorTxt: paraCampo(atual.Valor),
        formas: listaSeparada(atual.Formas),
        // A OS paga antes de haver a data do pagamento conta na expedição.
        data: dataIso(lerData(atual.Data) || lerData(os.DataExpedicao) || hojeMeioDia()),
        parcelas: c.Parcelas || 1, juros: c.Juros || '', recebidoTxt: c.Juros === 'eu' ? paraCampo(c.Recebido) : '',
        recebimento: c.Parcelas > 1 ? c.Recebimento : '',
        primeira: c.PrimeiraParcela ? dataIso(lerData(c.PrimeiraParcela)) : '',
      };
    }
    const cliente = dados.cliente(os.ClienteID);
    const ultimo = lista[lista.length - 1];
    let formas = listaSeparada(ultimo ? ultimo.Formas : os.FormaPagamento);
    if (!formas.length && !ultimo && cliente) formas = listaSeparada(cliente.Pagamento).slice(0, 1);
    return {
      ...comum, parcelado: lista.length > 0, valorTxt: '', formas, data: dataIso(hojeMeioDia()),
      parcelas: 1, juros: '', recebidoTxt: '', recebimento: '', primeira: '',
    };
  }

  // ---------- Contas ----------

  function conta() {
    const desconto = lerDigitado(r.descontoTxt);
    const acrescimo = lerDigitado(r.acrescimoTxt);
    const total = Math.max(0, arredondar(subtotal - desconto + acrescimo));
    const falta = Math.max(0, arredondar(total - somaOutros));
    return { desconto, acrescimo, total, falta, valor: r.parcelado ? lerDigitado(r.valorTxt) : falta };
  }
  const temCredito = () => r.formas.some(ehCredito);
  const nParcelas = () => (temCredito() ? r.parcelas : 1);
  /** Data da primeira parcela do cartão: a escolhida ou, sem escolher, um mês depois do pagamento. */
  const primeiraParcela = () => {
    if (r.primeira) return r.primeira;
    const d = lerDataIso(r.data);
    return d ? dataIso(somarMeses(d, 1)) : '';
  };
  /** Pagamento como vai para a gravação. */
  const pagamento = () => ({
    ID: atual ? atual.ID : '', Valor: conta().valor, Data: r.data, Formas: r.formas.join('; '),
    Cartao: r.formas.some(ehCartao) ? {
      Parcelas: nParcelas(), Juros: r.juros, Recebido: lerDigitado(r.recebidoTxt), Recebimento: r.recebimento, PrimeiraParcela: primeiraParcela(),
    } : null,
  });

  // ---------- Pedaços da tela ----------

  const linha = (a, b, classe = '') => `<div class="tab-linha ${classe}"><span>${a}</span><span>${b}</span></div>`;
  function contaHtml() {
    const c = conta();
    const ja = atual ? 'Outros pagamentos' : `Já pago (${outros.length} ${outros.length === 1 ? 'parcela' : 'parcelas'})`;
    return linha('Valor da OS', reais(subtotal))
      + (c.desconto ? linha('Desconto', '− ' + reais(c.desconto)) : '')
      + (c.acrescimo ? linha('Acréscimo', '+ ' + reais(c.acrescimo)) : '')
      + (somaOutros ? linha(ja, '− ' + reais(somaOutros)) : '')
      + linha('Falta receber', reais(c.falta), 'tab-falta');
  }
  function depoisHtml() {
    const { valor, falta } = conta();
    if (!valor || valor > falta) return '';
    if (valor === falta) return '<div class="depois">Esta parcela <strong>quita</strong> a OS.</div>';
    return `<div class="depois">Restante após esta parcela: <strong class="sem-quebra">${reais(arredondar(falta - valor))}</strong></div>`;
  }
  function parcelasCartaoHtml() {
    const { valor } = conta();
    const primeira = lerDataIso(primeiraParcela());
    const recebido = r.juros === 'eu' ? lerDigitado(r.recebidoTxt) : valor;
    if (!recebido || !primeira) return '';
    const rec = recebimentosDoPagamento({ Valor: valor, Cartao: { Parcelas: nParcelas(), Recebido: recebido, Recebimento: 'mensal', PrimeiraParcela: formatarData(primeira) } });
    const ultima = rec[rec.length - 1];
    return `<div class="depois">${rec.length} parcelas de <strong class="sem-quebra">${reais(ultima.valor / 100)}</strong>, de ${formatarData(rec[0].data)} a ${formatarData(ultima.data)}.</div>`;
  }
  function textoBotao() {
    if (atual) return 'Salvar alterações';
    const { valor, falta } = conta();
    if (!falta) return 'Salvar alterações'; // só o desconto: não há pagamento a registrar
    return valor ? 'Registrar ' + reais(valor) : 'Registrar pagamento';
  }

  const campoReais = (idCampo, rotulo, valor, { opcional = false, depois = '' } = {}) => `<div class="grupo">
      <label for="${idCampo}" class="rot">${rotulo}${opcional ? ' <span class="opc">(opcional)</span>' : ''}</label>
      <div id="caixa-${idCampo}" class="campo campo-reais"${opcional ? '' : ' data-obrig'}><span aria-hidden="true">R$</span><input id="${idCampo}" type="text" inputmode="none" placeholder="0,00" value="${esc(valor)}" autocomplete="off"></div>
      ${depois}
    </div>`;
  const campoData = (idCampo, rotulo, valor) => `<div class="grupo"><label for="${idCampo}" class="rot">${rotulo}</label>
      <input id="${idCampo}" class="campo" type="date" value="${esc(valor)}" required></div>`;
  const escolha = (campo, rotulo, opcoes) => `<div class="grupo" role="group" aria-labelledby="rot-${campo}">
      <span class="rot" id="rot-${campo}">${rotulo}</span>
      <div class="linha-chips" id="grupo-${campo}" data-obrig-grupo>${opcoes.map(([v, t]) => chip(t, r[campo] === v, `data-escolha="${campo}:${v}"`, 'chip-bloco')).join('')}</div>
    </div>`;

  /** Partes que abrem e recolhem com animação (.desliza no CSS): ficam sempre na tela, e aqui se diz quando aparecem. */
  const ABERTO = {
    parcial: () => r.parcelado,
    cartao: () => r.formas.some(ehCartao),
    parcelas: temCredito,
    recebido: () => r.juros === 'eu',
    recebimento: () => nParcelas() > 1,
    primeira: () => nParcelas() > 1 && r.recebimento === 'mensal',
  };
  const desliza = (nome, html) => `<div class="desliza${ABERTO[nome]() ? ' aberto' : ''}" data-desliza="${nome}"${ABERTO[nome]() ? '' : ' inert'}><div class="desliza-corte">${html}</div></div>`;

  const cartaoHtml = () => desliza('cartao', `<section class="bloco-cartao" aria-label="Cartão">
      ${desliza('parcelas', `<div class="grupo"><label for="parcelas" class="rot">Número de parcelas</label>
        <select id="parcelas" class="campo">${Array.from({ length: MAX_PARCELAS }, (_, i) => `<option value="${i + 1}"${i + 1 === nParcelas() ? ' selected' : ''}>${i + 1}x</option>`).join('')}</select></div>`)}
      ${escolha('juros', 'Quem pagou os juros ou a taxa?', [['cliente', 'O cliente'], ['eu', 'Eu']])}
      ${desliza('recebido', campoReais('recebido', 'Valor recebido', r.recebidoTxt))}
      ${desliza('recebimento', escolha('recebimento', 'Como você vai receber?', [['avista', 'À vista'], ['mensal', 'Mês a mês']]))}
      ${desliza('primeira', `<div class="grupo-primeira">${campoData('primeira', 'Data da primeira parcela', primeiraParcela())}<div data-parcelas-cartao>${parcelasCartaoHtml()}</div></div>`)}
    </section>`);

  function desenhar() {
    const { falta } = conta();
    raiz.innerHTML = `<div class="tela">
      ${cabecalho(titulo, { tituloH1: true })}
      <main class="conteudo form">
        <div class="titulo-bloco"><span class="link-cliente cliente-pagto">${esc(os.ClienteNome)}</span><span class="sub">OS ${esc(os.Numero || '—')}</span></div>
        <section class="cartao tabela" aria-label="Conta da OS" data-conta>${contaHtml()}</section>
        ${campoReais('desconto', 'Desconto', r.descontoTxt, { opcional: true })}
        <div class="form-pagto" data-pagamento${falta || atual ? '' : ' hidden'}>
          <div class="bloco-parc${r.parcelado ? ' on' : ''}">
            <button type="button" class="caixa${r.parcelado ? ' marcada' : ''}" role="checkbox" aria-checked="${r.parcelado}" data-parcelado>
              <span class="caixa-quadro">${icone.marcado()}</span><span class="caixa-textos"><span class="t">Registrar pagamento parcial</span></span></button>
            ${desliza('parcial', `<div class="dentro">
              ${campoReais('valor', 'Valor do pagamento parcial', r.valorTxt, { depois: `<button type="button" class="btn-falta" data-preencher>Preencher com ${reais(falta)}</button>` })}
              ${campoReais('acrescimo', 'Acréscimo', r.acrescimoTxt, { opcional: true })}
              <div data-depois>${depoisHtml()}</div>
            </div>`)}
          </div>
          <fieldset class="grupo-fs">
            <legend class="rot">Forma de pagamento <span class="opc">(opcional)</span></legend>
            <div class="chips-grade">${dados.formasPagamento().map((x) => chip(x, r.formas.includes(x), `data-forma="${esc(x)}"`, 'chip chip-alto')).join('')}</div>
          </fieldset>
          ${cartaoHtml()}
          ${campoData('data-pag', 'Data do pagamento', r.data)}
        </div>
        ${atual ? `<button type="button" class="btn btn-perigo-contorno" data-excluir>${icone.lixeira(18)}Excluir pagamento</button>` : ''}
      </main>
      <div class="rodape-acao"><button type="button" class="btn btn-primario" data-enviar>${textoBotao()}</button></div>
    </div>`;
    ligar();
  }

  /** Refaz só o que depende dos valores, sem mexer no campo em que se está digitando. */
  function atualizarContas() {
    const q = (sel) => raiz.querySelector(sel);
    const { falta } = conta();
    if (r.segueFalta && r.parcelado) {
      r.valorTxt = paraCampo(falta);
      const campo = q('#valor');
      if (campo) campo.value = r.valorTxt;
    }
    q('[data-conta]').innerHTML = contaHtml();
    q('[data-pagamento]').hidden = !falta && !atual;
    q('[data-enviar]').textContent = textoBotao();
    // Desmarcado, o que está dentro do quadro fica como estava, para não mudar de tamanho enquanto recolhe.
    if (r.parcelado) {
      q('[data-preencher]').textContent = 'Preencher com ' + reais(falta);
      q('[data-depois]').innerHTML = depoisHtml();
    }
    if (ABERTO.cartao() && ABERTO.primeira()) q('[data-parcelas-cartao]').innerHTML = parcelasCartaoHtml();
  }

  function ligar() {
    const digitar = (sel, campo, antes) => {
      const el = raiz.querySelector(sel);
      if (el) el.addEventListener('input', () => { if (antes) antes(); r[campo] = el.value; atualizarContas(); });
    };
    digitar('#desconto', 'descontoTxt');
    digitar('#acrescimo', 'acrescimoTxt');
    digitar('#recebido', 'recebidoTxt');
    digitar('#valor', 'valorTxt', () => { r.segueFalta = false; });
    const mudar = (sel, f) => { const el = raiz.querySelector(sel); if (el) el.addEventListener('change', () => f(el.value)); };
    mudar('#data-pag', (v) => {
      r.data = v;
      const p = raiz.querySelector('#primeira');
      if (p) p.value = primeiraParcela();
      atualizarContas();
    });
    mudar('#primeira', (v) => { r.primeira = v; atualizarContas(); });
    mudar('#parcelas', (v) => tocarCartao(() => { r.parcelas = Number(v); }));
    raiz.querySelectorAll('[data-forma]').forEach((b) => b.addEventListener('click', () => tocarCartao(() => {
      const f = b.dataset.forma;
      r.formas = r.formas.includes(f) ? r.formas.filter((x) => x !== f) : dados.formasPagamento().filter((x) => x === f || r.formas.includes(x));
    })));
    raiz.querySelectorAll('[data-escolha]').forEach((b) => b.addEventListener('click', () => {
      const [campo, v] = b.dataset.escolha.split(':');
      r[campo] = v;
      atualizarTela();
    }));
    raiz.querySelector('[data-parcelado]').addEventListener('click', () => {
      marcarParcelado(!r.parcelado);
      atualizarTela();
    });
    raiz.querySelector('[data-preencher]').addEventListener('click', () => { r.segueFalta = true; atualizarContas(); });
    raiz.querySelector('[data-enviar]').addEventListener('click', enviar);
    const exc = raiz.querySelector('[data-excluir]');
    if (exc) exc.addEventListener('click', confirmarExcluir);
  }

  function marcarParcelado(sim) {
    r.parcelado = sim;
    r.valorTxt = '';
    r.segueFalta = false;
    // O campo do acréscimo só existe no parcelado: desmarcar desfaz o que foi digitado nele agora.
    if (!sim) r.acrescimoTxt = paraCampo(os.Acrescimo);
  }

  /**
   * Põe na tela o que mudou em r (marcados, partes abertas e campos), sem redesenhar: redesenhar cortaria as animações
   * e faria a tela tremer. O que está recolhido fica como estava, para não mudar de tamanho enquanto some.
   */
  function atualizarTela() {
    const q = (sel) => raiz.querySelector(sel);
    const marcar = (el, sim) => { el.classList.toggle('sel', sim); el.setAttribute('aria-pressed', sim); };
    const por = (sel, valor) => { const el = q(sel); if (el.value !== String(valor)) el.value = valor; };
    q('.bloco-parc').classList.toggle('on', r.parcelado);
    q('[data-parcelado]').classList.toggle('marcada', r.parcelado);
    q('[data-parcelado]').setAttribute('aria-checked', r.parcelado);
    raiz.querySelectorAll('[data-forma]').forEach((b) => marcar(b, r.formas.includes(b.dataset.forma)));
    raiz.querySelectorAll('[data-escolha]').forEach((b) => {
      const [campo, v] = b.dataset.escolha.split(':');
      marcar(b, r[campo] === v);
    });
    // Com o quadro do cartão recolhendo, o que está dentro dele não se mexe.
    raiz.querySelectorAll('[data-desliza]').forEach((el) => {
      const nome = el.dataset.desliza;
      if (!ABERTO.cartao() && nome !== 'cartao' && nome !== 'parcial') return;
      el.classList.toggle('aberto', ABERTO[nome]());
      el.inert = !ABERTO[nome]();
    });
    if (r.parcelado) { por('#valor', r.valorTxt); por('#acrescimo', r.acrescimoTxt); }
    if (temCredito()) por('#parcelas', r.parcelas);
    if (ABERTO.primeira()) por('#primeira', primeiraParcela());
    atualizarContas();
  }

  // ---------- Cartão parcelado com outra forma ----------

  /** Muda as formas ou as parcelas; se o cartão parcelado ficar junto com outra forma, pergunta como separar. */
  function tocarCartao(mudar) {
    const antes = { formas: r.formas, parcelas: r.parcelas };
    mudar();
    if (!temCredito()) r.parcelas = 1;
    atualizarTela();
    if (nParcelas() < 2 || r.formas.length < 2) return;
    const outras = r.formas.filter((f) => !ehCredito(f));
    const [artigo, nome] = NOME_FORMA[outras[0]];
    const uma = outras.length === 1;
    let escolheu = false;
    const f = abrirFolha(`<h2 id="tit-sep" class="folha-titulo">Registre os pagamentos separadamente</h2>
      <p class="folha-texto">O cartão parcelado deve ser registrado separadamente ${uma ? `d${artigo} ${nome}` : 'das outras formas'}.</p>
      <button type="button" class="btn btn-primario" data-outras>Registrar ${uma ? `${artigo} ${nome} primeiro` : 'as outras formas primeiro'}</button>
      <button type="button" class="btn btn-secundario" data-cartao>Registrar o cartão primeiro</button>
      <button type="button" class="btn btn-texto" data-nao>Cancelar</button>`, {
      rotulo: 'tit-sep',
      // Cancelar, tocar fora ou voltar: desfaz só o último toque.
      aoFechar: () => { if (!escolheu && location.hash.includes('/pagamento')) { Object.assign(r, antes); atualizarTela(); } },
    });
    const separar = (formas) => {
      escolheu = true;
      r.formas = formas;
      if (!temCredito()) r.parcelas = 1;
      marcarParceladoVazio();
      f.fechar();
      atualizarTela();
    };
    f.el.querySelector('[data-outras]').addEventListener('click', () => separar(outras));
    f.el.querySelector('[data-cartao]').addEventListener('click', () => separar([CREDITO]));
    f.el.querySelector('[data-nao]').addEventListener('click', f.fechar);
  }
  function marcarParceladoVazio() { r.parcelado = true; r.valorTxt = ''; r.segueFalta = false; }

  // ---------- Registrar, salvar e excluir ----------

  function enviar() {
    const c = conta();
    if (c.desconto > arredondar(subtotal + c.acrescimo) || (atual && !c.total)) return mostrarErro('O desconto é maior que o valor da OS.', 'Desconto inválido');
    if (!atual && !c.falta) return gravar(null);
    if (!c.valor) return mostrarErro('Informe o valor do pagamento parcial.', 'Falta o valor');
    if (r.formas.some(ehCartao)) {
      if (!r.juros) return mostrarErro('Informe quem pagou os juros ou a taxa.', 'Falta uma resposta');
      if (r.juros === 'eu') {
        const recebido = lerDigitado(r.recebidoTxt);
        if (!recebido) return mostrarErro('Informe o valor recebido.', 'Falta o valor');
        if (recebido > c.valor) return mostrarErro('O valor recebido não pode ser maior que o valor do pagamento.', 'Valor inválido');
      }
      if (nParcelas() > 1) {
        if (!r.recebimento) return mostrarErro('Informe como você vai receber.', 'Falta uma resposta');
        if (r.recebimento === 'mensal' && !lerDataIso(primeiraParcela())) return mostrarErro('Escolha a data da primeira parcela.', 'Falta a data');
      }
    }
    if (!lerDataIso(r.data)) return mostrarErro('Escolha a data do pagamento.', 'Falta a data');
    if (c.valor > c.falta) return perguntarAcrescimo(c);
    return gravar(pagamento());
  }

  function perguntarAcrescimo({ valor, falta, acrescimo }) {
    const mais = arredondar(valor - falta);
    const f = abrirFolha(`<h2 id="tit-maior" class="folha-titulo">Valor maior que o restante</h2>
      <p class="folha-texto">Faltam ${reais(falta)} e você digitou ${reais(valor)}. A diferença de <strong>${reais(mais)}</strong> é um acréscimo?</p>
      <button type="button" class="btn btn-primario" data-sim>Sim, é acréscimo</button>
      <button type="button" class="btn btn-texto" data-nao>Corrigir valor</button>`, { rotulo: 'tit-maior' });
    f.el.querySelector('[data-nao]').addEventListener('click', f.fechar);
    f.el.querySelector('[data-sim]').addEventListener('click', () => {
      const pag = pagamento();
      f.fechar();
      gravar(pag, arredondar(acrescimo + mais));
    });
  }

  async function gravar(pag, acrescimo = conta().acrescimo) {
    const ok = await tentar(() => executar('salvarPagamento', { id, pagamento: pag, desconto: conta().desconto, acrescimo }));
    if (ok) ir('os/' + id, { substituir: true });
  }

  function confirmarExcluir() {
    const nome = listaSeparada(atual.Formas).join(', ') || 'Pagamento';
    const fica = { parte: 'A OS voltará a ficar paga em parte.', pendente: 'A OS voltará a ficar não paga.', paga: 'A OS continuará paga.' }[
      pagamentoOS({ ...os, Pagamentos: outros })] || '';
    const f = abrirFolha(`<h2 id="tit-exc-pag" class="folha-titulo">Excluir este pagamento?</h2>
      <p class="folha-texto">${esc(nome)} de ${reais(atual.Valor)}${atual.Data ? ', em ' + esc(atual.Data) : ''}. ${fica}</p>
      <button type="button" class="btn btn-perigo" data-sim>Excluir pagamento</button>
      <button type="button" class="btn btn-texto" data-nao>Cancelar</button>`, { rotulo: 'tit-exc-pag' });
    f.el.querySelector('[data-nao]').addEventListener('click', f.fechar);
    f.el.querySelector('[data-sim]').addEventListener('click', async () => {
      f.fechar();
      const ok = await tentar(() => executar('excluirPagamento', { id, pagamentoId: atual.ID }));
      if (ok) ir('os/' + id, { substituir: true });
    });
  }

  desenhar();
  return { pai: 'os/' + id, alterado: () => foto(r) !== r.inicial };
}
