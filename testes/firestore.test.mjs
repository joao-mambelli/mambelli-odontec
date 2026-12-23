// Testes no emulador do Firestore: regras de segurança e ações do app (gravação conjunta, validades,
// estatísticas, listas, sem internet). Rodam pelo npm test, que liga o emulador (firebase emulators:exec).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment, assertFails, assertSucceeds,
} from '@firebase/rules-unit-testing';
import {
  doc, setDoc, getDoc, writeBatch, disableNetwork, enableNetwork, waitForPendingWrites, getDocs, collection,
} from 'firebase/firestore';
import * as dados from '../js/dados.js';
import { executar } from '../js/acoes.js';

const comEmulador = !!process.env.FIRESTORE_EMULATOR_HOST;
const opcoes = { skip: comEmulador ? false : 'sem o emulador (rode npm test)' };
const PAI = 'uid-pai';
let env;
let db;

const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  .replace('KIowiPV7TXQJMFQuaFtsuI5OjuB2', PAI);

before(async () => {
  if (!comEmulador) return;
  env = await initializeTestEnvironment({ projectId: 'demo-mambelli', firestore: { rules: regras } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, 'config/contador'), { ultimaOS: 1949 });
    await setDoc(doc(d, 'config/perfil'), { nome: 'MAMBELLI ODONTEC', responsavel: 'TÉCNICO', cnpj: '00.000.000/0001-00', diasAlerta: 30 });
    await setDoc(doc(d, 'tipos/t1'), { Nome: 'Autoclave', GeraCertificado: true, TextoModelo: 'Certifico. OS [OS].' });
    await setDoc(doc(d, 'tipos/t2'), { Nome: 'Compressor', GeraCertificado: true, TextoModelo: 'Compressor. OS [OS].' });
    await setDoc(doc(d, 'procedimentos/k1'), { Nome: 'Laudo', Tipo: 'Autoclave', Unidade: 'vez', ValorPadrao: 380, ValidadePadraoMeses: '12', GarantiaPadraoMeses: '0', Ativo: 'TRUE' });
    await setDoc(doc(d, 'procedimentos/k2'), { Nome: 'Deslocamento', Tipo: '', Unidade: 'km', ValorPadrao: 2, ValidadePadraoMeses: '0', GarantiaPadraoMeses: '0', Ativo: 'TRUE' });
  });
  db = env.authenticatedContext(PAI).firestore();
  await dados.iniciar(db);
});

after(async () => { if (env) await env.cleanup(); });

const osNova = (clienteId, equipId, mais = {}) => ({
  ClienteID: clienteId, Tipos: ['Manutenção preventiva'], DataExpedicao: '2026-12-10', Desconto: '', FormaPagamento: '', Paga: false,
  QuemAcompanhou: '', Observacoes: '',
  itens: equipId ? [{
    EquipamentoID: equipId, Data: '2026-12-08', Texto: 'CERTIFICO. OS [OS].', Assinado: true, DefeitoRelatado: '', Observacao: '',
    ValorCustomizado: '', procedimentos: [{ ProcedimentoID: 'k1', Nome: 'Laudo', Quantidade: 1, ValorUnitario: 380, GarantiaMeses: 0, ValidadeMeses: 12 }],
  }] : [],
  gerais: [{ ProcedimentoID: 'k2', Nome: 'Deslocamento', Quantidade: 10, Unidade: 'km', ValorUnitario: 2, GarantiaMeses: 0 }],
  ...mais,
});

test('regras: conta não autorizada não lê nem grava', opcoes, async () => {
  const estranho = env.authenticatedContext('uid-outro').firestore();
  await assertFails(getDoc(doc(estranho, 'config/perfil')));
  await assertFails(setDoc(doc(estranho, 'clientes/x'), { Nome: 'x' }));
  const anonimo = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(anonimo, 'tipos/t1')));
  await assertSucceeds(getDoc(doc(db, 'config/perfil')));
});

test('regras: o contador só anda de um em um, junto com a OS', opcoes, async () => {
  await assertFails(setDoc(doc(db, 'config/contador'), { ultimaOS: 5000 }));
  const lote = writeBatch(db);
  lote.set(doc(db, 'os/1960'), { numero: 1960 });
  lote.set(doc(db, 'config/contador'), { ultimaOS: 1960 });
  await assertFails(lote.commit());
  await assertFails(setDoc(doc(db, 'os/1950'), { numero: 1950 }));
  await assertFails(setDoc(doc(db, 'imagens/abc'), { a: 1 }).then(() => setDoc(doc(db, 'imagens/abc'), { a: 2 })));
});

