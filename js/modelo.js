/**
 * Regras de gravação (sem tela e sem rede): as validações que eram do backend do Apps Script e os campos
 * derivados guardados nos documentos do Firestore (busca, validade dos equipamentos e dos clientes,
 * situação do pagamento, contabilização nas estatísticas). Testadas no Node (testes/modelo.test.mjs).
 */
import {
  normalizar, soDigitos, listaSeparada, formatarData, statusEquipamento, compararServicos, pagamentoOS, semValor,
  tiposDaOS, numero, lerData, lerDataIso, modeloDoTipo, pagamentosDaOS, faltaReceber, formatarReais,
} from './regras.js';

export const FORMAS_PAGAMENTO = ['Pix', 'Dinheiro', 'Cheque', 'Boleto', 'Transferência', 'Cartão de débito', 'Cartão de crédito'];
/** Até quantas parcelas o cartão de crédito aceita na tela de pagamento. */
export const MAX_PARCELAS = 18;
export const ehCredito = (forma) => forma === 'Cartão de crédito';
export const ehCartao = (forma) => ehCredito(forma) || forma === 'Cartão de débito';
export const TIPOS_OS = ['Retirada', 'Conserto local', 'Manutenção corretiva', 'Manutenção preventiva', 'Cortesia',
  'Orçamento', 'Garantia', 'Instrução de uso'];
export const SITUACAO = { aberta: 'Aberta', concluida: 'Concluída', reaberta: 'Reaberta' };
const UNIDADES = ['vez', 'km', 'hora'];
const TENSOES = ['', '127 V', '220 V', 'Bivolt'];
const CAMPOS_CLIENTE = ['Nome', 'CNPJ', 'WhatsApp', 'Telefone', 'CEP', 'Rua', 'Numero', 'Complemento',
  'Bairro', 'Cidade', 'UF', 'Pagamento', 'Observacoes'];
const CAMPOS_EQUIPAMENTO = ['ClienteID', 'Tipo', 'Marca', 'Modelo', 'NumeroSerie', 'Observacoes', 'Tensao',
  'FabricacaoAno', 'FabricacaoMes'];
/** Sem validade nenhuma: vai para o fim da lista de clientes (ordenada pelo vencimento mais próximo). */
export const SEM_VENCIMENTO = '9999-12-31';

// ---------- Ajudantes ----------

const dois = (n) => String(n).padStart(2, '0');

/** 'dd/mm/aaaa hh:mm' da hora do aparelho (o app é usado em São Paulo). */
export function agora(d = new Date()) {
  return formatarData(d) + ' ' + dois(d.getHours()) + ':' + dois(d.getMinutes());
}

export function texto(valor, limite = 500) {
  const s = valor === undefined || valor === null ? '' : String(valor).trim();
  if (s.length > limite) throw new Error('Texto longo demais (máximo ' + limite + ' caracteres).');
  return s;
}

/** Aceita 'aaaa-mm-dd' (campo de data do celular) ou 'dd/mm/aaaa'. Devolve Date ao meio-dia. */
export function lerDataEntrada(valor) {
  const s = String(valor || '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let ano; let mes; let dia;
  if (m) { ano = +m[1]; mes = +m[2]; dia = +m[3]; } else {
    m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) throw new Error('Data inválida.');
    dia = +m[1]; mes = +m[2]; ano = +m[3];
  }
  const d = new Date(ano, mes - 1, dia, 12);
  if (d.getMonth() !== mes - 1 || d.getDate() !== dia || ano < 2000 || ano > 2100) throw new Error('Data inválida.');
  return d;
}

/** Último dia do mês (mês da data + meses). Ex.: 15/03/2026 + 12 → 31/03/2027. */
export function ultimoDiaDoMes(data, meses) {
  return new Date(data.getFullYear(), data.getMonth() + meses + 1, 0, 12);
}

/** Mesmo dia N meses depois; se o mês não tem esse dia, o último dia do mês. */
export function somarMeses(data, meses) {
  const ultimo = new Date(data.getFullYear(), data.getMonth() + meses + 1, 0, 12).getDate();
  return new Date(data.getFullYear(), data.getMonth() + meses, Math.min(data.getDate(), ultimo), 12);
}

/** Aceita número ou texto "1.234,56" / "150,00" / "150". Vazio = sem valor (''). */
export function lerValor(valor) {
  if (valor === undefined || valor === null || valor === '') return '';
  let n = valor;
  if (typeof valor !== 'number') {
    const s = String(valor).replace(/[R$\s]/g, '');
    n = Number(s.indexOf(',') >= 0 ? s.replace(/\./g, '').replace(',', '.') : s);
  }
  if (!Number.isFinite(n) || n < 0 || n > 1000000) throw new Error('Valor inválido.');
  return Math.round(n * 100) / 100;
}

export const centavos = (reais) => Math.round(numero(reais) * 100);

/** Garantia em meses: 0 (sem garantia) a 60. */
export function garantiaValida(valor) {
  const n = Number(valor);
  if (valor === '' || valor === null || valor === undefined || !Number.isInteger(n) || n < 0 || n > 60) {
    throw new Error('A garantia deve ser "Sem garantia" ou de 1 a 60 meses.');
  }
  return n;
}

export function mesesValidos(valor) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 0 || n > 60) throw new Error('Validade deve ser de 0 a 60 meses.');
  return n;
}

const vazioZero = (v) => (v === undefined || v === null || v === '' ? 0 : v);

/** Uma ou mais formas separadas por ';'. Devolve no mesmo formato, sem repetições. */
export function lerForma(valor) {
  const formas = [];
  listaSeparada(valor).map((f) => texto(f, 50)).forEach((forma) => {
    if (!FORMAS_PAGAMENTO.includes(forma)) throw new Error('Forma de pagamento desconhecida: ' + forma);
    if (!formas.includes(forma)) formas.push(forma);
  });
  return formas.join('; ');
}

