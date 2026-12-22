/** Tela 24. OS: situação, pagamento, equipamentos, procedimentos, valores, arquivos e ações. */
import * as dados from '../dados.js';
import { executar } from '../acoes.js';
import { tentar, ir } from '../app.js';
import { esc, icone, chip, cabecalho, aviso, pegarAviso, abrirFolha, avisarNaProxima, mostrarErro } from '../ui.js';
import {
  marcaModelo, textoIdentificacao, valorItem, lerData, formatarData, validaAteMesAno, valorProcedimento, textoQuantidade, formatarReais,
  totaisOS, pagamentoOS, tiposDaOS, temCustomizado, numero, semValor, listaSeparada,
  lerGarantia, fimGarantia, textoMeses, dataIso, hojeMeioDia,
} from '../regras.js';
import { redesenharMantendo, tipoENome } from './comum.js';
import { secaoArquivos, ligarArquivos } from './arquivos.js';
import { selosOS, seloPagamento } from './os-lista.js';

const reais = (n) => formatarReais(n || 0);
const marcado = (v) => String(v).toUpperCase() === 'TRUE';

/**
 * Quadro de situação ou de pagamento da OS: ícone, título, linha de baixo e o botão da ação.
 * classe: q-aberta (laranja), q-concluida (azul), q-naopaga (vermelho) ou q-paga (verde).
 */
function quadroStatus({ rotulo, classe, icone: ic, titulo, sub, botao }) {
  return `<section aria-label="${esc(rotulo)}" class="quadro-status ${classe}">
      <div class="pago-linha">
        <span class="pago-icone" aria-hidden="true">${ic}</span>
        <div class="pago-textos"><span class="t">${esc(titulo)}</span>${sub ? `<span class="d">${esc(sub)}</span>` : ''}</div>
      </div>
      ${botao}
    </section>`;
}

/** Campo de data das folhas de concluir e de pagar, com hoje preenchido. */
const campoData = (id, rotulo) => `<div class="grupo"><label for="${id}" class="rot">${rotulo}</label>
      <input id="${id}" class="campo" type="date" value="${dataIso(hojeMeioDia())}" required></div>`;

/** "3 × R$ 50,00", "30 km × R$ 2,00", "2 horas × R$ 80,00". */
export function textoQtdValor(p) {
  const n = numero(p.Quantidade) || 1;
  const qtd = p.Unidade === 'km' || p.Unidade === 'hora' ? textoQuantidade(p) : String(n).replace('.', ',');
  return qtd + ' × ' + reais(numero(p.ValorUnitario));
}

/**
 * "Garantia até 08/03/2027 · Validade de 12 meses" de um procedimento ('' se não tem nenhuma das duas).
 * Sem GarantiaAte (rascunho ainda não salvo), conta da dataBase, se houver.
 */
export function textoGarantiaValidade(p, dataBase = null) {
  const partes = [];
  const g = lerGarantia(p.GarantiaMeses);
  if (g) {
    if (p.GarantiaAte) partes.push('Garantia até ' + p.GarantiaAte);
    else if (dataBase) partes.push('Garantia até ' + formatarData(fimGarantia(dataBase, g)));
    else partes.push('Garantia de ' + textoMeses(g));
  }
  const v = Number(p.ValidadeMeses) || 0;
  if (v) partes.push('Validade de ' + textoMeses(v));
  return partes.join(' · ');
}

/** "Rótulo: texto" numa linha; com mais de uma linha, o texto começa na linha de baixo (igual ao PDF). */
export const rotulado = (rotulo, texto) => rotulo + (String(texto).includes('\n') ? ':\n' : ': ') + texto;

/** Procedimento: nome, quantidade × valor unitário, descrição, garantia e validade; valor à direita (riscado se o equipamento tem valor customizado). */
export function linhaProc(p, riscado = false, depois = '', href = '', dataBase = null) {
  const tag = href ? 'a' : 'div';
  const gv = textoGarantiaValidade(p, dataBase);
  return `<${tag} class="linha-proc${href ? ' linha-proc-link' : ''}"${href ? ` href="${href}"` : ''}>
    <div class="linha-proc-textos"><span class="t">${esc(p.Nome)}</span><span class="d">${esc(textoQtdValor(p))}</span>${p.Descricao ? `<span class="d">${esc(rotulado('Descrição', p.Descricao))}</span>` : ''}${p.Observacoes ? `<span class="d">${esc(rotulado('Observações', p.Observacoes))}</span>` : ''}${gv ? `<span class="d">${esc(gv)}</span>` : ''}</div>
    <span class="sem-quebra${riscado ? ' riscado' : ''}">${reais(valorProcedimento(p))}</span>${depois}
  </${tag}>`;
}

