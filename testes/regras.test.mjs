// Testes das regras puras do app. Rodar com: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as r from '../js/regras.js';

const dia = (d, m, a) => new Date(a, m - 1, d, 12);
const item = (campos) => ({ ID: 'I1', OSID: 'O1', EquipamentoID: 'E1', Data: '', ValidaAte: '', RenovaValidade: 'TRUE', ValorCustomizado: '', ...campos });
const osDe = (campos) => ({ ID: 'O1', Numero: '1', ClienteID: 'C1', Origem: 'App', Tipos: 'Manutenção preventiva', Total: 0, Paga: 'FALSE', Situacao: 'Concluída', ConcluidaEm: '01/01/2026 10:00', ExcluidoEm: '', ...campos });
const serv = (ic, oc = {}) => ({ item: item(ic), os: osDe(oc) });

test('datas: leitura, formatação e mês/ano', () => {
  assert.equal(r.formatarData(r.lerData('05/03/2026')), '05/03/2026');
  assert.equal(r.lerData('31/02/2026'), null);
  assert.equal(r.lerData(''), null);
  assert.equal(r.formatarData(r.lerData('08/12/2026 14:30')), '08/12/2026');
  assert.equal(r.dataIso(r.lerDataIso('2026-12-08')), '2026-12-08');
  assert.equal(r.lerDataIso('2026-02-30'), null);
});

test('validade: mês da manutenção + N meses, como MM/AAAA', () => {
  assert.equal(r.validadeMesAno(dia(15, 3, 2026), 12), '03/2027');
  assert.equal(r.validadeMesAno(dia(31, 1, 2026), 1), '02/2026');
  assert.equal(r.validadeMesAno(dia(8, 12, 2026), 6), '06/2027');
  assert.equal(r.validadeMesAno(dia(10, 11, 2026), 60), '11/2031');
});

test('data do serviço: importadas só com mês e ano', () => {
  assert.equal(r.dataServico(item({ Data: '01/08/2024' }), osDe({ Origem: 'Importado' })), '08/2024');
  assert.equal(r.dataServico(item({ Data: '15/03/2026' }), osDe()), '15/03/2026');
  assert.equal(r.validaAteMesAno(item({ ValidaAte: '31/03/2027' })), '03/2027');
  assert.equal(r.validaAteMesAno(item({ ValidaAte: '' })), '');
});

test('status: vencida, vencendo, na validade, sem validade e sem serviço', () => {
  const hoje = dia(8, 12, 2026);
  const st = (validaAte) => r.statusEquipamento([serv({ Data: '01/01/2026', ValidaAte: validaAte })], 30, hoje);
  assert.equal(st('30/11/2026').codigo, 'vencida');
  assert.equal(st('31/12/2026').codigo, 'vencendo');
  assert.equal(st('31/12/2026').dias, 23);
  assert.equal(st('08/12/2026').codigo, 'vencendo'); // vale até o fim do dia
  assert.equal(st('08/12/2026').dias, 0);
  assert.equal(st('07/01/2027').codigo, 'vencendo'); // 30 dias: ainda é alerta
  assert.equal(st('31/01/2027').codigo, 'navalidade');
  assert.equal(st('').codigo, 'semvalidade');
  assert.equal(r.statusEquipamento([], 30, hoje).codigo, 'semservico');
  assert.equal(r.textoDias(0), 'Vence hoje');
  assert.equal(r.textoDias(1), 'Vence amanhã');
  assert.equal(r.textoDias(12), 'Vence em 12 dias');
});

test('status: um serviço que não renova não apaga a validade do anterior', () => {
  const lista = [
    serv({ ID: 'b', Data: '10/06/2026', ValidaAte: '' }, { Numero: '20' }),
    serv({ ID: 'a', Data: '10/01/2026', ValidaAte: '31/01/2027' }, { Numero: '10' }),
  ];
  const s = r.statusEquipamento(lista, 30, dia(8, 12, 2026));
  assert.equal(s.codigo, 'navalidade');
  assert.equal(s.ultima.item.ID, 'b');
  assert.equal(s.renovacao.item.ID, 'a');
});