/** Identificador curto para itens e procedimentos dentro da OS (estável entre edições). */
export function novoId(prefixo = '') {
  return prefixo + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

// ---------- Busca pelo começo das palavras ----------

/** Começos (a partir de 1 letra) de cada palavra normalizada, até 20 letras por palavra. */
export function prefixos(textoBusca, minimo = 1) {
  const saida = new Set();
  normalizar(textoBusca).split(/[^a-z0-9]+/).filter(Boolean).forEach((p) => {
    const palavra = p.slice(0, 20);
    for (let i = minimo; i <= palavra.length; i++) saida.add(palavra.slice(0, i));
  });
  return [...saida];
}

/** Termos digitados na busca (normalizados), o mais longo primeiro (é ele que vai ao servidor). */
export function termosBusca(digitado) {
  return normalizar(digitado).split(/[^a-z0-9]+/).filter(Boolean).map((t) => t.slice(0, 20))
    .sort((a, b) => b.length - a.length);
}

/** Todos os termos começam alguma das palavras? (o servidor filtra só pelo primeiro) */
export function casaBusca(lista, termos) {
  const conjunto = new Set(lista || []);
  return termos.every((t) => conjunto.has(t));
}

export function buscaCliente(c) {
  const cnpj = soDigitos(c.CNPJ);
  const extras = [];
  for (let i = 3; i <= cnpj.length; i++) extras.push(cnpj.slice(0, i));
  return [...new Set([...prefixos(c.Nome), ...extras])];
}

export function buscaOS(os) {
  return [...new Set([...prefixos(os.ClienteNome), ...prefixos(String(os.Numero))])];
}

// ---------- Clientes ----------

/** Confere o cliente enviado pela tela. Devolve só os campos permitidos. */
export function validarCliente(dados, novo) {
  if (!dados) throw new Error('Dados do cliente não enviados.');
  const campos = {};
  CAMPOS_CLIENTE.forEach((campo) => {
    if (dados[campo] !== undefined) campos[campo] = texto(dados[campo], campo.indexOf('Observ') === 0 ? 2000 : 500);
  });
  if (campos.Pagamento !== undefined) campos.Pagamento = lerForma(campos.Pagamento);
  if (campos.UF !== undefined) campos.UF = campos.UF.toUpperCase();
  if ((novo || campos.Nome !== undefined) && !campos.Nome) throw new Error('O nome do cliente é obrigatório.');
  return campos;
}

/** Vencimento mais próximo das validades do cliente ('aaaa-mm-dd'), para a ordem da lista. */
export function proximoVencimento(validades) {
  const datas = Object.values(validades || {}).map(lerData).filter(Boolean)
    .map((d) => d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate())).sort();
  return datas[0] || SEM_VENCIMENTO;
}

/** Quadradinhos da lista de clientes: quantas validades vencidas e vencendo. */
export function contarVencimentos(validades, diasAlerta, hoje) {
  let vencidas = 0;
  let vencendo = 0;
  Object.values(validades || {}).forEach((v) => {
    const s = statusEquipamento([{ item: { ValidaAte: v, Data: v }, os: { Numero: 0 } }], diasAlerta, hoje).codigo;
    if (s === 'vencida') vencidas += 1;
    if (s === 'vencendo') vencendo += 1;
  });
  return { vencidas, vencendo };
}

// ---------- Equipamentos ----------

/** Data de fabricação: ano (1950 até o ano que vem) e mês opcional; mês sem ano não vale. */
export function validarFabricacao(campos, hoje = new Date()) {
  const ano = campos.FabricacaoAno;
  const mes = campos.FabricacaoMes;
  if (ano !== undefined && ano !== '') {
    const n = Number(ano);
    if (!Number.isInteger(n) || n < 1950 || n > hoje.getFullYear() + 1) throw new Error('Ano de fabricação inválido.');
  }
  if (mes !== undefined && mes !== '') {
    const n = Number(mes);
    if (!Number.isInteger(n) || n < 1 || n > 12) throw new Error('Mês de fabricação inválido.');
    if (ano === undefined || ano === '') throw new Error('Informe o ano de fabricação junto com o mês.');
    campos.FabricacaoMes = dois(n);
  }
}

export function validarEquipamento(dados) {
  if (!dados) throw new Error('Dados do equipamento não enviados.');
  const campos = {};
  CAMPOS_EQUIPAMENTO.forEach((campo) => {
    if (dados[campo] !== undefined) campos[campo] = texto(dados[campo], campo.indexOf('Observ') === 0 ? 2000 : 500);
  });
  if (campos.Tensao !== undefined && !TENSOES.includes(campos.Tensao)) throw new Error('Tensão inválida.');
  validarFabricacao(campos);
  return campos;
}

/**
 * Serviços do equipamento guardados nele (mapa número da OS → { Data, ValidaAte, concluida, Numero, Origem }),
 * no formato das regras de status ({ item, os }), do mais recente para o mais antigo.
 */
export function servicosDoMapa(mapa, { soConcluidas = true } = {}) {
  return Object.values(mapa || {})
    .filter((s) => !soConcluidas || s.concluida)
    .map((s) => ({
      item: { Data: s.Data, ValidaAte: s.ValidaAte || '' },
      os: { Numero: String(s.Numero), Situacao: s.concluida ? SITUACAO.concluida : SITUACAO.aberta, Origem: s.Origem || 'App' },
    }))
    .sort(compararServicos);
}

/** Validade atual do equipamento ('dd/mm/aaaa' ou ''): a do serviço concluído mais recente que tem validade. */
export function validadeDoMapa(mapa) {
  const s = statusEquipamento(servicosDoMapa(mapa), 30);
  return s.renovacao ? s.renovacao.item.ValidaAte : '';
}

// ---------- Tipos, procedimentos e perfil ----------

export function validarTipo(dados, tiposExistentes) {
  if (!dados) throw new Error('Dados do tipo não enviados.');
  const nome = texto(dados.Nome, 60);
  if (!nome) throw new Error('O nome do tipo é obrigatório.');
  const gera = dados.GeraCertificado === true;
  const textoModelo = texto(dados.TextoModelo, 2000);
  if (gera && !textoModelo) throw new Error('Escreva o texto modelo do certificado.');
  const original = dados.NomeOriginal ? tiposExistentes.find((t) => t.Nome === dados.NomeOriginal) : null;
  if (dados.NomeOriginal && !original) throw new Error('Tipo não encontrado: ' + dados.NomeOriginal);
  const igual = tiposExistentes.find((t) => t !== original && t.Nome.toLowerCase() === nome.toLowerCase());
  if (igual) {
    throw new Error(igual.ExcluidoEm
      ? 'Já existe um tipo com esse nome na lixeira. Restaure-o pela lixeira dos tipos de equipamento.'
      : 'Já existe um tipo com esse nome.');
  }
  return { original, campos: { Nome: nome, GeraCertificado: gera, TextoModelo: textoModelo } };
}

/**
 * Procedimento do catálogo. Tipo vazio = geral; onde aparece (geral ou o tipo) não muda depois do cadastro.
 * Validade só vale para procedimentos de equipamento.
 */
