/**
 * Regras puras do app (sem tela e sem rede): datas, status de validade, valores da OS, textos e contas.
 * Ficam separadas para poderem ser testadas no Node (testes/regras.test.mjs).
 */

// ---------- Texto ----------

/** Minúsculas e sem acento, para buscas. */
export function normalizar(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export function soDigitos(s) {
  return String(s || '').replace(/\D/g, '');
}

/**
 * Tecla do teclado de números do app com o cursor (ou uma seleção) em qualquer lugar do campo.
 * texto: valor do campo; ini/fim: seleção; tecla: '0'–'9', '00' ou 'apagar'.
 * Devolve os dígitos novos (sem máscara) e quantos dígitos ficam depois do cursor.
 * Com seleção, a tecla troca os dígitos selecionados e "apagar" apaga só eles.
 */
export function teclarDigitos(texto, ini, fim, tecla) {
  const t = String(texto || '');
  let antes = soDigitos(t.slice(0, ini));
  const depois = soDigitos(t.slice(fim));
  if (tecla === 'apagar') { if (ini === fim) antes = antes.slice(0, -1); } else antes += tecla;
  return { digitos: antes + depois, depois: depois.length };
}

/** Posição do cursor no texto com máscara que deixa `depois` dígitos à direita (logo após o dígito anterior). */
export function posicaoCursor(texto, depois) {
  const t = String(texto || '');
  const antes = soDigitos(t).length - depois;
  if (depois <= 0) return t.length;
  if (antes <= 0) return Math.max(0, t.search(/\d/));
  let n = 0;
  for (let i = 0; i < t.length; i += 1) if (/\d/.test(t[i]) && (n += 1) === antes) return i + 1;
  return t.length;
}

export function listaSeparada(texto) {
  return String(texto || '').split(';').map((s) => s.trim()).filter(Boolean);
}

/** Primeira letra maiúscula (só para exibir; o dado gravado não muda). */
export function capitalizar(s) {
  const t = String(s || '').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

// ---------- Datas ----------

/** 'dd/mm/aaaa' (ou 'dd/mm/aaaa hh:mm') → Date ao meio-dia; inválida → null. */
export function lerData(s) {
  const m = String(s || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (!m) return null;
  const d = new Date(+m[3], +m[2] - 1, +m[1], 12);
  return d.getMonth() === +m[2] - 1 ? d : null;
}

/** 'aaaa-mm-dd' (campo de data do celular) → Date ao meio-dia; inválida → null. */
export function lerDataIso(s) {
  const m = String(s || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], 12);
  return d.getMonth() === +m[2] - 1 ? d : null;
}

const dois = (n) => String(n).padStart(2, '0');

export function formatarData(d) {
  return dois(d.getDate()) + '/' + dois(d.getMonth() + 1) + '/' + d.getFullYear();
}

export function formatarMesAno(d) {
  return dois(d.getMonth() + 1) + '/' + d.getFullYear();
}

export function dataIso(d) {
  return d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate());
}

/** Hoje ao meio-dia (evita problemas de fuso e horário de verão nas contas de dias). */
export function hojeMeioDia(agora = new Date()) {
  return new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), 12);
}

/** Dias inteiros de a até b (b - a). */
export function diasEntre(a, b) {
  return Math.round((b - a) / 86400000);
}

/** Mês da data + N meses, como MM/AAAA (regra da validade). */
export function validadeMesAno(data, meses) {
  return formatarMesAno(new Date(data.getFullYear(), data.getMonth() + meses, 1, 12));
}

// ---------- Registros ----------

export const ehImportada = (r) => r.Origem === 'Importado';
export const ativo = (r) => !r.ExcluidoEm;

/** Data do serviço como aparece no app: os importados só têm mês e ano. */
export function dataServico(item, os) {
  const d = lerData(item.Data);
  if (!d) return item.Data || '';
  return os && ehImportada(os) ? formatarMesAno(d) : formatarData(d);
}

