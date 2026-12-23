/** Textos e peças de status usados em várias telas. */
import * as dados from '../dados.js';
import { esc, chip, icone, registrarPopup, abrirFolha, atualizarObrigatorios } from '../ui.js';
import { numeroDoMes, mesDoNumero } from '../modelo.js';
import {
  dataServico, validaAteMesAno, seloStatus, marcaModelo, textoIdentificacao, formatarMesAno, formatarReais,
  valorItem, textoFabricacao,
  lerDataIso, fimGarantia, formatarData, textoMeses, OPCOES_GARANTIA, textoGarantia, lerGarantia,
} from '../regras.js';

/** Linha de prazo abaixo do equipamento. */
export function prazo(s) {
  if (s.codigo === 'vencida') return 'Venceu em ' + formatarMesAno(s.fim);
  if (s.codigo === 'vencendo' || s.codigo === 'navalidade') return 'Vence em ' + formatarMesAno(s.fim);
  if (s.codigo === 'semvalidade') return 'Último serviço em ' + dataServico(s.ultima.item, s.ultima.os);
  return 'Nenhuma OS concluída';
}

/** Tipo pequeno em cima e marca/modelo em destaque embaixo; sem marca nem modelo, só o tipo. */
export function tipoENome(tipo, nome, classeNome = 'nome') {
  // O espaço entre os dois não aparece na tela: separa as palavras no título da aba e no leitor de tela.
  return [tipo && `<span class="tipo-equip">${esc(tipo)}</span>`, nome && `<span class="${classeNome}">${esc(nome)}</span>`].filter(Boolean).join(' ');
}

/** Título de tela com o equipamento: tipo pequeno em cima e marca/modelo grandes; sem marca nem modelo, só o tipo. */
export function tituloEquipamento(e, { tag = 'h1', classe }) {
  return `<${tag} class="titulo-equip">${tipoENome(e.Tipo, marcaModelo(e), classe)}</${tag}>`;
}

/** Cartão de equipamento da tela do cliente. */
export function cartaoEquipamento(e, s) {
  const st = seloStatus(s);
  const ident = textoIdentificacao(e.NumeroSerie);
  const nome = marcaModelo(e);
  return `<a href="#/equipamento/${esc(e.ID)}" class="cartao cartao-lista">
    <div class="linha-topo">
      <span class="tipo-equip">${esc(e.Tipo)}</span>
      ${st ? `<span class="selo ${st.classe}">${esc(st.texto)}</span>` : ''}
    </div>
    ${nome ? `<span class="nome">${esc(nome)}</span>` : ''}
    <span class="sub-peq">${ident ? esc(ident) + ' · ' : ''}<span class="sem-quebra">${esc(prazo(s))}</span></span>
  </a>`;
}

export function linhaValidade(item) {
  const ate = validaAteMesAno(item);
  return ate ? 'Válido até ' + ate : '';
}

/** "Bivolt · fabricado em 03/2019" */
export function linhaTensaoFabricacao(e) {
  const fab = textoFabricacao(e);
  return [e.Tensao, fab ? 'fabricado em ' + fab : ''].filter(Boolean).join(' · ');
}

/**
 * Escolha de validade (6/12/24 meses, Sem validade para tipos sem certificado e Customizado de 1 a 60).
 * Com bloqueado, os botões aparecem desativados (a escolha não pode mudar).
 */
export function escolhaValidade(estado, comCertificado, bloqueado = false) {
  const opcoes = comCertificado ? [6, 12, 24] : [0, 6, 12, 24];
  const custom = estado.custom || !opcoes.includes(estado.meses);
  const des = bloqueado ? ' disabled' : '';
  const botoes = opcoes.map((n) => chip(n === 0 ? 'Sem validade' : n + ' meses', !custom && estado.meses === n,
    `data-meses="${n}"${des}`, 'chip-bloco')).join('');
  // Com 4 opções, ficam na mesma linha como na garantia ("Sem validade" quebra em duas linhas se faltar espaço).
  return `<div class="linha-chips${opcoes.length === 4 ? ' linha-chips-garantia' : ''}">${botoes}</div>
    ${chip('Customizado', custom, 'data-custom' + des, 'chip-bloco')}
    ${custom ? `<div class="contador">
      <button type="button" data-menos aria-label="Menos um mês"${des}>−</button>
      <span>${estado.meses} ${estado.meses === 1 ? 'mês' : 'meses'}</span>
      <button type="button" data-mais aria-label="Mais um mês"${des}>+</button>
    </div>` : ''}`;
}

