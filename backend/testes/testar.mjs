// Testes do backend contra a planilha de TESTE.
// Uso: node testar.mjs <URL do app da Web> <arquivo com a chave>
// Cria um cliente "TESTE BACKEND" com 2 equipamentos, 2 OS e 2 procedimentos; a limpeza é feita depois.
import { readFileSync } from 'node:fs';

const [url, arquivoChave] = process.argv.slice(2);
const chave = readFileSync(arquivoChave, 'utf8').trim();
let falhas = 0;

async function chamar(acao, params = {}, chaveUsada = chave) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ chave: chaveUsada, acao, ...params }),
    redirect: 'follow',
  });
  const texto = await r.text();
  try { return JSON.parse(texto); } catch { throw new Error('Resposta não é JSON: ' + texto.slice(0, 200)); }
}
function confere(nome, cond, extra = '') {
  console.log((cond ? 'OK   ' : 'FALHA') + ' ' + nome + (extra ? ' — ' + extra : ''));
  if (!cond) falhas++;
}
const ultimo = (lista) => lista[lista.length - 1];
// A OS em PDF é gerada no app; aqui basta um arquivo que comece como PDF.
const PDF = Buffer.from('%PDF-1.4\n% OS de teste do backend\n%%EOF\n').toString('base64');
const porId = (lista, id) => lista.find((x) => x.ID === id);

let r = await chamar('carregar', {}, 'chave-errada-1234567890');
confere('chave errada é recusada', !r.ok && r.codigo === 'CHAVE');
r = await chamar('carregar', {}, null);
confere('sem chave é recusado', !r.ok && r.codigo === 'CHAVE');

r = await chamar('carregar');
confere('carregar', r.ok, r.ok ? `${r.dados.clientes.length} clientes, ${r.dados.equipamentos.length} equipamentos, ${r.dados.os.length} OS, UltimaOS ${r.dados.config.UltimaOS}` : r.erro);
const osAntes = parseInt(r.dados.config.UltimaOS, 10);

r = await chamar('salvarCliente', { cliente: { Nome: 'TESTE BACKEND', Cidade: 'Cidade Teste', UF: 'sp', Pagamento: 'Boleto; Pix', CNPJ: '00.000.000/0001-00' } });
const cli = r.ok && ultimo(r.dados.clientes);
confere('criar cliente', r.ok && cli.Nome === 'TESTE BACKEND' && cli.UF === 'SP', r.ok ? cli.ID : r.erro);
r = await chamar('salvarCliente', { cliente: { Nome: 'Sem pagamento válido', Pagamento: 'Fiado' } });
confere('forma de pagamento inválida é recusada', !r.ok, r.erro);
r = await chamar('salvarCliente', { cliente: { ID: cli.ID, Observacoes: 'editado pelo teste' } });
confere('editar cliente', r.ok && porId(r.dados.clientes, cli.ID).Observacoes === 'editado pelo teste');

r = await chamar('salvarEquipamento', { equipamento: { ClienteID: cli.ID, Tipo: 'Autoclave', Marca: 'MarcaTeste', Modelo: '12L', NumeroSerie: 'NS-TESTE-1' } });
const auto = r.ok && ultimo(r.dados.equipamentos);
confere('criar autoclave', r.ok && auto.Tipo === 'Autoclave', r.ok ? auto.ID : r.erro);
r = await chamar('salvarEquipamento', { equipamento: { ClienteID: cli.ID, Tipo: 'Eletrocautério', Modelo: 'ModeloTeste' } });
const eletro = r.ok && ultimo(r.dados.equipamentos);
confere('criar eletrocautério', r.ok && eletro.Tipo === 'Eletrocautério', r.ok ? eletro.ID : r.erro);
r = await chamar('salvarEquipamento', { equipamento: { ID: auto.ID, Tipo: 'Compressor' } });
confere('mudar tipo é recusado', !r.ok, r.erro);
r = await chamar('salvarEquipamento', { equipamento: { ID: auto.ID, Observacoes: 'obs teste', ValidadePadraoMeses: 6, GarantiaPadraoMeses: 6 } });
const autoEd = r.ok && porId(r.dados.equipamentos, auto.ID);
confere('editar equipamento (garantia e validade do equipamento são ignoradas)', r.ok && autoEd.Observacoes === 'obs teste' && autoEd.ValidadePadraoMeses !== '6' && autoEd.GarantiaPadraoMeses !== '6', r.erro);

