/**
 * Dados do app vindos do Firestore. Cada tela lê o que mostra: antes de desenhar, o app chama o carregador da
 * rota (carregarRota), que põe na memória os documentos que a tela vai consultar; depois a tela usa as
 * consultas síncronas daqui, como antes. Tipos, procedimentos, perfil, contador, modelos e estatísticas ficam
 * com escuta em tempo real. O Firestore guarda uma cópia no aparelho: sem internet, as leituras vêm dela.
 */
import {
  doc, collection, getDoc, getDocFromCache, getDocs, getDocsFromCache, query, where, orderBy, limit, startAfter,
  onSnapshot, getCountFromServer,
} from './vendor/firebase.js';
import {
  ativo, statusEquipamento, ORDEM_STATUS, compararServicos, foiConcluida,
} from './regras.js';
import {
  FORMAS_PAGAMENTO, TIPOS_OS, servicosDoMapa, contarVencimentos, termosBusca, casaBusca,
} from './modelo.js';

let db = null;
export const banco = () => db;

// ---------- Conexão ----------

let semRede = typeof navigator !== 'undefined' && navigator.onLine === false;
const ouvintesConexao = new Set();
export const online = () => !semRede;
/** Chamado pelo app quando a conexão cai ou volta (e pelos testes). */
export function definirConexao(conectado) {
  const mudou = semRede === !!conectado;
  semRede = !conectado;
  if (mudou) ouvintesConexao.forEach((f) => f(conectado));
}
export function aoMudarConexao(f) { ouvintesConexao.add(f); }

/** Erro de leitura por falta de acesso (conta não autorizada nas regras). */
export const semAcesso = (erro) => !!erro && erro.code === 'permission-denied';

export class SemInternet extends Error {
  constructor(msg = 'Sem internet, e estes dados ainda não estão guardados no aparelho. Conecte-se e tente de novo.') {
    super(msg);
    this.codigo = 'REDE';
  }
}

const registro = (snap) => ({ ...snap.data(), ID: snap.id });

/** Lê um documento: do servidor com internet (com a cópia do aparelho como reserva), senão só da cópia. */
export async function lerDoc(ref) {
  if (!online()) {
    try { return await getDocFromCache(ref); } catch (e) { throw new SemInternet(); }
  }
  try {
    return await getDoc(ref);
  } catch (erro) {
    if (semAcesso(erro)) throw erro;
    try { return await getDocFromCache(ref); } catch (e) { throw new SemInternet(); }
  }
}

/** Lê uma consulta: do servidor com internet, senão o que estiver na cópia do aparelho. */
export async function lerConsulta(q) {
  if (!online()) return getDocsFromCache(q);
  try {
    return await getDocs(q);
  } catch (erro) {
    if (semAcesso(erro)) throw erro;
    return getDocsFromCache(q);
  }
}

// ---------- Memória ----------

const clientes = new Map();
const equipamentos = new Map();
const ordens = new Map();
const novaCfg = () => ({ tipos: [], procedimentos: [], perfil: {}, ultimaOS: 0, modelos: {}, estatisticas: new Map() });
let cfg = novaCfg();
let versao = 0; // muda a cada alteração feita pelo app (as listas sabem que precisam ler de novo)
const ouvintesMudanca = new Set();
export const versaoDados = () => versao;
export function aoMudarDados(f) { ouvintesMudanca.add(f); }
/** Puxar para recarregar: as listas leem de novo do servidor na próxima vez que aparecerem. */
export function marcarParaReler() { versao += 1; }
function mudou(origem) { if (origem === 'acao') versao += 1; ouvintesMudanca.forEach((f) => f(origem)); }

const mapaDe = (colecao) => (colecao === 'clientes' ? clientes : colecao === 'equipamentos' ? equipamentos : ordens);

/**
 * Equipamento lido com um nome que o tipo já teve (cópia antiga na memória, ou gravação feita sem internet em outro
 * aparelho antes de o tipo ser renomeado): fica com o nome de agora.
 */
export function comTipoAtual(e) {
  if (!e || !e.Tipo || tipo(e.Tipo)) return e;
  const t = cfg.tipos.find((x) => (x.NomesAntigos || []).includes(e.Tipo));
  if (t) e.Tipo = t.Nome;
  return e;
}

export function guardar(colecao, rec) {
  if (colecao === 'equipamentos') comTipoAtual(rec);
  if (rec) mapaDe(colecao).set(rec.ID, rec);
  return rec;
}

