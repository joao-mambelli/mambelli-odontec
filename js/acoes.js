/**
 * Ações que gravam no Firestore (o que antes eram as ações do backend do Apps Script). Cada ação confere os
 * dados (js/modelo.js), monta uma gravação conjunta (batch) com tudo o que muda junto — a OS, a validade dos
 * equipamentos, as validades do cliente e as estatísticas — e a envia. Sem internet, a gravação fica na
 * cópia do aparelho e vai para o servidor quando a conexão voltar; a tela segue na hora.
 * Exceção: renomear um tipo de equipamento e excluir e restaurar um cliente em cascata precisam de internet (sem ela o app só enxerga a cópia).
 */
import {
  doc, collection, writeBatch, increment, getDocFromCache,
} from './vendor/firebase.js';
import * as dados from './dados.js';
import {
  agora, novoId, validarCliente, buscaCliente, proximoVencimento, SEM_VENCIMENTO, validarEquipamento,
  validarOS, derivadosOS, servicoDoEquipamento, validadeDoMapa, contabilOS, deltaEstatisticas, validarTipo,
  validarProcedimento, validarPerfil, SITUACAO, ofertaCadastro, montarCadastro, lerDataEscolhida,
  lerPagamento, ordenarPagamentos, camposPagamento, lerValor,
  camposTipoRenomeado, renomearNoContabilizado, deltaRenomearTipo,
} from './modelo.js';
import { ativo, pagamentosDaOS, subtotalOS, numero as emNumero } from './regras.js';

const ESPERA_SERVIDOR = 4000;
let avisarErro = (erro) => console.error(erro);
/** Como mostrar o erro de uma gravação que o servidor recusou depois (a tela já tinha seguido). */
export function aoErroTardio(f) { avisarErro = f; }

const copia = (r) => (r ? JSON.parse(JSON.stringify(r)) : r);
const isoAgora = () => new Date().toISOString();

/**
 * Um conjunto de mudanças: cópias dos documentos tocados, os campos alterados de cada um e as somas das
 * estatísticas. No fim (enviar), cada documento é gravado uma vez, tudo junto.
 */
class Mudancas {
  constructor() {
    this.docs = new Map(); // 'colecao/id' → { colecao, id, rec, campos: Set, novo }
    this.estat = {};
    this.extras = []; // gravações prontas: [ref, dados, opções]
  }

  async pegar(colecao, id) {
    const chave = colecao + '/' + id;
    if (!this.docs.has(chave)) {
      let rec = colecao === 'clientes' ? dados.cliente(id) : colecao === 'equipamentos' ? dados.equipamento(id) : dados.os(id);
      if (!rec) {
        const snap = await dados.lerDoc(doc(dados.banco(), colecao, String(id)));
        rec = snap.exists() ? { ...snap.data(), ID: snap.id } : null;
        if (colecao === 'equipamentos') dados.comTipoAtual(rec);
      }
      if (!rec) throw new Error('Registro não encontrado: ' + id);
      this.docs.set(chave, { colecao, id: String(id), rec: copia(rec), campos: new Set(), novo: false });
    }
    return this.docs.get(chave).rec;
  }

  criar(colecao, id, rec) {
    this.docs.set(colecao + '/' + id, { colecao, id: String(id), rec, campos: new Set(), novo: true });
    return rec;
  }

  mudar(colecao, id, campos) {
    const d = this.docs.get(colecao + '/' + id);
    Object.assign(d.rec, campos);
    Object.keys(campos).forEach((k) => d.campos.add(k));
  }

  somarEstatisticas(antes, depois) {
    const delta = deltaEstatisticas(antes, depois);
    Object.entries(delta).forEach(([ano, campos]) => {
      const a = this.estat[ano] || (this.estat[ano] = {});
      Object.entries(campos).forEach(([k, v]) => {
        if (k === 'nomes') { a.nomes = { ...(a.nomes || {}), ...v }; return; }
        if (typeof v === 'object') {
          const m = a[k] || (a[k] = {});
          Object.entries(v).forEach(([c, n]) => { m[c] = (m[c] || 0) + n; });
        } else a[k] = (a[k] || 0) + v;
      });
    });
  }

