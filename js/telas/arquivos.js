/**
 * Seção "Arquivos" da OS: "Via da OS" e "Certificado(s)", com os botões de gerar, o aviso de arquivo
 * desatualizado, Abrir (visualizador dentro do app) e Compartilhar (um botão manda todos os certificados).
 * Os PDFs são baixados do backend (base64) em segundo plano assim que a tela abre, para que o toque em
 * Compartilhar abra direto o compartilhar do Android com os ARQUIVOS (o Android só abre logo depois de um toque).
 * Sem esse recurso no navegador, os PDFs são baixados no aparelho.
 */
import { pedir } from '../api.js';
import { tentar } from '../app.js';
import { esc, icone, abrirFolha, mostrarErro, mostrarCarregando, esconderCarregando, registrarPopup } from '../ui.js';
import { validaAteMesAno, nomeEquipamento, ehImportada } from '../regras.js';
import { itensComCertificado, arquivosDesatualizados } from '../gerar-pdf.js';

const ICONE_CERT = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F5F5F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="5"/><path d="M9 13.5L7.5 21l4.5-2.5 4.5 2.5-1.5-7.5"/></svg>';
const ICONE_OLHO = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const ICONE_GERAR = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/><path d="M12 11v6M9 14h6"/></svg>';
const ICONE_ALERTA = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/></svg>';
const ICONE_DOC = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F5F5F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/></svg>';

/** Linha de um arquivo: ícone, nome e detalhe, e o Abrir à direita. */
function linha(iconeHtml, titulo, detalhe, qual, osId, itemId = '') {
  return `<div class="arq-linha">
    <div class="arquivo-icone">${iconeHtml}</div>
    <div class="arquivo-textos"><span class="t">${esc(titulo)}</span>${detalhe ? `<span class="d">${esc(detalhe)}</span>` : ''}</div>
    <button type="button" class="btn-peq btn-abrir" data-abrir="${esc(qual)}" data-id="${esc(osId)}" data-item="${esc(itemId)}" aria-label="Abrir ${esc(titulo)}">${ICONE_OLHO}Abrir</button>
  </div>`;
}

const faixa = (texto) => `<div class="arq-aviso" role="status">${ICONE_ALERTA}<span>${esc(texto)}</span></div>`;

/** novo: arquivo ainda não gerado (botão com contorno); senão, laranja se desatualizado ou link simples. */
function botaoGerar(texto, acao, desatualizado, novo) {
  if (novo) return `<button type="button" class="btn btn-gerar" data-gerar="${acao}">${ICONE_GERAR}${esc(texto)}</button>`;
  return desatualizado
    ? `<button type="button" class="btn btn-gerar btn-gerar-alerta" data-gerar="${acao}">${ICONE_GERAR}${esc(texto)}</button>`
    : `<button type="button" class="btn-link btn-link-centro" data-gerar="${acao}">${esc(texto)}</button>`;
}

/**
 * HTML da seção Arquivos ('' se não há nada a mostrar). c = dados.osCompleta(id).
 * Via da OS e certificados: podem ser gerados a qualquer momento (a validade só vale ao concluir a OS).
 * OS excluída ou importada: só mostra os arquivos que existem.
 */
export function secaoArquivos(c) {
  const { os, itens } = c;
  const podeGerar = !os.ExcluidoEm && !ehImportada(os);
  const desat = arquivosDesatualizados(c);
  const partes = [];

  // Via da OS
  let via = '';
  if (os.OsLink) {
    via = `<div class="cartao arq-cartao">
        ${desat.via ? faixa('A via da OS está desatualizada.') : ''}
        ${linha(ICONE_DOC, 'OS ' + (os.Numero || '—'), 'PDF', 'os', os.ID)}
        <button type="button" class="btn-peq btn-compartilhar" data-compartilhar="os" data-id="${esc(os.ID)}">${icone.compartilhar()}Compartilhar</button>
      </div>
      ${podeGerar ? botaoGerar('Gerar via da OS de novo', 'via', desat.via, false) : ''}`;
  } else if (podeGerar) {
    via = botaoGerar('Gerar via da OS', 'via', false, true);
  }
  if (via) partes.push(`<section aria-labelledby="tit-via" class="secao-lista"><h2 id="tit-via" class="secao-titulo">Via da OS</h2>${via}</section>`);

  // Certificados
  const existentes = itens.filter(({ item }) => item.CertificadoLink);
  const com = itensComCertificado(c);
  const n = existentes.length || com.length;
  const podeGerarCert = podeGerar && com.length > 0;
  const textoGerar = com.length > 1 ? 'Gerar certificados' : 'Gerar certificado';
  let cert = '';
  if (existentes.length) {
    const comp = existentes.length > 1 ? `Compartilhar os ${existentes.length} certificados` : 'Compartilhar';
    cert = `<div class="cartao arq-cartao">
        ${desat.certificados ? faixa(existentes.length > 1 ? 'Os certificados estão desatualizados.' : 'O certificado está desatualizado.') : ''}
        ${existentes.map(({ item, equipamento }) => {
          const ate = validaAteMesAno(item);
          return linha(ICONE_CERT, equipamento ? nomeEquipamento(equipamento) : 'Certificado', ate ? 'Válido até ' + ate : '', 'certificado', os.ID, item.ID);
        }).join('')}
        <button type="button" class="btn-peq btn-compartilhar" data-compartilhar="certificados" data-id="${esc(os.ID)}" data-itens="${esc(existentes.map(({ item }) => item.ID).join(','))}">${icone.compartilhar()}${esc(comp)}</button>
      </div>
      ${podeGerarCert ? botaoGerar(textoGerar + ' de novo', 'certificados', desat.certificados, false) : ''}`;
  } else if (podeGerarCert) {
    cert = botaoGerar(textoGerar, 'certificados', false, true);
  }
  if (cert) {
    const titulo = n > 1 ? `Certificados <span class="mudo">(${n})</span>` : 'Certificado';
    partes.push(`<section aria-labelledby="tit-cert" class="secao-lista"><h2 id="tit-cert" class="secao-titulo">${titulo}</h2>${cert}</section>`);
  }
  return partes.join('');
}

