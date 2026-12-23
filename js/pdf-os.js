/**
 * Via da OS, montada em PDF no próprio app com o pdfmake (js/vendor/pdfmake.min.js, carregado só quando precisa).
 * O cliente recebe a página como imagem: js/gerar-pdf.js converte o PDF em PNG.
 *
 * Feita para ser lida no celular: uma página só, com ~11 cm de largura (420 px do design = 315 pt)
 * e altura automática (sem quebra de página). Layout = proposta A da página "OS em PDF" do canvas.
 * As medidas do design estão em px; no PDF, 1 px = 0,75 pt (função px).
 *
 * O pdfmake não arredonda cantos de tabela. Por isso o PDF é montado duas vezes: a primeira só mede
 * onde ficou cada cartão e a etiqueta do pagamento; a segunda desenha por cima os cantos arredondados
 * e, por baixo, o fundo da etiqueta.
 */
import {
  nomeEquipamento, marcaModelo, textoIdentificacao, valorItem, valorProcedimento, textoQuantidade, formatarReais, totaisOS,
  pagamentoOS, pagamentosDaOS, faltaReceber, listaSeparada, tiposDaOS, temCustomizado, numero, lerGarantia, textoMeses, validaAteMesAno, formatarData, hojeMeioDia,
} from './regras.js';

const px = (n) => n * 0.75;
const LARGURA = px(420);
const MARGEM = { x: px(24), topo: px(28), baixo: px(32) };
const MIOLO = LARGURA - 2 * MARGEM.x;

const COR = {
  texto: '#16201C', cinza: '#56605B', destaque: '#0F5F5F', borda: '#C9CFCC', linha: '#D9DDDA', fundo: '#F1F3F2',
};
const ETIQUETA = {
  pendente: { texto: 'A pagar', fundo: '#FCEBD9', cor: '#7A4200' },
  parte: { texto: 'Pago em parte', fundo: '#F1EBFA', cor: '#5B3392' },
  paga: { texto: 'Pago', fundo: '#E3F1EF', cor: '#0A4545' },
  semcobranca: { texto: 'Sem cobrança', fundo: '#ECEEED', cor: '#3E4743' },
};

const reais = (n) => formatarReais(n || 0);
const marcado = (v) => String(v).toUpperCase() === 'TRUE';
const SEMI = 'InterSemi';
const RAIO_CARTAO = px(6);
const ESPACO_ETIQUETA = { x: px(10), y: px(2), raio: px(4) };

/** "1 × R$ 250,00", "30 km × R$ 1,50", "2 horas × R$ 80,00". */
export function contaProc(p) {
  const n = numero(p.Quantidade) || 1;
  const qtd = p.Unidade === 'km' || p.Unidade === 'hora' ? textoQuantidade(p) : String(n).replace('.', ',');
  return qtd + ' × ' + reais(numero(p.ValorUnitario));
}

/** "Certificado válido até 12/2027" ou "Sem renovação de validade" (só em tipo que gera certificado). */
export function linhaInfo(item, equipamento, geraCertificado) {
  const partes = [];
  if (equipamento && geraCertificado(equipamento.Tipo)) {
    const ate = validaAteMesAno(item);
    if (marcado(item.RenovaValidade) && ate) partes.push('Certificado válido até ' + ate);
    else if (!marcado(item.RenovaValidade)) partes.push('Sem renovação de validade');
  }
  return partes.join(' · ');
}

/** Marcador invisível, só para medir a posição na primeira montagem (linha de comprimento zero). */
const marcador = (id) => ({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: 0, y2: 0, lineWidth: 0.01, lineColor: '#FFFFFF' }], id });

/** "Rótulo: texto" numa linha; com mais de uma linha, o texto começa na linha de baixo. */
const rotulado = (rotulo, texto) => rotulo + (String(texto).includes('\n') ? ':\n' : ': ') + texto;
/** Igual a rotulado, com o rótulo em seminegrito. */
const rotuloForte = (rotulo, texto) => [{ text: rotulo + (String(texto).includes('\n') ? ':\n' : ': '), font: SEMI }, texto];
const pequeno = (texto, extra = {}) => ({ text: texto, fontSize: px(12), color: COR.cinza, ...extra });