  /** Envia tudo numa gravação conjunta e atualiza a memória do app. Devolve quando a tela pode seguir. */
  async enviar() {
    const db = dados.banco();
    const lote = writeBatch(db);
    const caminhos = [];
    this.docs.forEach(({ colecao, id, rec, campos, novo }) => {
      const ref = doc(db, colecao, id);
      if (novo) {
        const { ID, ...resto } = rec;
        lote.set(ref, resto);
      } else if (campos.size) {
        const mudados = [...campos].filter((k) => k !== 'ID');
        if (!mudados.length) return;
        lote.update(ref, Object.fromEntries(mudados.map((k) => [k, rec[k] === undefined ? null : rec[k]])));
      } else return;
      caminhos.push([colecao, id]);
    });
    Object.entries(this.estat).forEach(([ano, campos]) => {
      const valor = {};
      Object.entries(campos).forEach(([k, v]) => {
        if (k === 'nomes') valor.nomes = v;
        else if (typeof v === 'object') valor[k] = Object.fromEntries(Object.entries(v).map(([c, n]) => [c, increment(n)]));
        else valor[k] = increment(v);
      });
      lote.set(doc(db, 'estatisticas', ano), valor, { merge: true });
    });
    this.extras.forEach(([ref, valor, opcoes]) => (opcoes ? lote.set(ref, valor, opcoes) : lote.set(ref, valor)));
    await enviarLote(lote);
    await dados.atualizarDoCache(caminhos);
  }
}

/**
 * Envia a gravação. Com internet, espera a confirmação do servidor por alguns segundos (assim um erro aparece
 * na hora); passado esse tempo, ou sem internet, a tela segue e um erro que vier depois é avisado.
 */
export async function enviarLote(lote) {
  let respondeu = false;
  let seguiu = false;
  const p = lote.commit().then(() => { respondeu = true; }, (erro) => {
    respondeu = true;
    if (seguiu) avisarErro(erro);
    throw erro;
  });
  if (!dados.online()) { seguiu = true; p.catch(() => {}); return; }
  await Promise.race([p, new Promise((ok) => setTimeout(ok, ESPERA_SERVIDOR))]);
  if (!respondeu) { seguiu = true; p.catch(() => {}); }
}

function precisaInternet(acao) {
  if (!dados.online()) throw new Error(acao + ' precisa de internet. Conecte-se e tente de novo.');
}

// ---------- Validades do cliente ----------

/** Põe (ou tira) a validade do equipamento no cliente e recalcula o vencimento mais próximo. */
async function validadeNoCliente(m, clienteId, equipamentoId, validaAte) {
  const c = await m.pegar('clientes', clienteId);
  const validades = { ...(c.validades || {}) };
  if (validaAte) validades[equipamentoId] = validaAte;
  else delete validades[equipamentoId];
  m.mudar('clientes', clienteId, { validades, proximoVencimento: proximoVencimento(validades) });
}

/** Atualiza o mapa de serviços do equipamento com a OS (como ela fica depois da ação). */
async function servicoNoEquipamento(m, osDepois, equipamentoId) {
  const e = await m.pegar('equipamentos', equipamentoId);
  const servicos = { ...(e.servicos || {}) };
  const entrada = servicoDoEquipamento(osDepois, equipamentoId);
  const chave = String(osDepois.numero);
  if (entrada) servicos[chave] = entrada; else delete servicos[chave];
  const validaAte = validadeDoMapa(servicos);
  m.mudar('equipamentos', equipamentoId, { servicos, validaAte });
  if (ativo(e)) await validadeNoCliente(m, e.ClienteID, equipamentoId, validaAte);
}

/**
 * Tudo o que muda junto com a OS: serviços e validade dos equipamentos (os de antes e os de depois), validades
 * e contagem de OS do cliente e as estatísticas. osAntes: null na OS nova.
 */
async function efeitosDaOS(m, osAntes, osDepois) {
  const equips = new Set([...(osAntes ? osAntes.itens || [] : []), ...(osDepois.itens || [])].map((i) => i.EquipamentoID));
  for (const id of equips) await servicoNoEquipamento(m, osDepois, id);
  const c = await m.pegar('clientes', osDepois.ClienteID);
  const conta = (o) => (o && !o.ExcluidoEm ? 1 : 0);
  const dif = conta(osDepois) - conta(osAntes);
  if (dif) m.mudar('clientes', c.ID, { nOS: (c.nOS || 0) + dif });
  const tiposEquip = new Map();
  for (const it of osDepois.itens || []) tiposEquip.set(it.EquipamentoID, (await m.pegar('equipamentos', it.EquipamentoID)).Tipo);
  const depois = contabilOS(osDepois, tiposEquip);
  m.somarEstatisticas(osAntes ? osAntes.contabilizado || null : null, depois);
  m.mudar('os', osDepois.ID, { contabilizado: depois });
}

