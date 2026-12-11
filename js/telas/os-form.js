/**
 * Telas 20. Abrir OS e 25. Editar OS, com as subtelas 21. Equipamento na OS, 22. Adicionar procedimento
 * (do equipamento) e 23. Adicionar procedimento geral.
 *
 * O formulário vive num rascunho em memória, para as subtelas poderem ir e voltar sem perder nada:
 *   #/os/nova?cliente=C&equip=E  → cria o rascunho e troca o endereço por #/os/form
 *   #/os/O0001/editar            → rascunho a partir da OS
 *   #/os/form                    → o formulário
 *   #/os/form/equip              → equipamento em edição (cópia; só entra na OS ao tocar em "Salvar na OS")
 *   #/os/form/proc/geral | item  → escolher um procedimento
 *
 * Garantia e validade são de cada procedimento (padrão do cadastro, editável aqui). O equipamento renova a
 * validade (e gera certificado, se o tipo gerar) quando um procedimento dele tem validade. Só um procedimento
 * por equipamento pode ter validade: com um na lista, a validade dos outros fica travada em Sem validade.
 */
import * as dados from '../dados.js';
import { executar } from '../acoes.js';
import { ofertaCadastro } from '../modelo.js';
import { tentar, ir, voltar } from '../app.js';
import { esc, icone, cabecalho, chip, abrirFolha, mostrarErro, avisarNaProxima, foto } from '../ui.js';
import {
  dataIso, hojeMeioDia, lerDataIso, lerData, validadeMesAno, listaSeparada, valorDigitadoValido, numeroValor,
  formatarReais, nomeEquipamento, textoIdentificacao, textoSugerido, textoComOS, semValor,
  valorItem, totaisOS, trocarCampos, ETIQUETAS_TEXTO, textoUnidade, valorProcedimento, temCustomizado, fimGarantia, formatarData,
  lerGarantia, maiusculas, voltarCampos, textoMeses,
} from '../regras.js';
import {
  escolhaValidade, ligarValidade, escolhaGarantia, ligarGarantia, estadoGarantia, redesenharMantendo,
} from './comum.js';
import { linhaProc as linhaProcOS, linhaTotal, cartaoSomaEquip, confirmarExcluirOS, rotulado } from './os-detalhe.js';

let rascunho = null;

const reais = (n) => formatarReais(n || 0);
/** Valor digitado ("1.234,50") → número; vazio → ''. */
const lerDigitado = (t) => (String(t || '').trim() === '' ? '' : numeroValor(t));
/** Número → texto do campo ("150,00"). */
const paraCampo = (n) => (n === '' || n === null || n === undefined ? '' : Number(n).toFixed(2).replace('.', ','));
const isoDe = (ddmmaaaa) => { const d = lerData(ddmmaaaa); return d ? dataIso(d) : ''; };
/** Procedimento que dá a validade ao equipamento: só um por equipamento pode ter validade (undefined se nenhum tem). */
const procComValidade = (procs, ignorar = -1) => procs.find((p, i) => i !== ignorar && (Number(p.ValidadeMeses) || 0) > 0);
/** Validade do equipamento: a do procedimento que tem validade (0 = não renova a validade). */
const validadeDoItem = (it) => { const p = procComValidade(it.procedimentos); return p ? Number(p.ValidadeMeses) : 0; };

function semDados(raiz, titulo) {
  raiz.innerHTML = `<div class="tela">${cabecalho(titulo)}<main class="conteudo"><p class="vazio">Esta OS não está mais aberta para edição. Volte para a lista de Ordens de Serviço.</p></main></div>`;
  return { pai: 'os' };
}

// ---------- Rascunho ----------

function novoItem(equipamentoId) {
  const e = dados.equipamento(equipamentoId);
  const comCertTipo = dados.geraCertificado(e.Tipo);
  const servicos = dados.servicosConcluidos(equipamentoId);
  const anteriores = servicos.map((s) => s.item);
  const ultimaCert = anteriores.find((i) => String(i.Texto || '').trim());
  const sug = textoSugerido(e, anteriores, dados.tipo(e.Tipo));
  return {
    ID: '',
    EquipamentoID: equipamentoId,
    Data: rascunho.DataExpedicao,
    DefeitoRelatado: '',
    Observacao: '',
    Assinado: ultimaCert ? String(ultimaCert.Assinado).toUpperCase() === 'TRUE' : comCertTipo,
    Texto: maiusculas(voltarCampos(sug.texto, e)),
    textoOrigem: sug.origem ? servicos.find((s) => s.item === sug.origem) : null,
    editandoTexto: false,
    customOn: false,
    ValorCustomizado: '',
    procedimentos: [],
  };
}

function iniciarNova(clienteId, equipamentoId) {
  const c = clienteId ? dados.cliente(clienteId) : null;
  rascunho = {
    chave: 'nova',
    ClienteID: c && !c.ExcluidoEm ? c.ID : '',
    Tipos: [],
    DataExpedicao: dataIso(hojeMeioDia()),
    descontoTxt: '',
    formas: [],
    Paga: false,
    QuemAcompanhou: '',
    Observacoes: '',
    itens: [],
    gerais: [],
    itemEditando: null,
  };
  if (equipamentoId && dados.equipamento(equipamentoId)) rascunho.itens.push(novoItem(equipamentoId));
  rascunho.inicial = foto(rascunho);
}

function iniciarEdicao(osId) {
  const c = dados.osCompleta(osId);
  const procCopia = (p) => ({
    ProcedimentoID: p.ProcedimentoID, Nome: p.Nome, Descricao: p.Descricao, Observacoes: p.Observacoes || '', Quantidade: Number(p.Quantidade) || 1,
    Unidade: p.Unidade || 'vez', ValorUnitario: Number(p.ValorUnitario) || 0,
    GarantiaMeses: lerGarantia(p.GarantiaMeses) || 0, ValidadeMeses: p.ItemID ? Number(p.ValidadeMeses) || 0 : 0,
  });
  rascunho = {
    chave: osId,
    numero: c.os.Numero,
    ClienteID: c.os.ClienteID,
    Tipos: listaSeparada(c.os.Tipos),
    DataExpedicao: isoDe(c.os.DataExpedicao) || dataIso(hojeMeioDia()),
    descontoTxt: Number(c.os.Desconto) ? paraCampo(c.os.Desconto) : '',
    formas: listaSeparada(c.os.FormaPagamento),
    Paga: String(c.os.Paga).toUpperCase() === 'TRUE',
    QuemAcompanhou: maiusculas(c.os.QuemAcompanhou),
    Observacoes: c.os.Observacoes,
    itens: c.itens.map(({ item, procs }) => {
      return {
        ID: item.ID,
        EquipamentoID: item.EquipamentoID,
        Data: isoDe(item.Data),
        DefeitoRelatado: item.DefeitoRelatado,
        Observacao: item.Observacao,
        Assinado: String(item.Assinado).toUpperCase() === 'TRUE',
        // O texto guardado já tem o número; volta a ter [OS] para continuar editável.
        Texto: maiusculas(voltarCampos(String(item.Texto || '').replace(new RegExp('\\bOS ' + c.os.Numero + '\\b', 'gi'), 'OS [OS]'),
          dados.equipamento(item.EquipamentoID))),
        textoOrigem: null,
        editandoTexto: false,
        customOn: temCustomizado(item),
        ValorCustomizado: temCustomizado(item) ? paraCampo(item.ValorCustomizado) : '',
        procedimentos: procs.map(procCopia),
      };
    }),
    gerais: c.gerais.map(procCopia),
    itemEditando: null,
  };
  rascunho.inicial = foto(rascunho);
}