test('ordem do histórico: data e, no empate, número da OS', () => {
  const a = serv({ ID: 'a', Data: '10/01/2026' }, { Numero: '5' });
  const b = serv({ ID: 'b', Data: '10/01/2026' }, { Numero: '7' });
  const c = serv({ ID: 'c', Data: '11/01/2026' }, { Numero: '1' });
  assert.deepEqual([a, b, c].sort(r.compararServicos).map((x) => x.item.ID), ['c', 'b', 'a']);
});

test('valores da OS: procedimentos, valor customizado, gerais e desconto', () => {
  const procs = [{ Quantidade: 2, ValorUnitario: 80 }, { Quantidade: 1, ValorUnitario: 45.5 }];
  assert.equal(r.valorItem(item(), procs), 205.5);
  assert.equal(r.valorItem(item({ ValorCustomizado: 150 }), procs), 150);
  assert.equal(r.valorProcedimento({ Quantidade: 32.5, ValorUnitario: 1.2 }), 39);
  const t = r.totaisOS([{ item: item(), procs }], [{ Quantidade: 30, ValorUnitario: 1.5 }], 20);
  assert.deepEqual(t, { equipamentos: 205.5, gerais: 45, desconto: 20, total: 230.5 });
  assert.equal(r.totaisOS([], [], 50).total, 0);
});

test('pagamento: paga, pendente e sem cobrança', () => {
  assert.equal(r.pagamentoOS(osDe({ Total: 100 })), 'pendente');
  assert.equal(r.pagamentoOS(osDe({ Total: 100, Paga: 'TRUE' })), 'paga');
  assert.equal(r.pagamentoOS(osDe({ Total: 0 })), 'semcobranca');
  // Desde a v38 a OS importada segue a mesma regra (não existe mais "não registrado").
  assert.equal(r.pagamentoOS(osDe({ Total: 100, Origem: 'Importado' })), 'pendente');
  assert.equal(r.pagamentoOS(osDe({ Total: 100, Tipos: 'Manutenção corretiva; Garantia' })), 'semcobranca');
});

test('quantidade, tensão e fabricação em texto', () => {
  assert.equal(r.textoQuantidade({ Quantidade: 30, Unidade: 'km' }), '30 km');
  assert.equal(r.textoQuantidade({ Quantidade: 1.5, Unidade: 'hora' }), '1,5 horas');
  assert.equal(r.textoQuantidade({ Quantidade: 1, Unidade: 'vez' }), '');
  assert.equal(r.gravarTensao(true, true), 'Bivolt');
  assert.equal(r.gravarTensao(false, true), '220 V');
  assert.deepEqual(r.lerTensao('Bivolt'), { v127: true, v220: true });
  assert.equal(r.textoFabricacao({ FabricacaoAno: '2019', FabricacaoMes: '3' }), '03/2019');
  assert.equal(r.textoFabricacao({ FabricacaoAno: '2019', FabricacaoMes: '' }), '2019');
});

test('identificação: número de série ou patrimônio', () => {
  assert.deepEqual(r.lerIdentificacao('pat. 6711'), { tipo: 'patrimonio', valor: '6711' });
  assert.deepEqual(r.lerIdentificacao('VT 2388/07'), { tipo: 'ns', valor: 'VT 2388/07' });
  assert.deepEqual(r.lerIdentificacao('patrimônio 12'), { tipo: 'patrimonio', valor: '12' });
  assert.equal(r.gravarIdentificacao('patrimonio', '6711'), 'pat. 6711');
  assert.equal(r.gravarIdentificacao('ns', ' 74769 '), '74769');
  assert.equal(r.gravarIdentificacao('ns', ''), '');
  assert.equal(r.textoIdentificacao('pat. 6711'), 'patrimônio 6711');
  assert.equal(r.textoIdentificacao('74769'), 'n/s 74769');
  assert.equal(r.textoIdentificacao(''), '');
});