let ids = {};

test('cadastro de cliente e equipamento', opcoes, async () => {
  const c = await executar('salvarCliente', { cliente: { Nome: 'CLÍNICA SORRISO', CNPJ: '12.345.678/0001-90', Pagamento: 'Pix' } });
  const e = await executar('salvarEquipamento', { equipamento: { ClienteID: c.id, Tipo: 'Autoclave', Marca: 'CRISTOFOLI', Modelo: 'VITALE 12' } });
  const e2 = await executar('salvarEquipamento', { equipamento: { ClienteID: c.id, Tipo: 'compressor', Marca: 'SCHULZ' } });
  ids = { cliente: c.id, equip: e.id, equip2: e2.id };
  const cli = (await getDoc(doc(db, 'clientes', c.id))).data();
  assert.equal(cli.nEquipamentos, 2);
  assert.equal(cli.proximoVencimento, '9999-12-31');
  assert.ok(cli.busca.includes('sorr') && cli.busca.includes('123'));
  assert.equal((await getDoc(doc(db, 'equipamentos', e2.id))).data().Tipo, 'Compressor');
});

test('abrir, concluir, pagar, reabrir e excluir a OS: validades e estatísticas acompanham', opcoes, async () => {
  const r = await executar('abrirOS', { os: osNova(ids.cliente, ids.equip) });
  assert.equal(r.id, '1950');
  assert.equal(dados.proximaOS(), 1951);
  let os = (await getDoc(doc(db, 'os/1950'))).data();
  assert.equal(os.Total, 400);
  assert.equal(os.pg, 'pendente');
  assert.equal(os.itens[0].Texto, 'CERTIFICO. OS 1950.');
  assert.deepEqual(os.equipamentoIds, [ids.equip]);
  let e = (await getDoc(doc(db, 'equipamentos', ids.equip))).data();
  assert.equal(e.validaAte, '', 'OS aberta não renova a validade');
  let est = (await getDoc(doc(db, 'estatisticas/2026'))).data();
  assert.deepEqual(est.abertasMes, { 12: 1 }, 'aberta: gráfico de serviços no mês da expedição');
  assert.deepEqual(est.naoPagoMes, { 12: 40000 });
  assert.equal(est.total || 0, 0, 'aberta não entra nos números do topo');
  assert.deepEqual((await dados.osDoMes('servicos', 2026, 12)).map((o) => o.ID), ['1950']);

  await assert.rejects(executar('concluirOS', { id: '1950', data: '2026-02-30' }), /Data da conclusão inválida/);
  await executar('concluirOS', { id: '1950', data: '2026-12-20' });
  os = (await getDoc(doc(db, 'os/1950'))).data();
  assert.match(os.ConcluidaEm, /^20\/12\/2026 \d\d:\d\d$/);
  assert.equal(os.mesServ, '2026-12');
  e = (await getDoc(doc(db, 'equipamentos', ids.equip))).data();
  assert.equal(e.validaAte, '31/12/2027');
  let cli = (await getDoc(doc(db, 'clientes', ids.cliente))).data();
  assert.equal(cli.nOS, 1);
  assert.deepEqual(cli.validades, { [ids.equip]: '31/12/2027' });
  assert.equal(cli.proximoVencimento, '2027-12-31');
  est = (await getDoc(doc(db, 'estatisticas/2026'))).data();
  assert.equal(est.total, 1);
  assert.equal(est.faturado, 40000);
  assert.deepEqual(est.concluidasMes, { 12: 1 });
  assert.equal(est.abertasMes[12], 0);
  assert.deepEqual(est.naoPagoMes, { 12: 40000 }, 'não paga: mês da expedição');
  // Janela do mês nas estatísticas: a OS aparece em dezembro, e só lá.
  assert.deepEqual((await dados.osDoMes('servicos', 2026, 12)).map((o) => o.ID), ['1950']);
  assert.deepEqual(await dados.osDoMes('servicos', 2026, 11), []);
  assert.deepEqual((await dados.osDoMes('valor', 2026, 12)).map((o) => o.ID), ['1950']);
  assert.equal(est.porProc.Laudo, 1);

  // Paga em janeiro de 2027: o valor passa para o "pago" de janeiro de 2027.
  await executar('salvarPagamento', { id: '1950', pagamento: { Valor: 400, Formas: 'Pix', Data: '2027-01-05' } });
  est = (await getDoc(doc(db, 'estatisticas/2026'))).data();
  assert.equal(est.naoPagoMes[12], 0);
  assert.equal(est.faturado, 40000);
  assert.deepEqual((await getDoc(doc(db, 'estatisticas/2027'))).data().pagoMes, { 1: 40000 });
  os = (await getDoc(doc(db, 'os/1950'))).data();
  assert.equal(os.pg, 'paga');
  assert.equal(os.DataPagamento, '05/01/2027');
  assert.deepEqual((await dados.osDoMes('valor', 2027, 1)).map((o) => o.ID), ['1950']);
  assert.deepEqual(await dados.osDoMes('valor', 2026, 12), []);
  // Excluir o pagamento apaga a data e volta para o "não pago" de dezembro.
  await executar('excluirPagamento', { id: '1950', pagamentoId: os.Pagamentos[0].ID });
  os = (await getDoc(doc(db, 'os/1950'))).data();
  assert.equal(os.DataPagamento, '');
  assert.equal((await getDoc(doc(db, 'estatisticas/2027'))).data().pagoMes[1], 0);
  assert.equal((await getDoc(doc(db, 'estatisticas/2026'))).data().naoPagoMes[12], 40000);
  await executar('salvarPagamento', { id: '1950', pagamento: { Valor: 400, Formas: 'Pix', Data: '2027-01-05' } });

  await executar('reabrirOS', { id: '1950' });
  est = (await getDoc(doc(db, 'estatisticas/2026'))).data();
  assert.equal(est.total, 0);
  assert.equal(est.faturado, 0);
  assert.equal(est.concluidasMes[12], 0);
  assert.equal(est.totalPorMes[12], 0);
  assert.equal(est.qtdOSPorMes[12], 1);
  assert.equal(est.qtdClientePorMes['12|' + ids.cliente], 1);
  assert.equal(est.abertasMes[12], 1, 'reaberta: de volta às abertas');
  e = (await getDoc(doc(db, 'equipamentos', ids.equip))).data();
  assert.equal(e.validaAte, '');
  cli = (await getDoc(doc(db, 'clientes', ids.cliente))).data();
  assert.equal(cli.proximoVencimento, '9999-12-31');

  // Editar a OS reaberta: troca o equipamento.
  const edit = osNova(ids.cliente, ids.equip2, { ID: '1950' });
  edit.itens[0].procedimentos[0] = { ProcedimentoID: '', Nome: 'Revisão', Quantidade: 1, ValorUnitario: 100, GarantiaMeses: 0, ValidadeMeses: 6 };
  await executar('salvarOS', { os: edit });
  os = (await getDoc(doc(db, 'os/1950'))).data();
  assert.deepEqual(os.equipamentoIds, [ids.equip2]);
  await executar('concluirOS', { id: '1950' });
  assert.equal((await getDoc(doc(db, 'equipamentos', ids.equip))).data().servicos[1950], undefined);
  assert.equal((await getDoc(doc(db, 'equipamentos', ids.equip2))).data().validaAte, '30/06/2027');
  cli = (await getDoc(doc(db, 'clientes', ids.cliente))).data();
  assert.deepEqual(cli.validades, { [ids.equip2]: '30/06/2027' });

  await executar('excluirOS', { id: '1950' });
  cli = (await getDoc(doc(db, 'clientes', ids.cliente))).data();
  assert.equal(cli.nOS, 0);
  assert.deepEqual(cli.validades, {});
  est = (await getDoc(doc(db, 'estatisticas/2026'))).data();
  assert.equal(est.total, 0);
  await executar('restaurarOS', { id: '1950' });
  est = (await getDoc(doc(db, 'estatisticas/2026'))).data();
  assert.equal(est.total, 1);
  assert.equal(est.porEquip.Compressor, 1);
  assert.equal(est.porEquip.Autoclave, 0);
});

