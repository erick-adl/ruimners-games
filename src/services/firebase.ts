import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyCy4scSvoAvkHE2cLV1WuKnCaS2eEQ5DOA',
  authDomain: 'ruimners-games.firebaseapp.com',
  projectId: 'ruimners-games',
  storageBucket: 'ruimners-games.firebasestorage.app',
  messagingSenderId: '332403743944',
  appId: '1:332403743944:web:88acaba86425ade01459fd',
  measurementId: 'G-157E3V54TX',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const db = getFirestore(firebaseApp);

/**
 * Inicializa o Firebase Analytics somente em navegadores suportados
 * (evita falhas em ambientes sem DOM ou com bloqueadores de analytics).
 */
export const analyticsPromise: Promise<Analytics | null> =
  typeof window !== 'undefined'
    ? isSupported()
        .then((supported) => (supported ? getAnalytics(firebaseApp) : null))
        .catch(() => null)
    : Promise.resolve(null);