/** Campos derivados (consultas e resumo dos pagamentos) da OS, gravados junto com os dados. */
function comDerivados(os) {
  Object.assign(os, camposPagamento(os));
  return Object.assign(os, derivadosOS(os));
}

// ---------- Clientes ----------

async function salvarCliente({ cliente }) {
  const m = new Mudancas();
  const campos = validarCliente(cliente, !cliente.ID);
  if (cliente.ID) {
    await m.pegar('clientes', cliente.ID);
    m.mudar('clientes', cliente.ID, { ...campos, AtualizadoEm: agora() });
    const c = m.docs.get('clientes/' + cliente.ID).rec;
    m.mudar('clientes', cliente.ID, { busca: buscaCliente(c) });
    await m.enviar();
    return { id: cliente.ID };
  }
  const id = doc(collection(dados.banco(), 'clientes')).id;
  const novo = {
    ID: id, ...campos, CriadoEm: agora(), AtualizadoEm: agora(), ExcluidoEm: '', excluido: false, excluidoQuando: '',
    nEquipamentos: 0, nOS: 0, validades: {}, proximoVencimento: SEM_VENCIMENTO,
  };
  novo.busca = buscaCliente(novo);
  m.criar('clientes', id, novo);
  await m.enviar();
  return { id };
}

/**
 * Exclui o cliente. Se pedido, exclui também os equipamentos e/ou as OS dele, marcando ExcluidoComCliente
 * para voltarem quando o cliente for restaurado.
 */
async function excluirCliente({ id, equipamentos, os }) {
  const m = new Mudancas();
  const c = await m.pegar('clientes', id);
  if (c.ExcluidoEm) throw new Error('Este cliente já está excluído.');
  const quando = agora();
  const junto = { equipamentos: 0, os: 0 };
  if (equipamentos || os) {
    precisaInternet('Excluir o cliente junto com os equipamentos ou as OS');
    await dados.carregarCliente(id);
  }
  if (os) {
    for (const o of dados.osDoCliente(id)) {
      const antes = copia(await m.pegar('os', o.ID));
      m.mudar('os', o.ID, { ExcluidoEm: quando, ExcluidoComCliente: id, excluido: true, excluidoQuando: isoAgora() });
      await efeitosDaOS(m, antes, m.docs.get('os/' + o.ID).rec);
      junto.os += 1;
    }
  }
  if (equipamentos) {
    for (const e of dados.equipamentosDoCliente(id)) {
      await m.pegar('equipamentos', e.ID);
      m.mudar('equipamentos', e.ID, { ExcluidoEm: quando, ExcluidoComCliente: id, excluido: true, excluidoQuando: isoAgora() });
      await validadeNoCliente(m, id, e.ID, '');
      junto.equipamentos += 1;
    }
    const cli = m.docs.get('clientes/' + id).rec;
    m.mudar('clientes', id, { nEquipamentos: (cli.nEquipamentos || 0) - junto.equipamentos });
  }
  m.mudar('clientes', id, { ExcluidoEm: quando, excluido: true, excluidoQuando: isoAgora(), excluidosJunto: junto });
  await m.enviar();
  return {};
}

/** Restaura o cliente e só o que foi excluído junto com ele. */
async function restaurarCliente({ id }) {
  precisaInternet('Restaurar o cliente');
  const m = new Mudancas();
  await m.pegar('clientes', id);
  m.mudar('clientes', id, { ExcluidoEm: '', excluido: false, excluidoQuando: '', excluidosJunto: null, AtualizadoEm: agora() });
  const [eqs, oss] = await Promise.all(['equipamentos', 'os'].map((col) => dados.lerConsulta(
    dados.consultaExcluidosCom(col, id))));
  for (const d of eqs.docs) {
    const e = await m.pegar('equipamentos', d.id);
    m.mudar('equipamentos', d.id, { ExcluidoEm: '', ExcluidoComCliente: '', excluido: false, excluidoQuando: '' });
    await validadeNoCliente(m, id, d.id, e.validaAte || '');
  }
  if (eqs.docs.length) {
    const cli = m.docs.get('clientes/' + id).rec;
    m.mudar('clientes', id, { nEquipamentos: (cli.nEquipamentos || 0) + eqs.docs.length });
  }
  for (const d of oss.docs) {
    const antes = copia(await m.pegar('os', d.id));
    m.mudar('os', d.id, { ExcluidoEm: '', ExcluidoComCliente: '', excluido: false, excluidoQuando: '' });
    await efeitosDaOS(m, antes, m.docs.get('os/' + d.id).rec);
  }
  await m.enviar();
  return {};
}

