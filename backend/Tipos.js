/**
 * Tipos de equipamento (aba Tipos): se geram certificado e o texto modelo. Garantia e validade são dos
 * procedimentos (aba Procedimentos); as colunas antigas ValidadePadraoMeses e GarantiaPadraoMeses ficam sem uso.
 * Todo tipo pode entrar numa OS. O tipo Autoclave usa o modelo de certificado "Autoclave" (tem o espaço do
 * adesivo do teste químico); os outros que geram certificado usam o modelo "Genérico".
 */

const CAMPOS_TEXTO_MODELO = ['[tipo]', '[marca]', '[nº de série]', '[modelo]', '[OS]'];

/** Lê a aba Tipos já convertida: GeraCertificado como booleano e meses como número. */
function lerTipos() {
  return lerTabela(ABA.tipos).linhas.map(tipoDaLinha);
}

function tipoDaLinha(r) {
  return {
    Nome: r.Nome,
    GeraCertificado: String(r.GeraCertificado).toUpperCase() === 'TRUE',
    TextoModelo: r.TextoModelo || '',
  };
}

function acharTipo(nome) {
  const chave = String(nome || '').trim().toLowerCase();
  return lerTipos().filter(function (t) { return t.Nome.toLowerCase() === chave; })[0] || null;
}

/** Garantia em meses: 0 (sem garantia) a 60. */
function garantiaValida(valor) {
  const n = Number(valor);
  if (valor === '' || valor === null || valor === undefined || !Number.isInteger(n) || n < 0 || n > 60) {
    throw new Error('A garantia deve ser "Sem garantia" ou de 1 a 60 meses.');
  }
  return n;
}

/**
 * Cria (sem NomeOriginal) ou edita (com NomeOriginal) um tipo.
 * dados: { NomeOriginal?, Nome, GeraCertificado, TextoModelo }
 */
function salvarTipo(dados) {
  if (!dados) throw new Error('Dados do tipo não enviados.');
  const nome = texto(dados.Nome, 60);
  if (!nome) throw new Error('O nome do tipo é obrigatório.');
  const gera = dados.GeraCertificado === true;
  const textoModelo = texto(dados.TextoModelo, 2000);
  if (gera && !textoModelo) throw new Error('Escreva o texto modelo do certificado.');

  return comTrava(function () {
    const tabela = lerTabela(ABA.tipos);
    const original = dados.NomeOriginal
      ? tabela.linhas.filter(function (r) { return r.Nome === dados.NomeOriginal; })[0] : null;
    if (dados.NomeOriginal && !original) throw new Error('Tipo não encontrado: ' + dados.NomeOriginal);
    const repetido = tabela.linhas.some(function (r) {
      return r !== original && r.Nome.toLowerCase() === nome.toLowerCase();
    });
    if (repetido) throw new Error('Já existe um tipo com esse nome.');
    const campos = {
      Nome: nome,
      GeraCertificado: gera ? 'TRUE' : 'FALSE',
      TextoModelo: textoModelo,
      AtualizadoEm: agora(),
    };
    if (original) {
      if (nome !== original.Nome && contarEquipamentosDoTipo(original.Nome) > 0) {
        throw new Error('O nome não pode mudar: há equipamentos deste tipo.');
      }
      atualizarCampos(tabela, original, campos);
      if (nome !== original.Nome) renomearTipoNosProcedimentos(original.Nome, nome);
      return;
    }
    // A aba Tipos não tem coluna ID: o nome é a chave.
    const linha = tabela.sheet.getLastRow() + 1;
    const valores = tabela.cabecalho.map(function (c) {
      if (c === 'CriadoEm') return agora();
      return campos[c] === undefined ? '' : String(campos[c]);
    });
    const intervalo = tabela.sheet.getRange(linha, 1, 1, valores.length);
    intervalo.setNumberFormat('@');
    intervalo.setValues([valores]);
  });
}

/** Exclui o tipo (a linha sai da aba): só se nenhum equipamento, nem excluído, usa o tipo. */
function excluirTipo(nome) {
  return comTrava(function () {
    const tabela = lerTabela(ABA.tipos);
    const registro = tabela.linhas.filter(function (r) { return r.Nome === nome; })[0];
    if (!registro) throw new Error('Tipo não encontrado: ' + nome);
    if (contarEquipamentosDoTipo(nome) > 0) throw new Error('Só dá para excluir um tipo sem equipamentos cadastrados.');
    tabela.sheet.deleteRow(registro._linha);
    excluirProcedimentosDoTipo(nome);
  });
}

function contarEquipamentosDoTipo(nome) {
  return lerTabela(ABA.equipamentos).linhas.filter(function (e) { return e.Tipo === nome; }).length;
}