/** Liga os botões da escolha de validade; muda estado.meses/estado.custom e chama redesenhar. */
export function ligarValidade(raiz, estado, redesenhar) {
  raiz.querySelectorAll('[data-meses]').forEach((b) => b.addEventListener('click', () => {
    estado.meses = Number(b.dataset.meses);
    estado.custom = false;
    redesenhar();
  }));
  const c = raiz.querySelector('[data-custom]');
  if (c) c.addEventListener('click', () => {
    if (!estado.custom && [0, 6, 12, 24].includes(estado.meses)) estado.meses = 18;
    estado.custom = true;
    redesenhar();
  });
  const menos = raiz.querySelector('[data-menos]');
  if (menos) menos.addEventListener('click', () => { estado.meses = Math.max(1, estado.meses - 1); redesenhar(); });
  const mais = raiz.querySelector('[data-mais]');
  if (mais) mais.addEventListener('click', () => { estado.meses = Math.min(60, estado.meses + 1); redesenhar(); });
}

/** Escolha de garantia: Sem garantia, 1, 3 ou 6 meses, ou Customizado (1 a 60). estado.gMeses / estado.gCustom. */
export function escolhaGarantia(estado) {
  const custom = estado.gCustom || !OPCOES_GARANTIA.includes(estado.gMeses);
  return `<div class="linha-chips linha-chips-garantia">${OPCOES_GARANTIA.map((n) => chip(textoGarantia(n), !custom && estado.gMeses === n,
    `data-gmeses="${n}"`, 'chip-bloco')).join('')}</div>
    ${chip('Customizado', custom, 'data-gcustom', 'chip-bloco')}
    ${custom ? `<div class="contador">
      <button type="button" data-gmenos aria-label="Menos um mês de garantia">−</button>
      <span>${textoMeses(estado.gMeses)}</span>
      <button type="button" data-gmais aria-label="Mais um mês de garantia">+</button>
    </div>` : ''}`;
}

export function ligarGarantia(raiz, estado, redesenhar) {
  raiz.querySelectorAll('[data-gmeses]').forEach((b) => b.addEventListener('click', () => {
    estado.gMeses = Number(b.dataset.gmeses);
    estado.gCustom = false;
    redesenhar();
  }));
  const c = raiz.querySelector('[data-gcustom]');
  if (c) c.addEventListener('click', () => {
    if (!estado.gCustom && OPCOES_GARANTIA.includes(estado.gMeses)) estado.gMeses = 12;
    estado.gCustom = true;
    redesenhar();
  });
  const menos = raiz.querySelector('[data-gmenos]');
  if (menos) menos.addEventListener('click', () => { estado.gMeses = Math.max(1, estado.gMeses - 1); redesenhar(); });
  const mais = raiz.querySelector('[data-gmais]');
  if (mais) mais.addEventListener('click', () => { estado.gMeses = Math.min(60, estado.gMeses + 1); redesenhar(); });
}

/** Garantia: estado inicial da escolha a partir do valor gravado (ou do padrão, se vazio). */
export function estadoGarantia(gravado, padrao) {
  const g = lerGarantia(gravado);
  const gMeses = g === null ? padrao : g;
  return { gMeses, gCustom: !OPCOES_GARANTIA.includes(gMeses) };
}

/** "Garantia até 08/03/2027." a partir da data do formulário ('aaaa-mm-dd'). */
export function textoGarantiaAte(dataIsoForm, meses) {
  if (Number(meses) === 0) return 'Sem garantia. ';
  const d = lerDataIso(dataIsoForm);
  return d ? 'Garantia até ' + formatarData(fimGarantia(d, meses)) + '. ' : '';
}

/** Linha da garantia: "3 meses (até 15/06/2026)". */
export function linhaGarantia(item) {
  const g = lerGarantia(item.GarantiaMeses);
  if (g === null) return '';
  if (g === 0) return 'Sem garantia';
  return textoMeses(item.GarantiaMeses) + (item.GarantiaAte ? ' (até ' + item.GarantiaAte + ')' : '');
}

