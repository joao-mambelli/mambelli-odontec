// Testes das regras de gravação (js/modelo.js). Rodar com: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../js/modelo.js';
import * as r from '../js/regras.js';

const tipos = [{ ID: 't1', Nome: 'Autoclave', GeraCertificado: true }, { ID: 't2', Nome: 'Compressor', GeraCertificado: false }];
const procedimentos = [
  { ID: 'k1', Nome: 'Laudo', Tipo: 'Autoclave', ValidadePadraoMeses: '12' },
  { ID: 'k2', Nome: 'Deslocamento', Tipo: '', Unidade: 'km' },
];
const cliente = { ID: 'c1', Nome: 'CLÍNICA SORRISO FELIZ', ExcluidoEm: '' };
const equipamentos = new Map([
  ['e1', { ID: 'e1', ClienteID: 'c1', Tipo: 'Autoclave' }],
  ['e2', { ID: 'e2', ClienteID: 'c1', Tipo: 'Compressor' }],
  ['x9', { ID: 'x9', ClienteID: 'outro', Tipo: 'Autoclave' }],
]);
const ctx = { cliente, equipamentos, procedimentos, tipos };
const osBase = (mais = {}) => ({
  ClienteID: 'c1', Tipos: ['Manutenção preventiva'], DataExpedicao: '2026-12-10', Desconto: '10,00', FormaPagamento: 'Pix',
  itens: [{
    EquipamentoID: 'e1', Data: '2026-12-08', Texto: 'CERTIFICO A [OS].', Assinado: true,
    procedimentos: [{ ProcedimentoID: 'k1', Nome: 'Laudo', Quantidade: 1, ValorUnitario: 380, GarantiaMeses: 3, ValidadeMeses: 12 }],
  }],
  gerais: [{ ProcedimentoID: 'k2', Nome: 'Deslocamento', Quantidade: '30', Unidade: 'km', ValorUnitario: 2, GarantiaMeses: 0 }],
  ...mais,
});

test('busca: começos das palavras, sem acento, e termos digitados', () => {
  const p = m.prefixos('Clínica Sorriso');
  assert.ok(p.includes('c') && p.includes('clin') && p.includes('clinica') && p.includes('sorr'));
  assert.ok(!p.includes('linica'));
  assert.deepEqual(m.termosBusca('  sorr Clí '), ['sorr', 'cli']);
  assert.ok(m.casaBusca(p, ['sorr', 'cli']));
  assert.ok(!m.casaBusca(p, ['sorr', 'feliz']));
  const b = m.buscaCliente({ Nome: 'Dra. Ana', CNPJ: '12.345.678/0001-90' });
  assert.ok(b.includes('ana') && b.includes('dra') && b.includes('123') && b.includes('12345678000190'));
  assert.ok(!b.includes('12'));
  assert.ok(m.buscaOS({ ClienteNome: 'Ana', Numero: '1950' }).includes('195'));
});

test('OS: confere e calcula validade, garantia, certificado, texto e total', () => {
  const v = m.validarOS(osBase(), 1950, ctx);
  const [it] = v.itens;
  assert.equal(it.Data, '08/12/2026');
  assert.equal(it.RenovaValidade, 'TRUE');
  assert.equal(it.ValidaAte, '31/12/2027');
  assert.equal(it.GarantiaAte, '08/03/2027');
  assert.equal(it.Texto, 'CERTIFICO A 1950.');
  assert.equal(it.Assinado, 'TRUE');
  assert.equal(v.campos.DataExpedicao, '10/12/2026');
  assert.equal(v.total, 380 + 60 - 10);
  assert.equal(v.procedimentos.length, 2);
  assert.equal(v.procedimentos[0].ItemID, it.ID);
  assert.equal(v.procedimentos[1].ItemID, '');
});

test('procedimento: descrição com quebra de linha e observações, na OS e no cadastro', () => {
  const d = osBase();
  Object.assign(d.itens[0].procedimentos[0], { Descricao: ' linha 1\nlinha 2 ', Observacoes: 'obs 1\nobs 2' });
  const v = m.validarOS(d, 1950, ctx);
  assert.equal(v.procedimentos[0].Descricao, 'linha 1\nlinha 2');
  assert.equal(v.procedimentos[0].Observacoes, 'obs 1\nobs 2');
  assert.equal(v.procedimentos[1].Observacoes, '');
  const p = m.validarProcedimento({ Nome: 'Visita', DescricaoPadrao: 'a\nb', ObservacoesPadrao: 'c\nd' }, { tipos, procedimentos });
  assert.equal(p.campos.DescricaoPadrao, 'a\nb');
  assert.equal(p.campos.ObservacoesPadrao, 'c\nd');
});

test('OS: o ID do equipamento que continua na OS não muda', () => {
  const v1 = m.validarOS(osBase(), 1950, ctx);
  const dados2 = osBase();
  dados2.itens[0].ID = v1.itens[0].ID;
  const v2 = m.validarOS(dados2, 1950, ctx, v1.itens);
  assert.equal(v2.itens[0].ID, v1.itens[0].ID);
  const v3 = m.validarOS(dados2, 1950, ctx, []);
  assert.notEqual(v3.itens[0].ID, v1.itens[0].ID);
});

