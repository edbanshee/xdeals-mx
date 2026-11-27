import { useEffect } from 'react';
import {
  Check,
  Gamepad2,
  Layers,
  Percent,
  RotateCcw,
  Tag,
  TrendingDown,
  X,
} from 'lucide-react';
import type {
  AvailabilityFilter,
  FilterState,
  HandheldFilter,
} from '../types/deals';
import { HandheldStatusIcon } from './HandheldBadge';

export interface CatalogCounts {
  onSale: number;
  gamePassDeals: number;
  historicalLow: number;
  gamePass: number;
  availability: {
    all: number;
    available: number;
    free: number;
    coming_soon: number;
    bundle_only: number;
  };
  handheld: {
    all: number;
    playableAny: number;
    verified: number;
    playable: number;
    unsupported: number;
    unknown: number;
  };
}

interface FilterSidebarProps {
  filters: FilterState;
  counts: CatalogCounts;
  filteredCount: number;
  hasActiveFilters: boolean;
  isDesktopOpen: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onUpdateFilter: <K extends keyof FilterState>(
    key: K,
    value: FilterState[K]
  ) => void;
  onResetFilters: () => void;
}

const PRICE_PRESETS: Array<{ label: string; value: number | null }> = [
  { label: 'Todos', value: null },
  { label: 'Gratis', value: 0 },
  { label: '≤ $100', value: 100 },
  { label: '≤ $250', value: 250 },
  { label: '≤ $500', value: 500 },
  { label: '≤ $1,000', value: 1000 },
];