export function validarProcedimento(dados, { tipos, procedimentos }) {
  if (!dados) throw new Error('Dados do procedimento não enviados.');
  const nome = texto(dados.Nome, 120);
  if (!nome) throw new Error('O nome do procedimento é obrigatório.');
  const registro = dados.ID ? procedimentos.find((p) => p.ID === dados.ID) : null;
  if (dados.ID && !registro) throw new Error('Procedimento não encontrado.');
  let tipo = texto(dados.Tipo, 120);
  if (registro) tipo = registro.Tipo;
  if (tipo && !tipos.some((t) => t.Nome === tipo)) throw new Error('Tipo de equipamento desconhecido: ' + tipo);
  const campos = {
    Nome: nome,
    Tipo: tipo,
    Unidade: UNIDADES.includes(dados.Unidade) ? dados.Unidade : 'vez',
    ValorPadrao: lerValor(dados.ValorPadrao),
    DescricaoPadrao: texto(dados.DescricaoPadrao, 500),
    ObservacoesPadrao: texto(dados.ObservacoesPadrao, 2000),
    GarantiaPadraoMeses: String(garantiaValida(vazioZero(dados.GarantiaPadraoMeses))),
    ValidadePadraoMeses: String(tipo ? mesesValidos(vazioZero(dados.ValidadePadraoMeses)) : 0),
  };
  const igual = procedimentos.find((p) => p.ID !== dados.ID && p.Nome.toLowerCase() === nome.toLowerCase() && (p.Tipo || '') === campos.Tipo);
  if (igual) {
    const naLixeira = igual.ExcluidoEm || String(igual.Ativo).toUpperCase() === 'FALSE';
    throw new Error(naLixeira
      ? 'Já existe um procedimento com esse nome na lixeira. Restaure-o pela lixeira do grupo.'
      : 'Já existe um procedimento com esse nome no mesmo lugar.');
  }
  return { registro, campos };
}

// ---------- Cadastrar o procedimento pela OS ----------

/** Campos do cadastro que a tela do procedimento da OS pode levar, na ordem da tela, com o rótulo de cada um. */
export const CAMPOS_CADASTRO = [
  ['Unidade', 'Cobrado por'], ['ValorPadrao', 'Valor padrão'], ['DescricaoPadrao', 'Descrição padrão'],
  ['ObservacoesPadrao', 'Observações padrão'], ['GarantiaPadraoMeses', 'Garantia padrão'], ['ValidadePadraoMeses', 'Validade padrão'],
];
/** Como fica um procedimento novo em Ajustes antes de preencher: é o que um campo desmarcado recebe. */
const PADRAO_CADASTRO = { Unidade: 'vez', ValorPadrao: '', DescricaoPadrao: '', ObservacoesPadrao: '', GarantiaPadraoMeses: 0, ValidadePadraoMeses: 0 };

function normalCampo(campo, v) {
  if (campo === 'Unidade') return UNIDADES.includes(v) ? v : 'vez';
  if (campo === 'ValorPadrao') return v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? '' : Math.round(Number(v) * 100) / 100;
  if (campo === 'GarantiaPadraoMeses' || campo === 'ValidadePadraoMeses') return Number(v) || 0;
  return String(v || '').trim();
}

/**
 * O que a caixa "para ser reutilizado" da tela do procedimento da OS oferece. O nome é comparado sem diferenciar
 * maiúsculas, só no mesmo lugar (lugar: tipo do equipamento; '' = gerais). novos: campos do cadastro como a tela
 * está agora. semValidade: a validade não conta (procedimento geral, ou travada por outro procedimento do
 * equipamento). tipoNaLixeira e excluido(p) dizem o que está na lixeira; tipoRotulo é o nome do tipo nos textos.
 * Devolve null quando não há nada a oferecer (nome vazio, ou procedimento cadastrado igual com o tipo fora da
 * lixeira). campos: [chave, rótulo] dos que mudam no cadastro (ou que fogem do padrão, num cadastro novo).
 */
export function ofertaCadastro({ nome, lugar, tipoNaLixeira, tipoRotulo, procedimentos, novos, semValidade, excluido }) {
  const n = String(nome || '').trim().toLowerCase();
  if (!n) return null;
  const existente = procedimentos.find((p) => (p.Tipo || '') === (lugar || '') && String(p.Nome || '').trim().toLowerCase() === n) || null;
  const base = existente || PADRAO_CADASTRO;
  const campos = CAMPOS_CADASTRO
    .filter(([k]) => !(semValidade && k === 'ValidadePadraoMeses'))
    .filter(([k]) => normalCampo(k, novos[k]) !== normalCampo(k, base[k]));
  const naLixeira = !!(existente && excluido(existente));
  const muda = campos.length > 0;
  let textoCaixa;
  if (!tipoNaLixeira) {
    if (!existente) textoCaixa = 'Cadastrar este procedimento para ser reutilizado';
    else if (naLixeira) textoCaixa = muda ? 'Restaurar este procedimento da lixeira e atualizar para ser reutilizado'
      : 'Restaurar este procedimento da lixeira para ser reutilizado';
    else if (muda) textoCaixa = 'Atualizar este procedimento para ser reutilizado';
    else return null;
  } else {
    const t = 'Restaurar o tipo ' + tipoRotulo;
    if (!existente) textoCaixa = t + ' da lixeira e cadastrar este procedimento para ser reutilizado';
    else if (naLixeira) textoCaixa = muda ? t + ' e restaurar este procedimento da lixeira e atualizar para ser reutilizado'
      : t + ' e este procedimento da lixeira para ser reutilizado';
    else textoCaixa = muda ? t + ' da lixeira e atualizar este procedimento para ser reutilizado' : t + ' da lixeira';
  }
  return {
    texto: textoCaixa, existente, campos, restaurarTipo: !!tipoNaLixeira, restaurarProc: naLixeira,
    // Muda quando o caso muda (outro procedimento, entrou ou saiu da lixeira, passou a ter ou não diferenças).
    chave: [existente ? existente.ID : 'novo', naLixeira, !!tipoNaLixeira, muda].join('|'),
  };
}

/**
 * Dados do cadastro a gravar (no formato de validarProcedimento): o procedimento como está (ou o padrão de um
 * novo) com os campos marcados (aplicar) trocados pelos da tela. O nome de um cadastrado não muda.
 */
export function montarCadastro(oferta, { nome, lugar, novos, aplicar }) {
  const usar = new Set(aplicar || []);
  const r = oferta.existente ? { ...oferta.existente } : { ...PADRAO_CADASTRO, Nome: nome, Tipo: lugar || '' };
  oferta.campos.forEach(([k]) => { if (usar.has(k)) r[k] = novos[k]; });
  return r;
}

