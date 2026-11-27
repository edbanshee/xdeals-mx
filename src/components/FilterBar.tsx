import {
  ArrowUpDown,
  Gamepad2,
  Gift,
  Layers,
  Percent,
  RotateCcw,
  Tag,
  TrendingDown,
} from 'lucide-react';
import type {
  FilterState,
  HandheldFilter,
  SortOption,
} from '../types/deals';

export interface HandheldCounts {
  playableAny: number;
  verified: number;
  playable: number;
  unsupported: number;
  unknown: number;
}

interface FilterBarProps {
  filters: FilterState;
  onUpdateFilter: <K extends keyof FilterState>(
    key: K,
    value: FilterState[K]
  ) => void;
  onResetFilters: () => void;
  totalCount: number;
  filteredCount: number;
  onSaleCount: number;
  gamePassDealsCount: number;
  historicalLowCount: number;
  gamePassCount: number;
  freeCount: number;
  handheldCounts: HandheldCounts;
}

export function FilterBar({
  filters,
  onUpdateFilter,
  onResetFilters,
  totalCount,
  filteredCount,
  onSaleCount,
  gamePassDealsCount,
  historicalLowCount,
  gamePassCount,
  freeCount,
  handheldCounts,
}: FilterBarProps) {
  const hasActiveFilters =
    filters.onlyOnSale ||
    filters.onlyGamePassDeals ||
    filters.onlyHistoricalLow ||
    filters.onlyGamePass ||
    filters.onlyFree ||
    filters.handheldFilter !== 'all' ||
    filters.searchQuery.trim().length > 0;

  const isHandheldActive = filters.handheldFilter !== 'all';

  return (
    <section
      aria-label="Filtros rápidos y ordenamiento"
      className="border-b border-[#262B36] bg-[#0F1115]/95 backdrop-blur-md md:sticky md:top-[65px] md:z-20"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 xl:flex-row xl:items-center xl:justify-between lg:px-8">
        {/* Controles de filtro */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Toggle: En oferta */}
          <button
            type="button"
            onClick={() => onUpdateFilter('onlyOnSale', !filters.onlyOnSale)}
            aria-pressed={filters.onlyOnSale}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
              filters.onlyOnSale
                ? 'border-[#22C55E] bg-[#107C10]/30 text-[#86EFAC]'
                : 'border-[#262B36] bg-[#181B22] text-[#D1D5DB] hover:border-[#374151] hover:text-white'
            }`}
          >
            <Tag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>En oferta</span>
            <span className="font-mono text-[11px] tabular-nums opacity-75">
              ({onSaleCount.toLocaleString('es-MX')})
            </span>
          </button>

          {/* Toggle: Ofertas con Game Pass */}
          <button
            type="button"
            onClick={() =>
              onUpdateFilter('onlyGamePassDeals', !filters.onlyGamePassDeals)
            }
            aria-pressed={filters.onlyGamePassDeals}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
              filters.onlyGamePassDeals
                ? 'border-[#22C55E] bg-[#107C10]/30 text-[#86EFAC]'
                : 'border-[#262B36] bg-[#181B22] text-[#D1D5DB] hover:border-[#374151] hover:text-white'
            }`}
          >
            <Percent className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ofertas con Game Pass</span>
            <span className="font-mono text-[11px] tabular-nums opacity-75">
              ({gamePassDealsCount.toLocaleString('es-MX')})
            </span>
          </button>

          {/* Toggle: Mínimo histórico */}
          <button
            type="button"
            onClick={() =>
              onUpdateFilter('onlyHistoricalLow', !filters.onlyHistoricalLow)
            }
            aria-pressed={filters.onlyHistoricalLow}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
              filters.onlyHistoricalLow
                ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FCD34D]'
                : 'border-[#262B36] bg-[#181B22] text-[#D1D5DB] hover:border-[#374151] hover:text-white'
            }`}
          >
            <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mínimo histórico</span>
            <span className="font-mono text-[11px] tabular-nums opacity-75">
              ({historicalLowCount.toLocaleString('es-MX')})
            </span>
          </button>

          {/* Toggle: Game Pass */}
          <button
            type="button"
            onClick={() =>
              onUpdateFilter('onlyGamePass', !filters.onlyGamePass)
            }
            aria-pressed={filters.onlyGamePass}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
              filters.onlyGamePass
                ? 'border-[#22C55E] bg-[#107C10]/30 text-[#86EFAC]'
                : 'border-[#262B36] bg-[#181B22] text-[#D1D5DB] hover:border-[#374151] hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Game Pass</span>
            <span className="font-mono text-[11px] tabular-nums opacity-75">
              ({gamePassCount.toLocaleString('es-MX')})
            </span>
          </button>

          {/* Toggle: Gratis */}
          <button
            type="button"
            onClick={() => onUpdateFilter('onlyFree', !filters.onlyFree)}
            aria-pressed={filters.onlyFree}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4] ${
              filters.onlyFree
                ? 'border-[#06B6D4] bg-[#06B6D4]/20 text-[#22D3EE]'
                : 'border-[#262B36] bg-[#181B22] text-[#D1D5DB] hover:border-[#374151] hover:text-white'
            }`}
          >
            <Gift className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Gratis</span>
            <span className="font-mono text-[11px] tabular-nums opacity-75">
              ({freeCount.toLocaleString('es-MX')})
            </span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:bg-[#181B22] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Limpiar</span>
            </button>
          )}
        </div>

        {/* Selector portátil, ordenamiento y conteo */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 xl:justify-end">
          <p className="whitespace-nowrap text-xs text-[#9CA3AF] tabular-nums">
            <span className="font-semibold text-[#F3F4F6]">
              {filteredCount.toLocaleString('es-MX')}
            </span>{' '}
            de {totalCount.toLocaleString('es-MX')} juegos
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {/* Selector: Compatibilidad portátil (PC Handheld / ROG Xbox Ally) */}
            <div className="flex items-center gap-1.5">
              <Gamepad2
                className={`h-3.5 w-3.5 shrink-0 ${
                  isHandheldActive ? 'text-[#86EFAC]' : 'text-[#9CA3AF]'
                }`}
                aria-hidden="true"
              />
              <label htmlFor="handheld-select" className="sr-only">
                Compatibilidad con dispositivos portátiles
              </label>
              <select
                id="handheld-select"
                value={filters.handheldFilter}
                onChange={(e) =>
                  onUpdateFilter(
                    'handheldFilter',
                    e.target.value as HandheldFilter
                  )
                }
                className={`h-9 rounded-lg border px-2.5 text-xs font-medium transition-colors focus:border-[#22C55E] focus:outline-none focus:ring-1 focus:ring-[#22C55E] ${
                  isHandheldActive
                    ? 'border-[#22C55E] bg-[#107C10]/25 text-[#86EFAC]'
                    : 'border-[#262B36] bg-[#181B22] text-[#F3F4F6] hover:border-[#374151]'
                }`}
              >
                <option value="all" className="bg-[#181B22] text-[#F3F4F6]">
                  Portátil: Todos
                </option>
                <option
                  value="playable_any"
                  className="bg-[#181B22] text-[#F3F4F6]"
                >
                  Jugables en portátil (
                  {handheldCounts.playableAny.toLocaleString('es-MX')})
                </option>
                <option
                  value="verified"
                  className="bg-[#181B22] text-[#F3F4F6]"
                >
                  Optimizado portátil (
                  {handheldCounts.verified.toLocaleString('es-MX')})
                </option>
                <option
                  value="playable"
                  className="bg-[#181B22] text-[#F3F4F6]"
                >
                  Mayormente compatible (
                  {handheldCounts.playable.toLocaleString('es-MX')})
                </option>
                <option
                  value="unsupported"
                  className="bg-[#181B22] text-[#F3F4F6]"
                >
                  No compatible (
                  {handheldCounts.unsupported.toLocaleString('es-MX')})
                </option>
                <option value="unknown" className="bg-[#181B22] text-[#F3F4F6]">
                  No probado ({handheldCounts.unknown.toLocaleString('es-MX')})
                </option>
              </select>
            </div>

            {/* Selector: Ordenamiento */}
            <div className="flex items-center gap-1.5">
              <ArrowUpDown
                className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]"
                aria-hidden="true"
              />
              <label htmlFor="sort-select" className="sr-only">
                Ordenar catálogo
              </label>
              <select
                id="sort-select"
                value={filters.sortBy}
                onChange={(e) =>
                  onUpdateFilter('sortBy', e.target.value as SortOption)
                }
                className="h-9 rounded-lg border border-[#262B36] bg-[#181B22] px-2.5 text-xs font-medium text-[#F3F4F6] transition-colors hover:border-[#374151] focus:border-[#22C55E] focus:outline-none focus:ring-1 focus:ring-[#22C55E]"
              >
                <option value="discount_desc">Mayor descuento</option>
                <option value="price_asc">Menor precio</option>
                <option value="title_asc">A–Z</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