// Tipos
r = await chamar('salvarTipo', { tipo: { Nome: 'Autoclave', GeraCertificado: false, ValidadePadraoMeses: 0, GarantiaPadraoMeses: 3 } });
confere('tipo com nome repetido é recusado', !r.ok, r.erro);
r = await chamar('salvarTipo', { tipo: { Nome: 'Seladora Teste', GeraCertificado: true, ValidadePadraoMeses: 12, GarantiaPadraoMeses: 9, TextoModelo: 'Texto [tipo] [marca] [OS]' } });
const sel = r.ok && r.dados.tipos.find((t) => t.Nome === 'Seladora Teste');
confere('criar tipo (sem garantia nem validade no tipo)', r.ok && sel && sel.GeraCertificado === true && sel.GarantiaPadraoMeses === undefined, r.erro);
r = await chamar('salvarTipo', { tipo: { NomeOriginal: 'Seladora Teste', Nome: 'Seladora Teste 2', GeraCertificado: false, ValidadePadraoMeses: 0, GarantiaPadraoMeses: 6, TextoModelo: '' } });
confere('editar e renomear tipo sem equipamentos', r.ok && r.dados.tipos.some((t) => t.Nome === 'Seladora Teste 2' && !t.GeraCertificado), r.erro);
r = await chamar('salvarTipo', { tipo: { NomeOriginal: 'Autoclave', Nome: 'Autoclaves', GeraCertificado: true, ValidadePadraoMeses: 12, GarantiaPadraoMeses: 3, TextoModelo: 'x' } });
confere('renomear tipo com equipamentos é recusado', !r.ok, r.erro);
r = await chamar('excluirTipo', { nome: 'Autoclave' });
confere('excluir tipo com equipamentos é recusado', !r.ok, r.erro);
r = await chamar('salvarProcedimento', { procedimento: { Nome: 'Teste da seladora', Tipo: 'Seladora Teste 2', Unidade: 'vez' } });
const pSel = r.ok && r.dados.id;
r = await chamar('excluirTipo', { nome: 'Seladora Teste 2' });
confere('excluir tipo sem equipamentos', r.ok && !r.dados.tipos.some((t) => t.Nome.startsWith('Seladora Teste')), r.erro);
confere('procedimento do tipo excluído é apagado', r.ok && !!pSel && !porId(r.dados.procedimentos, pSel), r.erro);
// ---------- Catálogo de procedimentos ----------
r = await chamar('salvarProcedimento', { procedimento: { Nome: 'Teste geral', Tipo: '', Unidade: 'km', ValorPadrao: '2,50', GarantiaPadraoMeses: 1, ValidadePadraoMeses: 12 } });
const pGeral = r.ok && porId(r.dados.tudo.procedimentos, r.dados.id);
confere('criar procedimento geral (validade sempre 0 no geral)', r.ok && pGeral.Tipo === '' && pGeral.ValorPadrao === 2.5 && pGeral.Ativo === 'TRUE'
  && pGeral.GarantiaPadraoMeses === '1' && pGeral.ValidadePadraoMeses === '0', r.erro);
