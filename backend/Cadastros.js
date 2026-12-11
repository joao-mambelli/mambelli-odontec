/** Leitura geral, clientes, equipamentos e exclusão lógica. */

const FORMAS_PAGAMENTO = ['Pix', 'Dinheiro', 'Cheque', 'Boleto', 'Transferência', 'Cartão de débito', 'Cartão de crédito'];

const CAMPOS_CLIENTE = ['Nome', 'CNPJ', 'WhatsApp', 'Telefone', 'CEP', 'Rua', 'Numero', 'Complemento',
  'Bairro', 'Cidade', 'UF', 'Pagamento', 'Observacoes'];
// Garantia e validade são dos procedimentos: ValidadePadraoMeses e GarantiaPadraoMeses ficam na planilha, sem uso.
const CAMPOS_EQUIPAMENTO = ['ClienteID', 'Tipo', 'Marca', 'Modelo', 'NumeroSerie', 'Observacoes', 'Tensao',
  'FabricacaoAno', 'FabricacaoMes'];
const TENSOES = ['', '127 V', '220 V', 'Bivolt'];

/** Devolve tudo, inclusive os excluídos (o app decide o que mostrar). */
function carregarTudo() {
  const config = lerConfig().valores;
  return {
    clientes: lerTabela(ABA.clientes).linhas.map(semLinha),
    equipamentos: lerTabela(ABA.equipamentos).linhas.map(semLinha),
    os: lerTabela(ABA.os).linhas.map(semLinha),
    osItens: lerTabela(ABA.osItens).linhas.map(semLinha),
    osProcedimentos: lerTabela(ABA.osProcedimentos).linhas.map(semLinha),
    procedimentos: lerTabela(ABA.procedimentos).linhas.map(semLinha),
    tipos: lerTipos(),
    config: config,
    perfil: lerPerfil(config),
    formasPagamento: FORMAS_PAGAMENTO,
    tiposOS: TIPOS_OS,
  };
}

function texto(valor, limite) {
  const s = valor === undefined || valor === null ? '' : String(valor).trim();
  if (s.length > (limite || 500)) throw new Error('Texto longo demais (máximo ' + (limite || 500) + ' caracteres).');
  return s;
}

/** Copia só os campos permitidos, aparando espaços. */
function camposPermitidos(origem, permitidos) {
  const campos = {};
  permitidos.forEach(function (campo) {
    if (origem[campo] !== undefined) campos[campo] = texto(origem[campo], campo.indexOf('Observ') === 0 ? 2000 : 500);
  });
  return campos;
}

function validarPagamento(pagamento) {
  listaConfig(pagamento).forEach(function (forma) {
    if (FORMAS_PAGAMENTO.indexOf(forma) < 0) throw new Error('Forma de pagamento desconhecida: ' + forma);
  });
}

// ---------- Clientes ----------

/** Cria (sem ID) ou edita (com ID) um cliente. Pagamento: "Pix; Boleto" em ordem de preferência. */
function salvarCliente(dados) {
  if (!dados) throw new Error('Dados do cliente não enviados.');
  const campos = camposPermitidos(dados, CAMPOS_CLIENTE);
  if (campos.Pagamento !== undefined) {
    validarPagamento(campos.Pagamento);
    campos.Pagamento = listaConfig(campos.Pagamento).join('; ');
  }
  if (campos.UF !== undefined) campos.UF = campos.UF.toUpperCase();
  return comTrava(function () {
    const tabela = lerTabela(ABA.clientes);
    if (dados.ID) {
      const registro = acharPorId(tabela, dados.ID);
      if (campos.Nome !== undefined && !campos.Nome) throw new Error('O nome do cliente é obrigatório.');
      campos.AtualizadoEm = agora();
      atualizarCampos(tabela, registro, campos);
      // ClienteNome em Manutenções guarda o nome da época (é o que saiu no certificado),
      // por isso não muda quando o cliente é renomeado.
      return semLinha(registro);
    }
    if (!campos.Nome) throw new Error('O nome do cliente é obrigatório.');
    const novo = Object.assign({}, campos, {
      ID: proximoId(tabela, ABA.clientes), CriadoEm: agora(), AtualizadoEm: agora(), ExcluidoEm: '',
    });
    return semLinha(inserirLinha(tabela, novo));
  });
}

/**
 * Exclui o cliente. Se pedido, exclui também os equipamentos e/ou as OS dele,
 * marcando ExcluidoComCliente para que voltem quando o cliente for restaurado.
 * Sem as opções, equipamentos e OS continuam visíveis. (Os PDFs das OS ficam no Drive.)
 */