test('sem internet: a OS nova recebe o número seguinte e sobe quando a conexão volta', opcoes, async () => {
  await disableNetwork(db);
  dados.definirConexao(false);
  try {
    const r1 = await executar('abrirOS', { os: osNova(ids.cliente, ids.equip) });
    const r2 = await executar('abrirOS', { os: osNova(ids.cliente, null) });
    assert.equal(r1.id, '1951');
    assert.equal(r2.id, '1952');
    assert.equal(dados.os('1952').ClienteNome, 'CLÍNICA SORRISO');
  } finally {
    await enableNetwork(db);
    dados.definirConexao(true);
  }
  await waitForPendingWrites(db);
  const servidor = env.authenticatedContext(PAI).firestore();
  assert.equal((await getDoc(doc(servidor, 'config/contador'))).data().ultimaOS, 1952);
  assert.ok((await getDoc(doc(servidor, 'os/1952'))).exists());
});

test('listas: páginas, busca pelo começo da palavra e resumo contado no servidor', opcoes, async () => {
  const lista = dados.listaOS({ busca: 'sorr', situacao: [], pagamento: [], tipo: [], ano: [], mes: [] });
  await dados.maisOS(lista);
  assert.deepEqual(dados.itensOS(lista).map((o) => o.ID), ['1952', '1951', '1950']);
  assert.equal(lista.fim, true);
  const resumo = await dados.resumoOS(lista.filtros);
  // A 1950 foi paga e depois editada para um total menor: continua paga.
  assert.deepEqual(resumo, { abertas: 2, pendentes: 2, concluidas: 1, emParte: 0, pagas: 1 });
  const soConcluidas = await dados.resumoOS({ ...lista.filtros, situacao: ['Concluída'] });
  assert.deepEqual(soConcluidas, { abertas: 0, pendentes: 0, concluidas: 1, emParte: 0, pagas: 1 });
  const nada = dados.listaOS({ busca: 'xyz', situacao: [], pagamento: [], tipo: [], ano: [], mes: [] });
  await dados.maisOS(nada);
  assert.equal(nada.itens.length, 0);
  const comTipo = dados.listaOS({ busca: 'cli sorr', situacao: [], pagamento: [], tipo: ['Cortesia'], ano: [2026], mes: [12] });
  await dados.maisOS(comTipo);
  assert.equal(comTipo.itens.length, 0);
  assert.equal(await dados.resumoOS(comTipo.filtros), null, 'busca + tipo é filtrada no aparelho: sem contagem');
  const clientes = dados.listaClientes('123');
  await dados.maisClientes(clientes);
  assert.deepEqual(dados.itensClientes(clientes).map((c) => c.Nome), ['CLÍNICA SORRISO']);
});