const CAMPOS_PERFIL = ['nome', 'cnpj', 'responsavel', 'telefone', 'whatsapp', 'email', 'cep', 'rua', 'numero',
  'complemento', 'bairro', 'cidade', 'uf'];

export function validarPerfil(dados) {
  if (!dados) throw new Error('Dados do perfil não enviados.');
  const p = {};
  CAMPOS_PERFIL.forEach((k) => { p[k] = texto(dados[k], 300); });
  if (!p.nome) throw new Error('O nome da empresa é obrigatório.');
  if (!p.responsavel) throw new Error('O nome do responsável técnico é obrigatório.');
  if (!p.cnpj) throw new Error('O CNPJ é obrigatório.');
  p.cnpj = p.cnpj.replace(/^cnpj\s*/i, '');
  p.uf = p.uf.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
  return p;
}

// ---------- Ordens de serviço ----------

function valorDoItem(item, procs) {
  if (item.ValorCustomizado !== '' && item.ValorCustomizado !== null && item.ValorCustomizado !== undefined) {
    return numero(item.ValorCustomizado);
  }
  return procs.filter((p) => p.ItemID === item.ID).reduce((s, p) => s + numero(p.Quantidade) * numero(p.ValorUnitario), 0);
}

export function totalDaOS(desconto, itens, procs, acrescimo = 0) {
  const equip = itens.reduce((s, i) => s + valorDoItem(i, procs), 0);
  const gerais = procs.filter((p) => !p.ItemID).reduce((s, p) => s + numero(p.Quantidade) * numero(p.ValorUnitario), 0);
  return Math.max(0, Math.round((equip + gerais - numero(desconto) + numero(acrescimo)) * 100) / 100);
}

/** Troca [OS] (ou o antigo {{OS}}) pelo número. */
const trocarOS = (t, n) => String(t || '').replace(/\[OS\]|\{\{OS\}\}/g, String(n)).trim();

/**
 * Procedimento enviado pela tela. Garantia e validade são do procedimento, contadas da data do serviço: a do
 * equipamento ou, nos gerais, a expedição. Validade só em procedimento de equipamento.
 */
function lerProcedimento(p, catalogo, data, doItem) {
  const nome = texto(p.Nome, 120);
  if (!nome) throw new Error('Todo procedimento precisa de um nome.');
  const unidade = UNIDADES.includes(p.Unidade) ? p.Unidade : 'vez';
  const qtd = Number(String(p.Quantidade === undefined || p.Quantidade === '' ? 1 : p.Quantidade).replace(',', '.'));
  if (!Number.isFinite(qtd) || qtd <= 0 || qtd > 100000) throw new Error('Quantidade inválida em "' + nome + '".');
  const valor = lerValor(p.ValorUnitario);
  const catId = texto(p.ProcedimentoID, 40);
  if (catId && !catalogo.has(catId)) throw new Error('Procedimento do catálogo não encontrado: ' + nome);
  const garantia = garantiaValida(vazioZero(p.GarantiaMeses));
  const validade = doItem ? mesesValidos(vazioZero(p.ValidadeMeses)) : 0;
  return {
    ProcedimentoID: catId,
    Nome: nome,
    Descricao: texto(p.Descricao, 500),
    Observacoes: texto(p.Observacoes, 2000),
    Quantidade: Math.round(qtd * 100) / 100,
    Unidade: unidade,
    ValorUnitario: valor === '' ? 0 : valor,
    GarantiaMeses: String(garantia),
    GarantiaAte: garantia > 0 ? formatarData(somarMeses(data, garantia)) : '',
    ValidadeMeses: String(validade),
  };
}

/**
 * Confere e normaliza a OS enviada pela tela (o mesmo que validarOS do backend antigo).
 * ctx: { cliente, equipamentos: Map(id → equipamento), procedimentos: [...], tipos: [...] }.
 * itensAntigos: itens que a OS já tinha (o ID de um equipamento que continua na OS não muda).
 * acrescimo: o que a OS já tem (só muda na tela de pagamento).
 */
export function validarOS(dados, numeroOS, ctx, itensAntigos = [], acrescimo = 0) {
  if (!dados) throw new Error('Dados da OS não enviados.');
  const { cliente } = ctx;
  if (!cliente || cliente.ID !== dados.ClienteID) throw new Error('Cliente não encontrado.');
  if (cliente.ExcluidoEm) throw new Error('Este cliente está excluído.');
  const tipos = (dados.Tipos || []).map(String);
  tipos.forEach((t) => { if (!TIPOS_OS.includes(t)) throw new Error('Tipo de OS desconhecido: ' + t); });
  if (!tipos.length) throw new Error('Escolha pelo menos um tipo de OS.');
  const expedicao = lerDataEntrada(dados.DataExpedicao);
  const desconto = lerValor(dados.Desconto);
  const catalogo = new Map((ctx.procedimentos || []).map((p) => [p.ID, p]));
  const gera = (nomeTipo) => {
    const t = (ctx.tipos || []).find((x) => x.Nome.toLowerCase() === String(nomeTipo || '').toLowerCase());
    return !!(t && t.GeraCertificado);
  };
  const antigos = new Set(itensAntigos.map((i) => i.ID));
  const vistos = new Set();
  const procs = [];
  const itens = (dados.itens || []).map((it, n) => {
    const e = ctx.equipamentos.get(it.EquipamentoID);
    if (!e) throw new Error('Equipamento não encontrado: ' + it.EquipamentoID);
    if (e.ClienteID !== cliente.ID) throw new Error('O equipamento ' + e.ID + ' não é deste cliente.');
    if (vistos.has(e.ID)) throw new Error('O mesmo equipamento está duas vezes na OS.');
    vistos.add(e.ID);
    const data = lerDataEntrada(it.Data);
    const lidos = (it.procedimentos || []).map((p) => lerProcedimento(p, catalogo, data, true));
    const maior = (campo) => lidos.reduce((m, p) => Math.max(m, Number(p[campo]) || 0), 0);
    const comValidade = lidos.find((p) => (Number(p.ValidadeMeses) || 0) > 0);
    const meses = comValidade ? Number(comValidade.ValidadeMeses) : 0;
    const renova = meses > 0;
    const comCert = renova && gera(e.Tipo);
    const garantia = maior('GarantiaMeses');
    const textoCert = comCert ? trocarOS(texto(it.Texto, 2000), numeroOS) : '';
    if (comCert && !textoCert) throw new Error('Escreva o texto do certificado do equipamento ' + e.Tipo + '.');
    const id = it.ID && antigos.has(it.ID) ? it.ID : novoId('i');
    lidos.forEach((p) => procs.push({ ...p, ItemID: id }));
    return {
      ID: id,
      EquipamentoID: e.ID,
      Data: formatarData(data),
      RenovaValidade: renova ? 'TRUE' : 'FALSE',
      ValidadeMeses: String(meses),
      ValidaAte: meses > 0 ? formatarData(ultimoDiaDoMes(data, meses)) : '',
      GarantiaMeses: String(garantia),
      GarantiaAte: garantia > 0 ? formatarData(somarMeses(data, garantia)) : '',
      DefeitoRelatado: texto(it.DefeitoRelatado, 1000),
      Observacao: texto(it.Observacao, 2000),
      Assinado: comCert && it.Assinado === true ? 'TRUE' : 'FALSE',
      Texto: textoCert,
      ValorCustomizado: lerValor(it.ValorCustomizado),
      Ordem: String(n + 1),
    };
  });
  (dados.gerais || []).forEach((p) => procs.push({ ...lerProcedimento(p, catalogo, expedicao, false), ItemID: '' }));
  if (!itens.length && !procs.some((p) => !p.ItemID)) throw new Error('A OS precisa de pelo menos um equipamento ou um procedimento geral.');
  procs.forEach((p, n) => { p.ID = novoId('p'); p.Ordem = String(n + 1); });
  const campos = {
    ClienteID: cliente.ID,
    Tipos: tipos.join('; '),
    DataExpedicao: formatarData(expedicao),
    Desconto: desconto === '' ? 0 : desconto,
    FormaPagamento: lerForma(dados.FormaPagamento),
    Paga: dados.Paga === true ? 'TRUE' : 'FALSE',
    QuemAcompanhou: texto(dados.QuemAcompanhou, 200),
    Observacoes: texto(dados.Observacoes, 2000),
  };
  return { campos, itens, procedimentos: procs, total: totalDaOS(campos.Desconto, itens, procs, acrescimo) };
}