/** Liga os botões dentro de raiz. acoes: { via(), certificados() } para os botões de gerar. */
export function ligarArquivos(raiz, acoes = {}) {
  raiz.querySelectorAll('[data-abrir]').forEach((b) => {
    preparar(b.dataset.id, b.dataset.abrir, b.dataset.item);
    b.addEventListener('click', () => abrir(b.dataset.id, b.dataset.abrir, b.dataset.item));
  });
  raiz.querySelectorAll('[data-compartilhar]').forEach((b) => {
    const lista = pedidosDe(b);
    b.addEventListener('click', () => compartilhar(lista));
  });
  raiz.querySelectorAll('[data-gerar]').forEach((b) => {
    const fn = acoes[b.dataset.gerar];
    if (fn) b.addEventListener('click', fn);
  });
}

/** [{ id, qual, itemId }] dos arquivos de um botão Compartilhar. */
function pedidosDe(b) {
  if (b.dataset.compartilhar === 'os') return [{ id: b.dataset.id, qual: 'os', itemId: '' }];
  return b.dataset.itens.split(',').filter(Boolean).map((itemId) => ({ id: b.dataset.id, qual: 'certificado', itemId }));
}

const chaveDe = (id, qual, itemId) => id + '/' + qual + '/' + (itemId || '');
const prontos = new Map(); // chave → File já baixado
const baixando = new Map(); // chave → Promise do download em segundo plano

/** Baixa o PDF em segundo plano, sem cobrir a tela (erros ficam para o toque em Abrir ou Compartilhar). */
function preparar(id, qual, itemId) {
  const chave = chaveDe(id, qual, itemId);
  if (prontos.has(chave) || baixando.has(chave)) return;
  const p = buscar(id, qual, itemId, { silencioso: true })
    .then((f) => { if (baixando.get(chave) === p) prontos.set(chave, f); return f; })
    .catch(() => null)
    .finally(() => { if (baixando.get(chave) === p) baixando.delete(chave); });
  baixando.set(chave, p);
}

async function buscar(id, qual, itemId, espera) {
  const r = await pedir('pdfBase64', { id, qual, itemId }, espera);
  const binario = atob(r.base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return new File([bytes], r.nome, { type: 'application/pdf' });
}

/** Os arquivos prontos ou, se ainda não chegaram, espera os downloads (mostrando o carregando). */
async function baixarTodos(pedidos) {
  const faltam = pedidos.filter((p) => !prontos.has(chaveDe(p.id, p.qual, p.itemId)));
  if (faltam.length) {
    mostrarCarregando();
    try {
      for (const p of faltam) {
        const chave = chaveDe(p.id, p.qual, p.itemId);
        let f = baixando.has(chave) ? await baixando.get(chave) : null;
        if (!f) f = await buscar(p.id, p.qual, p.itemId, { silencioso: true });
        prontos.set(chave, f);
      }
    } finally {
      esconderCarregando();
    }
  }
  return pedidos.map((p) => prontos.get(chaveDe(p.id, p.qual, p.itemId)));
}

/** Esquece os PDFs baixados de uma OS (depois de gerar de novo). */
export function esquecerArquivos(osId) {
  [prontos, baixando].forEach((m) => [...m.keys()].forEach((k) => { if (k.startsWith(osId + '/')) m.delete(k); }));
}

const podeCompartilhar = (arquivos) => !!(navigator.canShare && navigator.canShare({ files: arquivos }));

async function compartilhar(pedidos) {
  const ja = pedidos.map((p) => prontos.get(chaveDe(p.id, p.qual, p.itemId)));
  if (ja.every(Boolean) && podeCompartilhar(ja)) {
    // Já baixados: abre o compartilhar na hora, ainda dentro do toque.
    try {
      await navigator.share({ files: ja });
      return;
    } catch (erro) {
      if (erro && erro.name === 'AbortError') return;
    }
  }
  let arquivos;
  const ok = await tentar(async () => { arquivos = await baixarTodos(pedidos); });
  if (!ok || !arquivos) return;
  if (!podeCompartilhar(arquivos)) {
    arquivos.forEach(salvarNoAparelho);
    mostrarErro('Este navegador não compartilha arquivos. Os PDFs foram baixados no aparelho: envie pelo WhatsApp a partir dos Downloads.', 'PDF baixado');
    return;
  }
  try {
    await navigator.share({ files: arquivos });
  } catch (erro) {
    if (erro && erro.name === 'AbortError') return;
    // O Android só abre o compartilhar logo depois de um toque; o download pode ter demorado.
    const f = abrirFolha(`<h2 id="tit-pronto" class="folha-titulo">${arquivos.length > 1 ? 'Arquivos prontos' : 'Arquivo pronto'}</h2>
      <p class="folha-texto">${arquivos.map((a) => esc(a.name)).join('<br>')}</p>
      <button type="button" class="btn btn-primario" data-agora>${icone.compartilhar()}Compartilhar</button>
      <button type="button" class="btn btn-texto" data-nao>Cancelar</button>`, { rotulo: 'tit-pronto' });
    f.el.querySelector('[data-nao]').addEventListener('click', f.fechar);
    f.el.querySelector('[data-agora]').addEventListener('click', async () => {
      f.fechar();
      try {
        await navigator.share({ files: arquivos });
      } catch (e) {
        if (!e || e.name !== 'AbortError') mostrarErro('Não foi possível abrir o compartilhar: ' + ((e && e.message) || e));
      }
    });
  }
}

function salvarNoAparelho(arquivo) {
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = arquivo.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// ---------- Visualizador de PDF (pdf.js, carregado só na primeira vez) ----------

let pdfjs = null;
function carregarPdfjs() {
  if (!pdfjs) {
    pdfjs = import('../vendor/pdfjs/pdf.min.mjs').then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
      return m;
    }).catch((erro) => {
      pdfjs = null;
      console.error('pdf.js', erro);
      throw new Error('Não foi possível carregar o visualizador de PDF. Confira a internet e tente de novo.');
    });
  }
  return pdfjs;
}

