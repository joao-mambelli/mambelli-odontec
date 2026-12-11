/**
 * Firebase no navegador: o app, o login com o Google e o Firestore com a cópia no aparelho (funciona sem internet).
 */
import {
  initializeApp, initializeAuth, indexedDBLocalPersistence, browserPopupRedirectResolver, GoogleAuthProvider,
  signInWithPopup, signInWithCredential, signOut, onAuthStateChanged, connectAuthEmulator, initializeFirestore, persistentLocalCache,
  persistentMultipleTabManager, connectFirestoreEmulator,
} from './vendor/firebase.js';
import { FIREBASE, USAR_EMULADORES } from './config.js';

const app = initializeApp(USAR_EMULADORES ? { ...FIREBASE, projectId: 'demo-mambelli' } : FIREBASE);

export const auth = initializeAuth(app, {
  persistence: indexedDBLocalPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
});

export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (USAR_EMULADORES) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  // Só nos emuladores: login sem a janela do Google (o emulador aceita um token sem assinatura).
  window.entrarNoEmulador = (sub, email) => signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub, email, email_verified: true })));
}

/** Login com a conta Google (janela do Google). trocar: pede para escolher a conta, mesmo já tendo uma. */
export function entrar({ trocar = false } = {}) {
  const provedor = new GoogleAuthProvider();
  if (trocar) provedor.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, provedor);
}

export const sair = () => signOut(auth);

/** f(usuario): chamado com o usuário logado, ou null, sempre que isso mudar. */
export const aoMudarUsuario = (f) => onAuthStateChanged(auth, f);
