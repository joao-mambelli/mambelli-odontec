/**
 * Gera no aparelho a OS em PDF (js/pdf-os.js) e os certificados (js/pdf-certificado.js) com os dados atuais
 * do app e devolve os arquivos em base64, para o backend só guardar no Drive. O pdfmake (~900 KB), as fontes
 * e os modelos de certificado (pedidos ao backend) só são baixados na primeira vez.
 */
import * as dados from './dados.js';
import { pedir } from './api.js';
import { mostrarCarregando, esconderCarregando } from './ui.js';
import { montarPdfOS } from './pdf-os.js';
import { definicaoCertificado } from './pdf-certificado.js';
import {
  formatarData, formatarMesAno, hojeMeioDia, lerData, validaAteMesAno, modeloDoTipo, impressao, ehImportada,
} from './regras.js';

let carregando = null;
const imagens = {};
const modelos = {};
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

/** Logo ou assinatura do Perfil como data URL ('' se não houver). Guardada na memória até trocar. */
async function imagem(qual) {
  const p = dados.perfil();
  if (!(qual === 'logo' ? p.temLogo : p.temAssinatura)) return '';
  if (imagens[qual] === undefined) {
    try {
      const r = await pedir('imagemPerfil', { qual }, { silencioso: true });
      imagens[qual] = r && r.base64 ? await pngComum('data:' + r.tipo + ';base64,' + r.base64) : '';
    } catch (erro) {
      console.error('Imagem do perfil', qual, erro);
      return ''; // sem a imagem, o espaço fica em branco (tenta de novo no próximo PDF)
    }
  }
  return imagens[qual];
}

/** Chamar quando o logo ou a assinatura mudar no Perfil. */
export function esquecerImagensPdf() {
  delete imagens.logo;
  delete imagens.assinatura;
}

/**
 * PDF da OS em base64. mudancas: campos da OS que a ação vai mudar e devem sair no PDF (ex.: { Paga: 'TRUE' }).
 */
export async function pdfDaOS(id, mudancas = {}) {
  const c = dados.osCompleta(id);
  if (!c) throw new Error('OS não encontrada.');
  const os = { ...c.os, ...mudancas };
  const [pm, logo, assinatura] = await Promise.all([pdfMake(), imagem('logo'), imagem('assinatura')]);
  const doc = await montarPdfOS((def) => pm.createPdf(def), {
    os, itens: c.itens, gerais: c.gerais, cliente: dados.cliente(os.ClienteID), perfil: dados.perfil(),
    geraCertificado: dados.geraCertificado, logo, assinatura, emitidaEm: formatarData(hojeMeioDia()),
  });
  return doc.getBase64();
}

/** Modelo de certificado ('Autoclave' ou 'Genérico'), pedido ao backend uma vez por sessão. */
async function modeloCertificado(nome) {
  if (!modelos[nome]) {
    modelos[nome] = pedir('modeloCertificado', { nome }, { silencioso: true })
      .catch((erro) => { delete modelos[nome]; throw erro; });
  }
  return modelos[nome];
}

/** "08/12/2026" → "12/2026" (data só com mês e ano fica como está). */
function mesAno(s) {
  const d = lerData(s);
  return d ? formatarMesAno(d) : String(s || '').trim();
}

/** Valores dos {{campos}} do certificado de um equipamento da OS. */
function valoresCertificado(os, item, cliente, perfil) {
  const cnpj = String((cliente && cliente.CNPJ) || '').trim();
  return {
    Clinica: os.ClienteNome || '',
    ClinicaCNPJ: !cnpj ? '' : (/^cnpj/i.test(cnpj) ? cnpj : 'CNPJ ' + cnpj),
    Texto: item.Texto || '',
    Data: mesAno(item.Data),
    Validade: validaAteMesAno(item),
    Tecnico: perfil.responsavel || '',
    TecnicoCNPJ: perfil.cnpj ? 'CNPJ ' + String(perfil.cnpj).replace(/^cnpj\s*/i, '') : '',
  };
}

/** Certificado em base64 a partir dos valores (modelo do tipo, assinatura se pedida). */
async function certificado(tipo, valores, assinar, titulo) {
  const [pm, m, assinatura] = await Promise.all([pdfMake(), modeloCertificado(modeloDoTipo(tipo)), assinar ? imagem('assinatura') : '']);
  // O texto do certificado sai sempre em negrito (pedido do usuário), qualquer que seja o modelo.
  const modelo = { ...m.modelo, campos: (m.modelo.campos || []).map((c) => (/\{\{Texto\}\}/.test(c.texto) ? { ...c, negrito: true } : c)) };
  return pm.createPdf(definicaoCertificado(modelo, { valores, fundo: m.fundo, assinatura, titulo })).getBase64();
}

