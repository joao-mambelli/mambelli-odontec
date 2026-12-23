/** Modificações entre duas versões de um documento (js/comparar.js). Dados fictícios. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparar, modeloDaVersao, marcarPalavras, parear } from '../js/comparar.js';

const copia = (v) => JSON.parse(JSON.stringify(v));
const proc = (Nome, mais = {}) => ({ ItemID: '', Nome, Descricao: '', Observacoes: '', Quantidade: 1, Unidade: 'vez', ValorUnitario: 100, GarantiaMeses: '0', GarantiaAte: '', ...mais });
const equip = (id, mais = {}, procs = [proc('REVISÃO')], item = {}) => ({
  item: { ID: 'i' + id, EquipamentoID: id, Data: '21/12/2026', RenovaValidade: 'TRUE', ValidaAte: '21/12/2027', DefeitoRelatado: 'NÃO LIGA', Observacao: 'USAR LUVA', ValorCustomizado: '', ...item },
  procs, equipamento: { Tipo: 'AUTOCLAVE', Marca: 'MARCA', Modelo: 'M1', NumeroSerie: '123', ...mais }, certificado: true,
});
const via = (mais = {}) => ({
  entrada: {
    os: { Numero: '7', ClienteNome: 'CLÍNICA', DataExpedicao: '21/12/2026', Tipos: 'Manutenção corretiva', Total: 300, Paga: 'FALSE', Desconto: '', QuemAcompanhou: 'MARIA', Observacoes: 'PORTÃO AZUL' },
    itens: [equip('e1')], gerais: [proc('VISITA', { ValorUnitario: 200 })],
    cliente: { Nome: 'CLÍNICA', CNPJ: '', Rua: 'RUA A', Numero: '1', Complemento: '', Bairro: 'CENTRO', Cidade: 'CIDADE', UF: 'SP', CEP: '00000-000' },
    perfil: { nome: 'EMPRESA', cnpj: '', responsavel: 'TÉCNICO', telefone: '1', whatsapp: '2', email: 'x', cep: '3', rua: 'R', numero: '4', complemento: '', bairro: 'B', cidade: 'C', uf: 'SP' },
    ...mais,
  },
  imagens: { logo: 'h1', assinatura: 'h2' },
});
const cert = (id, mais = {}, valores = {}) => ({
  itemId: id, nome: 'AUTOCLAVE MARCA M1', validade: '12/2027', tipo: 'AUTOCLAVE', modelo: 'Autoclave', assinado: true, numero: '7', arquivo: 'a.pdf',
  valores: { Clinica: 'CLÍNICA', ClinicaCNPJ: '', Texto: 'CERTIFICO O EQUIPAMENTO (OS 7).', Data: '12/2026', Validade: '12/2027', Tecnico: 'TÉCNICO', TecnicoCNPJ: '', ...valores }, ...mais,
});
const certs = (lista) => ({ entrada: { certificados: lista }, imagens: { assinatura: 'h2', modelos: { Autoclave: { modelo: 'm1', fundo: 'f1' } } } });

/** "grupo > ação título [rótulo: de → para]" de cada item. */
const plano = (x) => (Array.isArray(x) ? x.map((p) => p.t).join('') : x);
const resumo = (r) => r.grupos.flatMap((g) => g.itens.map((i) => g.nome + ' > ' + i.acao + ' ' + i.titulo
  + i.trocas.map((t) => ' [' + (t.rotulo ? t.rotulo + ': ' : '') + plano(t.de) + ' → ' + plano(t.para) + ']').join('')).map((s) => s.replace(/\u00a0/g, ' ')));
const mudar = (v, f) => { const n = copia(v); f(n.entrada, n.imagens); return n; };

