/**
 * Entrada do pacote do Firebase usado pelo app (js/vendor/firebase.js). O app não tem etapa de construção:
 * este arquivo só é empacotado quando a versão do SDK muda (npm run vendor).
 */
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
