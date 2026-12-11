/**
 * Migração para as ordens de serviço (roda uma vez por planilha, pela ação migrarOS).
 *
 * - Cria as abas OS, OS Equipamentos, OS Procedimentos e Procedimentos, se não existirem.
 * - Acrescenta em Equipamentos as colunas Tensao, FabricacaoAno e FabricacaoMes.
 * - Cada manutenção da aba Manutenções vira uma OS concluída com 1 equipamento e 1 procedimento "Serviço"
 *   (com o valor antigo). Manutenções do mesmo cliente com o mesmo número de OS viram uma OS só.
 * - A aba Manutenções fica como estava (cópia de segurança); o app deixa de usá-la.
 * Recusa rodar de novo se a aba OS já tiver linhas.
 */

const CABECALHOS = {
  OS: ['ID', 'Numero', 'ClienteID', 'ClienteNome', 'Situacao', 'Tipos', 'DataExpedicao', 'Desconto', 'FormaPagamento',
    'Paga', 'QuemAcompanhou', 'Observacoes', 'Total', 'OsLink', 'ConcluidaEm', 'Origem', 'CriadoEm', 'AtualizadoEm',
    'ExcluidoEm', 'ExcluidoComCliente', 'OsImpressao'],
  'OS Equipamentos': ['ID', 'OSID', 'EquipamentoID', 'Data', 'RenovaValidade', 'ValidadeMeses', 'ValidaAte',
    'GarantiaMeses', 'GarantiaAte', 'DefeitoRelatado', 'Observacao', 'Assinado', 'Texto', 'ValorCustomizado',
    'CertificadoLink', 'Ordem', 'CertificadoImpressao'],
  'OS Procedimentos': ['ID', 'OSID', 'ItemID', 'ProcedimentoID', 'Nome', 'Descricao', 'Quantidade', 'Unidade',
    'ValorUnitario', 'Ordem', 'GarantiaMeses', 'GarantiaAte', 'ValidadeMeses'],
  Procedimentos: ['ID', 'Nome', 'Tipo', 'Unidade', 'ValorPadrao', 'DescricaoPadrao', 'Ativo', 'CriadoEm', 'AtualizadoEm',
    'GarantiaPadraoMeses', 'ValidadePadraoMeses'],
};

// Procedimentos gerais citados pelo técnico, sem valor padrão (ele define os valores na tela Ajustes).
const PROCEDIMENTOS_INICIAIS = [
  ['Deslocamento', 'km'], ['Visita', 'vez'], ['Retirada de equipamento', 'vez'], ['Manuseio', 'vez'], ['Estacionamento', 'vez'],
];

function criarAbaSeFaltar(nome) {
  const planilha = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = planilha.getSheetByName(nome);
  if (sheet) return false;
  sheet = planilha.insertSheet(nome);
  const cab = CABECALHOS[nome];
  sheet.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  return true;
}

function acrescentarColunas(nomeAba, colunas) {
  const sheet = aba(nomeAba);
  const cab = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  colunas.filter(function (c) { return cab.indexOf(c) < 0; }).forEach(function (c) {
    const col = sheet.getLastColumn() + 1;
    sheet.getRange(1, col).setValue(c).setFontWeight('bold');
    sheet.getRange(2, col, Math.max(1, sheet.getMaxRows() - 1), 1).setNumberFormat('@');
  });
}

