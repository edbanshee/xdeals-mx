import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ITEM_TITLE_MAX,
  LIST_ACCENTS,
  LIST_DESC_MAX,
  LIST_NAME_MAX,
  LIST_NAME_MIN,
  PRODUCT_ID_MAX,
  VALID_ID_REGEX,
  type ListAccent,
  type ListSystemKind,
  type UserList,
  type UserListItem,
} from '../types/lists';

function requireDb(): Firestore {
  if (!db) {
    throw new Error('Firebase Firestore no está configurado en este entorno.');
  }
  return db;
}

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function sanitizeProductId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, PRODUCT_ID_MAX);
  return cleaned || 'unknown_product';
}

function sanitizeText(raw: string, maxLen: number): string {
  return raw.trim().slice(0, maxLen);
}

function sanitizeAccent(raw?: string): ListAccent {
  if (raw && (LIST_ACCENTS as string[]).includes(raw)) {
    return raw as ListAccent;
  }
  return 'blue';
}

function sanitizeSystemKind(raw?: string): ListSystemKind {
  if (raw === 'owned' || raw === 'wishlist' || raw === 'custom') {
    return raw;
  }
  return 'custom';
}

function generateListId(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let suffix = '';
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i++) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < 12; i++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `lst_${suffix}`;
}

export function makeListItemId(listId: string, productId: string): string {
  return `${listId}__${sanitizeProductId(productId)}`;
}