/** Cartão do histórico do equipamento: um serviço numa OS; abre a OS. */
export function itemHistorico({ item, os }) {
  const validade = String(item.RenovaValidade).toUpperCase() === 'TRUE' ? linhaValidade(item) : '';
  const data = dataServico(item, os);
  const procs = dados.procsDaOS(os.ID).filter((p) => p.ItemID === item.ID);
  return `<a href="#/os/${esc(os.ID)}" class="cartao item-hist" aria-label="OS ${esc(os.Numero)}, ${esc(data)}">
    <div class="item-hist-textos">
      <div class="linha-topo">
        <span class="t">OS ${esc(os.Numero)}</span>
        ${os.Situacao !== 'Concluída' ? `<span class="selo st-aberta">${esc(os.Situacao)}</span>` : ''}
      </div>
      ${validade ? `<span class="v">${esc(validade)}</span>` : ''}
      ${procs.length ? `<div class="item-hist-procs">${procs.map((p) => `<span class="p">${esc(p.Nome)}</span>`).join('')}</div>` : ''}
      <div class="linha-topo">
        <span class="d">${esc(data)}</span>
        <span class="valor">${esc(formatarReais(valorItem(item, procs)))}</span>
      </div>
    </div>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#56605B" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>
  </a>`;
}

/** Redesenha mantendo a rolagem do <main> e o foco no mesmo elemento. */
export function redesenharMantendo(raiz, desenhar) {
  // Guarda a rolagem das áreas que rolam (lista e painel de filtros) para devolver depois.
  const ROLAVEIS = ['main', '.painel-filtros'];
  const rolagens = ROLAVEIS.map((sel) => { const el = raiz.querySelector(sel); return el ? el.scrollTop : 0; });
  const ativo = document.activeElement;
  const chaveFoco = ativo && raiz.contains(ativo)
    ? (ativo.id ? '#' + ativo.id : ativo.dataset && Object.keys(ativo.dataset).length
      ? `[data-${Object.keys(ativo.dataset)[0].replace(/[A-Z]/g, (l) => '-' + l.toLowerCase())}="${ativo.dataset[Object.keys(ativo.dataset)[0]]}"]`
      : null)
    : null;
  if (raiz.querySelector('.resumo.compacto')) raiz.dataset.manterCompacto = '1'; // lido por ligarResumoCompacto
  desenhar();
  // Já com os avisos "Obrigatório": se entrassem só depois, a tela encolheria e cresceria de novo (tremor).
  atualizarObrigatorios(raiz);
  ROLAVEIS.forEach((sel, i) => { const el = raiz.querySelector(sel); if (el) el.scrollTop = rolagens[i]; });
  if (chaveFoco) {
    const el = raiz.querySelector(chaveFoco);
    if (el) el.focus({ preventScroll: true });
  }
}

/**
 * Resumo do topo (Equipamentos e OS): ao rolar a lista, os quadros ficam compactos (só o número,
 * lado a lado, 28px de altura).
 *
 * Para animar até quando os quadros estavam empilhados (fonte grande), durante a animação eles
 * ficam com posição absoluta e o JS anima top/left/width/height entre o arranjo normal (medido
 * num clone invisível) e o compacto (todos numa linha). Ao terminar de expandir, voltam ao grid normal.
 *
 * A lista passa por baixo dos quadros e da busca; um espaçador no começo dela acompanha a altura deles.
 */
const ALTURA_COMPACTO = 28;
const segundos = (nome) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
  return v.endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000 || 0;
};

