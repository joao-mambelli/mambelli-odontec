/**
 * Leitura e gravação nas abas pelo nome da coluna (cabeçalho da linha 1).
 * Todas as colunas são gravadas como texto, menos as de valor e quantidade (números).
 */

const ABA = {
  clientes: 'Clientes',
  equipamentos: 'Equipamentos',
  manutencoes: 'Manutenções',
  tipos: 'Tipos',
  config: 'Config',
  os: 'OS',
  osItens: 'OS Equipamentos',
  osProcedimentos: 'OS Procedimentos',
  procedimentos: 'Procedimentos',
};

const PREFIXO_ID = {
  Clientes: 'C', Equipamentos: 'E', 'Manutenções': 'R', OS: 'O', 'OS Equipamentos': 'I', 'OS Procedimentos': 'P', Procedimentos: 'K',
};
const FORMATO_VALOR = '"R$" #,##0.00';
const FORMATO_NUMERO = '0.##';

// Colunas numéricas de cada aba (o Valor da aba Config é texto).
const NUMERICAS = {
  'Manutenções': { Valor: FORMATO_VALOR },
  OS: { Desconto: FORMATO_VALOR, Total: FORMATO_VALOR },
  'OS Equipamentos': { ValorCustomizado: FORMATO_VALOR },
  'OS Procedimentos': { Quantidade: FORMATO_NUMERO, ValorUnitario: FORMATO_VALOR },
  Procedimentos: { ValorPadrao: FORMATO_VALOR },
};

function ehNumerica(nomeAba, campo) {
  return !!(NUMERICAS[nomeAba] && NUMERICAS[nomeAba][campo]);
}

function formatoDe(nomeAba, campo) {
  return ehNumerica(nomeAba, campo) ? NUMERICAS[nomeAba][campo] : '@';
}

function aba(nome) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nome);
  if (!sheet) throw new Error('Aba não encontrada: ' + nome);
  return sheet;
}

/** Lê a aba inteira: { sheet, cabecalho, linhas: [{ _linha, campo: valor }] }. */
function lerTabela(nome) {
  const sheet = aba(nome);
  const ultimaLinha = sheet.getLastRow();
  const ultimaColuna = sheet.getLastColumn();
  const cabecalho = sheet.getRange(1, 1, 1, ultimaColuna).getDisplayValues()[0];
  const linhas = [];
  if (ultimaLinha > 1) {
    const intervalo = sheet.getRange(2, 1, ultimaLinha - 1, ultimaColuna);
    const brutos = intervalo.getValues();
    const textos = intervalo.getDisplayValues();
    textos.forEach(function (texto, i) {
      if (!texto[0]) return; // linha sem ID
      const registro = { _linha: i + 2 };
      cabecalho.forEach(function (campo, c) {
        if (!campo) return;
        registro[campo] = ehNumerica(nome, campo) ? brutos[i][c] : texto[c];
      });
      linhas.push(registro);
    });
  }
  return { nome: nome, sheet: sheet, cabecalho: cabecalho, linhas: linhas };
}

function semLinha(registro) {
  const copia = {};
  Object.keys(registro).forEach(function (k) { if (k !== '_linha') copia[k] = registro[k]; });
  return copia;
}

function acharPorId(tabela, id) {
  const registro = tabela.linhas.filter(function (r) { return r.ID === id; })[0];
  if (!registro) throw new Error('Registro não encontrado: ' + id);
  return registro;
}

function proximoId(tabela, nome) {
  let maior = 0;
  tabela.linhas.forEach(function (r) {
    const n = parseInt(String(r.ID).replace(/\D/g, ''), 10);
    if (n > maior) maior = n;
  });
  return PREFIXO_ID[nome] + String(maior + 1).padStart(4, '0');
}

/** Acrescenta uma linha no fim da aba. */
function inserirLinha(tabela, registro) {
  const linha = tabela.sheet.getLastRow() + 1;
  const valores = tabela.cabecalho.map(function (campo) {
    const v = registro[campo];
    return v === undefined || v === null ? '' : v;
  });
  const formatos = tabela.cabecalho.map(function (campo) { return formatoDe(tabela.nome, campo); });
  const intervalo = tabela.sheet.getRange(linha, 1, 1, valores.length);
  intervalo.setNumberFormats([formatos]);
  intervalo.setValues([valores.map(function (v, c) {
    return ehNumerica(tabela.nome, tabela.cabecalho[c]) ? v : String(v);
  })]);
  registro._linha = linha;
  return registro;
}

/** Grava só os campos informados de um registro já existente. */
function atualizarCampos(tabela, registro, campos) {
  Object.keys(campos).forEach(function (campo) {
    const c = tabela.cabecalho.indexOf(campo);
    if (c < 0) throw new Error('Coluna não encontrada: ' + campo);
    const celula = tabela.sheet.getRange(registro._linha, c + 1);
    const v = campos[campo] === undefined || campos[campo] === null ? '' : campos[campo];
    if (ehNumerica(tabela.nome, campo)) {
      celula.setNumberFormat(formatoDe(tabela.nome, campo)).setValue(v);
    } else {
      celula.setNumberFormat('@').setValue(String(v));
    }
    registro[campo] = v;
  });
}

/** Config: { Chave: Valor } e a linha de cada chave. */
function lerConfig() {
  const tabela = lerTabela(ABA.config);
  const valores = {};
  tabela.linhas.forEach(function (r) { valores[r.Chave] = r.Valor; });
  return { tabela: tabela, valores: valores };
}

function listaConfig(texto) {
  return String(texto || '').split(';').map(function (s) { return s.trim(); }).filter(Boolean);
}

function agora() {
  return Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm');
}

/** Acrescenta várias linhas de uma vez (bem mais rápido que uma por uma). */
function inserirLinhas(tabela, registros) {
  if (!registros.length) return;
  const linha = tabela.sheet.getLastRow() + 1;
  const formatos = tabela.cabecalho.map(function (campo) { return formatoDe(tabela.nome, campo); });
  const valores = registros.map(function (registro) {
    return tabela.cabecalho.map(function (campo) {
      const v = registro[campo];
      if (v === undefined || v === null) return '';
      return ehNumerica(tabela.nome, campo) ? v : String(v);
    });
  });
  const intervalo = tabela.sheet.getRange(linha, 1, registros.length, tabela.cabecalho.length);
  intervalo.setNumberFormats(registros.map(function () { return formatos; }));
  intervalo.setValues(valores);
  registros.forEach(function (r, i) { r._linha = linha + i; });
}

/** Apaga as linhas indicadas (de baixo para cima, para os números não mudarem no caminho). */
function apagarLinhas(tabela, registros) {
  registros.map(function (r) { return r._linha; }).sort(function (a, b) { return b - a; })
    .forEach(function (n) { tabela.sheet.deleteRow(n); });
}

/** Próximos N IDs seguidos de uma aba. */
function proximosIds(tabela, nome, quantos) {
  const primeiro = parseInt(proximoId(tabela, nome).slice(1), 10);
  const ids = [];
  for (let i = 0; i < quantos; i++) ids.push(PREFIXO_ID[nome] + String(primeiro + i).padStart(4, '0'));
  return ids;
}