test('OS: recusa o que o backend recusava', () => {
  assert.throws(() => m.validarOS(osBase({ Tipos: [] }), 1, ctx), /tipo de OS/);
  assert.throws(() => m.validarOS(osBase({ Tipos: ['Inventado'] }), 1, ctx), /desconhecido/);
  assert.throws(() => m.validarOS(osBase({ DataExpedicao: '31/02/2026' }), 1, ctx), /Data inválida/);
  assert.throws(() => m.validarOS(osBase({ itens: [], gerais: [] }), 1, ctx), /pelo menos um/);
  const outro = osBase();
  outro.itens[0].EquipamentoID = 'x9';
  assert.throws(() => m.validarOS(outro, 1, ctx), /não é deste cliente/);
  const dobrado = osBase();
  dobrado.itens.push({ ...dobrado.itens[0] });
  assert.throws(() => m.validarOS(dobrado, 1, ctx), /duas vezes/);
  const semTexto = osBase();
  semTexto.itens[0].Texto = '';
  assert.throws(() => m.validarOS(semTexto, 1, ctx), /texto do certificado/);
  assert.throws(() => m.validarOS(osBase({ FormaPagamento: 'Bitcoin' }), 1, ctx), /Forma de pagamento/);
  assert.throws(() => m.validarOS(osBase(), 1, { ...ctx, cliente: { ...cliente, ExcluidoEm: '01/01/2026' } }), /excluído/);
});

test('OS: tipo que não gera certificado fica sem texto', () => {
  const d = osBase();
  d.itens[0].EquipamentoID = 'e2';
  d.itens[0].procedimentos[0].ProcedimentoID = '';
  const v = m.validarOS(d, 7, ctx);
  assert.equal(v.itens[0].RenovaValidade, 'TRUE');
  assert.equal(v.itens[0].Texto, '');
  assert.equal(v.itens[0].Assinado, 'FALSE');
});

test('equipamento: validade pelo serviço concluído mais recente que tem validade', () => {
  const mapa = {
    1950: { Data: '08/12/2026', ValidaAte: '31/12/2027', concluida: true, Numero: 1950 },
    1960: { Data: '10/01/2027', ValidaAte: '', concluida: true, Numero: 1960 },
    1970: { Data: '20/02/2027', ValidaAte: '28/02/2029', concluida: false, Numero: 1970 },
  };
  assert.equal(m.validadeDoMapa(mapa), '31/12/2027');
  assert.equal(m.validadeDoMapa({}), '');
  assert.equal(m.proximoVencimento({ a: '31/12/2027', b: '30/06/2027' }), '2027-06-30');
  assert.equal(m.proximoVencimento({}), m.SEM_VENCIMENTO);
  const hoje = new Date(2027, 5, 15, 12);
  assert.deepEqual(m.contarVencimentos({ a: '30/06/2027', b: '31/01/2027', c: '31/12/2030' }, 30, hoje), { vencidas: 1, vencendo: 1 });
});

