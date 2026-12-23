/**
 * Documentos da OS: "Via da OS" e "Certificados" (os certificados são um documento só, compartilhados juntos).
 * A via sai em imagem (PNG) e os certificados em PDF, gerados na hora, no aparelho (js/gerar-pdf.js);
 * não ficam guardados. Cada compartilhamento
 * concluído grava uma foto (os dados impressos e as versões das imagens); se algo muda depois, a seção avisa e o
 * botão passa a "Gerar nova versão e compartilhar"; tocar no aviso mostra o que mudou (js/comparar.js). O ícone de relógio abre o histórico, que gera de novo o
 * documento de cada foto (compartilhar de lá não grava foto nova).
 * Os arquivos são preparados em segundo plano assim que a tela abre, para que o toque em Compartilhar abra direto o
 * compartilhar do Android (ele só abre logo depois de um toque).
 */
import * as dados from '../dados.js';
import { executar } from '../acoes.js';
import { tentar } from '../app.js';
import {
  esc, icone, cabecalho, abrirFolha, mostrarErro, mostrarCarregando, esconderCarregando, registrarPopup,
} from '../ui.js';
import { ehImportada, separarTipo } from '../regras.js';
import { tipoENome } from './comum.js';
import { situacaoDocumento, gerarDocumento, abrirPdf } from '../gerar-pdf.js';
import { comparar } from '../comparar.js';
import { avisoModificacoes, entreVersoes, ligarModificacoes } from './modificacoes.js';

const ICONE_CERT = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F5F5F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="5"/><path d="M9 13.5L7.5 21l4.5-2.5 4.5 2.5-1.5-7.5"/></svg>';
const ICONE_OLHO = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const ICONE_ALERTA = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/></svg>';
const ICONE_DOC = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F5F5F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/></svg>';
const ICONE_HISTORICO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v4h4"/><path d="M12 8v4l3 2"/></svg>';