// ---------- Pagamentos ----------

/**
 * Confere um pagamento enviado pela tela e devolve como ele fica na OS:
 *   { ID, Valor, Data: 'dd/mm/aaaa', Formas: 'Pix; Dinheiro', Cartao }
 * Valor é o que abate da OS. Cartao (só com cartão entre as formas):
 *   { Parcelas, Juros: 'cliente' | 'eu', Recebido, Recebimento: 'avista' | 'mensal', PrimeiraParcela }
 * Recebido: o que caiu na conta, quando os juros ou a taxa foram do técnico (senão, igual ao Valor).
 */
export function lerPagamento(p) {
  const valor = lerValor(p.Valor);
  if (!valor) throw new Error('Informe o valor do pagamento.');
  const marcadas = listaSeparada(lerForma(p.Formas));
  const formas = FORMAS_PAGAMENTO.filter((f) => marcadas.includes(f));
  const data = lerDataEscolhida(p.Data, 'Data do pagamento');
  let cartao = null;
  if (formas.some(ehCartao)) {
    const c = p.Cartao || {};
    const parcelas = formas.some(ehCredito) ? Number(c.Parcelas || 1) : 1;
    if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > MAX_PARCELAS) throw new Error('Número de parcelas inválido.');
    if (parcelas > 1 && formas.length > 1) throw new Error('O cartão parcelado deve ser registrado separadamente.');
    if (c.Juros !== 'cliente' && c.Juros !== 'eu') throw new Error('Informe quem pagou os juros ou a taxa.');
    const recebido = c.Juros === 'eu' ? lerValor(c.Recebido) : valor;
    if (!recebido) throw new Error('Informe o valor recebido.');
    if (recebido > valor) throw new Error('O valor recebido não pode ser maior que o valor do pagamento.');
    if (parcelas > 1 && c.Recebimento !== 'avista' && c.Recebimento !== 'mensal') throw new Error('Informe como você vai receber.');
    const mensal = parcelas > 1 && c.Recebimento === 'mensal';
    cartao = {
      Parcelas: parcelas, Juros: c.Juros, Recebido: recebido, Recebimento: mensal ? 'mensal' : 'avista',
      PrimeiraParcela: !mensal ? '' : c.PrimeiraParcela ? lerDataEscolhida(c.PrimeiraParcela, 'Data da primeira parcela')
        : formatarData(somarMeses(lerData(data), 1)),
    };
  }
  return { ID: p.ID || novoId('g'), Valor: valor, Data: data, Formas: formas.join('; '), Cartao: cartao };
}

/** Pagamentos em ordem de data (no mesmo dia, na ordem em que foram registrados). */
export const ordenarPagamentos = (lista) => lista.slice()
  .sort((a, b) => ((lerData(a.Data) || 0) - (lerData(b.Data) || 0)));

/**
 * O que entrou de fato com um pagamento, e quando: [{ data, valor (centavos) }]. O cartão que cai mês a mês vira uma
 * entrada por parcela; os centavos que sobram da divisão vão na primeira. semData: data de quem não tem (OS antiga).
 */
export function recebimentosDoPagamento(p, semData = null) {
  const c = p.Cartao;
  const total = centavos(c ? c.Recebido : p.Valor);
  const inicio = c && c.Recebimento === 'mensal' ? lerData(c.PrimeiraParcela) : null;
  if (!inicio) return [{ data: lerData(p.Data) || semData, valor: total }];
  const parcela = Math.floor(total / c.Parcelas);
  return Array.from({ length: c.Parcelas }, (_, i) => ({
    data: somarMeses(inicio, i), valor: parcela + (i ? 0 : total - parcela * c.Parcelas),
  }));
}

/** Linhas de um pagamento na tela da OS: data e formas; no cartão, as parcelas que caem por mês e os juros do técnico. */
export function linhasPagamento(p) {
  const c = p.Cartao;
  const formas = listaSeparada(p.Formas).join(', ') + (c && c.Parcelas > 1 ? ' em ' + c.Parcelas + 'x' : '');
  const linhas = [[p.Data, formas].filter(Boolean).join(' · ')].filter(Boolean);
  if (!c) return linhas;
  if (c.Recebimento === 'mensal') {
    const r = recebimentosDoPagamento(p);
    const ultima = r[r.length - 1];
    linhas.push(formatarReais(ultima.valor / 100) + ' por mês até ' + formatarData(ultima.data));
  }
  const juros = centavos(p.Valor) - centavos(c.Recebido);
  if (juros > 0) linhas.push((c.Parcelas > 1 ? 'Juros pagos' : 'Taxa paga') + ' por você: ' + formatarReais(juros / 100));
  return linhas;
}