test('estatísticas: somar, reverter e ler, cada gráfico no seu mês', () => {
  const os = {
    ExcluidoEm: '', Situacao: 'Concluída', DataExpedicao: '10/12/2026', ConcluidaEm: '05/01/2027 09:30', Tipos: 'Manutenção preventiva',
    Total: 430.5, Paga: 'FALSE', DataPagamento: '', ClienteID: 'c1', ClienteNome: 'Ana', itens: [{ EquipamentoID: 'e1' }],
    procedimentos: [{ Nome: 'Laudo' }, { Nome: 'Deslocamento' }],
  };
  const tiposEquip = new Map([['e1', 'Autoclave']]);
  const c = m.contabilOS(os, tiposEquip);
  // Concluída: topo e listas no ano da conclusão; serviços no mês da conclusão; não paga no mês da expedição.
  assert.deepEqual(c.serie, { ano: 2027, mes: 1, campo: 'concluidasMes' });
  assert.deepEqual(c.valores, [{ ano: 2026, mes: 12, campo: 'naoPagoMes', total: 43050 }]);
  assert.equal(c.servico.ano, 2027);
  assert.equal(c.servico.total, 43050);
  const soma = m.deltaEstatisticas(null, c);
  assert.equal(soma[2027].total, 1);
  assert.equal(soma[2027].faturado, 43050);
  assert.deepEqual(soma[2027].concluidasMes, { 1: 1 });
  assert.deepEqual(soma[2027].porEquip, { Autoclave: 1 });
  assert.deepEqual(soma[2027].nomes, { c1: 'Ana' });
  assert.deepEqual(soma[2026], { naoPagoMes: { 12: 43050 } });
  // Pagar em 20/01/2027: sai do "não pago" de dezembro e entra no "pago" de janeiro.
  const pago = m.contabilOS({ ...os, Paga: 'TRUE', DataPagamento: '20/01/2027' }, tiposEquip);
  const d = m.deltaEstatisticas(c, pago);
  assert.deepEqual(d[2026], { naoPagoMes: { 12: -43050 } });
  assert.deepEqual(d[2027], { pagoMes: { 1: 43050 }, nomes: { c1: 'Ana' } });
  // Paga sem data registrada (antes da versão 108): mês da expedição.
  assert.deepEqual(m.contabilOS({ ...os, Paga: 'TRUE' }, tiposEquip).valores, [{ ano: 2026, mes: 12, campo: 'pagoMes', total: 43050 }]);
  // O que a OS somava até a versão 127 (um valor só) sai do mesmo jeito.
  const { valores, ...c127 } = c;
  assert.deepEqual(m.deltaEstatisticas({ ...c127, valor: valores[0] }, c), { 2027: { nomes: { c1: 'Ana' } } });
  // Concluída sem data de conclusão: mês da expedição.
  assert.deepEqual(m.contabilOS({ ...os, ConcluidaEm: '' }, tiposEquip).serie, { ano: 2026, mes: 12, campo: 'concluidasMes' });
  // Reabrir: sai do topo e das listas, passa a "aberta" no mês da expedição.
  const reab = m.contabilOS({ ...os, Situacao: 'Reaberta' }, tiposEquip);
  assert.equal(reab.servico, null);
  assert.deepEqual(reab.serie, { ano: 2026, mes: 12, campo: 'abertasMes' });
  const r = m.deltaEstatisticas(c, reab);
  assert.equal(r[2027].total, -1);
  assert.equal(r[2027].porProc.Laudo, -1);
  assert.deepEqual(r[2027].concluidasMes, { 1: -1 });
  // No quadro "Quantidade de OS", passa do ano da conclusão (2027) para o da expedição (2026).
  assert.deepEqual(r[2026], {
    abertasMes: { 12: 1 }, qtdOS: 1, qtdCliente: { c1: 1 }, qtdTipoOS: { 'Manutenção preventiva': 1 }, qtdEquip: { Autoclave: 1 }, nomes: { c1: 'Ana' },
    qtdOSPorMes: { 12: 1 }, qtdClientePorMes: { '12|c1': 1 }, qtdTipoOSPorMes: { '12|Manutenção preventiva': 1 }, qtdEquipPorMes: { '12|Autoclave': 1 },
  });
  assert.equal(r[2027].qtdOS, -1);
  // Sem cobrança: no gráfico de serviços, listrada na cor da situação (no mesmo mês); fora do de valores.
  const cort = m.contabilOS({ ...os, Tipos: 'Cortesia', Situacao: 'Aberta' }, tiposEquip);
  assert.deepEqual(cort.serie, { ano: 2026, mes: 12, campo: 'abertasSemCobMes' });
  assert.deepEqual(cort.valores, []);
  assert.deepEqual(m.contabilOS({ ...os, Total: 0 }, tiposEquip).serie, { ano: 2027, mes: 1, campo: 'concluidasSemCobMes' });
  assert.equal(m.contabilOS({ ...os, Tipos: 'Garantia', Situacao: 'Reaberta' }, tiposEquip).serie.campo, 'abertasSemCobMes');
  // Concluir uma cortesia aberta: sai de "aberta sem cobrança" (expedição) e entra em "concluída sem cobrança" (conclusão).
  const dc = m.deltaEstatisticas(cort, m.contabilOS({ ...os, Tipos: 'Cortesia' }, tiposEquip));
  assert.deepEqual(dc[2026].abertasSemCobMes, { 12: -1 });
  assert.deepEqual(dc[2027].concluidasSemCobMes, { 1: 1 });
  assert.equal(m.contabilOS({ ...os, Tipos: 'Cortesia' }, tiposEquip).servico.total, 0);
  assert.equal(m.contabilOS({ ...os, ExcluidoEm: 'x' }, tiposEquip), null);
  // O que a OS somava até a versão 107 (formato antigo) sai do topo e das listas.
  const antigo = { ano: 2026, mes: 12, total: 43050, aReceber: 43050, clienteId: 'c1', clienteNome: 'Ana', tipos: ['Manutenção preventiva'], procs: ['Laudo'], equips: ['Autoclave'] };
  const t = m.deltaEstatisticas(antigo, c);
  assert.equal(t[2026].total, -1);
  assert.equal(t[2026].faturado, -43050);
  assert.equal(t[2027].total, 1);
  // Campos derivados para a janela do mês.
  const der = m.derivadosOS(os);
  assert.equal(der.mesServ, '2027-01');
  assert.equal(der.mesValor, '2026-12');
  assert.deepEqual(der.mesesValor, ['2026-12']);
  assert.equal(m.derivadosOS({ ...os, Tipos: 'Cortesia' }).mesValor, '');
  // Leitura.
  const lido = m.lerEstatisticas({ ...soma[2027], pagoMes: { 1: 43050 }, nomes: { c1: 'Ana' } });
  assert.equal(lido.faturado, 430.5);
  assert.equal(lido.concluidasMes[0], 1);
  assert.equal(lido.pagoMes[0], 430.5);
  assert.equal(lido.naoPagoMes[0], 0);
  assert.equal(lido.abertasMes[11], 0);
  assert.equal(lido.clientesAtendidos, 1);
  assert.deepEqual(lido.clientes, [{ id: 'c1', nome: 'Ana', n: 1 }]);
  assert.equal(lido.concluidasSemCobMes[0], 0);
  assert.equal(lido.abertasSemCobMes[11], 0);
  assert.equal('procedimentos' in lido, false);
});