/**
 * Chamado pelo cadastro de equipamento aberto a partir da OS: volta para o formulário da OS e reabre a
 * folha "Adicionar equipamento" com o equipamento novo já escolhido (ele só entra na OS pelo botão da folha).
 */
export function adicionarEquipamentoNaOS(equipamentoId) {
  if (!rascunho) { ir('equipamento/' + equipamentoId, { substituir: true }); return; }
  rascunho.equipEscolhido = equipamentoId;
  ir('os/form', { substituir: true, animacao: 'volta' });
}

function itemParaConta(it) {
  return {
    item: { ValorCustomizado: it.customOn ? lerDigitado(it.ValorCustomizado) : '' },
    procs: it.procedimentos,
  };
}

function totaisDoRascunho() {
  return totaisOS(rascunho.itens.map(itemParaConta), rascunho.gerais, lerDigitado(rascunho.descontoTxt) || 0);
}

// ---------- Rotas ----------

export function telaNovaOS({ busca, raiz }) {
  iniciarNova(busca.get('cliente'), busca.get('equip'));
  history.replaceState({ ...history.state, app: true }, '', '#/os/form');
  return telaFormOS({ raiz });
}

export function telaEditarOS({ id, raiz }) {
  const o = dados.os(id);
  if (!o || o.ExcluidoEm || o.Situacao === 'Concluída') return semDados(raiz, 'Editar OS');
  iniciarEdicao(id);
  history.replaceState({ ...history.state, app: true }, '', '#/os/form');
  return telaFormOS({ raiz });
}

// ---------- 20/25. Formulário ----------