// ---------- Equipamentos ----------

async function salvarEquipamento({ equipamento }) {
  const m = new Mudancas();
  const campos = validarEquipamento(equipamento);
  if (campos.ClienteID !== undefined) {
    const c = await m.pegar('clientes', campos.ClienteID);
    if (!c) throw new Error('Cliente não encontrado.');
  }
  if (equipamento.ID) {
    const e = await m.pegar('equipamentos', equipamento.ID);
    if (campos.Tipo !== undefined && campos.Tipo !== e.Tipo) throw new Error('O tipo do equipamento não pode ser alterado depois do cadastro.');
    const de = e.ClienteID;
    m.mudar('equipamentos', e.ID, { ...campos, AtualizadoEm: agora() });
    // Mudou de cliente: a contagem e a validade passam para o novo.
    if (campos.ClienteID && campos.ClienteID !== de && ativo(e)) {
      const antigo = await m.pegar('clientes', de);
      m.mudar('clientes', de, { nEquipamentos: (antigo.nEquipamentos || 0) - 1 });
      await validadeNoCliente(m, de, e.ID, '');
      const novo = await m.pegar('clientes', campos.ClienteID);
      m.mudar('clientes', campos.ClienteID, { nEquipamentos: (novo.nEquipamentos || 0) + 1 });
      await validadeNoCliente(m, campos.ClienteID, e.ID, e.validaAte || '');
    }
    await m.enviar();
    return { id: e.ID };
  }
  if (!campos.ClienteID) throw new Error('Escolha o cliente do equipamento.');
  const tipo = dados.tipos().find((t) => t.Nome.toLowerCase() === String(campos.Tipo || '').trim().toLowerCase());
  if (!tipo) throw new Error('Tipo de equipamento inválido.');
  const id = doc(collection(dados.banco(), 'equipamentos')).id;
  m.criar('equipamentos', id, {
    ID: id, Marca: '', Modelo: '', NumeroSerie: '', Observacoes: '', Tensao: '', FabricacaoAno: '', FabricacaoMes: '',
    ...campos, Tipo: tipo.Nome, CriadoEm: agora(), AtualizadoEm: agora(), ExcluidoEm: '', ExcluidoComCliente: '',
    excluido: false, excluidoQuando: '', servicos: {}, validaAte: '',
  });
  const c = m.docs.get('clientes/' + campos.ClienteID).rec;
  m.mudar('clientes', c.ID, { nEquipamentos: (c.nEquipamentos || 0) + 1 });
  await m.enviar();
  return { id };
}

async function marcarExclusaoEquipamento(id, excluir) {
  const m = new Mudancas();
  const e = await m.pegar('equipamentos', id);
  if (excluir === !!e.ExcluidoEm) return {};
  m.mudar('equipamentos', id, excluir
    ? { ExcluidoEm: agora(), ExcluidoComCliente: '', excluido: true, excluidoQuando: isoAgora() }
    : { ExcluidoEm: '', ExcluidoComCliente: '', excluido: false, excluidoQuando: '' });
  const c = await m.pegar('clientes', e.ClienteID);
  m.mudar('clientes', c.ID, { nEquipamentos: (c.nEquipamentos || 0) + (excluir ? -1 : 1) });
  await validadeNoCliente(m, c.ID, id, excluir ? '' : e.validaAte || '');
  await m.enviar();
  return {};
}

// ---------- Ordens de serviço ----------

/** Cliente, equipamentos (os de antes e os de agora) e catálogo para conferir a OS. */
async function contextoOS(m, dadosOS, antes) {
  const cliente = await m.pegar('clientes', dadosOS.ClienteID);
  const equipamentos = new Map();
  const ids = new Set([...(dadosOS.itens || []), ...(antes ? antes.itens || [] : [])].map((i) => i.EquipamentoID));
  for (const id of ids) equipamentos.set(id, await m.pegar('equipamentos', id));
  // Tipos e procedimentos da lixeira entram: as OS antigas continuam apontando para eles.
  return { cliente, equipamentos, procedimentos: dados.procedimentos(), tipos: dados.tiposTodos() };
}

