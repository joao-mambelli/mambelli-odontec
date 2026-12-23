/**
 * Telas 15. Ajustes: um menu com três botões grandes (Tipos de equipamento, Procedimentos, Perfil da empresa);
 * cada seção abre numa tela própria, com a seta de voltar e sem a barra de baixo.
 * 15b/15c. Novo e editar tipo, 26/27. Novo e editar procedimento, lixeiras de tipos e de procedimentos.
 */
import * as dados from '../dados.js';
import { executar } from '../acoes.js';
import { tentar, ir, voltar } from '../app.js';
import {
  esc, icone, cabecalho, chip, aviso, pegarAviso, avisarNaProxima, abrirFolha, mostrarErro, barraInferior, VERSAO_APP,
  foto,
} from '../ui.js';
import {
  textoMeses, CAMPOS_MODELO, formatarReais, numeroValor, valorDigitadoValido, textoUnidade,
  mascaraCnpj, mascaraTelefone, mascaraCep, soDigitos, TEXTO_MODELO_PADRAO, preencherTextoModelo, textoComOS, gravarIdentificacao,
  maiusculas,
} from '../regras.js';
import { escolhaGarantia, ligarGarantia, estadoGarantia, escolhaValidade, ligarValidade, redesenharMantendo } from './comum.js';
import { escolherTipoNoRascunho, voltarAoRascunho, rotaDoRascunho } from './form-equipamento.js';

function contagem(n) {
  if (!n) return 'nenhum equipamento';
  return n + (n === 1 ? ' equipamento' : ' equipamentos');
}