test('texto modelo do tipo preenchido com os dados do equipamento', () => {
  const modelo = 'Para certificar que o equipamento de biossegurança passou pelo processo de manutenção. Equipamento: [tipo] [marca], [nº de série], modelo [modelo]. OS [OS].';
  assert.equal(
    r.preencherTextoModelo(modelo, { Tipo: 'Autoclave', Marca: 'cristofoli', Modelo: '12vf', NumeroSerie: '751L599738' }),
    'Para certificar que o equipamento de biossegurança passou pelo processo de manutenção. Equipamento: autoclave cristofoli, n/s 751L599738, modelo 12vf. OS [OS].',
  );
  assert.equal(
    r.preencherTextoModelo(modelo, { Tipo: 'Compressor', Marca: 'Chiaperini', Modelo: '', NumeroSerie: 'pat. 6711' }),
    'Para certificar que o equipamento de biossegurança passou pelo processo de manutenção. Equipamento: compressor Chiaperini, patrimônio 6711. OS [OS].',
  );
  assert.match(r.preencherTextoModelo('', { Tipo: 'Seladora', Marca: 'X' }), /^Para certificar.*seladora X.*OS \[OS\]\.$/);
});

test('renovação reaproveita o texto do último certificado com a OS nova', () => {
  assert.equal(r.textoRenovacao('Equipamento: autoclave X, n/s 1. OS 1879.'), 'Equipamento: autoclave X, n/s 1. OS [OS].');
  assert.equal(r.textoRenovacao('Equipamento: autoclave X. OS (1700)'), 'Equipamento: autoclave X. OS [OS].');
  assert.equal(r.textoRenovacao('Equipamento: autoclave X.'), 'Equipamento: autoclave X. OS [OS].');
  const hist = [item({ Texto: '' }), item({ ID: 'I10', Texto: 'Texto antigo. OS 10.' })];
  const s = r.textoSugerido({ Tipo: 'Autoclave' }, hist, { TextoModelo: 'Modelo [tipo]. OS [OS].' });
  assert.equal(s.texto, 'Texto antigo. OS [OS].');
  assert.equal(s.origem.ID, 'I10');
  const p = r.textoSugerido({ Tipo: 'Autoclave' }, [], { TextoModelo: 'Modelo [tipo]. OS [OS].' });
  assert.equal(p.texto, 'Modelo autoclave. OS [OS].');
  assert.equal(p.origem, null);
  assert.equal(r.textoComOS('A. OS [OS].', 1950), 'A. OS 1950.');
});

test('fim da garantia: mesmo dia N meses depois', () => {
  assert.equal(r.formatarData(r.fimGarantia(dia(15, 3, 2026), 3)), '15/06/2026');
  assert.equal(r.formatarData(r.fimGarantia(dia(31, 1, 2026), 1)), '28/02/2026');
  assert.equal(r.formatarData(r.fimGarantia(dia(30, 11, 2026), 12)), '30/11/2027');
  assert.equal(r.textoMeses(1), '1 mês');
  assert.equal(r.textoMeses(3), '3 meses');
});

test('resumo dos tipos de equipamento do cliente', () => {
  const eq = (Tipo) => ({ Tipo });
  assert.equal(r.resumoTipos([]), 'Nenhum equipamento');
  assert.equal(r.resumoTipos([eq('Compressor')]), '1 equipamento · compressor');
  assert.equal(r.resumoTipos([eq('Compressor'), eq('Eletrocautério')]), '2 equipamentos · compressor e eletrocautério');
  assert.equal(r.resumoTipos([eq('Autoclave'), eq('Autoclave'), eq('Autoclave'), eq('Compressor'), eq('Compressor')]),
    '5 equipamentos · 3 autoclaves, 2 compressores');
  assert.equal(r.resumoTipos([eq('Autoclave'), eq('Autoclave'), eq('Compressor')]), '3 equipamentos · 2 autoclaves, 1 compressor');
});