function guardarSnap(colecao, snap) {
  return snap.exists() ? guardar(colecao, registro(snap)) : null;
}

/** Relê da cópia do aparelho (que já tem as gravações pendentes) os documentos que uma ação mudou. */
export async function atualizarDoCache(caminhos) {
  await Promise.all(caminhos.map(async ([colecao, id]) => {
    try {
      const snap = await getDocFromCache(doc(db, colecao, String(id)));
      if (snap.exists()) guardar(colecao, registro(snap));
    } catch (e) { /* não está na cópia: fica como estava */ }
  }));
  mudou('acao');
}

/** Esquece tudo (ao sair da conta). */
export function zerar() {
  clientes.clear();
  equipamentos.clear();
  ordens.clear();
  historicos.clear();
  ultimasFotos.clear();
  pararEscutas();
  cfg = novaCfg();
  listas.os = null;
  listas.clientes = null;
  versao += 1;
}

// ---------- Escutas em tempo real (configuração) ----------

let escutas = [];
function pararEscutas() { escutas.forEach((p) => p()); escutas = []; }

/**
 * Liga as escutas da configuração e espera a primeira resposta de cada uma. aoErro(erro): falta de acesso
 * ou outro erro que chegar depois.
 */
export function iniciar(banco, aoErro = () => {}) {
  db = banco;
  pararEscutas();
  const escutar = (alvo, aplicar) => new Promise((ok, falha) => {
    let primeira = true;
    escutas.push(onSnapshot(alvo, (snap) => {
      aplicar(snap);
      if (!primeira) mudou('config');
      if (primeira) { primeira = false; ok(); }
    }, (erro) => {
      if (primeira) { primeira = false; falha(erro); } else aoErro(erro);
    }));
  });
  return Promise.all([
    escutar(doc(db, 'config', 'perfil'), (s) => { cfg.perfil = s.exists() ? s.data() : {}; }),
    escutar(doc(db, 'config', 'contador'), (s) => { cfg.ultimaOS = s.exists() ? Number(s.data().ultimaOS) || 0 : 0; }),
    escutar(collection(db, 'tipos'), (s) => { cfg.tipos = s.docs.map(registro); equipamentos.forEach(comTipoAtual); }),
    escutar(collection(db, 'procedimentos'), (s) => { cfg.procedimentos = s.docs.map(registro); }),
    escutar(collection(db, 'modelos'), (s) => { cfg.modelos = Object.fromEntries(s.docs.map((d) => [d.id, d.data()])); }),
    escutar(collection(db, 'estatisticas'), (s) => { cfg.estatisticas = new Map(s.docs.map((d) => [Number(d.id), d.data()])); }),
  ]);
}

// ---------- Configuração ----------

export const perfil = () => cfg.perfil || {};
export const formasPagamento = () => FORMAS_PAGAMENTO;
export const tiposOS = () => TIPOS_OS;
export const diasAlerta = () => parseInt(cfg.perfil.diasAlerta, 10) || 30;
export const ultimaOS = () => cfg.ultimaOS;
export const proximaOS = () => cfg.ultimaOS + 1;
/** A OS nova já usou o número: a próxima não espera a escuta do contador responder. */
export function notarUltimaOS(n) { if (n > cfg.ultimaOS) cfg.ultimaOS = n; }
export const modelo = (nome) => cfg.modelos[nome] || null;
export const estatisticas = (ano) => cfg.estatisticas.get(ano) || null;
export const anosEstatisticas = () => [...cfg.estatisticas.entries()].filter(([, d]) => (d.total || 0) > 0 || (d.qtdOS || 0) > 0).map(([a]) => a);

/*
 * Tipos: { ID, Nome, GeraCertificado, TextoModelo, ExcluidoEm, excluidoQuando } e, no tipo renomeado, NomesAntigos e
 * (só no que era Autoclave) ModeloCertificado. Procedimentos: { ..., Tipo, ExcluidoEm, excluidoQuando }. Excluir só marca (lixeira): equipamentos e OS antigas continuam achando o tipo e o
 * procedimento. Excluir um tipo não mexe nos procedimentos dele: eles continuam cadastrados (e na lista da OS dos
 * equipamentos que já são do tipo). Procedimento "desativado" (Ativo FALSE, de antes da lixeira) conta como excluído.
 * ExcluidoComTipo é a marca da regra antiga (procedimento que ia para a lixeira junto com o tipo): não conta mais.
 */
