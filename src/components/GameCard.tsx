import { Gamepad2, Monitor, Trophy } from 'lucide-react';
import type { GameDeal } from '../types/deals';
import { formatMxnCompact, formatShortChartDate } from '../services/dataService';
import { GameCover } from './GameCover';

interface GameCardProps {
  deal: GameDeal;
  onSelect: (deal: GameDeal) => void;
}

export function GameCard({ deal, onSelect }: GameCardProps) {
  const isDiscounted =
    !deal.isFree &&
    deal.discountPercent > 0 &&
    deal.currentPrice < deal.basePrice;
  const releaseYear = deal.releaseDate ? deal.releaseDate.slice(0, 4) : null;

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-[#262B36] bg-[#181B22] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#374151]">
      <button
        type="button"
        onClick={() => onSelect(deal)}
        className="flex h-full flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#22C55E]"
      >
        {/* Portada */}
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0F1115]">
          <GameCover
            src={deal.coverUrl}
            title={deal.title}
            publisher={deal.publisher}
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#181B22] via-[#181B22]/30 to-transparent"
            aria-hidden="true"
          />

          {/* Indicador de descuento */}
          {isDiscounted && (
            <span className="absolute right-2.5 top-2.5 rounded-md bg-[#107C10] px-2 py-1 font-mono text-xs font-bold text-white shadow-sm tabular-nums">
              -{deal.discountPercent}%
            </span>
          )}
        </div>

        {/* Contenido */}
        <div className="flex flex-1 flex-col p-4">
          <h3 className="line-clamp-2 font-display text-base font-bold leading-snug text-[#F3F4F6] transition-colors group-hover:text-white">
            {deal.title}
          </h3>

          {/* Metadatos limpios sin cápsulas */}
          <p className="mt-1 truncate text-xs text-[#9CA3AF]">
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

          {/* Insignias clave solicitadas */}
          {(deal.isPlayAnywhere || deal.isGamePass || deal.isHistoricalLow) && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {deal.isPlayAnywhere && (
                <span className="inline-flex items-center gap-1 rounded border border-[#06B6D4]/40 bg-[#06B6D4]/12 px-2 py-0.5 text-[11px] font-semibold text-[#22D3EE] whitespace-nowrap">
                  <Gamepad2 className="h-3 w-3" aria-hidden="true" />
                  <Monitor className="h-3 w-3" aria-hidden="true" />
                  <span>Play Anywhere</span>
                </span>
              )}

              {deal.isGamePass && (
                <span className="inline-flex items-center rounded border border-[#22C55E]/35 bg-[#107C10]/20 px-2 py-0.5 text-[11px] font-semibold text-[#86EFAC] whitespace-nowrap">
                  Game Pass
                </span>
              )}

              {deal.isHistoricalLow && (
                <span className="inline-flex items-center gap-1 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-2 py-0.5 text-[11px] font-semibold text-[#FCD34D] whitespace-nowrap">
                  <Trophy className="h-3 w-3" aria-hidden="true" />
                  <span>Mínimo histórico</span>
                </span>
              )}
            </div>
          )}

          {/* Bloque de precios alineado en la base */}
          <div className="mt-auto pt-4">
            <div className="flex items-end justify-between gap-2 border-t border-[#262B36] pt-3">
              <div>
                {deal.isFree ? (
                  <>
                    <div className="flex items-baseline gap-2">
                      <span className="font-display text-lg font-bold tracking-tight text-[#22D3EE]">
                        Gratis
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#6B7280]">
                      Juego gratuito
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono text-lg font-bold tracking-tight text-[#F3F4F6] tabular-nums">
                        {formatMxnCompact(deal.currentPrice)}
                      </span>
                      <span className="font-mono text-[11px] font-medium text-[#9CA3AF]">
                        {deal.currency}
                      </span>
                    </div>

                    {isDiscounted ? (
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-mono text-xs text-[#6B7280] line-through tabular-nums">
                          {formatMxnCompact(deal.basePrice)} {deal.currency}
                        </span>
                        {deal.requiresGamePassForDeal && (
                          <span className="text-[11px] font-semibold text-[#86EFAC]">
                            con Game Pass
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="mt-0.5 text-xs text-[#6B7280]">
                        Precio base
                      </p>
                    )}
                  </>
                )}
              </div>

              <div className="text-right">
                {deal.isFree ? (
                  <p className="text-[11px] text-[#6B7280]">Xbox + PC</p>
                ) : isDiscounted && deal.dealEndsAt ? (
                  <p className="text-[11px] text-[#9CA3AF] tabular-nums">
                    Hasta {formatShortChartDate(deal.dealEndsAt)}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#6B7280] tabular-nums">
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