/** Linha final "Total" de uma lista de procedimentos. */
export const linhaTotal = (valor) => `<div class="linha-proc linha-proc-total"><span>Total</span><span class="sem-quebra">${reais(valor)}</span></div>`;

/** Tipo e marca/modelo do equipamento de um item da OS (equipamento que não existe mais: "Equipamento"). */
const partesNome = (e) => (e ? { tipo: e.Tipo, nome: marcaModelo(e) } : { tipo: '', nome: 'Equipamento' });

/** Cartão "Soma dos equipamentos": [{ equipamento, valor }] e o total. */
export function cartaoSomaEquip(lista, total) {
  return `<div class="cartao bloco-item">
    <h3 class="tit-procs tit-soma">Soma dos equipamentos</h3>
    <div class="lista-procs">
      ${lista.map((x) => `<div class="linha-proc"><span class="linha-proc-textos">${tipoENome(partesNome(x.equipamento).tipo, partesNome(x.equipamento).nome, 't')}</span><span class="sem-quebra">${reais(x.valor)}</span></div>`).join('')}
      ${linhaTotal(total)}
    </div>
  </div>`;
}

/** Data do serviço sempre com dia ("01" quando a data só tem mês e ano). */
function dataComDia(s) {
  const t = String(s || '').trim();
  const d = lerData(t);
  if (d) return formatarData(d);
  const m = t.match(/^(\d{1,2})\/(\d{4})$/);
  return m ? '01/' + m[1].padStart(2, '0') + '/' + m[2] : t;
}

/** Pergunta e exclui a OS (vai para a lixeira). depois(): para onde ir em seguida. */
export function confirmarExcluirOS(os, depois) {
  const f = abrirFolha(`<h2 id="tit-exc" class="folha-titulo">Excluir a OS ${esc(os.Numero)}?</h2>
    <p class="folha-texto">A OS vai para a lixeira. Você pode restaurar depois.</p>
    <button type="button" class="btn btn-perigo" data-sim>Excluir OS</button>
    <button type="button" class="btn btn-texto" data-nao>Cancelar</button>`, { rotulo: 'tit-exc' });
  f.el.querySelector('[data-nao]').addEventListener('click', f.fechar);
  f.el.querySelector('[data-sim]').addEventListener('click', async () => {
    f.fechar();
    const ok = await tentar(() => executar('excluirOS', { id: os.ID }));
    if (ok) {
      avisarNaProxima('OS ' + os.Numero + ' excluída.');
      depois();
    }
  });
}

