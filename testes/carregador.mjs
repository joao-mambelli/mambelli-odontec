/** Gancho de resolução de módulos: js/vendor/firebase.js → testes/firebase-node.mjs (ver registrar.mjs). */
export async function resolve(especificador, contexto, proximo) {
  const r = await proximo(especificador, contexto);
  if (r.url.endsWith('/js/vendor/firebase.js')) return { ...r, url: new URL('./firebase-node.mjs', import.meta.url).href };
  return r;
}
