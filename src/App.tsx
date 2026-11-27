import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, RotateCcw, SearchX } from 'lucide-react';
import { DemoBanner } from './components/DemoBanner';
import { FilterBar } from './components/FilterBar';
import { GameCard } from './components/GameCard';
import { GameDetailDrawer } from './components/GameDetailDrawer';
import { Header } from './components/Header';
import { fetchDeals } from './services/dataService';
import type { DataSourceMode, FilterState, GameDeal } from './types/deals';

const PAGE_SIZE = 48;

const INITIAL_FILTERS: FilterState = {
  searchQuery: '',
  onlyOnSale: false,
  onlyHistoricalLow: false,
  onlyGamePass: false,
  sortBy: 'discount_desc',
};

function CatalogSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
      aria-label="Cargando catálogo Xbox Play Anywhere"
    >
      {Array.from({ length: 8 }).map((_, idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-xl border border-[#262B36] bg-[#181B22]"
        >
          <div className="aspect-[4/3] w-full animate-pulse bg-[#262B36]/60" />
          <div className="space-y-3 p-4">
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
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedDeal, setSelectedDeal] = useState<GameDeal | null>(null);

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

  const updateFilter = <K extends keyof FilterState>(
    key: K,
    value: FilterState[K]
  ) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setVisibleCount(PAGE_SIZE);
  };

  const resetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setVisibleCount(PAGE_SIZE);
  };

  const counts = useMemo(() => {
    let onSale = 0;
    let historicalLow = 0;
    let gamePass = 0;
    for (const deal of deals) {
      if (deal.discountPercent > 0) onSale++;
      if (deal.isHistoricalLow) historicalLow++;
      if (deal.isGamePass) gamePass++;
    }
    return { onSale, historicalLow, gamePass };
  }, [deals]);

  const filteredDeals = useMemo(() => {
    const query = filters.searchQuery.trim().toLowerCase();

    const matching = deals.filter((deal) => {
      if (query) {
        const inTitle = deal.title.toLowerCase().includes(query);
        const inPublisher = deal.publisher.toLowerCase().includes(query);
        if (!inTitle && !inPublisher) return false;
      }
      if (filters.onlyOnSale && deal.discountPercent <= 0) return false;
      if (filters.onlyHistoricalLow && !deal.isHistoricalLow) return false;
      if (filters.onlyGamePass && !deal.isGamePass) return false;
      return true;
    });

    return [...matching].sort((a, b) => {
      if (filters.sortBy === 'discount_desc') {
        if (b.discountPercent !== a.discountPercent) {
          return b.discountPercent - a.discountPercent;
        }
        return a.currentPrice - b.currentPrice;
      }
      if (filters.sortBy === 'price_asc') {
        return a.currentPrice - b.currentPrice;
      }
      return a.title.localeCompare(b.title, 'es-MX');
    });
  }, [deals, filters]);

  const visibleDeals = useMemo(
    () => filteredDeals.slice(0, visibleCount),
    [filteredDeals, visibleCount]
  );

  const remainingCount = Math.max(0, filteredDeals.length - visibleDeals.length);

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

      <FilterBar
        filters={filters}
        onUpdateFilter={updateFilter}
        onResetFilters={resetFilters}
        totalCount={deals.length}
        filteredCount={filteredDeals.length}
        onSaleCount={counts.onSale}
        historicalLowCount={counts.historicalLow}
        gamePassCount={counts.gamePass}
      />

      <main
        id="catalogo"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8"
      >
        {isLoading ? (
          <CatalogSkeleton />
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
              Prueba quitar alguno de los filtros activos o buscar con otro
              término para ver todo el catálogo de Xbox Play Anywhere México.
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
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visibleDeals.map((deal) => (
                <GameCard
                  key={deal.listingId}
                  deal={deal}
                  onSelect={setSelectedDeal}
                />
              ))}
            </div>

            {remainingCount > 0 && (
              <div className="mt-8 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#262B36] bg-[#181B22] px-6 text-sm font-semibold text-[#F3F4F6] transition-colors hover:border-[#374151] hover:bg-[#1F242E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]"
                >
                  <span>
                    Mostrar más juegos ({remainingCount} restantes)
                  </span>
                  <ChevronDown className="h-4 w-4 text-[#22C55E]" aria-hidden="true" />
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <footer className="border-t border-[#262B36] bg-[#0F1115]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-[#6B7280] sm:flex-row sm:px-6 lg:px-8">
          <p>
            XDeals MX — Catálogo exclusivo de juegos Xbox Play Anywhere en MXN.
          </p>
          <p>
            No afiliado a Microsoft ni Xbox. Los precios finales se confirman en
            Xbox Store.
          </p>
        </div>
      </footer>

      <GameDetailDrawer
        deal={selectedDeal}
        onClose={() => setSelectedDeal(null)}
      />
    </div>
  );
}
