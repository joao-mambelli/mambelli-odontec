/**
 * Dados do app: o que o backend devolveu por último, mais consultas prontas para as telas.
 * Uma cópia fica guardada no aparelho para consulta sem internet (só leitura).
 */
import { pedir } from './api.js';
import {
  ativo, statusEquipamento, ORDEM_STATUS, lerData, compararServicos, foiConcluida,
} from './regras.js';

const CACHE = 'dadosCache';

let tudo = null;
let guardadoEm = '';
let indices = null;

export function temDados() {
  return !!tudo;
}

export function dataDoCache() {
  return guardadoEm;
}

function definir(novo) {
  tudo = novo;
  indices = null;
}

/** Mostra a cópia guardada no aparelho (se houver) enquanto os dados novos não chegam. */
export function carregarDoCache() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CACHE) || 'null');
    if (salvo && salvo.tudo) {
      definir(salvo.tudo);
      guardadoEm = salvo.em;
      return true;
    }
  } catch (e) { /* cópia estragada: ignora */ }
  return false;
}

export function apagarCache() {
  localStorage.removeItem(CACHE);
  tudo = null;
  indices = null;
}

function guardar(novo) {
  definir(novo);
  guardadoEm = new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  try {
    localStorage.setItem(CACHE, JSON.stringify({ tudo: novo, em: guardadoEm }));
  } catch (e) { /* sem espaço: segue sem cópia */ }
}

export async function carregar() {
  guardar(await pedir('carregar', {}));
}

/** Executa uma ação que devolve os dados completos (ou { tudo, ... }) e atualiza a memória. */
export async function executar(acao, parametros, espera) {
  const resposta = await pedir(acao, parametros, espera);
  if (resposta && resposta.tudo) {
    guardar(resposta.tudo);
    return resposta;
  }
  guardar(resposta);
  return resposta;
}

// ---------- Consultas ----------

function agrupar(lista, campo) {
  const mapa = new Map();
  lista.forEach((r) => {
    const k = r[campo];
    if (!mapa.has(k)) mapa.set(k, []);
    mapa.get(k).push(r);
  });
  return mapa;
}

function montarIndices() {
  if (indices) return indices;
  const clientesPorId = new Map(tudo.clientes.map((c) => [c.ID, c]));
  const equipamentosPorId = new Map(tudo.equipamentos.map((e) => [e.ID, e]));
  const osPorId = new Map((tudo.os || []).map((o) => [o.ID, o]));
  const ordem = (a, b) => (+a.Ordem || 0) - (+b.Ordem || 0);
  const itensPorOS = agrupar(tudo.osItens || [], 'OSID');
  itensPorOS.forEach((l) => l.sort(ordem));
  const procsPorOS = agrupar(tudo.osProcedimentos || [], 'OSID');
  procsPorOS.forEach((l) => l.sort(ordem));
  // Serviços de cada equipamento: { item, os } de OS não excluídas, do mais recente para o mais antigo.
  const servicosPorEquip = new Map();
  (tudo.osItens || []).forEach((item) => {
    const os = osPorId.get(item.OSID);
    if (!os || !ativo(os)) return;
    if (!servicosPorEquip.has(item.EquipamentoID)) servicosPorEquip.set(item.EquipamentoID, []);
    servicosPorEquip.get(item.EquipamentoID).push({ item, os });
  });
  servicosPorEquip.forEach((l) => l.sort(compararServicos));
  indices = { clientesPorId, equipamentosPorId, osPorId, itensPorOS, procsPorOS, servicosPorEquip, status: new Map() };
  return indices;
}

export const config = () => tudo.config;
export const formasPagamento = () => tudo.formasPagamento;
/** Tipos da aba Tipos: { Nome, GeraCertificado, TextoModelo }. Garantia e validade são dos procedimentos. */
export const tipos = () => (tudo.tipos || []).slice().sort((a, b) => a.Nome.localeCompare(b.Nome, 'pt-BR'));
export const nomesTipos = () => tipos().map((t) => t.Nome);
export const tipo = (nome) => (tudo.tipos || []).find((t) => t.Nome === nome) || null;
export const geraCertificado = (nome) => !!(tipo(nome) && tipo(nome).GeraCertificado);
/** Todos os equipamentos do tipo, inclusive os excluídos (que podem voltar). */
export const equipamentosDoTipo = (nome) => tudo.equipamentos.filter((e) => e.Tipo === nome);
export const diasAlerta = () => parseInt(tudo.config.DiasAlertaVencendo, 10) || 30;
export const proximaOS = () => (parseInt(tudo.config.UltimaOS, 10) || 0) + 1;