export async function ensureUserProfileAndDefaultLists(
  user: User
): Promise<void> {
  const firestore = requireDb();
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(firestore, 'users', uid);

  const displayName = sanitizeText(user.displayName ?? '', 100);
  const email = sanitizeText(user.email ?? 'usuario@google.com', 254);
  const photoURL = sanitizeText(user.photoURL ?? '', 500);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!existingSnap.exists()) {
    const batch = writeBatch(firestore);
    const now = serverTimestamp();

    batch.set(userRef, {
      uid,
      displayName,
      email,
      photoURL,
      defaultListsSeeded: true,
      createdAt: now,
      updatedAt: now,
    });

    const ownedRef = doc(firestore, 'users', uid, 'lists', 'owned');
    batch.set(ownedRef, {
      id: 'owned',
      ownerId: uid,
      name: 'Ya lo tengo',
      description: 'Juegos que ya están en tu biblioteca Xbox o PC.',
      systemKind: 'owned',
      accent: 'green',
      createdAt: now,
      updatedAt: now,
    });

    const wishlistRef = doc(firestore, 'users', uid, 'lists', 'wishlist');
    batch.set(wishlistRef, {
      id: 'wishlist',
      ownerId: uid,
      name: 'Deseados',
      description: 'Títulos que estás siguiendo para comprar en oferta.',
      systemKind: 'wishlist',
      accent: 'blue',
      createdAt: now,
      updatedAt: now,
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
    return;
  }

  const data = existingSnap.data();
  const alreadySeeded = data?.defaultListsSeeded === true;

  if (!alreadySeeded) {
    const batch = writeBatch(firestore);
    const now = serverTimestamp();

    batch.update(userRef, {
      displayName,
      email,
      photoURL,
      defaultListsSeeded: true,
      updatedAt: now,
    });

    const ownedRef = doc(firestore, 'users', uid, 'lists', 'owned');
    batch.set(ownedRef, {
      id: 'owned',
      ownerId: uid,
      name: 'Ya lo tengo',
      description: 'Juegos que ya están en tu biblioteca Xbox o PC.',
      systemKind: 'owned',
      accent: 'green',
      createdAt: now,
      updatedAt: now,
    });

    const wishlistRef = doc(firestore, 'users', uid, 'lists', 'wishlist');
    batch.set(wishlistRef, {
      id: 'wishlist',
      ownerId: uid,
      name: 'Deseados',
      description: 'Títulos que estás siguiendo para comprar en oferta.',
      systemKind: 'wishlist',
      accent: 'blue',
      createdAt: now,
      updatedAt: now,
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
    return;
  }

  if (
    data?.displayName !== displayName ||
    data?.email !== email ||
    data?.photoURL !== photoURL
  ) {
    try {
      await updateDoc(userRef, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  }
}

function sortLists(lists: UserList[]): UserList[] {
  const rank = (kind: ListSystemKind) => {
    if (kind === 'owned') return 0;
    if (kind === 'wishlist') return 1;
    return 2;
  };

  return [...lists].sort((a, b) => {
    const rankDiff = rank(a.systemKind) - rank(b.systemKind);
    if (rankDiff !== 0) return rankDiff;
    if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
    return a.name.localeCompare(b.name, 'es-MX');
  });
}

export function subscribeUserLists(
  uid: string,
  onData: (lists: UserList[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const firestore = requireDb();
  const path = `users/${uid}/lists`;
  const q = query(
    collection(firestore, 'users', uid, 'lists'),
    where('ownerId', '==', uid)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const lists: UserList[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: typeof d.id === 'string' ? d.id : docSnap.id,
          ownerId: typeof d.ownerId === 'string' ? d.ownerId : uid,
          name: typeof d.name === 'string' ? d.name : 'Sin nombre',
          description: typeof d.description === 'string' ? d.description : '',
          systemKind: sanitizeSystemKind(d.systemKind),
          accent: sanitizeAccent(d.accent),
          createdAtMs: toMillis(d.createdAt),
          updatedAtMs: toMillis(d.updatedAt),
        };
      });
      onData(sortLists(lists));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeUserListItems(
  uid: string,
  onData: (items: UserListItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const firestore = requireDb();
  const path = `users/${uid}/listItems`;
  const q = query(
    collection(firestore, 'users', uid, 'listItems'),
    where('ownerId', '==', uid)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: UserListItem[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: typeof d.ownerId === 'string' ? d.ownerId : uid,
          listId: typeof d.listId === 'string' ? d.listId : '',
          productId: typeof d.productId === 'string' ? d.productId : '',
          title: typeof d.title === 'string' ? d.title : '',
          addedAtMs: toMillis(d.addedAt),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export interface CreateListPayload {
  name: string;
  description?: string;
  accent?: ListAccent;
  systemKind?: ListSystemKind;
}

export async function createUserList(
  uid: string,
  payload: CreateListPayload,
  initialGame?: { productId: string; title: string }
): Promise<string> {
  const name = sanitizeText(payload.name, LIST_NAME_MAX);
  if (name.length < LIST_NAME_MIN) {
    throw new Error('Escribe un nombre para la lista.');
  }

  const description = sanitizeText(payload.description ?? '', LIST_DESC_MAX);
  const accent = sanitizeAccent(payload.accent);
  const systemKind = sanitizeSystemKind(payload.systemKind);
  const listId = generateListId();

  const firestore = requireDb();
  const listPath = `users/${uid}/lists/${listId}`;
  const listRef = doc(firestore, 'users', uid, 'lists', listId);
  const now = serverTimestamp();

  if (initialGame) {
    const productId = sanitizeProductId(initialGame.productId);
    const title = sanitizeText(initialGame.title, ITEM_TITLE_MAX) || 'Juego Xbox';
    const itemId = makeListItemId(listId, productId);
    const itemRef = doc(firestore, 'users', uid, 'listItems', itemId);

    const batch = writeBatch(firestore);
    batch.set(listRef, {
      id: listId,
      ownerId: uid,
      name,
      description,
      systemKind,
      accent,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(itemRef, {
      ownerId: uid,
      listId,
      productId,
      title,
      addedAt: now,
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, listPath);
    }
    return listId;
  }

  try {
    await setDoc(listRef, {
      id: listId,
      ownerId: uid,
      name,
      description,
      systemKind,
      accent,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, listPath);
  }

  return listId;
}

export interface UpdateListPayload {
  name: string;
  description: string;
  accent: ListAccent;
  systemKind: ListSystemKind;
}

export async function updateUserList(
  uid: string,
  listId: string,
  payload: UpdateListPayload
): Promise<void> {
  if (!VALID_ID_REGEX.test(listId)) {
    throw new Error('Identificador de lista no válido.');
  }
  const name = sanitizeText(payload.name, LIST_NAME_MAX);
  if (name.length < LIST_NAME_MIN) {
    throw new Error('El nombre de la lista no puede quedar vacío.');
  }

  const description = sanitizeText(payload.description, LIST_DESC_MAX);
  const accent = sanitizeAccent(payload.accent);
  const systemKind = sanitizeSystemKind(payload.systemKind);

  const firestore = requireDb();
  const listPath = `users/${uid}/lists/${listId}`;
  const listRef = doc(firestore, 'users', uid, 'lists', listId);

  try {
    await updateDoc(listRef, {
      name,
      description,
      accent,
      systemKind,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, listPath);
  }
}

export async function deleteUserList(
  uid: string,
  listId: string,
  itemDocIds: string[]
): Promise<void> {
  if (!VALID_ID_REGEX.test(listId)) {
    throw new Error('Identificador de lista no válido.');
  }

  const firestore = requireDb();
  const listPath = `users/${uid}/lists/${listId}`;
  const CHUNK_SIZE = 400;

  try {
    for (let i = 0; i < itemDocIds.length; i += CHUNK_SIZE) {
      const chunk = itemDocIds.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(firestore);
      for (const itemId of chunk) {
        batch.delete(doc(firestore, 'users', uid, 'listItems', itemId));
      }
      await batch.commit();
    }

    await deleteDoc(doc(firestore, 'users', uid, 'lists', listId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, listPath);
  }
}

export async function setGameListMembership(
  uid: string,
  listId: string,
  game: { productId: string; title: string },
  shouldBeMember: boolean
): Promise<void> {
  if (!VALID_ID_REGEX.test(listId)) {
    throw new Error('Identificador de lista no válido.');
  }

  const firestore = requireDb();
  const productId = sanitizeProductId(game.productId);
  const itemId = makeListItemId(listId, productId);
  const itemPath = `users/${uid}/listItems/${itemId}`;
  const itemRef = doc(firestore, 'users', uid, 'listItems', itemId);

  if (!shouldBeMember) {
    try {
      await deleteDoc(itemRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, itemPath);
    }
    return;
  }

  const title = sanitizeText(game.title, ITEM_TITLE_MAX) || 'Juego Xbox';

  try {
    await setDoc(itemRef, {
      ownerId: uid,
      listId,
      productId,
      title,
      addedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, itemPath);
  }
}