const svgSecao = (d) => `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SECOES = [
  ['ajustes/tipos', 'Tipos de equipamento', '<rect x="4" y="7" width="16" height="12" rx="2"/><path d="M8 7V5h8v2M9 13h6"/>'],
  ['ajustes/procedimentos', 'Procedimentos', '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17v3h3l5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>'],
  ['ajustes/perfil', 'Perfil da empresa', '<path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 9h4a1 1 0 0 1 1 1v11M8 8h3M8 12h3M8 16h3M3 21h18"/>'],
];

/** Tela de uma seção dos Ajustes: seta de voltar (para o menu), título e o conteúdo. */
function moldura(titulo, conteudo, { rodape = '' } = {}) {
  return `<div class="tela">
    ${cabecalho(titulo, { tituloH1: true })}
    ${conteudo}
    ${rodape}
  </div>`;
}

/** Menu dos Ajustes (aba da barra de baixo). */
export function telaAjustes({ raiz }) {
  raiz.innerHTML = `<div class="tela">
    <header class="cab-principal cab-centro"><h1>Ajustes</h1><span class="versao-app">Versão ${VERSAO_APP}</span></header>
    <main class="conteudo menu-ajustes">
      ${SECOES.map(([rota, titulo, d]) => `<a href="#/${rota}" class="btn-secao"><span class="btn-secao-icone">${svgSecao(d)}</span><span class="btn-secao-texto">${titulo}</span>${icone.seta()}</a>`).join('')}
    </main>
    ${barraInferior('ajustes')}
  </div>`;
  return { pai: 'os' };
}

/** "R$ 90,00 por vez" ou "Sem valor padrão · por vez". */
function valorProc(p) {
  return p.ValorPadrao !== '' && p.ValorPadrao !== null && p.ValorPadrao !== undefined
    ? formatarReais(p.ValorPadrao) + ' por ' + textoUnidade(p.Unidade) : 'Sem valor padrão · por ' + textoUnidade(p.Unidade);
}

/** "Garantia 3 meses · Validade 12 meses" (cada parte só aparece se houver; validade só em procedimento de equipamento). */
function garantiaValidadeProc(p) {
  const g = Number(p.GarantiaPadraoMeses) || 0;
  const v = p.Tipo ? Number(p.ValidadePadraoMeses) || 0 : 0;
  return [g ? 'Garantia ' + textoMeses(g) : '', v ? 'Validade ' + textoMeses(v) : ''].filter(Boolean).join(' · ');
}

/** Rota da lixeira de um grupo de procedimentos (tipo '' = gerais). */
const rotaLixeiraProcs = (tipo) => '#/ajustes/procedimentos/excluidos' + (tipo ? '?tipo=' + encodeURIComponent(tipo) : '');

/** Título de um grupo da lista de procedimentos, com a lixeira do grupo e o botão de adicionar. */
function cabGrupo(titulo, tipo, href, rotulo) {
  return `<div class="secao-cab cab-grupo-proc">
    <h2 class="secao-titulo">${titulo}</h2>
    <div class="cab-grupo-botoes">
      <a href="${rotaLixeiraProcs(tipo)}" class="btn-lixeira" aria-label="${esc('Procedimentos excluídos: ' + (tipo || 'Gerais'))}">${icone.lixeira(18)}</a>
      <a href="${href}" class="btn-peq btn-adicionar" aria-label="${esc(rotulo)}">${icone.mais(16)}Adicionar</a>
    </div>
  </div>`;
}

function linhaProcedimento(p) {
  const gv = garantiaValidadeProc(p);
  return `<a href="#/ajustes/procedimento/${esc(p.ID)}" class="linha-agrupada">
    <div class="linha-agrupada-textos textos-proc"><span class="t">${esc(p.Nome)}</span><span class="valor">${esc(valorProc(p))}</span>${gv ? `<span class="d">${esc(gv)}</span>` : ''}</div>
    ${icone.seta()}
  </a>`;
}

export function telaAjustesTipos({ raiz }) {
  const avisoTexto = pegarAviso();
  const tipos = dados.tipos();
  raiz.innerHTML = moldura('Tipos de equipamento', `<main class="conteudo">
      ${aviso(avisoTexto)}
      <div class="secao-cab">
        <a href="#/ajustes/tipo/novo" class="btn-peq">${icone.mais(16)}Novo tipo</a>
        <a href="#/ajustes/tipos/excluidos" class="btn-peq btn-peq-mudo" aria-label="Tipos excluídos">${icone.lixeira(16)}Lixeira</a>
      </div>
      <div class="cartao lista-agrupada">
        ${tipos.map((t) => {
          const n = dados.nEquipamentosDoTipo(t.Nome);
          const np = dados.procedimentosDoTipo(t.Nome).length;
          const detalhe = [n === null ? '' : contagem(n), np + (np === 1 ? ' procedimento' : ' procedimentos')].filter(Boolean).join(' · ');
          return `<a href="#/ajustes/tipo/${encodeURIComponent(t.Nome)}" class="linha-agrupada">
            <div class="linha-agrupada-textos"><span class="t">${esc(t.Nome)}</span><span class="d">${esc(detalhe)}</span></div>
            ${t.GeraCertificado ? '<span class="selo-texto">CERTIFICADO</span>' : ''}
          </a>`;
        }).join('') || '<p class="vazio vazio-peq">Nenhum tipo cadastrado.</p>'}
      </div>
    </main>`);
  return { pai: 'ajustes' };
}

export function telaAjustesProcedimentos({ raiz }) {
  const avisoTexto = pegarAviso();
  const todos = dados.procedimentos().filter(dados.procAtivo);
  const gerais = todos.filter((p) => !p.Tipo);
  // Todo tipo aparece, mesmo sem procedimentos (título com a lista vazia).
  const porTipo = dados.nomesTipos().map((t) => [t, todos.filter((p) => p.Tipo === t)]);
  raiz.innerHTML = moldura('Procedimentos', `<main class="conteudo">
      ${aviso(avisoTexto)}
      <section aria-label="Procedimentos gerais" class="secao-lista">
        ${cabGrupo('Gerais', '', '#/ajustes/procedimento/novo', 'Adicionar procedimento geral')}
        <div class="cartao lista-agrupada">${gerais.map(linhaProcedimento).join('') || '<p class="vazio vazio-peq">Nenhum procedimento geral.</p>'}</div>
      </section>
      ${porTipo.map(([t, l]) => `<section class="secao-lista" aria-label="Procedimentos de ${esc(t)}">
        ${cabGrupo(esc(t), t, '#/ajustes/procedimento/novo?tipo=' + encodeURIComponent(t), 'Adicionar procedimento de ' + t)}
        <div class="cartao lista-agrupada">${l.map(linhaProcedimento).join('') || `<p class="vazio vazio-peq">Nenhum procedimento de ${esc(t)}.</p>`}</div>
      </section>`).join('')}
      ${porTipo.some(([, l]) => l.length) ? '' : '<p class="dica">Nenhum tipo de equipamento tem procedimentos próprios ainda.</p>'}
    </main>`);
  return { pai: 'ajustes' };
}

// [chave, rótulo, tipo, teclado, obrigatório, texto de fundo (o próprio rótulo, ou a máscara nos números)]. O endereço fica separado como no cadastro de cliente.
const CAMPOS_PERFIL = [
  ['nome', 'Nome da empresa', 'text', '', true, 'Nome da empresa'],
  ['cnpj', 'CNPJ', 'text', 'none', true, '00.000.000/0000-00'],
  ['responsavel', 'Responsável técnico', 'text', '', true, 'Responsável técnico'],
  // Telefones com type="text": com type="tel" o Android abre o teclado numérico dele junto com o do app.
  ['telefone', 'Telefone', 'text', 'none', false, '(00) 0000-0000'],
  ['whatsapp', 'WhatsApp', 'text', 'none', false, '(00) 00000-0000'],
  ['email', 'E-mail', 'email', 'email', false, 'E-mail'],
  ['cep', 'CEP', 'text', 'none', false, '00000-000'],
  ['rua', 'Logradouro', 'text', '', false, 'Logradouro'],
  ['numero', 'Nº', 'text', 'none', false, 'Nº'],
  ['bairro', 'Bairro', 'text', '', false, 'Bairro'],
  ['complemento', 'Complemento', 'text', '', false, 'Complemento'],
  ['cidade', 'Cidade', 'text', '', false, 'Cidade'],
  ['uf', 'UF', 'text', '', false, 'UF'],
];
/** Campos que usam o teclado numérico do app (teclado-valor.js). */
const TECLADO_PERFIL = { cnpj: 'cnpj', telefone: 'telefone', whatsapp: 'telefone', cep: 'cep', numero: 'numero' };
const MASCARAS = {
  cnpj: mascaraCnpj, telefone: mascaraTelefone, whatsapp: mascaraTelefone, cep: mascaraCep,
  uf: (v) => maiusculas(v).replace(/[^A-Z]/g, '').slice(0, 2),
};
// Campos sempre em caixa alta (pedido do usuário).
const MAIUSC_PERFIL = new Set(['nome', 'responsavel', 'rua', 'numero', 'bairro', 'complemento', 'cidade', 'uf']);
const imagens = { logo: null, assinatura: null };

/**
 * A imagem guardada no banco tem até 1000 px de lado (o PDF usa até 800): fotos do celular, que passam de
 * 1 MB, ficam pequenas o bastante para um documento do Firestore. PNG continua PNG (transparência da assinatura).
 */
function reduzirImagem(arquivo) {
  return new Promise((ok, erro) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const escala = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      ok(arquivo.type === 'image/jpeg' ? canvas.toDataURL('image/jpeg', 0.88) : canvas.toDataURL('image/png'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); erro(new Error('Imagem inválida.')); };
    img.src = url;
  });
}

export function telaAjustesPerfil({ raiz }) {
  let avisoTexto = pegarAviso();
  const estado = { ...dados.perfil() };
  MAIUSC_PERFIL.forEach((k) => { estado[k] = maiusculas(estado[k] || ''); });
  // Só os campos digitados contam como alteração (logo e assinatura são enviadas na hora).
  const fotoPerfil = () => foto(CAMPOS_PERFIL.map(([k]) => String(estado[k] || '')));
  let inicial = fotoPerfil();
  let cepBuscado = soDigitos(estado.cep);
  let dicaCep = 'Preenchimento automático por CEP';

  function blocoImagem(qual, titulo, dica, tem) {
    const img = imagens[qual] && imagens[qual].hash === estado[qual] ? imagens[qual].src : '';
    return `<div class="cartao bloco-imagem">
      <div class="bloco-imagem-vista">${img ? `<img src="${esc(img)}" alt=""${qual === 'logo' ? 'Logo' : 'Assinatura'} atual">` : `<span class="mudo">${tem ? 'Carregando…' : 'Nenhuma imagem'}</span>`}</div>
      <div class="bloco-imagem-textos"><span class="t">${titulo}</span><span class="d">${dica}</span>
        <label class="btn-peq">${icone.mais(16)}${tem ? 'Trocar' : 'Enviar'}<input type="file" accept="image/png,image/jpeg" hidden data-imagem="${qual}"></label>
      </div>
    </div>`;
  }

  /** Um campo do perfil. No endereço (todo opcional) o "(opcional)" vai no título da seção. */
  function campoPerfil(k, extra = '') {
    const [, rot, tipo, modo, obrig, marcador] = CAMPOS_PERFIL.find((c) => c[0] === k);
    const endereco = ['cep', 'rua', 'numero', 'bairro', 'complemento', 'cidade', 'uf'].includes(k);
    return `<div class="grupo">
          <label for="pf-${k}" class="rot">${rot}${obrig || endereco ? '' : ' <span class="opc">(opcional)</span>'}</label>
          <input id="pf-${k}" class="campo${MAIUSC_PERFIL.has(k) ? ' maiusc' : ''}" type="${tipo}"${modo ? ` inputmode="${modo}"` : ''}${marcador ? ` placeholder="${esc(marcador)}"` : ''} value="${esc(estado[k] || '')}" data-pf="${k}"${TECLADO_PERFIL[k] ? ` data-teclado="${TECLADO_PERFIL[k]}"` : ''}${obrig ? ' data-obrig' : ''} autocomplete="off" ${extra}>
        </div>`;
  }

  function desenhar() {
    raiz.innerHTML = moldura('Perfil da empresa', `<main class="conteudo form">
        ${aviso(avisoTexto)}
        ${['nome', 'cnpj', 'responsavel', 'telefone', 'whatsapp', 'email'].map((k) => campoPerfil(k)).join('')}
        <h2 class="secao">Endereço <span class="opc">(opcional)</span></h2>
        <div class="grade-2">${campoPerfil('cep')}
          <div class="dica-lado"><span class="dica" id="dica-cep" aria-live="polite">${esc(dicaCep)}</span></div></div>
        <div class="grade-3-1">${campoPerfil('rua')}${campoPerfil('numero', 'maxlength="12"')}</div>
        <div class="grade-2">${campoPerfil('bairro')}${campoPerfil('complemento')}</div>
        <div class="grade-3-1">${campoPerfil('cidade')}${campoPerfil('uf', 'maxlength="2"')}</div>
        ${blocoImagem('logo', 'Logo <span class="opc">(opcional)</span>', 'Aparece nas vias das OS.', !!estado.logo)}
        ${blocoImagem('assinatura', 'Assinatura <span class="opc">(opcional)</span>', 'Aparece nos documentos assinados.', !!estado.assinatura)}
      </main>`, { rodape: '<div class="rodape-acao"><button type="button" class="btn btn-primario" data-salvar>Salvar perfil</button></div>' });
    raiz.querySelectorAll('[data-pf]').forEach((i) => i.addEventListener('input', () => {
      const m = MASCARAS[i.dataset.pf];
      if (m) { const v = m(i.value); if (v !== i.value) i.value = v; }
      estado[i.dataset.pf] = i.value;
      if (i.dataset.pf === 'cep') buscarCep();
    }));
    raiz.querySelectorAll('[data-imagem]').forEach((i) => i.addEventListener('change', () => enviar(i.dataset.imagem, i.files[0])));
    raiz.querySelector('[data-salvar]').addEventListener('click', salvar);
  }

  /**
   * Preenche rua, bairro, cidade e UF pelo ViaCEP (serviço público e gratuito), como no cadastro
   * de cliente. O cursor vai para o número.
   */
  async function buscarCep() {
    const cep = soDigitos(estado.cep);
    if (cep.length !== 8 || cep === cepBuscado) return;
    cepBuscado = cep;
    const dica = () => raiz.querySelector('#dica-cep');
    dicaCep = 'Buscando o endereço…';
    if (dica()) dica().textContent = dicaCep;
    try {
      const r = await fetch('https://viacep.com.br/ws/' + cep + '/json/');
      const j = await r.json();
      if (soDigitos(estado.cep) !== cep) return; // o CEP mudou enquanto buscava
      if (j.erro) {
        dicaCep = 'CEP não encontrado. Confira o número ou preencha o endereço.';
      } else {
        estado.rua = maiusculas(j.logradouro || estado.rua);
        estado.bairro = maiusculas(j.bairro || estado.bairro);
        estado.cidade = maiusculas(j.localidade || estado.cidade);
        estado.uf = maiusculas(j.uf || estado.uf);
        dicaCep = 'Agora preencha o número e complemento';
        redesenharMantendo(raiz, desenhar);
        const num = raiz.querySelector('#pf-numero');
        if (num && !estado.numero) num.focus();
        return;
      }
    } catch (e) {
      dicaCep = 'Não foi possível buscar o CEP agora. Preencha o endereço.';
      cepBuscado = '';
    }
    if (dica()) dica().textContent = dicaCep;
  }

  async function carregarImagens() {
    for (const qual of ['logo', 'assinatura']) {
      const hash = estado[qual];
      if (!hash || (imagens[qual] && imagens[qual].hash === hash)) continue;
      try {
        const r = await dados.imagem(hash);
        if (r && r.dados) { imagens[qual] = { hash, src: r.dados }; redesenharMantendo(raiz, desenhar); }
      } catch (e) { /* sem prévia; o resto da tela funciona */ }
    }
  }

  async function enviar(qual, arquivo) {
    if (!arquivo) return;
    if (!['image/png', 'image/jpeg'].includes(arquivo.type)) return mostrarErro('Use uma imagem PNG ou JPG.', 'Formato não aceito');
    if (arquivo.size > 10 * 1024 * 1024) return mostrarErro('A imagem precisa ter até 10 MB.', 'Imagem grande demais');
    let imagem;
    try {
      imagem = await reduzirImagem(arquivo);
    } catch (e) {
      return mostrarErro('Não foi possível ler a imagem. Use outra PNG ou JPG.', 'Imagem inválida');
    }
    let r;
    const ok = await tentar(async () => { r = await executar('enviarImagem', { qual, base64: imagem.split(',')[1], tipo: arquivo.type }); });
    if (!ok) return;
    estado[qual] = r.hash;
    imagens[qual] = { hash: r.hash, src: imagem };
    avisoTexto = (qual === 'logo' ? 'Logo' : 'Assinatura') + ' atualizada. Vale para os próximos documentos.';
    redesenharMantendo(raiz, desenhar);
  }

  async function salvar() {
    if (!String(estado.nome || '').trim()) return mostrarErro('Escreva o nome da empresa.', 'Falta o nome');
    if (!String(estado.responsavel || '').trim()) return mostrarErro('Escreva o nome do responsável técnico.', 'Falta o responsável');
    if (!String(estado.cnpj || '').trim()) return mostrarErro('Escreva o CNPJ.', 'Falta o CNPJ');
    const perfil = {};
    CAMPOS_PERFIL.forEach(([k]) => {
      const v = String(estado[k] || '').trim();
      perfil[k] = MAIUSC_PERFIL.has(k) ? maiusculas(v) : v;
    });
    const ok = await tentar(() => executar('salvarPerfil', { perfil }));
    if (!ok) return;
    inicial = fotoPerfil();
    avisoTexto = 'Perfil salvo. Vale para os próximos documentos.';
    redesenharMantendo(raiz, desenhar);
  }

  desenhar();
  carregarImagens();
  return { pai: 'ajustes', alterado: () => fotoPerfil() !== inicial };
}

export function telaProcedimento({ id, busca, raiz }) {
  const novo = id === 'novo';
  // Aberto pelo "Adicionar" de um tipo: já vem com o tipo marcado.
  const tipoInicial = novo && busca && busca.get('tipo') && dados.tipoAtivo(busca.get('tipo')) ? busca.get('tipo') : '';
  const original = novo ? null : dados.procedimento(id);
  // Procedimento da lixeira não abre para edição (só volta pelo Restaurar).
  if (!novo && (!original || dados.procExcluido(original))) {
    raiz.innerHTML = `<div class="tela">${cabecalho('Procedimento')}<main class="conteudo"><p class="vazio">Procedimento não encontrado.</p></main></div>`;
    return { pai: 'ajustes/procedimentos' };
  }
  const estado = novo
    ? {
      Nome: '', geral: !tipoInicial, Tipo: tipoInicial || '', Unidade: 'vez', valorTxt: '', DescricaoPadrao: '', ObservacoesPadrao: '', ObservacoesPadrao: '',
      ...estadoGarantia(0, 0), meses: 0, custom: false,
    }
    : {
      Nome: maiusculas(original.Nome), geral: !original.Tipo, Tipo: original.Tipo || '', Unidade: original.Unidade || 'vez',
      valorTxt: original.ValorPadrao === '' || original.ValorPadrao === null ? '' : Number(original.ValorPadrao).toFixed(2).replace('.', ','),
      DescricaoPadrao: original.DescricaoPadrao || '',
      ObservacoesPadrao: original.ObservacoesPadrao || '',
      ...estadoGarantia(original.GarantiaPadraoMeses, 0),
      meses: Number(original.ValidadePadraoMeses) || 0,
      custom: ![0, 6, 12, 24].includes(Number(original.ValidadePadraoMeses) || 0),
    };
  function desenhar() {
    raiz.innerHTML = `<div class="tela">
      ${cabecalho(novo ? 'Novo procedimento' : 'Editar procedimento', { tituloH1: true })}
      <main class="conteudo form">
        <div class="grupo"><label for="nome-p" class="rot">Nome</label>
          <input id="nome-p" class="campo maiusc" type="text" value="${esc(estado.Nome)}" placeholder="Nome" autocomplete="off" data-obrig></div>
        <div class="grupo"><span class="rot">Onde aparece</span>
          <div class="campo-travado">${icone.cadeado()}${esc(estado.geral ? 'Geral' : estado.Tipo)}</div>
        </div>
        <fieldset class="grupo-fs"><legend class="rot">Cobrado por</legend>
          <div class="linha-chips">${[['vez', 'Vez'], ['km', 'Km'], ['hora', 'Hora']].filter(([u]) => estado.geral || u !== 'km' || estado.Unidade === 'km').map(([u, r]) => chip(r, estado.Unidade === u, `data-unid="${u}"`, 'chip-bloco')).join('')}</div>
        </fieldset>
        <div class="grupo"><label for="valor-p" class="rot">Valor padrão por ${esc(textoUnidade(estado.Unidade))} <span class="opc">(opcional)</span></label>
          <div class="campo campo-reais"><span aria-hidden="true">R$</span><input id="valor-p" type="text" inputmode="none" placeholder="0,00" value="${esc(estado.valorTxt)}"></div>