const porNome = (a, b) => a.Nome.localeCompare(b.Nome, 'pt-BR');
const maisRecente = (a, b) => String(b.excluidoQuando || '').localeCompare(String(a.excluidoQuando || ''));
export const tipoExcluido = (t) => !!(t && t.ExcluidoEm);
/** Todos os tipos, também os da lixeira (para conferir nomes e para equipamentos/OS antigos). */
export const tiposTodos = () => cfg.tipos.slice().sort(porNome);
/** Tipos fora da lixeira: os que aparecem em Ajustes e na escolha de tipo do equipamento novo. */
export const tipos = () => tiposTodos().filter((t) => !tipoExcluido(t));
export const nomesTipos = () => tipos().map((t) => t.Nome);
/** Tipo pelo nome, mesmo na lixeira (certificado e texto modelo dos equipamentos que já são dele). */
export const tipo = (nome) => cfg.tipos.find((t) => t.Nome === nome) || null;
export const tipoAtivo = (nome) => { const t = tipo(nome); return t && !tipoExcluido(t) ? t : null; };
export const tiposExcluidos = () => cfg.tipos.filter(tipoExcluido).sort(maisRecente);
export const geraCertificado = (nome) => !!(tipo(nome) && tipo(nome).GeraCertificado);

/** Todos os procedimentos, também os da lixeira (as OS antigas apontam para eles). */
export const procedimentos = () => cfg.procedimentos.slice().sort(porNome);
export const procedimento = (id) => cfg.procedimentos.find((p) => p.ID === id) || null;
export const procExcluido = (p) => !!(p && ((p.ExcluidoEm && !p.ExcluidoComTipo) || String(p.Ativo).toUpperCase() === 'FALSE'));
export const procAtivo = (p) => !procExcluido(p);
/** Data da exclusão para mostrar (o desativado de antes da lixeira usa a última alteração). */
export const procExcluidoEm = (p) => String(p.ExcluidoEm || p.AtualizadoEm || '');
export const procedimentosGerais = () => procedimentos().filter((p) => !p.Tipo && procAtivo(p));
export const procedimentosDoTipo = (tipoNome) => procedimentos().filter((p) => p.Tipo === tipoNome && procAtivo(p));
/** Lixeira de um grupo (tipoNome '' = gerais). */
export const procedimentosExcluidos = (tipoNome) => cfg.procedimentos
  .filter((p) => (p.Tipo || '') === (tipoNome || '') && procExcluido(p))
  .sort((a, b) => maisRecente(a, b) || porNome(a, b));

// ---------- Consultas síncronas (o que já está na memória) ----------

export const cliente = (id) => clientes.get(id) || null;
export const equipamento = (id) => equipamentos.get(id) || null;
export const os = (id) => ordens.get(String(id)) || null;
export function nomeCliente(id) {
  const c = cliente(id);
  return c ? c.Nome : '';
}

export const clientesAtivos = () => [...clientes.values()].filter(ativo);
export function equipamentosDoCliente(clienteId, { excluidos = false } = {}) {
  return [...equipamentos.values()].filter((e) => e.ClienteID === clienteId && (excluidos ? !ativo(e) : ativo(e)));
}
export const osDoCliente = (clienteId) => [...ordens.values()].filter((o) => o.ClienteID === clienteId && ativo(o));

/** Procedimentos da OS (os gerais têm ItemID vazio). */
export const procsDaOS = (id) => (os(id) ? os(id).procedimentos || [] : []);

/** OS completa para telas e contas: { os, itens: [{ item, procs, equipamento }], gerais }. */
export function osCompleta(id) {
  const o = os(id);
  if (!o) return null;
  const procs = o.procedimentos || [];
  return {
    os: o,
    itens: (o.itens || []).map((item) => ({ item, procs: procs.filter((p) => p.ItemID === item.ID), equipamento: equipamento(item.EquipamentoID) })),
    gerais: procs.filter((p) => !p.ItemID),
  };
}

/** Serviços do equipamento ({ item, os }) nas OS já carregadas, inclusive em OS ainda abertas. */
export function servicos(equipamentoId) {
  const lista = [];
  ordens.forEach((o) => {
    if (!ativo(o)) return;
    const item = (o.itens || []).find((i) => i.EquipamentoID === equipamentoId);
    if (item) lista.push({ item, os: o });
  });
  return lista.sort(compararServicos);
}

