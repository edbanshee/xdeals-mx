import { RotateCcw, X } from 'lucide-react';
import type { FilterState } from '../types/deals';
import { getHandheldMeta } from '../utils/handheld';

interface CatalogToolbarProps {
  filters: FilterState;
  selectedListName: string | null;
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

const CURATION_CHIP_LABELS: Record<
  Exclude<FilterState['curationFilter'], 'all'>,
  string
> = {
  verified: 'PA: Verificado',
  partial: 'PA: Parcial',
  only_cross_buy: 'PA: Solo Cross-Buy',
  only_cross_save: 'PA: Solo Cross-Save',
  no_shared_achievements: 'PA: Sin logros compartidos',
  unverified: 'PA: Sin comprobar',
};

export function CatalogToolbar({
  filters,
  selectedListName,
  onUpdateFilter,
  onResetFilters,
}: CatalogToolbarProps) {
  const activeChips: Array<{ id: string; label: string; onClear: () => void }> =
    [];

  if (filters.selectedListId && selectedListName) {
    activeChips.push({
      id: 'selected-list',
      label: `Lista: ${selectedListName}`,
      onClear: () => onUpdateFilter('selectedListId', null),
    });
  }
  if (filters.hideOwned) {
    activeChips.push({
      id: 'hide-owned',
      label: 'Ocultando comprados',
      onClear: () => onUpdateFilter('hideOwned', false),
    });
  }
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
  if (filters.curationFilter !== 'all') {
    activeChips.push({
      id: 'curation',
      label: CURATION_CHIP_LABELS[filters.curationFilter],
      onClear: () => onUpdateFilter('curationFilter', 'all'),
    });
  }
  if (filters.hidePartialPlayAnywhere) {
    activeChips.push({
      id: 'hide-partial',
      label: 'Ocultando PA parciales',
      onClear: () => onUpdateFilter('hidePartialPlayAnywhere', false),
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

  if (activeChips.length === 0) return null;

  return (
    <div
      aria-label="Filtros activos"
      className="mb-3 flex flex-wrap items-center gap-1.5 sm:mb-4 sm:gap-2"
    >
      {activeChips.map((chip) => (
        <button
          key={chip.id}
          type="button"
          onClick={chip.onClear}
          className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#22262E] px-2 text-[11px] font-medium text-[#E5E7EB] tabular-nums transition-colors hover:bg-[#2B303B] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] sm:h-8 sm:gap-1.5 sm:px-2.5 sm:text-xs"
        >
          <span>{chip.label}</span>
          <X className="h-3 w-3 text-[#8C94A3]" aria-hidden="true" />
        </button>
      ))}

      <button
        type="button"
        onClick={onResetFilters}
        className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[11px] font-medium text-[#A3AAB5] transition-colors hover:bg-[#1A1D22] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] sm:h-8 sm:text-xs"
      >
        <RotateCcw className="h-3 w-3" aria-hidden="true" />
        <span>Limpiar todo</span>
      </button>
    </div>
  );
}