export function ligarResumoCompacto(raiz) {
  const main = raiz.querySelector('main');
  const resumo = raiz.querySelector('.resumo');
  if (!main || !resumo) return;
  let fimExpansao = null;

  const itens = () => [...resumo.querySelectorAll('.resumo-item')];

  // Arranjo normal (sem compacto), medido num clone invisível do mesmo tamanho.
  function arranjoNormal() {
    const clone = resumo.cloneNode(true);
    clone.classList.remove('compacto');
    clone.removeAttribute('style');
    clone.setAttribute('aria-hidden', 'true');
    clone.querySelectorAll('*').forEach((el) => el.removeAttribute('style'));
    Object.assign(clone.style, { position: 'absolute', visibility: 'hidden', left: '0', right: '0', top: '0', transition: 'none' });
    resumo.parentElement.appendChild(clone);
    const base = clone.getBoundingClientRect();
    const caixas = [...clone.children].map((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top - base.top, left: r.left - base.left, width: r.width, height: r.height };
    });
    // Altura real do número e do rótulo na largura normal, para o max-height animar por igual.
    const reais = itens();
    [...clone.children].forEach((el, i) => {
      ['.n', '.r'].forEach((sel) => {
        const alvo = reais[i] && reais[i].querySelector(sel);
        if (alvo) alvo.style.setProperty('--alt', el.querySelector(sel).scrollHeight + 'px');
      });
    });
    const altura = base.height;
    clone.remove();
    return { caixas, altura };
  }

  // Arranjo compacto: todos os quadros numa linha, 20px de margem, 8px entre os quadros, 8px embaixo.
  function arranjoCompacto() {
    const qtd = itens().length || 1;
    const largura = (resumo.clientWidth - 40 - 8 * (qtd - 1)) / qtd;
    const caixas = itens().map((_, i) => ({ top: 0, left: 20 + i * (largura + 8), width: largura, height: ALTURA_COMPACTO }));
    return { caixas, altura: ALTURA_COMPACTO + 8 };
  }

  // Quanto o número desliza e encolhe para ficar no centro do quadro compacto
  // (10px de margem lateral, fonte 16px).
  function medir() {
    const largura = arranjoCompacto().caixas[0].width - 20;
    itens().forEach((item) => {
      const n = item.querySelector('.n');
      const esc = 16 / parseFloat(getComputedStyle(n).fontSize);
      n.style.setProperty('--esc', esc);
      n.style.setProperty('--dx', (largura - n.offsetWidth * esc) / 2 + 'px');
      n.style.setProperty('--dy', (ALTURA_COMPACTO - n.scrollHeight * esc) / 2 + 'px');
    });
  }

  function posicionar({ caixas, altura }, transicao) {
    resumo.style.transition = transicao ? 'height ' + transicao : 'none';
    resumo.style.height = altura + 'px';
    itens().forEach((item, i) => {
      const c = caixas[i];
      item.style.transition = transicao
        ? ['top', 'left', 'width', 'height', 'padding'].map((p) => p + ' ' + transicao).join(', ')
        : 'none';
      Object.assign(item.style, { position: 'absolute', top: c.top + 'px', left: c.left + 'px', width: c.width + 'px', height: c.height + 'px' });
    });
  }

  function soltar() {
    resumo.removeAttribute('style');
    itens().forEach((item) => {
      ['position', 'top', 'left', 'width', 'height', 'transition'].forEach((p) => item.style.removeProperty(p));
    });
  }

  function compactar(animar = true) {
    clearTimeout(fimExpansao);
    medir();
    if (!resumo.style.height) posicionar(arranjoNormal(), null); // parte do lugar atual
    void resumo.offsetHeight;
    // Mede o destino ANTES de pôr a classe: ler medidas depois dela aplicaria o novo padding
    // na hora (ainda com transição 'none'), e o conteúdo dava um pulo para cima e para a esquerda.
    const destino = arranjoCompacto();
    posicionar(destino, animar ? 'var(--t2) ease var(--t1)' : null);
    resumo.classList.add('compacto');
    if (!animar) {
      itens().forEach((el) => el.querySelectorAll('.n, .r').forEach((f) => { f.style.transition = 'none'; }));
      void resumo.offsetHeight;
      itens().forEach((el) => el.querySelectorAll('.n, .r').forEach((f) => { f.style.transition = ''; }));
    }
  }

  function expandir() {
    clearTimeout(fimExpansao);
    medir();
    const destino = arranjoNormal();
    resumo.classList.remove('compacto');
    posicionar(destino, 'var(--t2) ease');
    fimExpansao = setTimeout(soltar, segundos('--t2') + 50);
  }

  // A lista começa na altura dos quadros e passa por baixo deles e da busca (.topo-lista);
  // o espaçador no começo da lista tem a altura desse topo, mais um "excesso" (abaixo).
  const topo = raiz.querySelector('.topo-lista');
  const espacador = raiz.querySelector('.espacador-topo');
  const compacto = () => resumo.classList.contains('compacto');
  let alturaTopo = topo ? topo.offsetHeight : 0;
  let excesso = 0; // px a mais no espaçador quando a compensação passaria do começo da lista
  let compensarAte = 0; // durante a compactação, a rolagem acompanha o espaçador
  let rolagemProgramada = -1;
  let tocando = false;
  let assentando = 0;
  const ajustarEspacador = () => { if (espacador) espacador.style.height = alturaTopo + excesso + 'px'; };
  let noTopoDesde = 0; // desde quando a lista está no topo (0: não está)
  const rolarPara = (y) => {
    main.scrollTop = y;
    rolagemProgramada = main.scrollTop;
    if (main.scrollTop <= 0) { if (!noTopoDesde) noTopoDesde = performance.now(); } else noTopoDesde = 0;
  };

  // Quando o espaçador diminui na compactação, a lista rola o mesmo tanto para trás: o que está
  // debaixo do dedo fica parado. Se isso passaria do começo da lista, a diferença vira excesso
  // no espaçador (a lista desce além do começo) até o dedo soltar.
  const aoMudarTopo = () => {
    const nova = topo.offsetHeight;
    const delta = nova - alturaTopo;
    alturaTopo = nova;
    if (delta < 0 && performance.now() < compensarAte) {
      const alvo = main.scrollTop + delta;
      if (alvo >= 0) rolarPara(alvo);
      else {
        // Sem dedo na tela, nada de espaço extra: a lista sobe junto com a animação.
        if (tocando) excesso -= alvo;
        rolarPara(0);
      }
    }
    ajustarEspacador();
  };
  if (topo && espacador) new ResizeObserver(aoMudarTopo).observe(topo);

  // Ao soltar (mesmo no meio da compactação), o excesso some na hora, com animação: a lista sobe
  // até a posição de descanso junto com os quadros.
  function assentar() {
    cancelAnimationFrame(assentando);
    if (tocando || excesso <= 0) return;
    const de = excesso, t0 = performance.now(), dur = 250;
    const passo = (agora) => {
      if (tocando) return;
      const p = Math.min(1, (agora - t0) / dur);
      excesso = de * (1 - p) * (1 - p);
      if (p >= 1) excesso = 0;
      ajustarEspacador();
      if (p < 1) assentando = requestAnimationFrame(passo);
    };
    assentando = requestAnimationFrame(passo);
  }

  function compactarCompensando() {
    compensarAte = performance.now() + segundos('--t1') + segundos('--t2') + 100;
    compactar();
  }

  // Compacta ao rolar a lista (só com bastante para rolar). Para expandir é preciso subir a
  // lista toda primeiro e, com ela já no topo, puxar mais uma vez para baixo.
  const atualizar = () => {
    const programada = main.scrollTop === rolagemProgramada;
    rolagemProgramada = -1;
    // Rolando para baixo com excesso: o excesso é gasto primeiro (a lista não pula).
    if (excesso > 0 && main.scrollTop > 0 && !programada) {
      const k = Math.min(excesso, main.scrollTop);
      excesso -= k;
      ajustarEspacador();
      rolarPara(main.scrollTop - k);
      return;
    }
    if (programada || performance.now() < compensarAte) return;
    const sobra = main.scrollHeight - main.clientHeight;
    if (!compacto() && main.scrollTop > 24 && sobra > 160) compactarCompensando();
    if (main.scrollTop <= 0) { if (!noTopoDesde) noTopoDesde = performance.now(); } else noTopoDesde = 0;
  };
  main.addEventListener('scroll', atualizar, { passive: true });

  // Puxar para baixo com a lista parada no topo e os quadros compactos: expande.
  const area = raiz.querySelector('.tela') || main;
  let yToque = null;
  area.addEventListener('touchstart', (e) => {
    tocando = true;
    cancelAnimationFrame(assentando);
    yToque = e.touches.length === 1 && compacto() && main.scrollTop <= 0 && excesso <= 0 ? e.touches[0].clientY : null;
  }, { passive: true });
  area.addEventListener('touchmove', (e) => {
    if (yToque === null) return;
    const dy = e.touches[0].clientY - yToque;
    if (dy > 10) { yToque = null; expandir(); } else if (dy < -10) yToque = null;
  }, { passive: true });
  const aoSoltar = (e) => { if (e.touches.length) return; tocando = false; yToque = null; assentar(); };
  area.addEventListener('touchend', aoSoltar, { passive: true });
  area.addEventListener('touchcancel', aoSoltar, { passive: true });
  // Roda do mouse para cima, no topo, com os quadros compactos: expande.
  // (a lista precisa estar parada no topo há um instante: a mesma rolada que a trouxe não conta).
  area.addEventListener('wheel', (e) => {
    if (e.deltaY < 0 && compacto() && main.scrollTop <= 0 && excesso <= 0 && performance.now() >= compensarAte
      && noTopoDesde && performance.now() - noTopoDesde > 400) expandir();
    if (!tocando) setTimeout(assentar, 150);
  }, { passive: true });

  ligarRolagemPeloTopo(raiz, main);

  // Se o resumo for redesenhado (busca) já compacto, os quadros novos entram direto no lugar.
  new MutationObserver(() => {
    if (compacto()) compactar(false);
  }).observe(resumo, { childList: true });

  // Redesenho (filtros, redesenharMantendo) com os quadros compactos: já começa compacto, sem
  // animar, antes de a rolagem ser devolvida (para a lista não pular).
  if (raiz.dataset.manterCompacto) compactar(false);
  delete raiz.dataset.manterCompacto;
  if (topo) alturaTopo = topo.offsetHeight;
  ajustarEspacador();
}