test('pagamento parcelado: desconto, acréscimo, edição, cartão mês a mês, exclusão e a OS paga do formato antigo', opcoes, async () => {
  const ler = async (id) => (await getDoc(doc(db, 'os', id))).data();
  const est = async (ano) => (await getDoc(doc(db, 'estatisticas', String(ano)))).data() || {};
  const base26 = (await est(2026)).naoPagoMes[12];
  // OS 1952: R$ 20,00 (10 km). Acréscimo de 10 e primeira parcela de 12.
  await executar('salvarPagamento', { id: '1952', pagamento: { Valor: 12, Formas: 'Pix', Data: '2026-12-23' }, desconto: '', acrescimo: 10 });
  let os = await ler('1952');
  assert.deepEqual([os.Total, os.Acrescimo, os.pg, os.Paga], [30, 10, 'parte', 'FALSE']);
  assert.equal((await est(2026)).naoPagoMes[12], base26 - 2000 + 1800);
  assert.equal((await dados.resumoOS({ busca: '', situacao: [], pagamento: [], tipo: [], ano: [], mes: [] })).emParte, 1);
  // O resto no cartão, em 3x mês a mês, com os juros do técnico: 18 viram 15 líquidos, 5 por mês a partir de janeiro de 2028.
  await executar('salvarPagamento', { id: '1952', desconto: 0, acrescimo: 10, pagamento: {
    Valor: 18, Formas: 'Cartão de crédito', Data: '2026-12-23', Cartao: { Parcelas: 3, Juros: 'eu', Recebido: 15, Recebimento: 'mensal', PrimeiraParcela: '2028-01-23' } } });
  os = await ler('1952');
  assert.equal(os.pg, 'paga');
  assert.deepEqual(os.mesesValor, ['2026-12', '2028-01', '2028-02', '2028-03']);
  assert.deepEqual((await est(2028)).pagoMes, { 1: 500, 2: 500, 3: 500 });
  assert.deepEqual((await dados.osDoMes('valor', 2028, 2)).map((o) => o.ID), ['1952']);
  assert.ok(!dados.anosEstatisticas().includes('2028'), 'ano só com parcelas futuras não entra no filtro de anos');
  // Editar a OS (sem mandar o acréscimo) mantém o acréscimo e os pagamentos; com o total maior, volta a "em parte".
  const edit = osNova(ids.cliente, null, { ID: '1952' });
  edit.gerais[0].Quantidade = 15;
  await executar('salvarOS', { os: edit });
  os = await ler('1952');
  assert.deepEqual([os.Total, os.pg, os.Pagamentos.length], [40, 'parte', 2]);
  // Só o desconto, sem pagamento: cobre o que faltava e quita.
  await executar('salvarPagamento', { id: '1952', pagamento: null, desconto: 10, acrescimo: 10 });
  os = await ler('1952');
  assert.deepEqual([os.Total, os.Desconto, os.pg, os.Pagamentos.length], [30, 10, 'paga', 2]);
  // Corrigir o primeiro (mesmo ID) e excluir o do cartão.
  await executar('salvarPagamento', { id: '1952', desconto: 10, acrescimo: 10, pagamento: { ...os.Pagamentos[0], Data: '2026-12-24', Valor: 13 } });
  await executar('excluirPagamento', { id: '1952', pagamentoId: os.Pagamentos[1].ID });
  await assert.rejects(executar('excluirPagamento', { id: '1952', pagamentoId: 'x' }), /não encontrado/);
  os = await ler('1952');
  assert.deepEqual([os.Pagamentos.length, os.Pagamentos[0].Valor, os.Pagamentos[0].Data, os.Desconto, os.pg], [1, 13, '24/12/2026', 10, 'parte']);
  assert.deepEqual((await est(2028)).pagoMes, { 1: 0, 2: 0, 3: 0 });
  // OS paga no formato antigo: aparece na janela do mês, e aumentar o total deixa paga em parte.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = doc(ctx.firestore(), 'os/1952');
    const { Pagamentos, mesesValor, ...antiga } = os;
    await setDoc(d, { ...antiga, Paga: 'TRUE', DataPagamento: '05/03/2029', FormaPagamento: 'Pix', pg: 'paga', mesValor: '2029-03' });
  });
  assert.deepEqual((await dados.osDoMes('valor', 2029, 3)).map((o) => o.ID), ['1952']);
  edit.gerais[0].Quantidade = 20;
  edit.Desconto = 10;
  edit.Paga = true;
  await executar('salvarOS', { os: edit });
  os = await ler('1952');
  assert.deepEqual([os.Total, os.pg, os.Paga], [40, 'parte', 'FALSE']);
  assert.deepEqual(os.Pagamentos.map((p) => [p.Valor, p.Data]), [[30, '05/03/2029']]);
});