/** Validade final como MM/AAAA ('' se não tem validade). */
export function validaAteMesAno(item) {
  const d = lerData(item.ValidaAte);
  return d ? formatarMesAno(d) : '';
}

// ---------- Status de validade ----------

/**
 * Status do equipamento pelos serviços dele (equipamentos de OS concluídas e não excluídas), do mais
 * recente para o mais antigo. A validade vem do serviço mais recente que renovou a validade.
 * codigo: 'vencida' | 'vencendo' | 'navalidade' | 'semvalidade' | 'semservico'
 */
export function statusEquipamento(servicos, diasAlerta, hoje = hojeMeioDia()) {
  const ultimo = servicos[0];
  if (!ultimo) return { codigo: 'semservico', ultima: null };
  const comValidade = servicos.find((s) => lerData(s.item.ValidaAte));
  if (!comValidade) return { codigo: 'semvalidade', ultima: ultimo };
  const fim = lerData(comValidade.item.ValidaAte);
  const dias = diasEntre(hoje, fim);
  const base = { ultima: ultimo, renovacao: comValidade, dias, fim };
  if (dias < 0) return { codigo: 'vencida', ...base };
  if (dias <= diasAlerta) return { codigo: 'vencendo', ...base };
  return { codigo: 'navalidade', ...base };
}

/** Ordem na lista: vencidas, vencendo, na validade (pela data final), sem validade, sem serviço. */
export const ORDEM_STATUS = { vencida: 0, vencendo: 1, navalidade: 2, semvalidade: 3, semservico: 4 };

export function textoDias(dias) {
  if (dias === 0) return 'Vence hoje';
  if (dias === 1) return 'Vence amanhã';
  return 'Vence em ' + dias + ' dias';
}

/** Selo do status no cartão do equipamento: só quando pede atenção (vencida ou vencendo); nos outros, null (a linha de prazo já diz). */
export function seloStatus(s) {
  switch (s.codigo) {
    case 'vencida': return { texto: 'Vencida', classe: 'st-vencida' };
    case 'vencendo': return { texto: textoDias(s.dias), classe: 'st-vencendo' };
    default: return null;
  }
}

/** Serviços do mais recente para o mais antigo (data e, no empate, número da OS). */
export function compararServicos(a, b) {
  const da = lerData(a.item.Data), db = lerData(b.item.Data);
  const dif = (db ? db.getTime() : 0) - (da ? da.getTime() : 0);
  if (dif) return dif;
  return (parseInt(b.os.Numero, 10) || 0) - (parseInt(a.os.Numero, 10) || 0);
}

// ---------- Ordens de serviço ----------

/** Tipos de OS que não entram nos valores das estatísticas nem cobram. */
export const TIPOS_SEM_VALOR = ['Cortesia', 'Orçamento', 'Garantia'];
export const UNIDADES = [['vez', 'Vez'], ['km', 'Km'], ['hora', 'Hora']];

export function numero(v) {
  const n = numeroValor(v);
  return n === null ? 0 : n;
}

export const tiposDaOS = (os) => listaSeparada(os.Tipos);
export const semValor = (tipos) => tipos.some((t) => TIPOS_SEM_VALOR.includes(t));

export function valorProcedimento(p) {
  return Math.round(numero(p.Quantidade) * numero(p.ValorUnitario) * 100) / 100;
}

export const temCustomizado = (item) => item.ValorCustomizado !== '' && item.ValorCustomizado !== null && item.ValorCustomizado !== undefined;

/** Valor do equipamento na OS: o customizado, se houver, ou a soma dos procedimentos dele. */
export function valorItem(item, procsDoItem) {
  if (temCustomizado(item)) return numero(item.ValorCustomizado);
  return procsDoItem.reduce((s, p) => s + valorProcedimento(p), 0);
}