/**
 * Arrastar o dedo (ou a roda do mouse) no título, no resumo ou na linha da busca sempre rola a
 * lista. Só vira rolagem depois de um movimento vertical claro; toques e arrastos horizontais
 * continuam normais. Ao soltar, segue com inércia.
 * Essas áreas ficam marcadas com data-rola-lista (o "puxar para recarregar" olha a lista).
 */
function ligarRolagemPeloTopo(raiz, main) {
  const areas = raiz.querySelectorAll('.cab-principal, .resumo, .linha-busca');
  let y0 = null, x0 = 0, yAnt = 0, tAnt = 0, vel = 0, rolando = false, inercia = 0;

  const parar = () => { cancelAnimationFrame(inercia); inercia = 0; };
  const seguir = () => {
    let ultimo = performance.now();
    const passo = (agora) => {
      const dt = agora - ultimo;
      ultimo = agora;
      main.scrollTop -= vel * dt;
      vel *= Math.pow(0.95, dt / 16);
      const noLimite = main.scrollTop <= 0 || main.scrollTop >= main.scrollHeight - main.clientHeight;
      if (Math.abs(vel) > 0.02 && !noLimite) inercia = requestAnimationFrame(passo);
      else inercia = 0;
    };
    inercia = requestAnimationFrame(passo);
  };

  areas.forEach((area) => {
    area.dataset.rolaLista = '';
    area.addEventListener('wheel', (e) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      main.scrollTop += e.deltaY;
    }, { passive: false });
    area.addEventListener('touchstart', (e) => {
      parar();
      if (e.touches.length !== 1) { y0 = null; return; }
      y0 = yAnt = e.touches[0].clientY;
      x0 = e.touches[0].clientX;
      tAnt = performance.now();
      vel = 0;
      rolando = false;
    }, { passive: true });
    area.addEventListener('touchmove', (e) => {
      if (y0 === null) return;
      const y = e.touches[0].clientY;
      if (!rolando) {
        const dy = Math.abs(y - y0), dx = Math.abs(e.touches[0].clientX - x0);
        if (dy < 8 || dx > dy) { if (dx > 8) y0 = null; return; }
        rolando = true;
      }
      e.preventDefault();
      const agora = performance.now();
      main.scrollTop -= y - yAnt;
      vel = 0.8 * vel + 0.2 * ((y - yAnt) / Math.max(1, agora - tAnt));
      yAnt = y;
      tAnt = agora;
    }, { passive: false });
    area.addEventListener('touchend', () => {
      if (rolando && performance.now() - tAnt < 100) seguir();
      y0 = null;
      rolando = false;
    }, { passive: true });
  });
}