/** Serviços que contam para a validade: OS concluídas (reaberta não conta até concluir de novo). */
export function servicosConcluidos(equipamentoId) {
  return servicos(equipamentoId).filter((s) => foiConcluida(s.os));
}

/** Status de validade do equipamento, pelo mapa de serviços guardado nele. */
export function status(equipamentoId) {
  const e = equipamento(equipamentoId);
  return statusEquipamento(servicosDoMapa(e && e.servicos), diasAlerta());
}

export function ordenarPorStatus(lista) {
  return lista.map((e) => ({ e, s: status(e.ID) })).sort((a, b) => {
    const d = ORDEM_STATUS[a.s.codigo] - ORDEM_STATUS[b.s.codigo];
    if (d) return d;
    if (a.s.fim && b.s.fim) return a.s.fim - b.s.fim;
    return nomeCliente(a.e.ClienteID).localeCompare(nomeCliente(b.e.ClienteID), 'pt-BR');
  });
}

/** Quadradinhos de vencidas e vencendo do cliente (pelas validades guardadas nele). */
export const vencimentosCliente = (c) => contarVencimentos(c.validades, diasAlerta());

// ---------- Carregadores (antes de desenhar uma tela) ----------

export async function carregarCliente(id) {
  if (!id) return null;
  const [snap, eqs, oss] = await Promise.all([
    lerDoc(doc(db, 'clientes', id)),
    lerConsulta(query(collection(db, 'equipamentos'), where('ClienteID', '==', id))),
    lerConsulta(query(collection(db, 'os'), where('ClienteID', '==', id), where('excluido', '==', false), orderBy('numero', 'desc'))),
  ]);
  eqs.docs.forEach((d) => guardarSnap('equipamentos', d));
  oss.docs.forEach((d) => guardarSnap('os', d));
  return guardarSnap('clientes', snap);
}

export async function carregarEquipamento(id) {
  if (!id) return null;
  const [snap, oss] = await Promise.all([
    lerDoc(doc(db, 'equipamentos', id)),
    lerConsulta(query(collection(db, 'os'), where('equipamentoIds', 'array-contains', id), where('excluido', '==', false))),
  ]);
  oss.docs.forEach((d) => guardarSnap('os', d));
  const e = guardarSnap('equipamentos', snap);
  if (e && !cliente(e.ClienteID)) guardarSnap('clientes', await lerDoc(doc(db, 'clientes', e.ClienteID)));
  return e;
}

/** A OS, o cliente e os equipamentos dela. */
export async function carregarOS(id) {
  const o = guardarSnap('os', await lerDoc(doc(db, 'os', String(id))));
  if (!o) return null;
  const faltam = (o.itens || []).map((i) => i.EquipamentoID).filter((e) => !equipamento(e));
  await Promise.all([
    cliente(o.ClienteID) ? null : lerDoc(doc(db, 'clientes', o.ClienteID)).then((s) => guardarSnap('clientes', s)),
    ...faltam.map((e) => lerDoc(doc(db, 'equipamentos', e)).then((s) => guardarSnap('equipamentos', s))),
  ]);
  return o;
}

let escutaClientes = null;
/** Todos os clientes não excluídos, pelo nome (para escolher o cliente na OS e no equipamento). */
export function carregarClientesAtivos() {
  if (escutaClientes) return escutaClientes;
  escutaClientes = new Promise((ok, falha) => {
    let primeira = true;
    const parar = onSnapshot(query(collection(db, 'clientes'), where('excluido', '==', false), orderBy('Nome')), (snap) => {
      snap.docs.forEach((d) => guardarSnap('clientes', d));
      if (primeira) { primeira = false; ok(); } else mudou('clientes');
    }, (erro) => { escutaClientes = null; if (primeira) falha(erro); });
    escutas.push(() => { parar(); escutaClientes = null; });
  });
  return escutaClientes;
}

export async function carregarExcluidos(colecao) {
  const snap = await lerConsulta(query(collection(db, colecao), where('excluido', '==', true), orderBy('excluidoQuando', 'desc'), limit(100)));
  return snap.docs.map((d) => guardarSnap(colecao, d));
}

/** Equipamentos ou OS excluídos junto com o cliente (voltam quando ele é restaurado). */
export const consultaExcluidosCom = (colecao, clienteId) => query(collection(db, colecao), where('ExcluidoComCliente', '==', clienteId));

/** Lista da lixeira (já carregada pela rota), da exclusão mais recente para a mais antiga. */
export function excluidos(colecao) {
  return [...mapaDe(colecao).values()].filter((r) => !ativo(r))
    .sort((a, b) => String(b.excluidoQuando || '').localeCompare(String(a.excluidoQuando || '')));
}