export const cliente = (id) => montarIndices().clientesPorId.get(id) || null;
export const equipamento = (id) => montarIndices().equipamentosPorId.get(id) || null;
export const equipamentosPorId = () => montarIndices().equipamentosPorId;

export const clientesAtivos = () => tudo.clientes.filter(ativo);
export const clientesExcluidos = () => tudo.clientes.filter((c) => !ativo(c));
export const equipamentosAtivos = () => tudo.equipamentos.filter(ativo);
export const todosClientes = () => tudo.clientes;
export const todosEquipamentos = () => tudo.equipamentos;

export function nomeCliente(id) {
  const c = cliente(id);
  return c ? c.Nome : '';
}

// ---------- Ordens de serviço ----------

export const perfil = () => tudo.perfil || {};
export const tiposOS = () => tudo.tiposOS || [];
export const todasOS = () => tudo.os || [];
export const os = (id) => montarIndices().osPorId.get(id) || null;
export const itensDaOS = (id) => montarIndices().itensPorOS.get(id) || [];
export const procsDaOS = (id) => montarIndices().procsPorOS.get(id) || [];

/** OS completa para telas e contas: { os, itens: [{ item, procs, equipamento }], gerais }. */
export function osCompleta(id) {
  const o = os(id);
  if (!o) return null;
  const procs = procsDaOS(id);
  return {
    os: o,
    itens: itensDaOS(id).map((item) => ({ item, procs: procs.filter((p) => p.ItemID === item.ID), equipamento: equipamento(item.EquipamentoID) })),
    gerais: procs.filter((p) => !p.ItemID),
  };
}

/** Todas as OS não excluídas, completas, com o tipo de cada equipamento (para as estatísticas). */
export function osParaEstatisticas() {
  return todasOS().filter(ativo).map((o) => {
    const c = osCompleta(o.ID);
    c.itens = c.itens.map((x) => ({ ...x, tipoEquip: x.equipamento ? x.equipamento.Tipo : 'Outro' }));
    return c;
  });
}

export const osAtivas = () => todasOS().filter(ativo);
export const osExcluidas = () => todasOS().filter((o) => !ativo(o))
  .sort((a, b) => (lerData(b.ExcluidoEm) || 0) - (lerData(a.ExcluidoEm) || 0));
export const osDoCliente = (clienteId) => todasOS().filter((o) => o.ClienteID === clienteId && ativo(o));

/** Serviços do equipamento ({ item, os }), inclusive em OS ainda abertas. */
export function servicos(equipamentoId) {
  return montarIndices().servicosPorEquip.get(equipamentoId) || [];
}

/** Serviços que contam para a validade: OS concluídas (reaberta não conta até concluir de novo). */
export function servicosConcluidos(equipamentoId) {
  return servicos(equipamentoId).filter((s) => foiConcluida(s.os));
}

/** Status de validade do equipamento (guardado até os dados mudarem). */
export function status(equipamentoId) {
  const { status: memo } = montarIndices();
  if (!memo.has(equipamentoId)) memo.set(equipamentoId, statusEquipamento(servicosConcluidos(equipamentoId), diasAlerta()));
  return memo.get(equipamentoId);
}

export function equipamentosDoCliente(clienteId, { excluidos = false } = {}) {
  return tudo.equipamentos.filter((e) => e.ClienteID === clienteId && (excluidos ? !ativo(e) : ativo(e)));
}

export function ordenarPorStatus(equipamentos) {
  return equipamentos.map((e) => ({ e, s: status(e.ID) })).sort((a, b) => {
    const d = ORDEM_STATUS[a.s.codigo] - ORDEM_STATUS[b.s.codigo];
    if (d) return d;
    if (a.s.fim && b.s.fim) return a.s.fim - b.s.fim;
    return nomeCliente(a.e.ClienteID).localeCompare(nomeCliente(b.e.ClienteID), 'pt-BR');
  });
}

// ---------- Catálogo de procedimentos ----------

export const procedimentos = () => (tudo.procedimentos || []).slice().sort((a, b) => a.Nome.localeCompare(b.Nome, 'pt-BR'));
export const procedimento = (id) => (tudo.procedimentos || []).find((p) => p.ID === id) || null;
export const procAtivo = (p) => String(p.Ativo).toUpperCase() !== 'FALSE';
/** Gerais: sem tipos. */
export const procedimentosGerais = ({ inativos = false } = {}) => procedimentos().filter((p) => !p.Tipo && (inativos || procAtivo(p)));
/** Do tipo de equipamento. */
export const procedimentosDoTipo = (tipoNome, { inativos = false } = {}) => procedimentos()
  .filter((p) => p.Tipo === tipoNome && (inativos || procAtivo(p)));