/** Totais de uma OS: itens = [{ item, procs }], gerais = procedimentos gerais. */
export function totaisOS(itens, gerais, desconto, acrescimo = 0) {
  const equipamentos = itens.reduce((s, x) => s + valorItem(x.item, x.procs), 0);
  const somaGerais = gerais.reduce((s, p) => s + valorProcedimento(p), 0);
  const d = numero(desconto);
  const a = numero(acrescimo);
  return { equipamentos, gerais: somaGerais, desconto: d, acrescimo: a, total: Math.max(0, arredondar(equipamentos + somaGerais - d + a)) };
}

const arredondar = (n) => Math.round(n * 100) / 100;

/** Valor da OS antes do desconto e do acréscimo. O total gravado manda (nas OS importadas, ele pode não ser a soma). */
export function subtotalOS(os) {
  const procs = os.procedimentos || [];
  const itens = (os.itens || []).map((item) => ({ item, procs: procs.filter((p) => p.ItemID === item.ID) }));
  const t = totaisOS(itens, procs.filter((p) => !p.ItemID), os.Desconto, os.Acrescimo);
  if (t.total === arredondar(numero(os.Total))) return arredondar(t.equipamentos + t.gerais);
  return arredondar(numero(os.Total) + t.desconto - t.acrescimo);
}

/**
 * Pagamentos da OS, do mais antigo ao mais novo: [{ ID, Valor, Data, Formas, Cartao }] (ver lerPagamento, modelo.js).
 * A OS paga antes da versão 128 não tem a lista: vale como um pagamento só, do total, na data que ela já tinha.
 */
export function pagamentosDaOS(os) {
  if (Array.isArray(os.Pagamentos)) return os.Pagamentos;
  const total = numero(os.Total);
  if (String(os.Paga).toUpperCase() !== 'TRUE' || total <= 0) return [];
  return [{ ID: 'unico', Valor: total, Data: os.DataPagamento || '', Formas: os.FormaPagamento || '', Cartao: null }];
}

export const totalPago = (os) => arredondar(pagamentosDaOS(os).reduce((s, p) => s + numero(p.Valor), 0));

/**
 * 'paga' | 'parte' (paga em parte) | 'pendente' | 'semcobranca' (sem valor a cobrar, ou cortesia/orçamento/garantia).
 */
export function pagamentoOS(os) {
  if (semValor(tiposDaOS(os))) return 'semcobranca';
  const total = numero(os.Total);
  const pago = totalPago(os);
  if (pago > 0) return pago >= total ? 'paga' : 'parte';
  return total > 0 ? 'pendente' : 'semcobranca';
}

/** Quanto falta receber da OS (0 na paga e na sem cobrança). */
export const faltaReceber = (os) => (pagamentoOS(os) === 'semcobranca' ? 0 : Math.max(0, arredondar(numero(os.Total) - totalPago(os))));

export const TEXTO_PAGAMENTO = { paga: 'Pago', parte: 'Pago em parte', pendente: 'Não pago', semcobranca: 'Sem cobrança' };

