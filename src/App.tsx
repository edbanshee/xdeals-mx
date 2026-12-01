import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  RotateCcw,
  SearchX,
  X,
} from 'lucide-react';
import { AdminCurationPanel } from './components/AdminCurationPanel';
import { CatalogToolbar } from './components/CatalogToolbar';
import { DemoBanner } from './components/DemoBanner';
import { FilterSidebar, type CatalogCounts } from './components/FilterSidebar';
import { GameCard } from './components/GameCard';
import { GameDetailModal } from './components/GameDetailModal';
import { Header } from './components/Header';
import { ListEditorModal } from './components/ListEditorModal';
import { PaginationBar } from './components/PaginationBar';
import { useCuration } from './contexts/CurationContext';
import { useUserLists } from './contexts/UserListsContext';
import { fetchDeals } from './services/dataService';
import { sanitizeProductId } from './services/listsService';
import { matchesCurationFilter } from './types/curation';
import type { DataSourceMode, FilterState, GameDeal } from './types/deals';
import type { UserList } from './types/lists';

const PAGE_SIZE = 60;
const SIDEBAR_STORAGE_KEY = 'xdeals_mx_sidebar_open';

const INITIAL_FILTERS: FilterState = {
  searchQuery: '',
  onlyOnSale: false,
  onlyGamePassDeals: false,
  onlyHistoricalLow: false,
  onlyGamePass: false,
  availabilityFilter: 'all',
  maxPriceMxn: null,
  handheldFilter: 'all',
  curationFilter: 'all',
  hidePartialPlayAnywhere: false,
  selectedListId: null,
  hideOwned: false,
  sortBy: 'discount_desc',
};

function getInitialSidebarState(): boolean {
  try {
    const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (saved === 'false') return false;
    if (saved === 'true') return true;
  } catch {
    // ignorar en entornos sin localStorage
  }
  return true;
}

function getEffectiveSortPrice(deal: GameDeal): number {
  if (
    deal.availabilityStatus === 'coming_soon' ||
    deal.availabilityStatus === 'bundle_only'
  ) {
    return Number.POSITIVE_INFINITY;
  }
  if (deal.availabilityStatus === 'free') return 0;
  if (deal.hasExclusiveGamePassDeal && deal.gamePassPrice !== null) {
    return Math.min(deal.currentPrice, deal.gamePassPrice);
  }
  return deal.currentPrice;
}

