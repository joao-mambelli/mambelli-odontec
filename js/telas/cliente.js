/** Telas 7. Cliente e 12. Equipamentos excluídos do cliente. */
import * as dados from '../dados.js';
import { executar } from '../acoes.js';
import { tentar } from '../app.js';
import { esc, icone, cabecalho, aviso, pegarAviso } from '../ui.js';
import { telefoneInternacional, lerData, marcaModelo, textoIdentificacao, listaSeparada } from '../regras.js';
import { cartaoEquipamento, tipoENome, redesenharMantendo } from './comum.js';
import { cartaoOS } from './os-lista.js';

function naoEncontrado(raiz) {
  raiz.innerHTML = `<div class="tela">${cabecalho('Cliente')}<main class="conteudo"><p class="vazio">Cliente não encontrado.</p></main></div>`;
  return { pai: 'clientes' };
}

function textoCnpj(cnpj) {
  const t = String(cnpj || '').trim();
  if (!t) return '';
  return /^cnpj/i.test(t) ? t : 'CNPJ ' + t;
}

function blocoContato(c) {
  const linhas = [];
  if (c.WhatsApp) {
    linhas.push(`<a href="https://wa.me/${telefoneInternacional(c.WhatsApp)}" target="_blank" rel="noopener" class="contato" aria-label="Abrir conversa no WhatsApp: ${esc(c.WhatsApp)}">
      ${icone.whatsapp()}
      <div class="contato-textos"><span class="rot-maiusc">WhatsApp</span><span class="valor">${esc(c.WhatsApp)}</span></div>
      <span class="contato-acao acao-whats">Conversar ${icone.setaPequena()}</span>
    </a>`);
  }
  if (c.Telefone) {
    linhas.push(`<a href="tel:+${telefoneInternacional(c.Telefone)}" class="contato" aria-label="Ligar para ${esc(c.Telefone)}">
      ${icone.telefone()}
      <div class="contato-textos"><span class="rot-maiusc">Telefone</span><span class="valor">${esc(c.Telefone)}</span></div>
      <span class="contato-acao">Ligar ${icone.setaPequena()}</span>
    </a>`);
  }
  const rua = [c.Rua, c.Numero, c.Complemento].filter(Boolean).join(', ');
  const linha1 = [rua, c.Bairro].filter(Boolean).join(' – ');
  const cidade = [c.Cidade, c.UF].filter(Boolean).join(' – ');
  const linha2 = [cidade, c.CEP].filter(Boolean).join(' · ');
  if (linha1 || linha2) {
    const consulta = [[c.Rua, c.Numero].filter(Boolean).join(', '), c.Bairro, [c.Cidade, c.UF].filter(Boolean).join(' - '), c.CEP].filter(Boolean).join(', ');
    linhas.push(`<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consulta)}" target="_blank" rel="noopener" class="contato" aria-label="Abrir endereço no Maps">
      ${icone.mapa()}
      <div class="contato-textos endereco">${linha1 ? `<span>${esc(linha1)}</span>` : ''}${linha2 ? `<span class="mudo">${esc(linha2)}</span>` : ''}</div>
      <span class="contato-acao">Maps ${icone.externo()}</span>
    </a>`);
  }
  const formas = listaSeparada(c.Pagamento);
  if (formas.length) {
    linhas.push(`<div class="contato">
      ${icone.cartao()}
      <div class="pagamentos" aria-label="Formas de pagamento, em ordem de preferência">
        ${formas.map((f, i) => `<span class="pag"><span class="pag-n">${i + 1}</span>${esc(f)}</span>`).join('')}
      </div>
    </div>`);
  }
  return linhas.length ? `<div class="cartao contatos">${linhas.join('')}</div>` : '';
}

const OS_VISIVEIS = 5;

