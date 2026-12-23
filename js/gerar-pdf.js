/**
 * Documentos gerados na hora, no aparelho (não são guardados): a via da OS (js/pdf-os.js), que sai como imagem PNG
 * (nem todo cliente consegue abrir PDF no celular), e os certificados em PDF (js/pdf-certificado.js).
 * A via é montada em PDF pelo pdfmake e a página é desenhada numa imagem pelo pdf.js. Cada documento sai de uma "entrada" (os dados que vão impressos) e das versões das imagens
 * (logo, assinatura, modelo e fundo do certificado, guardadas em imagens/{hash}). A foto de um compartilhamento
 * guarda essa entrada e essas versões: assim o histórico gera de novo o documento daquela época.
 * O pdfmake (~900 KB), o pdf.js e as fontes só são baixados na primeira vez (depois ficam guardados no aparelho).
 */
import * as dados from './dados.js';
import { montarPdfOS } from './pdf-os.js';
import { definicaoCertificado } from './pdf-certificado.js';
import {
  formatarData, formatarMesAno, hojeMeioDia, lerData, validaAteMesAno, modeloDoTipo, impressao, nomeEquipamento,
} from './regras.js';

let carregando = null;
const marcado = (v) => String(v).toUpperCase() === 'TRUE';

function base64DeBytes(buffer) {
  const bytes = new Uint8Array(buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function carregarScript(src) {
  return new Promise((ok, erro) => {
    const el = document.createElement('script');
    el.src = src;
    el.onload = ok;
    el.onerror = () => erro(new Error('Não foi possível carregar o gerador de PDF. Confira a internet e tente de novo.'));
    document.head.appendChild(el);
  });
}

/** pdfmake com a fonte Inter (400, 600 e 700). */
function pdfMake() {
  if (!carregando) {
    carregando = (async () => {
      if (!window.pdfMake) await carregarScript('./js/vendor/pdfmake.min.js');
      // Helvetica (fonte padrão do PDF, sem arquivo de fonte): usada pelos modelos de certificado.
      await carregarScript('./js/vendor/pdfmake-helvetica.js');
      const vfs = {};
      await Promise.all([400, 600, 700].map(async (peso) => {
        const r = await fetch(`./fontes/inter-latin-${peso}-normal.woff`);
        if (!r.ok) throw new Error('Não foi possível carregar a fonte do PDF.');
        vfs[`Inter-${peso}.woff`] = base64DeBytes(await r.arrayBuffer());
      }));
      const pm = window.pdfMake;
      pm.addVirtualFileSystem(vfs);
      const fonte = (normal, bold) => ({ normal, bold, italics: normal, bolditalics: bold });
      pm.addFonts({ Inter: fonte('Inter-400.woff', 'Inter-700.woff'), InterSemi: fonte('Inter-600.woff', 'Inter-600.woff') });
      return pm;
    })().catch((erro) => { carregando = null; throw erro; });
  }
  return carregando;
}

let pdfjs = null;
/** pdf.js: desenha a via da OS na imagem e mostra os certificados no visualizador. */
function carregarPdfjs() {
  if (!pdfjs) {
    pdfjs = import('./vendor/pdfjs/pdf.min.mjs').then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
      return m;
    }).catch((erro) => {
      pdfjs = null;
      console.error('pdf.js', erro);
      throw new Error('Não foi possível carregar o gerador de documentos. Confira a internet e tente de novo.');
    });
  }
  return pdfjs;
}

/** Abre um PDF (bytes) no pdf.js. Quem abre chama destroy() no fim. */
export async function abrirPdf(bytes) {
  const lib = await carregarPdfjs();
  return lib.getDocument({
    data: new Uint8Array(bytes),
    standardFontDataUrl: new URL('./vendor/pdfjs/standard_fonts/', import.meta.url).href,
  }).promise;
}

/**
 * Redesenha a imagem num canvas e devolve um PNG comum (RGBA de 8 bits), com no máximo 800 px de lado.
 * O pdfmake embaralha alguns PNG (ex.: paleta de 2 bits, como o da assinatura de teste).
 */
function pngComum(dataUrl) {
  return new Promise((ok, erro) => {
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      ok(canvas.toDataURL('image/png'));
    };
    img.onerror = () => erro(new Error('Imagem do perfil inválida.'));
    img.src = dataUrl;
  });
}

// ---------- Versões das imagens e dos modelos ----------

/** Nome do documento em modelos/ ('Genérico' → 'Generico'). */
const docModelo = (nome) => (nome === 'Autoclave' ? 'Autoclave' : 'Generico');

