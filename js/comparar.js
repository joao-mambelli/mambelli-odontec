/**
 * Modificações entre duas versões de um documento da OS (via ou certificados). Regras puras, sem tela.
 *
 * Uma versão é { entrada, imagens }: os dados impressos guardados na foto do compartilhamento (js/gerar-pdf.js).
 * Cada versão vira um "modelo" (grupos com campos e partes, já em texto) e os dois modelos são comparados:
 * - grupo: um lugar da OS (ordem de serviço, um equipamento, procedimentos gerais, valores, pagamento, cliente, empresa);
 * - campo: um dado do grupo, reconhecido pelo id;
 * - parte: algo que entra e sai da lista (procedimento, pagamento), reconhecido pelo conteúdo, porque a foto não
 *   guarda o código dele. Sem par na outra versão, é uma inclusão ou uma remoção.
 * Equipamentos e certificados ficam numa seção com esse nome. O que entra ou sai leva um cartão com os mesmos dados
 * que saem na via da OS.
 */
import {
  numero, formatarReais, listaSeparada, marcaModelo, separarTipo, textoIdentificacao, validaAteMesAno, valorItem, valorProcedimento,
  temCustomizado, totaisOS, pagamentoOS, faltaReceber, lerGarantia, textoMeses,
} from './regras.js';
import { contaProc, linhaInfo } from './pdf-os.js';

const texto = (v) => String(v ?? '').trim();
const marcado = (v) => String(v).toUpperCase() === 'TRUE';
const reais = (v) => formatarReais(numero(v));
/** Valor em reais, ou vazio quando não há valor (ou é zero). */
const reaisOuVazio = (v) => (numero(v) ? reais(v) : '');

/** vazio: o que aparece no lugar de um valor que não existe. longo: texto comprido ("Antes" e "Depois" em quadros). */
const campo = (id, rotulo, valor, vazio = 'Vazio', mais = {}) => ({ id, rotulo, valor: texto(valor), vazio, ...mais });
const longo = (id, rotulo, valor) => campo(id, rotulo, valor, '', { longo: true });

// ---------- Modelo de uma versão ----------

const SITUACAO = { pendente: 'A pagar', parte: 'Pago em parte', paga: 'Pago', semcobranca: 'Sem cobrança' };

/** "1 vez", "30 km", "2 horas". */
function quantidade(p) {
  const n = numero(p.Quantidade);
  const q = String(n).replace('.', ',');
  if (p.Unidade === 'km') return q + ' km';
  if (p.Unidade === 'hora') return q + (n === 1 ? ' hora' : ' horas');
  return q + (n === 1 ? ' vez' : ' vezes');
}

function garantia(p) {
  const g = lerGarantia(p.GarantiaMeses);
  if (!g) return '';
  return p.GarantiaAte ? 'Até ' + p.GarantiaAte : textoMeses(g);
}

/** "Rótulo: texto"; com mais de uma linha, o texto começa na linha de baixo. Vazio se não há texto. */
const rotulado = (rotulo, v) => (texto(v) ? rotulo + (texto(v).includes('\n') ? ':\n' : ': ') + texto(v) : '');

function parteProc(p) {
  const g = garantia(p);
  return {
    nome: texto(p.Nome) || 'Procedimento',
    campos: [
      campo('quantidade', 'Quantidade', quantidade(p)),
      campo('valor', 'Valor', reais(p.ValorUnitario)),
      longo('descricao', 'Descrição', p.Descricao),
      longo('observacoes', 'Observações', p.Observacoes),
      campo('garantia', 'Garantia', g, 'Sem garantia'),
    ],
    // Como na via da OS: total à direita e, embaixo do nome, a conta, a descrição, as observações e a garantia.
    valor: reais(valorProcedimento(p)),
    conta: numero(p.ValorUnitario) ? contaProc(p) : '',
    detalhes: [
      rotulado('Descrição', p.Descricao),
      rotulado('Observações', p.Observacoes),
      g && 'Garantia ' + (p.GarantiaAte ? 'até ' + p.GarantiaAte : 'de ' + g),
    ].filter(Boolean),
  };
}