function migrarParaOS() {
  return comTrava(function () {
    Object.keys(CABECALHOS).forEach(criarAbaSeFaltar);
    acrescentarColunas(ABA.equipamentos, ['Tensao', 'FabricacaoAno', 'FabricacaoMes']);
    const tabOS = lerTabela(ABA.os);
    if (tabOS.linhas.length) throw new Error('A migração já foi feita: a aba OS tem linhas.');

    const tabCat = lerTabela(ABA.procedimentos);
    if (!tabCat.linhas.length) {
      const ids = proximosIds(tabCat, ABA.procedimentos, PROCEDIMENTOS_INICIAIS.length);
      inserirLinhas(tabCat, PROCEDIMENTOS_INICIAIS.map(function (p, i) {
        return { ID: ids[i], Nome: p[0], Tipo: '', Unidade: p[1], ValorPadrao: '', DescricaoPadrao: '', Ativo: 'TRUE', CriadoEm: agora(), AtualizadoEm: '' };
      }));
    }

    const manut = lerTabela(ABA.manutencoes).linhas;
    // Agrupa por cliente + número da OS (sem número, cada manutenção é uma OS).
    const grupos = [];
    const porChave = {};
    manut.forEach(function (m) {
      const chave = m.OS ? m.ClienteID + '|' + m.OS : '';
      if (chave && porChave[chave]) { porChave[chave].push(m); return; }
      const g = [m];
      grupos.push(g);
      if (chave) porChave[chave] = g;
    });

    const idsOS = proximosIds(tabOS, ABA.os, grupos.length);
    const tabItens = lerTabela(ABA.osItens);
    const idsItens = proximosIds(tabItens, ABA.osItens, manut.length);
    const tabProcs = lerTabela(ABA.osProcedimentos);
    const idsProcs = proximosIds(tabProcs, ABA.osProcedimentos, manut.length);
    const linhasOS = [];
    const linhasItens = [];
    const linhasProcs = [];
    let n = 0;
    grupos.forEach(function (g, gi) {
      const m0 = g[0];
      let total = 0;
      g.forEach(function (m, i) {
        const valor = m.Valor === '' || m.Valor === null ? 0 : Number(m.Valor) || 0;
        total += valor;
        linhasItens.push({
          ID: idsItens[n], OSID: idsOS[gi], EquipamentoID: m.EquipamentoID, Data: m.Data,
          RenovaValidade: (parseInt(m.ValidadeMeses, 10) || 0) > 0 ? 'TRUE' : 'FALSE',
          ValidadeMeses: m.ValidadeMeses, ValidaAte: m.ValidaAte, GarantiaMeses: m.GarantiaMeses, GarantiaAte: m.GarantiaAte,
          DefeitoRelatado: '', Observacao: m.Observacao, Assinado: m.Assinado, Texto: m.Texto, ValorCustomizado: '',
          CertificadoLink: m.CertificadoLink || m.PdfLink || '', Ordem: String(i + 1),
        });
        linhasProcs.push({
          ID: idsProcs[n], OSID: idsOS[gi], ItemID: idsItens[n], ProcedimentoID: '', Nome: 'Serviço', Descricao: '',
          Quantidade: 1, Unidade: 'vez', ValorUnitario: valor, Ordem: String(i + 1),
        });
        n++;
      });
      linhasOS.push({
        ID: idsOS[gi], Numero: m0.OS, ClienteID: m0.ClienteID, ClienteNome: m0.ClienteNome, Situacao: SITUACAO.concluida,
        Tipos: '', DataExpedicao: m0.Data, Desconto: 0, FormaPagamento: m0.FormaPagamento, Paga: 'FALSE',
        QuemAcompanhou: '', Observacoes: '', Total: total, OsLink: m0.OsLink || '', ConcluidaEm: m0.CriadoEm || agora(),
        Origem: m0.Origem || 'Importado', CriadoEm: m0.CriadoEm || agora(), AtualizadoEm: '',
        ExcluidoEm: m0.ExcluidoEm || '', ExcluidoComCliente: m0.ExcluidoComCliente || '',
      });
    });
    inserirLinhas(tabOS, linhasOS);
    inserirLinhas(tabItens, linhasItens);
    inserirLinhas(tabProcs, linhasProcs);
    return { os: linhasOS.length, equipamentos: linhasItens.length };
  });
}