test('valores em reais', () => {
  assert.equal(r.numeroValor(350), 350);
  assert.equal(r.numeroValor('1.234,56'), 1234.56);
  assert.equal(r.numeroValor(''), null);
  assert.ok(r.valorDigitadoValido('350'));
  assert.ok(r.valorDigitadoValido('350,5'));
  assert.ok(r.valorDigitadoValido('1.234,56'));
  assert.ok(r.valorDigitadoValido(''));
  assert.ok(!r.valorDigitadoValido('35,555'));
  assert.ok(!r.valorDigitadoValido('abc'));
  assert.equal(r.milComVirgula(14250), '14,3');
});

test('máscaras e telefone internacional', () => {
  assert.equal(r.mascaraCnpj('12345678000190'), '12.345.678/0001-90');
  assert.equal(r.mascaraTelefone('11900000000'), '(11) 90000-0000');
  assert.equal(r.mascaraTelefone('1130000000'), '(11) 3000-0000');
  assert.equal(r.mascaraCep('13010111'), '13010-111');
  assert.equal(r.telefoneInternacional('(11) 90000-0000'), '5511900000000');
  assert.equal(r.telefoneInternacional('+55 11 90000-0000'), '5511900000000');
  assert.equal(r.telefoneInternacional(''), '');
});

test('busca sem acento e sem maiúsculas', () => {
  assert.equal(r.normalizar('  Clínica ÉXEMPLO '), 'clinica exemplo');
});

test('estatísticas: só OS concluídas e não excluídas do ano; cortesia fora dos valores', () => {
  const p = (Nome) => ({ Nome, Quantidade: 1, ValorUnitario: 0 });
  const os = (c) => ({ os: osDe(c), itens: [{ item: item(), procs: [p('Serviço')], tipoEquip: 'Autoclave' }], gerais: [] });
  const lista = [
    os({ ID: '1', ClienteID: 'C1', DataExpedicao: '10/01/2026', Total: 300 }),
    os({ ID: '2', ClienteID: 'C1', DataExpedicao: '15/03/2026', Total: 100, Tipos: 'Cortesia' }),
    os({ ID: '3', ClienteID: 'C2', DataExpedicao: '20/03/2026', Total: 150.5, Paga: 'TRUE' }),
    os({ ID: '4', ClienteID: 'C2', DataExpedicao: '20/03/2026', Total: 999, ExcluidoEm: '01/04/2026 10:00' }),
    os({ ID: '5', ClienteID: 'C3', DataExpedicao: '20/03/2025', Total: 999 }),
    os({ ID: '6', ClienteID: 'C3', DataExpedicao: '20/03/2026', Total: 999, Situacao: 'Aberta', ConcluidaEm: '' }),
    os({ ID: '7', ClienteID: 'C3', DataExpedicao: '20/03/2026', Total: 999, Situacao: 'Reaberta' }),
  ];
  const est = r.estatisticasServicos(lista, (id) => 'Cliente ' + id, 2026);
  assert.equal(est.total, 3);
  assert.equal(est.clientesAtendidos, 2);
  assert.equal(est.faturado, 450.5);
  assert.equal(est.aReceber, 300);
  assert.deepEqual(est.porMes.slice(0, 3), [1, 0, 2]);
  // A receber por mês: a de janeiro está pendente; em março, a cortesia não conta e a outra está paga.
  assert.deepEqual(est.aReceberMes.slice(0, 3), [300, 0, 0]);
  assert.deepEqual(est.clientes.map((c) => [c.id, c.n]), [['C1', 2], ['C2', 1]]);
  assert.deepEqual(est.equipamentos, [['Autoclave', 3]]);
  assert.deepEqual(est.porTipoOS, [['Manutenção preventiva', 2], ['Cortesia', 1]]);
});

