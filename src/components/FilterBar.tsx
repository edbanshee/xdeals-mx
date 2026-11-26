import {
  ArrowUpDown,
  Gamepad2,
  Layers,
  Monitor,
  RotateCcw,
  Tag,
  TrendingDown,
} from 'lucide-react';
import type { FilterState, SortOption } from '../types/deals';

interface FilterBarProps {
  filters: FilterState;
  onUpdateFilter: <K extends keyof FilterState>(
    key: K,
    value: FilterState[K]
  ) => void;
  onResetFilters: () => void;
  totalCount: number;
  filteredCount: number;
  playAnywhereCount: number;
}

export function FilterBar({
  filters,
  onUpdateFilter,
  onResetFilters,
  totalCount,
  filteredCount,
  playAnywhereCount,
}: FilterBarProps) {
  const hasActiveFilters =
    filters.onlyPlayAnywhere ||
    filters.onlyOnSale ||
    filters.onlyHistoricalLow ||
    filters.onlyGamePass ||
    filters.searchQuery.trim().length > 0;

  return (
    <section
      aria-label="Filtros rápidos y ordenamiento"
      className="border-b border-[#262B36] bg-[#0F1115]/95 backdrop-blur-md md:sticky md:top-[65px] md:z-20"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        {/* Chips interactivos */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Toggle destacado: Solo Xbox Play Anywhere */}
          <button
            type="button"
            onClick={() =>
              onUpdateFilter('onlyPlayAnywhere', !filters.onlyPlayAnywhere)
            }
            aria-pressed={filters.onlyPlayAnywhere}
            className={`inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE] ${
              filters.onlyPlayAnywhere
                ? 'border-[#22D3EE] bg-[#06B6D4]/20 text-[#67E8F9]'
                : 'border-[#06B6D4]/45 bg-[#06B6D4]/10 text-[#22D3EE] hover:border-[#22D3EE] hover:bg-[#06B6D4]/15'
            }`}
          >
            <span className="inline-flex items-center gap-0.5" aria-hidden="true">
              <Gamepad2 className="h-3.5 w-3.5" />
              <span className="text-[10px] opacity-75">+</span>
              <Monitor className="h-3.5 w-3.5" />
            </span>
            <span>Solo Xbox Play Anywhere</span>
            <span className="font-mono text-[11px] tabular-nums opacity-80">
              ({playAnywhereCount})
            </span>
          </button>

          {/* Toggle: En oferta */}
          <button
            type="button"
            onClick={() => onUpdateFilter('onlyOnSale', !filters.onlyOnSale)}
            aria-pressed={filters.onlyOnSale}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
              filters.onlyOnSale
                ? 'border-[#22C55E] bg-[#107C10]/30 text-[#86EFAC]'
                : 'border-[#262B36] bg-[#181B22] text-[#D1D5DB] hover:border-[#374151] hover:text-white'
            }`}
          >
            <Tag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>En oferta</span>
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
          </button>

          {/* Toggle: Incluido en Game Pass */}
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
            <span>Incluido en Game Pass</span>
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

        {/* Ordenamiento y conteo */}
        <div className="flex items-center justify-between gap-4 lg:justify-end">
          <p className="whitespace-nowrap text-xs text-[#9CA3AF] tabular-nums">
            <span className="font-semibold text-[#F3F4F6]">{filteredCount}</span>{' '}
            de {totalCount} títulos
          </p>

          <div className="flex items-center gap-2">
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
              className="h-9 rounded-lg border border-[#262B36] bg-[#181B22] px-3 text-xs font-medium text-[#F3F4F6] transition-colors hover:border-[#374151] focus:border-[#22C55E] focus:outline-none focus:ring-1 focus:ring-[#22C55E]"
            >
              <option value="discount_desc">Mayor descuento</option>
              <option value="price_asc">Menor precio</option>
              <option value="title_asc">A–Z</option>
            </select>
          </div>
        </div>
      </div>
    </section>
  );
}
