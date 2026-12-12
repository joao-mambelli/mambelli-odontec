/**
 * Recalcula, a partir das OS, o "a receber por mês" (aReceberMes) do resumo estatisticas/{ano}, usado pelo
 * gráfico de valores (Versão 107). O app passa a somar esse campo a cada OS concluída, paga ou reaberta; este
 * script preenche o que veio antes. Roda uma vez, DEPOIS de publicar a versão que grava o campo.
 *
 * Também confere, sem mudar nada:
 *   - se cada OS tem os campos ano e mes certos (a janela do mês das Estatísticas busca as OS por eles);
 *   - se os outros números do resumo (total, valores, por mês, por cliente...) batem com as OS.
 * Com --gravar, só o aReceberMes de cada ano é regravado (e o ano/mes das OS que estiverem errados).
 * A leitura e a gravação correm numa transação: se o app gravar no meio, o Firestore repete a conta.
 *
 * Uso:
 *   node ferramentas/atualizar-estatisticas.mjs --emulador [--gravar]          → emulador (demo-mambelli)
 *   node ferramentas/atualizar-estatisticas.mjs <pasta-segredos> [--gravar]     → banco real (mambelli-odontec)
 * Na pasta de segredos: firebase-admin.json (chave de conta de serviço; apagar depois de usar).
 * Sem --gravar, só mostra o que seria feito.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { contabilOS, deltaEstatisticas, derivadosOS } from '../js/modelo.js';

const args = process.argv.slice(2);
const gravar = args.includes('--gravar');
const emulador = args.includes('--emulador');
const pasta = args.find((a) => !a.startsWith('--'));
if (!emulador && !pasta) {
  console.error('Uso: node ferramentas/atualizar-estatisticas.mjs (--emulador | <pasta-segredos>) [--gravar]');
  process.exit(1);
}

const { initializeApp, cert } = await import('firebase-admin/app');
const { getFirestore } = await import('firebase-admin/firestore');
if (emulador) {
  process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  initializeApp({ projectId: 'demo-mambelli' });
} else {
  const conta = JSON.parse(readFileSync(join(pasta, 'firebase-admin.json'), 'utf8'));
  initializeApp({ credential: cert(conta), projectId: 'mambelli-odontec' });
}
const db = getFirestore();
console.log((emulador ? 'EMULADOR' : 'BANCO REAL') + (gravar ? ' · gravando' : ' · só conferindo (sem --gravar)'));

/** Mapa sem as chaves zeradas (o increment deixa zeros no banco). */
const semZeros = (m) => Object.fromEntries(Object.entries(m || {}).filter(([, v]) => v));
const igual = (a, b) => JSON.stringify(Object.entries(semZeros(a)).sort()) === JSON.stringify(Object.entries(semZeros(b)).sort());

const relatorio = await db.runTransaction(async (tx) => {
  const [osSnap, eqSnap, estSnap] = await Promise.all([
    tx.get(db.collection('os')),
    tx.get(db.collection('equipamentos')),
    tx.get(db.collection('estatisticas')),
  ]);
  const tiposEquip = new Map(eqSnap.docs.map((d) => [d.id, d.data().Tipo]));

  // Resumo de cada ano, somado de novo a partir das OS.
  const calculado = {};
  const corrigirOS = [];
  osSnap.docs.forEach((d) => {
    const os = { ...d.data(), ID: d.id };
    const der = derivadosOS(os);
    if (os.ano !== der.ano || os.mes !== der.mes) corrigirOS.push({ ref: d.ref, id: d.id, de: [os.ano, os.mes], para: [der.ano, der.mes] });
    const delta = deltaEstatisticas(null, contabilOS(os, tiposEquip));
    Object.entries(delta).forEach(([ano, campos]) => {
      const a = calculado[ano] || (calculado[ano] = {});
      Object.entries(campos).forEach(([k, v]) => {
        if (k === 'nomes') return;
        if (typeof v === 'object') {
          const m = a[k] || (a[k] = {});
          Object.entries(v).forEach(([c, n]) => { m[c] = (m[c] || 0) + n; });
        } else a[k] = (a[k] || 0) + v;
      });
    });
  });

  const guardado = Object.fromEntries(estSnap.docs.map((d) => [d.id, d.data()]));
  const anos = [...new Set([...Object.keys(calculado), ...Object.keys(guardado)])].sort();
  const linhas = [];
  const escrever = [];
  for (const ano of anos) {
    const c = calculado[ano] || {};
    const g = guardado[ano] || {};
    const campos = ['total', 'faturado', 'aReceber', 'porMes', 'valorMes', 'porCliente', 'porTipoOS', 'porProc', 'porEquip'];
    const diferentes = campos.filter((k) => (typeof (c[k] ?? g[k]) === 'object' ? !igual(c[k], g[k]) : (c[k] || 0) !== (g[k] || 0)));
    const novoMes = semZeros(c.aReceberMes);
    const mesmoMes = igual(novoMes, g.aReceberMes);
    linhas.push(`${ano}: ${c.total || 0} serviços · a receber R$ ${((c.aReceber || 0) / 100).toFixed(2)} · aReceberMes ${JSON.stringify(novoMes)}`
      + (mesmoMes ? ' (já está certo)' : ' → gravar')
      + (diferentes.length ? `\n   ATENÇÃO: no banco não batem com as OS: ${diferentes.join(', ')}` : ''));
    if (!mesmoMes) {
      if (!guardado[ano]) linhas.push(`   (sem documento estatisticas/${ano} no banco: não é criado aqui)`);
      else escrever.push([db.collection('estatisticas').doc(ano), novoMes]);
    }
  }
  if (gravar) {
    // update troca o mapa inteiro (meses que não têm mais nada a receber somem).
    escrever.forEach(([ref, mapa]) => tx.update(ref, { aReceberMes: mapa }));
    corrigirOS.forEach((o) => tx.update(o.ref, { ano: o.para[0], mes: o.para[1] }));
  }
  return { linhas, corrigirOS, nOS: osSnap.size, nEscrever: escrever.length };
});

console.log(`${relatorio.nOS} OS lidas.`);
relatorio.linhas.forEach((l) => console.log(l));
if (relatorio.corrigirOS.length) {
  console.log(`OS com ano/mês errados (${relatorio.corrigirOS.length}):`);
  relatorio.corrigirOS.forEach((o) => console.log(`   OS ${o.id}: ${JSON.stringify(o.de)} → ${JSON.stringify(o.para)}`));
} else console.log('Todas as OS têm ano e mês certos.');
console.log(gravar ? `Gravado: aReceberMes de ${relatorio.nEscrever} ano(s), ${relatorio.corrigirOS.length} OS.` : 'Nada gravado (use --gravar).');
