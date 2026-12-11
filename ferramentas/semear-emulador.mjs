/**
 * Dados de exemplo no EMULADOR (projeto demo-mambelli), para conferir o app no navegador sem tocar no projeto
 * de verdade: contador, perfil, tipos, procedimentos, um modelo de certificado simples e a conta de teste.
 * Uso, com os emuladores ligados (npm run emuladores): node ferramentas/semear-emulador.mjs
 * A conta "Pai (teste)" aparece na janela de login do emulador; as regras do emulador aceitam o UID dela
 * (ferramentas/regras-emulador.mjs gera as regras com esse UID).
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';

export const UID_TESTE = 'uid-pai-teste';
const PROJETO = 'demo-mambelli';
const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8').replace('KIowiPV7TXQJMFQuaFtsuI5OjuB2', UID_TESTE);

const env = await initializeTestEnvironment({
  projectId: PROJETO,
  firestore: { host: '127.0.0.1', port: 8080, rules: regras },
});

const modelo = {
  pagina: { largura: 842, altura: 596 },
  fonte: 'Helvetica',
  arte: { svg: '<svg xmlns="http://www.w3.org/2000/svg" width="842" height="596"><rect x="18" y="18" width="806" height="560" fill="none" stroke="#0F5F5F" stroke-width="6"/><rect x="30" y="30" width="782" height="536" fill="none" stroke="#C9D8D5" stroke-width="2"/></svg>', x: 0, y: 0, largura: 842, altura: 596 },
  campos: [
    { texto: 'CERTIFICADO', x: 0, y: 70, largura: 842, tamanho: 34, negrito: true, alinhamento: 'center', cor: '#0A4545' },
    { texto: '{{Clinica}}', x: 71, y: 140, largura: 700, tamanho: 20, negrito: true, alinhamento: 'center' },
    { texto: '{{ClinicaCNPJ}}', x: 71, y: 168, largura: 700, tamanho: 12, alinhamento: 'center' },
    { texto: '{{Texto}}', x: 91, y: 210, largura: 660, tamanho: 13, alinhamento: 'justify', recuo: 30, entrelinha: 1.3 },
    { texto: 'Data: {{Data}}     Validade: {{Validade}}', x: 91, y: 470, largura: 330, tamanho: 12 },
    { texto: '{{Tecnico}}', x: 470, y: 500, largura: 280, tamanho: 12, negrito: true, alinhamento: 'center' },
    { texto: '{{TecnicoCNPJ}}', x: 470, y: 516, largura: 280, tamanho: 10, alinhamento: 'center' },
  ],
  assinatura: { x: 520, y: 430, largura: 180, altura: 66 },
};
const json = JSON.stringify(modelo);
const hash = createHash('sha256').update(json).digest('hex');

await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, 'config/contador'), { ultimaOS: 1949 });
  await setDoc(doc(db, 'config/perfil'), {
    nome: 'EMPRESA DE TESTE', cnpj: '00.000.000/0001-00', responsavel: 'TÉCNICO DE TESTE', telefone: '', whatsapp: '',
    email: '', cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: 'CIDADE', uf: 'SP', diasAlerta: 30,
    logo: '', assinatura: '',
  });
  await setDoc(doc(db, 'tipos/autoclave'), { Nome: 'Autoclave', GeraCertificado: true, TextoModelo: 'CERTIFICO QUE O EQUIPAMENTO [TIPO] [MARCA] [MODELO] [IDENTIFICACAO] PASSOU POR MANUTENÇÃO PREVENTIVA (OS [OS]).' });
  await setDoc(doc(db, 'tipos/compressor'), { Nome: 'Compressor', GeraCertificado: false, TextoModelo: '' });
  const proc = (id, campos) => setDoc(doc(db, 'procedimentos', id), {
    Descricao: '', DescricaoPadrao: '', GarantiaPadraoMeses: '0', ValidadePadraoMeses: '0', Unidade: 'vez', Ativo: 'TRUE', ...campos,
  });
  await proc('laudo', { Nome: 'Laudo de validação', Tipo: 'Autoclave', ValorPadrao: 380, ValidadePadraoMeses: '12' });
  await proc('revisao', { Nome: 'Revisão', Tipo: 'Compressor', ValorPadrao: 150, GarantiaPadraoMeses: '3' });
  await proc('deslocamento', { Nome: 'Deslocamento', Tipo: '', Unidade: 'km', ValorPadrao: 2 });
  await setDoc(doc(db, 'imagens', hash), { tipo: 'application/json', dados: json });
  await setDoc(doc(db, 'modelos/Autoclave'), { modelo: hash, fundo: '' });
  await setDoc(doc(db, 'modelos/Generico'), { modelo: hash, fundo: '' });
});
await env.cleanup();

// Conta de teste no emulador do Authentication (login pelo Google simulado).
const r = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${PROJETO}/accounts:batchCreate`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
  body: JSON.stringify({
    users: [{
      localId: UID_TESTE, email: 'pai.teste@example.com', displayName: 'Pai (teste)', emailVerified: true,
      providerUserInfo: [{ providerId: 'google.com', rawId: 'google-pai-teste', email: 'pai.teste@example.com', displayName: 'Pai (teste)' }],
    }],
  }),
});
console.log('Conta de teste:', r.status, await r.text());
console.log('Emulador pronto.');