/**
 * Garantia e validade passam do equipamento para o procedimento (roda uma vez por planilha, pela ação
 * migrarGarantiaValidade; rodar de novo não muda nada).
 * - Acrescenta GarantiaMeses, GarantiaAte e ValidadeMeses em OS Procedimentos e GarantiaPadraoMeses e
 *   ValidadePadraoMeses em Procedimentos.
 * - Cada procedimento de equipamento ainda sem garantia recebe a garantia que estava no equipamento da OS. A validade
 *   (se o equipamento renovava) vai para um procedimento só: o primeiro com "laudo" no nome ou, sem ele, o primeiro.
 *   Procedimentos gerais ficam sem garantia e sem validade.
 * - Procedimentos do catálogo sem padrão ficam com 0 (sem garantia, sem validade).
 * As colunas antigas (garantia e validade padrão em Tipos e Equipamentos) ficam na planilha, sem uso.
 */
function migrarGarantiaValidade() {
  return comTrava(function () {
    acrescentarColunas(ABA.osProcedimentos, ['GarantiaMeses', 'GarantiaAte', 'ValidadeMeses']);
    acrescentarColunas(ABA.procedimentos, ['GarantiaPadraoMeses', 'ValidadePadraoMeses']);
    const itens = {};
    lerTabela(ABA.osItens).linhas.forEach(function (i) { itens[i.ID] = i; });
    const procs = lerTabela(ABA.osProcedimentos);
    // Procedimento que fica com a validade de cada equipamento: o do laudo ou, sem ele, o primeiro.
    const comValidade = {};
    procs.linhas.slice().sort(function (a, b) { return (+a.Ordem || 0) - (+b.Ordem || 0); }).forEach(function (p) {
      if (!p.ItemID) return;
      const atual = comValidade[p.ItemID];
      if (!atual || (!/laudo/i.test(atual.Nome) && /laudo/i.test(p.Nome))) comValidade[p.ItemID] = p;
    });
    let preenchidos = 0;
    if (procs.linhas.length) {
      const cols = ['GarantiaMeses', 'GarantiaAte', 'ValidadeMeses'];
      const valores = procs.linhas.map(function (p) {
        if (p.GarantiaMeses !== '') return cols.map(function (c) { return String(p[c]); });
        preenchidos++;
        const it = p.ItemID ? itens[p.ItemID] : null;
        if (!it) return ['0', '', '0'];
        const renova = String(it.RenovaValidade).toUpperCase() === 'TRUE';
        return [String(parseInt(it.GarantiaMeses, 10) || 0), it.GarantiaAte || '', renova && comValidade[it.ID] === p ? String(parseInt(it.ValidadeMeses, 10) || 0) : '0'];
      });
      const ini = procs.cabecalho.indexOf('GarantiaMeses');
      if (procs.cabecalho.indexOf('GarantiaAte') !== ini + 1 || procs.cabecalho.indexOf('ValidadeMeses') !== ini + 2) {
        throw new Error('Colunas novas de OS Procedimentos fora de ordem.');
      }
      // Grava as 3 colunas de uma vez, da linha 2 à última (linhas sem ID ficam como estão).
      const ultima = procs.sheet.getLastRow();
      const faixa = procs.sheet.getRange(2, ini + 1, ultima - 1, 3);
      const atuais = faixa.getDisplayValues();
      procs.linhas.forEach(function (p, n) { atuais[p._linha - 2] = valores[n]; });
      faixa.setNumberFormat('@').setValues(atuais);
    }
    const cat = lerTabela(ABA.procedimentos);
    let catalogo = 0;
    cat.linhas.forEach(function (p) {
      const campos = {};
      if (p.GarantiaPadraoMeses === '') campos.GarantiaPadraoMeses = '0';
      if (p.ValidadePadraoMeses === '') campos.ValidadePadraoMeses = '0';
      if (Object.keys(campos).length) { atualizarCampos(cat, p, campos); catalogo++; }
    });
    return { procedimentosDaOS: preenchidos, catalogo: catalogo };
  });
}
