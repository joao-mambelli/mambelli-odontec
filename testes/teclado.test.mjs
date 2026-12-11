/** Teclado de números do app com o cursor fora do fim (regras.js: teclarDigitos e posicaoCursor). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { teclarDigitos, posicaoCursor, mascaraTelefone, mascaraReais } from '../js/regras.js';

/** Aplica a tecla como o teclado do app: devolve o texto com o cursor marcado por "|". */
function teclar(comCursor, tecla, mascara) {
  const ini = comCursor.indexOf('|');
  const fim = comCursor.lastIndexOf('|') - (comCursor.indexOf('|') === comCursor.lastIndexOf('|') ? 0 : 1);
  const texto = comCursor.replace(/\|/g, '');
  const { digitos, depois } = teclarDigitos(texto, ini, fim, tecla);
  const novo = mascara(digitos);
  const pos = posicaoCursor(novo, depois);
  return novo.slice(0, pos) + '|' + novo.slice(pos);
}
const reais = (d) => mascaraReais(d.replace(/^0+/, ''));

test('telefone: digita e apaga no meio, e a máscara mantém o cursor depois do mesmo dígito', () => {
  assert.equal(teclar('(19) 9|123-4567', '8', mascaraTelefone), '(19) 98|123-4567');
  assert.equal(teclar('(19) 98|123-4567', 'apagar', mascaraTelefone), '(19) 9|123-4567');
  assert.equal(teclar('(19) 9123-|4567', 'apagar', mascaraTelefone), '(19) 912|4-567');
  assert.equal(teclar('(19) 9123-4567|', '0', mascaraTelefone), '(19) 91234-5670|');
  assert.equal(teclar('(|19) 9123-4567', 'apagar', mascaraTelefone), '(|19) 9123-4567');
});

test('telefone: seleção é trocada pela tecla ou apagada', () => {
  assert.equal(teclar('(19) |9123|-4567', '5', mascaraTelefone), '(19) 5|456-7');
  assert.equal(teclar('(19) |9123|-4567', 'apagar', mascaraTelefone), '(19|) 4567');
});

test('valor em reais: digita no meio e apaga com o cursor antes dos centavos', () => {
  assert.equal(teclar('1|50,00', '2', reais), '1.2|50,00');
  assert.equal(teclar('150|,00', 'apagar', reais), '15|,00');
  assert.equal(teclar('0,05|', '00', reais), '5,00|');
  assert.equal(teclar('1|0,05', 'apagar', reais), '|0,05');
});
