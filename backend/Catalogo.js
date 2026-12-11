/**
 * Catálogo de procedimentos (aba Procedimentos) e perfil da empresa (aba Config + imagens no Drive).
 *
 * Procedimento: Tipo vazio = geral (aparece na OS, fora dos equipamentos); com um tipo ("Autoclave")
 * = aparece nos equipamentos desse tipo. Não se exclui: desativa (Ativo = FALSE), para as OS antigas não perderem a referência.
 */

/**
 * dados: { ID?, Nome, Tipo ('' = geral), Unidade, ValorPadrao, DescricaoPadrao, GarantiaPadraoMeses,
 *          ValidadePadraoMeses, Ativo }
 * Garantia e validade são do procedimento (não do equipamento): o padrão fica aqui e pode mudar na OS.
 * Validade só vale para procedimentos de equipamento (ex.: Emissão de laudo); nos gerais é sempre 0.
 */
function salvarProcedimento(dados) {
  if (!dados) throw new Error('Dados do procedimento não enviados.');
  const nome = texto(dados.Nome, 120);
  if (!nome) throw new Error('O nome do procedimento é obrigatório.');
  const unidade = UNIDADES.indexOf(dados.Unidade) >= 0 ? dados.Unidade : 'vez';
  const tipo = texto(dados.Tipo, 120);
  if (tipo && !lerTipos().some(function (t) { return t.Nome === tipo; })) throw new Error('Tipo de equipamento desconhecido: ' + tipo);
  const campos = {
    Nome: nome,
    Tipo: tipo,
    Unidade: unidade,
    ValorPadrao: lerValor(dados.ValorPadrao),
    DescricaoPadrao: texto(dados.DescricaoPadrao, 500),
    GarantiaPadraoMeses: String(garantiaValida(vazioZero(dados.GarantiaPadraoMeses))),
    ValidadePadraoMeses: String(tipo ? mesesValidos(vazioZero(dados.ValidadePadraoMeses)) : 0),
    Ativo: dados.Ativo === false ? 'FALSE' : 'TRUE',
    AtualizadoEm: agora(),
  };
  return comTrava(function () {
    const tabela = lerTabela(ABA.procedimentos);
    // Onde aparece (geral ou o tipo) é definido ao cadastrar e não muda depois.
    const registro = dados.ID ? acharPorId(tabela, dados.ID) : null;
    if (registro) {
      campos.Tipo = registro.Tipo;
      campos.ValidadePadraoMeses = String(registro.Tipo ? mesesValidos(vazioZero(dados.ValidadePadraoMeses)) : 0);
    }
    const mesmoNome = tabela.linhas.filter(function (p) {
      return p.ID !== dados.ID && p.Nome.toLowerCase() === nome.toLowerCase() && p.Tipo === campos.Tipo;
    });
    if (mesmoNome.length) throw new Error('Já existe um procedimento com esse nome no mesmo lugar.');
    if (registro) {
      atualizarCampos(tabela, registro, campos);
      return dados.ID;
    }
    const novo = Object.assign({ ID: proximoId(tabela, ABA.procedimentos), CriadoEm: agora() }, campos);
    inserirLinha(tabela, novo);
    return novo.ID;
  });
}

/** Valor vazio ou ausente vira 0 (sem garantia / sem validade). */
function vazioZero(v) {
  return v === undefined || v === null || v === '' ? 0 : v;
}

/** Quando um tipo (sem equipamentos) muda de nome, os procedimentos dele acompanham. */
function renomearTipoNosProcedimentos(antigo, novo) {
  const tabela = lerTabela(ABA.procedimentos);
  tabela.linhas.forEach(function (p) {
    if (p.Tipo === antigo) atualizarCampos(tabela, p, { Tipo: novo });
  });
}

/** Tipo excluído (sempre sem equipamentos, então nenhuma OS usou os procedimentos dele): os procedimentos dele são apagados de vez. */
function excluirProcedimentosDoTipo(nome) {
  const tabela = lerTabela(ABA.procedimentos);
  const apagar = tabela.linhas.filter(function (p) { return p.Tipo === nome; }).map(function (p) { return p._linha; });
  apagar.sort(function (a, b) { return b - a; }).forEach(function (linha) { tabela.sheet.deleteRow(linha); });
}

// ---------- Perfil ----------

// Chave na aba Config para cada campo do perfil. Tecnico e TecnicoCNPJ já existiam (saem no certificado).
const PERFIL = {
  nome: 'EmpresaNome', cnpj: 'TecnicoCNPJ', responsavel: 'Tecnico', telefone: 'EmpresaTelefone',
  whatsapp: 'EmpresaWhatsApp', email: 'EmpresaEmail', cep: 'EmpresaCEP', rua: 'EmpresaRua', numero: 'EmpresaNumero',
  complemento: 'EmpresaComplemento', bairro: 'EmpresaBairro', cidade: 'EmpresaCidade', uf: 'EmpresaUF',
};

/**
 * O endereço da empresa era um campo só (EmpresaEndereco = "Rua, Nº – Bairro") e a cidade vinha com a UF
 * ("Campinas – SP"). Enquanto o perfil não for salvo de novo, separa os campos a partir do formato antigo.
 */
