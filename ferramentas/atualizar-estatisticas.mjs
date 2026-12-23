/**
 * Refaz, a partir das OS, o resumo das Estatísticas (estatisticas/{ano}) no formato da versão 119:
 * números do topo no ano da conclusão; quadro "Quantidade de OS" (qtdOS, qtdCliente, qtdTipoOS, qtdEquip) com toda OS,
 * no ano da conclusão ou, se não concluída, da expedição; gráfico de serviços (concluídas e abertas, com e sem cobrança) e de
 * valores (pago, não pago) cada um no seu mês (ver datasDaOS em js/modelo.js).
 * Em cada OS, regrava o que mudou entre os campos que o app deriva: contabilizado (o que ela soma no resumo),
 * mesServ, mesesValor e mesValor (a janela do mês busca as OS por eles), ano e mes.
 * Roda uma vez DEPOIS de publicar cada versão que muda o formato (108; 109 separou a sem cobrança em concluídas
 * e abertas; 110 criou o quadro "Quantidade de OS"; 119 somou também por mês, para o filtro de meses). Pode rodar de novo: o resultado é o mesmo.
 * Com --gravar, cada estatisticas/{ano} é trocado inteiro pelo calculado (os campos antigos somem).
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

/** JSON com as chaves em ordem e sem os zeros que o increment deixa (para comparar). */
const limpo = (v) => {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    return Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== 0).map((k) => [k, limpo(v[k])]));
  }
  return v;
};
const igual = (a, b) => JSON.stringify(limpo(a ?? null)) === JSON.stringify(limpo(b ?? null));

const relatorio = await db.runTransaction(async (tx) => {
  const [osSnap, eqSnap, estSnap] = await Promise.all([
    tx.get(db.collection('os')),
    tx.get(db.collection('equipamentos')),
    tx.get(db.collection('estatisticas')),
  ]);
  const tiposEquip = new Map(eqSnap.docs.map((d) => [d.id, d.data().Tipo]));

  const calculado = {};
  const mudarOS = [];
  osSnap.docs.forEach((d) => {
    const os = { ...d.data(), ID: d.id };
    const der = derivadosOS(os);
    const contab = contabilOS(os, tiposEquip);
    const campos = {};
    if (!igual(os.contabilizado, contab)) campos.contabilizado = contab;
    ['mesServ', 'mesesValor', 'mesValor', 'ano', 'mes'].forEach((k) => { if (!igual(os[k], der[k])) campos[k] = der[k]; });
    if (Object.keys(campos).length) mudarOS.push({ ref: d.ref, id: d.id, campos });
    Object.entries(deltaEstatisticas(null, contab)).forEach(([ano, somas]) => {
      const a = calculado[ano] || (calculado[ano] = {});
      Object.entries(somas).forEach(([k, v]) => {
        if (k === 'nomes') { a.nomes = { ...(a.nomes || {}), ...v }; return; }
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
    const c = calculado[ano] || null;
    const g = guardado[ano] || null;
    const mesmo = igual(c, g);
    const resumo = c ? `${c.qtdOS || 0} OS · ${c.total || 0} serviços concluídos · faturado R$ ${((c.faturado || 0) / 100).toFixed(2)}`
      + ` · concluídas ${JSON.stringify(c.concluidasMes || {})} · abertas ${JSON.stringify(c.abertasMes || {})}`
      + ` · concluídas sem cobrança ${JSON.stringify(c.concluidasSemCobMes || {})}`
      + ` · abertas sem cobrança ${JSON.stringify(c.abertasSemCobMes || {})} · pago ${JSON.stringify(c.pagoMes || {})}`
      + ` · não pago ${JSON.stringify(c.naoPagoMes || {})}` : 'nada a somar';
    linhas.push(`${ano}: ${resumo}${mesmo ? ' (já está certo)' : g ? ' → regravar' : ' → criar'}`);
    if (!mesmo) escrever.push([db.collection('estatisticas').doc(ano), c]);
  }
  if (gravar) {
    escrever.forEach(([ref, dados]) => (dados ? tx.set(ref, dados) : tx.delete(ref)));
    mudarOS.forEach((o) => tx.update(o.ref, o.campos));
  }
  return { linhas, mudarOS, nOS: osSnap.size, nEscrever: escrever.length };
});

console.log(`${relatorio.nOS} OS lidas.`);
relatorio.linhas.forEach((l) => console.log(l));
if (relatorio.mudarOS.length) {
  console.log(`OS a atualizar (${relatorio.mudarOS.length}):`);
  relatorio.mudarOS.forEach((o) => console.log(`   OS ${o.id}: ${Object.keys(o.campos).join(', ')}`));
} else console.log('Todas as OS já estão certas.');
console.log(gravar ? `Gravado: ${relatorio.nEscrever} ano(s), ${relatorio.mudarOS.length} OS.` : 'Nada gravado (use --gravar).');