r = await chamar('salvarProcedimento', { procedimento: { Nome: 'Teste da autoclave', Tipo: 'Autoclave', Unidade: 'vez', ValorPadrao: 120, GarantiaPadraoMeses: 3, ValidadePadraoMeses: 12 } });
const pAuto = r.ok && porId(r.dados.tudo.procedimentos, r.dados.id);
confere('criar procedimento do tipo Autoclave (garantia 3, validade 12)', r.ok && pAuto.Tipo === 'Autoclave' && pAuto.GarantiaPadraoMeses === '3' && pAuto.ValidadePadraoMeses === '12', r.erro);
r = await chamar('salvarProcedimento', { procedimento: { Nome: 'Teste garantia', Tipo: '', GarantiaPadraoMeses: 61 } });
confere('procedimento com garantia 61 é recusado', !r.ok, r.erro);
r = await chamar('salvarProcedimento', { procedimento: { Nome: 'Teste x', Tipo: 'Tipo inexistente' } });
confere('procedimento com tipo desconhecido é recusado', !r.ok, r.erro);
r = await chamar('salvarProcedimento', { procedimento: { ID: pAuto.ID, Nome: 'Teste da autoclave', Tipo: 'Autoclave', Unidade: 'vez', ValorPadrao: 120, Ativo: false } });
confere('desativar procedimento', r.ok && porId(r.dados.tudo.procedimentos, pAuto.ID).Ativo === 'FALSE', r.erro);
r = await chamar('salvarProcedimento', { procedimento: { ID: pGeral.ID, Nome: 'Teste geral', Tipo: 'Autoclave', Unidade: 'km', ValorPadrao: '2,50', ValidadePadraoMeses: 12 } });
const pGeral2 = r.ok && porId(r.dados.tudo.procedimentos, pGeral.ID);
confere('editar não muda o geral/tipo do procedimento', r.ok && pGeral2.Tipo === '' && pGeral2.ValidadePadraoMeses === '0', r.erro);

// ---------- OS ----------
// Garantia e validade vão em cada procedimento; a validade do equipamento é a maior delas.
const itemAuto = (extra = {}, validade = 12) => ({
  EquipamentoID: auto.ID, Data: '2026-12-08', Assinado: true,
  DefeitoRelatado: 'vazamento na porta', Observacao: 'obs do equipamento',
  Texto: 'Para certificar que o equipamento passou pelo processo de manutenção. Equipamento: autoclave MarcaTeste, n/s NS-TESTE-1, modelo 12L. OS [OS].',
  procedimentos: [{ ProcedimentoID: pAuto.ID, Nome: 'Troca da borracha', Quantidade: 1, Unidade: 'vez', ValorUnitario: 120, GarantiaMeses: 3, ValidadeMeses: 0 },
    { Nome: 'Emissão de laudo', Descricao: 'ajuste do pressostato', Quantidade: 1, Unidade: 'vez', ValorUnitario: '80,00', GarantiaMeses: 0, ValidadeMeses: validade }],
  ...extra,
});
const osBase = (extra = {}) => ({
  ClienteID: cli.ID, Tipos: ['Manutenção preventiva', 'Retirada'], DataExpedicao: '2026-12-08', Desconto: '10', FormaPagamento: 'Pix',
  Paga: false, QuemAcompanhou: 'Recepção', Observacoes: 'OS de teste',
  itens: [itemAuto(), { EquipamentoID: eletro.ID, Data: '2026-12-08', ValorCustomizado: '50',
    procedimentos: [{ Nome: 'Limpeza', Quantidade: 1, Unidade: 'vez', ValorUnitario: 30, GarantiaMeses: 1 }] }],
  gerais: [{ ProcedimentoID: pGeral.ID, Nome: 'Teste geral', Quantidade: 30, Unidade: 'km', ValorUnitario: 2, GarantiaMeses: 0, ValidadeMeses: 12 }],
  ...extra,
});
r = await chamar('abrirOS', { os: osBase({ Tipos: [] }) });
confere('OS sem tipo é recusada', !r.ok, r.erro);
r = await chamar('abrirOS', { os: osBase({ itens: [itemAuto({}, 61)] }) });
confere('procedimento com validade 61 é recusado', !r.ok, r.erro);
r = await chamar('abrirOS', { os: osBase({ itens: [itemAuto({ procedimentos: [{ Nome: 'Troca', Quantidade: 1, ValorUnitario: 10, GarantiaMeses: 61 }] })] }) });
confere('procedimento com garantia 61 é recusado (na OS)', !r.ok, r.erro);
r = await chamar('abrirOS', { os: osBase({ itens: [], gerais: [] }) });
confere('OS vazia é recusada', !r.ok, r.erro);
r = await chamar('abrirOS', { os: osBase({ itens: [itemAuto(), itemAuto()] }) });
confere('equipamento repetido é recusado', !r.ok, r.erro);

