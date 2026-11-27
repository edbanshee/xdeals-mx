import { useState } from 'react';
import { BookmarkCheck, Check, Trophy } from 'lucide-react';
import { useUserLists } from '../contexts/UserListsContext';
import { sanitizeProductId } from '../services/listsService';
import type { GameDeal } from '../types/deals';
import {
  formatMxnCompact,
  formatShortChartDate,
  formatSpanishDate,
} from '../services/dataService';
import { LIST_ACCENT_META } from '../types/lists';
import { CardListPopover } from './CardListPopover';
import { GameCover } from './GameCover';
import { HandheldBadge } from './HandheldBadge';

interface GameCardProps {
  deal: GameDeal;
  onSelect: (deal: GameDeal) => void;
}

export function GameCard({ deal, onSelect }: GameCardProps) {
  const { lists, productToListIds, ownedListIds } = useUserLists();
  const [popoverOpen, setPopoverOpen] = useState(false);

  const isAvailable = deal.availabilityStatus === 'available';
  const isFree = deal.availabilityStatus === 'free';
  const isComingSoon = deal.availabilityStatus === 'coming_soon';
  const isBundleOnly = deal.availabilityStatus === 'bundle_only';

  const isPublicDiscounted =
    isAvailable &&
    deal.discountPercent > 0 &&
    deal.currentPrice < deal.basePrice;
  const hasGpDeal =
    isAvailable &&
    deal.hasExclusiveGamePassDeal &&
    deal.gamePassPrice !== null;

  const badgeDiscount = deal.bestDiscountPercent;
  const activeDealEnd = hasGpDeal
    ? deal.gamePassDealEndsAt || deal.dealEndsAt
    : deal.dealEndsAt;

  const releaseYear = deal.releaseDate ? deal.releaseDate.slice(0, 4) : null;

  const cleanProductId = sanitizeProductId(deal.storeProductId);
  const memberListIds = productToListIds.get(cleanProductId);
  const memberLists =
    memberListIds && memberListIds.size > 0
      ? lists.filter((l) => memberListIds.has(l.id))
      : [];
  const isOwned = memberLists.some((l) => ownedListIds.has(l.id));
  const primarySavedList = memberLists[0] ?? null;

  return (
    <article
      className={`group relative flex flex-col rounded-xl border border-[#2B303B] bg-[#1A1D22] transition-all duration-150 hover:border-[#3A404E] ${
        popoverOpen ? 'z-30' : 'hover:-translate-y-0.5'
      }`}
    >
      {/* Control rápido de listas (esquina superior izquierda de portada) */}
      <CardListPopover
        productId={deal.storeProductId}
        title={deal.title}
        onOpenChange={setPopoverOpen}
      />

      <button
        type="button"
        onClick={() => onSelect(deal)}
        className="flex h-full flex-col rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#78C894]"
      >
        {/* Portada */}
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-[11px] bg-[#121417]">
          <GameCover
            src={deal.coverUrl}
            title={deal.title}
            publisher={deal.publisher}
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#1A1D22] via-[#1A1D22]/30 to-transparent"
            aria-hidden="true"
          />

          {/* Indicador de descuento */}
          {badgeDiscount > 0 && (
            <span className="absolute right-2.5 top-2.5 rounded-md bg-[#107C10] px-2 py-0.5 text-xs font-bold text-white shadow-sm tabular-nums">
              -{badgeDiscount}%
            </span>
          )}
        </div>

        {/* Contenido */}
        <div className="flex flex-1 flex-col p-3.5">
          <h3 className="line-clamp-2 font-display text-[15px] font-bold leading-snug text-[#F2F4F7] transition-colors group-hover:text-white">
            {deal.title}
          </h3>

          {/* Metadatos limpios */}
          <p className="mt-1 truncate text-xs text-[#A3AAB5]">
            <span>{deal.publisher}</span>
            {releaseYear && (
              <>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="tabular-nums">{releaseYear}</span>
              </>
            )}
          </p>

          {/* Etiquetas suaves sin borde (compatibilidad portátil, listas personales, Game Pass y mínimo histórico) */}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <HandheldBadge status={deal.handheldCompatibility} size="sm" />

            {isOwned ? (
              <span className="inline-flex items-center gap-1 rounded bg-[#1D2C24] px-2 py-0.5 text-[11px] font-medium text-[#78C894] whitespace-nowrap">
                <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Ya lo tengo</span>
              </span>
            ) : primarySavedList ? (
              <span
                className={`inline-flex max-w-[140px] items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${LIST_ACCENT_META[primarySavedList.accent].softBgClass} ${LIST_ACCENT_META[primarySavedList.accent].softTextClass}`}
              >
                <BookmarkCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {memberLists.length === 1
                    ? primarySavedList.name
                    : `En ${memberLists.length} listas`}
                </span>
              </span>
            ) : null}

            {deal.isGamePass && (
              <span className="inline-flex items-center rounded bg-[#1D2C24] px-2 py-0.5 text-[11px] font-medium text-[#78C894] whitespace-nowrap">
                Game Pass
              </span>
            )}

            {deal.isHistoricalLow && (
              <span className="inline-flex items-center gap-1 rounded bg-[#2D271C] px-2 py-0.5 text-[11px] font-medium text-[#DFB76A] whitespace-nowrap">
                <Trophy className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Mínimo histórico</span>
              </span>
            )}

            {!deal.isHistoricalLow && deal.isGamePassHistoricalLow && (
              <span className="inline-flex items-center gap-1 rounded bg-[#1D2C24] px-2 py-0.5 text-[11px] font-medium text-[#78C894] whitespace-nowrap">
                <Trophy className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Mínimo con Game Pass</span>
              </span>
            )}
          </div>

          {/* Bloque de precios alineado en la base (fuente sans tabular) */}
          <div className="mt-auto pt-4">
            <div className="flex items-end justify-between gap-2 border-t border-[#2B303B] pt-3">
              <div className="min-w-0">
                {isFree ? (
                  <>
                    <span className="font-display text-lg font-bold tracking-tight text-[#7EAAD8]">
                      Gratis
                    </span>
                    <p className="mt-0.5 text-xs text-[#747C89]">
                      Juego gratuito
                    </p>
                  </>
                ) : isComingSoon ? (
                  <>
                    <span className="font-display text-sm font-bold text-[#F2F4F7]">
                      Próximamente
                    </span>
                    <p className="mt-0.5 truncate text-xs text-[#A3AAB5]">
                      {deal.releaseDate
                        ? `Estreno: ${formatSpanishDate(deal.releaseDate)}`
                        : 'Sin precio aún'}
                    </p>
                  </>
                ) : isBundleOnly ? (
                  <>
                    <span className="font-display text-sm font-bold text-[#D1D5DB]">
                      No disponible por separado
                    </span>
                    <p className="mt-0.5 text-xs text-[#747C89]">
                      {deal.isGamePass
                        ? 'Solo con Game Pass o paquete'
                        : 'Disponible solo en paquete'}
                    </p>
                  </>
                ) : hasGpDeal && deal.gamePassPrice !== null ? (
                  <>
                    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                      <span className="font-display text-lg font-bold tracking-tight text-[#78C894] tabular-nums">
                        {formatMxnCompact(deal.gamePassPrice)}
                      </span>
                      <span className="text-[11px] font-medium text-[#78C894]">
                        con Game Pass
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#A3AAB5] tabular-nums">
                      Público:{' '}
                      <span
                        className={
                          isPublicDiscounted
                            ? 'font-semibold text-[#F2F4F7]'
                            : ''
                        }
                      >
                        {formatMxnCompact(deal.currentPrice)}
                      </span>
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-display text-lg font-bold tracking-tight text-[#F2F4F7] tabular-nums">
                        {formatMxnCompact(deal.currentPrice)}
                      </span>
                      <span className="text-[11px] font-medium text-[#8C94A3]">
                        {deal.currency}
                      </span>
                    </div>

                    {isPublicDiscounted ? (
                      <p className="mt-0.5 text-xs text-[#747C89] line-through tabular-nums">
                        {formatMxnCompact(deal.basePrice)} {deal.currency}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs text-[#747C89]">
                        Precio base
                      </p>
                    )}
                  </>
                )}
              </div>

              <div className="shrink-0 text-right">
                {isFree || isComingSoon || isBundleOnly ? (
                  <p className="text-[11px] text-[#747C89]">Xbox + PC</p>
                ) : badgeDiscount > 0 && activeDealEnd ? (
                  <p className="text-[11px] text-[#A3AAB5] tabular-nums">
                    Hasta {formatShortChartDate(activeDealEnd)}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#747C89] tabular-nums">
                    Mín. {formatMxnCompact(deal.lowestPrice)}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </button>
    </article>
  );
}