test('comparar: mesma versão não tem modificação, e foto antiga sem campos novos também não', () => {
  assert.deepEqual(comparar('via', via(), via()), { total: 0, grupos: [] });
  assert.equal(comparar('certificados', certs([cert('i1')]), certs([cert('i1')])).total, 0);
  const antiga = mudar(via(), (e) => { delete e.os.Desconto; delete e.gerais[0].Observacoes; delete e.cliente.CNPJ; e.gerais[0].ValorUnitario = '200'; });
  assert.equal(comparar('via', antiga, via()).total, 0);
  // O equipamento que saiu da OS e voltou tem outro código de item: continua o mesmo.
  assert.equal(comparar('via', via(), mudar(via(), (e) => { e.itens[0].item.ID = 'outro'; })).total, 0);
});

test('comparar: inclusão, troca e remoção, no grupo certo', () => {
  const r = comparar('via', via(), mudar(via(), (e, img) => {
    e.os.Tipos = 'Orçamento; Garantia';
    e.os.Desconto = 50;
    e.itens[0].procs = [proc('REVISÃO', { Quantidade: 2, GarantiaMeses: '3', GarantiaAte: '21/03/2027' }), proc('LAUDO', { ValorUnitario: 380 })];
    e.gerais = [];
    e.cliente.CNPJ = '11';
    img.logo = 'h9';
    img.assinatura = '';
  }));
  assert.deepEqual(resumo(r), [
    'Ordem de serviço > troca Tipo [Manutenção corretiva → Orçamento, Garantia]',
    'MARCA M1 > troca REVISÃO [Quantidade: 1 vez → 2 vezes] [Garantia: Sem garantia → Até 21/03/2027]',
    'MARCA M1 > inclusao LAUDO',
    'Procedimentos gerais > remocao VISITA',
    'Valores > troca Desconto [Sem desconto → R$ 50,00]',
    'Valores > troca Total [R$ 300,00 → R$ 530,00]',
    'Pagamento > troca Situação [A pagar → Sem cobrança]',
    'Cliente > troca CNPJ [Sem CNPJ → 11]',
    'Sua empresa > troca Logo',
    'Sua empresa > remocao Assinatura',
  ]);
  assert.equal(r.total, 10);
});

test('comparar: pagamentos — novo, corrigido (um dado só) e restante', () => {
  const com = (Pagamentos) => mudar(via(), (e) => { e.os.Pagamentos = Pagamentos; });
  const p1 = { Valor: 100, Data: '21/12/2026', Formas: 'Pix' };
  assert.deepEqual(resumo(comparar('via', via(), com([p1]))), ['Pagamento > troca Situação [A pagar → Pago em parte]', 'Pagamento > inclusao R$ 100,00']);
  assert.deepEqual(resumo(comparar('via', com([p1]), com([{ ...p1, Valor: 120 }]))),
    ['Pagamento > troca Restante a pagar [R$ 200,00 → R$ 180,00]', 'Pagamento > troca R$ 120,00 [Valor: R$ 100,00 → R$ 120,00]']);
  // Foto de antes da versão 128: paga, sem a lista de pagamentos. A situação não mudou.
  const paga = mudar(via(), (e) => { e.os.Paga = 'TRUE'; });
  assert.deepEqual(resumo(comparar('via', paga, mudar(paga, (e) => { e.os.Pagamentos = [{ ...p1, Valor: 300 }]; }))), ['Pagamento > inclusao R$ 300,00']);
});

test('comparar: procedimentos com o mesmo nome e mudança só de ordem', () => {
  const a = via({ gerais: [proc('PEÇA', { ValorUnitario: 10 }), proc('PEÇA', { ValorUnitario: 20 }), proc('PEÇA', { ValorUnitario: 30 })] });
  // Tirou a primeira e mudou o valor da última: a do meio, idêntica, não aparece.
  const b = via({ gerais: [proc('PEÇA', { ValorUnitario: 20 }), proc('PEÇA', { ValorUnitario: 35 })] });
  const itens = comparar('via', a, b).grupos.find((g) => g.chave === 'gerais').itens;
  assert.deepEqual(itens.map((i) => i.acao), ['troca', 'remocao']);
  const x = via({ gerais: [proc('A'), proc('B')] });
  const y = via({ gerais: [proc('B'), proc('A')] });
  assert.deepEqual(resumo(comparar('via', x, y)), ['Procedimentos gerais > troca Ordem dos procedimentos']);
});