r = await chamar('abrirOS', { os: osBase() });
let os1 = r.ok && porId(r.dados.tudo.os, r.dados.id);
confere('abrir OS', r.ok && os1.Situacao === 'Aberta' && os1.Numero === String(osAntes + 1) && !os1.OsLink, r.ok ? `${os1.ID} nº ${os1.Numero}` : r.erro);
const itens1 = r.ok ? r.dados.tudo.osItens.filter((i) => i.OSID === os1.ID) : [];
const procs1 = r.ok ? r.dados.tudo.osProcedimentos.filter((p) => p.OSID === os1.ID) : [];
// 120 + 80 (autoclave) + 50 (eletro, customizado) + 60 (30 km × 2) − 10 = 300
confere('total = equipamentos + gerais − desconto (customizado vale)', os1 && os1.Total === 300, os1 && os1.Total);
confere('2 equipamentos e 4 procedimentos', itens1.length === 2 && procs1.length === 4, itens1.length + '/' + procs1.length);
const ia = itens1.find((i) => i.EquipamentoID === auto.ID);
confere('validade (do laudo) no fim do mês, garantia e OS no texto', ia && ia.RenovaValidade === 'TRUE' && ia.ValidaAte === '31/12/2027' && ia.GarantiaAte === '08/03/2027' && ia.Texto.endsWith('OS ' + os1.Numero + '.'), ia && ia.ValidaAte + ' ' + ia.GarantiaAte);
const troca = procs1.find((p) => p.Nome === 'Troca da borracha');
const laudo = procs1.find((p) => p.Nome === 'Emissão de laudo');
confere('garantia e validade gravadas em cada procedimento', troca && troca.GarantiaMeses === '3' && troca.GarantiaAte === '08/03/2027' && troca.ValidadeMeses === '0'
  && laudo && laudo.GarantiaMeses === '0' && laudo.GarantiaAte === '' && laudo.ValidadeMeses === '12', JSON.stringify([troca && troca.GarantiaAte, laudo && laudo.ValidadeMeses]));
const ie = itens1.find((i) => i.EquipamentoID === eletro.ID);
const geral1 = procs1.find((p) => !p.ItemID);
confere('sem procedimento com validade: não renova e sem certificado; geral sem validade', ie && ie.RenovaValidade === 'FALSE' && ie.ValidaAte === '' && ie.Texto === ''
  && ie.GarantiaMeses === '1' && geral1 && geral1.ValidadeMeses === '0', ie && ie.RenovaValidade);
confere('UltimaOS avançou', r.ok && r.dados.tudo.config.UltimaOS === os1.Numero);

r = await chamar('salvarOS', { os: { ...osBase({ Desconto: 0, itens: [{ ...itemAuto(), ID: ia.ID }] }), ID: os1.ID } });
os1 = r.ok && porId(r.dados.tudo.os, os1.ID);
confere('editar OS aberta (tira o eletrocautério e o desconto)', r.ok && os1.Total === 260 && r.dados.tudo.osItens.filter((i) => i.OSID === os1.ID).length === 1, r.ok ? os1.Total : r.erro);
confere('equipamento que ficou mantém o ID', r.ok && r.dados.tudo.osItens.some((i) => i.ID === ia.ID));