/** Fotos dos compartilhamentos de um documento da OS ('via' ou 'certificados'), da mais nova para a mais antiga. */
const historicos = new Map();
export async function carregarHistorico(osId, documento) {
  const snap = await lerConsulta(query(collection(db, 'os', String(osId), 'compartilhamentos'),
    where('documento', '==', documento), orderBy('em', 'desc')));
  const lista = snap.docs.map(registro);
  historicos.set(osId + '/' + documento, lista);
  return lista;
}
/** Compartilhamentos de um documento da OS, do mais novo para o mais antigo (depois de carregarHistorico). */
export const historico = (osId, documento) => historicos.get(osId + '/' + documento) || [];

/** Última foto de cada documento compartilhado da OS, para dizer o que mudou depois dela. */
const ultimasFotos = new Map();
/** A foto do último compartilhamento (depois de carregarUltimasFotos), ou null se não deu para ler. */
export function ultimaFoto(os, documento) {
  const ultimo = (os.compartilhado || {})[documento];
  const foto = ultimasFotos.get(os.ID + '/' + documento);
  return ultimo && foto && foto.em === ultimo.em ? foto : null;
}
/** Lê as últimas fotos da OS que ainda não estão na memória. Sem elas, a tela só não mostra a lista de modificações. */
async function carregarUltimasFotos(os) {
  await Promise.all(Object.keys(os.compartilhado || {}).filter((documento) => !ultimaFoto(os, documento)).map(async (documento) => {
    try {
      const snap = await lerConsulta(query(collection(db, 'os', String(os.ID), 'compartilhamentos'),
        where('documento', '==', documento), orderBy('em', 'desc'), limit(1)));
      if (snap.docs.length) ultimasFotos.set(os.ID + '/' + documento, registro(snap.docs[0]));
    } catch (erro) {
      console.error('Última foto', documento, erro);
    }
  }));
}

/** Uma versão de imagem ou modelo (documento imagens/{hash}), guardada na memória. */
const imagens = new Map();
export async function imagem(hash) {
  if (!hash) return null;
  if (!imagens.has(hash)) {
    const p = lerDoc(doc(db, 'imagens', hash)).then((s) => (s.exists() ? s.data() : null));
    imagens.set(hash, p);
    p.catch(() => imagens.delete(hash));
  }
  return imagens.get(hash);
}

// ---------- Listas com rolagem infinita ----------

export const PAGINA = 20;
const listas = { os: null, clientes: null };

/**
 * Lista de OS com filtros. f: { busca, situacao[], pagamento[] (pg), tipo[], ano[], mes[] (números) }.
 * Vai ao servidor o que o Firestore aceita numa consulta (até 30 combinações e uma condição de lista);
 * o resto é filtrado no aparelho.
 */
export function planoOS(f) {
  const termos = termosBusca(f.busca);
  const conds = [];
  const noAparelho = [];
  if (termos.length) conds.push(['busca', 'array-contains', termos[0]]);
  if (termos.length > 1) noAparelho.push((o) => casaBusca(o.busca, termos));
  let combinacoes = 1;
  const grupos = [['Situacao', f.situacao], ['pg', f.pagamento], ['mes', f.mes], ['ano', f.ano]];
  for (const [campo, valores] of grupos) {
    if (!valores || !valores.length) continue;
    if (combinacoes * valores.length <= 30) {
      combinacoes *= valores.length;
      conds.push([campo, 'in', valores]);
    } else {
      noAparelho.push((o) => valores.includes(o[campo]));
    }
  }
  if (f.tipo && f.tipo.length) {
    if (!termos.length && combinacoes * f.tipo.length <= 30) conds.push(['tipos', 'array-contains-any', f.tipo]);
    else noAparelho.push((o) => (o.tipos || []).some((t) => f.tipo.includes(t)));
  }
  return { conds, noAparelho };
}

function consultaOS(conds, extra = []) {
  return query(collection(db, 'os'), where('excluido', '==', false), ...conds.map(([c, op, v]) => where(c, op, v)), orderBy('numero', 'desc'), ...extra);
}

