/** Telas 2/2b. Equipamento (com ou sem certificado): status, dados e histórico de OS. */
import * as dados from '../dados.js';
import { esc, icone, cabecalho, aviso, pegarAviso } from '../ui.js';
import { nomeEquipamento, textoIdentificacao, dataServico, textoDias, formatarMesAno, capitalizar, textoFabricacao } from '../regras.js';
import { itemHistorico } from './comum.js';

function naoEncontrado(raiz, texto) {
  raiz.innerHTML = `<div class="tela">${cabecalho('Equipamento')}<main class="conteudo"><p class="vazio">${esc(texto)}</p></main></div>`;
  return { pai: 'clientes' };
}

/**
 * Cartão grande do status, no topo da tela do equipamento. Sem validade, diz só quando foi o último serviço;
 * sem nenhum serviço concluído, null (o cartão não aparece).
 */
function cartaoStatus(e, s, comCert) {
  const nome = comCert ? 'Certificado' : 'Manutenção';
  const ultima = s.ultima ? 'último serviço em ' + dataServico(s.ultima.item, s.ultima.os) + ' (OS ' + s.ultima.os.Numero + ')' : '';
  switch (s.codigo) {
    case 'vencida':
      return { classe: 'status-vencida', icone: icone.alerta('#A3261B'), titulo: nome + (comCert ? ' vencido' : ' vencida'),
        texto: 'Venceu em ' + formatarMesAno(s.fim) + ' · ' + ultima };
    case 'vencendo':
      return { classe: 'status-vencendo', icone: icone.alerta('#9A4A06'), titulo: nome + ' vencendo',
        texto: textoDias(s.dias) + ' (' + formatarMesAno(s.fim) + ') · ' + ultima };
    case 'navalidade':
      return { classe: 'status-ok', icone: icone.ok(), titulo: nome + ' na validade',
        texto: 'Válido até ' + formatarMesAno(s.fim) + ' · ' + ultima };
    case 'semvalidade':
      return { classe: 'status-neutro status-simples', icone: icone.relogio(), titulo: 'Último serviço em ' + dataServico(s.ultima.item, s.ultima.os),
        os: '(OS ' + s.ultima.os.Numero + ')', texto: '' };
    default:
      return null;
  }
}

export function telaEquipamento({ id, raiz }) {
  const e = dados.equipamento(id);
  if (!e) return naoEncontrado(raiz, 'Equipamento não encontrado.');
  const comCert = dados.geraCertificado(e.Tipo);
  const avisoTexto = pegarAviso();

  function desenhar() {
    const s = dados.status(id);
    const st = cartaoStatus(e, s, comCert);
    const cliente = dados.cliente(e.ClienteID);
    const hist = dados.servicos(id);
    const excluido = !!e.ExcluidoEm;
    raiz.innerHTML = `<div class="tela">
      ${cabecalho('Equipamento', { direita: excluido ? '' : `<a href="#/equipamento/${esc(id)}/editar" class="link-cab">Editar</a>` })}
      <main class="conteudo">
        <div class="titulo-bloco">
          <a href="#/cliente/${esc(e.ClienteID)}" class="link-cliente">${esc(cliente ? cliente.Nome : 'Cliente')} ›</a>
          <h1 class="titulo-grande">${esc(nomeEquipamento(e))}</h1>
        </div>
        ${aviso(avisoTexto)}
        ${st ? `<div class="cartao-status ${st.classe}">
          ${st.icone}
          <div class="cartao-status-textos"><span class="t">${esc(st.titulo)}${st.os ? ` <span class="sem-quebra">${esc(st.os)}</span>` : ''}</span>${st.texto ? `<span class="d">${esc(st.texto)}</span>` : ''}</div>
        </div>` : ''}
        ${excluido ? '' : `<a href="#/os/nova?cliente=${esc(e.ClienteID)}&equip=${esc(id)}" class="btn btn-primario btn-icone">${icone.mais(20)}<span>Nova OS com este equipamento</span></a>`}
        <section aria-label="Dados do equipamento" class="cartao tabela">
          <div class="tab-linha"><span>Tipo</span><span>${esc(e.Tipo)}</span></div>
          <div class="tab-linha"><span>Marca / modelo</span><span>${esc([capitalizar(e.Marca), e.Modelo].filter(Boolean).join(' · ') || '—')}</span></div>
          <div class="tab-linha"><span>${textoIdentificacao(e.NumeroSerie).startsWith('patrimônio') ? 'Patrimônio' : 'Nº de série'}</span><span>${esc(textoIdentificacao(e.NumeroSerie).replace(/^(n\/s|patrimônio) /, '') || '—')}</span></div>
          <div class="tab-linha"><span>Tensão</span><span>${esc(e.Tensao || '—')}</span></div>
          <div class="tab-linha"><span>Fabricação</span><span>${esc(textoFabricacao(e) || '—')}</span></div>
          ${e.Observacoes ? `<div class="tab-bloco"><span>Observações</span><span class="quebra-linhas">${esc(e.Observacoes)}</span></div>` : ''}
        </section>
        <section aria-label="Histórico de manutenções" class="secao-lista">
          <div class="secao-cab">
            <h2>Histórico de OS</h2>
          </div>
          ${hist.length ? hist.map(itemHistorico).join('') : '<p class="vazio vazio-peq">Este equipamento ainda não entrou em nenhuma OS.</p>'}
        </section>
      </main>
    </div>`;

  }

  desenhar();
  return { pai: 'cliente/' + e.ClienteID };
}

