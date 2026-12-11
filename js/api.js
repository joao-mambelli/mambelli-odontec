/**
 * Conversa com o backend. Todo pedido é um POST em texto puro (evita o preflight de CORS)
 * com { chave, acao, ...parâmetros }; a resposta é { ok, dados } ou { ok: false, erro, codigo }.
 * Enquanto o pedido está em andamento, a camada de carregamento cobre a tela.
 */
import { URL_BACKEND } from './config.js';
import { mostrarCarregando, esconderCarregando } from './ui.js';

const CHAVE_LOCAL = 'chaveAcesso';

export function chaveGuardada() {
  return localStorage.getItem(CHAVE_LOCAL) || '';
}

export function guardarChave(chave) {
  localStorage.setItem(CHAVE_LOCAL, chave);
}

export function esquecerChave() {
  localStorage.removeItem(CHAVE_LOCAL);
}

/** Erro com um código: 'CHAVE' (chave recusada), 'REDE' (sem conexão) ou 'BACKEND'. */
export class ErroApi extends Error {
  constructor(mensagem, codigo) {
    super(mensagem);
    this.codigo = codigo;
  }
}

/**
 * Faz o pedido mostrando a camada de carregamento.
 * espera: { silencioso: true } não mostra o carregando.
 */
export async function pedir(acao, parametros = {}, espera = {}) {
  if (!espera.silencioso) mostrarCarregando();
  try {
    let resposta;
    try {
      resposta = await fetch(URL_BACKEND, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...parametros, chave: chaveGuardada(), acao }),
        redirect: 'follow',
      });
    } catch (e) {
      throw new ErroApi('Sem conexão com a internet. Confira o Wi-Fi ou os dados móveis e tente de novo.', 'REDE');
    }
    let corpo;
    try {
      corpo = await resposta.json();
    } catch (e) {
      throw new ErroApi('O servidor respondeu de um jeito inesperado. Tente de novo em instantes.', 'BACKEND');
    }
    if (!corpo.ok) {
      if (corpo.codigo === 'CHAVE') {
        esquecerChave();
        throw new ErroApi('A chave de acesso não foi aceita. Digite a chave de novo.', 'CHAVE');
      }
      throw new ErroApi(corpo.erro || 'Não foi possível concluir.', 'BACKEND');
    }
    return corpo.dados;
  } finally {
    if (!espera.silencioso) esconderCarregando();
  }
}
