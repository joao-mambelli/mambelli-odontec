/** Nos testes (Node), o mesmo que js/vendor/firebase.js, vindo do SDK instalado (ver testes/carregador.mjs). */
export { initializeApp } from 'firebase/app';
export {
  initializeAuth, indexedDBLocalPersistence, browserPopupRedirectResolver, GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut,
  onAuthStateChanged, connectAuthEmulator,
} from 'firebase/auth';
export {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator, doc, collection,
  getDoc, getDocFromCache, getDocFromServer, getDocs, getDocsFromCache, getDocsFromServer, query, where, orderBy, limit,
  startAfter, writeBatch, increment, deleteField, onSnapshot, getCountFromServer, FieldPath, documentId, setDoc,
  waitForPendingWrites, disableNetwork, enableNetwork,
} from 'firebase/firestore';