/**
 * Janela flutuante dos filtros, ocupando a tela inteira (com uma pequena margem), sobre o fundo
 * escurecido. Abre crescendo a partir do botão de filtro e fecha voltando para ele; o X, tocar
 * na margem, Esc ou trocar de tela fecham.
 * conteudo(): HTML de dentro; ligar(painel, atualizar): liga os botões; aoMudar(aberto).
 */
export function painelFlutuante({ raiz, conteudo, ligar, aoMudar }) {
  let fundo = null;

  // A animação parte do botão de filtro.
  function posicionar() {
    const painel = fundo.querySelector('.painel-filtros');
    const botao = raiz.querySelector('[data-filtros]');
    if (!botao) return;
    const p = painel.getBoundingClientRect();
    const b = botao.getBoundingClientRect();
    painel.style.transformOrigin = `${b.left + b.width / 2 - p.left}px ${b.top + b.height / 2 - p.top}px`;
  }

  function atualizar() {
    if (!fundo) return;
    const corpo = fundo.querySelector('.corpo-filtros');
    const rolagem = corpo.scrollTop;
    corpo.innerHTML = conteudo();
    corpo.scrollTop = rolagem;
    ligar(corpo, atualizar);
  }

  // trocouDeTela: a tela já foi trocada; só some com a janela, sem redesenhar a tela antiga.
  function fechar({ animar = true, trocouDeTela = false } = {}) {
    if (!fundo) return;
    const el = fundo;
    fundo = null;
    window.removeEventListener('hashchange', aoTrocarTela);
    if (soltarPopup) { const s = soltarPopup; soltarPopup = null; s(); }
    el.classList.remove('aberto');
    if (animar && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTimeout(() => el.remove(), 220);
    } else el.remove();
    if (trocouDeTela) return;
    aoMudar(false);
    const botao = raiz.querySelector('[data-filtros]');
    if (botao && animar) botao.focus({ preventScroll: true });
  }
  let soltarPopup = null;
  function aoTrocarTela() { fechar({ animar: false, trocouDeTela: true }); }

  function abrir() {
    if (fundo) return;
    fundo = document.createElement('div');
    fundo.className = 'filtros-fundo';
    fundo.innerHTML = `<section class="painel-filtros" role="dialog" aria-labelledby="tit-filtros">
      <div class="cab-filtros"><h2 id="tit-filtros">Filtros</h2>
        <button type="button" class="btn-fechar-filtros" data-fechar-filtros aria-label="Fechar filtros">${icone.x()}</button></div>
      <div class="corpo-filtros"></div>
    </section>`;
    fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });
    fundo.querySelector('[data-fechar-filtros]').addEventListener('click', () => fechar());
    fundo.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
    window.addEventListener('hashchange', aoTrocarTela);
    document.getElementById('app').appendChild(fundo);
    soltarPopup = registrarPopup(() => fechar());
    aoMudar(true);
    atualizar();
    posicionar();
    void fundo.offsetHeight;
    fundo.classList.add('aberto');
  }

  return { abrir, fechar, atualizar };
}

