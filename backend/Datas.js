/** Datas, valores e pequenos ajudantes usados pela OS e pelos PDFs. */

function geraCertificado(nomeTipo) {
  const tipo = acharTipo(nomeTipo);
  return !!(tipo && tipo.GeraCertificado);
}

/** Troca [OS] (ou o antigo {{OS}}) pelo número. */
function trocarOS(textoCert, os) {
  return String(textoCert || '').replace(/\[OS\]|\{\{OS\}\}/g, String(os)).trim();
}

/** Uma ou mais formas separadas por ';' (ex.: 'Pix; Dinheiro'). Devolve no mesmo formato, sem repetições. */
function lerForma(valor) {
  const formas = [];
  String(valor || '').split(';').map(function (f) { return texto(f, 50); }).filter(Boolean).forEach(function (forma) {
    if (FORMAS_PAGAMENTO.indexOf(forma) < 0) throw new Error('Forma de pagamento desconhecida: ' + forma);
    if (formas.indexOf(forma) < 0) formas.push(forma);
  });
  return formas.join('; ');
}

// ---------- Datas e valores ----------

/** Aceita 'aaaa-mm-dd' (campo de data do celular) ou 'dd/mm/aaaa'. Devolve Date ao meio-dia. */
function lerData(valor) {
  const s = String(valor || '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let ano, mes, dia;
  if (m) { ano = +m[1]; mes = +m[2]; dia = +m[3]; } else {
    m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) throw new Error('Data inválida.');
    dia = +m[1]; mes = +m[2]; ano = +m[3];
  }
  const d = new Date(ano, mes - 1, dia, 12);
  if (d.getMonth() !== mes - 1 || d.getDate() !== dia || ano < 2000 || ano > 2100) {
    throw new Error('Data inválida.');
  }
  return d;
}

/** Último dia do mês (mês da data + meses). Ex.: 15/03/2026 + 12 → 31/03/2027. */
function ultimoDiaDoMes(data, meses) {
  return new Date(data.getFullYear(), data.getMonth() + meses + 1, 0, 12);
}

/** Mesmo dia N meses depois; se o mês não tem esse dia, o último dia do mês. Ex.: 31/01 + 1 → 28/02. */
function somarMeses(data, meses) {
  const ultimo = new Date(data.getFullYear(), data.getMonth() + meses + 1, 0, 12).getDate();
  return new Date(data.getFullYear(), data.getMonth() + meses, Math.min(data.getDate(), ultimo), 12);
}

function formatarData(d) {
  return Utilities.formatDate(d, 'America/Sao_Paulo', 'dd/MM/yyyy');
}

/** 'dd/mm/aaaa' → 'mm/aaaa'. */
function mesAno(ddmmaaaa) {
  return String(ddmmaaaa).slice(3);
}

/** Aceita número ou texto "1.234,56" / "150,00" / "150". Vazio = sem valor. */
function lerValor(valor) {
  if (valor === undefined || valor === null || valor === '') return '';
  let n = valor;
  if (typeof valor !== 'number') {
    const s = String(valor).replace(/[R$\s]/g, '');
    n = Number(s.indexOf(',') >= 0 ? s.replace(/\./g, '').replace(',', '.') : s);
  }
  if (!isFinite(n) || n < 0 || n > 1000000) throw new Error('Valor inválido.');
  return Math.round(n * 100) / 100;
}