function partePagamento(p) {
  const formas = listaSeparada(p.Formas).join(', ');
  return {
    nome: reais(p.Valor),
    campos: [campo('valor', 'Valor', reais(p.Valor)), campo('data', 'Data', p.Data, 'Sem data'), campo('formas', 'Forma', formas, 'Sem forma')],
    detalhes: [[texto(p.Data), formas].filter(Boolean).join(' · ')].filter(Boolean),
  };
}

function grupoEquipamento({ item = {}, procs = [], equipamento, certificado }, n) {
  const e = equipamento || {};
  const nome = marcaModelo(e);
  const ate = validaAteMesAno(item);
  const editado = temCustomizado(item);
  return {
    chave: texto(item.EquipamentoID) || texto(item.ID) || 'sem código ' + n,
    outraChave: '',
    tipo: nome ? texto(e.Tipo) : '',
    nome: nome || texto(e.Tipo) || 'Equipamento',
    titulo: 'Equipamento',
    // Com o total editado, a via mostra só o valor do equipamento, sem os de cada procedimento.
    cartao: {
      ident: textoIdentificacao(e.NumeroSerie),
      info: linhaInfo(item, equipamento, () => certificado),
      linhas: procs.map(parteProc).map((p) => (editado ? { nome: p.nome, valor: '', detalhes: p.detalhes }
        : { nome: p.nome, valor: p.valor, detalhes: [p.conta, ...p.detalhes].filter(Boolean) })),
      total: editado ? reais(valorItem(item, procs)) : '',
      extras: [['Defeito(s) relatado(s)', item.DefeitoRelatado], ['Observações', item.Observacao]].filter(([, v]) => texto(v))
        .map(([rotulo, v]) => ({ rotulo, texto: texto(v) })),
    },
    rotuloOrdem: 'Ordem dos procedimentos',
    campos: [
      campo('tipo', 'Tipo do equipamento', e.Tipo, 'Sem tipo'),
      campo('marca', 'Marca', e.Marca, 'Sem marca'),
      campo('modelo', 'Modelo', e.Modelo, 'Sem modelo'),
      campo('serie', 'Nº de série ou patrimônio', textoIdentificacao(e.NumeroSerie), 'Sem número'),
      campo('data', 'Data do serviço', item.Data, 'Sem data'),
      campo('validade', 'Validade', marcado(item.RenovaValidade) && ate ? 'Até ' + ate : '', 'Sem validade'),
      campo('certificado', 'Gera certificado', certificado ? 'Sim' : 'Não'),
      longo('defeito', 'Defeito(s) relatado(s)', item.DefeitoRelatado),
      longo('observacoes', 'Observações', item.Observacao),
      campo('editado', 'Total editado', editado ? reais(item.ValorCustomizado) : '', 'Cálculo automático'),
    ],
    partes: procs.map(parteProc),
  };
}

/** Rua, Nº, complemento, bairro, cidade/UF e CEP numa linha. */
const endereco = (rua, num, compl, bairro, cidade, uf, cep) => [rua, num, compl, bairro, [cidade, uf].map(texto).filter(Boolean).join('/'),
  texto(cep) && 'CEP ' + texto(cep)].map(texto).filter(Boolean).join(', ');
const semRotulo = (cnpj) => texto(cnpj).replace(/^cnpj\s*/i, '');
/** Uma imagem não tem texto: só se sabe que existe e se é a mesma (hash). */
const imagem = (id, rotulo, hash) => campo(id, rotulo, hash, '', { imagem: true });

