import {
  ArrowUpDown,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { FilterState, SortOption } from '../types/deals';
import { getHandheldMeta } from '../utils/handheld';

interface CatalogToolbarProps {
  filters: FilterState;
  totalCount: number;
  filteredCount: number;
  activeFilterCount: number;
  isDesktopSidebarOpen: boolean;
  onToggleDesktopSidebar: () => void;
  onOpenMobileSidebar: () => void;
  onUpdateFilter: <K extends keyof FilterState>(
    key: K,
    value: FilterState[K]
  ) => void;
  onResetFilters: () => void;
}

const AVAILABILITY_CHIP_LABELS: Record<
  Exclude<FilterState['availabilityFilter'], 'all'>,
  string
> = {
  available: 'Disponibles',
  free: 'Gratis',
  coming_soon: 'Próximamente',
  bundle_only: 'Solo en paquete',
};

export function CatalogToolbar({
  filters,
  totalCount,
  filteredCount,
  activeFilterCount,
  isDesktopSidebarOpen,
  onToggleDesktopSidebar,
  onOpenMobileSidebar,
  onUpdateFilter,
  onResetFilters,
}: CatalogToolbarProps) {
  const activeChips: Array<{ id: string; label: string; onClear: () => void }> =
    [];

  if (filters.onlyOnSale) {
    activeChips.push({
      id: 'sale',
      label: 'En oferta',
      onClear: () => onUpdateFilter('onlyOnSale', false),
    });
  }
  if (filters.onlyGamePassDeals) {
    activeChips.push({
      id: 'gp-deals',
      label: 'Ofertas con Game Pass',
      onClear: () => onUpdateFilter('onlyGamePassDeals', false),
    });
  }
  if (filters.onlyHistoricalLow) {
    activeChips.push({
      id: 'hist-low',
      label: 'Mínimo histórico',
      onClear: () => onUpdateFilter('onlyHistoricalLow', false),
    });
  }
  if (filters.onlyGamePass) {
    activeChips.push({
      id: 'gp',
      label: 'Game Pass',
      onClear: () => onUpdateFilter('onlyGamePass', false),
    });
  }
  if (filters.handheldFilter !== 'all') {
    activeChips.push({
      id: 'handheld',
      label:
        filters.handheldFilter === 'playable_any'
          ? 'Portátil: Jugables'
          : `Portátil: ${getHandheldMeta(filters.handheldFilter).shortLabel}`,
      onClear: () => onUpdateFilter('handheldFilter', 'all'),
    });
  }
  if (filters.maxPriceMxn !== null) {
    activeChips.push({
      id: 'price',
      label:
        filters.maxPriceMxn === 0
          ? 'Precio: Gratis'
          : `Hasta $${filters.maxPriceMxn.toLocaleString('es-MX')} MXN`,
      onClear: () => onUpdateFilter('maxPriceMxn', null),
    });
  }
  if (filters.availabilityFilter !== 'all') {
    activeChips.push({
      id: 'availability',
      label: AVAILABILITY_CHIP_LABELS[filters.availabilityFilter],
      onClear: () => onUpdateFilter('availabilityFilter', 'all'),
    });
  }

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-xl border border-[#262B36] bg-[#181B22] px-3.5 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      {/* Izquierda: botón colapsar/abrir filtros + filtros activos */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Botón escritorio para colapsar/expandir sidebar */}
        <button
          type="button"
          onClick={onToggleDesktopSidebar}
          aria-expanded={isDesktopSidebarOpen}
          className="hidden h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#262B36] bg-[#0F1115] px-3 text-xs font-semibold text-[#F3F4F6] transition-colors hover:border-[#374151] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] lg:inline-flex"
        >
          {isDesktopSidebarOpen ? (
            <>
              <PanelLeftClose className="h-3.5 w-3.5 text-[#9CA3AF]" aria-hidden="true" />
              <span>Ocultar filtros</span>
            </>
          ) : (
            <>
              <PanelLeftOpen className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden="true" />
              <span>Mostrar filtros</span>
              {activeFilterCount > 0 && (
                <span className="font-mono text-[11px] text-[#86EFAC] tabular-nums">
                  ({activeFilterCount})
                </span>
              )}
            </>
          )}
        </button>

        {/* Botón móvil/tablet para abrir el drawer de filtros */}
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#262B36] bg-[#0F1115] px-3 text-xs font-semibold text-[#F3F4F6] transition-colors hover:border-[#374151] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] lg:hidden"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden="true" />
          <span>Filtros</span>
          {activeFilterCount > 0 && (
            <span className="font-mono text-[11px] text-[#86EFAC] tabular-nums">
              ({activeFilterCount})
            </span>
          )}
        </button>

        {/* Chips descartables de filtros activos */}
        {activeChips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={chip.onClear}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#22C55E]/35 bg-[#107C10]/15 px-2.5 text-xs font-medium text-[#86EFAC] transition-colors hover:border-[#22C55E]/60 hover:bg-[#107C10]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]"
          >
            <span>{chip.label}</span>
            <X className="h-3 w-3 opacity-80" aria-hidden="true" />
          </button>
        ))}

        {activeChips.length > 0 && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs font-medium text-[#9CA3AF] transition-colors hover:bg-[#0F1115] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Limpiar todo</span>
          </button>
        )}
      </div>

      {/* Derecha: conteo + ordenamiento */}
      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <p className="whitespace-nowrap text-xs text-[#9CA3AF] tabular-nums">
          <span className="font-semibold text-[#F3F4F6]">
            {filteredCount.toLocaleString('es-MX')}
          </span>{' '}
          de {totalCount.toLocaleString('es-MX')} juegos
        </p>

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
            className="h-9 rounded-lg border border-[#262B36] bg-[#0F1115] px-2.5 text-xs font-medium text-[#F3F4F6] transition-colors hover:border-[#374151] focus:border-[#22C55E] focus:outline-none focus:ring-1 focus:ring-[#22C55E]"
          >
            <option value="discount_desc">Mayor descuento</option>
            <option value="price_asc">Menor precio</option>
            <option value="title_asc">A–Z</option>
          </select>
        </div>
      </div>
    </div>
  );
}