/** Cartão: cabeçalho cinza e linhas separadas por traço fino. Bordas e cantos vêm depois (desenharCartao). */
function cartao(indice, cabecalho, linhas) {
  const corpo = [[{ stack: cabecalho, colSpan: 2, fillColor: COR.fundo }, {}], ...linhas];
  return [
    marcador('cartao-' + indice + '-ini'),
    {
      table: { widths: ['*', 'auto'], body: corpo, dontBreakRows: true },
      layout: {
        hLineWidth: (i, no) => (i === 0 || i === no.table.body.length ? 0 : px(1)),
        hLineColor: () => COR.linha,
        vLineWidth: () => 0,
        paddingLeft: () => px(12),
        paddingRight: (i) => (i === 1 ? px(12) : 0),
        paddingTop: () => px(8),
        paddingBottom: () => px(8),
      },
    },
    marcador('cartao-' + indice + '-fim'),
  ];
}

function linhaProc(p, comValor) {
  const textos = [{ text: p.Nome }];
  if (comValor && numero(p.ValorUnitario)) textos.push(pequeno(contaProc(p)));
  if (p.Descricao) textos.push(pequeno(rotulado('Descrição', p.Descricao)));
  if (p.Observacoes) textos.push(pequeno(rotulado('Observações', p.Observacoes)));
  // A garantia é de cada procedimento (a validade já sai no equipamento, como validade do certificado).
  const g = lerGarantia(p.GarantiaMeses);
  if (g) textos.push(pequeno(p.GarantiaAte ? 'Garantia até ' + p.GarantiaAte : 'Garantia de ' + textoMeses(g)));
  if (!comValor) return [{ stack: textos, colSpan: 2 }, {}];
  return [{ stack: textos }, { text: reais(valorProcedimento(p)), alignment: 'right', noWrap: true }];
}

function cartaoEquipamento(indice, { item, procs, equipamento }, geraCertificado) {
  const custom = temCustomizado(item);
  const ident = equipamento ? textoIdentificacao(equipamento.NumeroSerie) : '';
  const info = linhaInfo(item, equipamento, geraCertificado);
  // Tipo pequeno em cima e marca/modelo embaixo; sem marca nem modelo, o tipo fica na linha do nome.
  const nome = equipamento ? marcaModelo(equipamento) : '';
  const cabecalho = [];
  if (nome && equipamento.Tipo) {
    cabecalho.push({ text: equipamento.Tipo, fontSize: px(12), font: SEMI, characterSpacing: px(12 * 0.04), color: COR.destaque });
  }
  cabecalho.push({ text: [{ text: nome || (equipamento ? nomeEquipamento(equipamento) : 'Equipamento'), bold: true },
    ident ? { text: ' · ' + ident, color: COR.cinza } : ''] });
  if (info) cabecalho.push(pequeno(info));
  const linhas = procs.map((p) => linhaProc(p, !custom));
  if (custom) {
    linhas.push([{ text: 'Valor do equipamento', font: SEMI }, { text: reais(valorItem(item, procs)), font: SEMI, alignment: 'right', noWrap: true }]);
  }
  const extras = [];
  if (item.DefeitoRelatado) extras.push({ text: rotuloForte('Defeito(s) relatado(s)', item.DefeitoRelatado) });
  if (item.Observacao) extras.push({ text: rotuloForte('Observações', item.Observacao) });
  if (extras.length) linhas.push([{ stack: extras, fontSize: px(13), colSpan: 2 }, {}]);
  return cartao(indice, cabecalho, linhas);
}

/** Espaço reservado (logo ou assinatura): a imagem do Perfil, ou o espaço em branco do mesmo tamanho. */
function espacoImagem(dataUrl, largura, altura, alinhamento) {
  if (dataUrl) return { image: dataUrl, fit: [largura, altura], alignment: alinhamento };
  return { canvas: [{ type: 'rect', x: 0, y: 0, w: largura, h: altura, lineWidth: 0, lineColor: '#FFFFFF' }] };
}