function modeloVia({ entrada, imagens = {} }) {
  const os = entrada.os || {};
  const c = entrada.cliente || {};
  const p = entrada.perfil || {};
  const itens = entrada.itens || [];
  const gerais = entrada.gerais || [];
  const tot = totaisOS(itens.map((x) => ({ item: x.item || {}, procs: x.procs || [] })), gerais, os.Desconto, os.Acrescimo);
  const situacao = pagamentoOS(os);
  return {
    antes: [{
      chave: 'os', nome: 'Ordem de serviço', campos: [
        campo('data', 'Data de expedição', os.DataExpedicao, 'Sem data'),
        campo('tipos', 'Tipo', listaSeparada(os.Tipos).join(', '), 'Sem tipo'),
        campo('acompanhou', 'Quem acompanhou', os.QuemAcompanhou, 'Ninguém'),
        longo('observacoes', 'Observações', os.Observacoes),
      ],
    }],
    lista: itens.map(grupoEquipamento),
    secao: 'Equipamentos',
    rotuloOrdem: 'Ordem dos equipamentos',
    depois: [
      { chave: 'gerais', nome: 'Procedimentos gerais', partes: gerais.map(parteProc), rotuloOrdem: 'Ordem dos procedimentos' },
      { chave: 'valores', nome: 'Valores', campos: [
        campo('desconto', 'Desconto', reaisOuVazio(os.Desconto), 'Sem desconto'),
        campo('acrescimo', 'Acréscimo', reaisOuVazio(os.Acrescimo), 'Sem acréscimo'),
        campo('total', 'Total', reais(tot.total)),
      ] },
      // Só a lista de pagamentos: a OS paga antes da versão 128 não tem os pagamentos impressos.
      { chave: 'pagamento', nome: 'Pagamento', partes: (Array.isArray(os.Pagamentos) ? os.Pagamentos : []).map(partePagamento),
        semelhantes: true, campos: [
          campo('situacao', 'Situação', SITUACAO[situacao]),
          // Só entra quando as duas versões têm restante (senão, a situação já diz).
          campo('restante', 'Restante a pagar', situacao === 'parte' ? reais(faltaReceber(os)) : '', '', { soSeAmbos: true }),
        ] },
      { chave: 'cliente', nome: 'Cliente', campos: [
        campo('nome', 'Nome', os.ClienteNome, 'Sem nome'),
        campo('cadastro', 'Nome no cadastro', c.Nome, 'Sem nome', { soSeIgual: 'nome' }),
        campo('cnpj', 'CNPJ', semRotulo(c.CNPJ), 'Sem CNPJ'),
        campo('endereco', 'Endereço', endereco(c.Rua, c.Numero, c.Complemento, c.Bairro, c.Cidade, c.UF, c.CEP), 'Sem endereço'),
      ] },
      { chave: 'empresa', nome: 'Sua empresa', campos: [
        campo('nome', 'Nome', p.nome, 'Sem nome'),
        campo('cnpj', 'CNPJ', semRotulo(p.cnpj), 'Sem CNPJ'),
        campo('responsavel', 'Responsável', p.responsavel, 'Sem responsável'),
        campo('telefone', 'Telefone', p.telefone, 'Sem telefone'),
        campo('whatsapp', 'WhatsApp', p.whatsapp, 'Sem WhatsApp'),
        campo('email', 'E-mail', p.email, 'Sem e-mail'),
        campo('endereco', 'Endereço', endereco(p.rua, p.numero, p.complemento, p.bairro, p.cidade, p.uf, p.cep), 'Sem endereço'),
        imagem('logo', 'Logo', imagens.logo),
        imagem('assinatura', 'Assinatura', imagens.assinatura),
      ] },
    ],
  };
}