/** Campos da OS que resumem os pagamentos (existiam antes da lista e continuam valendo): se está paga, a data e as formas. */
export function camposPagamento(os) {
  if (!Array.isArray(os.Pagamentos)) return {};
  const lista = os.Pagamentos;
  const paga = pagamentoOS(os) === 'paga';
  const usadas = lista.flatMap((p) => listaSeparada(p.Formas));
  const campos = { Paga: paga ? 'TRUE' : 'FALSE', DataPagamento: paga && lista.length ? lista[lista.length - 1].Data : '' };
  if (usadas.length) campos.FormaPagamento = FORMAS_PAGAMENTO.filter((f) => usadas.includes(f)).join('; ');
  return campos;
}

/** 'aaaa-mm' do mês da data ('' sem data). */
const chaveMes = (d) => (d ? d.getFullYear() + '-' + dois(d.getMonth() + 1) : '');

/**
 * Em que mês a OS entra em cada gráfico das Estatísticas:
 *   serv  (serviços): a concluída no mês da conclusão; a aberta ou reaberta no mês da expedição;
 *   valores: o que entrou, em cada mês em que entrou (pagoMes); o que falta receber, no mês da expedição (naoPagoMes);
 *            a sem cobrança fica de fora. Lista de { ano, mes, campo, total (centavos) }.
 * Sem data de conclusão ou de pagamento registrada, vale a data de expedição.
 * conc: data da conclusão (só a OS concluída); pg: situação do pagamento.
 */
export function datasDaOS(os) {
  const exp = lerData(os.DataExpedicao);
  const conc = os.Situacao === SITUACAO.concluida ? lerData(os.ConcluidaEm) || exp : null;
  const pg = pagamentoOS(os);
  const valores = [];
  const somar = (data, campo, total) => {
    if (!data || !total) return;
    const ano = data.getFullYear();
    const mes = data.getMonth() + 1;
    const ja = valores.find((v) => v.ano === ano && v.mes === mes && v.campo === campo);
    if (ja) ja.total += total; else valores.push({ ano, mes, campo, total });
  };
  if (pg !== 'semcobranca') {
    pagamentosDaOS(os).forEach((p) => recebimentosDoPagamento(p, exp).forEach((r) => somar(r.data, 'pagoMes', r.valor)));
    somar(exp, 'naoPagoMes', centavos(faltaReceber(os)));
  }
  return { exp, conc, serv: conc || exp, valores, pg };
}

/** Quanto a OS soma num mês do gráfico de valores, em reais. campo: 'pagoMes' ou 'naoPagoMes'. */
export const valorNoMes = (os, ano, mes, campo) => datasDaOS(os).valores
  .filter((v) => v.ano === ano && v.mes === mes && v.campo === campo).reduce((s, v) => s + v.total, 0) / 100;

/**
 * Data escolhida na folha de concluir ou de pagar ('aaaa-mm-dd' do campo de data) → 'dd/mm/aaaa'.
 * Vazia: hoje. Inválida: erro.
 */
export function lerDataEscolhida(valor, rotulo, hoje = new Date()) {
  if (valor === undefined || valor === null || valor === '') return formatarData(hoje);
  const d = lerDataIso(valor);
  if (!d) throw new Error(rotulo + ' inválida.');
  return formatarData(d);
}

/** Campos derivados da OS para as consultas: situação do pagamento, tipos, ano e mês, busca e equipamentos. */
export function derivadosOS(os) {
  const d = lerData(os.DataExpedicao);
  const datas = datasDaOS(os);
  const meses = [...new Set(datas.valores.map((v) => v.ano + '-' + dois(v.mes)))];
  return {
    mesServ: chaveMes(datas.serv),
    // Meses do gráfico de valores em que a OS entra. mesValor: o único mês das OS gravadas antes da versão 128.
    mesesValor: meses,
    mesValor: meses[0] || '',
    pg: pagamentoOS(os),
    tipos: tiposDaOS(os),
    ano: d ? d.getFullYear() : 0,
    mes: d ? d.getMonth() + 1 : 0,
    busca: buscaOS(os),
    equipamentoIds: (os.itens || []).map((i) => i.EquipamentoID),
    excluido: !!os.ExcluidoEm,
  };
}

/** Entrada do equipamento no mapa de serviços dele (null: a OS não conta mais para ele). */
export function servicoDoEquipamento(os, equipamentoId) {
  if (os.ExcluidoEm) return null;
  const item = (os.itens || []).find((i) => i.EquipamentoID === equipamentoId);
  if (!item) return null;
  return { Data: item.Data, ValidaAte: item.ValidaAte || '', concluida: os.Situacao === SITUACAO.concluida, Numero: os.numero, Origem: os.Origem || 'App' };
}

// ---------- Estatísticas ----------

/**
 * Campo do gráfico de serviços em estatisticas/{ano}: a cor é a da situação (concluída azul, aberta laranja) e a
 * sem cobrança fica listrada na mesma cor. Até a versão 108 a sem cobrança ia toda para semCobrancaMes (cinza).
 */
export const CAMPO_SERIE = {
  concluida: { comCobranca: 'concluidasMes', semCobranca: 'concluidasSemCobMes' },
  aberta: { comCobranca: 'abertasMes', semCobranca: 'abertasSemCobMes' },
};

/**
 * O que a OS soma nas estatísticas (null: não soma). tiposEquip: tipo de cada equipamento da OS (Map id → tipo).
 *   servico:    só a concluída, no ano da conclusão: números do topo (e porCliente, porTipoOS, porProc, porEquip);
 *   serie:      a coluna do gráfico de serviços ("Por mês"), pela situação e se tem cobrança (CAMPO_SERIE);
 *   quantidade: as listas do quadro "Quantidade de OS" (qtdOS, qtdCliente, qtdTipoOS, qtdEquip): toda OS, de
 *               qualquer tipo, situação ou pagamento, no ano do mesmo mês do "Por mês" (conclusão; a não concluída,
 *               expedição). Conta 1 para o cliente, 1 em cada tipo de OS e 1 em cada tipo de equipamento que tiver
 *               (2 compressores na mesma OS = 1 em COMPRESSOR);
 *   Os dois levam também o mês (versão 119), para o filtro de meses da tela;
 *   valores:    as colunas do gráfico de valores (pagoMes e naoPagoMes, em centavos), menos a sem cobrança. Até a versão
 *               127 era uma só, em "valor".
 */
