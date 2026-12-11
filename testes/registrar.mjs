/** Nos testes, troca o pacote do Firebase do navegador (js/vendor/firebase.js) pelo SDK instalado no Node. */
import { register } from 'node:module';

register('./carregador.mjs', import.meta.url);