test('estatísticas: listas (10 clientes; todos os tipos de OS e de equipamento)', () => {
  const porCliente = Object.fromEntries(Array.from({ length: 12 }, (_, k) => ['c' + k, k + 1]));
  const porTipoOS = Object.fromEntries(m.TIPOS_OS.map((t, k) => [t, k + 1]));
  const porEquip = Object.fromEntries(Array.from({ length: 14 }, (_, k) => ['Tipo ' + k, 1]));
  const lido = m.lerEstatisticas({
    porCliente: { ...porCliente, zero: 0 }, qtdCliente: { ...porCliente, zero: 0 }, qtdTipoOS: porTipoOS, qtdEquip: porEquip, nomes: { c11: 'Maior' },
  });
  assert.equal(m.MAX_CLIENTES, 10);
  assert.equal(lido.clientes.length, 10);
  assert.deepEqual(lido.clientes[0], { id: 'c11', nome: 'Maior', n: 12 });
  assert.equal(lido.clientes[9].n, 3);
  assert.equal(lido.clientesAtendidos, 12);
  assert.equal(lido.porTipoOS.length, m.TIPOS_OS.length);
  assert.equal(lido.equipamentos.length, 14);
  // Empate: ordem alfabética.
  assert.deepEqual(lido.equipamentos.slice(0, 3).map(([t]) => t), ['Tipo 0', 'Tipo 1', 'Tipo 10']);
});

test('estatísticas: quadro "Quantidade de OS" conta toda OS, pela conclusão ou expedição', () => {
  const tiposEquip = new Map([['c1', 'Compressor'], ['c2', 'Compressor'], ['a1', 'Autoclave']]);
  const os = {
    ExcluidoEm: '', Situacao: 'Aberta', DataExpedicao: '10/12/2026', ConcluidaEm: '', Tipos: 'Orçamento; Retirada',
    Total: 0, Paga: 'FALSE', DataPagamento: '', ClienteID: 'x', ClienteNome: 'Bia', itens: [{ EquipamentoID: 'c1' }, { EquipamentoID: 'c2' }],
    procedimentos: [],
  };
  // Aberta, sem cobrança, 2 tipos de OS e 2 compressores: entra no ano da expedição, 1 em cada tipo e 1 em COMPRESSOR.
  const aberta = m.contabilOS(os, tiposEquip);
  assert.deepEqual(aberta.quantidade, { ano: 2026, mes: 12, tipos: ['Orçamento', 'Retirada'], equips: ['Compressor'] });
  const soma = m.deltaEstatisticas(null, aberta);
  assert.equal(soma[2026].qtdOS, 1);
  assert.deepEqual(soma[2026].qtdCliente, { x: 1 });
  assert.deepEqual(soma[2026].qtdTipoOS, { Orçamento: 1, Retirada: 1 });
  assert.deepEqual(soma[2026].qtdEquip, { Compressor: 1 });
  assert.deepEqual(soma[2026].nomes, { x: 'Bia' });
  assert.equal(soma[2026].total, undefined); // o topo continua só com as concluídas
  // 2 compressores e 1 autoclave: 1 em cada tipo.
  const misto = m.contabilOS({ ...os, itens: [...os.itens, { EquipamentoID: 'a1' }] }, tiposEquip);
  assert.deepEqual(misto.quantidade.equips, ['Compressor', 'Autoclave']);
  // Concluída em janeiro de 2027: sai de 2026 e entra em 2027 (ano da conclusão).
  const concluida = m.contabilOS({ ...os, Situacao: 'Concluída', ConcluidaEm: '05/01/2027 09:30' }, tiposEquip);
  assert.equal(concluida.quantidade.ano, 2027);
  const d = m.deltaEstatisticas(aberta, concluida);
  assert.equal(d[2026].qtdOS, -1);
  assert.deepEqual(d[2026].qtdEquip, { Compressor: -1 });
  assert.equal(d[2027].qtdOS, 1);
  assert.deepEqual(d[2027].qtdCliente, { x: 1 });
  // Paga ou não, com cobrança ou não: conta igual. Na lixeira: não conta.
  assert.equal(m.contabilOS({ ...os, Tipos: 'Manutenção preventiva', Total: 300, Paga: 'TRUE' }, tiposEquip).quantidade.ano, 2026);
  assert.equal(m.contabilOS({ ...os, ExcluidoEm: 'x' }, tiposEquip), null);
  // Leitura: as listas vêm do qtd*; o "Clientes atendidos" do topo continua no porCliente.
  const lido = m.lerEstatisticas({ ...soma[2026], porCliente: {} });
  assert.equal(lido.qtdOS, 1);
  assert.deepEqual(lido.clientes, [{ id: 'x', nome: 'Bia', n: 1 }]);
  assert.deepEqual(lido.porTipoOS, [['Orçamento', 1], ['Retirada', 1]]);
  assert.deepEqual(lido.equipamentos, [['Compressor', 1]]);
  assert.equal(lido.clientesAtendidos, 0);
  // Formato antigo (versão 109, sem quantidade): ao regravar, só soma o novo.
  const { quantidade, ...v109 } = aberta;
  assert.equal(m.deltaEstatisticas(v109, aberta)[2026].qtdOS, 1);
});

test('estatísticas: texto da janela do mês de serviços', () => {
  const est = m.lerEstatisticas({
    concluidasMes: { 11: 4 }, concluidasSemCobMes: { 11: 1 }, abertasMes: { 11: 2, 12: 1 }, abertasSemCobMes: { 12: 1 },
  });
  assert.equal(m.resumoServicosMes(est, 10), '5 concluídos (1 sem cobrança), 2 abertos');
  assert.equal(m.resumoServicosMes(est, 11), '0 concluídos, 2 abertos (1 sem cobrança)');
  assert.equal(m.resumoServicosMes(m.lerEstatisticas({ concluidasMes: { 1: 1 }, abertasMes: { 1: 1 } }), 0), '1 concluído, 1 aberto');
});