/** Largura e altura (pixels) de uma imagem PNG ou JPEG em data URL; null se não der para ler. */
export function tamanhoImagem(dataUrl) {
  try {
    const bin = atob(String(dataUrl).split(',')[1] || '');
    const b = (i) => bin.charCodeAt(i);
    if (b(0) === 0x89 && bin.slice(1, 4) === 'PNG') {
      return { largura: (b(16) << 24 | b(17) << 16 | b(18) << 8 | b(19)) >>> 0, altura: (b(20) << 24 | b(21) << 16 | b(22) << 8 | b(23)) >>> 0 };
    }
    if (b(0) === 0xFF && b(1) === 0xD8) {
      let i = 2;
      while (i + 9 < bin.length) {
        if (b(i) !== 0xFF) return null;
        const marca = b(i + 1);
        const tam = b(i + 2) << 8 | b(i + 3);
        if (marca >= 0xC0 && marca <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(marca)) {
          return { altura: b(i + 5) << 8 | b(i + 6), largura: b(i + 7) << 8 | b(i + 8) };
        }
        i += 2 + tam;
      }
    }
  } catch (e) { /* formato desconhecido */ }
  return null;
}

/**
 * Assinatura do rodapé: cabe em largura × altura, centralizada e com a base embaixo, para que o traço
 * logo abaixo (com margem negativa) passe por cima do fim dela, como uma assinatura feita na linha.
 */
function imagemAssinatura(dataUrl, largura, altura) {
  const t = tamanhoImagem(dataUrl);
  if (!t || !t.largura || !t.altura) return { image: dataUrl, fit: [largura, altura], alignment: 'center' };
  const escala = Math.min(largura / t.largura, altura / t.altura);
  return { image: dataUrl, width: t.largura * escala, height: t.altura * escala, alignment: 'center' };
}

/** Linhas sem bordas nem espaçamento (para alinhar colunas na vertical). */
const SEM_BORDAS = {
  hLineWidth: () => 0, vLineWidth: () => 0,
  paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0,
};

const ENTRE_SECOES = px(18);

/**
 * Definição do documento.
 * d = { os, itens: [{ item, procs, equipamento }], gerais, cliente, perfil, geraCertificado(tipo), logo, assinatura, emitidaEm }
 * medidas = posições da primeira montagem (null na primeira). medir = na primeira, recebe cada pedaço já posicionado.
 */