test('excluir o cliente com equipamentos e OS, e restaurar', opcoes, async () => {
  await executar('excluirCliente', { id: ids.cliente, equipamentos: true, os: true });
  let cli = (await getDoc(doc(db, 'clientes', ids.cliente))).data();
  assert.equal(cli.excluido, true);
  assert.deepEqual(cli.excluidosJunto, { equipamentos: 2, os: 3 });
  assert.equal(cli.nEquipamentos, 0);
  let est = (await getDoc(doc(db, 'estatisticas/2026'))).data();
  assert.equal(est.total, 0);
  const excl = await getDocs(collection(db, 'os'));
  assert.ok(excl.docs.every((d) => d.data().excluido));
  await executar('restaurarCliente', { id: ids.cliente });
  cli = (await getDoc(doc(db, 'clientes', ids.cliente))).data();
  assert.equal(cli.excluido, false);
  assert.equal(cli.nEquipamentos, 2);
  assert.equal(cli.nOS, 3);
  assert.deepEqual(cli.validades, { [ids.equip2]: '30/06/2027' });
  est = (await getDoc(doc(db, 'estatisticas/2026'))).data();
  assert.equal(est.total, 1);
});

test('compartilhamento: foto e aviso; versões de imagem só são criadas', opcoes, async () => {
  const r = await executar('registrarCompartilhamento', {
    id: '1950', documento: 'certificados', impressao: 'abc', entrada: { x: 1 }, imagens: { logo: 'h1' },
  });
  const os = (await getDoc(doc(db, 'os/1950'))).data();
  assert.equal(os.compartilhado.certificados.impressao, 'abc');
  assert.equal(os.compartilhado.certificados.em, r.em);
  const hist = await dados.carregarHistorico('1950', 'certificados');
  assert.equal(hist.length, 1);
  assert.deepEqual(hist[0].entrada, { x: 1 });
  const h = await executar('enviarImagem', { qual: 'logo', base64: 'iVBORw0KGgo=', tipo: 'image/png' });
  const h2 = await executar('enviarImagem', { qual: 'logo', base64: 'iVBORw0KGgo=', tipo: 'image/png' });
  assert.equal(h.hash, h2.hash);
  assert.equal((await getDoc(doc(db, 'config/perfil'))).data().logo, h.hash);
});