test('estatísticas: o valor do topo é o recebido do gráfico, de OS concluída ou não, paga toda ou em parte', () => {
  const pagou = (Valor) => [{ Valor, Data: '10/12/2026', Formas: 'Pix' }];
  const base = { ExcluidoEm: '', DataExpedicao: '10/12/2026', Tipos: 'Instalação', ClienteID: 'x', ClienteNome: 'Cliente x', itens: [], procedimentos: [] };
  const lista = [
    { ...base, Situacao: 'Concluída', ConcluidaEm: '10/12/2026 10:00', Total: 3000, Pagamentos: pagou(3000) },
    { ...base, Situacao: 'Aberta', Total: 1000, Pagamentos: pagou(382) },
    { ...base, Situacao: 'Concluída', ConcluidaEm: '10/12/2026 10:00', Total: 500, Pagamentos: [] },
  ];
  const doc = { pagoMes: {} };
  lista.forEach((os) => {
    const d = m.deltaEstatisticas(null, m.contabilOS(os, new Map()))[2026];
    Object.entries(d.pagoMes || {}).forEach(([k, v]) => { doc.pagoMes[k] = (doc.pagoMes[k] || 0) + v; });
  });
  const mes = m.numeroDoMes(2026, 12);
  assert.equal(m.lerPeriodo((a) => (a === 2026 ? doc : null), mes, mes).recebido, 3382);
});

test('estatísticas: filtro de meses', () => {
  const tiposEquip = new Map([['a', 'Autoclave'], ['b', 'Compressor']]);
  const docs = {};
  const somar = (antes, depois) => Object.entries(m.deltaEstatisticas(antes, depois)).forEach(([ano, campos]) => {
    const d = docs[ano] || (docs[ano] = {});
    Object.entries(campos).forEach(([k, v]) => {
      if (k === 'nomes') d.nomes = { ...d.nomes, ...v };
      else if (typeof v === 'object') { d[k] = d[k] || {}; Object.entries(v).forEach(([c, n]) => { d[k][c] = (d[k][c] || 0) + n; }); } else d[k] = (d[k] || 0) + v;
    });
  });
  const os = (data, cli, equip, extra = {}) => m.contabilOS({
    ExcluidoEm: '', Situacao: 'Concluída', DataExpedicao: data, ConcluidaEm: data + ' 10:00', Tipos: 'Instalação', Total: 100, Paga: 'TRUE',
    DataPagamento: data, ClienteID: cli, ClienteNome: 'Cliente ' + cli, itens: [{ EquipamentoID: equip }], procedimentos: [], ...extra,
  }, tiposEquip);
  somar(null, os('10/11/2026', 'x', 'a'));
  somar(null, os('10/12/2026', 'x', 'b'));
  somar(null, os('10/01/2027', 'x', 'a'));
  somar(null, os('11/01/2027', 'y', 'a', { Situacao: 'Aberta', Paga: 'FALSE' }));
  const ler = (de, ate) => m.lerPeriodo((a) => docs[a] || null, de, ate);
  const n = m.numeroDoMes;
  assert.deepEqual(m.mesDoNumero(n(2026, 12)), { ano: 2026, mes: 12 });
  assert.deepEqual(m.mesDoNumero(n(2026, 12) + 1), { ano: 2027, mes: 1 });
  // Dezembro a fevereiro: junta os dois anos, sem novembro; o mesmo cliente conta uma vez.
  const p = ler(n(2026, 12), n(2027, 2));
  assert.deepEqual(p.meses, [{ ano: 2026, mes: 12 }, { ano: 2027, mes: 1 }, { ano: 2027, mes: 2 }]);
  assert.equal(p.total, 2);
  assert.equal(p.clientesAtendidos, 1);
  assert.equal(p.faturado, 200);
  assert.equal(p.qtdOS, 3);
  assert.deepEqual(p.concluidasMes, [1, 1, 0]);
  assert.deepEqual(p.pagoMes, [100, 100, 0]);
  assert.deepEqual(p.naoPagoMes, [0, 100, 0]);
  assert.deepEqual(p.clientes, [{ id: 'x', nome: 'Cliente x', n: 2 }, { id: 'y', nome: 'Cliente y', n: 1 }]);
  assert.deepEqual(p.equipamentos, [['Autoclave', 2], ['Compressor', 1]]);
  assert.equal(m.resumoServicosMes(p, 1), '1 concluído, 1 aberto');
  // Ano inteiro mais um pedaço do outro; e só um mês.
  const ano = ler(n(2026, 1), n(2027, 1));
  assert.equal(ano.total, 3);
  assert.equal(ano.meses.length, 13);
  assert.equal(ler(n(2026, 11), n(2026, 11)).total, 1);
  assert.equal(ler(n(2025, 1), n(2025, 6)).total, 0);
  // Somar os meses dá o mesmo que o ano inteiro.
  assert.equal(ler(n(2026, 1), n(2026, 6)).total + ler(n(2026, 7), n(2026, 12)).total, ler(n(2026, 1), n(2026, 12)).total);
  // OS de antes da versão 119 (sem o mês guardado): ao mudar, só soma o mês novo, sem tirar o que nunca entrou.
  const nova = os('10/12/2026', 'x', 'b');
  const { mes: m1, ...servico } = nova.servico;
  const { mes: m2, ...quantidade } = nova.quantidade;
  const d = m.deltaEstatisticas({ ...nova, servico, quantidade }, nova);
  assert.equal(d[2026].total, undefined);
  assert.deepEqual(d[2026].totalPorMes, { 12: 1 });
  assert.deepEqual(d[2026].qtdClientePorMes, { '12|x': 1 });
});