</div>
        <div class="grupo"><label for="desc-p" class="rot">Descrição padrão <span class="opc">(opcional)</span></label>
          <textarea id="desc-p" class="campo-texto campo-linha" rows="1">${esc(estado.DescricaoPadrao)}</textarea></div>
        <div class="grupo"><label for="obs-p" class="rot">Observações padrão <span class="opc">(opcional)</span></label>
          <textarea id="obs-p" class="campo-texto campo-linha" rows="1">${esc(estado.ObservacoesPadrao)}</textarea></div>
        <fieldset class="grupo-fs"><legend class="rot">Garantia padrão</legend>
          ${escolhaGarantia(estado)}
        </fieldset>
        ${estado.geral ? '' : `<fieldset class="grupo-fs"><legend class="rot">Validade padrão</legend>
          ${escolhaValidade(estado, false)}
          ${estado.meses ? '<span class="dica">Utilizado para renovar a validade do equipamento.</span>' : ''}
        </fieldset>`}
        ${novo ? '' : `<button type="button" class="btn btn-perigo-contorno" data-excluir>${icone.lixeira(18)}Excluir procedimento</button>`}
      </main>
      <div class="rodape-acao"><button type="button" class="btn btn-primario" data-salvar>${novo ? 'Salvar procedimento' : 'Salvar alterações'}</button></div>
    </div>`;
    raiz.querySelector('#nome-p').addEventListener('input', (e) => { estado.Nome = e.target.value; });
    raiz.querySelector('#valor-p').addEventListener('input', (e) => { estado.valorTxt = e.target.value; });
    raiz.querySelector('#desc-p').addEventListener('input', (e) => { estado.DescricaoPadrao = e.target.value; });
    raiz.querySelector('#obs-p').addEventListener('input', (e) => { estado.ObservacoesPadrao = e.target.value; });
    raiz.querySelectorAll('[data-unid]').forEach((b) => b.addEventListener('click', () => { estado.Unidade = b.dataset.unid; redesenhar(); }));
    ligarGarantia(raiz, estado, redesenhar);
    ligarValidade(raiz, estado, redesenhar);
    const exc = raiz.querySelector('[data-excluir]');
    if (exc) exc.addEventListener('click', confirmarExclusao);
    raiz.querySelector('[data-salvar]').addEventListener('click', salvar);
  }

  async function salvar() {
    if (!estado.Nome.trim()) return mostrarErro('Escreva o nome do procedimento.', 'Falta o nome');
    if (!valorDigitadoValido(estado.valorTxt)) return mostrarErro('Digite o valor só com números e vírgula, por exemplo 80,00.', 'Valor inválido');
    const procedimento = {
      Nome: maiusculas(estado.Nome).trim(),
      Tipo: estado.geral ? '' : estado.Tipo,
      Unidade: estado.Unidade,
      ValorPadrao: String(estado.valorTxt).trim() === '' ? '' : numeroValor(estado.valorTxt),
      DescricaoPadrao: estado.DescricaoPadrao.trim(),
      ObservacoesPadrao: estado.ObservacoesPadrao.trim(),
      GarantiaPadraoMeses: estado.gMeses,
      ValidadePadraoMeses: estado.geral ? 0 : estado.meses,
    };
    if (!novo) procedimento.ID = original.ID;
    const ok = await tentar(() => executar('salvarProcedimento', { procedimento }));
    if (!ok) return;
    avisarNaProxima(novo ? 'Procedimento cadastrado.' : 'Alterações salvas.');
    voltar('ajustes/procedimentos');
  }

  function confirmarExclusao() {
    const f = abrirFolha(`<h2 id="tit-excluir-proc" class="folha-titulo">Excluir o procedimento ${esc(original.Nome)}?</h2>
      <p class="folha-texto">O procedimento vai para a lixeira e deixa de aparecer ao adicionar procedimentos numa OS. As OS que já usam ele continuam como estão. Você pode restaurar depois.</p>
      <button type="button" class="btn btn-perigo" data-sim>Excluir procedimento</button>
      <button type="button" class="btn btn-texto" data-nao>Cancelar</button>`, { rotulo: 'tit-excluir-proc' });
    f.el.querySelector('[data-nao]').addEventListener('click', f.fechar);
    f.el.querySelector('[data-sim]').addEventListener('click', async () => {
      f.fechar();
      const ok = await tentar(() => executar('excluirProcedimento', { id: original.ID }));
      if (ok) {
        avisarNaProxima('Procedimento excluído. Para desfazer, use a lixeira do grupo.');
        ir('ajustes/procedimentos', { substituir: true });
      }
    });
  }

  const inicial = foto(estado);
  const redesenhar = () => redesenharMantendo(raiz, desenhar);
  desenhar();
  return { pai: 'ajustes/procedimentos', alterado: () => foto(estado) !== inicial };
}

export function telaTipo({ id, busca, raiz }) {
  const novo = !id;
  const original = novo ? null : dados.tipoAtivo(decodeURIComponent(id));
  if (!novo && !original) {
    raiz.innerHTML = `<div class="tela">${cabecalho('Editar tipo de equipamento')}<main class="conteudo"><p class="vazio">Tipo não encontrado.</p></main></div>`;
    return { pai: 'ajustes/tipos' };
  }
  const doCadastro = novo && busca && busca.get('voltar') === 'equipamento';
  const pai = doCadastro ? rotaDoRascunho() : 'ajustes/tipos';
  const procsDoTipo = novo ? [] : dados.procedimentosDoTipo(original.Nome);
  const qtd = novo ? 0 : (dados.infoTipo(original.Nome).tem ? 1 : 0);
  const estado = novo
    ? { nome: '', cert: false, texto: maiusculas(TEXTO_MODELO_PADRAO) }
    : {
      nome: maiusculas(original.Nome),
      cert: original.GeraCertificado,
      texto: maiusculas(original.TextoModelo || TEXTO_MODELO_PADRAO),
    };
  const inicial = foto(estado);
  let cursor = null;

  function exemplo() {
    const e = (!novo && dados.infoTipo(original.Nome).exemplo) || {
      Marca: 'Cristofoli', Modelo: 'Vitale 12', NumeroSerie: gravarIdentificacao('ns', '12345'),
    };
    return maiusculas(textoComOS(preencherTextoModelo(estado.texto, { ...e, Tipo: estado.nome || 'equipamento' }), dados.proximaOS()));
  }

  function desenhar() {
    raiz.innerHTML = `<div class="tela">
      ${cabecalho(novo ? 'Novo tipo de equipamento' : 'Editar tipo de equipamento', { voltar: doCadastro ? 'Voltar para o cadastro do equipamento' : 'Voltar' })}
      <main class="conteudo form">
        <h1 class="titulo-grande">${novo ? 'Novo tipo' : 'Editar tipo'}</h1>
        <div class="grupo">
          <label for="nome" class="rot">Nome do tipo</label>
          <input id="nome" class="campo maiusc" type="text" placeholder="Nome do tipo" value="${esc(estado.nome)}" autocomplete="off" data-obrig>
        </div>
        <div class="grupo">
          <button type="button" class="cartao linha-switch" role="switch" aria-checked="${estado.cert}" data-cert>
            <span>Gerar certificado</span>
            <span class="switch" aria-hidden="true"><span></span></span>
          </button>
        </div>
        ${estado.cert ? `<div class="grupo">
          <label for="texto-modelo" class="rot">Texto modelo do certificado</label>
          <textarea id="texto-modelo" class="campo-texto maiusc" rows="5" data-obrig>${esc(estado.texto)}</textarea>
          <div class="linha-inserir">
            <span class="dica">Inserir:</span>
            ${CAMPOS_MODELO.map((c) => `<button type="button" class="chip-inserir" data-inserir="${esc(maiusculas(c))}">[${esc(maiusculas(c))}]</button>`).join('')}
          </div>
          <div class="cartao bloco-texto">
            <span class="rot-peq">EXEMPLO</span>
            <span data-exemplo>${esc(exemplo())}</span>
          </div>
        </div>` : ''}
        ${novo ? '' : `<section aria-labelledby="tit-procs-tipo" class="secao-lista">
          <div class="secao-cab"><h2 id="tit-procs-tipo">Procedimentos deste tipo</h2><a href="#/ajustes/procedimento/novo?tipo=${encodeURIComponent(original.Nome)}" class="btn-peq btn-adicionar">${icone.mais(16)}Adicionar</a></div>
          <div class="cartao lista-agrupada">${procsDoTipo.map(linhaProcedimento).join('') || `<p class="vazio vazio-peq">Nenhum procedimento cadastrado para ${esc(original.Nome)}.</p>`}</div>
        </section>`}
        ${novo ? '' : `<div class="grupo">
          <button type="button" class="btn btn-perigo-contorno" data-excluir>${icone.lixeira(18)}Excluir tipo</button>
        </div>`}
      </main>
      <div class="rodape-acao">
        <button type="button" class="btn btn-primario" data-salvar>${novo ? 'Salvar tipo' : 'Salvar alterações'}</button>
      </div>
    </div>`;

    const nome = raiz.querySelector('#nome');
    nome.addEventListener('input', () => {
      estado.nome = nome.value;
      const ex = raiz.querySelector('[data-exemplo]');
      if (ex) ex.textContent = exemplo();
    });
    raiz.querySelector('[data-cert]').addEventListener('click', () => {
      estado.cert = !estado.cert;
      redesenhar();
    });
    const txt = raiz.querySelector('#texto-modelo');
    if (txt) {
      const guardarCursor = () => { cursor = [txt.selectionStart, txt.selectionEnd]; };
      txt.addEventListener('input', () => {
        estado.texto = txt.value;
        guardarCursor();
        raiz.querySelector('[data-exemplo]').textContent = exemplo();
      });
      txt.addEventListener('keyup', guardarCursor);
      txt.addEventListener('click', guardarCursor);
      txt.addEventListener('blur', guardarCursor);
    }
    raiz.querySelectorAll('[data-inserir]').forEach((b) => b.addEventListener('click', () => {
      const campo = '[' + b.dataset.inserir + ']';
      const [ini, fim] = cursor || [estado.texto.length, estado.texto.length];
      const antes = estado.texto.slice(0, ini);
      const espaco = antes && !/\s$/.test(antes) ? ' ' : '';
      estado.texto = antes + espaco + campo + estado.texto.slice(fim);
      const pos = ini + espaco.length + campo.length;
      cursor = [pos, pos];
      redesenhar();
      const novoTxt = raiz.querySelector('#texto-modelo');
      if (novoTxt) { novoTxt.focus({ preventScroll: true }); novoTxt.setSelectionRange(pos, pos); }
    }));
    const exc = raiz.querySelector('[data-excluir]');
    if (exc) exc.addEventListener('click', confirmarExclusao);
    raiz.querySelector('[data-salvar]').addEventListener('click', salvar);
  }

  function salvar() {
    let nome = maiusculas(estado.nome).trim();
    if (!nome) return mostrarErro('Escreva o nome do tipo.', 'Falta o nome');
    if (estado.cert && !estado.texto.trim()) return mostrarErro('Escreva o texto modelo do certificado.', 'Falta o texto');
    // Nome não mexido: fica como está gravado (passar para caixa alta seria renomear).
    if (!novo && nome === maiusculas(original.Nome).trim()) nome = original.Nome;
    if (qtd && nome !== original.Nome) return confirmarNome(nome);
    return gravar(nome);
  }

  function confirmarNome(nome) {
    const f = abrirFolha(`<h2 id="tit-renomear-tipo" class="folha-titulo">Trocar o nome para ${esc(nome)}?</h2>
      <p class="folha-texto">O nome ${esc(original.Nome)} será trocado em todos os equipamentos, procedimentos, OS e estatísticas.</p>
      <p class="folha-texto">Os textos dos certificados já feitos não mudam.</p>
      <button type="button" class="btn btn-primario" data-sim>Trocar o nome</button>
      <button type="button" class="btn btn-texto" data-nao>Cancelar</button>`, { rotulo: 'tit-renomear-tipo' });
    f.el.querySelector('[data-nao]').addEventListener('click', f.fechar);
    f.el.querySelector('[data-sim]').addEventListener('click', () => { f.fechar(); gravar(nome); });
  }

  async function gravar(nome) {
    const tipo = {
      Nome: nome,
      GeraCertificado: estado.cert,
      TextoModelo: estado.cert ? maiusculas(estado.texto).trim() : (original ? original.TextoModelo : ''),
    };
    if (!novo) tipo.NomeOriginal = original.Nome;
    const ok = await tentar(() => executar('salvarTipo', { tipo }));
    if (!ok) return;
    if (doCadastro) {
      escolherTipoNoRascunho(nome);
      voltarAoRascunho();
      voltar(pai);
      return;
    }
    avisarNaProxima(novo ? 'Tipo ' + nome + ' cadastrado.' : 'Alterações salvas.');
    ir('ajustes/tipos', { substituir: true });
  }

  function confirmarExclusao() {
    const f = abrirFolha(`<h2 id="tit-excluir-tipo" class="folha-titulo">Excluir o tipo ${esc(original.Nome)}?</h2>
      <p class="folha-texto">O tipo vai para a lixeira. Você pode restaurar depois.</p>
      <p class="folha-texto">${qtd ? 'Os equipamentos deste tipo e as OS já feitas continuam como estão.' : 'As OS já feitas continuam como estão.'}</p>
      <button type="button" class="btn btn-perigo" data-sim>Excluir tipo</button>
      <button type="button" class="btn btn-texto" data-nao>Cancelar</button>`, { rotulo: 'tit-excluir-tipo' });
    f.el.querySelector('[data-nao]').addEventListener('click', f.fechar);
    f.el.querySelector('[data-sim]').addEventListener('click', async () => {
      f.fechar();
      const ok = await tentar(() => executar('excluirTipo', { nome: original.Nome }));
      if (ok) {
        avisarNaProxima('Tipo ' + original.Nome + ' excluído. Para desfazer, use a lixeira dos tipos.');
        ir('ajustes/tipos', { substituir: true });
      }
    });
  }

  const redesenhar = () => redesenharMantendo(raiz, desenhar);
  desenhar();
  return { pai, alterado: () => foto(estado) !== inicial };
}

/** Lixeira dos tipos de equipamento (aberta pelo botão "Lixeira" da aba Tipos). */
export function telaTiposExcluidos({ raiz }) {
  function desenhar() {
    const itens = dados.tiposExcluidos();
    raiz.innerHTML = `<div class="tela">
      ${cabecalho('Tipos excluídos', { tituloH1: true, voltar: 'Voltar para os tipos de equipamento' })}
      <main class="lista">
        ${itens.length ? itens.map((t) => {
          const n = dados.nEquipamentosDoTipo(t.Nome);
          const np = dados.procedimentosDoTipo(t.Nome).length;
          const detalhe = [n === null ? '' : contagem(n), np + (np === 1 ? ' procedimento' : ' procedimentos')].filter(Boolean).join(' · ');
          return `<div class="cartao item-lixeira">
            <div class="item-lixeira-textos">
              <span class="t">${esc(t.Nome)}</span>
              <span class="d">${esc(detalhe.charAt(0).toUpperCase() + detalhe.slice(1))}</span>
              <span class="e">Excluído em ${esc(String(t.ExcluidoEm).slice(0, 10))}</span>
            </div>
            <button type="button" class="btn-restaurar" data-restaurar="${esc(t.ID)}">Restaurar</button>
          </div>`;
        }).join('') : '<p class="vazio">Nenhum tipo excluído.</p>'}
      </main>
    </div>`;
    raiz.querySelectorAll('[data-restaurar]').forEach((b) => b.addEventListener('click', async () => {
      const ok = await tentar(() => executar('restaurarTipo', { id: b.dataset.restaurar }));
      if (ok) redesenharMantendo(raiz, desenhar);
    }));
  }
  desenhar();
  return { pai: 'ajustes/tipos' };
}

/** Lixeira de um grupo de procedimentos (?tipo=Nome; sem tipo, os gerais). */
export function telaProcedimentosExcluidos({ busca, raiz }) {
  const tipo = (busca && busca.get('tipo')) || '';
  if (tipo && !dados.tipoAtivo(tipo)) {
    raiz.innerHTML = `<div class="tela">${cabecalho('Procedimentos excluídos')}<main class="conteudo"><p class="vazio">Tipo não encontrado.</p></main></div>`;
    return { pai: 'ajustes/procedimentos' };
  }
  function desenhar() {
    const itens = dados.procedimentosExcluidos(tipo);
    raiz.innerHTML = `<div class="tela">
      ${cabecalho('Procedimentos excluídos', { subtitulo: tipo || 'Gerais', voltar: 'Voltar para os procedimentos' })}
      <main class="lista">
        ${itens.length ? itens.map((p) => `<div class="cartao item-lixeira">
          <div class="item-lixeira-textos">
            <span class="t">${esc(p.Nome)}</span>
            <span class="d">${esc([valorProc(p), garantiaValidadeProc(p).toLowerCase()].filter(Boolean).join(' · '))}</span>
            <span class="e">Excluído em ${esc(dados.procExcluidoEm(p).slice(0, 10))}</span>
          </div>
          <button type="button" class="btn-restaurar" data-restaurar="${esc(p.ID)}">Restaurar</button>
        </div>`).join('') : '<p class="vazio">Nenhum procedimento excluído.</p>'}
      </main>
    </div>`;
    raiz.querySelectorAll('[data-restaurar]').forEach((b) => b.addEventListener('click', async () => {
      const ok = await tentar(() => executar('restaurarProcedimento', { id: b.dataset.restaurar }));
      if (ok) redesenharMantendo(raiz, desenhar);
    }));
  }
  desenhar();
  return { pai: 'ajustes/procedimentos' };
}