/** JSON com as chaves em ordem (o mesmo dado dá sempre o mesmo texto). */
function jsonOrdenado(v) {
  if (Array.isArray(v)) return '[' + v.map(jsonOrdenado).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + jsonOrdenado(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}

/**
 * Impressão (resumo de 53 bits, em base 36) de um dado: muda quando o dado muda. Usada para saber se um PDF
 * gerado ficou desatualizado (cyrb53).
 */
export function impressao(dado) {
  const texto = jsonOrdenado(dado);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** A OS conta para a validade e as estatísticas só enquanto está concluída: reaberta deixa de contar até concluir de novo. */
export const foiConcluida = (os) => os.Situacao === 'Concluída';

/** "30 km", "2 horas", "3 vezes"; uma vez fica vazio. */
export function textoQuantidade(p) {
  const n = numero(p.Quantidade) || 1;
  const q = String(n).replace('.', ',');
  if (p.Unidade === 'km') return q + ' km';
  if (p.Unidade === 'hora') return q + (n === 1 ? ' hora' : ' horas');
  return n === 1 ? '' : q + ' vezes';
}

export function textoUnidade(u) {
  return u === 'km' ? 'km' : u === 'hora' ? 'hora' : 'vez';
}

// ---------- Equipamentos ----------

/** NumeroSerie guarda o patrimônio como "pat. 123"; o resto é número de série. */
export function lerIdentificacao(numeroSerie) {
  const s = String(numeroSerie || '').trim();
  const m = s.match(/^pat(?:rim[oô]nio)?\.?\s*(.*)$/i);
  return m ? { tipo: 'patrimonio', valor: m[1] } : { tipo: 'ns', valor: s };
}

export function gravarIdentificacao(tipo, valor) {
  const v = String(valor || '').trim();
  if (!v) return '';
  return tipo === 'patrimonio' ? 'pat. ' + v : v;
}

export function textoIdentificacao(numeroSerie) {
  const id = lerIdentificacao(numeroSerie);
  if (!id.valor) return '';
  return (id.tipo === 'patrimonio' ? 'patrimônio ' : 'n/s ') + id.valor;
}

/** Tensão gravada ('127 V', '220 V', 'Bivolt' ou vazio) ↔ os dois botões marcáveis. */
export function lerTensao(t) {
  return { v127: t === '127 V' || t === 'Bivolt', v220: t === '220 V' || t === 'Bivolt' };
}

export function gravarTensao(v127, v220) {
  if (v127 && v220) return 'Bivolt';
  if (v127) return '127 V';
  if (v220) return '220 V';
  return '';
}

/** "03/2019", "2019" ou ''. */
export function textoFabricacao(e) {
  if (!e.FabricacaoAno) return '';
  return e.FabricacaoMes ? String(e.FabricacaoMes).padStart(2, '0') + '/' + e.FabricacaoAno : String(e.FabricacaoAno);
}

/**
 * Modelo de certificado do tipo: o tipo Autoclave tem o seu (espaço do teste químico); os outros usam o Genérico.
 * tipo: o cadastro do tipo. O Autoclave renomeado guarda ModeloCertificado e continua com a arte dele.
 */
export function modeloDoTipo(nome, tipo = null) {
  if (tipo && tipo.ModeloCertificado) return tipo.ModeloCertificado;
  return String(nome || '').trim().toLowerCase() === 'autoclave' ? 'Autoclave' : 'Genérico';
}

/** Tipo, marca e modelo numa linha só. Na lista de escolha da OS, o separador é ' · '. */
export function nomeEquipamento(e, separador = ' ') {
  return [e.Tipo, marcaModelo(e)].filter((s) => String(s || '').trim()).join(separador);
}

/** Marca e modelo juntos, sem o tipo ('' se o equipamento não tem nenhum dos dois). */
export function marcaModelo(e) {
  return [capitalizar(e.Marca), e.Modelo].filter((s) => String(s || '').trim()).join(' ');
}

/** Nome completo → { tipo, nome } sem o tipo. Se o nome não começa pelo tipo, fica inteiro em nome. */
export function separarTipo(nomeCompleto, tipo) {
  const n = String(nomeCompleto || '').trim();
  const t = String(tipo || '').trim();
  if (t && n === t) return { tipo: t, nome: '' };
  if (t && n.startsWith(t + ' ')) return { tipo: t, nome: n.slice(t.length).trim() };
  return { tipo: '', nome: n };
}

// ---------- Caixa alta ----------

/** Texto em caixa alta (português). Usado nos campos marcados com a classe "maiusc". */
export const maiusculas = (v) => String(v ?? '').toLocaleUpperCase('pt-BR');

// ---------- Texto do certificado ----------

export const CAMPOS_MODELO = ['tipo', 'marca', 'nº de série', 'modelo', 'OS'];

export const TEXTO_MODELO_PADRAO = 'Para certificar que o equipamento passou pelo processo de manutenção. '
  + 'Equipamento: [tipo] [marca], [nº de série], modelo [modelo]. OS [OS].';

/** Tira as sobras de campos vazios: "autoclave , , modelo ." → "autoclave". */
function limparTexto(t) {
  return t
    .replace(/\bmodelo\s*(?=[.,;]|$)/gi, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/,(\s*,)+/g, ',')
    .replace(/:\s*,/g, ':')
    .replace(/,\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Troca os campos do texto modelo do tipo pelos dados do equipamento. [OS] fica para o backend. */
export function preencherTextoModelo(modelo, e) {
  return trocarCampos(modelo || TEXTO_MODELO_PADRAO, e);
}

/** Etiquetas que o usuário pode pôr no texto do certificado. [OS] fica para o backend. */
export const ETIQUETAS_TEXTO = [
  { tag: '[tipo]', rot: 'Tipo' }, { tag: '[marca]', rot: 'Marca' }, { tag: '[modelo]', rot: 'Modelo' },
  { tag: '[nº de série]', rot: 'Nº de série' }, { tag: '[OS]', rot: 'Nº da OS' },
];

/** Troca [tipo], [marca], [nº de série] e [modelo] pelos dados do equipamento. */
export function trocarCampos(texto, e) {
  const valores = {
    tipo: String(e.Tipo || '').toLowerCase(),
    marca: String(e.Marca || '').trim(),
    'nº de série': textoIdentificacao(e.NumeroSerie),
    modelo: String(e.Modelo || '').trim(),
  };
  // Sem diferença entre maiúsculas e minúsculas: o texto do certificado é digitado em caixa alta ([TIPO]).
  const t = String(texto || '').replace(/\[(tipo|marca|nº de série|modelo)\]/gi, (_, k) => valores[k.toLowerCase()]);
  return limparTexto(t);
}

/**
 * O contrário de trocarCampos: os dados do equipamento que aparecem no texto voltam a ser etiquetas
 * ([TIPO], [MARCA], [MODELO], [Nº DE SÉRIE]). Os textos guardados já vêm preenchidos; assim, ao customizar,
 * todos os campos aparecem como etiquetas, e não só a [OS].
 */
export function voltarCampos(texto, e) {
  if (!e) return String(texto || '');
  const valores = [
    ['nº de série', textoIdentificacao(e.NumeroSerie)],
    ['tipo', String(e.Tipo || '').trim()],
    ['marca', String(e.Marca || '').trim()],
    ['modelo', String(e.Modelo || '').trim()],
  ].filter(([, v]) => v).sort((x, y) => y[1].length - x[1].length); // o mais longo primeiro
  let t = String(texto || '');
  valores.forEach(([k, v]) => {
    const literal = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    t = t.replace(new RegExp('(?<![\\p{L}\\p{N}[])' + literal + '(?![\\p{L}\\p{N}\\]])', 'giu'), '[' + k + ']');
  });
  return t;
}

/** Texto do último certificado com a OS no fim trocada por [OS] (o backend põe o número novo). */
export function textoRenovacao(anterior) {
  const t = String(anterior || '').trim();
  const re = /\bOS\s*\(?\s*\d[\d-]*\s*\)?\s*\.?\s*$/;
  return re.test(t) ? t.replace(re, 'OS [OS].') : (t + (/[.!]$/.test(t) ? ' ' : '. ') + 'OS [OS].').trim();
}

/** Troca, no texto, os nomes antigos do tipo (tipo renomeado) pelo nome de agora. Só palavras inteiras. */
export function atualizarNomeTipo(texto, tipo) {
  const antigos = (tipo && tipo.NomesAntigos) || [];
  if (!antigos.length) return String(texto || '');
  // O nome de agora entra na busca (o mais longo primeiro): "SELADORA" → "SELADORA A VÁCUO" não vira "… A VÁCUO A VÁCUO".
  const nomes = [tipo.Nome, ...antigos].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return String(texto || '').replace(new RegExp('(?<![\\p{L}\\p{N}])(?:' + nomes.join('|') + ')(?![\\p{L}\\p{N}])', 'giu'), () => tipo.Nome.toLowerCase());
}

/**
 * Texto sugerido para o certificado de uma nova manutenção.
 * Renovação: o texto do último certificado do equipamento (com o nome atual do tipo); primeiro certificado: o texto modelo do tipo.
 */
export function textoSugerido(e, historicoDoEquip, tipo) {
  const ultima = historicoDoEquip.find((m) => String(m.Texto || '').trim());
  if (ultima) return { texto: atualizarNomeTipo(textoRenovacao(ultima.Texto), tipo), origem: ultima };
  return { texto: preencherTextoModelo(tipo && tipo.TextoModelo, e), origem: null };
}

/** Mostra o texto como vai sair no PDF. */
export function textoComOS(texto, os) {
  return String(texto || '').replace(/\[OS\]|\{\{OS\}\}/gi, String(os));
}

// ---------- Garantia ----------

/** Mesmo dia N meses depois (31/01 + 1 → 28/02), como no backend. */
export function fimGarantia(data, meses) {
  const ultimo = new Date(data.getFullYear(), data.getMonth() + meses + 1, 0, 12).getDate();
  return new Date(data.getFullYear(), data.getMonth() + meses, Math.min(data.getDate(), ultimo), 12);
}

export function textoMeses(n) {
  return n + (Number(n) === 1 ? ' mês' : ' meses');
}

/** Opções prontas da garantia (0 = sem garantia). Uma delas, ou Customizado, sempre fica marcada. */
export const OPCOES_GARANTIA = [0, 1, 3, 6];

/** Garantia gravada ('0', '3', 3...) → número; vazio ou inválido → null. */
export function lerGarantia(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 60 ? n : null;
}

export function textoGarantia(n) {
  return Number(n) === 0 ? 'Sem garantia' : textoMeses(n);
}

/** Plural simples dos tipos de equipamento. */
export function pluralTipo(tipo, n) {
  const t = String(tipo || '').toLowerCase();
  if (n === 1) return t;
  if (/or$/.test(t)) return t + 'es';
  return t + 's';
}

/** "3 autoclaves, 2 compressores" ou "compressor e eletrocautério" (quando há um de cada). */
export function resumoTipos(equipamentos) {
  if (!equipamentos.length) return 'Nenhum equipamento';
  const contagem = new Map();
  equipamentos.forEach((e) => contagem.set(e.Tipo, (contagem.get(e.Tipo) || 0) + 1));
  const total = equipamentos.length + (equipamentos.length === 1 ? ' equipamento' : ' equipamentos');
  const tipos = [...contagem.entries()].sort((a, b) => b[1] - a[1]);
  let detalhe;
  if (tipos.every(([, n]) => n === 1)) {
    const nomes = tipos.map(([t]) => pluralTipo(t, 1));
    detalhe = nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : nomes[0];
  } else {
    detalhe = tipos.map(([t, n]) => n + ' ' + pluralTipo(t, n)).join(', ');
  }
  return total + ' · ' + detalhe;
}

// ---------- Valores ----------

export function formatarReais(n) {
  return 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Valor da manutenção (número ou texto) → número; vazio → null. */
export function numeroValor(v) {
  if (v === '' || v === null || v === undefined) return null;
  if (typeof v === 'number') return v;
  const s = String(v).replace(/[R$\s]/g, '');
  const n = Number(s.indexOf(',') >= 0 ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) ? n : null;
}

/** Máscara de reais digitada da direita para a esquerda: '123456' → '1.234,56'; sem dígitos → ''. */
export function mascaraReais(texto) {
  const dig = String(texto || '').replace(/\D/g, '').replace(/^0+/, '').slice(0, 11);
  if (!dig) return '';
  const n = dig.padStart(3, '0');
  return n.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + n.slice(-2);
}

/** Texto digitado no campo de valor é aceitável? (vazio também é) */
export function valorDigitadoValido(s) {
  const t = String(s || '').trim();
  if (!t) return true;
  return /^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(t);
}

/** Corta em tantas casas decimais, sempre para baixo (3,382 → 3,3). A folga cobre a imprecisão do computador (0,1 + 0,2). */
const paraBaixo = (v, casas) => Math.floor(v * 10 ** casas + 1e-6) / 10 ** casas;

/** Reais → R$ mil com uma casa decimal, arredondado para baixo: 3382 → '3,3'. */
export function milComVirgula(n) {
  return paraBaixo(n / 1000, 1).toFixed(1).replace('.', ',');
}

// ---------- Escala do gráfico de área (Estatísticas, mais de 12 meses) ----------
// O maior valor dividido por 4, arredondado para baixo, é o espaço entre as linhas (regra decidida com o usuário):
// - valores (R$ mil): para um número terminado em ,0 / ,25 / ,5 / ,75; se a conta der menos que 0,25, a mesma regra
//   uma casa decimal depois (de 0,025 em 0,025), e assim por diante;
// - quantidade de OS: para um número inteiro (com menos de 4 OS, uma linha por OS).

const FOLGA = 1e-9; // diferença de arredondamento do computador (0,1 + 0,2)
/** Quantas casas decimais o arredondamento desce (0: de 0,25 em 0,25). */
function casasEscala(max) {
  let k = 0;
  while (k < 4 && max / 4 < 0.25 / 10 ** k - FOLGA) k++;
  return k;
}
function passoEscala(max, inteiro) {
  if (inteiro) return Math.max(1, Math.floor(max / 4));
  const unidade = 0.25 / 10 ** casasEscala(max);
  return Math.floor(max / 4 / unidade + 1e-6) * unidade || max / 4;
}
/**
 * Linhas da escala, do zero para cima, sem a do maior valor: 0 e mais 3 em intervalos iguais. Enquanto o espaço
 * até o maior valor for maior ou igual a 2 intervalos, entra mais uma.
 */
export function marcasEscala(max, inteiro = false) {
  if (!(max > 0)) return [0];
  const passo = passoEscala(max, inteiro);
  const marcas = [0, passo, 2 * passo, 3 * passo];
  while (max - marcas[marcas.length - 1] >= 2 * passo - FOLGA) marcas.push(marcas.length * passo);
  return marcas.filter((v) => v < max - FOLGA);
}
export const numeroEscala = (v) => String(Number(v.toFixed(6))).replace('.', ',');
/** O maior valor, em R$ mil, arredondado para baixo: 1 casa decimal, e mais uma a cada casa que o arredondamento desce. */
export const maximoEscala = (v) => numeroEscala(paraBaixo(v, 1 + casasEscala(v)));

// ---------- Máscaras ----------

export function mascaraCnpj(s) {
  const d = soDigitos(s).slice(0, 14);
  return d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2');
}

export function mascaraTelefone(s) {
  const d = soDigitos(s).slice(0, 11);
  if (d.length <= 2) return d.length ? '(' + d : '';
  if (d.length <= 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
  if (d.length <= 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
  return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
}

export function mascaraCep(s) {
  const d = soDigitos(s).slice(0, 8);
  return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d;
}

/** Número para links do WhatsApp e do discador, com o código do Brasil. */
export function telefoneInternacional(s) {
  const d = soDigitos(s);
  if (!d) return '';
  return d.startsWith('55') && d.length >= 12 ? d : '55' + d;
}


// ---------- Cor da barra de notificações ----------

/**
 * Cor que a barra de notificações do Android deve ter: a cor base (o que fica no topo da tela) coberta,
 * na ordem, pelas camadas semitransparentes abertas por cima. camadas: [[corHex, opacidade], ...].
 * Devolve '#RRGGBB' (maiúsculas).
 */
export function corSobreposta(base, camadas = []) {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(String(hex).slice(i, i + 2), 16));
  let cor = rgb(base);
  for (const [hex, opacidade] of camadas) {
    const a = Math.max(0, Math.min(1, Number(opacidade) || 0));
    const c = rgb(hex);
    cor = cor.map((v, i) => v * (1 - a) + c[i] * a);
  }
  return '#' + cor.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
}