test('data escolhida na folha de concluir ou pagar', () => {
  assert.equal(m.lerDataEscolhida('2026-12-08', 'Data'), '08/12/2026');
  assert.equal(m.lerDataEscolhida('', 'Data', new Date(2026, 11, 12, 15)), '12/12/2026');
  assert.throws(() => m.lerDataEscolhida('2026-02-30', 'Data do pagamento'), /Data do pagamento inválida/);
});

test('cadastros: cliente, equipamento, tipo, procedimento e perfil', () => {
  assert.throws(() => m.validarCliente({ Nome: '' }, true), /nome/);
  assert.equal(m.validarCliente({ Nome: 'X', UF: 'sp', Pagamento: 'Pix; Pix; Boleto' }, true).Pagamento, 'Pix; Boleto');
  assert.throws(() => m.validarEquipamento({ Tensao: '300 V' }), /Tensão/);
  assert.throws(() => m.validarEquipamento({ FabricacaoMes: '3' }), /ano de fabricação/);
  assert.equal(m.validarEquipamento({ FabricacaoAno: '2019', FabricacaoMes: '3' }).FabricacaoMes, '03');
  assert.throws(() => m.validarTipo({ Nome: 'autoclave' }, tipos), /Já existe/);
  assert.throws(() => m.validarTipo({ Nome: 'Novo', GeraCertificado: true, TextoModelo: '' }, tipos), /texto modelo/);
  const p = m.validarProcedimento({ Nome: 'Visita', Tipo: '', ValidadePadraoMeses: 12, GarantiaPadraoMeses: '' }, { tipos, procedimentos });
  assert.equal(p.campos.ValidadePadraoMeses, '0');
  assert.throws(() => m.validarProcedimento({ Nome: 'laudo', Tipo: 'Autoclave' }, { tipos, procedimentos }), /Já existe/);
  assert.throws(() => m.validarPerfil({ nome: 'X', responsavel: 'Y' }), /CNPJ/);
  assert.equal(m.validarPerfil({ nome: 'X', responsavel: 'Y', cnpj: 'CNPJ 1', uf: 's.p' }).uf, 'SP');
});

test('caixa para ser reutilizado: textos e campos de cada caso', () => {
  const cat = [
    { ID: 'p1', Nome: 'TROCA DA BORRACHA', Tipo: 'Autoclave', Unidade: 'vez', ValorPadrao: 120, GarantiaPadraoMeses: '3', ValidadePadraoMeses: '0' },
    { ID: 'p2', Nome: 'TROCA DO PRESSOSTATO', Tipo: 'Autoclave', ValorPadrao: 180, GarantiaPadraoMeses: '3', ExcluidoEm: 'x' },
    { ID: 'p3', Nome: 'DESLOCAMENTO', Tipo: '', Unidade: 'km', ValorPadrao: 2 },
  ];
  const excluido = (p) => !!p.ExcluidoEm;
  const novos = (mais = {}) => ({ Unidade: 'vez', ValorPadrao: 120, DescricaoPadrao: '', ObservacoesPadrao: '', GarantiaPadraoMeses: 3, ValidadePadraoMeses: 0, ...mais });
  const of = (nome, mais = {}, extra = {}) => m.ofertaCadastro({ nome, lugar: 'Autoclave', tipoNaLixeira: false, tipoRotulo: 'AUTOCLAVE', procedimentos: cat, novos: novos(mais), semValidade: false, excluido, ...extra });
  const chaves = (o) => o.campos.map(([k]) => k);
  assert.equal(of(''), null);
  // Nome novo: os campos que fogem do padrão de um cadastro novo.
  let o = of('troca do manômetro', { DescricaoPadrao: 'original' });
  assert.equal(o.texto, 'Cadastrar este procedimento para ser reutilizado');
  assert.deepEqual(chaves(o), ['ValorPadrao', 'DescricaoPadrao', 'GarantiaPadraoMeses']);
  // Igual ao cadastrado (sem diferenciar maiúsculas): nada a oferecer.
  assert.equal(of('Troca da Borracha'), null);
  o = of('TROCA DA BORRACHA', { ValorPadrao: 140, GarantiaPadraoMeses: 6 });
  assert.equal(o.texto, 'Atualizar este procedimento para ser reutilizado');
  assert.deepEqual(chaves(o), ['ValorPadrao', 'GarantiaPadraoMeses']);
  // Validade travada não entra na comparação.
  assert.equal(of('TROCA DA BORRACHA', { ValidadePadraoMeses: 12 }, { semValidade: true }), null);
  // Na lixeira.
  assert.equal(of('TROCA DO PRESSOSTATO', { ValorPadrao: 180 }).texto, 'Restaurar este procedimento da lixeira para ser reutilizado');
  assert.equal(of('TROCA DO PRESSOSTATO', { ValorPadrao: 210 }).texto, 'Restaurar este procedimento da lixeira e atualizar para ser reutilizado');
  // Tipo na lixeira: os cinco casos.
  const t = { tipoNaLixeira: true };
  assert.equal(of('NOVO', {}, t).texto, 'Restaurar o tipo AUTOCLAVE da lixeira e cadastrar este procedimento para ser reutilizado');
  assert.equal(of('TROCA DA BORRACHA', {}, t).texto, 'Restaurar o tipo AUTOCLAVE da lixeira');
  assert.equal(of('TROCA DA BORRACHA', { ValorPadrao: 1 }, t).texto, 'Restaurar o tipo AUTOCLAVE da lixeira e atualizar este procedimento para ser reutilizado');
  assert.equal(of('TROCA DO PRESSOSTATO', { ValorPadrao: 180 }, t).texto, 'Restaurar o tipo AUTOCLAVE e este procedimento da lixeira para ser reutilizado');
  assert.equal(of('TROCA DO PRESSOSTATO', { ValorPadrao: 1 }, t).texto, 'Restaurar o tipo AUTOCLAVE e restaurar este procedimento da lixeira e atualizar para ser reutilizado');
  // Mesmo nome em outro lugar não conta.
  assert.equal(of('DESLOCAMENTO').texto, 'Cadastrar este procedimento para ser reutilizado');
  // Valor em branco vira "sem valor padrão"; campo desmarcado fica como estava.
  o = of('TROCA DA BORRACHA', { ValorPadrao: '', GarantiaPadraoMeses: 6 });
  const r = m.montarCadastro(o, { nome: 'TROCA DA BORRACHA', lugar: 'Autoclave', novos: novos({ ValorPadrao: '', GarantiaPadraoMeses: 6 }), aplicar: ['ValorPadrao'] });
  assert.equal(r.ValorPadrao, '');
  assert.equal(r.GarantiaPadraoMeses, '3');
  assert.equal(r.ID, 'p1');
});