r = await chamar('modeloCertificado', { nome: 'Autoclave' });
confere('modelo de certificado vem do Drive (posições e fundo)', r.ok && r.dados.modelo.campos.length > 0 && r.dados.fundo.startsWith('data:image/'), r.ok ? `${r.dados.modelo.campos.length} campos, fundo ${Math.round(r.dados.fundo.length / 1024)} KB` : r.erro);
r = await chamar('modeloCertificado', { nome: 'Inexistente' });
confere('modelo desconhecido é recusado', !r.ok, r.erro);
r = await chamar('concluirOS', { id: os1.ID, pdf: PDF, certificados: { [ia.ID]: PDF } });
os1 = r.ok && porId(r.dados.tudo.os, os1.ID);
let ia2 = r.ok && r.dados.tudo.osItens.find((i) => i.OSID === os1.ID);
confere('concluir gera OS e certificado', r.ok && !r.dados.pdfErro && os1.Situacao === 'Concluída' && /drive\.google\.com/.test(os1.OsLink) && /drive\.google\.com/.test(ia2.CertificadoLink), r.ok ? r.dados.pdfErro : r.erro);
const pdfs1 = [os1.OsLink, ia2.CertificadoLink];
r = await chamar('salvarOS', { os: { ...osBase(), ID: os1.ID } });
confere('editar OS concluída é recusado', !r.ok, r.erro);
r = await chamar('marcarPagaOS', { id: os1.ID, paga: true, pdf: PDF });
let pago = r.ok && porId(r.dados.tudo.os, os1.ID);
confere('marcar como paga refaz a OS em PDF', r.ok && !r.dados.pdfErro && pago.Paga === 'TRUE' && /drive\.google\.com/.test(pago.OsLink) && pago.OsLink !== pdfs1[0], r.ok ? r.dados.pdfErro : r.erro);
pdfs1[0] = pago.OsLink;
r = await chamar('marcarPagaOS', { id: os1.ID, paga: true, forma: 'Pix; Dinheiro' });
pago = r.ok && porId(r.dados.tudo.os, os1.ID);
confere('registrar pagamento com forma (sem PDF: só salva, a via fica como estava)', r.ok && pago.Paga === 'TRUE' && pago.FormaPagamento === 'Pix; Dinheiro' && !r.dados.pdfErro && pago.OsLink === pdfs1[0], r.ok ? r.dados.pdfErro : r.erro);
r = await chamar('gerarPdfsOS', { id: os1.ID, pdf: Buffer.from('<html>não é PDF</html>').toString('base64') });
confere('arquivo que não é PDF é recusado', r.ok && /não é um PDF/.test(r.dados.pdfErro) && porId(r.dados.tudo.os, os1.ID).OsLink === pdfs1[0], r.ok ? r.dados.pdfErro : r.erro);
r = await chamar('marcarPagaOS', { id: os1.ID, paga: true, forma: 'Cheque voador' });
confere('forma desconhecida é recusada', !r.ok, r.erro);
r = await chamar('reabrirOS', { id: os1.ID });
confere('reabrir', r.ok && porId(r.dados.os, os1.ID).Situacao === 'Reaberta');
r = await chamar('salvarOS', { os: { ...osBase({ Desconto: 0, Paga: true, itens: [{ ...itemAuto({ Assinado: false }, 24), ID: ia.ID }] }), ID: os1.ID } });
confere('editar OS reaberta', r.ok, r.erro);
r = await chamar('concluirOS', { id: os1.ID, pdf: PDF });
confere('concluir sem o certificado do app: salva e avisa', r.ok && /certificado do autoclave \(o PDF não foi gerado no aparelho\)/.test(r.dados.pdfErro), r.ok ? r.dados.pdfErro : r.erro);
r = await chamar('gerarPdfsOS', { id: os1.ID, pdf: PDF, certificados: { [ia.ID]: PDF } });
os1 = r.ok && porId(r.dados.tudo.os, os1.ID);
ia2 = r.ok && r.dados.tudo.osItens.find((i) => i.OSID === os1.ID);
confere('concluir de novo refaz os PDFs', r.ok && !r.dados.pdfErro && os1.OsLink !== pdfs1[0] && ia2.CertificadoLink !== pdfs1[1] && ia2.ValidaAte === '31/12/2028', r.ok ? r.dados.pdfErro : r.erro);
// Via da OS e certificados gerados à parte, com a impressão dos dados (app novo).
r = await chamar('gerarViaOS', { id: os1.ID, pdf: PDF, impressao: 'via-1' });
let os1b = r.ok && porId(r.dados.tudo.os, os1.ID);
confere('gerar via da OS guarda o PDF e a impressão', r.ok && os1b.OsLink !== os1.OsLink && /drive\.google\.com/.test(os1b.OsLink) && os1b.OsImpressao === 'via-1', r.ok ? os1b.OsImpressao : r.erro);
r = await chamar('gerarCertificadosOS', { id: os1.ID, certificados: { [ia.ID]: PDF }, impressoes: { [ia.ID]: 'cert-1' } });
let ia3 = r.ok && r.dados.tudo.osItens.find((i) => i.OSID === os1.ID);
confere('gerar certificados guarda o PDF e a impressão', r.ok && !r.dados.pdfErro && ia3.CertificadoLink !== ia2.CertificadoLink && ia3.CertificadoImpressao === 'cert-1', r.ok ? r.dados.pdfErro : r.erro);
r = await chamar('reabrirOS', { id: os1.ID });
r = await chamar('gerarCertificadosOS', { id: os1.ID, certificados: { [ia.ID]: PDF }, impressoes: { [ia.ID]: 'cert-2' } });
const ia3b = r.ok && r.dados.tudo.osItens.find((i) => i.OSID === os1.ID);
confere('gerar certificados com a OS reaberta funciona', r.ok && !r.dados.pdfErro && ia3b.CertificadoLink !== ia3.CertificadoLink && ia3b.CertificadoImpressao === 'cert-2', r.ok ? r.dados.pdfErro : r.erro);
r = await chamar('salvarOS', { os: { ...osBase({ Desconto: 0, Paga: true, itens: [{ ...itemAuto({ Assinado: false }, 24), ID: ia.ID }] }), ID: os1.ID } });
const ia4 = r.ok && r.dados.tudo.osItens.find((i) => i.OSID === os1.ID);
confere('editar a OS mantém o certificado e a impressão', r.ok && ia4.CertificadoLink === ia3b.CertificadoLink && ia4.CertificadoImpressao === 'cert-2', r.erro);
r = await chamar('gerarViaOS', { id: os1.ID, pdf: PDF, impressao: 'via-2' });
os1b = r.ok && porId(r.dados.tudo.os, os1.ID);
confere('gerar via com a OS reaberta', r.ok && os1b.OsImpressao === 'via-2', r.erro);
r = await chamar('concluirOS', { id: os1.ID });
os1b = r.ok && porId(r.dados.tudo.os, os1.ID);
confere('concluir sem PDFs (app novo) não mexe nos arquivos', r.ok && !r.dados.pdfErro && os1b.Situacao === 'Concluída' && os1b.OsImpressao === 'via-2', r.ok ? r.dados.pdfErro : r.erro);
os1 = os1b;
ia2 = ia4;
for (const [qual, itemId] of [['os', ''], ['certificado', ia2.ID]]) {
  r = await chamar('pdfBase64', { id: os1.ID, qual, itemId });
  confere('PDF em base64 (' + qual + ')', r.ok && r.dados.base64.startsWith('JVBER') && r.dados.nome.endsWith('.pdf'), r.ok ? `${r.dados.nome}, ${Math.round(r.dados.base64.length / 1024)} KB` : r.erro);
}