test('comparar: versões sem nada em comum', () => {
  const b = via({ itens: [equip('e8', { Marca: 'OUTRA' }), equip('e9', { Tipo: 'COMPRESSOR', Marca: '', Modelo: '' })], gerais: [] });
  const r = resumo(comparar('via', via(), b));
  assert.deepEqual(r.slice(0, 3), ['OUTRA M1 > inclusao Equipamento', 'COMPRESSOR > inclusao Equipamento', 'MARCA M1 > remocao Equipamento']);
  assert.equal(comparar('via', { entrada: {}, imagens: {} }, via()).total > 0, true);
});

test('comparar: equipamento que entra ou sai leva os dados do cartão da via, na seção Equipamentos', () => {
  const novo = equip('e2', { Tipo: 'COMPRESSOR' }, [
    proc('REVISÃO', { ValorUnitario: 50, Quantidade: 2, Descricao: 'FILTROS', Observacoes: 'A\nB', GarantiaMeses: '3', GarantiaAte: '21/03/2027' }),
    proc('BRINDE', { ValorUnitario: 0, GarantiaMeses: '3' }),
  ]);
  const semNbsp = (v) => JSON.parse(JSON.stringify(v).replace(/\u00a0/g, ' '));
  const cartaoDe = (e) => { const r = comparar('via', via(), mudar(via(), (x) => { x.itens.push(e); })); return [r.grupos[0].secao, semNbsp(r.grupos[0].itens[0].cartao)]; };
  assert.deepEqual(cartaoDe(novo), ['Equipamentos', {
    tipo: 'COMPRESSOR', nome: 'MARCA M1', ident: 'n/s 123', info: 'Certificado válido até 12/2027', total: '',
    linhas: [
      { nome: 'REVISÃO', valor: 'R$ 100,00', detalhes: ['2 × R$ 50,00', 'Descrição: FILTROS', 'Observações:\nA\nB', 'Garantia até 21/03/2027'] },
      { nome: 'BRINDE', valor: 'R$ 0,00', detalhes: ['Garantia de 3 meses'] },
    ],
    extras: [{ rotulo: 'Defeito(s) relatado(s)', texto: 'NÃO LIGA' }, { rotulo: 'Observações', texto: 'USAR LUVA' }],
  }]);
  // Total editado: só o valor do equipamento, sem os dos procedimentos. Tipo sem certificado: sem a linha da validade.
  novo.item.ValorCustomizado = 80;
  novo.certificado = false;
  const [, c] = cartaoDe(novo);
  assert.deepEqual([c.total, c.info, c.linhas[0].valor, c.linhas[0].detalhes[0]], ['R$ 80,00', '', '', 'Descrição: FILTROS']);
});

test('comparar: certificados', () => {
  const a = certs([cert('i1'), cert('i2', { nome: 'COMPRESSOR X', tipo: 'COMPRESSOR' })]);
  const b = certs([cert('novo', {}, { Texto: 'CERTIFICO O APARELHO (OS 7).', Validade: '01/2028' }), cert('i3', { nome: 'SELADORA' })]);
  b.entrada.certificados.forEach((c) => { c.valores.Clinica = 'CLÍNICA NOVA'; });
  b.imagens.modelos.Autoclave.fundo = 'f2';
  assert.deepEqual(resumo(comparar('certificados', a, b)), [
    'MARCA M1 > troca Validade [12/2027 → 01/2028]',
    'MARCA M1 > troca Texto do certificado [CERTIFICO O EQUIPAMENTO (OS 7). → CERTIFICO O APARELHO (OS 7).]',
    'SELADORA > inclusao Certificado',
    'X > remocao Certificado',
    'Cliente > troca Nome [CLÍNICA → CLÍNICA NOVA]', // uma vez só, e não em cada certificado
    'Sua empresa > troca Arte do certificado (Autoclave)',
  ]);
});