function modeloCertificados({ entrada, imagens = {} }) {
  const lista = entrada.certificados || [];
  // Cliente e empresa são os mesmos em todos os certificados da OS: saem uma vez só.
  const v = (lista[0] || {}).valores || {};
  const assinados = lista.some((x) => x.assinado);
  const modelos = imagens.modelos || {};
  return {
    antes: [],
    lista: lista.map((x, n) => {
      const partes = separarTipo(x.nome, x.tipo);
      const val = x.valores || {};
      return {
        chave: texto(x.itemId) || 'sem código ' + n,
        outraChave: texto(x.nome),
        tipo: partes.nome ? partes.tipo : '',
        nome: partes.nome || partes.tipo || 'Equipamento',
        titulo: 'Certificado',
        cartao: { ident: '', info: texto(val.Validade) && 'Válido até ' + texto(val.Validade), linhas: [], total: '', extras: [] },
        campos: [
          campo('equipamento', 'Equipamento', x.nome, 'Sem nome'),
          campo('tipo', 'Tipo do equipamento', x.tipo, 'Sem tipo', { soSeIgual: 'equipamento' }),
          campo('data', 'Data', val.Data, 'Sem data'),
          campo('validade', 'Validade', val.Validade, 'Sem validade'),
          longo('texto', 'Texto do certificado', val.Texto),
          campo('assinado', 'Assinatura no certificado', x.assinado ? 'Com assinatura' : 'Sem assinatura'),
          campo('modelo', 'Modelo do certificado', x.modelo, 'Sem modelo'),
        ],
      };
    }),
    secao: 'Certificados',
    rotuloOrdem: 'Ordem dos certificados',
    depois: [
      { chave: 'cliente', nome: 'Cliente', campos: [
        campo('nome', 'Nome', v.Clinica, 'Sem nome'),
        campo('cnpj', 'CNPJ', semRotulo(v.ClinicaCNPJ), 'Sem CNPJ'),
      ] },
      { chave: 'empresa', nome: 'Sua empresa', campos: [
        campo('responsavel', 'Responsável', v.Tecnico, 'Sem responsável'),
        campo('cnpj', 'CNPJ', semRotulo(v.TecnicoCNPJ), 'Sem CNPJ'),
        // Sem certificado assinado, a foto não tem a assinatura: não dá para dizer que ela mudou.
        { ...imagem('assinatura', 'Assinatura', imagens.assinatura), naoSeAplica: !assinados },
        ...['Autoclave', 'Genérico'].map((nome) => ({
          ...imagem('arte ' + nome, 'Arte do certificado (' + nome + ')', modelos[nome] ? texto(modelos[nome].modelo) + ' ' + texto(modelos[nome].fundo) : ''),
          naoSeAplica: !lista.some((x) => x.modelo === nome),
        })),
      ] },
    ],
  };
}

// ---------- Comparação ----------

/**
 * Junta os iguais de duas listas. criterios: funções que dão a chave de um elemento ('' = não vale), da mais exata
 * para a menos exata; repetidos com a mesma chave são juntados na ordem em que aparecem.
 */
export function parear(antes, depois, criterios) {
  const pares = [];
  let a = antes.map((v, i) => ({ v, i }));
  let b = depois.map((v, i) => ({ v, i }));
  criterios.forEach((chaveDe) => {
    const filas = new Map();
    a.forEach((x) => { const k = chaveDe(x.v); if (k) filas.set(k, [...(filas.get(k) || []), x]); });
    const usados = new Set();
    b = b.filter((y) => {
      const x = (filas.get(chaveDe(y.v)) || []).shift();
      if (!x) return true;
      usados.add(x);
      pares.push({ antes: x.v, depois: y.v, de: x.i, para: y.i });
      return false;
    });
    a = a.filter((x) => !usados.has(x));
  });
  pares.sort((x, y) => x.para - y.para);
  return { pares, removidos: a.map((x) => x.v), incluidos: b.map((x) => x.v) };
}

/** A ordem dos que ficaram mudou? Vale a ordem dos nomes: entre repetidos, não dá para saber qual é qual. */
const mudouOrdem = (pares, nome) => {
  const antiga = [...pares].sort((x, y) => x.de - y.de);
  return pares.some((p, i) => nome(p.depois) !== nome(antiga[i].depois));
};

/** Trocas dos campos de duas versões da mesma coisa: [{ id, rotulo, de, para, ... }]. */
function trocas(antes = [], depois = []) {
  const anteriores = new Map(antes.map((c) => [c.id, c]));
  const mudou = (c) => { const a = anteriores.get(c.id); return !!a && a.valor !== c.valor; };
  return depois.filter((c) => {
    const a = anteriores.get(c.id);
    if (!mudou(c) || a.naoSeAplica || c.naoSeAplica) return false;
    if (c.soSeAmbos && !(a.valor && c.valor)) return false;
    return !(c.soSeIgual && mudou(depois.find((x) => x.id === c.soSeIgual)));
  }).map((c) => ({ ...c, de: anteriores.get(c.id).valor, para: c.valor }));
}

/** O que a tela mostra de uma troca. Texto comprido leva os pedaços, com o que mudou marcado. */
function mostrar(t) {
  if (t.longo) return { rotulo: t.rotulo, longo: true, ...marcarPalavras(t.de, t.para) };
  return { rotulo: t.rotulo, de: t.de || t.vazio, para: t.para || t.vazio };
}

