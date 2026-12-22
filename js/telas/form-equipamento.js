/** Telas 4. Novo equipamento, 4b. Novo equipamento vindo do cliente e 10. Editar equipamento. */
import * as dados from '../dados.js';
import { executar } from '../acoes.js';
import { tentar, ir, voltar } from '../app.js';
import { esc, icone, cabecalho, chip, abrirFolha, mostrarErro, avisarNaProxima, foto } from '../ui.js';
import { lerIdentificacao, gravarIdentificacao, marcaModelo, lerTensao, gravarTensao, maiusculas } from '../regras.js';
import { adicionarEquipamentoNaOS } from './os-form.js';

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
import { redesenharMantendo, tipoENome } from './comum.js';

// Rascunho do "Novo equipamento": sobrevive à ida até "Cadastrar novo cliente" ou "Novo tipo" e à volta,
// também no cadastro aberto pela OS ou pelo cliente (cada caminho tem o seu; rascunhoRota diz qual).
let rascunho = null;
let rascunhoInicial = ''; // como o rascunho começou (para saber se há alterações)
let rascunhoRota = '';
let manterRascunho = false;

/** Tela do cadastro em andamento (para o "Novo tipo" voltar a ela quando não há histórico). */
export const rotaDoRascunho = () => rascunhoRota || 'equipamentos/novo';

/** Chamado pelo cadastro de cliente (tela 8b): o cliente novo já volta selecionado. */
export function escolherClienteNoRascunho(clienteId) {
  if (rascunho) rascunho.ClienteID = clienteId;
}

/** A volta da tela 8b (com ou sem salvar o cliente) reaproveita o rascunho. */
export function voltarAoRascunho() {
  manterRascunho = true;
}

/** Chamado pelo "Novo tipo" aberto a partir do cadastro: o tipo novo já volta escolhido. */
export function escolherTipoNoRascunho(nome) {
  if (!rascunho) return;
  rascunho.Tipo = nome;
}