export function telaOS({ id, raiz }) {
  let avisoTexto = pegarAviso();

  function desenhar() {
    const c = dados.osCompleta(id);
    if (!c) {
      raiz.innerHTML = `<div class="tela">${cabecalho('Ordem de serviço')}<main class="conteudo"><p class="vazio">OS não encontrada.</p></main></div>`;
      return;
    }
    const { os, itens, gerais } = c;
    const excluida = !!os.ExcluidoEm;
    const concluida = os.Situacao === 'Concluída';
    const pg = pagamentoOS(os);
    const tot = totaisOS(itens, gerais, os.Desconto);
    const tipos = tiposDaOS(os);
    const editavel = !excluida && !concluida;

    raiz.innerHTML = `<div class="tela">
      ${cabecalho('Ordem de serviço', { voltar: 'Voltar', direita: editavel ? `<a href="#/os/${esc(id)}/editar" class="link-cab">Editar</a>`
        : concluida && !excluida ? `<button type="button" class="btn-lixeira-cab" aria-label="Excluir OS" data-excluir>${icone.lixeira(22)}</button>` : '' })}
      <main class="conteudo">
        <div class="titulo-bloco">
          <a href="#/cliente/${esc(os.ClienteID)}" class="link-cliente">${esc(os.ClienteNome)} ›</a>
          <div class="linha-topo linha-titulo-os"><h1 class="titulo-grande">OS ${esc(os.Numero || '—')}</h1>${excluida ? selosOS(os, true) : pg === 'semcobranca' ? `<span class="selos">${seloPagamento(os, true)}</span>` : ''}</div>
          <span class="sub">Expedição ${esc(os.DataExpedicao || '')}</span>
          ${tipos.length ? `<div class="tipos-detalhe">${tipos.map((t) => `<span class="etiqueta-tipo">${esc(t)}</span>`).join('')}</div>` : ''}
        </div>
        ${aviso(avisoTexto)}
        ${excluida ? '' : concluida
          ? quadroStatus({ rotulo: 'Situação', classe: 'q-concluida', icone: icone.marcado(), titulo: 'Concluída',
            sub: os.ConcluidaEm ? 'Em ' + String(os.ConcluidaEm).slice(0, 10) : '',
            botao: `<button type="button" class="btn btn-desmarcar" data-reabrir>Reabrir OS</button>` })
          : quadroStatus({ rotulo: 'Situação', classe: 'q-aberta', icone: icone.emAndamento(), titulo: os.Situacao || 'Aberta',
            sub: 'Serviço em andamento', botao: `<button type="button" class="btn btn-desmarcar" data-concluir>Concluir OS</button>` })}
        ${excluida || pg === 'semcobranca' ? '' : pg === 'paga'
          ? quadroStatus({ rotulo: 'Pagamento', classe: 'q-paga', icone: icone.marcado(), titulo: 'Paga',
            sub: [listaSeparada(os.FormaPagamento).join(' · '), os.DataPagamento ? 'em ' + os.DataPagamento : ''].filter(Boolean).join(' · '),
            botao: `<button type="button" class="btn btn-desmarcar" data-desmarcar>Desmarcar como paga</button>` })
          : quadroStatus({ rotulo: 'Pagamento', classe: 'q-naopaga', icone: icone.exclamacao(), titulo: 'Não paga',
            sub: 'Falta receber ' + reais(numero(os.Total)), botao: `<button type="button" class="btn btn-desmarcar" data-registrar>Registrar pagamento</button>` })}
        ${itens.length ? `<section aria-labelledby="tit-eq" class="secao-lista">
          <h2 id="tit-eq" class="secao-titulo">Equipamentos <span class="mudo">(${itens.length})</span></h2>
          ${itens.map(({ item, procs, equipamento: e }) => {
            const custom = temCustomizado(item);
            const ate = validaAteMesAno(item);
            const validade = marcado(item.RenovaValidade) && ate ? 'Válido até ' + ate : marcado(item.RenovaValidade) ? '' : 'Sem renovação de validade';
            const ident = e ? textoIdentificacao(e.NumeroSerie) : '';
            const data = dataComDia(item.Data);
            const { tipo, nome } = partesNome(e);
            return `<div class="cartao bloco-item">
              <a href="#/equipamento/${esc(item.EquipamentoID)}" class="link-equip${nome ? '' : ' so-tipo'}">${tipoENome(tipo, nome, 'nome nome-equip')}</a>
              ${ident ? `<span class="ident-equip">${esc(ident)}</span>` : ''}
              ${data ? `<span class="sub-peq">Executado em ${esc(data)}</span>` : ''}
              ${validade ? `<span class="sub-peq ${ate ? 'texto-ok' : ''}">${esc(validade)}</span>` : ''}
              ${item.DefeitoRelatado ? `<span class="sub-peq quebra-linhas">${esc(rotulado('Defeito(s) relatado(s)', item.DefeitoRelatado))}</span>` : ''}
              ${item.Observacao ? `<span class="sub-peq quebra-linhas">${esc(rotulado('Observações', item.Observacao))}</span>` : ''}
              <h3 class="tit-procs">Procedimentos</h3>
              <div class="lista-procs">
                ${procs.map((p) => linhaProc(p, custom)).join('') || '<p class="dica">Nenhum procedimento.</p>'}
                <div class="linha-proc linha-proc-total"><span>Total</span><span class="sem-quebra">${reais(valorItem(item, procs))}</span></div>
              </div>
            </div>`;
          }).join('')}
          ${itens.length > 1 ? cartaoSomaEquip(itens.map(({ item, procs, equipamento: e }) => ({ equipamento: e, valor: valorItem(item, procs) })), tot.equipamentos) : ''}
        </section>` : ''}
        ${gerais.length ? `<section aria-labelledby="tit-ger" class="secao-lista">
          <h2 id="tit-ger" class="secao-titulo">Procedimentos gerais <span class="mudo">(${gerais.length})</span></h2>
          <div class="cartao lista-procs">${gerais.map((p) => linhaProc(p)).join('')}
            <div class="linha-proc linha-proc-total"><span>Total</span><span class="sem-quebra">${reais(tot.gerais)}</span></div>
          </div>
        </section>` : ''}
        ${(itens.length && gerais.length) || tot.desconto ? `<section aria-label="Valores" class="cartao tabela">
          ${itens.length ? `<div class="tab-linha"><span>Equipamentos</span><span>${reais(tot.equipamentos)}</span></div>` : ''}
          ${gerais.length ? `<div class="tab-linha"><span>Procedimentos gerais</span><span>${reais(tot.gerais)}</span></div>` : ''}
          ${tot.desconto ? `<div class="tab-linha"><span>Desconto</span><span>− ${reais(tot.desconto)}</span></div>` : ''}
          <div class="tab-linha tab-total"><span>Total da OS</span><span>${reais(numero(os.Total))}</span></div>
          ${semValor(tipos) ? '<span class="dica">Cortesia, orçamento ou garantia: fora dos valores das estatísticas.</span>' : ''}
        </section>` : ''}
        ${os.QuemAcompanhou || os.Observacoes ? `<section aria-label="Outros dados" class="cartao tabela">
          ${os.QuemAcompanhou ? `<div class="tab-linha"><span>Quem acompanhou</span><span>${esc(os.QuemAcompanhou)}</span></div>` : ''}
          ${os.Observacoes ? `<div class="tab-bloco"><span>Observações</span><span class="quebra-linhas">${esc(os.Observacoes)}</span></div>` : ''}
        </section>` : ''}
        ${secaoArquivos(c)}
      </main>
    </div>`;

    ligarArquivos(raiz, c, () => redesenharMantendo(raiz, desenhar));
    const on = (sel, fn) => { const el = raiz.querySelector(sel); if (el) el.addEventListener('click', fn); };
    on('[data-concluir]', () => confirmarConcluir(c));
    on('[data-reabrir]', () => confirmarReabrir(os));
    on('[data-desmarcar]', () => acao('marcarPagaOS', { id, paga: false }));
    on('[data-registrar]', () => registrarPagamento(os));
    on('[data-excluir]', () => confirmarExcluirOS(os, () => ir('os', { substituir: true })));
  }

  /** Executa a ação e redesenha. */
  async function acao(nome, params) {
    let r;
    const ok = await tentar(async () => { r = await executar(nome, params); });
    if (!ok) return null;
    redesenharMantendo(raiz, desenhar);
    return r;
  }

  function confirmarConcluir({ os }) {
    const f = abrirFolha(`<h2 id="tit-conc" class="folha-titulo">Concluir a OS ${esc(os.Numero)}?</h2>
      ${campoData('data-conc', 'Data da conclusão')}
      <button type="button" class="btn btn-primario" data-sim>Concluir</button>
      <button type="button" class="btn btn-texto" data-nao>Cancelar</button>`, { rotulo: 'tit-conc' });
    f.el.querySelector('[data-nao]').addEventListener('click', f.fechar);
    f.el.querySelector('[data-sim]').addEventListener('click', () => {
      const data = f.el.querySelector('#data-conc').value;
      f.fechar();
      acao('concluirOS', { id, data });
    });
  }

  function confirmarReabrir(os) {
    const f = abrirFolha(`<h2 id="tit-reab" class="folha-titulo">Reabrir a OS ${esc(os.Numero)}?</h2>
      <button type="button" class="btn btn-primario" data-sim>Reabrir OS</button>
      <button type="button" class="btn btn-texto" data-nao>Cancelar</button>`, { rotulo: 'tit-reab' });
    f.el.querySelector('[data-nao]').addEventListener('click', f.fechar);
    f.el.querySelector('[data-sim]').addEventListener('click', () => {
      f.fechar();
      acao('reabrirOS', { id });
    });
  }

  /** Folha com as formas de pagamento (opcionais), a data do pagamento (hoje) e o botão "Registrar". */
  function registrarPagamento(os) {
    const cliente = dados.cliente(os.ClienteID);
    let formas = listaSeparada(os.FormaPagamento);
    if (!formas.length && cliente) formas = listaSeparada(cliente.Pagamento).slice(0, 1);
    const f = abrirFolha(`<h2 id="tit-pag" class="folha-titulo">Registrar pagamento</h2>
      <p class="folha-texto">OS ${esc(os.Numero || '—')} · ${reais(numero(os.Total))}</p>
      <fieldset class="grupo-fs">
        <legend class="rot">Forma de pagamento <span class="opc">(opcional)</span></legend>
        <div class="chips-grade">${dados.formasPagamento().map((x) => chip(x, formas.includes(x), `data-forma="${esc(x)}"`, 'chip chip-alto')).join('')}</div>
      </fieldset>
      ${campoData('data-pag', 'Data do pagamento')}
      <button type="button" class="btn btn-primario" data-sim>Registrar</button>
      <button type="button" class="btn btn-texto" data-nao>Cancelar</button>`, { rotulo: 'tit-pag' });
    f.el.querySelectorAll('[data-forma]').forEach((b) => b.addEventListener('click', () => {
      const v = b.dataset.forma;
      formas = formas.includes(v) ? formas.filter((x) => x !== v) : [...formas, v];
      const sel = formas.includes(v);
      b.classList.toggle('sel', sel);
      b.setAttribute('aria-pressed', String(sel));
    }));
    f.el.querySelector('[data-nao]').addEventListener('click', f.fechar);
    f.el.querySelector('[data-sim]').addEventListener('click', () => {
      const data = f.el.querySelector('#data-pag').value;
      f.fechar();
      const ordem = dados.formasPagamento();
      const forma = ordem.filter((x) => formas.includes(x)).join('; ');
      acao('marcarPagaOS', { id, paga: true, forma, data });
    });
  }

  desenhar();
  return { pai: 'os' };
}
