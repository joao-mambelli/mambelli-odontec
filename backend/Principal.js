/**
 * Backend do app de ordens de serviço e certificados.
 *
 * O app (PWA) faz POST com corpo JSON em texto puro (Content-Type text/plain, para não
 * disparar o preflight de CORS): { chave, acao, ...parâmetros }.
 * Resposta: { ok: true, dados } ou { ok: false, erro }.
 *
 * Nada de segredo neste código: a chave e os IDs de pastas e modelos ficam nas
 * Propriedades do Script (ver Configurar.js).
 */

const ACOES = {
  carregar: function () { return carregarTudo(); },
  salvarCliente: function (p) { salvarCliente(p.cliente); return carregarTudo(); },
  excluirCliente: function (p) { excluirCliente(p.id, p.equipamentos === true, p.os === true); return carregarTudo(); },
  restaurarCliente: function (p) { restaurarCliente(p.id); return carregarTudo(); },
  salvarEquipamento: function (p) { salvarEquipamento(p.equipamento); return carregarTudo(); },
  excluirEquipamento: function (p) { marcarExclusao(ABA.equipamentos, p.id, true); return carregarTudo(); },
  restaurarEquipamento: function (p) { marcarExclusao(ABA.equipamentos, p.id, false); return carregarTudo(); },
  abrirOS: function (p) { return abrirOS(p.os); },
  salvarOS: function (p) { return salvarOS(p.os); },
  concluirOS: function (p) { return concluirOS(p.id, p.pdf, p.certificados); },
  reabrirOS: function (p) { reabrirOS(p.id); return carregarTudo(); },
  marcarPagaOS: function (p) { return marcarPagaOS(p.id, p.paga === true, p.forma, p.pdf); },
  excluirOS: function (p) { excluirOS(p.id); return carregarTudo(); },
  restaurarOS: function (p) { return restaurarOS(p.id, p.pdf, p.certificados); },
  gerarPdfsOS: function (p) { return gerarPdfsDeNovo(p.id, p.pdf, p.certificados); },
  gerarViaOS: function (p) { return gerarViaOS(p.id, p.pdf, p.impressao); },
  gerarCertificadosOS: function (p) { return gerarCertificadosOS(p.id, p.certificados, p.impressoes); },
  pdfBase64: function (p) { return pdfEmBase64(p.id, p.qual, p.itemId); },
  salvarTipo: function (p) { salvarTipo(p.tipo); return carregarTudo(); },
  excluirTipo: function (p) { excluirTipo(p.nome); return carregarTudo(); },
  salvarProcedimento: function (p) { const id = salvarProcedimento(p.procedimento); return { tudo: carregarTudo(), id: id }; },
  salvarPerfil: function (p) { salvarPerfil(p.perfil); return carregarTudo(); },
  enviarImagem: function (p) { enviarImagem(p.qual, p.base64, p.tipo); return carregarTudo(); },
  imagemPerfil: function (p) { return imagemPerfil(p.qual); },
  modeloCertificado: function (p) { return modeloCertificado(String(p.nome || '')); },
  migrarOS: function () { return migrarParaOS(); },
  migrarGarantiaValidade: function () { return migrarGarantiaValidade(); },
};

function doPost(e) {
  let pedido;
  try {
    pedido = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (erro) {
    return responder({ ok: false, erro: 'Pedido inválido.' });
  }
  if (!chaveConfere(pedido.chave)) {
    return responder({ ok: false, erro: 'Chave inválida.', codigo: 'CHAVE' });
  }
  const acao = ACOES[pedido.acao];
  if (!acao) {
    return responder({ ok: false, erro: 'Ação desconhecida.' });
  }
  try {
    return responder({ ok: true, dados: acao(pedido) });
  } catch (erro) {
    console.error(pedido.acao, erro && erro.stack);
    return responder({ ok: false, erro: (erro && erro.message) || String(erro) });
  }
}

/** GET só diz que o serviço está no ar; não devolve dados. */
function doGet() {
  return responder({ ok: true, servico: 'app-certificados' });
}

function responder(objeto) {
  return ContentService.createTextOutput(JSON.stringify(objeto))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Compara a chave recebida com a das Propriedades sem sair cedo no primeiro caractere diferente. */
function chaveConfere(recebida) {
  const certa = PropertiesService.getScriptProperties().getProperty('CHAVE');
  if (!certa || certa.length < 20 || typeof recebida !== 'string') return false;
  const a = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, recebida);
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, certa);
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a[i] ^ b[i];
  return diferenca === 0;
}

/** Executa fn com a trava do script, para dois pedidos não gravarem ao mesmo tempo. */
function comTrava(fn) {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(30000)) throw new Error('O sistema está ocupado. Tente de novo em instantes.');
  try {
    const resultado = fn();
    SpreadsheetApp.flush();
    return resultado;
  } finally {
    trava.releaseLock();
  }
}