// ---------- Escolher um mês ----------

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/**
 * Folha para escolher mês e ano: setas trocam o ano e os 12 meses ficam embaixo. Tocar no mês escolhe e fecha.
 * Os meses são números corridos (ver numeroDoMes): valor (marcado) e min (opcional: os de antes ficam apagados).
 * Sem outro limite: dá para escolher qualquer ano, com ou sem OS.
 */
export function escolherMes({ titulo, valor, min = 0, aoEscolher }) {
  let { ano } = mesDoNumero(valor);
  const seta = (d, passo, rotulo) => `<button type="button" class="seletor-seta" data-passo="${passo}" aria-label="${rotulo}"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg></button>`;
  const f = abrirFolha(`<div class="seletor-cab"><h2 id="tit-mes-ano" class="folha-titulo">${esc(titulo)}</h2>
      <button type="button" class="janela-x" data-fechar aria-label="Fechar"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="seletor-ano">${seta('M15 6l-6 6 6 6', -1, 'Ano anterior')}<span aria-live="polite" data-ano></span>${seta('M9 6l6 6-6 6', 1, 'Próximo ano')}</div>
    <div class="seletor-meses" data-meses-ano></div>`, { rotulo: 'tit-mes-ano' });
  const desenhar = () => {
    f.el.querySelector('[data-ano]').textContent = ano;
    f.el.querySelector('[data-passo="-1"]').disabled = ano <= Math.max(1, mesDoNumero(min).ano);
    f.el.querySelector('[data-meses-ano]').innerHTML = MESES.map((nome, i) => {
      const n = numeroDoMes(ano, i + 1);
      return `<button type="button" class="seletor-mes${n === valor ? ' sel' : ''}" aria-pressed="${n === valor}" data-n="${n}"${n < min ? ' disabled' : ''}>${nome}</button>`;
    }).join('');
  };
  desenhar();
  f.el.querySelector('[data-fechar]').addEventListener('click', f.fechar);
  f.el.querySelectorAll('[data-passo]').forEach((b) => b.addEventListener('click', () => { ano += Number(b.dataset.passo); desenhar(); }));
  f.el.querySelector('[data-meses-ano]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-n]');
    if (!b || b.disabled) return;
    f.fechar();
    aoEscolher(Number(b.dataset.n));
  });
}
