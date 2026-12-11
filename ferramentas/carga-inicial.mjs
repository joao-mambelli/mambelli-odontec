/**
 * Carga inicial do Firebase (projeto mambelli-odontec) a partir da base de TESTE do Apps Script:
 * tipos de equipamento, procedimentos do catálogo, Perfil (com dias de alerta), logo, assinatura e os modelos de
 * certificado (Autoclave e Genérico). Clientes, equipamentos e OS NÃO vêm (base limpa). Contador: primeira OS = 1950.
 *
 * Só LÊ o backend (ações carregar, imagemPerfil e modeloCertificado); não muda a planilha nem o script.
 * Uso (a pasta de segredos fica fora do repositório):
 *   node ferramentas/carga-inicial.mjs <pasta-segredos>            → só mostra o que seria gravado
 *   node ferramentas/carga-inicial.mjs <pasta-segredos> --gravar   → grava no Firestore (firebase-admin)
 * Ficam de fora os tipos e procedimentos de teste listados em EXCLUIR (decisão do usuário, 11/12).
 * Na pasta: chave-backend.txt, url-backend-teste.txt e firebase-admin.json (chave de conta de serviço).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const [pasta, opcao] = process.argv.slice(2);
if (!pasta) {
  console.error('Uso: node ferramentas/carga-inicial.mjs <pasta-segredos> [--gravar]');
  process.exit(1);
}
const gravar = opcao === '--gravar';
const EXCLUIR = new Set(['TSTF', 'Teste Laudo 2']);
const ler = (nome) => readFileSync(join(pasta, nome), 'utf8').trim();
const CHAVE = ler('chave-backend.txt');
const URL_BACKEND = ler('url-backend-teste.txt');
const LIMITE_DOC = 1000 * 1024; // o Firestore aceita até 1 MiB por documento

async function pedir(acao, params = {}) {
  const r = await fetch(URL_BACKEND, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...params, chave: CHAVE, acao }),
    redirect: 'follow',
  });
  const corpo = await r.json();
  if (!corpo.ok) throw new Error(acao + ': ' + (corpo.erro || corpo.codigo));
  return corpo.dados;
}

const sha256 = (texto) => createHash('sha256').update(texto, 'utf8').digest('hex');
const agora = () => new Date().toISOString();
const idDe = (nome) => String(nome).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tipo';

// ---------- Leitura do backend de teste ----------

const tudo = await pedir('carregar');
const imagens = new Map(); // hash → { tipo, dados }
function versao(tipo, dados, rotulo) {
  if (!dados) return '';
  if (dados.length > LIMITE_DOC) throw new Error(`${rotulo}: ${Math.round(dados.length / 1024)} KB, acima do limite de um documento do Firestore.`);
  const hash = sha256(dados);
  imagens.set(hash, { tipo, dados, rotulo });
  return hash;
}

const perfilAntigo = { ...tudo.perfil };
delete perfilAntigo.temLogo;
delete perfilAntigo.temAssinatura;
const perfil = { ...perfilAntigo, diasAlerta: parseInt(tudo.config.DiasAlertaVencendo, 10) || 30, AtualizadoEm: agora() };
for (const qual of ['logo', 'assinatura']) {
  const r = await pedir('imagemPerfil', { qual });
  perfil[qual] = r.base64 ? versao(r.tipo, 'data:' + r.tipo + ';base64,' + r.base64, qual) : '';
}

const modelos = {};
for (const [nome, doc] of [['Autoclave', 'Autoclave'], ['Genérico', 'Generico']]) {
  const m = await pedir('modeloCertificado', { nome });
  const tipoFundo = (m.fundo.match(/^data:([^;]+);/) || [])[1] || 'image/jpeg';
  modelos[doc] = {
    modelo: versao('application/json', JSON.stringify(m.modelo), 'modelo ' + nome),
    fundo: versao(tipoFundo, m.fundo, 'fundo ' + nome),
  };
}

const tipos = tudo.tipos.filter((t) => !EXCLUIR.has(t.Nome)).map((t) => ({ id: idDe(t.Nome), dados: { Nome: t.Nome, GeraCertificado: !!t.GeraCertificado, TextoModelo: t.TextoModelo || '' } }));
const procedimentos = tudo.procedimentos.filter((p) => !EXCLUIR.has(p.Nome) && !EXCLUIR.has(p.Tipo)).map((p) => {
  const { ID, ...campos } = p;
  return { id: String(ID), dados: campos };
});

// ---------- Resumo ----------

console.log(gravar ? 'GRAVANDO no Firestore (projeto mambelli-odontec):' : 'Simulação (nada gravado). Seria gravado:');
console.log(`- ${tipos.length} tipos: ${tipos.map((t) => t.dados.Nome).join(', ')}`);
console.log(`- ${procedimentos.length} procedimentos: ${procedimentos.map((p) => p.dados.Nome + (p.dados.Tipo ? ' (' + p.dados.Tipo + ')' : '')).join('; ')}`);
console.log(`- Perfil: ${perfil.nome} · responsável ${perfil.responsavel} · alerta de ${perfil.diasAlerta} dias · logo ${perfil.logo ? 'sim' : 'não'} · assinatura ${perfil.assinatura ? 'sim' : 'não'}`);
console.log(`- Modelos: ${Object.keys(modelos).join(', ')}`);
console.log(`- ${imagens.size} versões de imagem/modelo: ${[...imagens.values()].map((i) => `${i.rotulo} ${Math.round(i.dados.length / 1024)} KB`).join(', ')}`);
console.log('- Contador: ultimaOS 1949 (primeira OS = 1950), só se ainda não existir');

if (!gravar) process.exit(0);

// ---------- Gravação ----------

const { initializeApp, cert } = await import('firebase-admin/app');
const { getFirestore } = await import('firebase-admin/firestore');
const conta = JSON.parse(readFileSync(join(pasta, 'firebase-admin.json'), 'utf8'));
initializeApp({ credential: cert(conta), projectId: 'mambelli-odontec' });
const db = getFirestore();

const contador = db.doc('config/contador');
if ((await contador.get()).exists) {
  console.log('Contador já existe: não mudou.');
} else {
  await contador.create({ ultimaOS: 1949 });
}
for (const [hash, img] of imagens) {
  const ref = db.doc('imagens/' + hash);
  if (!(await ref.get()).exists) await ref.create({ tipo: img.tipo, dados: img.dados, criadaEm: agora() });
}
const lote = db.batch();
lote.set(db.doc('config/perfil'), perfil);
tipos.forEach((t) => lote.set(db.doc('tipos/' + t.id), t.dados));
procedimentos.forEach((p) => lote.set(db.doc('procedimentos/' + p.id), p.dados));
Object.entries(modelos).forEach(([nome, m]) => lote.set(db.doc('modelos/' + nome), m));
await lote.commit();
console.log('Carga inicial gravada.');