// ---------- Pagamentos ----------

const osPaga = (campos) => ({
  ExcluidoEm: '', Situacao: 'Concluída', DataExpedicao: '21/12/2026', ConcluidaEm: '23/12/2026 10:00', Tipos: 'Manutenção corretiva',
  Total: 960, Desconto: 0, Acrescimo: 60, ClienteID: 'c1', ClienteNome: 'Ana', itens: [], procedimentos: [], ...campos,
});
const pag = (Valor, Data, Formas = 'Pix', Cartao = undefined) => m.lerPagamento({ Valor, Data, Formas, Cartao });

test('pagamento: conferência do que a tela envia', () => {
  const p = pag(320, '2026-12-23', 'Dinheiro; Pix');
  assert.equal(p.Formas, 'Pix; Dinheiro');
  assert.equal(p.Data, '23/12/2026');
  assert.equal(p.Cartao, null);
  assert.ok(p.ID);
  assert.equal(pag(10, '2026-12-23', '').Formas, '');
  assert.throws(() => pag('', '2026-12-23'), /valor do pagamento/);
  assert.throws(() => pag(0, '2026-12-23'), /valor do pagamento/);
  assert.throws(() => pag(10, '2026-02-30'), /Data do pagamento inválida/);
  const cartao = (c, formas = 'Cartão de crédito') => pag(900, '2026-12-23', formas, c);
  assert.throws(() => cartao({ Parcelas: 1 }), /juros ou a taxa/);
  assert.throws(() => cartao({}, 'Cartão de débito'), /juros ou a taxa/);
  assert.throws(() => cartao({ Parcelas: 6, Juros: 'cliente' }), /como você vai receber/);
  assert.throws(() => cartao({ Parcelas: 6, Juros: 'eu', Recebimento: 'avista' }), /valor recebido/);
  assert.throws(() => cartao({ Juros: 'eu', Recebido: 901 }), /maior que o valor/);
  assert.throws(() => cartao({ Parcelas: 19, Juros: 'cliente', Recebimento: 'avista' }), /parcelas inválido/);
  assert.throws(() => cartao({ Parcelas: 2, Juros: 'cliente', Recebimento: 'avista' }, 'Pix; Cartão de crédito'), /separadamente/);
  // Em 1x pode misturar; o débito nunca tem parcelas.
  assert.equal(cartao({ Parcelas: 1, Juros: 'cliente' }, 'Pix; Cartão de crédito').Cartao.Recebido, 900);
  assert.equal(cartao({ Parcelas: 6, Juros: 'cliente' }, 'Cartão de débito').Cartao.Parcelas, 1);
  // Sem data escolhida, a primeira parcela cai um mês depois do pagamento.
  assert.equal(cartao({ Parcelas: 6, Juros: 'cliente', Recebimento: 'mensal' }).Cartao.PrimeiraParcela, '23/01/2027');
});

test('pagamento no cartão: o que entra em cada mês e as linhas da tela', () => {
  const eu = pag(600, '2026-12-23', 'Cartão de crédito', { Parcelas: 6, Juros: 'eu', Recebido: 570, Recebimento: 'mensal' });
  const r = m.recebimentosDoPagamento(eu);
  assert.equal(r.length, 6);
  assert.ok(r.every((x) => x.valor === 9500));
  assert.deepEqual(m.linhasPagamento(eu), ['23/12/2026 · Cartão de crédito em 6x', 'R$ 95,00 por mês até 23/06/2027', 'Juros pagos por você: R$ 30,00']
    .map((t) => t.replace(/R\$ /g, m.linhasPagamento(eu)[1].slice(0, 3))));
  // Centavos que sobram vão na primeira; dia 31 vira o último dia dos meses menores.
  const tres = pag(100, '2027-01-10', 'Cartão de crédito', { Parcelas: 3, Juros: 'cliente', Recebimento: 'mensal', PrimeiraParcela: '2027-01-31' });
  const t = m.recebimentosDoPagamento(tres);
  assert.deepEqual(t.map((x) => x.valor), [3334, 3333, 3333]);
  assert.deepEqual(t.map((x) => x.data.getDate()), [31, 28, 31]);
  const avista = pag(900, '2026-12-23', 'Cartão de crédito', { Parcelas: 6, Juros: 'eu', Recebido: 850, Recebimento: 'avista' });
  assert.deepEqual(m.recebimentosDoPagamento(avista).map((x) => x.valor), [85000]);
  assert.deepEqual(m.linhasPagamento(pag(5, '2026-12-23', '')), ['23/12/2026']);
});