/** Lê páginas de uma consulta até juntar 'quer' itens que passam pelo filtro do aparelho. */
async function paginas(lista, montar, filtro, colecao, { reler, comFiltro }) {
  const quer = reler ? Math.max(PAGINA, lista.itens.length) : lista.itens.length + PAGINA;
  const novos = reler ? [] : lista.itens.slice();
  let cursor = reler ? null : lista.cursor;
  let fim = false;
  for (let voltas = 0; voltas < 10 && novos.length < quer; voltas++) {
    const faltam = quer - novos.length;
    const tamanho = comFiltro ? Math.max(PAGINA, faltam * 2) : faltam;
    const snap = await lerConsulta(montar([...(cursor ? [startAfter(cursor)] : []), limit(tamanho)]));
    snap.docs.forEach((d) => {
      const r = guardarSnap(colecao, d);
      if (filtro(r) && !novos.includes(r.ID)) novos.push(r.ID);
    });
    if (snap.docs.length) cursor = snap.docs[snap.docs.length - 1];
    if (snap.docs.length < tamanho) { fim = true; break; }
  }
  return { novos, cursor, fim };
}

/** Estado da lista de OS (mantido entre as idas e voltas da tela). */
export function listaOS(f) {
  const chave = JSON.stringify(f);
  if (!listas.os || listas.os.chave !== chave) {
    listas.os = { chave, filtros: f, itens: [], cursor: null, fim: false, versao: -1, iniciada: false, resumo: undefined, carregando: null };
  }
  return listas.os;
}

/**
 * OS de um mês das estatísticas (janela do gráfico), da mais antiga para a mais nova. qual: 'servicos' (campo
 * mesServ: conclusão ou expedição) ou 'valor' (campo mesesValor: pagamentos e expedição). Ver datasDaOS (modelo.js).
 * Sem internet, vem o que estiver na cópia do aparelho.
 */
export async function osDoMes(qual, ano, mes) {
  // Uma condição só em cada consulta: usa os índices automáticos do Firestore (as excluídas saem aqui no aparelho).
  // As OS gravadas antes da versão 128 não têm mesesValor: vêm pelo mesValor.
  const chave = ano + '-' + String(mes).padStart(2, '0');
  const conds = qual === 'valor' ? [where('mesesValor', 'array-contains', chave), where('mesValor', '==', chave)] : [where('mesServ', '==', chave)];
  const snaps = await Promise.all(conds.map((c) => lerConsulta(query(collection(db, 'os'), c))));
  const achadas = new Map(snaps.flatMap((s) => s.docs).map((d) => [d.id, d]));
  const lista = [...achadas.values()].map((d) => guardarSnap('os', d)).filter((o) => o && ativo(o));
  return lista.sort((a, b) => (dataIso(a.DataExpedicao).localeCompare(dataIso(b.DataExpedicao))) || a.numero - b.numero);
}
const dataIso = (d) => String(d || '').split('/').reverse().join('-');

/** Lê a próxima página (ou, com reler, tudo o que já estava carregado, de novo). Devolve true se a lista mudou. */
export function maisOS(lista, { reler = false } = {}) {
  if (lista.carregando) return lista.carregando;
  lista.carregando = (async () => {
    const plano = planoOS(lista.filtros);
    const versaoAntes = versao;
    const r = await paginas(lista, (extra) => consultaOS(plano.conds, extra), (o) => plano.noAparelho.every((t) => t(o)),
      'os', { reler, comFiltro: plano.noAparelho.length > 0 });
    if (listas.os !== lista) return false;
    Object.assign(lista, { itens: r.novos, cursor: r.cursor, fim: r.fim, versao: versaoAntes, iniciada: true });
    return true;
  })().finally(() => { lista.carregando = null; });
  return lista.carregando;
}

export const itensOS = (lista) => lista.itens.map(os).filter((o) => o && ativo(o));

/**
 * Resumo do topo (abertas ou reabertas, concluídas, não pagas, pagas em parte, pagas), contado no servidor com os mesmos filtros.
 * Sem internet, ou com filtro que só dá para fazer no aparelho, não há como contar: devolve null ("–").
 */