/** Abre o PDF numa tela por cima do app (o PDF vem do backend; não depende de login no Google Drive). */
async function abrir(id, qual, itemId) {
  let arquivo;
  let lib;
  const ok = await tentar(async () => {
    [lib, [arquivo]] = await Promise.all([carregarPdfjs(), baixarTodos([{ id, qual, itemId }])]);
  });
  if (!ok || !arquivo) return;

  const tela = document.createElement('div');
  tela.className = 'visualizador';
  tela.setAttribute('role', 'dialog');
  tela.setAttribute('aria-modal', 'true');
  tela.setAttribute('aria-label', arquivo.name);
  tela.innerHTML = `<header class="vis-cab">
      <button type="button" class="btn-voltar" data-fechar aria-label="Fechar">${icone.voltar()}</button>
      <span class="vis-titulo">${esc(arquivo.name.replace(/\.pdf$/i, ''))}</span>
      <button type="button" class="btn-voltar" data-comp aria-label="Compartilhar">${icone.compartilhar()}</button>
    </header>
    <div class="vis-paginas"><div class="vis-carregando" aria-hidden="true"></div></div>`;
  const anterior = document.activeElement;
  let soltar = null;
  let doc = null;
  const fechar = () => {
    if (!tela.isConnected) return;
    tela.remove();
    window.removeEventListener('hashchange', fechar);
    if (doc) doc.destroy();
    soltar();
    if (anterior && anterior.focus) anterior.focus({ preventScroll: true });
  };
  soltar = registrarPopup(fechar);
  window.addEventListener('hashchange', fechar);
  tela.querySelector('[data-fechar]').addEventListener('click', fechar);
  tela.querySelector('[data-comp]').addEventListener('click', () => compartilhar([{ id, qual, itemId }]));
  tela.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
  document.getElementById('app').appendChild(tela);
  tela.querySelector('[data-fechar]').focus({ preventScroll: true });

  const area = tela.querySelector('.vis-paginas');
  try {
    doc = await lib.getDocument({
      data: new Uint8Array(await arquivo.arrayBuffer()),
      standardFontDataUrl: new URL('../vendor/pdfjs/standard_fonts/', import.meta.url).href,
    }).promise;
    area.innerHTML = '';
    // Renderiza com folga (2× a densidade da tela) para continuar nítido ao dar zoom com dois dedos.
    const largura = area.clientWidth - 16;
    const densidade = Math.min(3, (window.devicePixelRatio || 1) * 2);
    for (let n = 1; n <= doc.numPages && tela.isConnected; n++) {
      const pagina = await doc.getPage(n);
      const base = pagina.getViewport({ scale: 1 });
      const escala = largura / base.width;
      const vp = pagina.getViewport({ scale: escala * densidade });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      canvas.style.width = Math.floor(base.width * escala) + 'px';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'Página ' + n + ' de ' + doc.numPages);
      area.appendChild(canvas);
      await pagina.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    }
  } catch (erro) {
    console.error('Visualizador', erro);
    if (tela.isConnected) area.innerHTML = '<p class="vazio">Não foi possível mostrar o PDF. Use Compartilhar para abrir em outro app.</p>';
  }
}