const dois = (n) => String(n).padStart(2, '0');
/** ISO → "11/12/2026 às 14:32" (hora do aparelho). */
export function dataHora(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} às ${dois(d.getHours())}:${dois(d.getMinutes())}`;
}

const NOME_DOC = { via: 'Via da OS', certificados: 'Certificados' };

/** Linha de um arquivo: ícone, nome e detalhe, e o Abrir à direita. tipo: tipo do equipamento (certificados), numa linha própria. */
function linha(iconeHtml, titulo, detalhe, abrirAttrs, tipo = '') {
  const partes = separarTipo(titulo, tipo);
  return `<div class="arq-linha">
    <div class="arquivo-icone">${iconeHtml}</div>
    <div class="arquivo-textos">${tipoENome(partes.tipo, partes.nome, 't')}${detalhe ? `<span class="d">${esc(detalhe)}</span>` : ''}</div>
    <button type="button" class="btn-peq btn-abrir" ${abrirAttrs} aria-label="Abrir ${esc(titulo)}">${ICONE_OLHO}Abrir</button>
  </div>`;
}

const faixa = (texto) => `<div class="arq-aviso" role="status">${ICONE_ALERTA}<span>${esc(texto)}</span></div>`;

/** Aviso de modificações depois do último compartilhamento, com a lista do que mudou (se a última foto está na memória). */
function avisoDeModificado(os, sit) {
  if (!sit.modificado) return '';
  const foto = dados.ultimaFoto(os, sit.documento);
  return avisoModificacoes('Houve modificações depois do último compartilhamento, em ' + dataHora(sit.ultimo.em) + '.',
    foto && comparar(sit.documento, foto, sit));
}

/** Título da seção, com o relógio do histórico à direita (só depois do primeiro compartilhamento). */
function tituloSecao(idTitulo, tituloHtml, documento, osId, comHistorico) {
  const rotulo = documento === 'via' ? 'Histórico de compartilhamentos da via da OS' : 'Histórico de compartilhamentos dos certificados';
  return `<div class="arq-cab">
    <h2 id="${idTitulo}" class="secao-titulo">${tituloHtml}</h2>
    ${comHistorico ? `<a class="btn-historico" href="#/os/${esc(osId)}/historico/${documento}" aria-label="${rotulo}">${ICONE_HISTORICO}</a>` : ''}
  </div>`;
}

/** Botão de compartilhar; com modificações depois do último compartilhamento, "Gerar nova versão e compartilhar". */
function botaoCompartilhar(texto, documento, modificado) {
  return modificado
    ? `<button type="button" class="btn-peq btn-compartilhar btn-compartilhar-2" data-compartilhar="${documento}">${icone.compartilhar()}<span>Gerar nova versão<br>e compartilhar</span></button>`
    : `<button type="button" class="btn-peq btn-compartilhar" data-compartilhar="${documento}">${icone.compartilhar()}${esc(texto)}</button>`;
}

/** Situações atuais da OS (via e certificados), guardadas por tela para ligarArquivos. */
const situacoes = new WeakMap();

/**
 * HTML da seção de documentos ('' se não há nada a mostrar). c = dados.osCompleta(id).
 * OS excluída ou importada: não compartilha; mostra só o acesso ao histórico, se houver.
 */
export function secaoArquivos(c) {
  const { os } = c;
  const pode = !os.ExcluidoEm && !ehImportada(os);
  const via = situacaoDocumento(c, 'via');
  const cert = situacaoDocumento(c, 'certificados');
  const partes = [];

  // Via da OS
  if (pode) {
    partes.push(`<section aria-labelledby="tit-via" class="secao-lista">
      ${tituloSecao('tit-via', 'Via da OS', 'via', os.ID, !!via.ultimo)}
      <div class="cartao arq-cartao">
        ${avisoDeModificado(os, via)}
        ${linha(ICONE_DOC, 'OS ' + (os.Numero || '—'), 'Imagem', 'data-abrir="via"')}
        ${botaoCompartilhar('Compartilhar', 'via', via.modificado)}
      </div>
    </section>`);
  } else if (via.ultimo) {
    partes.push(`<section aria-labelledby="tit-via" class="secao-lista">${tituloSecao('tit-via', 'Via da OS', 'via', os.ID, true)}</section>`);
  }

  // Certificados
  const lista = cert.entrada.certificados;
  const n = lista.length;
  if (pode && n) {
    const titulo = n > 1 ? `Certificados <span class="mudo">(${n})</span>` : 'Certificado';
    partes.push(`<section aria-labelledby="tit-cert" class="secao-lista">
      ${tituloSecao('tit-cert', titulo, 'certificados', os.ID, !!cert.ultimo)}
      <div class="cartao arq-cartao">
        ${avisoDeModificado(os, cert)}
        ${lista.map((x) => linha(ICONE_CERT, x.nome, x.validade ? 'Válido até ' + x.validade : '', `data-abrir="certificados" data-item="${esc(x.itemId)}"`, x.tipo)).join('')}
        ${botaoCompartilhar(n > 1 ? `Compartilhar os ${n} certificados` : 'Compartilhar', 'certificados', cert.modificado)}
      </div>
    </section>`);
  } else if (cert.ultimo) {
    partes.push(`<section aria-labelledby="tit-cert" class="secao-lista">
      ${tituloSecao('tit-cert', 'Certificados', 'certificados', os.ID, true)}
      ${pode ? `<div class="cartao arq-cartao">${faixa('Esta OS não tem mais certificados. O último compartilhamento foi em ' + dataHora(cert.ultimo.em) + '.')}</div>` : ''}
    </section>`);
  }
  return partes.join('');
}

/**
 * Liga os botões da seção. redesenhar(): desenha a tela de novo (depois de gravar a foto do compartilhamento).
 */
export function ligarArquivos(raiz, c, redesenhar) {
  if (c.os.ExcluidoEm || ehImportada(c.os)) return;
  ligarModificacoes(raiz);
  const sit = { via: situacaoDocumento(c, 'via'), certificados: situacaoDocumento(c, 'certificados') };
  situacoes.set(raiz, sit);
  const osId = c.os.ID;
  const atual = (documento) => ({
    osId, documento, entrada: sit[documento].entrada, imagens: sit[documento].imagens, impressao: sit[documento].impressao,
    em: sit[documento].modificado || !sit[documento].ultimo ? '' : sit[documento].ultimo.em,
    registrar: true,
  });
  raiz.querySelectorAll('[data-compartilhar]').forEach((b) => {
    const v = atual(b.dataset.compartilhar);
    preparar(v);
    b.addEventListener('click', () => compartilhar(v, redesenhar));
  });
  raiz.querySelectorAll('[data-abrir]').forEach((b) => {
    const v = atual(b.dataset.abrir);
    b.addEventListener('click', () => abrir(v, b.dataset.item || '', redesenhar));
  });
}

// ---------- Geração em segundo plano ----------

/**
 * v (uma versão de um documento): { osId, documento, entrada, imagens, impressao, em, registrar }.
 * em: data da versão ('' = nova, ainda não compartilhada). registrar: grava a foto ao compartilhar.
 */
const chaveDe = (v) => v.osId + '/' + v.documento + '/' + v.impressao + '/' + (v.em || '');
const prontos = new Map(); // chave → File[]
const gerando = new Map(); // chave → Promise<File[]>

function gerar(v) {
  const chave = chaveDe(v);
  if (prontos.has(chave)) return Promise.resolve(prontos.get(chave));
  if (!gerando.has(chave)) {
    const p = gerarDocumento(v.documento, v.entrada, v.imagens, { em: v.em })
      .then((arquivos) => { prontos.set(chave, arquivos); return arquivos; })
      .finally(() => gerando.delete(chave));
    gerando.set(chave, p);
  }
  return gerando.get(chave);
}

/** Gera em segundo plano, sem cobrir a tela (erros ficam para o toque). */
const preparar = (v) => { gerar(v).catch(() => {}); };

/** Os arquivos prontos ou, se ainda não estão, espera a geração (mostrando o carregando). */
async function esperar(v) {
  const chave = chaveDe(v);
  if (prontos.has(chave)) return prontos.get(chave);
  mostrarCarregando();
  try {
    return await gerar(v);
  } finally {
    esconderCarregando();
  }
}

// ---------- Compartilhar ----------

const podeCompartilhar = (arquivos) => !!(navigator.canShare && navigator.canShare({ files: arquivos }));

/** Grava a foto do compartilhamento (só da versão atual; o histórico não grava foto nova). */
async function registrar(v, redesenhar) {
  if (!v.registrar) return;
  const ok = await tentar(() => executar('registrarCompartilhamento', {
    id: v.osId, documento: v.documento, impressao: v.impressao, entrada: v.entrada, imagens: v.imagens,
  }));
  if (ok && redesenhar) redesenhar();
}

/** Abre o compartilhar do Android. Devolve true se concluído, false se cancelado; lança se não abriu. */
async function abrirCompartilhar(arquivos) {
  try {
    await navigator.share({ files: arquivos });
    return true;
  } catch (erro) {
    if (erro && erro.name === 'AbortError') return false;
    throw erro;
  }
}

export async function compartilhar(v, redesenhar) {
  const ja = prontos.get(chaveDe(v));
  if (ja && podeCompartilhar(ja)) {
    // Já gerados: abre o compartilhar na hora, ainda dentro do toque.
    try {
      if (await abrirCompartilhar(ja)) await registrar(v, redesenhar);
      return;
    } catch { /* segue abaixo */ }
  }
  let arquivos;
  const ok = await tentar(async () => { arquivos = await esperar(v); });
  if (!ok || !arquivos) return;
  if (!podeCompartilhar(arquivos)) {
    arquivos.forEach(salvarNoAparelho);
    mostrarErro('Este navegador não compartilha arquivos. O documento foi baixado no aparelho: envie pelo WhatsApp a partir dos Downloads.', 'Documento baixado');
    await registrar(v, redesenhar);
    return;
  }
  try {
    if (await abrirCompartilhar(arquivos)) await registrar(v, redesenhar);
  } catch {
    // O Android só abre o compartilhar logo depois de um toque; a geração pode ter demorado.
    const f = abrirFolha(`<h2 id="tit-pronto" class="folha-titulo">${arquivos.length > 1 ? 'Arquivos prontos' : 'Arquivo pronto'}</h2>
      <p class="folha-texto">${arquivos.map((a) => esc(a.name)).join('<br>')}</p>
      <button type="button" class="btn btn-primario" data-agora>${icone.compartilhar()}Compartilhar</button>
      <button type="button" class="btn btn-texto" data-nao>Cancelar</button>`, { rotulo: 'tit-pronto' });
    f.el.querySelector('[data-nao]').addEventListener('click', f.fechar);
    f.el.querySelector('[data-agora]').addEventListener('click', async () => {
      f.fechar();
      try {
        if (await abrirCompartilhar(arquivos)) await registrar(v, redesenhar);
      } catch (e) {
        mostrarErro('Não foi possível abrir o compartilhar: ' + ((e && e.message) || e));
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

// ---------- Histórico ----------

/** Tela "Histórico de compartilhamentos" de um documento da OS (via ou certificados). */
export function telaHistorico({ id, parte, raiz }) {
  const os = dados.os(id);
  const documento = parte;
  const lista = dados.historico(id, documento);
  const versoes = lista.map((h) => ({
    osId: id, documento, entrada: h.entrada, imagens: h.imagens || {}, impressao: h.impressao, em: h.em, registrar: false,
  }));
  raiz.innerHTML = `<div class="tela">
    ${cabecalho('Histórico de compartilhamentos', { subtitulo: NOME_DOC[documento] + ' · OS ' + (os ? os.Numero : id) })}
    <main class="conteudo historico">
      ${versoes.length ? versoes.map((v, i) => {
        const titulo = dataHora(v.em);
        const antiga = versoes[i + 1]; // a mais nova vem em cima
        const linhas = documento === 'via'
          ? linha(ICONE_DOC, 'OS ' + v.entrada.os.Numero, 'Imagem', `data-abrir="${i}"`)
          : v.entrada.certificados.map((x) => linha(ICONE_CERT, x.nome, x.validade ? 'Válido até ' + x.validade : '', `data-abrir="${i}" data-item="${esc(x.itemId)}"`, x.tipo)).join('');
        const n = documento === 'via' ? 1 : v.entrada.certificados.length;
        return `<section aria-labelledby="hist-${i}" class="secao-lista">
          <h2 id="hist-${i}" class="secao-titulo">${esc(titulo)}</h2>
          <div class="cartao arq-cartao">
            ${linhas}
            <button type="button" class="btn-peq btn-compartilhar" data-compartilhar="${i}">${icone.compartilhar()}${n > 1 ? `Compartilhar os ${n} certificados` : 'Compartilhar'}</button>
          </div>
        </section>${antiga ? entreVersoes(v.impressao === antiga.impressao ? { total: 0 } : comparar(documento, antiga, v), dataHora(antiga.em), titulo) : ''}`;
      }).join('') : '<p class="vazio">Nenhum compartilhamento.</p>'}
    </main>
  </div>`;
  raiz.querySelectorAll('[data-compartilhar]').forEach((b) => {
    const v = versoes[Number(b.dataset.compartilhar)];
    preparar(v);
    b.addEventListener('click', () => compartilhar(v));
  });
  raiz.querySelectorAll('[data-abrir]').forEach((b) => {
    b.addEventListener('click', () => abrir(versoes[Number(b.dataset.abrir)], b.dataset.item || ''));
  });
  ligarModificacoes(raiz);
  document.title = 'Histórico · OS ' + (os ? os.Numero : id);
  return { pai: 'os/' + id };
}

// ---------- Visualizador (a imagem da via; os certificados em PDF, com o pdf.js) ----------

/** Título do visualizador: "OS 1950" ou "Certificado Autoclave OS 1950". */
function tituloVisualizador(v, itemId) {
  if (v.documento === 'via') return 'OS ' + v.entrada.os.Numero;
  const x = v.entrada.certificados.find((cc) => cc.itemId === itemId) || v.entrada.certificados[0];
  return 'Certificado ' + x.tipo + ' OS ' + x.numero;
}

/**
 * Abre o documento numa tela por cima do app, só para ver (sem baixar, imprimir nem compartilhar: o compartilhar
 * fica nos botões da tela).
 * Na via, mostra a OS; nos certificados, só o do equipamento tocado.
 */
async function abrir(v, itemId, redesenhar) {
  let arquivo;
  const ok = await tentar(async () => {
    mostrarCarregando();
    try {
      const unico = v.documento === 'via' ? null : gerarDocumento(v.documento, v.entrada, v.imagens, { em: v.em, soItem: itemId });
      [arquivo] = await (unico || gerar(v));
    } finally {
      esconderCarregando();
    }
  });
  if (!ok || !arquivo) return;

  const titulo = tituloVisualizador(v, itemId);
  const versao = v.em ? 'Versão de ' + dataHora(v.em) : 'Versão atual';
  const tela = document.createElement('div');
  tela.className = 'visualizador';
  tela.setAttribute('role', 'dialog');
  tela.setAttribute('aria-modal', 'true');
  tela.setAttribute('aria-label', titulo);
  tela.innerHTML = `<header class="vis-cab">
      <button type="button" class="btn-voltar" data-fechar aria-label="Fechar">${icone.voltar()}</button>
      <div class="vis-titulos"><span class="vis-titulo">${esc(titulo)}</span><span class="vis-sub">${esc(versao)}</span></div>
      <span aria-hidden="true"></span>
    </header>
    <div class="vis-paginas"><div class="vis-carregando" aria-hidden="true"></div></div>`;
  const anterior = document.activeElement;
  let soltar = null;
  let doc = null;
  let url = '';
  const fechar = () => {
    if (!tela.isConnected) return;
    tela.remove();
    window.removeEventListener('hashchange', fechar);
    if (doc) doc.destroy();
    if (url) URL.revokeObjectURL(url);
    soltar();
    if (anterior && anterior.focus) anterior.focus({ preventScroll: true });
  };
  soltar = registrarPopup(fechar);
  window.addEventListener('hashchange', fechar);
  tela.querySelector('[data-fechar]').addEventListener('click', fechar);
  tela.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
  document.getElementById('app').appendChild(tela);
  tela.querySelector('[data-fechar]').focus({ preventScroll: true });

  const area = tela.querySelector('.vis-paginas');
  try {
    if (v.documento === 'via') {
      // A mesma imagem que vai para o cliente.
      const img = new Image();
      img.alt = titulo;
      url = URL.createObjectURL(arquivo);
      img.src = url;
      await img.decode();
      area.replaceChildren(img);
      return;
    }
    doc = await abrirPdf(await arquivo.arrayBuffer());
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
    if (tela.isConnected) area.innerHTML = '<p class="vazio">Não foi possível mostrar o documento. Use o botão Compartilhar da tela para abrir em outro app.</p>';
  }
}