export async function resumoOS(f) {
  if (!online()) return null;
  const plano = planoOS(f);
  if (plano.noAparelho.length) return null;
  const valoresDe = (campo, padrao) => {
    const c = plano.conds.find(([x]) => x === campo);
    return c ? c[2] : padrao;
  };
  // O resumo cruza o filtro da tela com o do quadro (ex.: só "Aberta" marcada → abertas = só as abertas).
  const cruzar = (campo, desejados, padrao) => {
    const ja = valoresDe(campo, padrao);
    const v = desejados.filter((x) => ja.includes(x));
    return v.length ? [...plano.conds.filter(([c]) => c !== campo), [campo, 'in', v]] : null;
  };
  const contar = async (conds) => {
    if (!conds) return 0;
    const r = await getCountFromServer(consultaOS(conds));
    return r.data().count;
  };
  const situacoes = ['Aberta', 'Reaberta', 'Concluída'];
  try {
    const pagamentos = ['paga', 'parte', 'pendente', 'semcobranca'];
    const [abertas, pendentes, concluidas, emParte, pagas] = await Promise.all([
      contar(cruzar('Situacao', ['Aberta', 'Reaberta'], situacoes)),
      contar(cruzar('pg', ['pendente'], pagamentos)),
      contar(cruzar('Situacao', ['Concluída'], situacoes)),
      contar(cruzar('pg', ['parte'], pagamentos)),
      contar(cruzar('pg', ['paga'], pagamentos)),
    ]);
    return { abertas, pendentes, concluidas, emParte, pagas };
  } catch (erro) {
    if (semAcesso(erro)) throw erro;
    console.error('Resumo das OS', erro);
    return null;
  }
}

/** Lista de clientes: vencimento mais próximo primeiro, depois o nome. */
export function listaClientes(busca) {
  const chave = String(busca || '');
  if (!listas.clientes || listas.clientes.chave !== chave) {
    listas.clientes = { chave, busca: chave, itens: [], cursor: null, fim: false, versao: -1, iniciada: false, carregando: null, total: undefined };
  }
  return listas.clientes;
}

export function maisClientes(lista, { reler = false } = {}) {
  if (lista.carregando) return lista.carregando;
  lista.carregando = (async () => {
    const termos = termosBusca(lista.busca);
    const conds = termos.length ? [where('busca', 'array-contains', termos[0])] : [];
    const versaoAntes = versao;
    const r = await paginas(lista, (extra) => query(collection(db, 'clientes'), where('excluido', '==', false), ...conds,
      orderBy('proximoVencimento'), orderBy('Nome'), ...extra), (c) => casaBusca(c.busca, termos), 'clientes',
    { reler, comFiltro: termos.length > 1 });
    if (listas.clientes !== lista) return false;
    Object.assign(lista, { itens: r.novos, cursor: r.cursor, fim: r.fim, versao: versaoAntes, iniciada: true });
    return true;
  })().finally(() => { lista.carregando = null; });
  return lista.carregando;
}

export const itensClientes = (lista) => lista.itens.map(cliente).filter((c) => c && ativo(c));

/** Quantos clientes não excluídos (contado no servidor; null sem internet). */
export async function totalClientes() {
  if (!online()) return null;
  try {
    const r = await getCountFromServer(query(collection(db, 'clientes'), where('excluido', '==', false)));
    return r.data().count;
  } catch (e) {
    return null;
  }
}

/** Há equipamento (mesmo excluído) deste tipo? Renomear o tipo só sem equipamentos. */
/** Consulta que só vale se veio do servidor (a cópia do aparelho pode estar incompleta). */
async function lerDoServidor(q) {
  const snap = await getDocs(q);
  if (snap.metadata.fromCache) throw new SemInternet('Não foi possível falar com o servidor. Confira a internet e tente de novo.');
  return snap.docs.map(registro);
}

const MAX_ANY = 30; // limite do Firestore para o array-contains-any

/** Tudo o que guarda o nome do tipo: equipamentos e OS deles (também os da lixeira) e as estatísticas de cada ano. */
export async function registrosDoTipo(nome) {
  const [equips, anos] = await Promise.all([
    lerDoServidor(query(collection(db, 'equipamentos'), where('Tipo', '==', nome))),
    lerDoServidor(query(collection(db, 'estatisticas'))),
  ]);
  const grupos = [];
  for (let i = 0; i < equips.length; i += MAX_ANY) grupos.push(equips.slice(i, i + MAX_ANY).map((e) => e.ID));
  const ordensLidas = await Promise.all(grupos.map((g) => lerDoServidor(query(collection(db, 'os'), where('equipamentoIds', 'array-contains-any', g)))));
  // Uma OS com equipamentos de dois grupos vem duas vezes.
  return { equipamentos: equips, anos, ordens: [...new Map(ordensLidas.flat().map((o) => [o.ID, o])).values()] };
}