// OS só com procedimento geral (serviço na sala do consultório, sem equipamento)
r = await chamar('abrirOS', { os: osBase({ Tipos: ['Conserto local'], itens: [], Desconto: 0 }) });
const os2 = r.ok && porId(r.dados.tudo.os, r.dados.id);
confere('abrir OS sem equipamento', r.ok && os2.Total === 60 && os2.Numero === String(osAntes + 2), r.erro);
r = await chamar('concluirOS', { id: os2.ID, pdf: PDF });
confere('concluir OS sem equipamento (só a OS em PDF)', r.ok && !r.dados.pdfErro && porId(r.dados.tudo.os, os2.ID).OsLink, r.ok ? r.dados.pdfErro : r.erro);

r = await chamar('excluirOS', { id: os2.ID });
confere('excluir OS', r.ok && porId(r.dados.os, os2.ID).ExcluidoEm !== '');
r = await chamar('restaurarOS', { id: os2.ID });
confere('restaurar OS (PDF volta da lixeira)', r.ok && porId(r.dados.tudo.os, os2.ID).ExcluidoEm === '' && !r.dados.pdfErro, r.ok ? r.dados.pdfErro : r.erro);

// Excluir só o cliente: equipamentos e OS continuam visíveis.
r = await chamar('excluirCliente', { id: cli.ID });
confere('excluir só o cliente', r.ok && porId(r.dados.clientes, cli.ID).ExcluidoEm !== ''
  && porId(r.dados.equipamentos, auto.ID).ExcluidoEm === '' && porId(r.dados.os, os1.ID).ExcluidoEm === '');