test('comparar: qualquer dado que mude aparece; nunca "sem modificações" por engano', () => {
  const semLista = [];
  const mexer = (documento, base) => {
    const caminhos = [];
    const andar = (v, c) => { if (v && typeof v === 'object') Object.keys(v).forEach((k) => andar(v[k], [...c, k])); else caminhos.push(c); };
    andar(base, []);
    caminhos.filter((c) => !['ID', 'ItemID', 'itemId', 'arquivo'].includes(c.at(-1))).forEach((c) => {
      const b = copia(base);
      const pai = c.slice(0, -1).reduce((o, k) => o[k], b);
      const k = c.at(-1);
      pai[k] = typeof pai[k] === 'boolean' ? !pai[k] : typeof pai[k] === 'number' ? pai[k] + 7
        : ({ Paga: 'TRUE', RenovaValidade: 'FALSE', Unidade: 'km', GarantiaMeses: '6', ValidaAte: '01/02/2029', modelo: 'Genérico', ValorCustomizado: 55, Desconto: 5 })[k] || 'OUTRO ' + pai[k];
      const r = comparar(documento, base, b);
      if (r === null) semLista.push(c.join('.'));
      else assert.ok(r.total > 0, c.join('.'));
    });
  };
  const rica = via();
  rica.entrada.os.Pagamentos = [{ Valor: 100, Data: '21/12/2026', Formas: 'Pix' }];
  mexer('via', rica);
  mexer('certificados', certs([cert('i1')]));
  // Estes não têm o que mostrar: o número da OS não muda, o total da foto é sempre a soma, GarantiaAte só vale com garantia
  // e a validade do certificado repete a de valores. A tela avisa sem a lista.
  assert.deepEqual(semLista, ['entrada.os.Numero', 'entrada.os.Paga', 'entrada.itens.0.procs.0.GarantiaAte', 'entrada.gerais.0.GarantiaAte',
    'entrada.certificados.0.validade', 'entrada.certificados.0.numero']);
});

// ---------- Versões aleatórias ----------