/** Versões em uso agora: { logo, assinatura, modelos: { Autoclave: { modelo, fundo }, Genérico: {...} } }. */
export function versoesAtuais() {
  const p = dados.perfil();
  const modelos = {};
  ['Autoclave', 'Genérico'].forEach((n) => {
    const m = dados.modelo(docModelo(n));
    if (m) modelos[n] = { modelo: m.modelo || '', fundo: m.fundo || '' };
  });
  return { logo: p.logo || '', assinatura: p.assinatura || '', modelos };
}

const pngs = new Map();
/** Logo ou assinatura de uma versão, como PNG pronto para o PDF ('' se não houver). */
async function imagemPng(hash) {
  if (!hash) return '';
  if (!pngs.has(hash)) {
    const p = dados.imagem(hash).then((d) => (d && d.dados ? pngComum(d.dados) : ''));
    pngs.set(hash, p);
    p.catch(() => pngs.delete(hash));
  }
  try {
    return await pngs.get(hash);
  } catch (erro) {
    console.error('Imagem', hash, erro);
    return ''; // sem a imagem, o espaço fica em branco
  }
}

/** Modelo de certificado de uma versão: { modelo (posições e arte), fundo (data URL) }. */
async function modeloCertificado(versao, nome) {
  if (!versao || !versao.modelo) throw new Error('Sem o modelo de certificado "' + nome + '".');
  const [m, f] = await Promise.all([dados.imagem(versao.modelo), dados.imagem(versao.fundo)]);
  if (!m) throw new Error('Sem o modelo de certificado "' + nome + '".');
  return { modelo: JSON.parse(m.dados), fundo: f ? f.dados : '' };
}

// ---------- Entradas (o que vai impresso) ----------

const so = (r, campos) => Object.fromEntries(campos.map((k) => [k, (r || {})[k] ?? '']));
// Tipos, Total e Paga: a etiqueta do pagamento (pagamentoOS) e os tipos impressos dependem deles.
const CAMPOS_OS = ['Numero', 'ClienteNome', 'DataExpedicao', 'Tipos', 'Total', 'Paga', 'Desconto', 'QuemAcompanhou', 'Observacoes'];
const CAMPOS_ITEM = ['ID', 'EquipamentoID', 'Data', 'RenovaValidade', 'ValidaAte', 'DefeitoRelatado', 'Observacao', 'ValorCustomizado'];
const CAMPOS_PROC = ['ItemID', 'Nome', 'Descricao', 'Observacoes', 'Quantidade', 'Unidade', 'ValorUnitario', 'GarantiaMeses', 'GarantiaAte'];
const CAMPOS_EQUIP = ['Tipo', 'Marca', 'Modelo', 'NumeroSerie'];
const CAMPOS_CLIENTE = ['Nome', 'CNPJ', 'Rua', 'Numero', 'Complemento', 'Bairro', 'Cidade', 'UF', 'CEP'];
const CAMPOS_PERFIL = ['nome', 'cnpj', 'responsavel', 'telefone', 'whatsapp', 'email', 'cep', 'rua', 'numero', 'complemento', 'bairro', 'cidade', 'uf'];

/**
 * Acréscimo e pagamentos impressos na via (data, formas e valor; juros e valor recebido nunca saem). Só entram quando existem:
 * um campo vazio a mais mudaria a impressão de todas as OS já compartilhadas.
 */
function pagamentosImpressos(os) {
  const r = {};
  if (Number(os.Acrescimo)) r.Acrescimo = os.Acrescimo;
  if (Array.isArray(os.Pagamentos) && os.Pagamentos.length) r.Pagamentos = os.Pagamentos.map((p) => so(p, ['Valor', 'Data', 'Formas']));
  return r;
}

/** Entrada da via da OS (c = dados.osCompleta). */
export function entradaVia(c) {
  return {
    os: { ...so(c.os, CAMPOS_OS), ...pagamentosImpressos(c.os) },
    itens: c.itens.map(({ item, procs, equipamento }) => ({
      item: so(item, CAMPOS_ITEM),
      procs: procs.map((p) => so(p, CAMPOS_PROC)),
      equipamento: equipamento ? so(equipamento, CAMPOS_EQUIP) : null,
      certificado: !!(equipamento && dados.geraCertificado(equipamento.Tipo)),
    })),
    gerais: c.gerais.map((p) => so(p, CAMPOS_PROC)),
    cliente: so(dados.cliente(c.os.ClienteID), CAMPOS_CLIENTE),
    perfil: so(dados.perfil(), CAMPOS_PERFIL),
  };
}

