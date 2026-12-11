/**
 * PDFs da OS: o app monta a OS em PDF e os certificados (pdfmake) e manda em base64; aqui eles só são
 * conferidos e guardados na pasta de PDFs. O modelo do certificado (arte e posições) fica no Drive e é
 * entregue ao app pela ação modeloCertificado: nada dele vai para o repositório.
 *
 * Propriedades do Script usadas (ver Configurar.js, fora do repositório):
 *   LOGO         id da imagem do logo (opcional; trocada pela tela Perfil)
 *   ASSINATURA   id da imagem PNG da assinatura (fundo transparente)
 *   PASTA_PDFS   pasta do Drive onde ficam os PDFs gerados
 *   MODELOS_PDF  JSON { "Autoclave": { "modelo": idDoJson, "fundo": idDaImagem }, "Genérico": {...} }
 */

function propriedades() {
  return PropertiesService.getScriptProperties();
}

function pastaPdfs() {
  return DriveApp.getFolderById(propriedades().getProperty('PASTA_PDFS'));
}

/** Modelo de certificado ('Autoclave' ou 'Genérico'): o JSON com as posições e a imagem de fundo. */
function modeloCertificado(nome) {
  const modelos = JSON.parse(propriedades().getProperty('MODELOS_PDF') || '{}');
  const m = modelos[nome];
  if (!m) throw new Error('Sem o modelo de certificado "' + nome + '".');
  const modelo = JSON.parse(DriveApp.getFileById(m.modelo).getBlob().getDataAsString('UTF-8'));
  const fundo = DriveApp.getFileById(m.fundo).getBlob();
  return {
    nome: nome,
    modelo: modelo,
    fundo: 'data:' + fundo.getContentType() + ';base64,' + Utilities.base64Encode(fundo.getBytes()),
  };
}

/** Confere o base64 recebido do app (precisa ser um PDF de até 10 MB) e devolve os bytes. */
function bytesDoPdf(base64) {
  if (!base64) throw new Error('o PDF não foi gerado no aparelho');
  const bytes = Utilities.base64Decode(String(base64));
  const inicio = bytes.slice(0, 5).map(function (b) { return String.fromCharCode(b & 0xFF); }).join('');
  if (inicio !== '%PDF-') throw new Error('o arquivo recebido não é um PDF');
  if (bytes.length > 10 * 1024 * 1024) throw new Error('o PDF passou de 10 MB');
  return bytes;
}

/** Certificado de um equipamento da OS, gerado no app: só é guardado. Devolve o link. */
function guardarPdfCertificado(item, os, equipamento, base64) {
  const bytes = bytesDoPdf(base64);
  const nome = 'Certificado | ' + os.ClienteNome + ' | ' + equipamento.Tipo + ' | ' + mesAno(item.Data)
    + (item.ValidaAte ? ' - ' + mesAno(item.ValidaAte) : '') + ' | OS ' + os.Numero;
  return pastaPdfs().createFile(Utilities.newBlob(bytes, 'application/pdf', nome + '.pdf')).getUrl();
}

/**
 * Ordem de serviço em PDF: o app monta o arquivo (pdfmake, página única de largura de celular) e manda em
 * base64; aqui ele só é conferido e guardado na pasta de PDFs. Devolve o link.
 */
function guardarPdfOS(os, base64) {
  const bytes = bytesDoPdf(base64);
  const nome = 'OS ' + os.Numero + ' | ' + os.ClienteNome + ' | ' + os.DataExpedicao;
  return pastaPdfs().createFile(Utilities.newBlob(bytes, 'application/pdf', nome + '.pdf')).getUrl();
}

/** Id do arquivo a partir do link do Drive (…/d/ID/… ou …?id=ID…). */
function idDoLink(link) {
  const m = String(link || '').match(/\/d\/([\w-]{20,})/) || String(link || '').match(/[?&]id=([\w-]{20,})/);
  if (!m) throw new Error('Link de arquivo inválido.');
  return m[1];
}

/** Lixeira do Drive só para PDFs da pasta do app (os PDFs antigos importados nunca vão). */
function mandarParaLixeira(link) {
  try {
    const arquivo = DriveApp.getFileById(idDoLink(link));
    const pasta = propriedades().getProperty('PASTA_PDFS');
    const pais = arquivo.getParents();
    while (pais.hasNext()) {
      if (pais.next().getId() === pasta) {
        arquivo.setTrashed(true);
        return true;
      }
    }
  } catch (erro) {
    console.error('Lixeira', link, erro && erro.stack);
  }
  return false;
}

/** Tira da lixeira do Drive um PDF da pasta do app. Devolve false se o arquivo não existe mais. */
function tirarDaLixeira(link) {
  try {
    const arquivo = DriveApp.getFileById(idDoLink(link));
    if (arquivo.isTrashed()) arquivo.setTrashed(false);
    return true;
  } catch (erro) {
    console.error('Restaurar PDF', link, erro && erro.stack);
    return false;
  }
}

/** PDF da OS ('os') ou de um certificado ('certificado', com itemId) em base64, para o app compartilhar o arquivo. */
function pdfEmBase64(osId, qual, itemId) {
  const atual = lerOS(osId);
  let link = atual.os.OsLink;
  let nome = 'OS ' + atual.os.Numero + ' - ' + atual.os.ClienteNome;
  if (qual === 'certificado') {
    const item = atual.itens.filter(function (i) { return i.ID === itemId; })[0];
    if (!item) throw new Error('Equipamento da OS não encontrado.');
    const e = acharPorId(lerTabela(ABA.equipamentos), item.EquipamentoID);
    link = item.CertificadoLink;
    nome = 'Certificado ' + e.Tipo + ' OS ' + atual.os.Numero + ' - ' + atual.os.ClienteNome;
  }
  if (!link) throw new Error('Este PDF ainda não existe.');
  const blob = DriveApp.getFileById(idDoLink(link)).getBlob();
  return {
    nome: nome.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120) + '.pdf',
    base64: Utilities.base64Encode(blob.getBytes()),
  };
}