test('tipos: renomear sem equipamentos; excluir e restaurar pela lixeira', opcoes, async () => {
  const espera = () => new Promise((ok) => setTimeout(ok, 300));
  await executar('salvarTipo', { tipo: { Nome: 'Fotopolimerizador', GeraCertificado: false, TextoModelo: '' } });
  await executar('salvarProcedimento', { procedimento: { Nome: 'Troca de LED', Tipo: 'Fotopolimerizador' } });
  await espera();
  await executar('salvarTipo', { tipo: { NomeOriginal: 'Fotopolimerizador', Nome: 'Fotopolimerizador LED', GeraCertificado: false } });
  await espera();
  assert.equal(dados.procedimentosDoTipo('Fotopolimerizador LED').length, 1);
  // Um procedimento já na lixeira antes do tipo não volta junto com ele.
  const { id: solto } = await executar('salvarProcedimento', { procedimento: { Nome: 'Limpeza', Tipo: 'Fotopolimerizador LED' } });
  await espera();
  await executar('excluirProcedimento', { id: solto });
  await espera();
  await executar('excluirTipo', { nome: 'Fotopolimerizador LED' });
  await espera();
  assert.ok(dados.tipo('Fotopolimerizador LED'), 'o tipo continua no banco');
  assert.equal(dados.tipoAtivo('Fotopolimerizador LED'), null);
  assert.equal(dados.nomesTipos().includes('Fotopolimerizador LED'), false);
  assert.deepEqual(dados.tiposExcluidos().map((t) => t.Nome), ['Fotopolimerizador LED']);
  // Os procedimentos do tipo continuam cadastrados (e na lista da OS); o excluído antes continua na lixeira.
  assert.deepEqual(dados.procedimentosDoTipo('Fotopolimerizador LED').map((p) => p.Nome), ['Troca de LED']);
  assert.deepEqual(dados.procedimentosExcluidos('Fotopolimerizador LED').map((p) => p.Nome), ['Limpeza']);
  await assert.rejects(executar('restaurarProcedimento', { id: solto }), /Restaure o tipo/);
  await assert.rejects(executar('salvarTipo', { tipo: { Nome: 'fotopolimerizador led', GeraCertificado: false } }), /na lixeira/);
  // Tipo com equipamentos também vai para a lixeira; o equipamento continua com ele.
  await executar('excluirTipo', { nome: 'Autoclave' });
  await espera();
  assert.equal(dados.tipoAtivo('Autoclave'), null);
  assert.equal(dados.geraCertificado('Autoclave'), true, 'certificado dos equipamentos que já são do tipo');
  await assert.rejects(executar('salvarEquipamento', { equipamento: { ClienteID: 'x', Tipo: 'Autoclave' } }));
  await executar('restaurarTipo', { id: dados.tipo('Autoclave').ID });
  await executar('restaurarTipo', { id: dados.tipo('Fotopolimerizador LED').ID });
  await espera();
  assert.ok(dados.tipoAtivo('Autoclave'));
  assert.equal(dados.procedimentosDoTipo('Autoclave').some((p) => p.Nome === 'Laudo'), true);
  assert.deepEqual(dados.procedimentosDoTipo('Fotopolimerizador LED').map((p) => p.Nome), ['Troca de LED']);
  await executar('restaurarProcedimento', { id: solto });
  await espera();
  assert.equal(dados.procedimentosDoTipo('Fotopolimerizador LED').length, 2);
});

test('procedimento na lixeira: some das escolhas e a OS antiga continua salvando', opcoes, async () => {
  const espera = () => new Promise((ok) => setTimeout(ok, 300));
  const c = await executar('salvarCliente', { cliente: { Nome: 'Clinica Lixeira' } });
  const e = await executar('salvarEquipamento', { equipamento: { ClienteID: c.id, Tipo: 'Autoclave', Marca: 'X' } });
  await espera();
  const laudo = dados.procedimento('k1');
  const { id } = await executar('abrirOS', { os: osNova(c.id, e.id) });
  await executar('excluirProcedimento', { id: 'k1' });
  await espera();
  assert.equal(dados.procedimentosDoTipo('Autoclave').some((p) => p.ID === 'k1'), false);
  assert.equal(dados.procedimentosExcluidos('Autoclave').some((p) => p.ID === 'k1'), true);
  // Editar a OS que usa o procedimento excluído continua valendo.
  await executar('salvarOS', { os: osNova(c.id, e.id, { ID: String(id), Observacoes: 'editada' }) });
  assert.equal((await getDoc(doc(db, 'os', String(id)))).data().Observacoes, 'editada');
  await executar('restaurarProcedimento', { id: laudo.ID });
  await espera();
  assert.equal(dados.procAtivo(dados.procedimento(laudo.ID)), true);
});