test('OS paga em parte: situação, o que falta e as estatísticas de cada mês', () => {
  const p1 = pag(320, '2026-12-23');
  const p2 = pag(320, '2027-01-23', 'Dinheiro');
  const p3 = pag(320, '2027-02-23');
  const parte = osPaga({ Pagamentos: [p1, p2] });
  assert.equal(r.pagamentoOS(parte), 'parte');
  assert.equal(r.faltaReceber(parte), 320);
  assert.deepEqual(m.camposPagamento(parte), { Paga: 'FALSE', DataPagamento: '', FormaPagamento: 'Pix; Dinheiro' });
  assert.deepEqual(m.derivadosOS(parte).mesesValor, ['2026-12', '2027-01']);
  assert.equal(m.derivadosOS(parte).pg, 'parte');
  const c = m.contabilOS(parte, new Map());
  const soma = m.deltaEstatisticas(null, c);
  assert.deepEqual(soma[2026].pagoMes, { 12: 32000 });
  assert.deepEqual(soma[2026].naoPagoMes, { 12: 32000 });
  assert.deepEqual(soma[2027].pagoMes, { 1: 32000 });
  assert.equal(m.valorNoMes(parte, 2026, 12, 'naoPagoMes'), 320);
  const quitada = osPaga({ Pagamentos: [p1, p2, p3] });
  assert.equal(r.pagamentoOS(quitada), 'paga');
  assert.deepEqual(m.camposPagamento(quitada), { Paga: 'TRUE', DataPagamento: '23/02/2027', FormaPagamento: 'Pix; Dinheiro' });
  const d = m.deltaEstatisticas(c, m.contabilOS(quitada, new Map()));
  assert.deepEqual(d[2026].naoPagoMes, { 12: -32000 });
  assert.deepEqual(d[2027].pagoMes, { 2: 32000 });
  // Total que aumenta volta a "em parte"; que diminui abaixo do pago continua paga; cortesia não cobra.
  assert.equal(r.pagamentoOS({ ...quitada, Total: 1000 }), 'parte');
  assert.equal(r.pagamentoOS({ ...quitada, Total: 900 }), 'paga');
  assert.equal(r.faltaReceber({ ...quitada, Total: 900 }), 0);
  assert.equal(r.pagamentoOS({ ...quitada, Tipos: 'Cortesia' }), 'semcobranca');
  // Sem nenhum pagamento na lista: não paga.
  assert.equal(r.pagamentoOS(osPaga({ Pagamentos: [], Paga: 'TRUE' })), 'pendente');
});

test('OS paga antes da lista de pagamentos: um pagamento só, na data que já tinha', () => {
  const antiga = osPaga({ Paga: 'TRUE', DataPagamento: '05/01/2027', FormaPagamento: 'Boleto' });
  assert.deepEqual(r.pagamentosDaOS(antiga), [{ ID: 'unico', Valor: 960, Data: '05/01/2027', Formas: 'Boleto', Cartao: null }]);
  assert.equal(r.pagamentoOS(antiga), 'paga');
  assert.deepEqual(m.camposPagamento(antiga), {});
  assert.deepEqual(m.derivadosOS(antiga).mesesValor, ['2027-01']);
  assert.deepEqual(r.pagamentosDaOS(osPaga({ Paga: 'FALSE' })), []);
});

test('valor da OS antes do desconto e do acréscimo', () => {
  const procedimentos = [{ ItemID: '', Quantidade: 1, ValorUnitario: 900 }];
  assert.equal(r.subtotalOS({ itens: [], procedimentos, Desconto: 50, Acrescimo: 60, Total: 910 }), 900);
  // OS importada, com o total diferente da soma: vale o total gravado.
  assert.equal(r.subtotalOS({ itens: [], procedimentos: [], Desconto: 50, Total: 400 }), 450);
  assert.equal(m.totalDaOS(50, [], procedimentos, 60), 910);
});

test('estatísticas: parcelas de meses que ainda não chegaram ficam à parte', () => {
  const doc = { pagoMes: { 1: 10000, 2: 5000, 3: 5000 }, naoPagoMes: { 3: 700 } };
  const lido = m.lerPeriodo(() => doc, m.numeroDoMes(2027, 1), m.numeroDoMes(2027, 3), m.numeroDoMes(2027, 2));
  assert.deepEqual(lido.pagoMes, [100, 50, 0]);
  assert.deepEqual(lido.futurasMes, [0, 0, 50]);
  assert.equal(lido.recebido, 150); // parcela futura não conta
  assert.deepEqual(lido.naoPagoMes, [0, 0, 7]);
});