export function telaFormEquipamento({ modo, id, clienteFixo }, { raiz, busca }) {
  const editando = modo === 'editar';
  const daOS = !!(clienteFixo && busca && busca.get('voltar') === 'os');
  const original = editando ? dados.equipamento(id) : null;
  if (editando && (!original || original.ExcluidoEm)) {
    raiz.innerHTML = `<div class="tela">${cabecalho('Editar equipamento')}<main class="conteudo"><p class="vazio">Equipamento não encontrado.</p></main></div>`;
    return { pai: 'clientes' };
  }
  const pai = editando ? 'equipamento/' + id : clienteFixo ? 'cliente/' + clienteFixo : 'clientes';
  const rotaNovo = clienteFixo ? 'cliente/' + clienteFixo + '/novo-equipamento' + (daOS ? '?voltar=os' : '') : 'equipamentos/novo';

  let estado;
  if (editando) {
    const ident = lerIdentificacao(original.NumeroSerie);
    estado = {
      ClienteID: original.ClienteID, Tipo: original.Tipo, Marca: maiusculas(original.Marca), Modelo: maiusculas(original.Modelo),
      identTipo: ident.tipo, identValor: maiusculas(ident.valor), Observacoes: original.Observacoes,
      ...lerTensao(original.Tensao), fabAno: String(original.FabricacaoAno || ''), fabMes: String(original.FabricacaoMes || ''),
    };
  } else if (rascunho && manterRascunho && rascunhoRota === rotaNovo) {
    estado = rascunho;
  } else {
    // O tipo começa em branco: o usuário escolhe (antes vinha o primeiro da lista, fácil de passar sem ver).
    estado = {
      ClienteID: clienteFixo || '', Tipo: '', Marca: '', Modelo: '', identTipo: 'ns', identValor: '',
      Observacoes: '', v127: false, v220: false, fabAno: '', fabMes: '',
    };
    rascunho = estado;
    rascunhoInicial = foto(estado);
    rascunhoRota = rotaNovo;
  }
  manterRascunho = false;
  const inicial = estado === rascunho ? rascunhoInicial : foto(estado);

  function desenhar() {
    const clientes = dados.clientesAtivos().slice().sort((a, b) => a.Nome.localeCompare(b.Nome, 'pt-BR'));
    const clienteAtual = dados.cliente(estado.ClienteID);
    // Ao editar um equipamento de cliente excluído, o cliente atual continua na lista.
    if (clienteAtual && clienteAtual.ExcluidoEm) clientes.unshift(clienteAtual);

    let blocoCliente;
    if (clienteFixo) {
      blocoCliente = `<div class="grupo"><span class="rot">Cliente</span>
        <div class="campo-travado">${icone.cadeado()}${esc(clienteAtual ? clienteAtual.Nome : '')}</div></div>`;
    } else {
      blocoCliente = `<div class="grupo">
        <label for="cliente" class="rot">Cliente</label>
        <select id="cliente" class="campo" data-obrig>
          ${estado.ClienteID ? '' : '<option value="" selected disabled>Escolha o cliente</option>'}
          ${clientes.map((c) => `<option value="${esc(c.ID)}"${c.ID === estado.ClienteID ? ' selected' : ''}>${esc(c.Nome)}${c.ExcluidoEm ? ' (excluído)' : ''}</option>`).join('')}
        </select>
        ${editando
          ? ''
          : '<a href="#/clientes/novo?voltar=equipamento" class="link-acao">+ Cadastrar novo cliente</a>'}
      </div>`;
    }

    const blocoTipo = editando
      ? `<div class="grupo"><span class="rot">Tipo</span>
          <div class="campo-travado">${icone.cadeado()}${esc(estado.Tipo)}</div></div>`
      : `<div class="grupo">
          <div class="secao-cab"><label for="tipo" class="rot">Tipo</label>
            <a href="#/ajustes/tipo/novo?voltar=equipamento" class="btn-peq btn-adicionar" data-novo-tipo>${icone.mais(16)}Novo tipo</a></div>
          <select id="tipo" class="campo" data-obrig>
            ${estado.Tipo ? '' : '<option value="" selected disabled>Escolha o tipo</option>'}
            ${dados.nomesTipos().map((t) => `<option value="${esc(t)}"${estado.Tipo === t ? ' selected' : ''}>${esc(t)}</option>`).join('')}
          </select>
        </div>`;

    raiz.innerHTML = `<div class="tela">
      ${cabecalho(editando ? 'Editar equipamento' : 'Novo equipamento', { tituloH1: true })}
      <main class="conteudo form">
        ${blocoCliente}
        ${blocoTipo}
        <div class="grade-2">
          <div class="grupo"><label for="marca" class="rot">Marca <span class="opc">(opcional)</span></label>
            <input id="marca" class="campo maiusc" type="text" placeholder="Marca" value="${esc(estado.Marca)}" data-campo="Marca"></div>
          <div class="grupo"><label for="modelo" class="rot">Modelo <span class="opc">(opcional)</span></label>
            <input id="modelo" class="campo maiusc" type="text" placeholder="Modelo" value="${esc(estado.Modelo)}" data-campo="Modelo"></div>
        </div>
        <div class="grupo">
          <label for="ident" class="rot">Nº de série ou patrimônio <span class="opc">(opcional)</span></label>
          <div class="linha-campos">
            <select id="identTipo" class="campo campo-auto" aria-label="Tipo de identificação">
              <option value="ns"${estado.identTipo === 'ns' ? ' selected' : ''}>n/s</option>
              <option value="patrimonio"${estado.identTipo === 'patrimonio' ? ' selected' : ''}>patrimônio</option>
            </select>
            <input id="ident" class="campo maiusc" type="text" placeholder="Nº de série ou patrimônio" value="${esc(estado.identValor)}" data-campo="identValor">
          </div>
        </div>
        <fieldset class="grupo-fs">
          <legend class="rot">Tensão <span class="opc">(opcional)</span></legend>
          <div class="linha-chips">
            ${chip('127 V', estado.v127, 'data-tensao="v127"', 'chip-bloco')}
            ${chip('220 V', estado.v220, 'data-tensao="v220"', 'chip-bloco')}
          </div>
        </fieldset>
        <fieldset class="grupo-fs">
          <legend class="rot">Data de fabricação <span class="opc">(opcional)</span></legend>
          <div class="grade-2">
            <div class="grupo"><label for="fabMes" class="rot-peq">Mês (opcional)</label>
              <select id="fabMes" class="campo">
                <option value=""${estado.fabMes ? '' : ' selected'}>—</option>
                ${MESES_CURTOS.map((m, i) => { const v = String(i + 1).padStart(2, '0'); return `<option value="${v}"${String(estado.fabMes).padStart(2, '0') === v ? ' selected' : ''}>${v} · ${m}</option>`; }).join('')}
              </select></div>
            <div class="grupo"><label for="fabAno" class="rot-peq">Ano</label>
              <input id="fabAno" class="campo" type="text" inputmode="none" data-teclado="ano" autocomplete="off" maxlength="4" placeholder="Ano" value="${esc(estado.fabAno)}"></div>
          </div>
        </fieldset>
        <div class="grupo">
          <label for="obs" class="rot">Observações <span class="opc">(opcional)</span></label>
          <textarea id="obs" class="campo-texto campo-linha" rows="1" placeholder="Observações" data-campo="Observacoes">${esc(estado.Observacoes)}</textarea>
        </div>
        ${editando ? `<button type="button" class="btn btn-perigo-contorno" data-excluir>${icone.lixeira(18)}Excluir equipamento</button>` : ''}
      </main>
      <div class="rodape-acao">
        <button type="button" class="btn btn-primario" data-salvar>${editando ? 'Salvar alterações' : 'Salvar equipamento'}</button>
      </div>
    </div>`;

    raiz.querySelectorAll('[data-campo]').forEach((c) => c.addEventListener('input', () => { estado[c.dataset.campo] = c.value; }));
    const novoCli = raiz.querySelector('a[href^="#/clientes/novo"]');
    if (novoCli) novoCli.addEventListener('click', () => { manterRascunho = true; });
    const novoTipo = raiz.querySelector('[data-novo-tipo]');
    if (novoTipo) novoTipo.addEventListener('click', () => { manterRascunho = true; });
    const sel = raiz.querySelector('#cliente');
    if (sel) sel.addEventListener('change', () => { estado.ClienteID = sel.value; });
    raiz.querySelector('#identTipo').addEventListener('change', (ev) => { estado.identTipo = ev.target.value; });
    raiz.querySelectorAll('[data-tensao]').forEach((b) => b.addEventListener('click', () => {
      estado[b.dataset.tensao] = !estado[b.dataset.tensao];
      redesenhar();
    }));
    raiz.querySelector('#fabMes').addEventListener('change', (ev) => { estado.fabMes = ev.target.value; });
    raiz.querySelector('#fabAno').addEventListener('input', (ev) => { estado.fabAno = ev.target.value.replace(/\D/g, ''); });
    const selTipo = raiz.querySelector('#tipo');
    if (selTipo) selTipo.addEventListener('change', () => {
      estado.Tipo = selTipo.value;
      redesenhar();
    });
    raiz.querySelector('[data-salvar]').addEventListener('click', salvar);
    const exc = raiz.querySelector('[data-excluir]');
    if (exc) exc.addEventListener('click', confirmarExclusao);
  }

  async function salvar() {
    if (!estado.ClienteID) return mostrarErro('Escolha o cliente do equipamento.', 'Falta o cliente');
    if (!estado.Tipo) return mostrarErro('Escolha o tipo do equipamento.', 'Falta o tipo');
    const ano = String(estado.fabAno || '').trim();
    if (ano && !/^(19[5-9]\d|20\d\d)$/.test(ano)) return mostrarErro('Digite o ano com 4 números, por exemplo 2019.', 'Ano inválido');
    if (estado.fabMes && !ano) return mostrarErro('Para informar o mês, preencha também o ano.', 'Falta o ano');
    const equipamento = {
      ClienteID: estado.ClienteID,
      Tipo: estado.Tipo,
      Marca: maiusculas(estado.Marca).trim(),
      Modelo: maiusculas(estado.Modelo).trim(),
      NumeroSerie: gravarIdentificacao(estado.identTipo, maiusculas(estado.identValor).trim()),
      Observacoes: estado.Observacoes,
      Tensao: gravarTensao(estado.v127, estado.v220),
      FabricacaoAno: ano,
      FabricacaoMes: ano ? estado.fabMes : '',
    };
    if (editando) equipamento.ID = id;
    let r;
    const ok = await tentar(async () => { r = await executar('salvarEquipamento', { equipamento }); });
    if (!ok) return;
    if (editando) {
      avisarNaProxima('Alterações salvas.');
      ir('equipamento/' + id, { substituir: true });
      return;
    }
    const novo = r && r.id ? dados.equipamento(r.id) : null;
    if (daOS && novo) {
      // Veio da "Abrir OS": o equipamento novo entra na OS e a tela dele já abre.
      adicionarEquipamentoNaOS(novo.ID);
      return;
    }
    rascunho = null;
    ir(novo ? 'equipamento/' + novo.ID : pai, { substituir: true });
  }

  function confirmarExclusao() {
    const f = abrirFolha(`<h2 id="tit-excluir" class="folha-titulo">Excluir equipamento?</h2>
      <div class="folha-equip">${tipoENome(original.Tipo, marcaModelo(original))}</div>
      <p class="folha-texto">O equipamento vai para a Lixeira. Você pode restaurar depois.</p>
      <button type="button" class="btn btn-perigo" data-sim>Excluir equipamento</button>
      <button type="button" class="btn btn-texto" data-nao>Cancelar</button>`, { rotulo: 'tit-excluir' });
    f.el.querySelector('[data-nao]').addEventListener('click', f.fechar);
    f.el.querySelector('[data-sim]').addEventListener('click', async () => {
      f.fechar();
      const ok = await tentar(() => executar('excluirEquipamento', { id }));
      if (ok) {
        avisarNaProxima('Equipamento excluído. Para desfazer, use a lixeira de equipamentos.');
        ir('cliente/' + original.ClienteID, { substituir: true });
      }
    });
  }

  const redesenhar = () => redesenharMantendo(raiz, desenhar);
  desenhar();
  return { pai, alterado: () => foto(estado) !== inicial };
}