test('procedimento desativado (de antes da lixeira) conta como excluído', () => {
  assert.equal(dados.procExcluido({ Ativo: 'FALSE' }), true);
  assert.equal(dados.procExcluido({ Ativo: 'TRUE', ExcluidoEm: '' }), false);
  assert.equal(dados.procExcluido({}), false);
  assert.equal(dados.procExcluidoEm({ Ativo: 'FALSE', AtualizadoEm: '01/12/2026 10:00' }), '01/12/2026 10:00');
});

test('marca antiga de excluído junto com o tipo não conta mais', () => {
  assert.equal(dados.procExcluido({ ExcluidoEm: '01/12/2026 10:00', ExcluidoComTipo: 't9' }), false);
  assert.equal(dados.procExcluido({ ExcluidoEm: '01/12/2026 10:00', ExcluidoComTipo: '' }), true);
});

test('cadastrar pela OS: cadastra, atualiza só o marcado e restaura tipo e procedimento', opcoes, async () => {
  const espera = () => new Promise((ok) => setTimeout(ok, 300));
  const novos = (mais = {}) => ({ Unidade: 'vez', ValorPadrao: 95, DescricaoPadrao: 'original', ObservacoesPadrao: '', GarantiaPadraoMeses: 3, ValidadePadraoMeses: 0, ...mais });
  // Nome novo: cadastra só os campos marcados (a descrição fica de fora).
  const { id } = await executar('cadastrarProcedimentoDaOS', { nome: 'TROCA DO MANÔMETRO', tipo: 'Autoclave', novos: novos(), aplicar: ['ValorPadrao', 'GarantiaPadraoMeses'] });
  await espera();
  let p = dados.procedimento(id);
  assert.equal(p.Tipo, 'Autoclave');
  assert.equal(p.ValorPadrao, 95);
  assert.equal(p.GarantiaPadraoMeses, '3');
  assert.equal(p.DescricaoPadrao, '');
  // Mesmo nome (outra caixa): atualiza só o valor; o nome cadastrado não muda.
  const r2 = await executar('cadastrarProcedimentoDaOS', { nome: 'troca do manômetro', tipo: 'Autoclave', novos: novos({ ValorPadrao: 110, GarantiaPadraoMeses: 6 }), aplicar: ['ValorPadrao'] });
  await espera();
  assert.equal(r2.id, id);
  p = dados.procedimento(id);
  assert.equal(p.ValorPadrao, 110);
  assert.equal(p.GarantiaPadraoMeses, '3');
  assert.equal(p.Nome, 'TROCA DO MANÔMETRO');
  // Tipo e procedimento na lixeira: uma gravação restaura os dois.
  await executar('salvarTipo', { tipo: { Nome: 'Seladora', GeraCertificado: false, TextoModelo: '' } });
  await espera();
  const { id: sel } = await executar('salvarProcedimento', { procedimento: { Nome: 'TROCA DA RESISTÊNCIA', Tipo: 'Seladora', ValorPadrao: '50' } });
  await espera();
  await executar('excluirProcedimento', { id: sel });
  await executar('excluirTipo', { nome: 'Seladora' });
  await espera();
  assert.equal(dados.tipoAtivo('Seladora'), null);
  const r3 = await executar('cadastrarProcedimentoDaOS', { nome: 'TROCA DA RESISTÊNCIA', tipo: 'Seladora', novos: novos({ ValorPadrao: 50, GarantiaPadraoMeses: 0, DescricaoPadrao: '' }), aplicar: [] });
  await espera();
  assert.equal(r3.id, sel);
  assert.ok(dados.tipoAtivo('Seladora'));
  assert.equal(dados.procAtivo(dados.procedimento(sel)), true);
});