r = await chamar('restaurarCliente', { id: cli.ID });
confere('restaurar cliente', r.ok && porId(r.dados.clientes, cli.ID).ExcluidoEm === '');

await chamar('excluirEquipamento', { id: eletro.ID });
r = await chamar('excluirCliente', { id: cli.ID, equipamentos: true, os: true });
const a = r.ok && porId(r.dados.equipamentos, auto.ID);
const e = r.ok && porId(r.dados.equipamentos, eletro.ID);
const oo = r.ok && porId(r.dados.os, os1.ID);
confere('excluir cliente com equipamentos e OS', r.ok && a.ExcluidoComCliente === cli.ID && oo.ExcluidoComCliente === cli.ID && e.ExcluidoComCliente === '');
r = await chamar('restaurarCliente', { id: cli.ID });
confere('restaurar devolve só o que foi junto', r.ok && porId(r.dados.equipamentos, auto.ID).ExcluidoEm === ''
  && porId(r.dados.os, os1.ID).ExcluidoEm === '' && porId(r.dados.equipamentos, eletro.ID).ExcluidoEm !== '');

// Tensão e fabricação
r = await chamar('salvarEquipamento', { equipamento: { ID: auto.ID, Tensao: 'Bivolt', FabricacaoAno: '2019', FabricacaoMes: '3' } });
confere('tensão e fabricação', r.ok && porId(r.dados.equipamentos, auto.ID).FabricacaoMes === '03', r.erro);
r = await chamar('salvarEquipamento', { equipamento: { ID: auto.ID, FabricacaoAno: '', FabricacaoMes: '5' } });
confere('mês de fabricação sem ano é recusado', !r.ok, r.erro);
r = await chamar('salvarEquipamento', { equipamento: { ID: auto.ID, Tensao: '110 V' } });
confere('tensão inválida é recusada', !r.ok, r.erro);

// Perfil: endereço em campos separados; salva os mesmos valores de volta (não muda o perfil).
r = await chamar('carregar');
const perfilAntes = r.dados.perfil;
confere('perfil com endereço separado', ['rua', 'numero', 'complemento', 'bairro', 'cidade', 'uf'].every((k) => k in perfilAntes) && !('endereco' in perfilAntes),
  JSON.stringify({ rua: perfilAntes.rua, numero: perfilAntes.numero, bairro: perfilAntes.bairro, cidade: perfilAntes.cidade, uf: perfilAntes.uf }));
r = await chamar('salvarPerfil', { perfil: { ...perfilAntes, uf: 'sp1' } });
r = r.ok ? await chamar('carregar') : r;
confere('UF do perfil gravada com 2 letras maiúsculas', r.ok && r.dados.perfil.uf === 'SP', r.ok ? r.dados.perfil.uf : r.erro);
await chamar('salvarPerfil', { perfil: perfilAntes });

console.log(falhas ? `\n${falhas} falha(s).` : '\nTodos os testes passaram.');
console.log('Criados para limpar depois:', JSON.stringify({ cliente: cli.ID, equipamentos: [auto.ID, eletro.ID], os: [os1.ID, os2.ID], procedimentos: [pGeral.ID, pAuto.ID], osAntes }));
console.log('PDFs atuais:', JSON.stringify([os1.OsLink, ia2.CertificadoLink, porId((await chamar('carregar')).dados.os, os2.ID).OsLink]));
