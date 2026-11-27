import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { isFirebaseConfigured } from '../firebase';
import {
  batchApplyCatalogCurations,
  deleteCatalogCuration,
  saveCatalogCuration,
  subscribeCatalogCurations,
  type BulkCurationOperation,
} from '../services/curationService';
import { sanitizeProductId } from '../services/listsService';
import {
  ADMIN_EMAIL,
  type CatalogCuration,
  type CurationSaveInput,
} from '../types/curation';
import { useUserLists } from './UserListsContext';

interface CurationContextValue {
  curationsMap: Map<string, CatalogCuration>;
  curationsList: CatalogCuration[];
  curationsLoading: boolean;
  curationsError: string | null;
  isAdmin: boolean;
  pendingProductIds: Set<string>;
  getCuration: (storeProductId: string) => CatalogCuration | undefined;
  saveCuration: (input: CurationSaveInput) => Promise<boolean>;
  resetCuration: (storeProductId: string, title?: string) => Promise<boolean>;
  batchApplyCurations: (
    operations: BulkCurationOperation[],
    onProgress?: (processed: number, total: number) => void
  ) => Promise<number>;
  retryCurations: () => void;
  clearCurationsError: () => void;
}

const CurationContext = createContext<CurationContextValue | null>(null);

export function CurationProvider({ children }: { children: ReactNode }) {
  const { user, authReady, showToast } = useUserLists();
  const [curationsList, setCurationsList] = useState<CatalogCuration[]>([]);
  const [curationsLoading, setCurationsLoading] = useState<boolean>(
    isFirebaseConfigured
  );
  const [curationsError, setCurationsError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [pendingProductIds, setPendingProductIds] = useState<Set<string>>(
    () => new Set()
  );

  const isAdmin = useMemo(() => {
    if (!user?.email || !user.emailVerified) return false;
    return user.email.trim().toLowerCase() === ADMIN_EMAIL;
  }, [user]);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setCurationsLoading(false);
      return;
    }
    if (!authReady) return;

    let cancelled = false;
    let retryTimer: number | null = null;
    setCurationsLoading(true);

    const unsub = subscribeCatalogCurations(
      (items) => {
        if (cancelled) return;
        setCurationsList(items);
        setCurationsError(null);
        setCurationsLoading(false);
      },
      () => {
        if (cancelled) return;
        if (retryTick < 1) {
          retryTimer = window.setTimeout(() => {
            if (!cancelled) setRetryTick((t) => t + 1);
          }, 2500);
          return;
        }
        setCurationsError(
          'No se pudieron cargar las verificaciones de Play Anywhere. Verifica que las reglas de Firestore para catalogCurations estén publicadas en tu proyecto.'
        );
        setCurationsLoading(false);
      }
    );

    return () => {
      cancelled = true;
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
      unsub();
    };
  }, [authReady, retryTick]);

  const curationsMap = useMemo(() => {
    const map = new Map<string, CatalogCuration>();
    for (const item of curationsList) {
      map.set(sanitizeProductId(item.productId), item);
    }
    return map;
  }, [curationsList]);

  const getCuration = useCallback(
    (storeProductId: string): CatalogCuration | undefined => {
      return curationsMap.get(sanitizeProductId(storeProductId));
    },
    [curationsMap]
  );

  const saveCuration = useCallback(
    async (input: CurationSaveInput): Promise<boolean> => {
      if (!user || !isAdmin) {
        setCurationsError('Solo la cuenta administradora puede editar curaciones.');
        return false;
      }

      const pid = sanitizeProductId(input.productId);
      const hasExisting = curationsMap.has(pid);

      setPendingProductIds((prev) => {
        const next = new Set(prev);
        next.add(pid);
        return next;
      });

      try {
        const saved = await saveCatalogCuration(user.uid, input, hasExisting);
        setCurationsError(null);
        if (saved.status === 'excluded') {
          showToast(`"${saved.titleSnapshot}" descartado del catálogo público`);
        } else if (saved.status === 'verified') {
          showToast(`"${saved.titleSnapshot}" marcado como Verificado`);
        } else {
          showToast(`Curación parcial guardada para "${saved.titleSnapshot}"`);
        }
        return true;
      } catch {
        setCurationsError(
          'No se pudo guardar la curación. Revisa que las reglas de Firestore estén publicadas en tu proyecto.'
        );
        return false;
      } finally {
        setPendingProductIds((prev) => {
          const next = new Set(prev);
          next.delete(pid);
          return next;
        });
      }
    },
    [user, isAdmin, curationsMap, showToast]
  );

  const resetCuration = useCallback(
    async (storeProductId: string, title?: string): Promise<boolean> => {
      if (!user || !isAdmin) {
        setCurationsError('Solo la cuenta administradora puede editar curaciones.');
        return false;
      }

      const pid = sanitizeProductId(storeProductId);
      if (!curationsMap.has(pid)) return true;

      setPendingProductIds((prev) => {
        const next = new Set(prev);
        next.add(pid);
        return next;
      });

      try {
        await deleteCatalogCuration(pid);
        setCurationsError(null);
        showToast(
          title
            ? `"${title}" restablecido a Sin comprobar`
            : 'Juego restablecido a Sin comprobar'
        );
        return true;
      } catch {
        setCurationsError(
          'No se pudo restablecer el estado del juego en Firestore.'
        );
        return false;
      } finally {
        setPendingProductIds((prev) => {
          const next = new Set(prev);
          next.delete(pid);
          return next;
        });
      }
    },
    [user, isAdmin, curationsMap, showToast]
  );

  const batchApplyCurations = useCallback(
    async (
      operations: BulkCurationOperation[],
      onProgress?: (processed: number, total: number) => void
    ): Promise<number> => {
      if (!user || !isAdmin) {
        setCurationsError('Solo la cuenta administradora puede aplicar lotes.');
        return 0;
      }
      if (operations.length === 0) return 0;

      const existingIds = new Set(curationsMap.keys());
      try {
        const applied = await batchApplyCatalogCurations(
          user.uid,
          operations,
          existingIds,
          onProgress
        );
        setCurationsError(null);
        showToast(
          applied === 1
            ? '1 juego actualizado en lote'
            : `${applied} juegos actualizados en lote`
        );
        return applied;
      } catch {
        setCurationsError(
          'No se pudo completar la carga masiva. Revisa tus reglas de Firestore.'
        );
        return 0;
      }
    },
    [user, isAdmin, curationsMap, showToast]
  );

  const retryCurations = useCallback(() => {
    setCurationsError(null);
    setRetryTick((t) => t + 1);
  }, []);

  const value = useMemo<CurationContextValue>(
    () => ({
      curationsMap,
      curationsList,
      curationsLoading,
      curationsError,
      isAdmin,
      pendingProductIds,
      getCuration,
      saveCuration,
      resetCuration,
      batchApplyCurations,
      retryCurations,
      clearCurationsError: () => setCurationsError(null),
    }),
    [
      curationsMap,
      curationsList,
      curationsLoading,
      curationsError,
      isAdmin,
      pendingProductIds,
      getCuration,
      saveCuration,
      resetCuration,
      batchApplyCurations,
      retryCurations,
    ]
  );

  return (
    <CurationContext.Provider value={value}>
      {children}
    </CurationContext.Provider>
  );
}

export function useCuration(): CurationContextValue {
  const ctx = useContext(CurationContext);
  if (!ctx) {
    throw new Error('useCuration debe usarse dentro de CurationProvider');
  }
  return ctx;
}