/** Abre uma OS nova com o próximo número, gravada junto com o contador (funciona sem internet). */
async function abrirOS({ os: dadosOS }) {
  const m = new Mudancas();
  const numero = dados.ultimaOS() + 1;
  const ctx = await contextoOS(m, dadosOS, null);
  const v = validarOS(dadosOS, numero, ctx);
  const id = String(numero);
  const os = comDerivados({
    ID: id, ...v.campos, Numero: id, numero, ClienteNome: ctx.cliente.Nome, Situacao: SITUACAO.aberta, ConcluidaEm: '', DataPagamento: '',
    Origem: 'App', CriadoEm: agora(), AtualizadoEm: '', ExcluidoEm: '', ExcluidoComCliente: '', excluidoQuando: '',
    Total: v.total, itens: v.itens, procedimentos: v.procedimentos, contabilizado: null, compartilhado: {},
  });
  m.criar('os', id, os);
  await efeitosDaOS(m, null, os);
  m.extras.push([doc(dados.banco(), 'config', 'contador'), { ultimaOS: numero }]);
  await m.enviar();
  dados.notarUltimaOS(numero);
  return { id };
}

/** Edita uma OS aberta ou reaberta. O número e o cliente não mudam. */
async function salvarOS({ os: dadosOS }) {
  if (!dadosOS || !dadosOS.ID) throw new Error('Dados da OS não enviados.');
  const m = new Mudancas();
  const atual = await m.pegar('os', dadosOS.ID);
  const antes = copia(atual);
  if (atual.ExcluidoEm) throw new Error('Esta OS está excluída.');
  if (atual.Situacao === SITUACAO.concluida) throw new Error('A OS está concluída. Reabra para editar.');
  if (dadosOS.ClienteID !== atual.ClienteID) throw new Error('O cliente da OS não pode mudar.');
  const ctx = await contextoOS(m, dadosOS, antes);
  const v = validarOS(dadosOS, atual.Numero, ctx, antes.itens || [], atual.Acrescimo);
  // Paga antes da versão 128: com o total diferente, o que já foi pago vira a lista (e a OS pode ficar paga em parte).
  const pagamentos = !Array.isArray(antes.Pagamentos) && v.total !== emNumero(antes.Total) ? { Pagamentos: pagamentosDaOS(antes) } : {};
  const novo = comDerivados({
    ...atual, ...v.campos, ...pagamentos, Total: v.total, itens: v.itens, procedimentos: v.procedimentos, AtualizadoEm: agora(),
  });
  m.mudar('os', atual.ID, novo);
  await efeitosDaOS(m, antes, m.docs.get('os/' + atual.ID).rec);
  await m.enviar();
  return { id: atual.ID };
}

/** Muda campos da OS (ou os que campos(os) devolver) e recalcula tudo o que depende dela. conferir(os): lança erro se a ação não vale. */
async function mudarOS(id, conferir, campos) {
  const m = new Mudancas();
  const atual = await m.pegar('os', id);
  const antes = copia(atual);
  conferir(atual);
  m.mudar('os', id, comDerivados({ ...atual, ...(typeof campos === 'function' ? campos(antes) : campos) }));
  await efeitosDaOS(m, antes, m.docs.get('os/' + id).rec);
  await m.enviar();
  return { id };
}

/** data: dia da conclusão escolhido na folha ('aaaa-mm-dd'; vazio: hoje). Guarda 'dd/mm/aaaa hh:mm'. */
function concluirOS({ id, data }) {
  const dia = lerDataEscolhida(data, 'Data da conclusão');
  return mudarOS(id, (os) => {
    if (os.ExcluidoEm) throw new Error('Esta OS está excluída.');
    if (os.Situacao === SITUACAO.concluida) throw new Error('Esta OS já está concluída.');
  }, { Situacao: SITUACAO.concluida, ConcluidaEm: dia + agora().slice(10), AtualizadoEm: agora() });
}

const reabrirOS = ({ id }) => mudarOS(id, (os) => {
  if (os.Situacao !== SITUACAO.concluida) throw new Error('Só uma OS concluída pode ser reaberta.');
}, { Situacao: SITUACAO.reaberta, AtualizadoEm: agora() });

/** Muda a lista de pagamentos (mudar(lista) → lista nova) e, se vierem, o desconto e o acréscimo da OS. */
function mudarPagamentos(id, mudar, { desconto, acrescimo } = {}) {
  return mudarOS(id, (os) => {
    if (os.ExcluidoEm) throw new Error('Esta OS está excluída.');
  }, (os) => {
    const campos = { Pagamentos: ordenarPagamentos(mudar(pagamentosDaOS(os))), AtualizadoEm: agora() };
    if (desconto === undefined && acrescimo === undefined) return campos;
    const d = lerValor(desconto) || 0;
    const a = lerValor(acrescimo) || 0;
    return { ...campos, Desconto: d, Acrescimo: a, Total: Math.max(0, Math.round((subtotalOS(os) - d + a) * 100) / 100) };
  });
}