export function telaFormOS({ raiz }) {
  if (!rascunho) return semDados(raiz, 'Nova OS');
  const r = rascunho;
  const editando = r.chave !== 'nova';
  const titulo = editando ? 'Editar OS' : 'Nova OS';
  const pai = editando ? 'os/' + r.chave : 'os';

  function cartaoItem(it, i) {
    const e = dados.equipamento(it.EquipamentoID);
    const conta = itemParaConta(it);
    const valor = valorItem(conta.item, conta.procs);
    const d = lerDataIso(it.Data);
    const ident = textoIdentificacao(e.NumeroSerie);
    const meses = validadeDoItem(it);
    const validade = meses ? (d ? 'Válido até ' + validadeMesAno(d, meses) : '') : 'Sem renovação de validade';
    return `<button type="button" class="cartao bloco-item bloco-item-botao" data-item="${i}" aria-label="${esc(nomeEquipamento(e))}: ver e editar">
      <span class="linha-topo"><span class="nome nome-equip">${esc(nomeEquipamento(e))}</span>${icone.seta()}</span>
      ${ident ? `<span class="ident-equip">${esc(ident)}</span>` : ''}
      ${d ? `<span class="sub-peq">Executado em ${esc(formatarData(d))}</span>` : ''}
      ${validade ? `<span class="sub-peq ${meses ? 'texto-ok' : ''}">${esc(validade)}</span>` : ''}
      ${String(it.DefeitoRelatado || '').trim() ? `<span class="sub-peq quebra-linhas">${esc(rotulado('Defeito(s) relatado(s)', it.DefeitoRelatado.trim()))}</span>` : ''}
      ${String(it.Observacao || '').trim() ? `<span class="sub-peq quebra-linhas">${esc(rotulado('Observações', it.Observacao.trim()))}</span>` : ''}
      <span class="tit-procs">Procedimentos</span>
      <span class="lista-procs">
        ${it.procedimentos.map((p) => linhaProcOS(p, it.customOn, '', '', d)).join('') || '<span class="dica">Nenhum procedimento.</span>'}
        ${linhaTotal(valor)}
      </span>
    </button>`;
  }

  function linhaProc(p, i) {
    return linhaProcOS(p, false, icone.seta(), '#/os/form/proc/geral?i=' + i, lerDataIso(r.DataExpedicao));
  }

  function desenhar() {
    const cliente = dados.cliente(r.ClienteID);
    const clientes = dados.clientesAtivos().slice().sort((a, b) => a.Nome.localeCompare(b.Nome, 'pt-BR'));
    const tot = totaisDoRascunho();
    const avisoSemValor = semValor(r.Tipos);
    const blocoCliente = editando || r.itens.length
      ? `<div class="grupo"><span class="rot">Cliente</span>
          <div class="campo-travado">${icone.cadeado()}${esc(cliente ? cliente.Nome : '')}</div>
</div>`
      : `<div class="grupo"><label for="cliente" class="rot">Cliente</label>
          <select id="cliente" class="campo">
            ${r.ClienteID ? '' : '<option value="" selected disabled>Escolha o cliente</option>'}
            ${clientes.map((c) => `<option value="${esc(c.ID)}"${c.ID === r.ClienteID ? ' selected' : ''}>${esc(c.Nome)}</option>`).join('')}
          </select></div>`;
    raiz.innerHTML = `<div class="tela">
      ${cabecalho(titulo, { tituloH1: true, voltar: 'Voltar sem salvar' })}
      <main class="conteudo form">
        ${blocoCliente}
        <div class="grade-2">
          <div class="grupo"><span class="rot">Nº da OS</span>
            <div class="campo-travado">${icone.cadeado()}${esc(editando ? r.numero : dados.proximaOS())}</div></div>
          <div class="grupo"><label for="expedicao" class="rot">Expedição</label>
            <input id="expedicao" class="campo" type="date" value="${esc(r.DataExpedicao)}"></div>
        </div>
        <fieldset class="grupo-fs">
          <legend class="rot">Tipo da OS</legend>
          <div class="chips-grade">${dados.tiposOS().map((t) => chip(t, r.Tipos.includes(t), `data-tipo-os="${esc(t)}"`, 'chip chip-alto')).join('')}</div>
          ${avisoSemValor ? `<div role="status" class="aviso aviso-alerta">Valores não serão considerados nas estatísticas. OS não poderá ser marcada como paga.</div>` : ''}
          <span class="dica">Selecione 1 ou mais</span>
        </fieldset>
        <section aria-labelledby="tit-equip" class="secao-lista">
          <h2 id="tit-equip" class="secao-titulo">Equipamentos <span class="mudo">(${r.itens.length}) · opcional</span></h2>
          ${r.itens.map(cartaoItem).join('')}
          ${r.itens.length > 1 ? cartaoSomaEquip(r.itens.map((it) => {
            const conta = itemParaConta(it);
            return { nome: nomeEquipamento(dados.equipamento(it.EquipamentoID)), valor: valorItem(conta.item, conta.procs) };
          }), tot.equipamentos) : ''}
          <button type="button" class="btn-adicionar-grande" data-add-equip ${r.ClienteID ? '' : 'disabled'}>${icone.mais(20)}Adicionar equipamento</button>
        </section>
        <section aria-labelledby="tit-gerais" class="secao-lista">
          <h2 id="tit-gerais" class="secao-titulo">Procedimentos gerais <span class="mudo">(${r.gerais.length}) · opcional</span></h2>
          ${r.gerais.length ? `<div class="cartao lista-procs">${r.gerais.map((p, i) => linhaProc(p, i)).join('')}${linhaTotal(tot.gerais)}</div>` : ''}
          <a href="#/os/form/proc/geral" class="btn-adicionar-grande">${icone.mais(20)}Adicionar procedimento geral</a>
        </section>
        <div class="grupo">
          <label for="desconto" class="rot">Desconto <span class="opc">(opcional)</span></label>
          <div class="campo campo-reais"><span aria-hidden="true">R$</span><input id="desconto" type="text" inputmode="none" placeholder="0,00" value="${esc(r.descontoTxt)}" autocomplete="off"></div>
        </div>
        <section aria-label="Totais" class="cartao tabela" data-totais>${htmlTotais(tot)}</section>
        <div class="grupo">
          <label for="quem" class="rot">Quem acompanhou <span class="opc">(opcional)</span></label>
          <input id="quem" class="campo maiusc" type="text" placeholder="Ex.: DRA. ANA, RECEPÇÃO" value="${esc(r.QuemAcompanhou)}">
        </div>
        <div class="grupo">
          <label for="obs-os" class="rot">Observações <span class="opc">(opcional)</span></label>
          <textarea id="obs-os" class="campo-texto campo-linha" rows="1">${esc(r.Observacoes)}</textarea>
        </div>
        ${editando ? `<button type="button" class="btn btn-perigo-contorno" data-excluir-os>${icone.lixeira(18)}Excluir OS</button>` : ''}
      </main>
      <div class="rodape-acao">
        <button type="button" class="btn btn-primario" data-enviar>${editando ? 'Salvar alterações' : 'Abrir OS'}</button>
      </div>
    </div>`;

    const sel = raiz.querySelector('#cliente');
    if (sel) sel.addEventListener('change', async () => {
      r.ClienteID = sel.value;
      // Equipamentos e OS do cliente (para a lista de equipamentos e o texto do último certificado).
      if (r.ClienteID) await tentar(() => dados.carregarCliente(r.ClienteID));
      redesenhar();
    });
    raiz.querySelector('#expedicao').addEventListener('change', (ev) => { r.DataExpedicao = ev.target.value; });
    raiz.querySelectorAll('[data-tipo-os]').forEach((b) => b.addEventListener('click', () => {
      const t = b.dataset.tipoOs;
      r.Tipos = r.Tipos.includes(t) ? r.Tipos.filter((x) => x !== t) : [...r.Tipos, t];
      redesenhar();
    }));
    raiz.querySelectorAll('[data-item]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.item);
      r.itemEditando = { idx: i, item: JSON.parse(JSON.stringify(r.itens[i])) };
      ir('os/form/equip');
    }));
    raiz.querySelector('[data-add-equip]').addEventListener('click', () => escolherEquipamento());
    raiz.querySelector('#desconto').addEventListener('input', (ev) => {
      r.descontoTxt = ev.target.value;
      if (valorDigitadoValido(r.descontoTxt)) raiz.querySelector('[data-totais]').innerHTML = htmlTotais(totaisDoRascunho());
    });
    raiz.querySelector('#quem').addEventListener('input', (ev) => { r.QuemAcompanhou = ev.target.value; });
    raiz.querySelector('#obs-os').addEventListener('input', (ev) => { r.Observacoes = ev.target.value; });
    raiz.querySelector('[data-enviar]').addEventListener('click', enviar);
    const exc = raiz.querySelector('[data-excluir-os]');
    if (exc) exc.addEventListener('click', () => confirmarExcluirOS(dados.os(r.chave), () => {
      rascunho = null;
      ir('os', { substituir: true });
    }));
  }

  function htmlTotais(tot) {
    return `<div class="tab-linha"><span>Equipamentos</span><span>${reais(tot.equipamentos)}</span></div>
      <div class="tab-linha"><span>Procedimentos gerais</span><span>${reais(tot.gerais)}</span></div>
      ${tot.desconto ? `<div class="tab-linha"><span>Desconto</span><span>− ${reais(tot.desconto)}</span></div>` : ''}
      <div class="tab-linha tab-total"><span>Total da OS</span><span>${reais(tot.total)}</span></div>`;
  }

  /**
   * Folha "Adicionar equipamento": escolha numa lista suspensa desenhada dentro da própria folha (o <select>
   * nativo abria a lista fora da folha, atrás do fundo escuro); escolhido = equipamento já selecionado.
   */
  function escolherEquipamento(escolhido = '') {
    const c = dados.cliente(r.ClienteID);
    const naOS = new Set(r.itens.map((i) => i.EquipamentoID));
    const equips = dados.ordenarPorStatus(dados.equipamentosDoCliente(r.ClienteID));
    if (naOS.has(escolhido) || !equips.some(({ e }) => e.ID === escolhido)) escolhido = '';
    const rotuloEquip = (e) => {
      const ident = textoIdentificacao(e.NumeroSerie);
      return nomeEquipamento(e) + (ident ? ' · ' + ident : '');
    };
    const textoEscolha = (id) => {
      const achado = equips.find(({ e }) => e.ID === id);
      return achado ? esc(rotuloEquip(achado.e)) : '<span class="escolha-vazia">Escolha o equipamento</span>';
    };
    const f = abrirFolha(`<h2 id="tit-add-equip" class="folha-titulo">Adicionar equipamento</h2>
      ${equips.length
        ? `<div class="grupo"><span id="rot-equip-os" class="rot">Equipamentos de ${esc(c ? c.Nome : '')}</span>
            <button type="button" id="equip-os" class="campo escolha" aria-haspopup="listbox" aria-expanded="false" aria-controls="lista-equip-os" aria-labelledby="rot-equip-os equip-os">
              <span data-texto>${textoEscolha(escolhido)}</span>${icone.seta(18)}
            </button>
            <div id="lista-equip-os" class="lista-folha escolha-lista" role="listbox" aria-labelledby="rot-equip-os" hidden>
              ${equips.map(({ e }) => `<button type="button" role="option" class="opcao-folha${naOS.has(e.ID) ? ' desativada' : ''}${e.ID === escolhido ? ' sel' : ''}" data-id="${esc(e.ID)}" aria-selected="${e.ID === escolhido}"${naOS.has(e.ID) ? ' disabled' : ''}>
                <span>${esc(nomeEquipamento(e))}${textoIdentificacao(e.NumeroSerie) || naOS.has(e.ID)
                  ? `<span class="d">${esc([textoIdentificacao(e.NumeroSerie), naOS.has(e.ID) ? 'Já está na OS' : ''].filter(Boolean).join(' · '))}</span>` : ''}</span>
              </button>`).join('')}
            </div></div>`
        : `<p class="folha-texto">Equipamentos de ${esc(c ? c.Nome : '')}</p><p class="vazio vazio-peq">Este cliente ainda não tem equipamentos.</p>`}
      <a href="#/cliente/${esc(r.ClienteID)}/novo-equipamento?voltar=os" class="btn btn-secundario" data-cadastrar>${icone.mais(18)}Cadastrar outro equipamento</a>
      <button type="button" class="btn btn-primario" data-adicionar ${escolhido ? '' : 'disabled'}>Adicionar equipamento na OS</button>`, { rotulo: 'tit-add-equip' });
    const campo = f.el.querySelector('#equip-os');
    const lista = f.el.querySelector('#lista-equip-os');
    const botao = f.el.querySelector('[data-adicionar]');
    const abrirLista = (abrir) => {
      lista.hidden = !abrir;
      campo.setAttribute('aria-expanded', String(abrir));
      if (abrir) (lista.querySelector('.sel') || lista).scrollIntoView({ block: 'nearest' });
    };
    if (campo) {
      campo.addEventListener('click', () => abrirLista(lista.hidden));
      lista.addEventListener('click', (ev) => {
        const op = ev.target.closest('[data-id]');
        if (!op || op.disabled) return;
        escolhido = op.dataset.id;
        lista.querySelectorAll('[data-id]').forEach((b) => {
          const sel = b === op;
          b.classList.toggle('sel', sel);
          b.setAttribute('aria-selected', String(sel));
        });
        campo.querySelector('[data-texto]').innerHTML = textoEscolha(escolhido);
        botao.disabled = false;
        abrirLista(false);
        campo.focus({ preventScroll: true });
      });
    }
    f.el.querySelector('[data-cadastrar]').addEventListener('click', f.fechar);
    botao.addEventListener('click', () => {
      if (!escolhido) return;
      const id = escolhido;
      f.fechar();
      r.itemEditando = { idx: -1, item: novoItem(id) };
      ir('os/form/equip');
    });
  }

  async function enviar() {
    if (!r.ClienteID) return mostrarErro('Escolha o cliente da OS.', 'Falta o cliente');
    if (!lerDataIso(r.DataExpedicao)) return mostrarErro('Escolha a data de expedição.', 'Falta a data');
    if (!r.Tipos.length) return mostrarErro('Marque pelo menos um tipo de OS.', 'Falta o tipo');
    if (!r.itens.length && !r.gerais.length) return mostrarErro('Adicione um equipamento ou um procedimento geral.', 'OS vazia');
    if (!valorDigitadoValido(r.descontoTxt)) return mostrarErro('Digite o desconto só com números e vírgula, por exemplo 20,00.', 'Desconto inválido');
    const os = {
      ClienteID: r.ClienteID,
      Tipos: r.Tipos,
      DataExpedicao: r.DataExpedicao,
      Desconto: lerDigitado(r.descontoTxt),
      FormaPagamento: r.formas.join('; '),
      Paga: r.Paga,
      QuemAcompanhou: maiusculas(r.QuemAcompanhou).trim(),
      Observacoes: r.Observacoes.trim(),
      itens: r.itens.map((it) => {
        const e = dados.equipamento(it.EquipamentoID);
        const comCert = validadeDoItem(it) > 0 && dados.geraCertificado(e.Tipo);
        return {
          ID: it.ID,
          EquipamentoID: it.EquipamentoID,
          Data: it.Data,
          DefeitoRelatado: it.DefeitoRelatado.trim(),
          Observacao: it.Observacao.trim(),
          Assinado: comCert && it.Assinado,
          Texto: comCert ? maiusculas(trocarCampos(it.Texto, e)).trim() : '',
          ValorCustomizado: it.customOn ? lerDigitado(it.ValorCustomizado) : '',
          procedimentos: it.procedimentos,
        };
      }),
      gerais: r.gerais,
    };
    let resp;
    const ok = await tentar(async () => {
      if (editando) {
        os.ID = r.chave;
        resp = await executar('salvarOS', { os });
      } else {
        resp = await executar('abrirOS', { os });
      }
    });
    if (!ok) return;
    rascunho = null;
    const o = dados.os(resp.id);
    avisarNaProxima(editando ? 'Alterações salvas.' : 'OS ' + (o ? o.Numero : '') + ' aberta. Quando terminar o serviço, toque em “Concluir OS”.');
    ir('os/' + resp.id, { substituir: true });
  }

  const redesenhar = () => redesenharMantendo(raiz, desenhar);
  desenhar();
  // Volta do cadastro de equipamento: reabre a folha com o equipamento novo escolhido, depois que a
  // troca de tela (e o hashchange, que fecharia a folha) terminou.
  if (r.equipEscolhido) {
    const escolhido = r.equipEscolhido;
    delete r.equipEscolhido;
    setTimeout(() => {
      if (rascunho === r && location.hash === '#/os/form' && raiz.isConnected) escolherEquipamento(escolhido);
    }, 320);
  }
  return { pai, alterado: () => foto(r) !== r.inicial };
}