function CatalogSkeleton({ isSidebarOpen }: { isSidebarOpen: boolean }) {
  const gridClasses = isSidebarOpen
    ? 'grid grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5'
    : 'grid grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6';

  return (
    <div
      className={gridClasses}
      aria-label="Cargando catálogo Xbox Play Anywhere"
    >
      {Array.from({ length: 10 }).map((_, idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-xl border border-[#2B303B] bg-[#1A1D22]"
        >
          <div className="aspect-[16/10] w-full animate-pulse bg-[#22262E] sm:aspect-[4/3]" />
          <div className="space-y-2 p-2 sm:space-y-3 sm:p-3.5">
            <div className="h-3.5 w-3/4 animate-pulse rounded bg-[#2B303B] sm:h-4" />
            <div className="h-2.5 w-1/2 animate-pulse rounded bg-[#2B303B]/70 sm:h-3" />
            <div className="flex items-center justify-between border-t border-[#2B303B] pt-2.5 sm:pt-4">
              <div className="h-4 w-16 animate-pulse rounded bg-[#2B303B] sm:h-5 sm:w-24" />
              <div className="h-2.5 w-10 animate-pulse rounded bg-[#2B303B]/70 sm:h-3 sm:w-16" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const {
    user,
    lists,
    listIdToProductIds,
    ownedProductIds,
    authError,
    listsError,
    clearAuthError,
    createList,
    editList,
    removeList,
    toastMessage,
    dismissToast,
  } = useUserLists();

  const {
    curationsMap,
    curationsError,
    isAdmin,
    clearCurationsError,
  } = useCuration();

  const [deals, setDeals] = useState<GameDeal[]>([]);
  const [mode, setMode] = useState<DataSourceMode>('demo');
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [showBanner, setShowBanner] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedDeal, setSelectedDeal] = useState<GameDeal | null>(null);
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState<boolean>(
    getInitialSidebarState
  );
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [listEditorOpen, setListEditorOpen] = useState(false);
  const [editingList, setEditingList] = useState<UserList | null>(null);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    fetchDeals().then((result) => {
      if (!isMounted) return;
      setDeals(result.deals);
      setMode(result.mode);
      setErrorMessage(result.errorMessage);
      setIsLoading(false);
    });

    return () => {
      isMounted = false;
    };
  }, []);

  // Limpiar filtros personales si el usuario cierra sesión o elimina la lista activa
  useEffect(() => {
    if (!user) {
      setFilters((prev) =>
        prev.selectedListId !== null || prev.hideOwned
          ? { ...prev, selectedListId: null, hideOwned: false }
          : prev
      );
      return;
    }
    if (
      filters.selectedListId &&
      lists.length > 0 &&
      !lists.some((l) => l.id === filters.selectedListId)
    ) {
      setFilters((prev) => ({ ...prev, selectedListId: null }));
    }
  }, [user, lists, filters.selectedListId]);

  const toggleDesktopSidebar = () => {
    setIsDesktopSidebarOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // ignorar
      }
      return next;
    });
  };

  const updateFilter = <K extends keyof FilterState>(
    key: K,
    value: FilterState[K]
  ) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setCurrentPage(1);
  };

  const selectedList = useMemo(
    () =>
      filters.selectedListId
        ? lists.find((l) => l.id === filters.selectedListId) ?? null
        : null,
    [lists, filters.selectedListId]
  );

  // Catálogo público activo: excluye permanentemente juegos marcados como "excluded"
  const activeDeals = useMemo(() => {
    if (curationsMap.size === 0) return deals;
    return deals.filter((deal) => {
      const pid = sanitizeProductId(deal.storeProductId);
      return curationsMap.get(pid)?.status !== 'excluded';
    });
  }, [deals, curationsMap]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.selectedListId) count++;
    if (filters.hideOwned) count++;
    if (filters.onlyOnSale) count++;
    if (filters.onlyGamePassDeals) count++;
    if (filters.onlyHistoricalLow) count++;
    if (filters.onlyGamePass) count++;
    if (filters.curationFilter !== 'all') count++;
    if (filters.hidePartialPlayAnywhere) count++;
    if (filters.handheldFilter !== 'all') count++;
    if (filters.maxPriceMxn !== null) count++;
    if (filters.availabilityFilter !== 'all') count++;
    return count;
  }, [filters]);

  const hasActiveFilters =
    activeFilterCount > 0 || filters.searchQuery.trim().length > 0;

  const counts = useMemo<CatalogCounts>(() => {
    let onSale = 0;
    let gamePassDeals = 0;
    let historicalLow = 0;
    let gamePass = 0;
    let ownedInCatalog = 0;

    let available = 0;
    let free = 0;
    let coming_soon = 0;
    let bundle_only = 0;

    let verified = 0;
    let playable = 0;
    let unsupported = 0;
    let unknown = 0;

    let curVerified = 0;
    let curPartial = 0;
    let curOnlyCrossBuy = 0;
    let curOnlyCrossSave = 0;
    let curNoSharedAchievements = 0;
    let curUnverified = 0;

    const catalogProductIds = new Set<string>();

    for (const deal of activeDeals) {
      const pid = sanitizeProductId(deal.storeProductId);
      catalogProductIds.add(pid);

      if (ownedProductIds.has(pid)) ownedInCatalog++;

      if (deal.bestDiscountPercent > 0) onSale++;
      if (deal.hasExclusiveGamePassDeal) gamePassDeals++;
      if (deal.isHistoricalLow || deal.isGamePassHistoricalLow) historicalLow++;
      if (deal.isGamePass) gamePass++;

      if (deal.availabilityStatus === 'available') available++;
      else if (deal.availabilityStatus === 'free') free++;
      else if (deal.availabilityStatus === 'coming_soon') coming_soon++;
      else if (deal.availabilityStatus === 'bundle_only') bundle_only++;

      if (deal.handheldCompatibility === 'verified') verified++;
      else if (deal.handheldCompatibility === 'playable') playable++;
      else if (deal.handheldCompatibility === 'unsupported') unsupported++;
      else unknown++;

      const cur = curationsMap.get(pid);
      if (!cur) {
        curUnverified++;
      } else if (cur.status === 'verified') {
        curVerified++;
      } else if (cur.status === 'partial') {
        curPartial++;
        if (cur.crossBuy && !cur.crossSave) curOnlyCrossBuy++;
        if (!cur.crossBuy && cur.crossSave) curOnlyCrossSave++;
        if (!cur.sharedAchievements) curNoSharedAchievements++;
      }
    }

    const listCounts: Record<string, number> = {};
    for (const list of lists) {
      const members = listIdToProductIds.get(list.id);
      if (!members) {
        listCounts[list.id] = 0;
        continue;
      }
      let matchCount = 0;
      for (const pid of members) {
        if (catalogProductIds.has(pid)) matchCount++;
      }
      listCounts[list.id] = matchCount;
    }

    return {
      total: activeDeals.length,
      onSale,
      gamePassDeals,
      historicalLow,
      gamePass,
      ownedInCatalog,
      listCounts,
      availability: {
        all: activeDeals.length,
        available,
        free,
        coming_soon,
        bundle_only,
      },
      handheld: {
        all: activeDeals.length,
        playableAny: verified + playable,
        verified,
        playable,
        unsupported,
        unknown,
      },
      curation: {
        all: activeDeals.length,
        verified: curVerified,
        partial: curPartial,
        onlyCrossBuy: curOnlyCrossBuy,
        onlyCrossSave: curOnlyCrossSave,
        noSharedAchievements: curNoSharedAchievements,
        unverified: curUnverified,
      },
    };
  }, [activeDeals, lists, listIdToProductIds, ownedProductIds, curationsMap]);

  const filteredDeals = useMemo(() => {
    const query = filters.searchQuery.trim().toLowerCase();
    const activeListProducts = filters.selectedListId
      ? listIdToProductIds.get(filters.selectedListId) ?? new Set<string>()
      : null;

    const matching = activeDeals.filter((deal) => {
      const pid = sanitizeProductId(deal.storeProductId);
      const curation = curationsMap.get(pid);

      if (activeListProducts && !activeListProducts.has(pid)) {
        return false;
      }
      if (filters.hideOwned && ownedProductIds.has(pid)) {
        return false;
      }
      if (
        !matchesCurationFilter(
          curation,
          filters.curationFilter,
          filters.hidePartialPlayAnywhere
        )
      ) {
        return false;
      }

      if (query) {
        const inTitle = deal.title.toLowerCase().includes(query);
        const inPublisher = deal.publisher.toLowerCase().includes(query);
        if (!inTitle && !inPublisher) return false;
      }
      if (filters.onlyOnSale && deal.bestDiscountPercent <= 0) return false;
      if (filters.onlyGamePassDeals && !deal.hasExclusiveGamePassDeal) {
        return false;
      }
      if (
        filters.onlyHistoricalLow &&
        !deal.isHistoricalLow &&
        !deal.isGamePassHistoricalLow
      ) {
        return false;
      }
      if (filters.onlyGamePass && !deal.isGamePass) return false;

      if (
        filters.availabilityFilter !== 'all' &&
        deal.availabilityStatus !== filters.availabilityFilter
      ) {
        return false;
      }

      if (filters.maxPriceMxn !== null) {
        const effectivePrice = getEffectiveSortPrice(deal);
        if (
          !Number.isFinite(effectivePrice) ||
          effectivePrice > filters.maxPriceMxn
        ) {
          return false;
        }
      }

      if (filters.handheldFilter !== 'all') {
        if (filters.handheldFilter === 'playable_any') {
          if (
            deal.handheldCompatibility !== 'verified' &&
            deal.handheldCompatibility !== 'playable'
          ) {
            return false;
          }
        } else if (deal.handheldCompatibility !== filters.handheldFilter) {
          return false;
        }
      }

      return true;
    });

    return [...matching].sort((a, b) => {
      if (filters.sortBy === 'discount_desc') {
        if (b.bestDiscountPercent !== a.bestDiscountPercent) {
          return b.bestDiscountPercent - a.bestDiscountPercent;
        }
        return getEffectiveSortPrice(a) - getEffectiveSortPrice(b);
      }
      if (filters.sortBy === 'price_asc') {
        const priceDiff = getEffectiveSortPrice(a) - getEffectiveSortPrice(b);
        if (priceDiff !== 0) return priceDiff;
        return a.title.localeCompare(b.title, 'es-MX');
      }
      return a.title.localeCompare(b.title, 'es-MX');
    });
  }, [activeDeals, filters, listIdToProductIds, ownedProductIds, curationsMap]);

  const totalPages = Math.max(1, Math.ceil(filteredDeals.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedDeals = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredDeals.slice(start, start + PAGE_SIZE);
  }, [filteredDeals, safePage]);

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setCurrentPage(clamped);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCreateListModal = () => {
    setEditingList(null);
    setListEditorOpen(true);
  };

  const openEditListModal = (list: UserList) => {
    setEditingList(list);
    setListEditorOpen(true);
  };

  const handleSaveList = async (payload: {
    name: string;
    description: string;
    accent: UserList['accent'];
    systemKind: UserList['systemKind'];
  }) => {
    if (editingList) {
      return editList(editingList.id, payload);
    }
    const createdId = await createList(payload);
    return createdId !== null;
  };

  const handleDeleteList = async (listId: string) => {
    const deleted = await removeList(listId);
    if (deleted && filters.selectedListId === listId) {
      updateFilter('selectedListId', null);
    }
    return deleted;
  };

  const catalogGridClasses = isDesktopSidebarOpen
    ? 'grid grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5'
    : 'grid grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6';

  const activeUserNotice =
    authError || listsError || (isAdmin ? curationsError : null);
  const isSelectedListEmpty =
    Boolean(selectedList) && (counts.listCounts[selectedList!.id] ?? 0) === 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#121417] text-[#F2F4F7]">
      {showBanner && (
        <DemoBanner
          mode={mode}
          errorMessage={errorMessage}
          onDismiss={() => setShowBanner(false)}
        />
      )}

      <Header
        searchQuery={filters.searchQuery}
        onSearchChange={(value) => updateFilter('searchQuery', value)}
        sortBy={filters.sortBy}
        onSortChange={(value) => updateFilter('sortBy', value)}
        totalCount={activeDeals.length}
        filteredCount={filteredDeals.length}
        activeFilterCount={activeFilterCount}
        isDesktopSidebarOpen={isDesktopSidebarOpen}
        onToggleDesktopSidebar={toggleDesktopSidebar}
        onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
        onOpenCreateList={openCreateListModal}
        onOpenAdminCuration={() => setAdminPanelOpen(true)}
      />

      {activeUserNotice && (
        <div className="border-b border-[#2B303B] bg-[#2E2023]">
          <div className="mx-auto flex max-w-[1920px] items-center justify-between gap-3 px-4 py-2 text-xs text-[#DF8E92] sm:px-6 lg:px-8">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{activeUserNotice}</span>
            </div>
            {(authError || (isAdmin && curationsError)) && (
              <button
                type="button"
                onClick={() => {
                  if (authError) clearAuthError();
                  else clearCurationsError();
                }}
                aria-label="Cerrar aviso"
                className="rounded p-1 hover:bg-[#3A272B]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mx-auto flex w-full max-w-[1920px] flex-1 items-start gap-4 px-2.5 py-3 sm:gap-6 sm:px-6 sm:py-5 lg:px-8">
        {/* Barra lateral izquierda colapsable (escritorio) + drawer móvil */}
        <FilterSidebar
          filters={filters}
          counts={counts}
          filteredCount={filteredDeals.length}
          hasActiveFilters={hasActiveFilters}
          isDesktopOpen={isDesktopSidebarOpen}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onUpdateFilter={updateFilter}
          onResetFilters={resetFilters}
          onOpenCreateList={openCreateListModal}
          onOpenEditList={openEditListModal}
        />

        {/* Contenido principal fluido */}
        <main id="catalogo" className="min-w-0 flex-1">
          {selectedList && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2B303B] bg-[#1A1D22] px-4 py-3">
              <div className="min-w-0">
                <h1 className="truncate font-display text-base font-bold text-[#F2F4F7]">
                  {selectedList.name}
                </h1>
                {selectedList.description && (
                  <p className="mt-0.5 text-xs text-[#A3AAB5]">
                    {selectedList.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => openEditListModal(selectedList)}
                className="h-8 shrink-0 rounded-lg border border-[#2B303B] bg-[#22262E] px-3 text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-[#2B303B] hover:text-white"
              >
                Editar lista
              </button>
            </div>
          )}

          <CatalogToolbar
            filters={filters}
            selectedListName={selectedList?.name ?? null}
            onUpdateFilter={updateFilter}
            onResetFilters={resetFilters}
          />

          {isLoading ? (
            <CatalogSkeleton isSidebarOpen={isDesktopSidebarOpen} />
          ) : filteredDeals.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#2B303B] bg-[#1A1D22] px-6 py-16 text-center">
              {isSelectedListEmpty ? (
                <>
                  <Bookmark
                    className="h-10 w-10 text-[#747C89]"
                    aria-hidden="true"
                  />
                  <h2 className="mt-4 font-display text-lg font-bold text-[#F2F4F7]">
                    «{selectedList?.name}» aún no tiene juegos
                  </h2>
                  <p className="mt-1.5 max-w-md text-sm text-[#A3AAB5]">
                    Usa los botones rápidos en la base de cualquier tarjeta o
                    abre un juego para guardarlo aquí.
                  </p>
                  <button
                    type="button"
                    onClick={() => updateFilter('selectedListId', null)}
                    className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#107C10] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#158A15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
                  >
                    <span>Explorar todo el catálogo</span>
                  </button>
                </>
              ) : (
                <>
                  <SearchX
                    className="h-10 w-10 text-[#747C89]"
                    aria-hidden="true"
                  />
                  <h2 className="mt-4 font-display text-lg font-bold text-[#F2F4F7]">
                    No encontramos juegos con esos filtros
                  </h2>
                  <p className="mt-1.5 max-w-md text-sm text-[#A3AAB5]">
                    Prueba quitar alguno de los filtros activos o ajustar el
                    precio máximo para explorar todo el catálogo de Xbox Play
                    Anywhere México.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#107C10] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#158A15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Limpiar filtros</span>
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              <div className={catalogGridClasses}>
                {paginatedDeals.map((deal) => (
                  <GameCard
                    key={deal.listingId}
                    deal={deal}
                    onSelect={setSelectedDeal}
                  />
                ))}
              </div>

              <PaginationBar
                currentPage={safePage}
                totalPages={totalPages}
                totalItems={filteredDeals.length}
                pageSize={PAGE_SIZE}
                onPageChange={handlePageChange}
              />
            </>
          )}
        </main>
      </div>

      <footer className="border-t border-[#2B303B] bg-[#121417]">
        <div className="mx-auto flex max-w-[1920px] flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-[#747C89] sm:flex-row sm:px-6 lg:px-8">
          <p>
            XPlay Anywhere Deals — Ofertas y precios históricos en MXN para Xbox
            Play Anywhere.
          </p>
          <p>
            No afiliado a Microsoft ni Xbox. Los precios finales se confirman en
            Xbox Store.
          </p>
        </div>
      </footer>

      <GameDetailModal
        deal={selectedDeal}
        onClose={() => setSelectedDeal(null)}
      />

      <ListEditorModal
        isOpen={listEditorOpen}
        editingList={editingList}
        onClose={() => setListEditorOpen(false)}
        onSave={handleSaveList}
        onDelete={handleDeleteList}
      />

      {isAdmin && (
        <AdminCurationPanel
          isOpen={adminPanelOpen}
          onClose={() => setAdminPanelOpen(false)}
          allDeals={deals}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border border-[#2B303B] bg-[#1A1D22] px-3.5 py-2.5 text-xs font-medium text-[#F2F4F7] shadow-2xl"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-[#78C894]"
            aria-hidden="true"
          />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Cerrar notificación"
            className="ml-1 rounded p-0.5 text-[#8C94A3] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
