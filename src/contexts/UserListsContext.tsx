import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  firebaseInitError,
  googleProvider,
  isFirebaseConfigured,
} from '../firebase';
import {
  createUserList,
  deleteUserList,
  ensureUserProfileAndDefaultLists,
  sanitizeProductId,
  setGameListMembership,
  subscribeUserListItems,
  subscribeUserLists,
  updateUserList,
  type CreateListPayload,
  type UpdateListPayload,
} from '../services/listsService';
import type { UserList, UserListItem } from '../types/lists';

interface UserListsContextValue {
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  listsLoading: boolean;
  listsError: string | null;
  lists: UserList[];
  items: UserListItem[];
  productToListIds: Map<string, Set<string>>;
  listIdToProductIds: Map<string, Set<string>>;
  ownedProductIds: Set<string>;
  ownedListIds: Set<string>;
  pendingKeys: Set<string>;
  toastMessage: string | null;
  showToast: (message: string) => void;
  dismissToast: () => void;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  createList: (
    payload: CreateListPayload,
    initialGame?: { productId: string; title: string }
  ) => Promise<string | null>;
  editList: (listId: string, payload: UpdateListPayload) => Promise<boolean>;
  removeList: (listId: string) => Promise<boolean>;
  toggleGameInList: (
    listId: string,
    game: { productId: string; title: string }
  ) => Promise<void>;
}

const UserListsContext = createContext<UserListsContextValue | null>(null);