// ---------- 21. Equipamento na OS ----------

export function telaItemOS({ raiz }) {
  if (!rascunho || !rascunho.itemEditando) return semDados(raiz, 'Equipamento na OS');
  const r = rascunho;
  const ed = r.itemEditando;
  const it = ed.item;
  const e = dados.equipamento(it.EquipamentoID);
  const tipoCert = dados.geraCertificado(e.Tipo);
  const numero = r.chave === 'nova' ? dados.proximaOS() : r.numero;
  // Como o equipamento estava ao abrir esta tela (vale também na volta das telas de procedimento).
  if (ed.inicial === undefined) ed.inicial = foto(it);

  function desenhar() {
    const meses = validadeDoItem(it);
    const comCert = meses > 0 && tipoCert;
    const d = lerDataIso(it.Data);
    const conta = itemParaConta(it);
    const soma = it.procedimentos.reduce((s, p) => s + valorProcedimento(p), 0);
    raiz.innerHTML = `<div class="tela">
      ${cabecalho(ed.idx >= 0 ? 'Editar equipamento na OS' : 'Adicionar equipamento na OS', { voltar: 'Voltar sem salvar o equipamento' })}
      <main class="conteudo form">
        <div class="titulo-bloco">
          <span class="cliente-destaque">${esc(dados.nomeCliente(e.ClienteID))}</span>
          <h1 class="titulo-medio">${esc(nomeEquipamento(e))}</h1>
          ${textoIdentificacao(e.NumeroSerie) ? `<span class="ident-equip">${esc(textoIdentificacao(e.NumeroSerie))}</span>` : ''}
        </div>
        <div class="grupo">
          <label for="data-item" class="rot">Data do serviço</label>
          <input id="data-item" class="campo" type="date" value="${esc(it.Data)}">
        </div>
        <div class="grupo">
          <label for="defeito" class="rot">Defeito(s) relatado(s) <span class="opc">(opcional)</span></label>
          <textarea id="defeito" class="campo-texto campo-linha" rows="1" placeholder="Ex.: não está esquentando">${esc(it.DefeitoRelatado)}</textarea>
        </div>
        <section aria-labelledby="tit-procs" class="secao-lista">
          <h2 id="tit-procs" class="secao-titulo">Procedimentos <span class="mudo">(${it.procedimentos.length}) · opcional</span></h2>
          <div class="cartao lista-procs bloco-procs-item">
            ${it.procedimentos.map((p, i) => linhaProcOS(p, it.customOn, icone.seta(), '#/os/form/proc/item?i=' + i, d)).join('') || '<span class="dica vazio-procs">Nenhum procedimento.</span>'}
            <div class="linha-proc linha-proc-total linha-total-editavel">
              <span data-rot-total>${it.customOn ? 'Total editado' : 'Total'}</span>
              <div class="campo campo-reais campo-total${it.customOn ? ' editado' : ''}"><span aria-hidden="true">R$</span><input id="valor-total" type="text" inputmode="none" placeholder="0,00" value="${esc(it.customOn ? it.ValorCustomizado : paraCampo(soma))}" aria-label="Total do equipamento">${it.customOn ? '' : `<span class="lapis-total" aria-hidden="true">${icone.lapis()}</span>`}</div>
            </div>
            <div class="extras-total"${it.customOn ? '' : ' hidden'}>
              <span class="dica">No PDF da OS, os valores dos procedimentos não serão exibidos.</span>
              <button type="button" class="btn btn-secundario btn-desfazer-total" data-desfazer-total>${icone.renovar()}Voltar ao cálculo automático</button>
            </div>
          </div>
          <a href="#/os/form/proc/item" class="btn-adicionar-grande">${icone.mais(20)}Adicionar procedimento</a>
        </section>
        <div class="grupo">
          <label for="obs-item" class="rot">Observações <span class="opc">(opcional)</span></label>
          <textarea id="obs-item" class="campo-texto campo-linha" rows="1" placeholder="Ex.: borracha da porta ressecada">${esc(it.Observacao)}</textarea>
        </div>
        ${comCert ? `<section aria-labelledby="tit-cert" class="secao-lista">
          <h2 id="tit-cert" class="secao-titulo">Configurações do certificado</h2>
          <div class="cartao bloco-texto">
            <div class="bloco-texto-cab">
              <span class="rot-peq">Texto do certificado</span>
              <button type="button" class="btn-peq" data-alternar-texto>${it.editandoTexto ? 'Pronto' : 'Customizar'}</button>
            </div>
            ${it.editandoTexto
              ? `<textarea id="texto" class="campo-texto maiusc" rows="6" aria-label="Texto do certificado">${esc(it.Texto)}</textarea>
                 <div class="linha-inserir">
                   <span class="dica">Inserir:</span>
                   ${ETIQUETAS_TEXTO.map((x) => `<button type="button" class="chip-inserir" data-tag="${esc(x.tag)}">${esc(maiusculas(x.tag))}</button>`).join('')}
                 </div>
                 <span class="dica">Esse novo texto customizado será utilizado nos futuros certificados desse equipamento.</span>`
              : `<span>${esc(maiusculas(textoComOS(trocarCampos(it.Texto, e), numero)))}</span>`}
          </div>
          <label class="cartao linha-check">
            Certificado com assinatura
            <input type="checkbox" id="assinado" ${it.Assinado ? 'checked' : ''}>
          </label>
        </section>` : ''}
        ${ed.idx >= 0 ? `<button type="button" class="btn btn-perigo-contorno" data-remover>${icone.lixeira(18)}Remover da OS</button>` : ''}
      </main>
      <div class="rodape-acao">
        <button type="button" class="btn btn-primario" data-salvar>Salvar na OS</button>
      </div>
    </div>`;

    raiz.querySelector('#data-item').addEventListener('change', (ev) => { it.Data = ev.target.value; redesenhar(); });
    raiz.querySelector('#defeito').addEventListener('input', (ev) => { it.DefeitoRelatado = ev.target.value; });
    raiz.querySelector('#obs-item').addEventListener('input', (ev) => { it.Observacao = ev.target.value; });
    // Total editável: tocar no campo já conta como total editado (mesmo sem mudar o número).
    // A tela muda no lugar, sem redesenhar, para o teclado não fechar.
    const vt = raiz.querySelector('#valor-total');
    vt.addEventListener('focus', () => {
      if (it.customOn) return;
      it.customOn = true;
      it.ValorCustomizado = vt.value || paraCampo(soma);
      raiz.querySelector('[data-rot-total]').textContent = 'Total editado';
      vt.closest('.campo-total').classList.add('editado');
      const lapis = raiz.querySelector('.lapis-total');
      if (lapis) lapis.remove();
      raiz.querySelectorAll('.bloco-procs-item > .linha-proc:not(.linha-proc-total) > .sem-quebra').forEach((el) => el.classList.add('riscado'));
      raiz.querySelector('.extras-total').hidden = false;
    });
    vt.addEventListener('input', () => { it.ValorCustomizado = vt.value; });
    raiz.querySelector('[data-desfazer-total]').addEventListener('click', () => {
      it.customOn = false;
      it.ValorCustomizado = '';
      redesenhar();
    });
    const ass = raiz.querySelector('#assinado');
    if (ass) ass.addEventListener('change', (ev) => { it.Assinado = ev.target.checked; });
    const txt = raiz.querySelector('#texto');
    if (txt) txt.addEventListener('input', (ev) => { it.Texto = ev.target.value; });
    raiz.querySelectorAll('[data-tag]').forEach((b) => {
      b.addEventListener('mousedown', (ev) => ev.preventDefault()); // mantém o cursor no texto
      b.addEventListener('click', () => {
        const ini = txt.selectionStart ?? txt.value.length;
        const fim = txt.selectionEnd ?? ini;
        const antes = txt.value.slice(0, ini);
        const depois = txt.value.slice(fim);
        const tag = (antes && !/\s$/.test(antes) ? ' ' : '') + maiusculas(b.dataset.tag) + (depois && !/^[\s.,;:]/.test(depois) ? ' ' : '');
        txt.setRangeText(tag, ini, fim, 'end');
        it.Texto = txt.value;
        txt.focus();
      });
    });
    const alt = raiz.querySelector('[data-alternar-texto]');
    if (alt) alt.addEventListener('click', () => { it.editandoTexto = !it.editandoTexto; redesenhar(); });
    const rem = raiz.querySelector('[data-remover]');
    if (rem) rem.addEventListener('click', () => {
      r.itens.splice(ed.idx, 1);
      r.itemEditando = null;
      voltar('os/form');
    });
    raiz.querySelector('[data-salvar]').addEventListener('click', salvar);
  }

  function salvar() {
    if (!lerDataIso(it.Data)) return mostrarErro('Escolha a data do serviço.', 'Falta a data');
    if (it.customOn && (!valorDigitadoValido(it.ValorCustomizado) || String(it.ValorCustomizado).trim() === '')) {
      return mostrarErro('Digite o total editado só com números, por exemplo 120,00.', 'Valor inválido');
    }
    if (validadeDoItem(it) > 0 && tipoCert && !it.Texto.trim()) return mostrarErro('Escreva o texto do certificado.', 'Falta o texto');
    it.editandoTexto = false;
    if (ed.idx >= 0) r.itens[ed.idx] = it;
    else r.itens.push(it);
    r.itemEditando = null;
    voltar('os/form');
  }

  const redesenhar = () => redesenharMantendo(raiz, desenhar);
  desenhar();
  return { pai: 'os/form', alterado: () => foto(it) !== ed.inicial };
}