test('renomear tipo com equipamentos: troca em tudo, e as estatísticas batem com as OS', opcoes, async () => {
  const espera = () => new Promise((ok) => setTimeout(ok, 400));
  const ler = async (col) => (await getDocs(collection(db, col))).docs.map((d) => ({ ...d.data(), ID: d.id }));
  // Zeros que o increment deixa não contam.
  const semZeros = (m) => Object.fromEntries(Object.entries(m || {}).filter(([, n]) => n));
  const c = await executar('salvarCliente', { cliente: { Nome: 'Clinica Renomear' } });
  // Mais de 30 equipamentos: a busca das OS é feita em grupos.
  const equips = [];
  for (let i = 0; i < 33; i++) equips.push((await executar('salvarEquipamento', { equipamento: { ClienteID: c.id, Tipo: 'Autoclave', Marca: 'M' + i } })).id);
  const { id: aberta } = await executar('abrirOS', { os: osNova(c.id, equips[0]) });
  const { id: concluida } = await executar('abrirOS', { os: osNova(c.id, equips[32]) });
  await executar('concluirOS', { id: concluida, data: '2026-12-20' });
  const { id: excluida } = await executar('abrirOS', { os: osNova(c.id, equips[1]) });
  await executar('excluirOS', { id: excluida });
  await executar('excluirEquipamento', { id: equips[2] });
  await espera();
  const antes = { equips: await ler('equipamentos'), os: await ler('os'), est: await ler('estatisticas') };
  const nEquips = antes.equips.filter((e) => e.Tipo === 'Autoclave').length;
  const renomear = (NomeOriginal, Nome) => executar('salvarTipo', { tipo: { NomeOriginal, Nome, GeraCertificado: true, TextoModelo: 'Certifico. OS [OS].' } });

  dados.definirConexao(false);
  await assert.rejects(renomear('Autoclave', 'ESTERILIZADOR'), /precisa de internet/);
  dados.definirConexao(true);
  await assert.rejects(renomear('Autoclave', 'compressor'), /Já existe/);
  await renomear('Autoclave', 'ESTERILIZADOR');
  await espera();

  const eqs = await ler('equipamentos');
  assert.equal(eqs.filter((e) => e.Tipo === 'Autoclave').length, 0);
  assert.equal(eqs.filter((e) => e.Tipo === 'ESTERILIZADOR').length, nEquips);
  assert.equal(eqs.find((e) => e.ID === equips[2]).Tipo, 'ESTERILIZADOR', 'também o da lixeira');
  assert.equal(dados.equipamento(equips[0]).Tipo, 'ESTERILIZADOR', 'e a memória do app');
  assert.equal(dados.procedimento('k1').Tipo, 'ESTERILIZADOR');
  const t = dados.tipo('ESTERILIZADOR');
  assert.equal(t.ID, 't1');
  assert.deepEqual(t.NomesAntigos, ['Autoclave']);
  assert.equal(t.ModeloCertificado, 'Autoclave');

  // Nas OS só muda o que ela soma; o texto do certificado e o resto ficam iguais.
  const os = await ler('os');
  const trocado = (v) => JSON.parse(JSON.stringify(v ?? null).replaceAll('"Autoclave"', '"ESTERILIZADOR"'));
  antes.os.forEach((o) => {
    assert.deepEqual(os.find((x) => x.ID === o.ID), { ...o, contabilizado: trocado(o.contabilizado) }, 'OS ' + o.ID);
  });
  // Estatísticas: o que era do nome antigo passou inteiro para o novo, e bate com a soma das OS.
  const conferir = async (nome, antigo) => {
    const est = await ler('estatisticas');
    const soma = {};
    (await ler('os')).forEach((o) => {
      const q = o.contabilizado && o.contabilizado.quantidade;
      if (q) q.equips.forEach((e) => { const m = soma[q.ano] || (soma[q.ano] = {}); m[e] = (m[e] || 0) + 1; });
    });
    est.forEach((a) => {
      assert.deepEqual(semZeros(a.qtdEquip), soma[a.ID] || {}, 'qtdEquip ' + a.ID);
      ['porEquip', 'qtdEquip', 'qtdEquipPorMes'].forEach((k) => {
        assert.equal(Object.keys(semZeros(a[k])).some((x) => x === antigo || x.endsWith('|' + antigo)), false, k);
      });
    });
    const a26 = est.find((a) => a.ID === '2026');
    const a26antes = antes.est.find((a) => a.ID === '2026');
    assert.equal(a26.porEquip[nome], a26antes.porEquip.Autoclave);
    assert.equal(a26.qtdEquipPorMes['12|' + nome], a26antes.qtdEquipPorMes['12|Autoclave']);
    assert.deepEqual(a26.faturado, a26antes.faturado);
  };
  await conferir('ESTERILIZADOR', 'Autoclave');

  // A OS continua funcionando depois, e um nome antigo que chegue de outro aparelho é lido como o novo.
  await executar('concluirOS', { id: aberta, data: '2026-12-21' });
  await executar('reabrirOS', { id: aberta });
  await espera();
  await conferir('ESTERILIZADOR', 'Autoclave');
  assert.equal(dados.guardar('equipamentos', { ID: 'tardio', Tipo: 'Autoclave' }).Tipo, 'ESTERILIZADOR');

  // Voltar ao nome de antes também funciona.
  await renomear('ESTERILIZADOR', 'Autoclave');
  await espera();
  assert.deepEqual(dados.tipo('Autoclave').NomesAntigos, ['ESTERILIZADOR']);
  await conferir('Autoclave', 'ESTERILIZADOR');
});
