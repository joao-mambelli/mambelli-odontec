// Testes das regras de gravação (js/modelo.js). Rodar com: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../js/modelo.js';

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

test('estatísticas: somar, reverter e ler', () => {
  const os = {
    ExcluidoEm: '', Situacao: 'Concluída', DataExpedicao: '10/12/2026', Tipos: 'Manutenção preventiva', Total: 430.5, Paga: 'FALSE',
    ClienteID: 'c1', ClienteNome: 'Ana', itens: [{ EquipamentoID: 'e1' }], procedimentos: [{ Nome: 'Laudo' }, { Nome: 'Deslocamento' }],
  };
  const tiposEquip = new Map([['e1', 'Autoclave']]);
  const c = m.contabilOS(os, tiposEquip);
  assert.equal(c.total, 43050);
  assert.equal(c.aReceber, 43050);
  assert.equal(m.contabilOS({ ...os, Situacao: 'Reaberta' }, tiposEquip), null);
  assert.equal(m.contabilOS({ ...os, ExcluidoEm: 'x' }, tiposEquip), null);
  assert.equal(m.contabilOS({ ...os, Tipos: 'Cortesia' }, tiposEquip).total, 0);
  const soma = m.deltaEstatisticas(null, c)[2026];
  assert.equal(soma.total, 1);
  assert.equal(soma.faturado, 43050);
  assert.deepEqual(soma.porMes, { 12: 1 });
  assert.deepEqual(soma.porEquip, { Autoclave: 1 });
  // Pagar: só o "a receber" muda.
  const pago = m.contabilOS({ ...os, Paga: 'TRUE' }, tiposEquip);
  const d = m.deltaEstatisticas(c, pago)[2026];
  assert.deepEqual(Object.keys(d).sort(), ['aReceber', 'nomes']);
  assert.equal(d.aReceber, -43050);
  // Reabrir: tudo volta.
  const r = m.deltaEstatisticas(c, null)[2026];
  assert.equal(r.total, -1);
  assert.equal(r.porProc.Laudo, -1);
  const lido = m.lerEstatisticas({ ...soma, nomes: { c1: 'Ana' } });
  assert.equal(lido.faturado, 430.5);
  assert.equal(lido.porMes[11], 1);
  assert.equal(lido.clientesAtendidos, 1);
  assert.deepEqual(lido.clientes, [{ id: 'c1', nome: 'Ana', n: 1 }]);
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