export function definicaoOS(d, medidas = null, medir = null) {
  const { os, itens, gerais, cliente, perfil } = d;
  const tot = totaisOS(itens, gerais, os.Desconto, os.Acrescimo);
  const subtotal = tot.equipamentos + tot.gerais;
  const situacao = pagamentoOS(os);
  const pagamento = ETIQUETA[situacao];

  const empresa = [{ text: perfil.nome || '', bold: true }];
  if (perfil.cnpj) empresa.push(pequeno('CNPJ ' + String(perfil.cnpj).replace(/^cnpj\s*/i, '')));
  const fone = perfil.telefone || perfil.whatsapp;
  if (fone) empresa.push(pequeno(fone));
  // Endereço da empresa (Perfil), embaixo do telefone; linha vazia não aparece.
  const limpo = (v) => String(v || '').trim();
  // Rua, Nº, complemento / bairro · cidade – UF / CEP (em caixa alta as linhas ficam longas).
  const ruaNumero = [perfil.rua, perfil.numero, perfil.complemento].map(limpo).filter(Boolean).join(', ');
  if (ruaNumero) empresa.push(pequeno(ruaNumero));
  const cidadeUf = [limpo(perfil.cidade), limpo(perfil.uf)].filter(Boolean).join(' – ');
  const bairroCidade = [limpo(perfil.bairro), cidadeUf].filter(Boolean).join(' · ');
  if (bairroCidade) empresa.push(pequeno(bairroCidade));
  if (limpo(perfil.cep)) empresa.push(pequeno('CEP ' + limpo(perfil.cep)));

  const cnpjCliente = String((cliente && cliente.CNPJ) || '').trim();
  const endereco = cliente ? [cliente.Rua, cliente.Numero, cliente.Complemento, cliente.Bairro, [cliente.Cidade, cliente.UF].filter(Boolean).join('/')]
    .map((s) => String(s || '').trim()).filter(Boolean).join(', ') : '';
  const linhasCliente = [
    cnpjCliente ? (/^cnpj/i.test(cnpjCliente) ? cnpjCliente : 'CNPJ ' + cnpjCliente) : '',
    endereco,
    os.QuemAcompanhou ? 'Acompanhou: ' + os.QuemAcompanhou : '',
  ].filter(Boolean).map((t) => ({ text: t, fontSize: px(13), color: COR.cinza }));

  const cartoes = itens.map((x, i) => cartaoEquipamento(i, x, d.geraCertificado));
  if (gerais.length) cartoes.push(cartao(itens.length, [{ text: 'Outros', bold: true }], gerais.map((p) => linhaProc(p, true))));

  const linhaValor = (rotulo, valor) => [{ text: rotulo, color: COR.cinza }, { text: valor, alignment: 'right', noWrap: true }];
  const totais = [];
  if (tot.desconto || tot.acrescimo) totais.push(linhaValor('Subtotal', reais(subtotal)));
  if (tot.desconto) totais.push(linhaValor('Desconto', '− ' + reais(tot.desconto)));
  if (tot.acrescimo) totais.push(linhaValor('Acréscimo por parcelamento', '+ ' + reais(tot.acrescimo)));
  totais.push([
    { text: 'Total', fontSize: px(15), bold: true, verticalAlignment: 'bottom' },
    { text: reais(tot.total), fontSize: px(22), bold: true, lineHeight: 1.2, alignment: 'right', noWrap: true },
  ]);
  // Pagamento numa tabela à parte: a coluna da etiqueta fica com a largura do texto (medida para o fundo).
  const linhaPagamento = [
    { text: 'Pagamento', color: COR.cinza, verticalAlignment: 'middle' },
    {
      text: pagamento.texto, id: 'etiqueta', fontSize: px(13), font: SEMI, color: pagamento.cor, alignment: 'right', noWrap: true,
      margin: [ESPACO_ETIQUETA.x, ESPACO_ETIQUETA.y, ESPACO_ETIQUETA.x, ESPACO_ETIQUETA.y],
    },
  ];
  const linhaTotal = totais.length - 1;
  // Pagamentos recebidos (só nas OS com a lista de pagamentos: a via das antigas não muda) e o que falta.
  const pagos = situacao !== 'semcobranca' && Array.isArray(os.Pagamentos) ? pagamentosDaOS(os)
    .map((p) => linhaValor([p.Data, listaSeparada(p.Formas).join(', ')].filter(Boolean).join(' · '), reais(numero(p.Valor)))) : [];
  if (situacao === 'parte') {
    pagos.push([{ text: 'Restante a pagar', bold: true }, { text: reais(faltaReceber(os)), bold: true, alignment: 'right', noWrap: true }]);
  }

  const conteudo = [
    // Cabeçalho: logo à esquerda, empresa à direita.
    {
      table: { widths: [px(120), '*'], body: [[
        { ...espacoImagem(d.logo, px(120), px(48), 'left'), verticalAlignment: 'middle' },
        { stack: empresa, alignment: 'right', verticalAlignment: 'middle' },
      ]] },
      layout: { ...SEM_BORDAS, paddingLeft: (i) => (i === 1 ? px(16) : 0) },
      margin: [0, 0, 0, ENTRE_SECOES],
    },
    // Número da OS e data, com o traço de destaque embaixo.
    {
      table: { widths: ['auto', '*'], body: [[
        { stack: [
          { text: 'ORDEM DE SERVIÇO', fontSize: px(12), font: SEMI, characterSpacing: px(12 * 0.06), color: COR.destaque },
          { text: 'Nº ' + (os.Numero || ''), fontSize: px(26), bold: true, lineHeight: 1.2 },
        ] },
        { stack: [
          { text: os.DataExpedicao || '', font: SEMI },
          tiposDaOS(os).length ? pequeno(tiposDaOS(os).join(' · ')) : '',
        ], alignment: 'right', verticalAlignment: 'bottom' },
      ]] },
      layout: {
        ...SEM_BORDAS,
        hLineWidth: (i) => (i === 1 ? px(2) : 0),
        hLineColor: () => COR.destaque,
        paddingLeft: (i) => (i === 1 ? px(12) : 0),
        paddingBottom: () => px(10),
      },
      margin: [0, 0, 0, ENTRE_SECOES],
    },
    // Cliente.
    { stack: [{ text: os.ClienteNome || '', fontSize: px(15), bold: true }, ...linhasCliente], margin: [0, 0, 0, ENTRE_SECOES] },
    // Cartões (um por equipamento e "Outros" com os procedimentos gerais).
    ...cartoes.map((c, i) => ({ stack: c, margin: [0, 0, 0, i === cartoes.length - 1 ? ENTRE_SECOES : px(10)] })),
    // Totais e pagamento.
    marcador('totais-ini'),
    {
      table: { widths: ['*', 'auto'], body: totais },
      layout: {
        ...SEM_BORDAS,
        hLineWidth: (i) => (linhaTotal && i === linhaTotal ? px(1.5) : 0),
        hLineColor: () => COR.texto,
        paddingTop: (i) => (i === 0 ? 0 : i === linhaTotal ? px(8) : px(6)),
        paddingBottom: (i) => (linhaTotal && i === linhaTotal - 1 ? px(6) : 0),
        paddingLeft: (i) => (i === 1 ? px(12) : 0),
      },
      margin: [px(12), 0, px(12), 0],
    },
    {
      table: { widths: ['*', 'auto'], body: [linhaPagamento] },
      layout: { ...SEM_BORDAS, paddingLeft: (i) => (i === 1 ? px(12) : 0) },
      margin: [px(12), px(6), px(12), pagos.length ? px(12) : ENTRE_SECOES],
    },
    ...(pagos.length ? [{
      table: { widths: ['*', 'auto'], body: pagos },
      layout: {
        ...SEM_BORDAS,
        hLineWidth: (i) => (i === 0 ? px(1) : 0),
        hLineColor: () => COR.linha,
        paddingTop: (i) => (i === 0 ? px(10) : px(6)),
        paddingLeft: (i) => (i === 1 ? px(12) : 0),
      },
      margin: [px(12), 0, px(12), ENTRE_SECOES],
    }] : []),
  ];

  if (os.Observacoes) {
    conteudo.push({ stack: [
      { text: 'Observações', fontSize: px(12), font: SEMI, color: COR.cinza },
      { text: os.Observacoes, fontSize: px(13) },
    ], margin: [0, 0, 0, ENTRE_SECOES] });
  }

  // Rodapé: assinatura digital do técnico, traço, nome e data de emissão.
  const largAssin = px(260);
  conteudo.push({
    columns: [
      { width: '*', text: '' },
      { width: largAssin, stack: [
        // Com assinatura: maior e invadindo a linha (o traço sobe px(14) para dentro da imagem).
        d.assinatura ? imagemAssinatura(d.assinatura, px(240), px(84))
          : { ...espacoImagem('', px(200), px(64)), margin: [(largAssin - px(200)) / 2, 0, 0, 0] },
        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: largAssin, y2: 0, lineWidth: px(1), lineColor: COR.texto }],
          margin: [0, d.assinatura ? -px(14) : px(4), 0, px(6)] },
        { text: perfil.responsavel || '', font: SEMI, alignment: 'center' },
        pequeno('Técnico responsável', { alignment: 'center' }),
      ] },
      { width: '*', text: '' },
    ],
    margin: [0, px(8), 0, px(12)],
  });
  conteudo.push(pequeno('Emitida em ' + (d.emitidaEm || formatarData(hojeMeioDia())), { alignment: 'center' }));

  if (medidas) acrescentarDesenhos(conteudo, medidas, cartoes.length, pagamento);

  return {
    pageSize: { width: LARGURA, height: 'auto' },
    pageMargins: [MARGEM.x, MARGEM.topo, MARGEM.x, MARGEM.baixo],
    info: { title: 'OS ' + (os.Numero || '') + ' - ' + (os.ClienteNome || ''), author: perfil.nome || '', creator: perfil.nome || '' },
    defaultStyle: { font: 'Inter', fontSize: px(14), lineHeight: 1.45, lineHeightMode: 'css', color: COR.texto },
    content: conteudo,
    ...(medir ? { pageBreakBefore: medir } : {}),
  };
}