function FilterSections({
  filters,
  counts,
  hasActiveFilters,
  onUpdateFilter,
  onResetFilters,
}: Pick<
  FilterSidebarProps,
  'filters' | 'counts' | 'hasActiveFilters' | 'onUpdateFilter' | 'onResetFilters'
>) {
  const handheldOptions: Array<{
    value: HandheldFilter;
    label: string;
    count: number;
    iconType?: 'all' | 'playable_any' | 'verified' | 'playable' | 'unsupported' | 'unknown';
  }> = [
    {
      value: 'all',
      label: 'Todos los niveles',
      count: counts.handheld.all,
      iconType: 'all',
    },
    {
      value: 'playable_any',
      label: 'Jugables en portátil',
      count: counts.handheld.playableAny,
      iconType: 'playable_any',
    },
    {
      value: 'verified',
      label: 'Optimizado portátil',
      count: counts.handheld.verified,
      iconType: 'verified',
    },
    {
      value: 'playable',
      label: 'Mayormente compatible',
      count: counts.handheld.playable,
      iconType: 'playable',
    },
    {
      value: 'unsupported',
      label: 'No compatible',
      count: counts.handheld.unsupported,
      iconType: 'unsupported',
    },
    {
      value: 'unknown',
      label: 'No probado',
      count: counts.handheld.unknown,
      iconType: 'unknown',
    },
  ];

  const availabilityOptions: Array<{
    value: AvailabilityFilter;
    label: string;
    count: number;
  }> = [
    { value: 'all', label: 'Todo el catálogo', count: counts.availability.all },
    {
      value: 'available',
      label: 'Disponibles para compra',
      count: counts.availability.available,
    },
    { value: 'free', label: 'Gratis', count: counts.availability.free },
    {
      value: 'coming_soon',
      label: 'Próximamente',
      count: counts.availability.coming_soon,
    },
    {
      value: 'bundle_only',
      label: 'Solo en paquete',
      count: counts.availability.bundle_only,
    },
  ];

  const handlePriceInputChange = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      onUpdateFilter('maxPriceMxn', null);
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      onUpdateFilter('maxPriceMxn', Math.min(99999, Math.round(parsed)));
    }
  };

  return (
    <div className="divide-y divide-[#262B36]">
      {/* Cabecera de filtros */}
      <div className="flex items-center justify-between px-4 py-3.5">
        <h2 className="font-display text-sm font-bold text-white">Filtros</h2>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#9CA3AF] transition-colors hover:bg-[#262B36]/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Limpiar</span>
          </button>
        )}
      </div>

      {/* 1. Ofertas y Game Pass */}
      <section aria-label="Ofertas y Game Pass" className="px-4 py-4">
        <h3 className="text-xs font-semibold text-[#9CA3AF]">
          Ofertas y suscripción
        </h3>
        <div className="mt-2.5 space-y-1.5">
          {[
            {
              key: 'onlyOnSale' as const,
              label: 'En oferta',
              count: counts.onSale,
              active: filters.onlyOnSale,
              icon: Tag,
              activeClasses:
                'border-[#22C55E]/50 bg-[#107C10]/20 text-[#86EFAC]',
            },
            {
              key: 'onlyGamePassDeals' as const,
              label: 'Ofertas con Game Pass',
              count: counts.gamePassDeals,
              active: filters.onlyGamePassDeals,
              icon: Percent,
              activeClasses:
                'border-[#22C55E]/50 bg-[#107C10]/20 text-[#86EFAC]',
            },
            {
              key: 'onlyHistoricalLow' as const,
              label: 'Mínimo histórico',
              count: counts.historicalLow,
              active: filters.onlyHistoricalLow,
              icon: TrendingDown,
              activeClasses:
                'border-[#F59E0B]/50 bg-[#F59E0B]/15 text-[#FCD34D]',
            },
            {
              key: 'onlyGamePass' as const,
              label: 'Incluido en Game Pass',
              count: counts.gamePass,
              active: filters.onlyGamePass,
              icon: Layers,
              activeClasses:
                'border-[#22C55E]/50 bg-[#107C10]/20 text-[#86EFAC]',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={item.active}
                onClick={() => onUpdateFilter(item.key, !item.active)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
                  item.active
                    ? item.activeClasses
                    : 'border-transparent bg-transparent text-[#D1D5DB] hover:bg-[#0F1115]/80 hover:text-white'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] tabular-nums opacity-80">
                  <span>{item.count.toLocaleString('es-MX')}</span>
                  {item.active && (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Compatibilidad portátil (ROG Xbox Ally / PC Handheld) */}
      <section aria-label="Compatibilidad portátil" className="px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[#9CA3AF]">
            Compatibilidad portátil
          </h3>
          <span className="text-[11px] text-[#6B7280]">ROG Xbox Ally</span>
        </div>
        <div
          role="radiogroup"
          aria-label="Filtrar por compatibilidad con dispositivos portátiles"
          className="mt-2.5 space-y-1"
        >
          {handheldOptions.map((option) => {
            const isSelected = filters.handheldFilter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onUpdateFilter('handheldFilter', option.value)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
                  isSelected
                    ? 'border-[#22C55E]/45 bg-[#107C10]/18 text-[#F3F4F6]'
                    : 'border-transparent text-[#D1D5DB] hover:bg-[#0F1115]/80 hover:text-white'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {option.iconType === 'verified' ||
                  option.iconType === 'playable' ||
                  option.iconType === 'unsupported' ||
                  option.iconType === 'unknown' ? (
                    <span
                      className={
                        option.iconType === 'verified'
                          ? 'text-[#86EFAC]'
                          : option.iconType === 'playable'
                            ? 'text-[#FCD34D]'
                            : option.iconType === 'unsupported'
                              ? 'text-[#FCA5A5]'
                              : 'text-[#9CA3AF]'
                      }
                    >
                      <HandheldStatusIcon
                        status={option.iconType}
                        className="h-3.5 w-3.5 shrink-0"
                      />
                    </span>
                  ) : (
                    <Gamepad2
                      className={`h-3.5 w-3.5 shrink-0 ${
                        option.iconType === 'playable_any'
                          ? 'text-[#22D3EE]'
                          : 'text-[#9CA3AF]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">{option.label}</span>
                </span>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                  {option.count.toLocaleString('es-MX')}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Precio máximo (MXN) */}
      <section aria-label="Precio máximo en pesos mexicanos" className="px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[#9CA3AF]">
            Precio máximo (MXN)
          </h3>
          {filters.maxPriceMxn !== null && (
            <button
              type="button"
              onClick={() => onUpdateFilter('maxPriceMxn', null)}
              className="text-[11px] font-medium text-[#22D3EE] hover:underline"
            >
              Quitar
            </button>
          )}
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          {PRICE_PRESETS.map((preset) => {
            const isSelected = filters.maxPriceMxn === preset.value;
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onUpdateFilter('maxPriceMxn', preset.value)}
                className={`h-8 rounded-lg border px-1.5 font-mono text-[11px] font-semibold whitespace-nowrap tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
                  isSelected
                    ? 'border-[#22C55E] bg-[#107C10]/25 text-[#86EFAC]'
                    : 'border-[#262B36] bg-[#0F1115] text-[#D1D5DB] hover:border-[#374151] hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="mt-2.5">
          <label htmlFor="max-price-input" className="sr-only">
            Precio máximo personalizado en MXN
          </label>
          <div className="relative">
            <span
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[#6B7280]"
              aria-hidden="true"
            >
              $
            </span>
            <input
              id="max-price-input"
              type="number"
              min={0}
              max={99999}
              step={10}
              inputMode="numeric"
              value={filters.maxPriceMxn ?? ''}
              onChange={(e) => handlePriceInputChange(e.target.value)}
              placeholder="Presupuesto exacto..."
              className="h-9 w-full rounded-lg border border-[#262B36] bg-[#0F1115] pl-7 pr-12 font-mono text-xs text-[#F3F4F6] placeholder-[#6B7280] tabular-nums transition-colors focus:border-[#22C55E] focus:outline-none focus:ring-1 focus:ring-[#22C55E]"
            />
            <span
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-[#6B7280]"
              aria-hidden="true"
            >
              MXN
            </span>
          </div>
        </div>
      </section>

      {/* 4. Disponibilidad */}
      <section aria-label="Disponibilidad en tienda" className="px-4 py-4">
        <h3 className="text-xs font-semibold text-[#9CA3AF]">Disponibilidad</h3>
        <div
          role="radiogroup"
          aria-label="Filtrar por disponibilidad en tienda"
          className="mt-2.5 space-y-1"
        >
          {availabilityOptions.map((option) => {
            const isSelected = filters.availabilityFilter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() =>
                  onUpdateFilter('availabilityFilter', option.value)
                }
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
                  isSelected
                    ? 'border-[#06B6D4]/45 bg-[#06B6D4]/12 text-[#F3F4F6]'
                    : 'border-transparent text-[#D1D5DB] hover:bg-[#0F1115]/80 hover:text-white'
                }`}
              >
                <span className="truncate">{option.label}</span>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                  {option.count.toLocaleString('es-MX')}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function FilterSidebar({
  filters,
  counts,
  filteredCount,
  hasActiveFilters,
  isDesktopOpen,
  isMobileOpen,
  onCloseMobile,
  onUpdateFilter,
  onResetFilters,
}: FilterSidebarProps) {
  useEffect(() => {
    if (!isMobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileOpen, onCloseMobile]);

  return (
    <>
      {/* Barra lateral izquierda fija y colapsable en escritorio */}
      {isDesktopOpen && (
        <aside
          aria-label="Panel lateral de filtros"
          className="hidden w-[272px] shrink-0 lg:block"
        >
          <div className="sticky top-[76px] max-h-[calc(100vh-92px)] overflow-y-auto rounded-xl border border-[#262B36] bg-[#181B22]">
            <FilterSections
              filters={filters}
              counts={counts}
              hasActiveFilters={hasActiveFilters}
              onUpdateFilter={onUpdateFilter}
              onResetFilters={onResetFilters}
            />
          </div>
        </aside>
      )}

      {/* Panel deslizable izquierdo en móvil y tablet */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filtros del catálogo"
        >
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          <aside className="relative z-10 flex h-full w-full max-w-xs flex-col border-r border-[#262B36] bg-[#181B22] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#262B36] px-4 py-3.5">
              <span className="font-display text-sm font-bold text-white">
                Filtrar catálogo
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Cerrar filtros"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#262B36] bg-[#0F1115] text-[#9CA3AF] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              <FilterSections
                filters={filters}
                counts={counts}
                hasActiveFilters={hasActiveFilters}
                onUpdateFilter={onUpdateFilter}
                onResetFilters={onResetFilters}
              />
            </div>

            <div className="border-t border-[#262B36] bg-[#0F1115] p-3.5">
              <button
                type="button"
                onClick={onCloseMobile}
                className="h-10 w-full rounded-lg bg-[#107C10] text-xs font-semibold text-white transition-colors hover:bg-[#15803D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] tabular-nums"
              >
                Ver {filteredCount.toLocaleString('es-MX')} juegos
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