export function contabilOS(os, tiposEquip) {
  if (os.ExcluidoEm) return null;
  const { conc, serv, valores, pg } = datasDaOS(os);
  if (!serv) return null;
  const tipos = tiposDaOS(os);
  const equips = (os.itens || []).map((i) => tiposEquip.get(i.EquipamentoID) || 'Outro');
  const total = centavos(os.Total);
  const am = (d) => ({ ano: d.getFullYear(), mes: d.getMonth() + 1 });
  return {
    clienteId: os.ClienteID,
    clienteNome: os.ClienteNome || '',
    servico: conc ? {
      ...am(conc),
      total: semValor(tipos) ? 0 : total,
      tipos,
      procs: (os.procedimentos || []).map((p) => p.Nome),
      equips,
    } : null,
    serie: { ...am(serv), campo: CAMPO_SERIE[conc ? 'concluida' : 'aberta'][pg === 'semcobranca' ? 'semCobranca' : 'comCobranca'] },
    quantidade: { ...am(serv), tipos, equips: [...new Set(equips)] },
    valores,
  };
}

/** O que a OS somava até a versão 107 (só a concluída, tudo no ano da expedição) → formato de hoje. */
function contabilAtual(c) {
  if (!c || 'serie' in c) return c;
  return { clienteId: c.clienteId, clienteNome: c.clienteNome, servico: { ano: c.ano, total: c.total, tipos: c.tipos, procs: c.procs, equips: c.equips }, serie: null, valor: null };
}

/**
 * Somas por mês em estatisticas/{ano} (versão 119): cada mapa leva o mês na chave ("5" ou, nas listas, "5|chave").
 * Ficam ao lado dos campos do ano inteiro, que continuam iguais.
 */
export const CAMPO_POR_MES = {
  total: 'totalPorMes', faturado: 'faturadoPorMes', porCliente: 'porClientePorMes',
  qtdOS: 'qtdOSPorMes', qtdCliente: 'qtdClientePorMes', qtdTipoOS: 'qtdTipoOSPorMes', qtdEquip: 'qtdEquipPorMes',
};

/**
 * Diferença nas estatísticas entre o que a OS somava (antes) e o que passa a somar (depois):
 * { ano: { campo: n, mapa: { chave: n } } }, para gravar com increment.
 */
export function deltaEstatisticas(antes, depois) {
  const anos = {};
  const somar = (ano, caminho, chave, n) => {
    if (!n) return;
    const a = anos[ano] || (anos[ano] = {});
    if (chave === null) { a[caminho] = (a[caminho] || 0) + n; return; }
    const m = a[caminho] || (a[caminho] = {});
    m[chave] = (m[chave] || 0) + n;
  };
  // No ano e, se a OS guardou o mês (versão 119), também no mês. A OS de antes, sem mês, nunca entrou nas somas por mês.
  const somarComMes = (v, campo, chave, n) => {
    somar(v.ano, campo, chave, n);
    if (v.mes) somar(v.ano, CAMPO_POR_MES[campo], chave === null ? String(v.mes) : v.mes + '|' + chave, n);
  };
  const aplicar = (c, s) => {
    if (!c) return;
    const v = c.servico;
    if (v) {
      somarComMes(v, 'total', null, s);
      somarComMes(v, 'faturado', null, s * v.total);
      somarComMes(v, 'porCliente', c.clienteId, s);
      v.tipos.forEach((t) => somar(v.ano, 'porTipoOS', t, s));
      v.procs.forEach((p) => somar(v.ano, 'porProc', p, s));
      v.equips.forEach((t) => somar(v.ano, 'porEquip', t, s));
    }
    if (c.serie) somar(c.serie.ano, c.serie.campo, String(c.serie.mes), s);
    const q = c.quantidade;
    if (q) {
      somarComMes(q, 'qtdOS', null, s);
      somarComMes(q, 'qtdCliente', c.clienteId, s);
      q.tipos.forEach((t) => somarComMes(q, 'qtdTipoOS', t, s));
      q.equips.forEach((t) => somarComMes(q, 'qtdEquip', t, s));
    }
    (c.valores || (c.valor ? [c.valor] : [])).forEach((x) => somar(x.ano, x.campo, String(x.mes), s * x.total));
  };
  depois = contabilAtual(depois);
  aplicar(contabilAtual(antes), -1);
  aplicar(depois, 1);
  // Tira o que se anulou (ex.: reverter e somar de novo a mesma OS).
  Object.keys(anos).forEach((ano) => {
    const a = anos[ano];
    Object.keys(a).forEach((k) => {
      if (typeof a[k] === 'object') {
        Object.keys(a[k]).forEach((c) => { if (!a[k][c]) delete a[k][c]; });
        if (!Object.keys(a[k]).length) delete a[k];
      } else if (!a[k]) delete a[k];
    });
    if (!Object.keys(a).length) delete anos[ano];
  });
  // Nome do cliente nos anos em que ele entra numa conta (topo e "Quantidade de OS").
  if (depois) {
    new Set([depois.servico && depois.servico.ano, depois.quantidade && depois.quantidade.ano].filter(Boolean)).forEach((ano) => {
      const a = anos[ano] || (anos[ano] = {});
      a.nomes = { [depois.clienteId]: depois.clienteNome };
    });
  }
  return anos;
}

// ---------- Renomear um tipo de equipamento ----------

/** O que muda no cadastro do tipo com o nome novo: os nomes que ele já teve e, no Autoclave, a arte do certificado. */
export function camposTipoRenomeado(original, nome) {
  const antigos = [...new Set([...(original.NomesAntigos || []), original.Nome])].filter((n) => n !== nome);
  const campos = { NomesAntigos: antigos };
  const modelo = modeloDoTipo(original.Nome, original);
  if (modelo !== 'Genérico') campos.ModeloCertificado = modelo;
  return campos;
}

/** O que a OS soma (contabilizado) com o tipo de equipamento renomeado; null: a OS não tem o nome antigo. */
export function renomearNoContabilizado(contab, de, para) {
  if (!contab) return null;
  const partes = ['servico', 'quantidade'].filter((k) => contab[k] && (contab[k].equips || []).includes(de));
  // Formato de até a versão 107: a lista fica direto no contabilizado.
  const solto = (contab.equips || []).includes(de);
  if (!partes.length && !solto) return null;
  const trocar = (lista) => lista.map((t) => (t === de ? para : t));
  const novo = { ...contab };
  partes.forEach((k) => { novo[k] = { ...contab[k], equips: trocar(contab[k].equips) }; });
  if (solto) novo.equips = trocar(contab.equips);
  return novo;
}

