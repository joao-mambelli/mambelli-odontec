/**
 * Configuração do app da Web no Firebase (projeto mambelli-odontec). Não é segredo: quem lê e grava é decidido
 * pelas regras do Firestore (firestore.rules), que só aceitam as contas autorizadas.
 * Aberto em localhost, o app usa os emuladores (Firestore e Authentication) em vez do projeto de verdade;
 * para testar com o projeto de verdade no computador, abra com ?producao no endereço.
 */
export const FIREBASE = {
  apiKey: 'AIzaSyC03rGz9R1k7XJ2jfzZikxSbe0N1okMqsw',
  authDomain: 'mambelli-odontec.firebaseapp.com',
  projectId: 'mambelli-odontec',
  storageBucket: 'mambelli-odontec.firebasestorage.app',
  messagingSenderId: '783184938079',
  appId: '1:783184938079:web:e48031b9d72d265d4d07ea',
};

const local = ['localhost', '127.0.0.1'].includes(location.hostname);
export const USAR_EMULADORES = local && !new URLSearchParams(location.search).has('producao');
