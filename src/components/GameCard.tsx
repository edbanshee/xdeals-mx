import { useState } from 'react';
import { Trophy } from 'lucide-react';
import type { GameDeal } from '../types/deals';
import {
  formatMxnCompact,
  formatShortChartDate,
  formatSpanishDate,
} from '../services/dataService';
import { useCuration } from '../contexts/CurationContext';
import { CardQuickListsBar } from './CardQuickListsBar';
import { CurationBadge } from './CurationBadge';
import { GameCover } from './GameCover';
import { HandheldBadge } from './HandheldBadge';

interface GameCardProps {
  deal: GameDeal;
  onSelect: (deal: GameDeal) => void;
}

export function GameCard({ deal, onSelect }: GameCardProps) {
  const { getCuration } = useCuration();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const curation = getCuration(deal.storeProductId);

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

  return (
    <article
      className={`group relative flex flex-col rounded-xl border border-[#2B303B] bg-[#1A1D22] transition-all duration-150 hover:border-[#3A404E] ${
        popoverOpen ? 'z-30' : 'hover:-translate-y-0.5'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(deal)}
        className="flex flex-1 flex-col rounded-t-[11px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#78C894]"
      >
        {/* Portada despejada */}
        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-t-[11px] bg-[#121417] sm:aspect-[4/3]">
          <GameCover
            src={deal.coverUrl}
            title={deal.title}
            publisher={deal.publisher}
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#1A1D22] via-[#1A1D22]/30 to-transparent sm:h-14"
            aria-hidden="true"
          />

          {/* Indicador de descuento */}
          {badgeDiscount > 0 && (
            <span className="absolute right-1.5 top-1.5 rounded bg-[#107C10] px-1.5 py-0.5 text-[10px] font-bold text-white shadow-sm tabular-nums sm:right-2.5 sm:top-2.5 sm:rounded-md sm:px-2 sm:text-xs">
              -{badgeDiscount}%
            </span>
          )}
        </div>

        {/* Contenido */}
        <div className="flex flex-1 flex-col p-2 sm:p-3.5">
          <h3 className="line-clamp-2 font-display text-[12.5px] font-bold leading-tight text-[#F2F4F7] transition-colors group-hover:text-white sm:text-[15px] sm:leading-snug">
            {deal.title}
          </h3>

          {/* Metadatos limpios */}
          <p className="mt-0.5 truncate text-[10.5px] text-[#A3AAB5] sm:mt-1 sm:text-xs">
            <span>{deal.publisher}</span>
            {releaseYear && (
              <>
                <span className="mx-1 sm:mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="tabular-nums">{releaseYear}</span>
              </>
            )}
          </p>

          {/* Etiquetas suaves sin borde en formato mini en móvil */}
          <div className="mt-1.5 flex flex-wrap items-center gap-1 sm:mt-2.5 sm:gap-1.5">
            <CurationBadge curation={curation} size="sm" />
            <HandheldBadge status={deal.handheldCompatibility} size="sm" />

            {deal.isGamePass && (
              <span className="inline-flex max-w-full items-center rounded bg-[#1D2C24] px-1.5 py-0.5 text-[9.5px] font-medium leading-tight text-[#78C894] whitespace-nowrap sm:px-2 sm:text-[11px]">
                Game Pass
              </span>
            )}

            {deal.isHistoricalLow && (
              <span className="inline-flex max-w-full items-center gap-0.5 rounded bg-[#2D271C] px-1.5 py-0.5 text-[9.5px] font-medium leading-tight text-[#DFB76A] whitespace-nowrap sm:gap-1 sm:px-2 sm:text-[11px]">
                <Trophy
                  className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3"
                  aria-hidden="true"
                />
                <span className="truncate">Mínimo histórico</span>
              </span>
            )}

            {!deal.isHistoricalLow && deal.isGamePassHistoricalLow && (
              <span className="inline-flex max-w-full items-center gap-0.5 rounded bg-[#1D2C24] px-1.5 py-0.5 text-[9.5px] font-medium leading-tight text-[#78C894] whitespace-nowrap sm:gap-1 sm:px-2 sm:text-[11px]">
                <Trophy
                  className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3"
                  aria-hidden="true"
                />
                <span className="truncate">Mínimo con Game Pass</span>
              </span>
            )}
          </div>

          {/* Bloque de precios alineado en la base (fuente sans tabular) */}
          <div className="mt-auto pt-2.5 sm:pt-4">
            <div className="flex flex-col gap-0.5 border-t border-[#2B303B] pt-2 sm:flex-row sm:items-end sm:justify-between sm:gap-2 sm:pt-3">
              <div className="min-w-0">
                {isFree ? (
                  <>
                    <span className="font-display text-[15px] font-bold tracking-tight text-[#7EAAD8] sm:text-lg">
                      Gratis
                    </span>
                    <p className="mt-0.5 text-[10px] text-[#747C89] sm:text-xs">
                      Juego gratuito
                    </p>
                  </>
                ) : isComingSoon ? (
                  <>
                    <span className="font-display text-xs font-bold text-[#F2F4F7] sm:text-sm">
                      Próximamente
                    </span>
                    <p className="mt-0.5 truncate text-[10px] text-[#A3AAB5] sm:text-xs">
                      {deal.releaseDate
                        ? `Estreno: ${formatSpanishDate(deal.releaseDate)}`
                        : 'Sin precio aún'}
                    </p>
                  </>
                ) : isBundleOnly ? (
                  <>
                    <span className="font-display text-xs font-bold leading-tight text-[#D1D5DB] sm:text-sm">
                      Solo en paquete
                    </span>
                    <p className="mt-0.5 truncate text-[10px] text-[#747C89] sm:text-xs">
                      {deal.isGamePass
                        ? 'Game Pass o paquete'
                        : 'No individual'}
                    </p>
                  </>
                ) : hasGpDeal && deal.gamePassPrice !== null ? (
                  <>
                    <div className="flex flex-wrap items-baseline gap-x-1 gap-y-0.5 sm:gap-x-1.5">
                      <span className="font-display text-[15px] font-bold tracking-tight text-[#78C894] tabular-nums sm:text-lg">
                        {formatMxnCompact(deal.gamePassPrice)}
                      </span>
                      <span className="text-[10px] font-medium text-[#78C894] sm:text-[11px]">
                        con GP
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[10px] text-[#A3AAB5] tabular-nums sm:text-xs">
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
                    <div className="flex items-baseline gap-1 sm:gap-1.5">
                      <span className="font-display text-[15px] font-bold tracking-tight text-[#F2F4F7] tabular-nums sm:text-lg">
                        {formatMxnCompact(deal.currentPrice)}
                      </span>
                      <span className="text-[10px] font-medium text-[#8C94A3] sm:text-[11px]">
                        {deal.currency}
                      </span>
                    </div>

                    {isPublicDiscounted ? (
                      <p className="mt-0.5 truncate text-[10px] text-[#747C89] line-through tabular-nums sm:text-xs">
                        {formatMxnCompact(deal.basePrice)} {deal.currency}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[10px] text-[#747C89] sm:text-xs">
                        Precio base
                      </p>
                    )}
                  </>
                )}
              </div>

              <div className="shrink-0 sm:text-right">
                {isFree || isComingSoon || isBundleOnly ? (
                  <p className="text-[10px] text-[#747C89] sm:text-[11px]">
                    Xbox + PC
                  </p>
                ) : badgeDiscount > 0 && activeDealEnd ? (
                  <p className="text-[10px] text-[#A3AAB5] tabular-nums sm:text-[11px]">
                    Hasta {formatShortChartDate(activeDealEnd)}
                  </p>
                ) : (
                  <p className="text-[10px] text-[#747C89] tabular-nums sm:text-[11px]">
                    Mín. {formatMxnCompact(deal.lowestPrice)}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </button>

      {/* Barra rápida siempre visible en la base de la tarjeta */}
      <CardQuickListsBar
        productId={deal.storeProductId}
        title={deal.title}
        onPopoverOpenChange={setPopoverOpen}
      />
    </article>
  );
}
