import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, SearchX } from 'lucide-react';
import { CatalogToolbar } from './components/CatalogToolbar';
import { DemoBanner } from './components/DemoBanner';
import { FilterSidebar, type CatalogCounts } from './components/FilterSidebar';
import { GameCard } from './components/GameCard';
import { GameDetailModal } from './components/GameDetailModal';
import { Header } from './components/Header';
import { PaginationBar } from './components/PaginationBar';
import { fetchDeals } from './services/dataService';
import type { DataSourceMode, FilterState, GameDeal } from './types/deals';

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
    ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5'
    : 'grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6';

  return (
    <div
      className={gridClasses}
      aria-label="Cargando catálogo Xbox Play Anywhere"
    >
      {Array.from({ length: 10 }).map((_, idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-xl border border-[#262B36] bg-[#181B22]"
        >
          <div className="aspect-[4/3] w-full animate-pulse bg-[#262B36]/60" />
          <div className="space-y-3 p-3.5">
            <div className="h-4 w-3/4 animate-pulse rounded bg-[#262B36]" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-[#262B36]/70" />
            <div className="flex items-center justify-between border-t border-[#262B36] pt-4">
              <div className="h-5 w-24 animate-pulse rounded bg-[#262B36]" />
              <div className="h-3 w-16 animate-pulse rounded bg-[#262B36]/70" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function App() {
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

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.onlyOnSale) count++;
    if (filters.onlyGamePassDeals) count++;
    if (filters.onlyHistoricalLow) count++;
    if (filters.onlyGamePass) count++;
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

    let available = 0;
    let free = 0;
    let coming_soon = 0;
    let bundle_only = 0;

    let verified = 0;
    let playable = 0;
    let unsupported = 0;
    let unknown = 0;

    for (const deal of deals) {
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
    }

    return {
      onSale,
      gamePassDeals,
      historicalLow,
      gamePass,
      availability: {
        all: deals.length,
        available,
        free,
        coming_soon,
        bundle_only,
      },
      handheld: {
        all: deals.length,
        playableAny: verified + playable,
        verified,
        playable,
        unsupported,
        unknown,
      },
    };
  }, [deals]);

  const filteredDeals = useMemo(() => {
    const query = filters.searchQuery.trim().toLowerCase();

    const matching = deals.filter((deal) => {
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
        if (!Number.isFinite(effectivePrice) || effectivePrice > filters.maxPriceMxn) {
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
  }, [deals, filters]);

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

  const catalogGridClasses = isDesktopSidebarOpen
    ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5'
    : 'grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6';

  return (
    <div className="flex min-h-screen flex-col bg-[#0F1115] text-[#F3F4F6]">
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
      />

      <div className="mx-auto flex w-full max-w-[1920px] flex-1 items-start gap-6 px-4 py-5 sm:px-6 lg:px-8">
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
        />

        {/* Contenido principal fluido */}
        <main id="catalogo" className="min-w-0 flex-1">
          <CatalogToolbar
            filters={filters}
            totalCount={deals.length}
            filteredCount={filteredDeals.length}
            activeFilterCount={activeFilterCount}
            isDesktopSidebarOpen={isDesktopSidebarOpen}
            onToggleDesktopSidebar={toggleDesktopSidebar}
            onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
            onUpdateFilter={updateFilter}
            onResetFilters={resetFilters}
          />

          {isLoading ? (
            <CatalogSkeleton isSidebarOpen={isDesktopSidebarOpen} />
          ) : filteredDeals.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#262B36] bg-[#181B22] px-6 py-16 text-center">
              <SearchX
                className="h-10 w-10 text-[#6B7280]"
                aria-hidden="true"
              />
              <h2 className="mt-4 font-display text-lg font-bold text-[#F3F4F6]">
                No encontramos juegos Play Anywhere con esos filtros
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-[#9CA3AF]">
                Prueba quitar alguno de los filtros activos o ajustar el precio
                máximo para explorar todo el catálogo de Xbox Play Anywhere
                México.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#107C10] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#15803D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Limpiar filtros</span>
              </button>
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

      <footer className="border-t border-[#262B36] bg-[#0F1115]">
        <div className="mx-auto flex max-w-[1920px] flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-[#6B7280] sm:flex-row sm:px-6 lg:px-8">
          <p>
            XDeals MX — Catálogo exclusivo de juegos Xbox Play Anywhere en MXN.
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
    </div>
  );
}
