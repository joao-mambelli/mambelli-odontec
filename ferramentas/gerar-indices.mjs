/**
 * Gera o firestore.indexes.json. A lista de OS combina filtros (situação, pagamento, ano, mês e tipo ou
 * busca) com a ordem pelo número; cada combinação usada pede um índice composto, então todos são gerados aqui.
 * Uso: node ferramentas/gerar-indices.mjs
 */
import { writeFileSync } from 'node:fs';

const asc = (fieldPath) => ({ fieldPath, order: 'ASCENDING' });
const desc = (fieldPath) => ({ fieldPath, order: 'DESCENDING' });
const contem = (fieldPath) => ({ fieldPath, arrayConfig: 'CONTAINS' });
const indice = (collectionGroup, fields) => ({ collectionGroup, queryScope: 'COLLECTION', fields });

const indexes = [];
const opcionais = ['Situacao', 'pg', 'ano', 'mes'];
for (let m = 0; m < 1 << opcionais.length; m++) {
  const iguais = opcionais.filter((_, i) => m & (1 << i)).map(asc);
  for (const lista of [null, 'tipos', 'busca']) {
    indexes.push(indice('os', [asc('excluido'), ...iguais, ...(lista ? [contem(lista)] : []), desc('numero')]));
  }
}
indexes.push(
  indice('os', [asc('ClienteID'), asc('excluido'), desc('numero')]),
  indice('os', [contem('equipamentoIds'), asc('excluido')]),
  indice('os', [asc('excluido'), desc('excluidoQuando')]),
  indice('clientes', [asc('excluido'), asc('proximoVencimento'), asc('Nome')]),
  indice('clientes', [asc('excluido'), contem('busca'), asc('proximoVencimento'), asc('Nome')]),
  indice('clientes', [asc('excluido'), asc('Nome')]),
  indice('clientes', [asc('excluido'), desc('excluidoQuando')]),
  indice('compartilhamentos', [asc('documento'), desc('em')]),
);

writeFileSync(new URL('../firestore.indexes.json', import.meta.url), JSON.stringify({ indexes, fieldOverrides: [] }, null, 2) + '\n');
console.log(indexes.length + ' índices');