/** Números "aleatórios" sempre iguais (mulberry32), para um erro poder ser repetido. */
function sorteador(semente) {
  let a = semente;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function versaoAleatoria(rnd) {
  const um = (...l) => l[Math.floor(rnd() * l.length)];
  const varios = (n, f) => Array.from({ length: Math.floor(rnd() * (n + 1)) }, f);
  const p = () => proc(um('A', 'B', 'C', 'A', 'TROCA'), { Quantidade: um(1, 2, 3), Unidade: um('vez', 'km', 'hora'), ValorUnitario: um(0, 10, 99.9), Descricao: um('', 'UM TEXTO', 'OUTRO TEXTO AQUI'), GarantiaMeses: um('', '0', '3') });
  const ids = ['e1', 'e2', 'e3', 'e4'].sort(() => rnd() - 0.5);
  return via({
    os: { Numero: '7', ClienteNome: um('X', 'Y'), DataExpedicao: um('01/01/2026', '02/01/2026'), Tipos: um('Garantia', 'Preventiva', 'Preventiva; Retirada'), Total: 100, Paga: um('TRUE', 'FALSE'),
      Desconto: um('', 5, 10), QuemAcompanhou: um('', 'Z'), Observacoes: um('', 'A B C', 'A B D', 'Q'),
      Pagamentos: varios(3, () => ({ Valor: um(10, 20), Data: um('01/01/2026', '02/01/2026'), Formas: um('Pix', 'Dinheiro; Pix') })) },
    itens: varios(4, () => 0).map((_, i) => equip(ids[i], { Marca: um('', 'M', 'N') }, varios(4, p), { DefeitoRelatado: um('', 'D'), ValorCustomizado: um('', 77) })),
    gerais: varios(4, p),
  });
}

test('comparar: aplicar as modificações na versão antiga dá a nova (500 pares aleatórios)', () => {
  const rnd = sorteador(2026);
  const chave = (x) => JSON.stringify([x.nome, x.campos]);
  const listas = (m) => new Map([...m.antes, ...m.lista, ...m.depois].map((g) => [g.chave, g]));
  for (let n = 0; n < 500; n++) {
    const a = versaoAleatoria(rnd);
    const b = versaoAleatoria(rnd);
    const r = comparar('via', a, b);
    const ma = listas(modeloDaVersao('via', a));
    const mb = listas(modeloDaVersao('via', b));
    const itens = new Map((r ? r.grupos : []).map((g) => [g.chave, g.itens]));
    new Set([...ma.keys(), ...mb.keys()]).forEach((k) => {
      const ga = ma.get(k);
      const gb = mb.get(k);
      const its = itens.get(k) || [];
      if (!ga || !gb) { // equipamento que entrou ou saiu: um item só
        assert.deepEqual(its.map((i) => i.acao), [ga ? 'remocao' : 'inclusao']);
        return;
      }
      // Campos: troca o valor dos que estão na lista (o restante a pagar só entra quando existe nas duas).
      const campos = Object.fromEntries((ga.campos || []).map((c) => [c.id, c.valor]));
      its.filter((i) => i.campo).forEach((i) => { assert.equal(campos[i.campo], i.valorAntes); campos[i.campo] = i.valorDepois; });
      (gb.campos || []).filter((c) => !c.soSeAmbos && !c.soSeIgual).forEach((c) => assert.equal(campos[c.id], c.valor, k + '.' + c.id));
      // Partes: tira as removidas e as trocadas, põe as incluídas e as novas.
      const partes = (ga.partes || []).map(chave);
      its.filter((i) => i.parteAntes).forEach((i) => { const p = partes.indexOf(chave(i.parteAntes)); assert.ok(p >= 0); partes.splice(p, 1); });
      its.filter((i) => i.parteDepois).forEach((i) => partes.push(chave(i.parteDepois)));
      assert.deepEqual(partes.sort(), (gb.partes || []).map(chave).sort(), 'par ' + n + ', ' + k);
    });
    // Ao contrário: as inclusões viram remoções, na mesma quantidade.
    const volta = comparar('via', b, a);
    const contar = (x, acao) => (x ? x.grupos.flatMap((g) => g.itens).filter((i) => i.acao === acao).length : 0);
    assert.equal(contar(r, 'inclusao'), contar(volta, 'remocao'));
    assert.equal(comparar('via', a, copia(a)).total, 0);
  }
});

test('texto comprido: marca só as palavras que mudaram; quase tudo diferente sai sem marca', () => {
  const m = marcarPalavras('RETIRAR NA RECEPÇÃO.', 'RETIRAR NA RECEPÇÃO ATÉ AS 17H.');
  assert.deepEqual(m.para.filter((p) => p.mudou).map((p) => p.t.trim()), ['ATÉ AS 17H']);
  assert.ok(m.de.every((p) => !p.mudou));
  assert.ok(marcarPalavras('UM DOIS TRÊS', 'QUATRO CINCO SEIS').para.every((p) => !p.mudou));
  [['A  B\nC', 'A B C'], ['', 'X'], ['a'.repeat(5), 'b c '.repeat(900)]].forEach(([de, para]) => {
    const x = marcarPalavras(de, para);
    assert.equal(plano(x.de), de);
    assert.equal(plano(x.para), para);
  });
});

test('parear: repetidos são juntados na ordem', () => {
  const r = parear(['a', 'a', 'b'], ['a', 'c', 'a', 'a'], [(x) => x]);
  assert.deepEqual(r.pares.map((p) => [p.de, p.para]), [[0, 0], [1, 2]]);
  assert.deepEqual([r.removidos, r.incluidos], [['b'], ['c', 'a']]);
});