export function UserListsProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [lists, setLists] = useState<UserList[]>([]);
  const [items, setItems] = useState<UserListItem[]>([]);
  const [listsLoading, setListsLoading] = useState(false);
  const [listsError, setListsError] = useState<string | null>(null);
  const [pendingKeys, setPendingKeys] = useState<Set<string>>(() => new Set());
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastMessage(null);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!auth || !isFirebaseConfigured) {
      setAuthReady(true);
      setUser(null);
      setLists([]);
      setItems([]);
      setListsLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setLists([]);
        setItems([]);
        setListsLoading(false);
        setListsError(null);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;

    let cancelled = false;
    let unsubLists: (() => void) | null = null;
    let unsubItems: (() => void) | null = null;

    setListsLoading(true);
    setListsError(null);

    const bootstrap = async () => {
      try {
        await ensureUserProfileAndDefaultLists(user);
      } catch (err) {
        if (cancelled) return;
        console.error('[XPlay Anywhere Deals] Error inicializando perfil:', err);
        setListsError(
          'No se pudo inicializar tu cuenta en la nube. Intenta recargar la página.'
        );
        setListsLoading(false);
        return;
      }

      if (cancelled) return;

      let loadedLists = false;
      let loadedItems = false;

      const checkDone = () => {
        if (loadedLists && loadedItems && !cancelled) {
          setListsLoading(false);
        }
      };

      unsubLists = subscribeUserLists(
        user.uid,
        (nextLists) => {
          if (cancelled) return;
          setLists(nextLists);
          setListsError(null);
          loadedLists = true;
          checkDone();
        },
        () => {
          if (cancelled) return;
          setListsError('No fue posible sincronizar tus listas.');
          setListsLoading(false);
        }
      );

      unsubItems = subscribeUserListItems(
        user.uid,
        (nextItems) => {
          if (cancelled) return;
          setItems(nextItems);
          loadedItems = true;
          checkDone();
        },
        () => {
          if (cancelled) return;
          setListsError('No fue posible sincronizar los juegos de tus listas.');
          setListsLoading(false);
        }
      );
    };

    void bootstrap();

    return () => {
      cancelled = true;
      unsubLists?.();
      unsubItems?.();
    };
  }, [authReady, user]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    if (!auth || !isFirebaseConfigured) {
      setAuthError(
        firebaseInitError ||
          'Firebase no está configurado en este entorno. Revisa tus variables VITE_FIREBASE_* en Vercel y vuelve a desplegar.'
      );
      return false;
    }

    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Sesión iniciada con Google');
      return true;
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: unknown }).code)
          : '';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        return false;
      }
      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'Este dominio todavía no está autorizado en Firebase Authentication (Dominios autorizados).'
        );
      } else if (code === 'auth/api-key-not-valid.-please-pass-a-valid-api-key.' || code === 'auth/invalid-api-key') {
        setAuthError(
          'La clave VITE_FIREBASE_API_KEY no es válida o está restringida para este dominio en Google Cloud Console.'
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Tu navegador bloqueó la ventana de Google. Permite ventanas emergentes e intenta de nuevo.'
        );
      } else {
        setAuthError(
          `No se pudo iniciar sesión con Google${code ? ` (${code})` : ''}. Intenta nuevamente.`
        );
      }
      return false;
    } finally {
      setIsSigningIn(false);
    }
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    if (!auth) return;
    try {
      await signOut(auth);
      showToast('Sesión cerrada');
    } catch {
      setAuthError('No se pudo cerrar la sesión. Intenta de nuevo.');
    }
  }, [showToast]);

  const { productToListIds, listIdToProductIds, ownedListIds, ownedProductIds } =
    useMemo(() => {
      const validListIds = new Set(lists.map((l) => l.id));
      const ownedLists = new Set(
        lists.filter((l) => l.systemKind === 'owned').map((l) => l.id)
      );
      const p2l = new Map<string, Set<string>>();
      const l2p = new Map<string, Set<string>>();
      const ownedProducts = new Set<string>();

      for (const list of lists) {
        l2p.set(list.id, new Set());
      }

      for (const item of items) {
        if (!validListIds.has(item.listId)) continue;

        let listSet = p2l.get(item.productId);
        if (!listSet) {
          listSet = new Set();
          p2l.set(item.productId, listSet);
        }
        listSet.add(item.listId);

        const prodSet = l2p.get(item.listId);
        if (prodSet) {
          prodSet.add(item.productId);
        }

        if (ownedLists.has(item.listId)) {
          ownedProducts.add(item.productId);
        }
      }

      return {
        productToListIds: p2l,
        listIdToProductIds: l2p,
        ownedListIds: ownedLists,
        ownedProductIds: ownedProducts,
      };
    }, [lists, items]);

  const createList = useCallback(
    async (
      payload: CreateListPayload,
      initialGame?: { productId: string; title: string }
    ): Promise<string | null> => {
      if (!user) return null;
      try {
        const listId = await createUserList(user.uid, payload, initialGame);
        showToast(
          initialGame
            ? `Lista "${payload.name.trim()}" creada y juego guardado`
            : `Lista "${payload.name.trim()}" creada`
        );
        return listId;
      } catch (err) {
        const msg =
          err instanceof Error && !err.message.startsWith('{')
            ? err.message
            : 'No se pudo crear la lista.';
        setListsError(msg);
        return null;
      }
    },
    [user, showToast]
  );

  const editList = useCallback(
    async (listId: string, payload: UpdateListPayload): Promise<boolean> => {
      if (!user) return false;
      try {
        await updateUserList(user.uid, listId, payload);
        showToast(`Lista "${payload.name.trim()}" actualizada`);
        return true;
      } catch (err) {
        const msg =
          err instanceof Error && !err.message.startsWith('{')
            ? err.message
            : 'No se pudo actualizar la lista.';
        setListsError(msg);
        return false;
      }
    },
    [user, showToast]
  );

  const removeList = useCallback(
    async (listId: string): Promise<boolean> => {
      if (!user) return false;
      const target = lists.find((l) => l.id === listId);
      const itemDocIds = items
        .filter((item) => item.listId === listId)
        .map((item) => item.id);

      try {
        await deleteUserList(user.uid, listId, itemDocIds);
        showToast(
          target ? `Lista "${target.name}" eliminada` : 'Lista eliminada'
        );
        return true;
      } catch {
        setListsError('No se pudo eliminar la lista.');
        return false;
      }
    },
    [user, lists, items, showToast]
  );

  const toggleGameInList = useCallback(
    async (
      listId: string,
      game: { productId: string; title: string }
    ): Promise<void> => {
      if (!user) return;

      const productId = sanitizeProductId(game.productId);
      const key = `${listId}__${productId}`;
      const isCurrentlyMember =
        productToListIds.get(productId)?.has(listId) ?? false;
      const listName = lists.find((l) => l.id === listId)?.name ?? 'lista';

      setPendingKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });

      try {
        await setGameListMembership(
          user.uid,
          listId,
          { productId, title: game.title },
          !isCurrentlyMember
        );
        showToast(
          isCurrentlyMember
            ? `Quitado de "${listName}"`
            : `Guardado en "${listName}"`
        );
      } catch {
        setListsError('No se pudo actualizar el juego en tu lista.');
      } finally {
        setPendingKeys((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      }
    },
    [user, productToListIds, lists, showToast]
  );

  const value = useMemo<UserListsContextValue>(
    () => ({
      user,
      authReady,
      isSigningIn,
      authError,
      listsLoading,
      listsError,
      lists,
      items,
      productToListIds,
      listIdToProductIds,
      ownedProductIds,
      ownedListIds,
      pendingKeys,
      toastMessage,
      showToast,
      dismissToast,
      clearAuthError: () => setAuthError(null),
      signInWithGoogle,
      signOutUser,
      createList,
      editList,
      removeList,
      toggleGameInList,
    }),
    [
      user,
      authReady,
      isSigningIn,
      authError,
      listsLoading,
      listsError,
      lists,
      items,
      productToListIds,
      listIdToProductIds,
      ownedProductIds,
      ownedListIds,
      pendingKeys,
      toastMessage,
      showToast,
      dismissToast,
      signInWithGoogle,
      signOutUser,
      createList,
      editList,
      removeList,
      toggleGameInList,
    ]
  );

  return (
    <UserListsContext.Provider value={value}>
      {children}
    </UserListsContext.Provider>
  );
}

export function useUserLists(): UserListsContextValue {
  const ctx = useContext(UserListsContext);
  if (!ctx) {
    throw new Error('useUserLists debe usarse dentro de UserListsProvider');
  }
  return ctx;
}
