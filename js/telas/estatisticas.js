/** Tela 5. Estatísticas do ano: serviços (OS concluídas e não excluídas), pela data de expedição. */
import * as dados from '../dados.js';
import { esc, barraInferior } from '../ui.js';
import { estatisticasServicos, lerData, milComVirgula, formatarReais, foiConcluida } from '../regras.js';

const SIGLAS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
let anoEscolhido = null;
/** Volta ao ano atual (tocar de novo na aba Estatísticas). */
export function zerarEstatisticas() { anoEscolhido = null; }

function barras(valores, rotulo, classe, descricao) {
  const max = Math.max(...valores, 0);
  return `<div class="grafico" role="img" aria-label="${esc(descricao)}">
      ${valores.map((v) => `<div class="coluna">
        <span class="rot-barra">${v ? rotulo(v) : ''}</span>
        <div class="barra-g ${classe}" style="height:${max ? Math.round((v / max) * 100) : 0}px"></div>
      </div>`).join('')}
    </div>
    <div class="siglas">${SIGLAS.map((s) => `<span>${s}</span>`).join('')}</div>`;
}

export function telaEstatisticas({ raiz }) {
  const anoAtual = new Date().getFullYear();
  const anos = new Set([anoAtual]);
  const lista = dados.osParaEstatisticas();
  lista.forEach(({ os }) => {
    const d = lerData(os.DataExpedicao);
    if (d && foiConcluida(os)) anos.add(d.getFullYear());
  });
  const listaAnos = [...anos].sort((a, b) => b - a);
  if (!anoEscolhido || !anos.has(anoEscolhido)) anoEscolhido = anoAtual;

  function desenhar() {
    const ano = anoEscolhido;
    const est = estatisticasServicos(lista, (id) => dados.nomeCliente(id) || 'Cliente removido', ano);
    const ranking = (titulo, itens, vazio) => `<section aria-label="${esc(titulo)}" class="cartao por-tipo">
          <span class="forte">${esc(titulo)}</span>
          ${itens.length ? itens.map(([t, n]) => `<span>${esc(t)} <strong>${n}</strong></span>`).join('') : `<span class="mudo">${vazio}</span>`}
        </section>`;
    const maxCli = est.clientes.length ? est.clientes[0].n : 0;
    const descMeses = 'Gráfico de barras: serviços concluídos por mês em ' + ano + '. '
      + est.porMes.map((v, i) => MESES[i] + ' ' + v).join(', ') + '.';
    const descValor = 'Gráfico de barras: valor dos serviços por mês em ' + ano + ', em reais. '
      + est.valorMes.map((v, i) => MESES[i] + ' ' + formatarReais(v)).join(', ') + '.';
    raiz.innerHTML = `<div class="tela">
      <header class="cab-principal cab-centro">
        <h1>Estatísticas</h1>
        <label for="ano" class="so-leitor">Ano</label>
        <select id="ano" class="seletor-ano">${listaAnos.map((a) => `<option value="${a}"${a === ano ? ' selected' : ''}>${a}</option>`).join('')}</select>
      </header>
      <main class="conteudo conteudo-est">
        <div class="numeros">
          <div class="cartao numero"><span class="n n-grande">${est.total}</span><span class="r">Serviços</span></div>
          <div class="cartao numero"><span class="n n-grande">${est.clientesAtendidos}</span><span class="r">Clientes atendidos</span></div>
          <div class="cartao numero"><span class="n n-grande sem-quebra">${milComVirgula(est.faturado)} mil</span><span class="r">Valor dos serviços (R$)</span></div>
        </div>
        ${est.aReceber ? `<div class="aviso aviso-alerta">A receber neste ano: ${esc(formatarReais(est.aReceber))}</div>` : ''}
        <section aria-label="Serviços por mês" class="cartao painel">
          <h2>Serviços por mês</h2>
          ${barras(est.porMes, (v) => v, 'barra-1', descMeses)}
        </section>
        <section aria-label="Valor dos serviços por mês" class="cartao painel">
          <div class="painel-cab"><h2>Valor dos serviços por mês</h2></div>
          <span class="dica dica-grafico">Em R$ mil. Total das OS do mês, excluindo cortesias, orçamentos e garantias.</span>
          ${barras(est.valorMes, milComVirgula, 'barra-2', descValor)}
        </section>
        <section aria-label="Clientes mais atendidos" class="cartao painel">
          <h2>Clientes mais atendidos</h2>
          ${est.clientes.length ? est.clientes.map((c) => `<div class="ranking">
            <div class="ranking-linha"><span>${esc(c.nome)}</span><span class="forte">${c.n}</span></div>
            <div class="trilho"><div class="trilho-cheio" style="width:${Math.round((c.n / maxCli) * 100)}%"></div></div>
          </div>`).join('') : '<p class="vazio vazio-peq">Nenhum serviço neste ano.</p>'}
        </section>
        ${ranking('Por tipo de OS', est.porTipoOS, 'Nenhum serviço')}
        ${ranking('Por tipo de equipamento', est.equipamentos, 'Nenhum equipamento')}
        ${ranking('Procedimentos mais feitos', est.procedimentos, 'Nenhum procedimento')}
      </main>
      ${barraInferior('estatisticas')}
    </div>`;
    raiz.querySelector('#ano').addEventListener('change', (e) => {
      anoEscolhido = Number(e.target.value);
      desenhar();
    });
  }

  desenhar();
  return { pai: 'estatisticas' };
}