/** Registra um pagamento, ou muda o que tem o mesmo ID. pagamento: ver lerPagamento; null muda só o desconto e o acréscimo. */
function salvarPagamento({ id, pagamento, desconto, acrescimo }) {
  return mudarPagamentos(id, (lista) => {
    if (!pagamento) return lista;
    if (!pagamento.ID) return [...lista, lerPagamento(pagamento)];
    if (!lista.some((p) => p.ID === pagamento.ID)) throw new Error('Pagamento não encontrado.');
    return lista.map((p) => (p.ID === pagamento.ID ? lerPagamento(pagamento) : p));
  }, { desconto, acrescimo });
}

/** Tira o pagamento da OS. O desconto e o acréscimo continuam. */
const excluirPagamento = ({ id, pagamentoId }) => mudarPagamentos(id, (lista) => {
  if (!lista.some((p) => p.ID === pagamentoId)) throw new Error('Pagamento não encontrado.');
  return lista.filter((p) => p.ID !== pagamentoId);
});

const excluirOS = ({ id }) => mudarOS(id, (os) => {
  if (os.ExcluidoEm) throw new Error('Esta OS já está excluída.');
}, { ExcluidoEm: agora(), ExcluidoComCliente: '', excluidoQuando: isoAgora() });

const restaurarOS = ({ id }) => mudarOS(id, () => {}, { ExcluidoEm: '', ExcluidoComCliente: '', excluidoQuando: '' });

/**
 * Foto de um compartilhamento concluído: os dados impressos e as versões das imagens usadas.
 * documento: 'via' ou 'certificados'. A OS guarda a data e a impressão do último, para o aviso de modificações.
 */
async function registrarCompartilhamento({ id, documento, impressao, entrada, imagens }) {
  const db = dados.banco();
  const lote = writeBatch(db);
  const em = isoAgora();
  lote.set(doc(collection(db, 'os', String(id), 'compartilhamentos')), { documento, em, impressao, entrada, imagens });
  lote.update(doc(db, 'os', String(id)), { ['compartilhado.' + documento]: { em, impressao } });
  await enviarLote(lote);
  await dados.atualizarDoCache([['os', id]]);
  return { em };
}

// ---------- Tipos, procedimentos e perfil ----------

/**
 * Nome novo do tipo em tudo o que guarda o nome (no lote dado): procedimentos, equipamentos, o que cada OS soma nas
 * estatísticas e as estatísticas de cada ano. Os textos dos certificados já feitos não mudam. Devolve os
 * documentos mudados que o app tem na memória.
 */
async function renomearTipo(lote, original, nome) {
  const db = dados.banco();
  const de = original.Nome;
  const { equipamentos, ordens, anos } = await dados.registrosDoTipo(de);
  const caminhos = [];
  dados.procedimentos().filter((p) => p.Tipo === de).forEach((p) => lote.update(doc(db, 'procedimentos', p.ID), { Tipo: nome }));
  equipamentos.forEach((e) => {
    lote.update(doc(db, 'equipamentos', e.ID), { Tipo: nome });
    caminhos.push(['equipamentos', e.ID]);
  });
  ordens.forEach((o) => {
    const contabilizado = renomearNoContabilizado(o.contabilizado, de, nome);
    if (!contabilizado) return;
    lote.update(doc(db, 'os', o.ID), { contabilizado });
    caminhos.push(['os', o.ID]);
  });
  anos.forEach((a) => {
    const delta = deltaRenomearTipo(a, de, nome);
    if (!Object.keys(delta).length) return;
    const valor = Object.fromEntries(Object.entries(delta).map(([campo, m]) => [campo,
      Object.fromEntries(Object.entries(m).map(([k, n]) => [k, increment(n)]))]));
    lote.set(doc(db, 'estatisticas', a.ID), valor, { merge: true });
  });
  return caminhos;
}

async function salvarTipo({ tipo }) {
  const v = validarTipo(tipo, dados.tiposTodos());
  const db = dados.banco();
  const lote = writeBatch(db);
  let caminhos = [];
  if (v.original) {
    if (v.campos.Nome !== v.original.Nome) {
      precisaInternet('Renomear um tipo');
      caminhos = await renomearTipo(lote, v.original, v.campos.Nome);
      Object.assign(v.campos, camposTipoRenomeado(v.original, v.campos.Nome));
    }
    lote.update(doc(db, 'tipos', v.original.ID), { ...v.campos, AtualizadoEm: agora() });
  } else {
    lote.set(doc(collection(db, 'tipos')), { ...v.campos, CriadoEm: agora(), AtualizadoEm: agora() });
  }
  await enviarLote(lote);
  if (caminhos.length) await dados.atualizarDoCache(caminhos);
  return {};
}