/** Equipamentos da OS que têm certificado: os que renovam a validade e cujo tipo gera certificado. */
export function itensComCertificado(c) {
  return c.itens.filter(({ item, equipamento }) => equipamento && marcado(item.RenovaValidade) && dados.geraCertificado(equipamento.Tipo));
}

/** O que vai em cada certificado (o que a impressão compara). */
function dadosCertificado(c, item, equipamento) {
  return {
    valores: valoresCertificado(c.os, item, dados.cliente(c.os.ClienteID), dados.perfil()),
    modelo: modeloDoTipo(equipamento.Tipo), assinado: marcado(item.Assinado), tipo: equipamento.Tipo, numero: c.os.Numero,
  };
}

/**
 * Certificados da OS: { pdfs: { idDoItem: base64 }, impressoes: { idDoItem: impressão } }.
 * Um que falhar fica de fora (o backend avisa que não foi gerado).
 */
export async function certificadosDaOS(id) {
  const c = dados.osCompleta(id);
  if (!c) throw new Error('OS não encontrada.');
  const pdfs = {};
  const impressoes = {};
  for (const { item, equipamento } of itensComCertificado(c)) {
    const d = dadosCertificado(c, item, equipamento);
    try {
      pdfs[item.ID] = await certificado(equipamento.Tipo, d.valores, d.assinado, 'Certificado ' + equipamento.Tipo + ' - OS ' + c.os.Numero);
      impressoes[item.ID] = impressao(d);
    } catch (erro) {
      console.error('Certificado', item.ID, erro);
    }
  }
  return { pdfs, impressoes };
}

// ---------- Impressões: o PDF gerado ainda bate com os dados atuais? ----------

const META = new Set(['CriadoEm', 'AtualizadoEm', 'ExcluidoEm', 'ExcluidoComCliente', 'OsLink', 'OsImpressao', 'CertificadoLink',
  'CertificadoImpressao', 'ConcluidaEm', 'Situacao', 'FormaPagamento', 'Origem']);
const semMeta = (r) => Object.fromEntries(Object.entries(r || {}).filter(([k]) => !META.has(k)));
const so = (r, campos) => Object.fromEntries(campos.map((k) => [k, (r || {})[k] ?? '']));

/** O que vai na via da OS (sem a data de emissão nem as imagens do Perfil). */
function dadosVia(c) {
  return {
    os: semMeta(c.os),
    itens: c.itens.map(({ item, procs, equipamento }) => ({
      item: semMeta(item), procs: procs.map(semMeta),
      equipamento: so(equipamento, ['Tipo', 'Marca', 'Modelo', 'NumeroSerie']),
      certificado: !!(equipamento && dados.geraCertificado(equipamento.Tipo)),
    })),
    gerais: c.gerais.map(semMeta),
    cliente: so(dados.cliente(c.os.ClienteID), ['Nome', 'CNPJ', 'Rua', 'Numero', 'Complemento', 'Bairro', 'Cidade', 'UF', 'CEP']),
    perfil: dados.perfil(),
  };
}

export const impressaoVia = (c) => impressao(dadosVia(c));

/**
 * Situação dos arquivos de uma OS (c = dados.osCompleta): via desatualizada? algum certificado desatualizado?
 * Sem impressão guardada (PDF antigo ou importado) não há como saber: não avisa.
 */
export function arquivosDesatualizados(c) {
  if (ehImportada(c.os)) return { via: false, certificados: false };
  const via = !!(c.os.OsLink && c.os.OsImpressao && c.os.OsImpressao !== impressaoVia(c));
  const com = itensComCertificado(c);
  const certificados = com.some(({ item, equipamento }) => item.CertificadoLink && item.CertificadoImpressao
    && item.CertificadoImpressao !== impressao(dadosCertificado(c, item, equipamento)))
    // equipamento que passou a ter certificado (ou deixou de ter) depois da geração
    || (com.some(({ item }) => item.CertificadoImpressao) && (com.some(({ item }) => !item.CertificadoLink)
      || c.itens.some(({ item }) => item.CertificadoLink && !com.some((x) => x.item.ID === item.ID))));
  return { via, certificados };
}

/** Parâmetros de gerarViaOS: a via em PDF e a impressão dos dados, com o carregando na tela. */
export async function paramsVia(id) {
  mostrarCarregando();
  try {
    const c = dados.osCompleta(id);
    if (!c) throw new Error('OS não encontrada.');
    return { id, pdf: await pdfDaOS(id), impressao: impressaoVia(c) };
  } finally {
    esconderCarregando();
  }
}

/** Parâmetros de gerarCertificadosOS: os certificados em PDF e suas impressões, com o carregando na tela. */
export async function paramsCertificados(id) {
  mostrarCarregando();
  try {
    const { pdfs, impressoes } = await certificadosDaOS(id);
    return { id, certificados: pdfs, impressoes };
  } finally {
    esconderCarregando();
  }
}
