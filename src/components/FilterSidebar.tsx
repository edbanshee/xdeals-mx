import { useEffect } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  EyeOff,
  Gamepad2,
  HelpCircle,
  Layers,
  LayoutGrid,
  Loader2,
  LogIn,
  Pencil,
  Percent,
  Plus,
  RotateCcw,
  ShieldCheck,
  Tag,
  TrendingDown,
  X,
} from 'lucide-react';
import { useUserLists } from '../contexts/UserListsContext';
import type { CurationFilter } from '../types/curation';
import type {
  AvailabilityFilter,
  FilterState,
  HandheldFilter,
} from '../types/deals';
import { LIST_ACCENT_META, type UserList } from '../types/lists';
import { HandheldStatusIcon } from './HandheldBadge';

export interface CatalogCounts {
  total: number;
  onSale: number;
  gamePassDeals: number;
  historicalLow: number;
  gamePass: number;
  ownedInCatalog: number;
  listCounts: Record<string, number>;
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
  curation: {
    all: number;
    verified: number;
    partial: number;
    onlyCrossBuy: number;
    onlyCrossSave: number;
    noSharedAchievements: number;
    unverified: number;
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
  onOpenCreateList: () => void;
  onOpenEditList: (list: UserList) => void;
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
  onOpenCreateList,
  onOpenEditList,
}: Pick<
  FilterSidebarProps,
  | 'filters'
  | 'counts'
  | 'hasActiveFilters'
  | 'onUpdateFilter'
  | 'onResetFilters'
  | 'onOpenCreateList'
  | 'onOpenEditList'
>) {
  const { user, authReady, isSigningIn, lists, listsLoading, signInWithGoogle } =
    useUserLists();

  const handheldOptions: Array<{
    value: HandheldFilter;
    label: string;
    count: number;
    iconType?:
      | 'all'
      | 'playable_any'
      | 'verified'
      | 'playable'
      | 'unsupported'
      | 'unknown';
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

  const curationOptions: Array<{
    value: CurationFilter;
    label: string;
    count: number;
    tone: 'neutral' | 'green' | 'amber' | 'blue' | 'rose' | 'muted';
  }> = [
    {
      value: 'all',
      label: 'Todos los activos',
      count: counts.curation.all,
      tone: 'neutral',
    },
    {
      value: 'verified',
      label: 'Verificado completo',
      count: counts.curation.verified,
      tone: 'green',
    },
    {
      value: 'partial',
      label: 'Compatibilidad parcial',
      count: counts.curation.partial,
      tone: 'amber',
    },
    {
      value: 'only_cross_buy',
      label: 'Solo Cross-Buy',
      count: counts.curation.onlyCrossBuy,
      tone: 'amber',
    },
    {
      value: 'only_cross_save',
      label: 'Solo Cross-Save',
      count: counts.curation.onlyCrossSave,
      tone: 'blue',
    },
    {
      value: 'no_shared_achievements',
      label: 'Sin logros compartidos',
      count: counts.curation.noSharedAchievements,
      tone: 'rose',
    },
    {
      value: 'unverified',
      label: 'Sin comprobar',
      count: counts.curation.unverified,
      tone: 'muted',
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
    <div className="divide-y divide-[#2B303B]">
      {/* 0. Mis listas (cuentas de usuario Google + Firestore) */}
      <section aria-label="Mis listas personales" className="px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold text-[#F2F4F7]">
            Mis listas
          </h2>
          {user && (
            <button
              type="button"
              onClick={onOpenCreateList}
              className="inline-flex h-7 items-center gap-1 rounded-md bg-[#22262E] px-2 text-[11px] font-semibold text-[#D1D5DB] transition-colors hover:bg-[#2B303B] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
            >
              <Plus className="h-3 w-3 text-[#78C894]" aria-hidden="true" />
              <span>Nueva</span>
            </button>
          )}
        </div>

        {!authReady ? (
          <div className="mt-3 space-y-2">
            <div className="h-8 w-full animate-pulse rounded-lg bg-[#22262E]" />
            <div className="h-8 w-5/6 animate-pulse rounded-lg bg-[#22262E]" />
          </div>
        ) : !user ? (
          <div className="mt-2.5 rounded-xl bg-[#14171C] p-3">
            <p className="text-xs leading-relaxed text-[#A3AAB5]">
              Inicia sesión con Google para llevar registro de los juegos que ya
              tienes, tus deseados o crear listas por saga.
            </p>
            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => {
                void signInWithGoogle();
              }}
              className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#107C10] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#158A15] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
            >
              {isSigningIn ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Continuar con Google</span>
            </button>
          </div>
        ) : (
          <div className="mt-2.5 space-y-1">
            <button
              type="button"
              aria-pressed={filters.selectedListId === null}
              onClick={() => onUpdateFilter('selectedListId', null)}
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] ${
                filters.selectedListId === null
                  ? 'bg-[#262B35] text-[#F2F4F7]'
                  : 'text-[#D1D5DB] hover:bg-[#22262E] hover:text-white'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <LayoutGrid
                  className="h-3.5 w-3.5 shrink-0 text-[#8C94A3]"
                  aria-hidden="true"
                />
                <span className="truncate">Todo el catálogo</span>
              </span>
              <span className="shrink-0 text-[11px] tabular-nums text-[#8C94A3]">
                {counts.total.toLocaleString('es-MX')}
              </span>
            </button>

            {listsLoading ? (
              <div className="space-y-1.5 pt-1">
                <div className="h-8 w-full animate-pulse rounded-lg bg-[#22262E]" />
                <div className="h-8 w-full animate-pulse rounded-lg bg-[#22262E]" />
              </div>
            ) : (
              lists.map((list) => {
                const isSelected = filters.selectedListId === list.id;
                const accentMeta = LIST_ACCENT_META[list.accent];
                const listCount = counts.listCounts[list.id] ?? 0;

                return (
                  <div
                    key={list.id}
                    className={`group flex items-center gap-1 rounded-lg transition-colors ${
                      isSelected
                        ? `${accentMeta.softBgClass} ${accentMeta.softTextClass}`
                        : 'text-[#D1D5DB] hover:bg-[#22262E] hover:text-white'
                    }`}
                  >
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() =>
                        onUpdateFilter(
                          'selectedListId',
                          isSelected ? null : list.id
                        )
                      }
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${accentMeta.dotClass}`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{list.name}</span>
                      </span>
                      <span className="shrink-0 text-[11px] tabular-nums opacity-80">
                        {listCount.toLocaleString('es-MX')}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenEditList(list)}
                      aria-label={`Editar lista ${list.name}`}
                      title="Editar o eliminar lista"
                      className="mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#8C94A3] opacity-70 transition-all hover:bg-[#2B303B] hover:text-white group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                );
              })
            )}

            {/* Interruptor: Ocultar juegos que ya tengo */}
            <div className="pt-2">
              <button
                type="button"
                aria-pressed={filters.hideOwned}
                onClick={() => onUpdateFilter('hideOwned', !filters.hideOwned)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] ${
                  filters.hideOwned
                    ? 'bg-[#1D2C24] text-[#78C894]'
                    : 'bg-[#14171C] text-[#C9CFD9] hover:bg-[#22262E] hover:text-white'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">Ocultar los que ya tengo</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-[11px] tabular-nums opacity-85">
                  <span>{counts.ownedInCatalog.toLocaleString('es-MX')}</span>
                  {filters.hideOwned && (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Cabecera de filtros */}
      <div className="flex items-center justify-between px-4 py-3.5">
        <h2 className="font-display text-sm font-bold text-[#F2F4F7]">
          Filtros
        </h2>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#A3AAB5] transition-colors hover:bg-[#22262E] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Limpiar</span>
          </button>
        )}
      </div>

      {/* 1. Ofertas y Game Pass */}
      <section aria-label="Ofertas y Game Pass" className="px-4 py-4">
        <h3 className="text-xs font-semibold text-[#A3AAB5]">
          Ofertas y suscripción
        </h3>
        <div className="mt-2.5 space-y-1">
          {[
            {
              key: 'onlyOnSale' as const,
              label: 'En oferta',
              count: counts.onSale,
              active: filters.onlyOnSale,
              icon: Tag,
              activeClasses: 'bg-[#1D2C24] text-[#78C894]',
            },
            {
              key: 'onlyGamePassDeals' as const,
              label: 'Ofertas con Game Pass',
              count: counts.gamePassDeals,
              active: filters.onlyGamePassDeals,
              icon: Percent,
              activeClasses: 'bg-[#1D2C24] text-[#78C894]',
            },
            {
              key: 'onlyHistoricalLow' as const,
              label: 'Mínimo histórico',
              count: counts.historicalLow,
              active: filters.onlyHistoricalLow,
              icon: TrendingDown,
              activeClasses: 'bg-[#2D271C] text-[#DFB76A]',
            },
            {
              key: 'onlyGamePass' as const,
              label: 'Incluido en Game Pass',
              count: counts.gamePass,
              active: filters.onlyGamePass,
              icon: Layers,
              activeClasses: 'bg-[#1D2C24] text-[#78C894]',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={item.active}
                onClick={() => onUpdateFilter(item.key, !item.active)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] ${
                  item.active
                    ? item.activeClasses
                    : 'text-[#D1D5DB] hover:bg-[#22262E] hover:text-white'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-[11px] tabular-nums opacity-85">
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

      {/* 1.5. Verificación Play Anywhere (curación manual) */}
      <section aria-label="Verificación Play Anywhere" className="px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[#A3AAB5]">
            Verificación Play Anywhere
          </h3>
          <span className="text-[11px] text-[#747C89]">Comunidad</span>
        </div>

        <div
          role="radiogroup"
          aria-label="Filtrar por estado de verificación Play Anywhere"
          className="mt-2.5 space-y-1"
        >
          {curationOptions.map((option) => {
            const isSelected = filters.curationFilter === option.value;
            const isSubOption =
              option.value === 'only_cross_buy' ||
              option.value === 'only_cross_save' ||
              option.value === 'no_shared_achievements';

            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onUpdateFilter('curationFilter', option.value)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg py-2 pr-2.5 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] ${
                  isSubOption ? 'pl-6' : 'pl-2.5'
                } ${
                  isSelected
                    ? 'bg-[#262B35] text-[#F2F4F7]'
                    : 'text-[#D1D5DB] hover:bg-[#22262E] hover:text-white'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {option.value === 'verified' ? (
                    <BadgeCheck
                      className="h-3.5 w-3.5 shrink-0 text-[#78C894]"
                      aria-hidden="true"
                    />
                  ) : option.value === 'unverified' ? (
                    <HelpCircle
                      className="h-3.5 w-3.5 shrink-0 text-[#9AA2B0]"
                      aria-hidden="true"
                    />
                  ) : option.value === 'all' ? (
                    <ShieldCheck
                      className="h-3.5 w-3.5 shrink-0 text-[#8C94A3]"
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertTriangle
                      className={`h-3.5 w-3.5 shrink-0 ${
                        option.tone === 'blue'
                          ? 'text-[#8DB4E2]'
                          : option.tone === 'rose'
                            ? 'text-[#DF8E92]'
                            : 'text-[#DFB76A]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">{option.label}</span>
                </span>
                <span className="shrink-0 text-[11px] tabular-nums text-[#8C94A3]">
                  {option.count.toLocaleString('es-MX')}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-2.5 pt-1">
          <button
            type="button"
            aria-pressed={filters.hidePartialPlayAnywhere}
            onClick={() =>
              onUpdateFilter(
                'hidePartialPlayAnywhere',
                !filters.hidePartialPlayAnywhere
              )
            }
            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] ${
              filters.hidePartialPlayAnywhere
                ? 'bg-[#2D271C] text-[#DFB76A]'
                : 'bg-[#14171C] text-[#C9CFD9] hover:bg-[#22262E] hover:text-white'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Ocultar casos parciales</span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5 text-[11px] tabular-nums opacity-85">
              <span>{counts.curation.partial.toLocaleString('es-MX')}</span>
              {filters.hidePartialPlayAnywhere && (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </span>
          </button>
        </div>
      </section>

      {/* 2. Compatibilidad portátil (ROG Xbox Ally / PC Handheld) */}
      <section aria-label="Compatibilidad portátil" className="px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[#A3AAB5]">
            Compatibilidad portátil
          </h3>
          <span className="text-[11px] text-[#747C89]">ROG Xbox Ally</span>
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
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] ${
                  isSelected
                    ? 'bg-[#262B35] text-[#F2F4F7]'
                    : 'text-[#D1D5DB] hover:bg-[#22262E] hover:text-white'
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
                          ? 'text-[#78C894]'
                          : option.iconType === 'playable'
                            ? 'text-[#DFB76A]'
                            : option.iconType === 'unsupported'
                              ? 'text-[#DF8E92]'
                              : 'text-[#9AA2B0]'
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
                          ? 'text-[#7EAAD8]'
                          : 'text-[#8C94A3]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">{option.label}</span>
                </span>
                <span className="shrink-0 text-[11px] tabular-nums text-[#8C94A3]">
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
          <h3 className="text-xs font-semibold text-[#A3AAB5]">
            Precio máximo (MXN)
          </h3>
          {filters.maxPriceMxn !== null && (
            <button
              type="button"
              onClick={() => onUpdateFilter('maxPriceMxn', null)}
              className="text-[11px] font-medium text-[#7EAAD8] hover:underline"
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
                className={`h-8 rounded-lg px-1.5 text-[11px] font-semibold whitespace-nowrap tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] ${
                  isSelected
                    ? 'bg-[#107C10] text-white'
                    : 'bg-[#22262E] text-[#D1D5DB] hover:bg-[#2B303B] hover:text-white'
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
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[#747C89]"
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
              className="h-9 w-full rounded-lg border border-[#2B303B] bg-[#14171C] pl-7 pr-12 text-xs text-[#F2F4F7] placeholder-[#747C89] tabular-nums transition-colors focus:border-[#78C894] focus:outline-none focus:ring-1 focus:ring-[#78C894]"
            />
            <span
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-[#747C89]"
              aria-hidden="true"
            >
              MXN
            </span>
          </div>
        </div>
      </section>

      {/* 4. Disponibilidad */}
      <section aria-label="Disponibilidad en tienda" className="px-4 py-4">
        <h3 className="text-xs font-semibold text-[#A3AAB5]">Disponibilidad</h3>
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
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] ${
                  isSelected
                    ? 'bg-[#262B35] text-[#F2F4F7]'
                    : 'text-[#D1D5DB] hover:bg-[#22262E] hover:text-white'
                }`}
              >
                <span className="truncate">{option.label}</span>
                <span className="shrink-0 text-[11px] tabular-nums text-[#8C94A3]">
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
  onOpenCreateList,
  onOpenEditList,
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
          aria-label="Panel lateral de listas y filtros"
          className="hidden w-[272px] shrink-0 lg:block"
        >
          <div className="sticky top-[74px] max-h-[calc(100vh-90px)] overflow-y-auto rounded-xl border border-[#2B303B] bg-[#1A1D22]">
            <FilterSections
              filters={filters}
              counts={counts}
              hasActiveFilters={hasActiveFilters}
              onUpdateFilter={onUpdateFilter}
              onResetFilters={onResetFilters}
              onOpenCreateList={onOpenCreateList}
              onOpenEditList={onOpenEditList}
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
          aria-label="Listas y filtros del catálogo"
        >
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          <aside className="relative z-10 flex h-full w-full max-w-xs flex-col border-r border-[#2B303B] bg-[#1A1D22] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#2B303B] px-4 py-3.5">
              <span className="font-display text-sm font-bold text-[#F2F4F7]">
                Listas y filtros
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Cerrar filtros"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B303B] bg-[#22262E] text-[#A3AAB5] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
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
                onOpenCreateList={onOpenCreateList}
                onOpenEditList={onOpenEditList}
              />
            </div>

            <div className="border-t border-[#2B303B] bg-[#14171C] p-3.5">
              <button
                type="button"
                onClick={onCloseMobile}
                className="h-10 w-full rounded-lg bg-[#107C10] text-xs font-semibold text-white tabular-nums transition-colors hover:bg-[#158A15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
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