function excluirCliente(id, comEquipamentos, comOS) {
  return comTrava(function () {
    const clientes = lerTabela(ABA.clientes);
    const cliente = acharPorId(clientes, id);
    if (cliente.ExcluidoEm) throw new Error('Este cliente já está excluído.');
    const quando = agora();
    atualizarCampos(clientes, cliente, { ExcluidoEm: quando });
    if (comEquipamentos) excluirJunto(ABA.equipamentos, id, quando);
    if (comOS) excluirJunto(ABA.os, id, quando);
  });
}

function excluirJunto(nomeAba, clienteId, quando) {
  const tabela = lerTabela(nomeAba);
  tabela.linhas.forEach(function (r) {
    if (r.ClienteID === clienteId && !r.ExcluidoEm) {
      atualizarCampos(tabela, r, { ExcluidoEm: quando, ExcluidoComCliente: clienteId });
    }
  });
}

/** Restaura o cliente e só o que foi excluído junto com ele. */
function restaurarCliente(id) {
  return comTrava(function () {
    const clientes = lerTabela(ABA.clientes);
    const cliente = acharPorId(clientes, id);
    atualizarCampos(clientes, cliente, { ExcluidoEm: '', AtualizadoEm: agora() });
    [ABA.equipamentos, ABA.os].forEach(function (nomeAba) {
      const tabela = lerTabela(nomeAba);
      tabela.linhas.forEach(function (r) {
        if (r.ExcluidoComCliente === id) atualizarCampos(tabela, r, { ExcluidoEm: '', ExcluidoComCliente: '' });
      });
    });
  });
}

// ---------- Equipamentos ----------

function salvarEquipamento(dados) {
  if (!dados) throw new Error('Dados do equipamento não enviados.');
  const campos = camposPermitidos(dados, CAMPOS_EQUIPAMENTO);
  if (campos.Tensao !== undefined && TENSOES.indexOf(campos.Tensao) < 0) throw new Error('Tensão inválida.');
  validarFabricacao(campos);
  return comTrava(function () {
    const tabela = lerTabela(ABA.equipamentos);
    if (campos.ClienteID !== undefined) acharPorId(lerTabela(ABA.clientes), campos.ClienteID);
    if (dados.ID) {
      const registro = acharPorId(tabela, dados.ID);
      if (campos.Tipo !== undefined && campos.Tipo !== registro.Tipo) {
        throw new Error('O tipo do equipamento não pode ser alterado depois do cadastro.');
      }
      campos.AtualizadoEm = agora();
      atualizarCampos(tabela, registro, campos);
      return semLinha(registro);
    }
    if (!campos.ClienteID) throw new Error('Escolha o cliente do equipamento.');
    const tipo = acharTipo(campos.Tipo);
    if (!tipo) throw new Error('Tipo de equipamento inválido.');
    campos.Tipo = tipo.Nome;
    const novo = Object.assign({}, campos, {
      ID: proximoId(tabela, ABA.equipamentos), CriadoEm: agora(), AtualizadoEm: agora(), ExcluidoEm: '', ExcluidoComCliente: '',
    });
    return semLinha(inserirLinha(tabela, novo));
  });
}

/** Data de fabricação: ano (1950 até o ano que vem) e mês opcional; mês sem ano não vale. */
function validarFabricacao(campos) {
  const ano = campos.FabricacaoAno;
  const mes = campos.FabricacaoMes;
  if (ano !== undefined && ano !== '') {
    const n = Number(ano);
    const limite = new Date().getFullYear() + 1;
    if (!Number.isInteger(n) || n < 1950 || n > limite) throw new Error('Ano de fabricação inválido.');
  }
  if (mes !== undefined && mes !== '') {
    const n = Number(mes);
    if (!Number.isInteger(n) || n < 1 || n > 12) throw new Error('Mês de fabricação inválido.');
    if (ano === undefined || ano === '') throw new Error('Informe o ano de fabricação junto com o mês.');
    campos.FabricacaoMes = String(n).padStart(2, '0');
  }
}

function mesesValidos(valor) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 0 || n > 60) throw new Error('Validade deve ser de 0 a 60 meses.');
  return n;
}

// ---------- Exclusão lógica individual (equipamento) ----------

function marcarExclusao(nomeAba, id, excluir) {
  return comTrava(function () {
    const tabela = lerTabela(nomeAba);
    const registro = acharPorId(tabela, id);
    atualizarCampos(tabela, registro, excluir
      ? { ExcluidoEm: agora(), ExcluidoComCliente: '' }
      : { ExcluidoEm: '', ExcluidoComCliente: '' });
  });
}