// ---------- Medidas e desenhos da segunda montagem ----------

/** Pontos de um quarto de círculo (para as máscaras dos cantos). */
function arco(cx, cy, r, de, ate) {
  const pts = [];
  for (let k = 0; k <= 8; k++) {
    const a = (de + (ate - de) * k / 8) * Math.PI / 180;
    pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return pts;
}

/** Cantos arredondados do cartão: tapa de branco o lado de fora do arco e desenha a borda. */
function desenharCartao(topo, altura) {
  const r = RAIO_CARTAO;
  const x0 = MARGEM.x, x1 = MARGEM.x + MIOLO, y0 = topo, y1 = topo + altura;
  const cantos = [
    [{ x: x0, y: y0 }, ...arco(x0 + r, y0 + r, r, 180, 270)],
    [{ x: x1, y: y0 }, ...arco(x1 - r, y0 + r, r, 270, 360)],
    [{ x: x1, y: y1 }, ...arco(x1 - r, y1 - r, r, 0, 90)],
    [{ x: x0, y: y1 }, ...arco(x0 + r, y1 - r, r, 90, 180)],
  ];
  return {
    absolutePosition: { x: 0, y: 0 },
    canvas: [
      ...cantos.map((pontos) => ({ type: 'polyline', points: pontos, closePath: true, color: '#FFFFFF', lineWidth: 0, lineColor: '#FFFFFF' })),
      { type: 'rect', x: x0, y: y0, w: MIOLO, h: altura, r, lineWidth: px(1), lineColor: COR.borda },
    ],
  };
}

function acrescentarDesenhos(conteudo, m, quantos, pagamento) {
  for (let i = 0; i < quantos; i++) {
    const ini = m['cartao-' + i + '-ini'];
    const fim = m['cartao-' + i + '-fim'];
    if (ini && fim) conteudo.push(desenharCartao(ini.topo, fim.topo - ini.topo));
  }
  const et = m.etiqueta;
  if (et) {
    // A etiqueta é o texto com margem; o fundo vai antes da tabela do pagamento (fica por baixo do texto).
    const direita = MARGEM.x + MIOLO - px(12);
    const esquerda = et.esquerda - ESPACO_ETIQUETA.x;
    const fundo = {
      absolutePosition: { x: 0, y: 0 },
      canvas: [{
        type: 'rect', x: esquerda, y: et.topo - ESPACO_ETIQUETA.y, w: direita - esquerda,
        h: px(13) * 1.45 + 2 * ESPACO_ETIQUETA.y, r: ESPACO_ETIQUETA.raio, color: pagamento.fundo, lineWidth: 0, lineColor: pagamento.fundo,
      }],
    };
    const pos = conteudo.findIndex((n) => n.id === 'totais-ini');
    conteudo.splice(pos + 2, 0, fundo);
  }
}

/**
 * Monta o PDF em duas passagens. criar(definição) devolve o documento do pdfmake (createPdf).
 * Devolve o documento final (getBase64, getBlob…).
 */
export async function montarPdfOS(criar, d) {
  // As medidas são só desta montagem: o histórico gera várias versões ao mesmo tempo.
  const medidas = {};
  // Chamado pelo pdfmake para cada pedaço já posicionado: guarda topo e esquerda dos marcadores.
  const medir = (no) => {
    if (no.id && no.startPosition) medidas[no.id] = { topo: no.startPosition.top, esquerda: no.startPosition.left };
    return false;
  };
  await criar(definicaoOS(d, null, medir)).getBuffer();
  return criar(definicaoOS(d, medidas));
}