function separarEnderecoAntigo(perfil, config) {
  const antigo = String(config.EmpresaEndereco || '').trim();
  if (antigo && !perfil.rua && !perfil.numero && !perfil.bairro) {
    const partes = antigo.split(/\s+[–-]\s+/);
    const ruaNum = partes[0];
    perfil.bairro = partes.slice(1).join(' – ');
    const m = ruaNum.match(/^(.*?),\s*([^,]+)$/);
    perfil.rua = m ? m[1].trim() : ruaNum;
    perfil.numero = m ? m[2].trim() : '';
  }
  const cidade = perfil.cidade.match(/^(.*?)\s*[–-]\s*([A-Za-z]{2})$/);
  if (cidade && !perfil.uf) {
    perfil.cidade = cidade[1].trim();
    perfil.uf = cidade[2].toUpperCase();
  }
}

function lerPerfil(config) {
  const perfil = {};
  Object.keys(PERFIL).forEach(function (k) { perfil[k] = config[PERFIL[k]] || ''; });
  // O CNPJ antigo foi gravado como "CNPJ 00.000.000/0000-00"; no perfil aparece só o número.
  perfil.cnpj = perfil.cnpj.replace(/^cnpj\s*/i, '');
  separarEnderecoAntigo(perfil, config);
  const p = propriedades();
  perfil.temLogo = !!p.getProperty('LOGO');
  perfil.temAssinatura = !!p.getProperty('ASSINATURA');
  return perfil;
}

function salvarPerfil(dados) {
  if (!dados) throw new Error('Dados do perfil não enviados.');
  const valores = {};
  Object.keys(PERFIL).forEach(function (k) { valores[PERFIL[k]] = texto(dados[k], 300); });
  if (!valores.EmpresaNome) throw new Error('O nome da empresa é obrigatório.');
  if (!valores.Tecnico) throw new Error('O nome do responsável técnico é obrigatório.');
  if (!valores.TecnicoCNPJ) throw new Error('O CNPJ é obrigatório.');
  valores.TecnicoCNPJ = 'CNPJ ' + valores.TecnicoCNPJ.replace(/^cnpj\s*/i, '');
  valores.EmpresaUF = valores.EmpresaUF.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
  valores.EmpresaEndereco = ''; // formato antigo: os campos separados passam a valer
  return comTrava(function () {
    const config = lerConfig();
    const novas = [];
    Object.keys(valores).forEach(function (chave) {
      const linha = config.tabela.linhas.filter(function (r) { return r.Chave === chave; })[0];
      if (linha) atualizarCampos(config.tabela, linha, { Valor: valores[chave] });
      else novas.push({ Chave: chave, Valor: valores[chave] });
    });
    if (novas.length) {
      const sheet = config.tabela.sheet;
      const colChave = config.tabela.cabecalho.indexOf('Chave');
      const colValor = config.tabela.cabecalho.indexOf('Valor');
      novas.forEach(function (n) {
        const linha = sheet.getLastRow() + 1;
        sheet.getRange(linha, 1, 1, config.tabela.cabecalho.length).setNumberFormat('@');
        sheet.getRange(linha, colChave + 1).setValue(n.Chave);
        sheet.getRange(linha, colValor + 1).setValue(n.Valor);
      });
    }
  });
}

const IMAGENS = { logo: 'LOGO', assinatura: 'ASSINATURA' };

/** Troca o logo ou a assinatura: grava a imagem na pasta do app e guarda o id nas Propriedades. */
function enviarImagem(qual, base64, tipoMime) {
  const prop = IMAGENS[qual];
  if (!prop) throw new Error('Imagem desconhecida.');
  if (['image/png', 'image/jpeg'].indexOf(tipoMime) < 0) throw new Error('Use uma imagem PNG ou JPG.');
  const bytes = Utilities.base64Decode(String(base64 || ''));
  if (!bytes.length || bytes.length > 2 * 1024 * 1024) throw new Error('A imagem precisa ter até 2 MB.');
  const nome = (qual === 'logo' ? 'Logo' : 'Assinatura') + ' (app) ' + agora().replace(/[/:]/g, '-');
  const arquivo = pastaPdfs().createFile(Utilities.newBlob(bytes, tipoMime, nome));
  const p = propriedades();
  const antigo = p.getProperty(prop);
  p.setProperty(prop, arquivo.getId());
  // A imagem antiga só vai para a lixeira se estiver na pasta do app (nunca a original do técnico).
  if (antigo) mandarParaLixeira('https://drive.google.com/file/d/' + antigo + '/view');
}

/** Imagem do perfil em base64 (para mostrar na tela Perfil). */
function imagemPerfil(qual) {
  const id = propriedades().getProperty(IMAGENS[qual] || '');
  if (!id) return { base64: '', tipo: '' };
  const blob = DriveApp.getFileById(id).getBlob();
  return { base64: Utilities.base64Encode(blob.getBytes()), tipo: blob.getContentType() };
}