// ---------- 22/23. Adicionar procedimento ----------

/**
 * Procedimento do equipamento ou geral. A lista suspensa traz os procedimentos cadastrados (Ajustes ›
 * Procedimentos): escolher um preenche todos os campos, que continuam editáveis, até o nome. Sem escolher,
 * é só digitar (procedimento avulso). Garantia (e validade, no equipamento) vêm do cadastro e podem mudar aqui.
 * No rodapé, a caixa "para ser reutilizado" cadastra, atualiza ou restaura o procedimento (e o tipo, se estiver
 * na lixeira) ao tocar no botão; as caixas filhas escolhem os campos que vão para o cadastro (modelo.js).
 */
export function telaProcOS({ id: alvo, busca, raiz }) {
  const r = rascunho;
  const doItem = alvo === 'item';
  if (!r || (doItem && !r.itemEditando)) return semDados(raiz, 'Adicionar procedimento do equipamento na OS');
  const e = doItem ? dados.equipamento(r.itemEditando.item.EquipamentoID) : null;
  const opcoes = doItem ? dados.procedimentosDoTipo(e.Tipo) : dados.procedimentosGerais();
  const lista = doItem ? r.itemEditando.item.procedimentos : r.gerais;
  const idx = busca && busca.has('i') ? Number(busca.get('i')) : -1;
  const atual = idx >= 0 ? lista[idx] : null;
  if (idx >= 0 && !atual) return semDados(raiz, 'Editar procedimento da OS');
  const editandoProc = !!atual;
  // Só um procedimento do equipamento pode ter validade: se outro da lista já tem, a escolha fica travada.
  const outroComValidade = doItem ? procComValidade(lista, idx) : null;
  const validadeTravada = !!outroComValidade;
  // Garantia e validade contam da data do serviço: a do equipamento ou, nos gerais, a expedição.
  const dataBase = lerDataIso(doItem ? r.itemEditando.item.Data : r.DataExpedicao);
  const estado = {
    procId: '', nome: '', descricao: '', observacoes: '', qtd: 1, unidade: 'vez', valorTxt: '',
    ...estadoGarantia(0, 0), meses: 0, custom: false,
  };
  const comValidade = (m) => ({ meses: m, custom: ![0, 6, 12, 24].includes(m) });

  function aplicarOpcao(p) {
    Object.assign(estado, {
      procId: p.ID,
      nome: maiusculas(p.Nome),
      unidade: p.Unidade || 'vez',
      valorTxt: p.ValorPadrao !== '' && p.ValorPadrao !== null && p.ValorPadrao !== undefined ? paraCampo(p.ValorPadrao) : '',
      descricao: p.DescricaoPadrao || '',
      observacoes: p.ObservacoesPadrao || '',
      qtd: 1,
      ...estadoGarantia(p.GarantiaPadraoMeses, 0),
      // Validade travada: a padrão do cadastro não entra (fica Sem validade).
      ...comValidade(doItem && !validadeTravada ? Number(p.ValidadePadraoMeses) || 0 : 0),
    });
  }
  if (atual) {
    Object.assign(estado, {
      procId: atual.ProcedimentoID || '',
      nome: maiusculas(atual.Nome),
      descricao: atual.Descricao || '',
      observacoes: atual.Observacoes || '',
      qtd: Number(atual.Quantidade) || 1,
      unidade: atual.Unidade || 'vez',
      valorTxt: atual.ValorUnitario !== '' && atual.ValorUnitario !== null && atual.ValorUnitario !== undefined ? paraCampo(atual.ValorUnitario) : '',
      ...estadoGarantia(atual.GarantiaMeses, 0),
      ...comValidade(doItem ? Number(atual.ValidadeMeses) || 0 : 0),
    });
  }
  const inicial = foto(estado);

  // Caixa "para ser reutilizado" (fora do estado: marcá-la não conta como alteração do procedimento).
  const lugar = doItem ? e.Tipo : '';
  const tipoDoEquip = doItem ? dados.tipo(e.Tipo) : null;
  const cad = { marcado: false, desmarcados: new Set(), chave: '' };
  let oferta = null;

  /** Campos do cadastro como a tela está agora. */
  function novosDoEstado() {
    const v = String(estado.valorTxt).trim() === '' ? '' : numeroValor(estado.valorTxt);
    return {
      Unidade: estado.unidade,
      ValorPadrao: v === '' || v === null || !Number.isFinite(Number(v)) ? '' : v,
      DescricaoPadrao: estado.descricao.trim(),
      ObservacoesPadrao: estado.observacoes.trim(),
      GarantiaPadraoMeses: estado.gMeses,
      ValidadePadraoMeses: doItem ? estado.meses : 0,
    };
  }

  function calcularOferta() {
    if (doItem && !tipoDoEquip) return null;
    return ofertaCadastro({
      nome: maiusculas(estado.nome), lugar, tipoNaLixeira: dados.tipoExcluido(tipoDoEquip), tipoRotulo: maiusculas(lugar),
      procedimentos: dados.procedimentos(), novos: novosDoEstado(), semValidade: !doItem || validadeTravada, excluido: dados.procExcluido,
    });
  }

  const quadroCaixa = () => `<span class="caixa-quadro">${icone.marcado()}</span>`;
  function htmlCaixa(of) {
    const filhos = of.campos.map(([k, rot]) => {
      const m = !cad.desmarcados.has(k);
      return `<button type="button" role="checkbox" aria-checked="${m}" class="caixa cad-filho${m ? ' marcada' : ''}" data-cad-campo="${k}">
        ${quadroCaixa()}<span class="caixa-textos"><span class="t">${esc(rot)}</span></span></button>`;
    }).join('');
    return `<div class="cad-caixa${cad.marcado ? ' marcada' : ''}">
      <button type="button" role="checkbox" aria-checked="${cad.marcado}" class="caixa cad-principal${cad.marcado ? ' marcada' : ''}" data-cad-principal>
        ${quadroCaixa()}<span class="caixa-textos"><span class="t">${esc(of.texto)}</span></span></button>
      <div class="cad-desliza${cad.marcado && of.campos.length ? ' aberto' : ''}" data-cad-filhos>
        <div class="cad-desliza-dentro">${of.campos.length ? `<div class="cad-filhos" role="group" aria-label="O que vai para o cadastro">${filhos}</div>` : ''}</div>
      </div>
    </div>`;
  }

  /** Marca da caixa principal e abertura das filhas, sem redesenhar (as filhas deslizam). */
  function aplicarMarca() {
    const caixa = raiz.querySelector('.cad-caixa');
    if (!caixa) return;
    caixa.classList.toggle('marcada', cad.marcado);
    const pr = caixa.querySelector('[data-cad-principal]');
    pr.classList.toggle('marcada', cad.marcado);
    pr.setAttribute('aria-checked', String(cad.marcado));
    const fl = caixa.querySelector('[data-cad-filhos]');
    fl.classList.toggle('aberto', cad.marcado && !!(oferta && oferta.campos.length));
  }

  function ligarCaixa() {
    const pr = raiz.querySelector('[data-cad-principal]');
    if (!pr) return;
    pr.addEventListener('click', () => {
      cad.marcado = !cad.marcado;
      if (cad.marcado) {
        // As filhas sempre aparecem todas marcadas.
        cad.desmarcados.clear();
        raiz.querySelectorAll('[data-cad-campo]').forEach((b) => { b.classList.add('marcada'); b.setAttribute('aria-checked', 'true'); });
      }
      aplicarMarca();
    });
    raiz.querySelectorAll('[data-cad-campo]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.cadCampo;
      if (cad.desmarcados.has(k)) cad.desmarcados.delete(k); else cad.desmarcados.add(k);
      const m = !cad.desmarcados.has(k);
      b.classList.toggle('marcada', m);
      b.setAttribute('aria-checked', String(m));
      // Desmarcar todas desmarca a principal.
      if (oferta && oferta.campos.every(([c]) => cad.desmarcados.has(c))) {
        cad.marcado = false;
        aplicarMarca();
      }
    }));
  }

  /**
   * Refaz a caixa conforme o que está na tela. Aparecer e sumir deslizam (a caixa antiga fica até sair);
   * mudar de caso (outro procedimento, outra situação) desmarca.
   */
  function atualizarCaixa() {
    const wrap = raiz.querySelector('[data-cad]');
    if (!wrap) return;
    const of = calcularOferta();
    const chave = of ? of.chave : '';
    if (chave !== cad.chave) { cad.marcado = false; cad.desmarcados.clear(); cad.chave = chave; }
    oferta = of;
    if (of) {
      wrap.querySelector('.cad-desliza-dentro').innerHTML = htmlCaixa(of);
      ligarCaixa();
    }
    void wrap.offsetHeight; // a transição parte do estado atual
    wrap.classList.toggle('aberto', !!of);
  }

  function textoOpcao(p) {
    return p.Nome + ' · ' + (p.ValorPadrao !== '' && p.ValorPadrao !== null && p.ValorPadrao !== undefined
      ? reais(p.ValorPadrao) + ' por ' + textoUnidade(p.Unidade) : 'sem valor padrão');
  }

  function dicaGarantia() {
    if (!estado.gMeses) return 'Sem garantia.';
    return dataBase ? 'Garantia até <strong>' + esc(formatarData(fimGarantia(dataBase, estado.gMeses))) + '</strong>.' : '';
  }

  function dicaValidade() {
    if (!estado.meses) return 'Sem validade';
    return 'Válido até <strong>' + esc(dataBase ? validadeMesAno(dataBase, estado.meses) : '—') + '</strong>.';
  }

  function nomeUnidQtd(q, u) {
    if (u === 'km') return 'km';
    if (u === 'hora') return q === 1 ? 'hora' : 'horas';
    return q === 1 ? 'vez' : 'vezes';
  }
  const larguraQtd = (q) => 'calc(' + Math.max(1, String(q).length) + 'ch + 2px)';

  function desenhar() {
    const valor = numeroValor(estado.valorTxt) || 0;
    const naLista = opcoes.some((p) => p.ID === estado.procId);
    raiz.innerHTML = `<div class="tela">
      ${cabecalho(doItem ? (editandoProc ? 'Editar procedimento do equipamento na OS' : 'Adicionar procedimento do equipamento na OS')
        : (editandoProc ? 'Editar procedimento geral da OS' : 'Adicionar procedimento geral da OS'), { tituloH1: true })}
      <main class="conteudo form">
        ${doItem ? `<div class="titulo-bloco">
          <span class="rot-peq">${esc(dados.nomeCliente(e.ClienteID))}</span>
          <span class="cliente-destaque">${esc(nomeEquipamento(e))}</span>
          ${textoIdentificacao(e.NumeroSerie) ? `<span class="ident-equip">${esc(textoIdentificacao(e.NumeroSerie))}</span>` : ''}
        </div>` : ''}
        <div class="grupo">
          <label for="cat-proc" class="rot">Procedimento cadastrado <span class="opc">(opcional)</span></label>
          <select id="cat-proc" class="campo"${opcoes.length ? '' : ' disabled'}>
            <option value=""${naLista ? '' : ' selected'}>${opcoes.length ? 'Escolher procedimento' : 'Nenhum cadastrado'}</option>
            ${opcoes.map((p) => `<option value="${esc(p.ID)}"${p.ID === estado.procId ? ' selected' : ''}>${esc(textoOpcao(p))}</option>`).join('')}
          </select>
          ${opcoes.length ? '' : `<span class="dica">${doItem ? 'O tipo ' + esc(e.Tipo) + ' ainda não tem procedimentos cadastrados. Cadastre em Ajustes › Procedimentos, ou digite abaixo.'
              : 'Nenhum procedimento geral cadastrado. Cadastre em Ajustes › Procedimentos, ou digite abaixo.'}</span>`}
        </div>
        <div class="grupo"><label for="nome-proc" class="rot">Nome do procedimento</label>
          <input id="nome-proc" class="campo maiusc" type="text" value="${esc(estado.nome)}" placeholder="${doItem ? 'Ex.: TROCA DA VÁLVULA' : 'Ex.: DESLOCAMENTO'}" autocomplete="off"></div>
        <section class="cartao bloco-conta" aria-label="Valores">
          <div class="bc-topo"><span class="bc-rot" id="rot-unid">Cobrado por</span>
            <div class="segmento" role="group" aria-labelledby="rot-unid">${[['vez', 'Vez'], ['km', 'Km'], ['hora', 'Hora']].filter(([u]) => !doItem || u !== 'km' || estado.unidade === 'km')
              .map(([u, rot]) => `<button type="button" class="seg${estado.unidade === u ? ' sel' : ''}" aria-pressed="${estado.unidade === u}" data-unid="${u}">${rot}</button>`).join('')}</div></div>
          <div class="bc-conta">
            <div class="bc-campo"><span class="bc-rot-peq" id="rot-qtd">Quantidade</span>
              <div class="contador contador-qtd">
                <button type="button" data-qmenos aria-label="Menos">−</button>
                <div class="campo-qtd"><input id="qtd" type="text" inputmode="none" autocomplete="off" aria-labelledby="rot-qtd" value="${esc(String(estado.qtd).replace('.', ','))}" style="width:${larguraQtd(estado.qtd)}"><span data-unid-txt>${esc(nomeUnidQtd(estado.qtd, estado.unidade))}</span></div>
                <button type="button" data-qmais aria-label="Mais">+</button>
              </div></div>
            <span class="bc-vezes" aria-hidden="true">×</span>
            <div class="bc-campo bc-valor"><label for="valor-unit" class="bc-rot-peq">Valor por ${esc(textoUnidade(estado.unidade))}</label>
              <div class="campo campo-reais"><span aria-hidden="true">R$</span><input id="valor-unit" type="text" inputmode="none" placeholder="0,00" value="${esc(estado.valorTxt)}"></div></div>
          </div>
          <div class="bc-total"><span>Total</span><strong data-total>${reais(Math.round(estado.qtd * valor * 100) / 100)}</strong></div>
        </section>
        <div class="grupo">
          <label for="desc-proc" class="rot">Descrição <span class="opc">(opcional)</span></label>
          <textarea id="desc-proc" class="campo-texto campo-linha" rows="1" placeholder="${doItem ? 'Ex.: borracha original' : 'Ex.: ida e volta até a clínica'}">${esc(estado.descricao)}</textarea>
        </div>
        <div class="grupo">
          <label for="obs-proc" class="rot">Observações <span class="opc">(opcional)</span></label>
          <textarea id="obs-proc" class="campo-texto campo-linha" rows="1">${esc(estado.observacoes)}</textarea>
        </div>
        <fieldset class="grupo-fs">
          <legend class="rot">Garantia</legend>
          ${escolhaGarantia(estado)}
          <span class="dica-forte">${dicaGarantia()}</span>
        </fieldset>
        ${doItem ? `<fieldset class="grupo-fs">
          <legend class="rot">Validade</legend>
          ${escolhaValidade(estado, false, validadeTravada)}
          ${validadeTravada ? `<p class="aviso aviso-alerta">Já existe um procedimento com validade de ${esc(textoMeses(Number(outroComValidade.ValidadeMeses)))} na lista de procedimentos desse equipamento na OS.</p>`
            : `<span class="dica-forte">${dicaValidade()}</span>`}
        </fieldset>` : ''}
        ${editandoProc ? `<button type="button" class="btn btn-perigo-contorno" data-remover-proc>${icone.lixeira(18)}Remover da OS</button>` : ''}
      </main>
      <div class="rodape-acao">
        <div class="cad-desliza cad-rodape${oferta ? ' aberto' : ''}" data-cad><div class="cad-desliza-dentro">${oferta ? htmlCaixa(oferta) : ''}</div></div>
        <button type="button" class="btn btn-primario" data-adicionar>${editandoProc ? 'Salvar alterações' : doItem ? 'Adicionar ao equipamento' : 'Adicionar à OS'}</button>
      </div>
    </div>`;
    const cat = raiz.querySelector('#cat-proc');
    cat.addEventListener('change', () => {
      const p = opcoes.find((o) => o.ID === cat.value);
      if (p) aplicarOpcao(p);
      else estado.procId = '';
      redesenhar();
      focarNome(true);
    });
    const nome = raiz.querySelector('#nome-proc');
    nome.addEventListener('input', () => { estado.nome = nome.value; atualizarCaixa(); });
    raiz.querySelectorAll('[data-unid]').forEach((b) => b.addEventListener('click', () => {
      if (estado.unidade !== b.dataset.unid) estado.qtd = 1;
      estado.unidade = b.dataset.unid;
      redesenhar();
    }));
    raiz.querySelector('#desc-proc').addEventListener('input', (ev) => { estado.descricao = ev.target.value; atualizarCaixa(); });
    raiz.querySelector('#obs-proc').addEventListener('input', (ev) => { estado.observacoes = ev.target.value; atualizarCaixa(); });
    // Km anda de 5 em 5 (1, 5, 10, 15…; de 38, + vai a 40 e − a 35); vez e hora, de 1 em 1.
    const km = estado.unidade === 'km';
    raiz.querySelector('[data-qmenos]').addEventListener('click', () => {
      const q = estado.qtd;
      estado.qtd = km ? (q <= 5 ? 1 : Math.ceil(q / 5) * 5 - 5) : Math.max(1, Math.ceil(q) - 1);
      redesenhar();
    });
    raiz.querySelector('[data-qmais]').addEventListener('click', () => {
      const q = estado.qtd;
      estado.qtd = km ? (q < 5 ? 5 : Math.floor(q / 5) * 5 + 5) : Math.floor(q) + 1;
      redesenhar();
    });
    const atualizarTotal = () => {
      const v = numeroValor(estado.valorTxt) || 0;
      raiz.querySelector('[data-total]').textContent = reais(Math.round(estado.qtd * v * 100) / 100);
    };
    // Quantidade digitada no teclado do app (sem 00). Vazio ou 0 vira 1 ao sair do campo (teclado-valor.js).
    const qtd = raiz.querySelector('#qtd');
    qtd.addEventListener('input', () => {
      estado.qtd = numeroValor(qtd.value) || 0;
      qtd.style.width = larguraQtd(qtd.value);
      raiz.querySelector('[data-unid-txt]').textContent = nomeUnidQtd(estado.qtd, estado.unidade);
      atualizarTotal();
      ajustarConta();
    });
    // Valor de 10.000,00 para cima (ou que não caiba ao lado da quantidade): empilha quantidade e valor.
    const conta = raiz.querySelector('.bc-conta');
    const unit = raiz.querySelector('#valor-unit');
    const ajustarConta = () => {
      conta.classList.remove('empilhado');
      if ((numeroValor(estado.valorTxt) || 0) >= 10000 || unit.scrollWidth > unit.clientWidth) conta.classList.add('empilhado');
    };
    ajustarConta();
    unit.addEventListener('input', (ev) => {
      estado.valorTxt = ev.target.value;
      atualizarTotal();
      ajustarConta();
      atualizarCaixa();
    });
    ligarGarantia(raiz, estado, redesenhar);
    if (doItem && !validadeTravada) ligarValidade(raiz, estado, redesenhar);
    raiz.querySelector('[data-adicionar]').addEventListener('click', adicionar);
    ligarCaixa();
    atualizarCaixa();
    const rem = raiz.querySelector('[data-remover-proc]');
    if (rem) rem.addEventListener('click', () => {
      lista.splice(idx, 1);
      voltar(doItem ? 'os/form/equip' : 'os/form');
    });
  }

  /** Cursor no nome; com selecionar, o nome inteiro fica marcado (digitar troca o nome). */
  function focarNome(selecionar) {
    const nome = raiz.querySelector('#nome-proc');
    if (!nome) return;
    nome.focus({ preventScroll: true });
    if (selecionar) nome.select();
  }

  async function adicionar() {
    const nome = maiusculas(estado.nome).trim();
    if (!nome) return mostrarErro('Escreva o nome do procedimento.', 'Falta o nome');
    if (!valorDigitadoValido(estado.valorTxt)) return mostrarErro('Digite o valor só com números e vírgula, por exemplo 80,00.', 'Valor inválido');
    let procId = estado.procId;
    const of = calcularOferta();
    if (of && cad.marcado && of.chave === cad.chave) {
      const aplicar = of.campos.map(([k]) => k).filter((k) => !cad.desmarcados.has(k));
      let r;
      const ok = await tentar(async () => {
        r = await executar('cadastrarProcedimentoDaOS', { nome, tipo: lugar, novos: novosDoEstado(), aplicar, semValidade: !doItem || validadeTravada });
      });
      if (!ok) return;
      if (r && r.id) procId = r.id;
    }
    const proc = {
      ProcedimentoID: procId,
      Nome: nome,
      Descricao: estado.descricao.trim(),
      Observacoes: estado.observacoes.trim(),
      Quantidade: estado.qtd > 0 ? estado.qtd : 1,
      Unidade: estado.unidade,
      ValorUnitario: numeroValor(estado.valorTxt) || 0,
      GarantiaMeses: estado.gMeses,
      ValidadeMeses: doItem ? estado.meses : 0,
    };
    if (editandoProc) lista[idx] = proc;
    else lista.push(proc);
    voltar(doItem ? 'os/form/equip' : 'os/form');
  }

  const redesenhar = () => redesenharMantendo(raiz, desenhar);
  desenhar();
  if (!editandoProc) focarNome(false);
  return { pai: doItem ? 'os/form/equip' : 'os/form', alterado: () => foto(estado) !== inicial };
}