/** Diferença (para gravar com increment) que passa as somas de um estatisticas/{ano} do nome antigo para o novo. */
export function deltaRenomearTipo(docDoAno, de, para) {
  const delta = {};
  ['porEquip', 'qtdEquip', CAMPO_POR_MES.qtdEquip].forEach((campo) => {
    Object.entries((docDoAno || {})[campo] || {}).forEach(([chave, n]) => {
      const mes = campo === CAMPO_POR_MES.qtdEquip ? chave.slice(0, chave.indexOf('|') + 1) : '';
      if (!n || chave !== mes + de) return;
      const m = delta[campo] || (delta[campo] = {});
      m[chave] = -n;
      m[mes + para] = n;
    });
  });
  return delta;
}

const MESES = 12;
/** Clientes mostrados em "Clientes mais atendidos". */
export const MAX_CLIENTES = 10;
/** Entradas com valor, da maior para a menor (empate: ordem alfabética); sem n, todas. */
const ranking = (mapa, n = Infinity) => Object.entries(mapa || {}).filter(([, v]) => v > 0)
  .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'pt-BR')).slice(0, n);

// Meses do filtro em número corrido (ano × 12 + mês de 0 a 11): somar 1 passa para o mês seguinte, mesmo em outro ano.
export const numeroDoMes = (ano, mes) => ano * MESES + mes - 1;
export const mesDoNumero = (n) => ({ ano: Math.floor(n / MESES), mes: (n % MESES) + 1 });

/** Documento estatisticas/{ano} → o formato que a tela usa, com o ano inteiro (ver lerPeriodo). */
export const lerEstatisticas = (doc) => lerPeriodo(() => doc, 0, MESES - 1);

/**
 * Estatísticas de um período (de e ate: meses em número corrido, os dois entram). docDoAno(ano): o documento
 * estatisticas/{ano}. Os campos …Mes são listas com um valor por mês do período, na ordem de meses.
 * hoje: o mês atual (número corrido). O recebido de meses depois dele são parcelas do cartão que ainda vão cair
 * (futurasMes); quando o mês chega, passam a pagoMes sozinhas.
 * O ano que entra inteiro usa as somas do ano; o que entra em parte, as somas por mês.
 */
export function lerPeriodo(docDoAno, de, ate, hoje = Infinity) {
  const meses = Array.from({ length: ate - de + 1 }, (_, i) => mesDoNumero(de + i));
  const anos = [...new Set(meses.map((m) => m.ano))];
  const docs = new Map(anos.map((a) => [a, docDoAno(a) || {}]));
  const porMes = (campo, conv = (x) => x) => meses.map(({ ano, mes }) => conv((docs.get(ano)[campo] || {})[String(mes)] || 0));
  const inteiro = new Set(anos.filter((a) => meses.filter((m) => m.ano === a).length === MESES));
  const noPeriodo = new Set(meses.map((m) => m.ano + '-' + m.mes));
  const soma = (campo) => anos.reduce((t, a) => {
    const d = docs.get(a);
    if (inteiro.has(a)) return t + (d[campo] || 0);
    return t + Object.entries(d[CAMPO_POR_MES[campo]] || {}).reduce((s, [m, n]) => s + (noPeriodo.has(a + '-' + m) ? n : 0), 0);
  }, 0);
  const juntar = (campo) => {
    const r = {};
    anos.forEach((a) => {
      const d = docs.get(a);
      if (inteiro.has(a)) { Object.entries(d[campo] || {}).forEach(([k, n]) => { r[k] = (r[k] || 0) + n; }); return; }
      Object.entries(d[CAMPO_POR_MES[campo]] || {}).forEach(([chave, n]) => {
        const corte = chave.indexOf('|');
        if (!noPeriodo.has(a + '-' + chave.slice(0, corte))) return;
        const k = chave.slice(corte + 1);
        r[k] = (r[k] || 0) + n;
      });
    });
    return r;
  };
  const pagoMes = porMes('pagoMes', (c) => c / 100).map((v, i) => (de + i > hoje ? 0 : v));
  const nomes = Object.assign({}, ...anos.map((a) => docs.get(a).nomes || {}));
  return {
    meses,
    total: soma('total'),
    clientesAtendidos: Object.values(juntar('porCliente')).filter((n) => n > 0).length,
    faturado: soma('faturado') / 100,
    // Número do topo: tudo o que o gráfico de valores mostra como recebido, de OS concluída ou não, paga toda ou em parte.
    recebido: centavos(pagoMes.reduce((t, v) => t + v, 0)) / 100,
    concluidasMes: porMes('concluidasMes'),
    abertasMes: porMes('abertasMes'),
    concluidasSemCobMes: porMes('concluidasSemCobMes'),
    abertasSemCobMes: porMes('abertasSemCobMes'),
    pagoMes,
    futurasMes: porMes('pagoMes', (c) => c / 100).map((v, i) => (de + i > hoje ? v : 0)),
    naoPagoMes: porMes('naoPagoMes', (c) => c / 100),
    // Quadro "Quantidade de OS" (toda OS do período): os 10 clientes com mais OS; todos os tipos de OS e de equipamento.
    // porTipoOS, porEquip e porProc (só as concluídas) continuam somados no ano, mas a tela não os mostra.
    qtdOS: soma('qtdOS'),
    clientes: ranking(juntar('qtdCliente'), MAX_CLIENTES).map(([id, n]) => ({ id, nome: nomes[id] || 'Cliente', n })),
    porTipoOS: ranking(juntar('qtdTipoOS')),
    equipamentos: ranking(juntar('qtdEquip')),
  };
}

/**
 * Texto da janela do mês no gráfico de serviços (i: posição do mês em est.meses), contando como as colunas:
 * "5 concluídos (1 sem cobrança), 2 abertos".
 */
export function resumoServicosMes(est, i) {
  const parte = (com, sem, um, varios) => {
    const n = com[i] + sem[i];
    return n + ' ' + (n === 1 ? um : varios) + (sem[i] ? ` (${sem[i]} sem cobrança)` : '');
  };
  return parte(est.concluidasMes, est.concluidasSemCobMes, 'concluído', 'concluídos') + ', '
    + parte(est.abertasMes, est.abertasSemCobMes, 'aberto', 'abertos');
}