/** "08/12/2026" → "12/2026" (data só com mês e ano fica como está). */
function mesAno(s) {
  const d = lerData(s);
  return d ? formatarMesAno(d) : String(s || '').trim();
}

/** Equipamentos da OS que têm certificado: os que renovam a validade e cujo tipo gera certificado. */
export function itensComCertificado(c) {
  return c.itens.filter(({ item, equipamento }) => equipamento && marcado(item.RenovaValidade) && dados.geraCertificado(equipamento.Tipo));
}

const limparNome = (s) => String(s || '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();

/** Entrada dos certificados da OS: um documento só, com todos eles (são compartilhados juntos). */
export function entradaCertificados(c) {
  const cliente = dados.cliente(c.os.ClienteID);
  const p = dados.perfil();
  const cnpj = String((cliente && cliente.CNPJ) || '').trim();
  return {
    certificados: itensComCertificado(c).map(({ item, equipamento }) => ({
      itemId: item.ID,
      nome: nomeEquipamento(equipamento),
      validade: validaAteMesAno(item),
      tipo: equipamento.Tipo,
      modelo: modeloDoTipo(equipamento.Tipo, dados.tipo(equipamento.Tipo)),
      assinado: marcado(item.Assinado),
      numero: c.os.Numero,
      arquivo: limparNome('Certificado - ' + c.os.ClienteNome + ' - ' + equipamento.Tipo + ' - ' + mesAno(item.Data).replace('/', '-')
        + (item.ValidaAte ? ' a ' + mesAno(item.ValidaAte).replace('/', '-') : '') + ' - OS ' + c.os.Numero) + '.pdf',
      valores: {
        Clinica: c.os.ClienteNome || '',
        ClinicaCNPJ: !cnpj ? '' : (/^cnpj/i.test(cnpj) ? cnpj : 'CNPJ ' + cnpj),
        Texto: item.Texto || '',
        Data: mesAno(item.Data),
        Validade: validaAteMesAno(item),
        Tecnico: p.responsavel || '',
        TecnicoCNPJ: p.cnpj ? 'CNPJ ' + String(p.cnpj).replace(/^cnpj\s*/i, '') : '',
      },
    })),
  };
}

/** Versões das imagens que o documento usa (as que entram na impressão e na foto). */
export function versoesUsadas(documento, entrada, versoes = versoesAtuais()) {
  if (documento === 'via') return { logo: versoes.logo, assinatura: versoes.assinatura };
  const usados = {};
  let assinatura = '';
  entrada.certificados.forEach((x) => {
    usados[x.modelo] = versoes.modelos[x.modelo] || null;
    if (x.assinado) assinatura = versoes.assinatura;
  });
  return { assinatura, modelos: usados };
}

/** Impressão (resumo) do documento: muda quando o que sai no documento muda, inclusive uma imagem trocada. */
export const impressaoDe = (entrada, imagens) => impressao({ entrada, imagens });

/**
 * Situação atual de um documento da OS: { documento, entrada, imagens, impressao, ultimo, modificado }.
 * ultimo: { em, impressao } do último compartilhamento (ou null).
 */
export function situacaoDocumento(c, documento) {
  const entrada = documento === 'via' ? entradaVia(c) : entradaCertificados(c);
  const imagens = versoesUsadas(documento, entrada);
  const imp = impressaoDe(entrada, imagens);
  const ultimo = ((c.os.compartilhado || {})[documento]) || null;
  return { documento, entrada, imagens, impressao: imp, ultimo, modificado: !!(ultimo && ultimo.impressao !== imp) };
}

// ---------- Geração ----------

/**
 * Letras que o teclado do celular oferece mas as fontes do PDF (Inter só com latim, Helvetica) não têm:
 * sairiam como um quadrado. "N⁰" (zero sobrescrito, no toque longo do 0) vira "Nº".
 */
const TROCAS_PDF = { '\u2070': 'º', '\u1D52': 'º', '\u1D43': 'ª' };
const FORA_DA_FONTE = new RegExp('[' + Object.keys(TROCAS_PDF).join('') + ']', 'g');
export const textoParaPdf = (s) => s.replace(FORA_DA_FONTE, (c) => TROCAS_PDF[c]);

/** Aplica textoParaPdf em todos os textos da definição (imagens e SVG ficam como estão). */
export function definicaoParaPdf(v) {
  if (typeof v === 'string') return textoParaPdf(v);
  if (Array.isArray(v)) return v.map(definicaoParaPdf);
  if (!v || typeof v !== 'object') return v;
  const r = {};
  Object.keys(v).forEach((k) => { r[k] = k === 'image' || k === 'svg' || typeof v[k] === 'function' ? v[k] : definicaoParaPdf(v[k]); });
  return r;
}

const arquivoDe = (bytes, nome) => new File([bytes], nome, { type: 'application/pdf' });

const LARGURA_IMAGEM = 1260; // 3× a largura do design (420 px): nítida ao dar zoom
const ALTURA_MAXIMA = 16000; // o Chrome não desenha canvas com mais de 16384 px de lado

/** Tamanho em pixels da imagem de uma página (medidas em pt): uma OS muito comprida sai com menos resolução. */
export function medidasImagem(larguraPt, alturaPt) {
  const escala = Math.min(LARGURA_IMAGEM / larguraPt, ALTURA_MAXIMA / alturaPt);
  return { escala, largura: Math.round(larguraPt * escala), altura: Math.round(alturaPt * escala) };
}

/** Desenha o PDF de uma página numa imagem PNG (Blob). */
async function pngDoPdf(bytes) {
  const doc = await abrirPdf(bytes);
  try {
    const pagina = await doc.getPage(1);
    const base = pagina.getViewport({ scale: 1 });
    const { escala, largura, altura } = medidasImagem(base.width, base.height);
    const canvas = document.createElement('canvas');
    canvas.width = largura;
    canvas.height = altura;
    await pagina.render({ canvasContext: canvas.getContext('2d'), viewport: pagina.getViewport({ scale: escala }) }).promise;
    const blob = await new Promise((ok) => { canvas.toBlob(ok, 'image/png'); });
    if (!blob) throw new Error('Não foi possível gerar a imagem da OS.');
    return blob;
  } finally {
    doc.destroy();
  }
}

const dataDe = (iso) => (iso ? formatarData(new Date(iso)) : formatarData(hojeMeioDia()));

/** Via da OS em imagem PNG (File). em: data do compartilhamento (histórico) ou vazio (hoje). */
export async function imagemVia(entrada, imagens, em = '') {
  const [pm, logo, assinatura] = await Promise.all([pdfMake(), imagemPng(imagens.logo), imagemPng(imagens.assinatura)]);
  const tiposComCert = new Set(entrada.itens.filter((x) => x.certificado && x.equipamento).map((x) => x.equipamento.Tipo));
  const doc = await montarPdfOS((def) => pm.createPdf(definicaoParaPdf(def)), {
    os: entrada.os,
    itens: entrada.itens.map((x) => ({ item: x.item, procs: x.procs, equipamento: x.equipamento })),
    gerais: entrada.gerais,
    cliente: entrada.cliente,
    perfil: entrada.perfil,
    geraCertificado: (t) => tiposComCert.has(t),
    logo,
    assinatura,
    emitidaEm: dataDe(em),
  });
  const nome = limparNome('OS ' + entrada.os.Numero + ' - ' + entrada.os.ClienteNome + ' - ' + String(entrada.os.DataExpedicao).replace(/\//g, '-')) + '.png';
  return new File([await pngDoPdf(await doc.getBuffer())], nome, { type: 'image/png' });
}

/** Certificados em PDF (File cada um). soItem: só o certificado desse equipamento (para abrir). */
export async function pdfsCertificados(entrada, imagens, soItem = '') {
  const pm = await pdfMake();
  const lista = entrada.certificados.filter((x) => !soItem || x.itemId === soItem);
  const arquivos = [];
  for (const x of lista) {
    const [m, assinatura] = await Promise.all([
      modeloCertificado((imagens.modelos || {})[x.modelo], x.modelo),
      x.assinado ? imagemPng(imagens.assinatura) : '',
    ]);
    // O texto do certificado sai sempre em negrito (pedido do usuário), qualquer que seja o modelo.
    const modelo = { ...m.modelo, campos: (m.modelo.campos || []).map((cp) => (/\{\{Texto\}\}/.test(cp.texto) ? { ...cp, negrito: true } : cp)) };
    const def = definicaoCertificado(modelo, { valores: x.valores, fundo: m.fundo, assinatura, titulo: 'Certificado ' + x.tipo + ' - OS ' + x.numero });
    arquivos.push(arquivoDe(await pm.createPdf(definicaoParaPdf(def)).getBuffer(), x.arquivo));
  }
  return arquivos;
}

/** Os arquivos de um documento: a imagem da via ou os PDFs dos certificados (todos os certificados, ou só um com soItem). */
export function gerarDocumento(documento, entrada, imagens, { em = '', soItem = '' } = {}) {
  return documento === 'via' ? imagemVia(entrada, imagens, em).then((f) => [f]) : pdfsCertificados(entrada, imagens, soItem);
}