/** Contagem no servidor; sem internet, conta o que está guardado no aparelho. */
async function contar(q) {
  if (online()) {
    try {
      return (await getCountFromServer(q)).data().count;
    } catch (erro) {
      if (semAcesso(erro)) throw erro;
    }
  }
  return (await getDocsFromCache(q)).size;
}

// Tela Ajustes: equipamentos (não excluídos) de cada tipo; e, ao editar um tipo, se ele tem algum equipamento
// (mesmo excluído) e um deles de exemplo para a prévia do texto do certificado.
const porTipo = new Map();
const infoTipos = new Map();
export const nEquipamentosDoTipo = (nome) => (porTipo.has(nome) ? porTipo.get(nome) : null);
export const infoTipo = (nome) => infoTipos.get(nome) || { tem: false, exemplo: null };

async function carregarContagemTipos() {
  await Promise.all(cfg.tipos.map(async (t) => {
    try {
      porTipo.set(t.Nome, await contar(query(collection(db, 'equipamentos'), where('Tipo', '==', t.Nome), where('excluido', '==', false))));
    } catch (erro) {
      if (semAcesso(erro)) throw erro;
      porTipo.delete(t.Nome);
    }
  }));
}

async function carregarInfoTipo(nome) {
  const snap = await lerConsulta(query(collection(db, 'equipamentos'), where('Tipo', '==', nome), limit(5)));
  const lista = snap.docs.map(registro);
  infoTipos.set(nome, { tem: lista.length > 0, exemplo: lista.find((e) => e.Marca) || null });
}

// ---------- Carregador por rota ----------

const FILTROS_PADRAO = { busca: '', situacao: [], pagamento: [], tipo: [], ano: [], mes: [] };
/** Antes de desenhar a lista: a primeira página (ou a releitura, se algo mudou desde a última vez). */
async function primeiraPagina(lista, mais) {
  if (!lista.iniciada || lista.versao !== versao) await mais(lista, { reler: lista.iniciada });
}

/**
 * Carrega o que a tela da rota consulta. caminho: 'cliente/abc', 'os/1950/editar'...; busca: URLSearchParams.
 * As listas principais (OS e clientes) carregam sozinhas, aos poucos.
 */
export async function carregarRota(caminho, busca) {
  let m;
  if ((m = caminho.match(/^cliente\/(\w+)/))) return carregarCliente(m[1]);
  if ((m = caminho.match(/^equipamento\/(\w+)/))) {
    const e = await carregarEquipamento(m[1]);
    if (e && /\/editar$/.test(caminho)) await Promise.all([carregarClientesAtivos(), carregarCliente(e.ClienteID)]);
    return e;
  }
  if (caminho === 'os') return primeiraPagina(listas.os || listaOS(FILTROS_PADRAO), maisOS);
  if (caminho === 'clientes') return primeiraPagina(listas.clientes || listaClientes(''), maisClientes);
  if (caminho === 'ajustes/tipos' || caminho === 'ajustes/tipos/excluidos') return carregarContagemTipos();
  if ((m = caminho.match(/^ajustes\/tipo\/([^/]+)$/)) && m[1] !== 'novo') return carregarInfoTipo(decodeURIComponent(m[1]));
  if (caminho === 'clientes/excluidos') return carregarExcluidos('clientes');
  if (caminho === 'os/excluidas') return carregarExcluidos('os');
  if (caminho === 'os/nova') {
    await carregarClientesAtivos();
    const cli = busca && busca.get('cliente');
    if (cli) await carregarCliente(cli);
    const eq = busca && busca.get('equip');
    if (eq) await carregarEquipamento(eq);
    return null;
  }
  if (caminho === 'os/form' || caminho.startsWith('os/form/')) return carregarClientesAtivos();
  if ((m = caminho.match(/^os\/(\d+)\/editar$/))) {
    const o = await carregarOS(m[1]);
    if (o) await Promise.all([carregarCliente(o.ClienteID), ...(o.itens || []).map((i) => carregarEquipamento(i.EquipamentoID))]);
    return o;
  }
  if ((m = caminho.match(/^os\/(\d+)\/historico\/(via|certificados)$/))) {
    const [o] = await Promise.all([carregarOS(m[1]), carregarHistorico(m[1], m[2])]);
    return o;
  }
  if ((m = caminho.match(/^os\/(\d+)$/))) {
    const o = await carregarOS(m[1]);
    if (o) await carregarUltimasFotos(o);
    return o;
  }
  if ((m = caminho.match(/^os\/(\d+)/))) return carregarOS(m[1]);
  return null;
}