const naLixeira = () => ({ ExcluidoEm: agora(), excluidoQuando: isoAgora() });
const foraDaLixeira = { ExcluidoEm: '', excluidoQuando: '', ExcluidoComTipo: '', Ativo: 'TRUE' };

/**
 * Manda o tipo para a lixeira. Os procedimentos dele continuam cadastrados. Nada é apagado: os equipamentos
 * continuam com o tipo, e as OS antigas não mudam.
 */
async function excluirTipo({ nome }) {
  const t = dados.tipo(nome);
  if (!t) throw new Error('Tipo não encontrado: ' + nome);
  if (t.ExcluidoEm) return {};
  const lote = writeBatch(dados.banco());
  lote.update(doc(dados.banco(), 'tipos', t.ID), { ...naLixeira(), AtualizadoEm: agora() });
  await enviarLote(lote);
  return {};
}

/** Tira o tipo da lixeira (no lote dado). Limpa também a marca antiga dos procedimentos que tinham ido junto. */
function tirarTipoDaLixeira(lote, t) {
  const db = dados.banco();
  lote.update(doc(db, 'tipos', t.ID), { ExcluidoEm: '', excluidoQuando: '', AtualizadoEm: agora() });
  dados.procedimentos().filter((p) => p.ExcluidoComTipo === t.ID)
    .forEach((p) => lote.update(doc(db, 'procedimentos', p.ID), foraDaLixeira));
}

async function restaurarTipo({ id }) {
  const t = dados.tiposTodos().find((x) => x.ID === id);
  if (!t) throw new Error('Tipo não encontrado.');
  const lote = writeBatch(dados.banco());
  tirarTipoDaLixeira(lote, t);
  await enviarLote(lote);
  return {};
}

async function excluirProcedimento({ id }) {
  const p = dados.procedimento(id);
  if (!p) throw new Error('Procedimento não encontrado.');
  const lote = writeBatch(dados.banco());
  lote.update(doc(dados.banco(), 'procedimentos', id), { ...naLixeira(), ExcluidoComTipo: '' });
  await enviarLote(lote);
  return {};
}

async function restaurarProcedimento({ id }) {
  const p = dados.procedimento(id);
  if (!p) throw new Error('Procedimento não encontrado.');
  if (p.Tipo && !dados.tipoAtivo(p.Tipo)) throw new Error('O tipo ' + p.Tipo + ' está na lixeira. Restaure o tipo primeiro.');
  const lote = writeBatch(dados.banco());
  lote.update(doc(dados.banco(), 'procedimentos', id), foraDaLixeira);
  await enviarLote(lote);
  return {};
}

async function salvarProcedimento({ procedimento }) {
  const v = validarProcedimento(procedimento, { tipos: dados.tipos(), procedimentos: dados.procedimentos() });
  const db = dados.banco();
  const lote = writeBatch(db);
  let id = procedimento.ID;
  if (v.registro) lote.update(doc(db, 'procedimentos', id), { ...v.campos, AtualizadoEm: agora() });
  else {
    const ref = doc(collection(db, 'procedimentos'));
    id = ref.id;
    lote.set(ref, { ...v.campos, CriadoEm: agora(), AtualizadoEm: agora() });
  }
  await enviarLote(lote);
  return { id };
}

/**
 * Caixa "para ser reutilizado" da tela do procedimento da OS: cadastra, atualiza (só os campos marcados em
 * aplicar) ou restaura o procedimento e, se o tipo estiver na lixeira, restaura o tipo, tudo numa gravação.
 * A oferta é refeita aqui com os dados atuais (o que a tela mostrou pode ter mudado). Devolve { id }.
 */
