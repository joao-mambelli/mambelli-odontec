/** Entrada, textos e medidas dos documentos gerados no aparelho (js/gerar-pdf.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entradaVia, textoParaPdf, definicaoParaPdf, medidasImagem } from '../js/gerar-pdf.js';
import { definicaoOS, montarPdfOS } from '../js/pdf-os.js';
import { pagamentoOS, tiposDaOS } from '../js/regras.js';

const osCompleta = (campos) => ({
  os: { ID: 'O1', Numero: '7', ClienteID: '', ClienteNome: 'CLÍNICA', DataExpedicao: '11/12/2026', Tipos: 'Manutenção preventiva', Total: 250, Paga: 'FALSE', ...campos },
  itens: [],
  gerais: [],
});

test('via da OS: a entrada leva o que a etiqueta do pagamento e os tipos precisam', () => {
  assert.equal(pagamentoOS(entradaVia(osCompleta()).os), 'pendente');
  assert.equal(pagamentoOS(entradaVia(osCompleta({ Paga: 'TRUE' })).os), 'paga');
  assert.equal(pagamentoOS(entradaVia(osCompleta({ Total: 0 })).os), 'semcobranca');
  assert.equal(pagamentoOS(entradaVia(osCompleta({ Tipos: 'Cortesia' })).os), 'semcobranca');
  assert.deepEqual(tiposDaOS(entradaVia(osCompleta()).os), ['Manutenção preventiva']);
});

test('via da OS: desconto, acréscimo, pagamentos e o que falta; nunca os juros nem o valor recebido', () => {
  const c = osCompleta({
    Total: 960, Acrescimo: 60, Pagamentos: [{
      ID: 'g1', Valor: 320, Data: '23/12/2026', Formas: 'Cartão de crédito', Cartao: { Parcelas: 6, Juros: 'eu', Recebido: 301, Recebimento: 'avista' },
    }],
  });
  c.gerais = [{ Nome: 'PLACA', Quantidade: 1, ValorUnitario: 900 }];
  const entrada = entradaVia(c);
  assert.equal(pagamentoOS(entrada.os), 'parte');
  assert.ok(!JSON.stringify(entrada).includes('301'));
  const textos = (os) => JSON.stringify(definicaoOS({ ...entrada, os, geraCertificado: () => false }).content).replace(/\u00a0/g, ' ');
  const t = textos(entrada.os);
  ['Subtotal', 'Acréscimo por parcelamento', '+ R$ 60,00', 'R$ 960,00', 'Pago em parte', '23/12/2026 · Cartão de crédito', 'Restante a pagar', 'R$ 640,00']
    .forEach((x) => assert.ok(t.includes(x), x));
  assert.ok(!t.includes('Desconto'));
  assert.ok(!textos({ ...entrada.os, Pagamentos: [{ Valor: 960, Data: '23/12/2026', Formas: 'Pix' }] }).includes('Restante'));
  // OS sem acréscimo nem lista de pagamentos: nenhum campo a mais (a impressão das já compartilhadas não muda).
  const antiga = entradaVia(osCompleta({ Paga: 'TRUE' })).os;
  assert.ok(!('Acrescimo' in antiga) && !('Pagamentos' in antiga));
});

test('imagem da OS: 3× a largura do design; OS muito comprida cabe no limite do canvas', () => {
  const comum = medidasImagem(315, 900);
  assert.deepEqual([comum.largura, comum.altura], [1260, 3600]);
  const comprida = medidasImagem(315, 8000);
  assert.equal(comprida.altura, 16000);
  assert.equal(comprida.largura, 630);
});

test('PDF: letras fora da fonte viram as equivalentes ("N⁰" → "Nº")', () => {
  assert.equal(textoParaPdf('N⁰ 12 · 1ᵒ · 2ᵃ · Nº'), 'Nº 12 · 1º · 2ª · Nº');
  const img = 'data:image/png;base64,⁰';
  const def = definicaoParaPdf({ content: [{ text: ['N⁰ ', { text: 'x⁰' }] }, { image: img }], f: () => 1 });
  assert.deepEqual(def.content[0].text, ['Nº ', { text: 'xº' }]);
  assert.equal(def.content[1].image, img);
  assert.equal(typeof def.f, 'function');
});

test('PDF da OS: tipo do equipamento acima da marca e do modelo', () => {
  const cabecalho = (equipamento) => {
    const def = definicaoOS({
      ...osCompleta(), itens: [{ item: { RenovaValidade: 'FALSE' }, procs: [], equipamento }], cliente: null, perfil: {}, geraCertificado: () => false,
    });
    const tabelas = [];
    const procurar = (n) => {
      if (Array.isArray(n)) n.forEach(procurar);
      else if (n && typeof n === 'object') {
        if (n.fillColor && n.stack) tabelas.push(n.stack);
        Object.values(n).forEach(procurar);
      }
    };
    procurar(def.content);
    return tabelas[0].map(({ text }) => (Array.isArray(text) ? text.map((t) => t.text || t).join('') : text));
  };
  assert.deepEqual(cabecalho({ Tipo: 'AUTOCLAVE', Marca: 'CRISTÓFOLI', Modelo: 'VITALE 21', NumeroSerie: '' }).slice(0, 2), ['AUTOCLAVE', 'CRISTÓFOLI VITALE 21']);
  // Sem marca nem modelo, o tipo fica na linha do nome.
  assert.equal(cabecalho({ Tipo: 'AUTOCLAVE', Marca: '', Modelo: '', NumeroSerie: '' })[0], 'AUTOCLAVE');
});

test('via da OS: gerar várias versões ao mesmo tempo (histórico) não mistura as medidas da etiqueta do pagamento', async () => {
  // Imita o pdfmake: a primeira montagem demora e informa a posição da etiqueta; a segunda só recebe a definição.
  const criar = (topo, espera) => (def) => ({
    def,
    getBuffer: async () => {
      if (!def.pageBreakBefore) return;
      await new Promise((ok) => { setTimeout(ok, espera); });
      def.pageBreakBefore({ id: 'etiqueta', startPosition: { top: topo, left: 200 } });
      await new Promise((ok) => { setTimeout(ok, espera); });
    },
  });
  const d = { ...osCompleta(), cliente: null, perfil: {}, geraCertificado: () => false };
  const versoes = [[100, 5], [300, 15], [500, 1]];
  const docs = await Promise.all(versoes.map(([topo, espera]) => montarPdfOS(criar(topo, espera), d)));
  const fundos = docs.map(({ def }) => def.content.flatMap((n) => n.canvas || []).find((c) => c.color === '#FCEBD9'));
  assert.deepEqual(fundos.map((f) => f && f.y + 1.5), [100, 300, 500]);
});