test('garantia: 4 opções prontas, "Sem garantia" é 0 e vazio não conta', () => {
  assert.deepEqual(r.OPCOES_GARANTIA, [0, 1, 3, 6]);
  assert.equal(r.lerGarantia('0'), 0);
  assert.equal(r.lerGarantia(3), 3);
  assert.equal(r.lerGarantia(''), null);
  assert.equal(r.lerGarantia('x'), null);
  assert.equal(r.textoGarantia(0), 'Sem garantia');
  assert.equal(r.textoGarantia(1), '1 mês');
  assert.equal(r.textoGarantia(6), '6 meses');
});

test('caixa alta: texto do certificado com etiquetas em maiúsculas', () => {
  assert.equal(r.maiusculas('rua são joão, nº 5'), 'RUA SÃO JOÃO, Nº 5');
  assert.equal(r.maiusculas(null), '');
  const e = { Tipo: 'Autoclave', Marca: 'CRISTOFOLI', Modelo: 'VITALE 12', NumeroSerie: '1708678' };
  const t = r.maiusculas(r.trocarCampos('EQUIPAMENTO: [TIPO] [MARCA], [Nº DE SÉRIE], MODELO [MODELO]. OS [OS].', e));
  assert.equal(t, 'EQUIPAMENTO: AUTOCLAVE CRISTOFOLI, ' + r.maiusculas(r.textoIdentificacao('1708678')) + ', MODELO VITALE 12. OS [OS].');
  // Sem modelo, a sobra "MODELO ." some como antes.
  assert.equal(r.trocarCampos('[TIPO], MODELO [MODELO].', { Tipo: 'Compressor' }), 'compressor.');
  assert.equal(r.textoComOS('OS [OS].', 1950), 'OS 1950.');
});

test('impressão: mesma para a mesma informação, diferente se algo muda', () => {
  const a = r.impressao({ os: { Numero: '1950', Paga: 'TRUE' }, itens: [{ Texto: 'X' }] });
  assert.equal(a, r.impressao({ itens: [{ Texto: 'X' }], os: { Paga: 'TRUE', Numero: '1950' } }));
  assert.notEqual(a, r.impressao({ os: { Numero: '1950', Paga: 'FALSE' }, itens: [{ Texto: 'X' }] }));
  assert.notEqual(a, r.impressao({ os: { Numero: '1950', Paga: 'TRUE' }, itens: [{ Texto: 'Y' }] }));
  assert.match(a, /^[0-9a-z]+$/);
});

test('voltarCampos: texto já preenchido volta a ter as etiquetas (Customizar)', () => {
  const e = { Tipo: 'Autoclave', Marca: 'Cristofoli', Modelo: '12 L', NumeroSerie: '1708678' };
  const preenchido = r.maiusculas(r.trocarCampos('EQUIPAMENTO: [TIPO] [MARCA], [Nº DE SÉRIE], MODELO [MODELO]. OS 1950.', e));
  const volta = r.maiusculas(r.voltarCampos(r.textoRenovacao(preenchido), e));
  assert.equal(volta, 'EQUIPAMENTO: [TIPO] [MARCA], [Nº DE SÉRIE], MODELO [MODELO]. OS [OS].');
  assert.equal(r.maiusculas(r.trocarCampos(volta, e)), preenchido.replace('1950', '[OS]'));
  // Só palavras inteiras: "L" do modelo não pega letras soltas de outras palavras.
  assert.equal(r.voltarCampos('LAUDO DA AUTOCLAVE', { Tipo: 'Autoclave', Modelo: 'L' }), 'LAUDO DA [tipo]');
  assert.equal(r.voltarCampos('X', null), 'X');
});