async function cadastrarProcedimentoDaOS({ nome, tipo, novos, aplicar, semValidade }) {
  const lugar = tipo || '';
  const t = lugar ? dados.tipo(lugar) : null;
  if (lugar && !t) throw new Error('Tipo de equipamento desconhecido: ' + lugar);
  const todos = dados.procedimentos();
  const oferta = ofertaCadastro({
    nome, lugar, tipoNaLixeira: dados.tipoExcluido(t), tipoRotulo: lugar, procedimentos: todos, novos: novos || {},
    semValidade: !lugar || !!semValidade, excluido: dados.procExcluido,
  });
  if (!oferta) return { id: '' };
  // O tipo volta da lixeira nesta mesma gravação: a validação aceita os tipos da lixeira.
  const v = validarProcedimento(montarCadastro(oferta, { nome, lugar, novos, aplicar }), { tipos: dados.tiposTodos(), procedimentos: todos });
  const db = dados.banco();
  const lote = writeBatch(db);
  if (oferta.restaurarTipo) tirarTipoDaLixeira(lote, t);
  let id;
  if (v.registro) {
    id = v.registro.ID;
    lote.update(doc(db, 'procedimentos', id), { ...v.campos, ...(oferta.restaurarProc ? foraDaLixeira : {}), AtualizadoEm: agora() });
  } else {
    const ref = doc(collection(db, 'procedimentos'));
    id = ref.id;
    lote.set(ref, { ...v.campos, CriadoEm: agora(), AtualizadoEm: agora() });
  }
  await enviarLote(lote);
  return { id };
}

async function salvarPerfil({ perfil }) {
  const p = validarPerfil(perfil);
  const lote = writeBatch(dados.banco());
  lote.set(doc(dados.banco(), 'config', 'perfil'), { ...p, AtualizadoEm: agora() }, { merge: true });
  await enviarLote(lote);
  return {};
}

/** SHA-256 em hexadecimal (nome do documento de cada versão de imagem ou modelo). */
export async function resumoSha256(textoConteudo) {
  const bytes = new TextEncoder().encode(textoConteudo);
  const h = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Guarda uma versão (imagens/{hash}) e devolve o hash. A versão só é criada; se já existe, nada muda.
 * Vai numa gravação separada: se a mesma versão já estiver no servidor, a gravação do resto não é afetada.
 */
export async function guardarVersao(tipoConteudo, conteudo) {
  const hash = await resumoSha256(conteudo);
  const ref = doc(dados.banco(), 'imagens', hash);
  let existe = false;
  try { existe = (await getDocFromCache(ref)).exists(); } catch (e) { /* não está na cópia */ }
  if (!existe) {
    const lote = writeBatch(dados.banco());
    lote.set(ref, { tipo: tipoConteudo, dados: conteudo, criadaEm: isoAgora() });
    await enviarLote(lote);
  }
  return hash;
}

/** Troca o logo ou a assinatura: cria a versão nova e aponta o perfil para ela. */
async function enviarImagem({ qual, base64, tipo }) {
  if (!['logo', 'assinatura'].includes(qual)) throw new Error('Imagem desconhecida.');
  if (!['image/png', 'image/jpeg'].includes(tipo)) throw new Error('Use uma imagem PNG ou JPG.');
  if (!base64 || base64.length * 0.75 > 700 * 1024) throw new Error('A imagem precisa ter até 700 KB.');
  const hash = await guardarVersao(tipo, 'data:' + tipo + ';base64,' + base64);
  const lote = writeBatch(dados.banco());
  lote.set(doc(dados.banco(), 'config', 'perfil'), { [qual]: hash, AtualizadoEm: agora() }, { merge: true });
  await enviarLote(lote);
  return { hash };
}

// ---------- Execução pelas telas ----------

const ACOES = {
  salvarCliente,
  excluirCliente,
  restaurarCliente,
  salvarEquipamento,
  excluirEquipamento: ({ id }) => marcarExclusaoEquipamento(id, true),
  restaurarEquipamento: ({ id }) => marcarExclusaoEquipamento(id, false),
  abrirOS,
  salvarOS,
  concluirOS,
  reabrirOS,
  salvarPagamento,
  excluirPagamento,
  excluirOS,
  restaurarOS,
  registrarCompartilhamento,
  salvarTipo,
  excluirTipo,
  restaurarTipo,
  salvarProcedimento,
  excluirProcedimento,
  restaurarProcedimento,
  cadastrarProcedimentoDaOS,
  salvarPerfil,
  enviarImagem,
};

/** Executa uma ação pelo nome (como as telas faziam com o backend). Devolve { id, ... }. */
// O app embrulha cada ação para mostrar o "Carregando" (os testes rodam sem embrulho).
let embrulho = null;
export function definirEmbrulho(f) { embrulho = f; }

export async function executar(acao, parametros = {}) {
  const fn = ACOES[acao];
  if (!fn) throw new Error('Ação desconhecida: ' + acao);
  return embrulho ? embrulho(() => fn(parametros)) : fn(parametros);
}
