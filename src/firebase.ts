import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';

interface LocalFirebaseAppletConfig {
  projectId?: string;
  appId?: string;
  apiKey?: string;
  authDomain?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  measurementId?: string;
}

// Carga opcional del archivo local (disponible en AI Studio y en desarrollo local).
// Usar import.meta.glob evita errores de compilación en Vercel cuando el JSON está en .gitignore.
const localConfigModules = import.meta.glob<{
  default: LocalFirebaseAppletConfig;
}>('../firebase-applet-config.json', { eager: true });

const localConfig: LocalFirebaseAppletConfig =
  Object.values(localConfigModules)[0]?.default ?? {};

function cleanValue(raw: string | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/^["']+|["']+$/g, '').trim();
}

function resolveConfigValue(
  envValue: string | undefined,
  fallbackValue: string | undefined
): string {
  const cleanedEnv = cleanValue(envValue);
  if (cleanedEnv) return cleanedEnv;
  return cleanValue(fallbackValue);
}

const firebaseConfig: FirebaseOptions = {
  apiKey: resolveConfigValue(
    import.meta.env.VITE_FIREBASE_API_KEY,
    localConfig.apiKey
  ),
  authDomain: resolveConfigValue(
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    localConfig.authDomain
  ),
  projectId: resolveConfigValue(
    import.meta.env.VITE_FIREBASE_PROJECT_ID,
    localConfig.projectId
  ),
  storageBucket: resolveConfigValue(
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    localConfig.storageBucket
  ),
  messagingSenderId: resolveConfigValue(
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    localConfig.messagingSenderId
  ),
  appId: resolveConfigValue(
    import.meta.env.VITE_FIREBASE_APP_ID,
    localConfig.appId
  ),
};

const envProjectId = cleanValue(import.meta.env.VITE_FIREBASE_PROJECT_ID);
const envDatabaseId = cleanValue(import.meta.env.VITE_FIREBASE_DATABASE_ID);
const usingCustomEnvProject =
  Boolean(envProjectId) && envProjectId !== cleanValue(localConfig.projectId);

const rawDatabaseId =
  envDatabaseId ||
  (usingCustomEnvProject ? '' : cleanValue(localConfig.firestoreDatabaseId));

const normalizedDbId = rawDatabaseId.toLowerCase();
const firestoreDatabaseId =
  rawDatabaseId &&
  normalizedDbId !== 'default' &&
  normalizedDbId !== '(default)'
    ? rawDatabaseId
    : '';

export const missingFirebaseVars: string[] = [];
if (!firebaseConfig.apiKey) missingFirebaseVars.push('VITE_FIREBASE_API_KEY');
if (!firebaseConfig.authDomain) {
  missingFirebaseVars.push('VITE_FIREBASE_AUTH_DOMAIN');
}
if (!firebaseConfig.projectId) {
  missingFirebaseVars.push('VITE_FIREBASE_PROJECT_ID');
}
if (!firebaseConfig.appId) missingFirebaseVars.push('VITE_FIREBASE_APP_ID');

let resolvedDb: Firestore | null = null;
let resolvedAuth: Auth | null = null;
let initError: string | null = null;

if (missingFirebaseVars.length === 0) {
  try {
    const app = initializeApp(firebaseConfig);
    resolvedDb = firestoreDatabaseId
      ? getFirestore(app, firestoreDatabaseId)
      : getFirestore(app);
    resolvedAuth = getAuth(app);
  } catch (error) {
    initError =
      error instanceof Error
        ? error.message
        : 'Error al inicializar Firebase.';
    console.error('[XPlay Anywhere Deals] Error inicializando Firebase:', error);
  }
} else {
  initError = `Faltan variables de entorno de Firebase: ${missingFirebaseVars.join(', ')}`;
  console.warn('[XPlay Anywhere Deals]', initError);
}

export const db: Firestore | null = resolvedDb;
export const auth: Auth | null = resolvedAuth;
export const isFirebaseConfigured = Boolean(resolvedDb && resolvedAuth);
export const firebaseInitError: string | null = initError;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