export function telaCliente({ id, raiz }) {
  const c = dados.cliente(id);
  if (!c) return naoEncontrado(raiz);
  const avisoTexto = pegarAviso();
  const equips = dados.ordenarPorStatus(dados.equipamentosDoCliente(id));
  const ordens = dados.osDoCliente(id).sort((a, b) => (parseInt(b.Numero, 10) || 0) - (parseInt(a.Numero, 10) || 0));
  const anos = ordens.map((o) => lerData(o.DataExpedicao)).filter(Boolean).map((d) => d.getFullYear());
  const desde = anos.length ? Math.min(...anos) : (lerData(c.CriadoEm) || new Date()).getFullYear();
  const excluido = !!c.ExcluidoEm;

  raiz.innerHTML = `<div class="tela">
    ${cabecalho('Cliente', { voltar: 'Voltar para clientes', direita: excluido ? '' : `<a href="#/cliente/${esc(id)}/editar" class="link-cab">Editar</a>` })}
    <main class="conteudo">
      <div class="titulo-bloco">
        <h1 class="titulo-grande">${esc(c.Nome)}</h1>
        ${c.CNPJ ? `<span class="sub">${esc(textoCnpj(c.CNPJ))}</span>` : ''}
      </div>
      ${excluido ? '' : `<a href="#/os/nova?cliente=${esc(id)}" class="btn btn-primario btn-icone">${icone.mais(20)}<span>Nova OS</span></a>`}
      ${aviso(avisoTexto)}
      ${blocoContato(c)}
      ${c.Observacoes ? `<div class="cartao bloco-texto"><span class="rot-peq">Observações</span><span class="quebra-linhas">${esc(c.Observacoes)}</span></div>` : ''}
      <div class="numeros">
        <div class="cartao numero"><span class="n">${equips.length}</span><span class="r">Equipamentos</span></div>
        <div class="cartao numero"><span class="n">${ordens.length}</span><span class="r">Ordens de serviço</span></div>
        <div class="cartao numero"><span class="n">${desde}</span><span class="r">Cliente desde</span></div>
      </div>
      <section aria-label="Equipamentos do cliente" class="secao-lista">
        <div class="secao-cab">
          <h2>Equipamentos <span class="contagem">(${equips.length})</span></h2>
          <div class="cab-botoes">
            <a href="#/cliente/${esc(id)}/excluidos" class="btn-lixeira" aria-label="Equipamentos excluídos deste cliente">${icone.lixeira()}</a>
            ${excluido ? '' : `<a href="#/cliente/${esc(id)}/novo-equipamento" class="btn-peq">${icone.mais(16)}Adicionar</a>`}
          </div>
        </div>
        ${equips.length ? equips.map(({ e, s }) => cartaoEquipamento(e, s)).join('') : '<p class="vazio vazio-peq">Nenhum equipamento cadastrado.</p>'}
      </section>
      <section aria-label="Ordens de serviço do cliente" class="secao-lista">
        <div class="secao-cab"><h2>Ordens de serviço <span class="contagem">(${ordens.length})</span></h2></div>
        ${ordens.length ? ordens.slice(0, OS_VISIVEIS).map((o) => cartaoOS(o, { comCliente: false })).join('') : '<p class="vazio vazio-peq">Nenhuma OS registrada.</p>'}
        ${ordens.length > OS_VISIVEIS ? `<div class="mais-os" hidden>${ordens.slice(OS_VISIVEIS).map((o) => cartaoOS(o, { comCliente: false })).join('')}</div>
        <button type="button" class="btn btn-texto btn-mostrar" data-mostrar-os>Mostrar todas</button>` : ''}
      </section>
    </main>
  </div>`;
  const mostrar = raiz.querySelector('[data-mostrar-os]');
  if (mostrar) {
    mostrar.addEventListener('click', () => {
      raiz.querySelector('.mais-os').hidden = false;
      mostrar.remove();
    });
  }
  return { pai: 'clientes' };
}

export function telaEquipamentosExcluidos({ id, raiz }) {
  const c = dados.cliente(id);
  if (!c) return naoEncontrado(raiz);
  let avisoTexto = '';

  function desenhar() {
    const itens = dados.equipamentosDoCliente(id, { excluidos: true });
    raiz.innerHTML = `<div class="tela">
      ${cabecalho('Equipamentos excluídos', { voltar: 'Voltar para o cliente' })}
      ${aviso(avisoTexto)}
      <main class="lista">
        <div class="titulo-bloco"><span class="cliente-destaque">${esc(c.Nome)}</span></div>
        ${itens.length ? itens.map((e) => {
          const n = dados.servicos(e.ID).length;
          const detalhe = [textoIdentificacao(e.NumeroSerie), n + (n === 1 ? ' OS' : ' OS') + ' no histórico'].filter(Boolean).join(' · ');
          return `<div class="cartao item-lixeira">
            <div class="item-lixeira-textos">
              ${tipoENome(e.Tipo, marcaModelo(e), 't')}
              <span class="d">${esc(detalhe)}</span>
              <span class="e">Excluído em ${esc(String(e.ExcluidoEm).slice(0, 10))}</span>
              ${e.ExcluidoComCliente ? '<span class="e">Excluído junto com o cliente</span>' : ''}
            </div>
            <button type="button" class="btn-restaurar" data-restaurar="${esc(e.ID)}">Restaurar</button>
          </div>`;
        }).join('') : '<p class="vazio">Nenhum equipamento excluído deste cliente.</p>'}
      </main>
    </div>`;
    raiz.querySelectorAll('[data-restaurar]').forEach((b) => b.addEventListener('click', async () => {
      const ok = await tentar(() => executar('restaurarEquipamento', { id: b.dataset.restaurar }));
      if (ok) {
        avisoTexto = 'Equipamento restaurado.';
        redesenharMantendo(raiz, desenhar);
      }
    }));
  }

  desenhar();
  return { pai: 'cliente/' + id };
}