/** Item da lista para a troca de um campo do grupo. Texto e imagem que passam a existir são inclusão; que somem, remoção. */
function itemDeCampo(t) {
  const base = { titulo: t.rotulo, detalhes: [], trocas: [], campo: t.id, valorAntes: t.de, valorDepois: t.para };
  if ((t.longo || t.imagem) && !(t.de && t.para)) {
    return { ...base, acao: t.para ? 'inclusao' : 'remocao', detalhes: t.longo ? [t.para || t.de] : [] };
  }
  return { ...base, acao: 'troca', trocas: t.imagem ? [] : [{ ...mostrar(t), rotulo: '' }] };
}

/** Parte (procedimento, pagamento), equipamento ou certificado que entrou ou saiu. */
const itemInteiro = (acao, x) => ({
  acao, titulo: x.titulo || x.nome, valor: x.valor || '', detalhes: [x.conta, ...(x.detalhes || [])].filter(Boolean), trocas: [],
  ...(x.cartao ? { cartao: { tipo: x.tipo, nome: x.nome, ...x.cartao } } : {}),
  [acao === 'inclusao' ? 'parteDepois' : 'parteAntes']: x,
});
const itemOrdem = (rotulo) => ({ acao: 'troca', titulo: rotulo, detalhes: [], trocas: [], ordem: true });

const igual = (p) => JSON.stringify([p.nome, p.campos]);
const doisDeTres = (i, j) => (p) => JSON.stringify([i, p.campos[i].valor, j, p.campos[j].valor]);

/** Procedimentos: os idênticos e depois os de mesmo nome. Pagamentos: os idênticos e depois os que só mudaram um dado. */
function itensDasPartes(a, b) {
  const criterios = b.semelhantes ? [igual, doisDeTres(0, 1), doisDeTres(0, 2), doisDeTres(1, 2)] : [igual, (p) => p.nome];
  const { pares, removidos, incluidos } = parear(a.partes || [], b.partes || [], criterios);
  const itens = pares.map((p) => ({ p, lista: trocas(p.antes.campos, p.depois.campos) })).filter((x) => x.lista.length)
    .map(({ p, lista }) => ({ acao: 'troca', titulo: p.depois.nome, detalhes: [], trocas: lista.map(mostrar), parteAntes: p.antes, parteDepois: p.depois }));
  if (b.rotuloOrdem && mudouOrdem(pares, (p) => p.nome)) itens.push(itemOrdem(b.rotuloOrdem));
  return [...itens, ...incluidos.map((x) => itemInteiro('inclusao', x)), ...removidos.map((x) => itemInteiro('remocao', x))];
}

/** Itens de um grupo que existe nas duas versões. */
const itensDoGrupo = (a, b) => [...trocas(a.campos, b.campos).map(itemDeCampo), ...itensDasPartes(a, b)];

const saida = (g, itens, secao = '') => ({ secao, chave: g.chave, tipo: g.tipo || '', nome: g.nome, itens });

/**
 * O dado sem o que não aparece para ninguém: campos vazios (as fotos antigas não têm os campos criados depois),
 * códigos internos e o nome do arquivo.
 */
const CODIGOS = ['ID', 'ItemID', 'itemId', 'arquivo'];
function essencial(v) {
  if (Array.isArray(v)) return v.map(essencial);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.keys(v).sort().filter((k) => !CODIGOS.includes(k)).map((k) => [k, essencial(v[k])])
      .filter(([, x]) => x !== '' && !(Array.isArray(x) && !x.length)));
  }
  return v === null || v === undefined ? '' : String(v).trim();
}

/** Modelo de uma versão: { antes, lista, depois, rotuloOrdem } (grupos fixos, equipamentos ou certificados, grupos fixos). */
export const modeloDaVersao = (documento, versao) => (documento === 'via' ? modeloVia(versao) : modeloCertificados(versao));

/**
 * Modificações da versão antes para a versão depois: { total, grupos: [{ secao, tipo, nome, itens }] } (secao: os
 * grupos vizinhos com a mesma seção ficam embaixo de um título só), com
 * item = { acao: 'inclusao' | 'troca' | 'remocao', titulo, detalhes: [texto], trocas: [{ rotulo, de, para }] };
 * o equipamento ou certificado que entra ou sai tem também cartao = { tipo, nome, ident, info, linhas, total, extras };
 * na troca de texto comprido (longo), de e para são pedaços [{ t, mudou }].
 * null = as versões são diferentes, mas não dá para dizer em quê (a tela avisa sem mostrar a lista).
 */
