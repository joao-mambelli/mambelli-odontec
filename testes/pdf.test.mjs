/** Entrada, textos e medidas dos documentos gerados no aparelho (js/gerar-pdf.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entradaVia, textoParaPdf, definicaoParaPdf, medidasImagem } from '../js/gerar-pdf.js';
import { definicaoOS } from '../js/pdf-os.js';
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
