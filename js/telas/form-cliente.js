/** Telas 8. Novo cliente, 8b. Novo cliente vindo do novo equipamento e 9. Editar cliente. */
import * as dados from '../dados.js';
import { executar } from '../acoes.js';
import { tentar, ir, voltar } from '../app.js';
import { esc, icone, cabecalho, abrirFolha, mostrarErro, avisarNaProxima, foto } from '../ui.js';
import { mascaraCnpj, mascaraTelefone, mascaraCep, soDigitos, listaSeparada, maiusculas } from '../regras.js';
import { escolherClienteNoRascunho, voltarAoRascunho } from './form-equipamento.js';
import { redesenharMantendo } from './comum.js';

const CAMPOS = ['Nome', 'CNPJ', 'WhatsApp', 'Telefone', 'CEP', 'Rua', 'Numero', 'Complemento', 'Bairro', 'Cidade', 'UF', 'Observacoes'];
// Campos sempre em caixa alta (pedido do usuário).
const MAIUSC = new Set(['Nome', 'Rua', 'Numero', 'Complemento', 'Bairro', 'Cidade', 'UF']);

export function telaFormCliente({ modo, id }, { raiz, busca }) {
  const editando = modo === 'editar';
  const daMaquina = !editando && busca.get('voltar') === 'equipamento';
  const original = editando ? dados.cliente(id) : null;
  if (editando && (!original || original.ExcluidoEm)) {
    raiz.innerHTML = `<div class="tela">${cabecalho('Editar cliente')}<main class="conteudo"><p class="vazio">Cliente não encontrado.</p></main></div>`;
    return { pai: 'clientes' };
  }
  const pai = editando ? 'cliente/' + id : daMaquina ? 'equipamentos/novo' : 'clientes';

  const estado = {};
  CAMPOS.forEach((c) => {
    const v = original ? original[c] || '' : '';
    estado[c] = MAIUSC.has(c) ? maiusculas(v) : v;
  });
  estado.pagamento = original ? listaSeparada(original.Pagamento) : [];
  const inicial = foto(estado);
  let cepBuscado = soDigitos(estado.CEP);
  let dicaCep = 'Preenchimento automático por CEP';

  const campo = (idCampo, nome, rotulo, { opcional = false, curto = false, tipo = 'text', modoTeclado = '', dica = '', marcador = '', extra = '' } = {}) => `
    <div class="grupo">
      <label for="${idCampo}" class="rot">${rotulo}${opcional ? ` <span class="opc">(${curto ? 'opc.' : 'opcional'})</span>` : ''}</label>
      <input id="${idCampo}" class="campo${MAIUSC.has(nome) ? ' maiusc' : ''}" type="${tipo}"${modoTeclado ? ` inputmode="${modoTeclado}"` : ''} placeholder="${esc(marcador)}" value="${esc(estado[nome])}" data-campo="${nome}" ${extra}>
      ${dica ? `<span class="dica">${dica}</span>` : ''}
    </div>`;

  function desenhar() {
    const formas = dados.formasPagamento();
    let botoes;
    if (editando) {
      botoes = '<button type="button" class="btn btn-primario" data-salvar>Salvar alterações</button>';
    } else if (daMaquina) {
      botoes = '<button type="button" class="btn btn-primario" data-salvar>Salvar e voltar a cadastrar equipamento</button>';
    } else {
      botoes = `<button type="button" class="btn btn-primario" data-salvar>Salvar cliente</button>
        <button type="button" class="btn btn-texto btn-link-forte" data-salvar-equip>Salvar e cadastrar um equipamento</button>`;
    }
    raiz.innerHTML = `<div class="tela">
      ${cabecalho(editando ? 'Editar cliente' : 'Novo cliente', { tituloH1: true, voltar: daMaquina ? 'Voltar para o cadastro do equipamento' : 'Voltar' })}
      <main class="conteudo form form-cliente">
        ${campo('nome', 'Nome', 'Nome do cliente', { marcador: 'Ex.: CLÍNICA SORRISO ou DRA. ANA SOUZA' })}
        ${campo('cnpj', 'CNPJ', 'CNPJ', { opcional: true, modoTeclado: 'none', marcador: '00.000.000/0000-00', extra: 'data-teclado="cnpj" autocomplete="off"' })}
        <div class="grade-fones">
          ${campo('whats', 'WhatsApp', 'WhatsApp', { opcional: true, tipo: 'tel', modoTeclado: 'none', marcador: '(00) 00000-0000', extra: 'data-teclado="telefone" autocomplete="off"' })}
          ${campo('tel', 'Telefone', 'Telefone', { opcional: true, tipo: 'tel', modoTeclado: 'none', marcador: '(00) 0000-0000', extra: 'data-teclado="telefone" autocomplete="off"' })}
        </div>
        <h2 class="secao">Endereço <span class="opc">(opcional)</span></h2>
        <div class="grade-2">
          ${campo('cep', 'CEP', 'CEP', { modoTeclado: 'none', marcador: '00000-000', extra: 'data-teclado="cep" autocomplete="off"' })}
          <div class="dica-lado"><span class="dica" id="dica-cep" aria-live="polite">${esc(dicaCep)}</span></div>
        </div>
        <div class="grade-3-1">
          ${campo('rua', 'Rua', 'Logradouro', { marcador: 'Ex.: RUA DAS FLORES' })}
          ${campo('num', 'Numero', 'Nº', { modoTeclado: 'none', marcador: 'Ex.: 123', extra: 'data-teclado="numero" autocomplete="off"' })}
        </div>
        <div class="grade-2">
          ${campo('bairro', 'Bairro', 'Bairro', { marcador: 'Ex.: CENTRO' })}
          ${campo('compl', 'Complemento', 'Complemento', { opcional: true, curto: true, marcador: 'Ex.: SALA 4' })}
        </div>
        <div class="grade-3-1">
          ${campo('cidade', 'Cidade', 'Cidade', { marcador: 'Ex.: CAMPINAS' })}
          ${campo('uf', 'UF', 'UF', { marcador: 'Ex.: SP', extra: 'maxlength="2" autocapitalize="characters"' })}
        </div>
        <h2 class="secao">Pagamento</h2>
        <fieldset class="grupo-fs">
          <legend class="rot">Formas que costuma pagar <span class="opc">(opcional)</span></legend>
          <p class="dica dica-legenda">Selecione na ordem de preferência</p>
          <div class="chips-grade">${formas.map((f) => {
            const i = estado.pagamento.indexOf(f);
            const sel = i >= 0;
            return `<button type="button" class="chip-pag${sel ? ' sel' : ''}" aria-pressed="${sel}" aria-label="${esc(sel ? f + ', ' + (i + 1) + 'ª opção' : f)}" data-forma="${esc(f)}">${sel ? `<span class="pag-ordem" aria-hidden="true">${i + 1}</span>` : ''}${esc(f)}</button>`;
          }).join('')}</div>
        </fieldset>
        <div class="grupo">
          <label for="obs" class="rot">Observações <span class="opc">(opcional)</span></label>
          <textarea id="obs" class="campo-texto campo-linha" rows="1" placeholder="Ex.: falar com a recepção; atende só de manhã" data-campo="Observacoes">${esc(estado.Observacoes)}</textarea>
        </div>
        ${editando ? `<button type="button" class="btn btn-perigo-contorno" data-excluir>${icone.lixeira(18)}Excluir cliente</button>` : ''}
      </main>
      <div class="rodape-acao">${botoes}</div>
    </div>`;

    raiz.querySelectorAll('[data-campo]').forEach((c) => c.addEventListener('input', () => {
      const nome = c.dataset.campo;
      let v = c.value;
      if (nome === 'CNPJ') v = mascaraCnpj(v);
      if (nome === 'WhatsApp' || nome === 'Telefone') v = mascaraTelefone(v);
      if (nome === 'CEP') v = mascaraCep(v);
      if (nome === 'UF') v = v.toUpperCase().replace(/[^A-Z]/g, '');
      if (v !== c.value) c.value = v;
      estado[nome] = v;
      if (nome === 'CEP') buscarCep();
    }));
    raiz.querySelectorAll('[data-forma]').forEach((b) => b.addEventListener('click', () => {
      const f = b.dataset.forma;
      estado.pagamento = estado.pagamento.includes(f) ? estado.pagamento.filter((x) => x !== f) : [...estado.pagamento, f];
      redesenhar();
    }));
    raiz.querySelector('[data-salvar]').addEventListener('click', () => salvar(false));
    const se = raiz.querySelector('[data-salvar-equip]');
    if (se) se.addEventListener('click', () => salvar(true));
    const exc = raiz.querySelector('[data-excluir]');
    if (exc) exc.addEventListener('click', confirmarExclusao);
  }

  /** Preenche rua, bairro, cidade e UF pelo ViaCEP (serviço público e gratuito). */
  async function buscarCep() {
    const cep = soDigitos(estado.CEP);
    if (cep.length !== 8 || cep === cepBuscado) return;
    cepBuscado = cep;
    const dica = () => raiz.querySelector('#dica-cep');
    dicaCep = 'Buscando o endereço…';
    if (dica()) dica().textContent = dicaCep;
    try {
      const r = await fetch('https://viacep.com.br/ws/' + cep + '/json/');
      const j = await r.json();
      if (soDigitos(estado.CEP) !== cep) return; // o CEP mudou enquanto buscava
      if (j.erro) {
        dicaCep = 'CEP não encontrado. Confira o número ou preencha o endereço.';
      } else {
        estado.Rua = maiusculas(j.logradouro || estado.Rua);
        estado.Bairro = maiusculas(j.bairro || estado.Bairro);
        estado.Cidade = maiusculas(j.localidade || estado.Cidade);
        estado.UF = maiusculas(j.uf || estado.UF);
        dicaCep = 'Agora preencha o número e complemento';
        redesenhar();
        const num = raiz.querySelector('#num');
        if (num && !estado.Numero) num.focus();
        return;
      }
    } catch (e) {
      dicaCep = 'Não foi possível buscar o CEP agora. Preencha o endereço.';
      cepBuscado = '';
    }
    if (dica()) dica().textContent = dicaCep;
  }

  async function salvar(depoisEquipamento) {
    if (!estado.Nome.trim()) {
      mostrarErro('Digite o nome do cliente.', 'Falta o nome');
      return;
    }
    const cliente = {};
    CAMPOS.forEach((c) => {
      const v = String(estado[c] || '').trim();
      cliente[c] = MAIUSC.has(c) ? maiusculas(v) : v;
    });
    cliente.Pagamento = estado.pagamento.join('; ');
    if (editando) cliente.ID = id;
    let r;
    const ok = await tentar(async () => { r = await executar('salvarCliente', { cliente }); });
    if (!ok) return;
    if (editando) {
      avisarNaProxima('Alterações salvas.');
      ir('cliente/' + id, { substituir: true });
      return;
    }
    const novo = r && r.id ? dados.cliente(r.id) : null;
    if (daMaquina) {
      if (novo) escolherClienteNoRascunho(novo.ID);
      voltarAoRascunho();
      voltar(pai);
      return;
    }
    if (!novo) return ir('clientes', { substituir: true });
    if (depoisEquipamento) {
      ir('cliente/' + novo.ID + '/novo-equipamento', { substituir: true });
    } else {
      avisarNaProxima('Cliente cadastrado.');
      ir('cliente/' + novo.ID, { substituir: true });
    }
  }

  function confirmarExclusao() {
    const nEq = dados.equipamentosDoCliente(id).length;
    const nMan = dados.osDoCliente(id).length;
    const opcoes = { equipamentos: false, os: false };
    const caixa = (nome, titulo, sub, desativada) => `<button type="button" role="checkbox" aria-checked="false" class="caixa" data-caixa="${nome}"${desativada ? ' disabled' : ''}>
        <span class="caixa-quadro">${icone.marcado()}</span>
        <span class="caixa-textos"><span class="t">${titulo}</span><span class="d">${sub}</span></span>
      </button>`;
    const f = abrirFolha(`<h2 id="tit-excluir" class="folha-titulo">Excluir ${esc(original.Nome)}?</h2>
      <p class="folha-texto">O cliente vai para a lixeira. Marque abaixo se quiser excluir também os equipamentos e as ordens de serviço dele. Você pode restaurar tudo depois.</p>
      ${caixa('equipamentos', 'Excluir também os equipamentos', nEq ? nEq + (nEq === 1 ? ' equipamento' : ' equipamentos') : 'Nenhum equipamento', !nEq)}
      ${caixa('os', 'Excluir também as ordens de serviço', nMan ? nMan + (nMan === 1 ? ' ordem de serviço' : ' ordens de serviço') : 'Nenhuma ordem de serviço', !nMan)}
      <button type="button" class="btn btn-perigo" data-sim>Excluir cliente</button>
      <button type="button" class="btn btn-texto" data-nao>Cancelar</button>`, { rotulo: 'tit-excluir' });
    f.el.querySelectorAll('[data-caixa]').forEach((b) => b.addEventListener('click', () => {
      const nome = b.dataset.caixa;
      opcoes[nome] = !opcoes[nome];
      b.setAttribute('aria-checked', String(opcoes[nome]));
      b.classList.toggle('marcada', opcoes[nome]);
    }));
    f.el.querySelector('[data-nao]').addEventListener('click', f.fechar);
    f.el.querySelector('[data-sim]').addEventListener('click', async () => {
      f.fechar();
      const ok = await tentar(() => executar('excluirCliente', { id, ...opcoes }));
      if (ok) {
        avisarNaProxima('Cliente excluído. Para desfazer, use a lixeira desta tela.');
        ir('clientes', { substituir: true });
      }
    });
  }

  const redesenhar = () => redesenharMantendo(raiz, desenhar);
  desenhar();
  return { pai, alterado: () => foto(estado) !== inicial };
}