export function comparar(documento, antes, depois) {
  try {
    const a = modeloDaVersao(documento, antes);
    const b = modeloDaVersao(documento, depois);
    const fixos = (x, y) => y.map((g) => saida(g, itensDoGrupo(x.find((o) => o.chave === g.chave), g)));
    const { pares, removidos, incluidos } = parear(a.lista, b.lista, [(g) => g.chave, (g) => g.outraChave]);
    const daLista = [
      ...pares.map((p) => ({ para: b.lista.indexOf(p.depois), g: saida(p.depois, itensDoGrupo(p.antes, p.depois), b.secao) })),
      ...incluidos.map((g) => ({ para: b.lista.indexOf(g), g: saida(g, [itemInteiro('inclusao', g)], b.secao) })),
    ].sort((x, y) => x.para - y.para).map((x) => x.g);
    const grupos = [
      ...fixos(a.antes, b.antes),
      ...(mudouOrdem(pares, (g) => g.chave) ? [saida({ chave: 'ordem', nome: '' }, [itemOrdem(b.rotuloOrdem)], b.secao)] : []),
      ...daLista,
      ...removidos.map((g) => saida(g, [itemInteiro('remocao', g)], b.secao)),
      ...fixos(a.depois, b.depois),
    ].filter((g) => g.itens.length);
    const total = grupos.reduce((s, g) => s + g.itens.length, 0);
    const mesmo = JSON.stringify(essencial([antes.entrada, antes.imagens || {}])) === JSON.stringify(essencial([depois.entrada, depois.imagens || {}]));
    return total || mesmo ? { total, grupos } : null;
  } catch (erro) {
    console.error('Comparar versões', erro);
    return null;
  }
}

// ---------- Texto comprido: palavras que mudaram ----------

const MAXIMO_PEDACOS = 600; // acima disso, os textos saem sem marcação (a comparação ficaria lenta no celular)
const ehPalavra = (t) => /[\p{L}\p{N}]/u.test(t);

/**
 * Compara dois textos palavra por palavra: { de: [{ t, mudou }], para: [{ t, mudou }] }. Se mais da metade das
 * palavras mudou, nada é marcado (marcar quase tudo só atrapalha a leitura).
 */
export function marcarPalavras(de, para) {
  const separar = (s) => String(s).match(/[\p{L}\p{N}]+|\s+|[^\p{L}\p{N}\s]/gu) || [];
  const a = separar(de);
  const b = separar(para);
  const semMarca = { de: [{ t: String(de), mudou: false }], para: [{ t: String(para), mudou: false }] };
  if (!de || !para || a.length > MAXIMO_PEDACOS || b.length > MAXIMO_PEDACOS) return semMarca;
  // Maior sequência comum: m[i][j] = tamanho a partir de a[i] e b[j].
  const m = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) m[i][j] = a[i] === b[j] ? m[i + 1][j + 1] + 1 : Math.max(m[i + 1][j], m[i][j + 1]);
  }
  const ficaA = new Set();
  const ficaB = new Set();
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) { ficaA.add(i++); ficaB.add(j++); } else if (m[i + 1][j] >= m[i][j + 1]) i++; else j++;
  }
  const palavras = (l) => l.filter(ehPalavra).length;
  const comuns = a.filter((t, i) => ficaA.has(i) && ehPalavra(t)).length;
  if (comuns * 2 < Math.max(palavras(a), palavras(b))) return semMarca;
  /** Junta pedaços vizinhos; o espaço entre duas palavras marcadas também é marcado, e o das pontas não. */
  const juntar = (lista, fica) => {
    const mudou = lista.map((t, i) => !fica.has(i));
    lista.forEach((t, i) => {
      if (/^\s+$/.test(t)) mudou[i] = i > 0 && i < lista.length - 1 && mudou[i - 1] && mudou[i + 1];
    });
    const r = [];
    lista.forEach((t, i) => {
      if (r.length && r[r.length - 1].mudou === mudou[i]) r[r.length - 1].t += t;
      else r.push({ t, mudou: mudou[i] });
    });
    return r;
  };
  return { de: juntar(a, ficaA), para: juntar(b, ficaB) };
}

