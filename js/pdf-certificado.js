/**
 * Preenchedor genérico de certificados com o pdfmake.
 *
 * Este arquivo NÃO contém o modelo: a arte (imagem de fundo), as posições dos campos e as fontes
 * ficam no Firestore (imagens/{hash}, apontado por modelos/{Autoclave|Generico}), que só as contas
 * autorizadas leem. Assim o repositório público não guarda a arte nem dados.
 *
 * Formato do modelo (medidas em pontos, a partir do canto de cima à esquerda):
 * {
 *   "pagina": { "largura": 842, "altura": 596 },
 *   "fonte": "Helvetica",
 *   "fundo": { "x": 0, "y": 0, "largura": 842, "altura": 596 },   (onde vai a imagem de fundo; sem = página toda)
 *   "arte": { "svg": "<svg ...>", "x": 0, "y": 0, "largura": 842, "altura": 596 },   (desenho vetorial, por cima do fundo)
 *   "campos": [
 *     { "texto": "{{Clinica}}", "x": 0, "y": 0, "largura": 600, "tamanho": 23, "negrito": true,
 *       "alinhamento": "center" | "left" | "right" | "justify", "recuo": 0, "entrelinha": 1 }
 *   ],
 *   "assinatura": { "x": 0, "y": 0, "largura": 0, "altura": 0 }
 * }
 * "{{Nome}}" nos textos é trocado pelo valor de mesmo nome; "recuo" é o recuo da primeira linha;
 * "entrelinha" multiplica a altura da linha da fonte.
 */

/** Troca {{Campo}} pelos valores (campo sem valor fica vazio). */
export function preencher(texto, valores) {
  return String(texto || '').replace(/\{\{(\w+)\}\}/g, (_, nome) => String(valores[nome] ?? ''));
}

/** Uma caixa de texto em posição fixa (tabela de 1 célula, para ter largura e alinhamento). */
function caixa(campo, texto, fonte) {
  return {
    absolutePosition: { x: campo.x, y: campo.y },
    table: { widths: [campo.largura], body: [[{
      text: texto,
      font: fonte,
      fontSize: campo.tamanho,
      bold: !!campo.negrito,
      alignment: campo.alinhamento || 'left',
      leadingIndent: campo.recuo || 0,
      lineHeight: campo.entrelinha || 1,
      color: campo.cor || '#000000',
    }]] },
    layout: {
      hLineWidth: () => 0, vLineWidth: () => 0,
      paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0,
    },
  };
}

/**
 * Definição do documento do pdfmake.
 * fundo e assinatura: data URL da imagem ('' = sem). valores: { Clinica, Texto, ... }.
 */
export function definicaoCertificado(modelo, { valores, fundo, assinatura, titulo }) {
  const { largura, altura } = modelo.pagina;
  const conteudo = [];
  if (fundo) {
    const f = modelo.fundo || { x: 0, y: 0, largura, altura };
    conteudo.push({ image: fundo, width: f.largura, height: f.altura, absolutePosition: { x: f.x, y: f.y } });
  }
  if (modelo.arte && modelo.arte.svg) {
    const a = modelo.arte;
    conteudo.push({ svg: a.svg, width: a.largura, height: a.altura, absolutePosition: { x: a.x, y: a.y } });
  }
  for (const campo of modelo.campos || []) {
    const texto = preencher(campo.texto, valores);
    if (texto.trim()) conteudo.push(caixa(campo, texto, modelo.fonte));
  }
  if (assinatura && modelo.assinatura) {
    const a = modelo.assinatura;
    conteudo.push({ image: assinatura, fit: [a.largura, a.altura], absolutePosition: { x: a.x, y: a.y } });
  }
  return {
    pageSize: { width: largura, height: altura },
    pageMargins: [0, 0, 0, 0],
    info: { title: titulo || 'Certificado' },
    defaultStyle: { font: modelo.fonte },
    content: conteudo.length ? conteudo : [{ text: '' }],
  };
}
