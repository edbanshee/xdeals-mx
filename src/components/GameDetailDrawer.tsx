import { useEffect, useState } from 'react';
import {
  Calendar,
  ExternalLink,
  Gamepad2,
  Layers,
  Monitor,
  Trophy,
  X,
} from 'lucide-react';
import type { GameDeal, PricePoint } from '../types/deals';
import {
  fetchPriceHistoryForListing,
  formatMxn,
  formatSpanishDate,
} from '../services/dataService';
import { GameCover } from './GameCover';
import { HandheldBadge, HandheldStatusIcon } from './HandheldBadge';
import { PriceHistoryChart } from './PriceHistoryChart';
import { getHandheldMeta } from '../utils/handheld';

interface GameDetailDrawerProps {
  deal: GameDeal | null;
  onClose: () => void;
}

export function GameDetailDrawer({ deal, onClose }: GameDetailDrawerProps) {
  const [historyPoints, setHistoryPoints] = useState<PricePoint[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  useEffect(() => {
    if (!deal) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [deal, onClose]);

  useEffect(() => {
    if (!deal) return;

    let isMounted = true;
    setHistoryPoints(deal.priceHistory);

    if (deal.priceHistoryLoaded || deal.availabilityStatus !== 'available') {
      setIsLoadingHistory(false);
      return;
    }

    setIsLoadingHistory(true);
    fetchPriceHistoryForListing(deal)
      .then((points) => {
        if (!isMounted) return;
        setHistoryPoints(points);
      })
      .finally(() => {
        if (isMounted) setIsLoadingHistory(false);
      });

    return () => {
      isMounted = false;
    };
  }, [deal]);

  if (!deal) return null;

  const isAvailable = deal.availabilityStatus === 'available';
  const isFree = deal.availabilityStatus === 'free';
  const isComingSoon = deal.availabilityStatus === 'coming_soon';
  const isBundleOnly = deal.availabilityStatus === 'bundle_only';

  const hasGpDeal =
    isAvailable &&
    deal.hasExclusiveGamePassDeal &&
    deal.gamePassPrice !== null;
  const hasAnyGpPricingInfo =
    hasGpDeal || deal.lowestGamePassPrice !== null;

  const publicSavings = isAvailable
    ? Math.max(0, deal.basePrice - deal.currentPrice)
    : 0;
  const gpSavings =
    hasGpDeal && deal.gamePassPrice !== null
      ? Math.max(0, deal.basePrice - deal.gamePassPrice)
      : 0;

  const activeDealEnd = hasGpDeal
    ? deal.gamePassDealEndsAt || deal.dealEndsAt
    : deal.dealEndsAt;

  const handheldMeta = getHandheldMeta(deal.handheldCompatibility);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-game-title"
    >
      {/* Fondo oscurecido */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel lateral derecho */}
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[#262B36] bg-[#181B22] shadow-2xl">
        {/* Encabezado del drawer */}
        <div className="flex items-center justify-between gap-4 border-b border-[#262B36] px-6 py-4">
          <div className="min-w-0">
            <h2
              id="drawer-game-title"
              className="truncate font-display text-lg font-bold text-white"
            >
              {deal.title}
            </h2>
            <p className="mt-0.5 truncate text-xs text-[#9CA3AF]">
              <span>{deal.publisher}</span>
              {deal.releaseDate && (
                <>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>Lanzamiento: {formatSpanishDate(deal.releaseDate)}</span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de detalle"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#262B36] bg-[#0F1115] text-[#9CA3AF] transition-colors hover:border-[#374151] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Cuerpo desplazable */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Portada y distintivos */}
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-[#262B36] bg-[#0F1115]">
            <GameCover
              src={deal.coverUrl}
              title={deal.title}
              publisher={deal.publisher}
            />
            {deal.bestDiscountPercent > 0 && (
              <span className="absolute right-3 top-3 rounded-md bg-[#107C10] px-2.5 py-1 font-mono text-sm font-bold text-white shadow-md tabular-nums">
                -{deal.bestDiscountPercent}%
              </span>
            )}
          </div>

          {/* Insignias activas + botón externo Xbox Store */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {deal.isPlayAnywhere && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#06B6D4]/45 bg-[#06B6D4]/15 px-2.5 py-1 text-xs font-semibold text-[#22D3EE]">
                  <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Xbox Play Anywhere</span>
                </span>
              )}
              <HandheldBadge
                status={deal.handheldCompatibility}
                size="md"
                showOfficialLabel
              />
              {deal.isGamePass && (
                <span className="inline-flex items-center rounded-md border border-[#22C55E]/40 bg-[#107C10]/20 px-2.5 py-1 text-xs font-semibold text-[#86EFAC]">
                  Incluido en Game Pass
                </span>
              )}
              {hasGpDeal && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#22C55E]/40 bg-[#107C10]/20 px-2.5 py-1 text-xs font-semibold text-[#86EFAC]">
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Oferta con Game Pass</span>
                </span>
              )}
              {deal.isHistoricalLow && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#F59E0B]/45 bg-[#F59E0B]/15 px-2.5 py-1 text-xs font-semibold text-[#FCD34D]">
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mínimo histórico público</span>
                </span>
              )}
              {deal.isGamePassHistoricalLow && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#22C55E]/45 bg-[#107C10]/20 px-2.5 py-1 text-xs font-semibold text-[#86EFAC]">
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mínimo histórico con Game Pass</span>
                </span>
              )}
            </div>

            {/* Aviso contextual si la oferta requiere Game Pass */}
            {hasGpDeal && deal.gamePassPrice !== null && (
              <div className="rounded-xl border border-[#22C55E]/30 bg-[#107C10]/12 p-3.5">
                <p className="text-xs leading-relaxed text-[#D1FAE5]">
                  Tiene un descuento exclusivo para suscriptores de{' '}
                  <span className="font-semibold text-white">Xbox Game Pass</span>{' '}
                  a{' '}
                  <span className="font-mono font-semibold text-[#86EFAC] tabular-nums">
                    {formatMxn(deal.gamePassPrice)}
                  </span>
                  . Sin suscripción, el precio público actual es{' '}
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {formatMxn(deal.currentPrice)}
                  </span>
                  .
                </p>
              </div>
            )}

            {/* Explicación breve de Play Anywhere */}
            <div className="rounded-xl border border-[#06B6D4]/30 bg-[#06B6D4]/8 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#22D3EE]">
                <Gamepad2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Compatible con Xbox Play Anywhere</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#D1D5DB]">
                {isFree
                  ? 'Este título gratuito es compatible con Xbox Play Anywhere: puedes jugarlo en consolas Xbox y PC con Windows manteniendo sincronizados tus avances y logros.'
                  : 'Al comprar este título digital una sola vez en Xbox Store México, podrás jugarlo tanto en consolas Xbox como en PC con Windows, manteniendo sincronizados tus avances, complementos y logros sin costo adicional.'}
              </p>
            </div>

            {/* Bloque dedicado de compatibilidad portátil (PC Handheld / ROG Xbox Ally) */}
            <div
              className={`rounded-xl border p-4 ${handheldMeta.drawerContainerClasses}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className={`flex items-center gap-2 text-xs font-semibold ${handheldMeta.drawerTitleClasses}`}
                >
                  <HandheldStatusIcon
                    status={deal.handheldCompatibility}
                    className="h-4 w-4 shrink-0"
                  />
                  <span>{handheldMeta.drawerTitle}</span>
                </div>
                <span className="text-[11px] font-medium text-[#9CA3AF]">
                  PC Handheld · ROG Xbox Ally
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#D1D5DB]">
                {handheldMeta.drawerDescription}
              </p>
            </div>

            {/* Botón principal externo */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <a
                href={deal.storeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#107C10] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#15803D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]"
              >
                <span>Ver en Xbox Store</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>

              {deal.bestDiscountPercent > 0 && activeDealEnd && (
                <div className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#262B36] bg-[#0F1115] px-3.5 py-2.5 text-xs text-[#9CA3AF] tabular-nums">
                  <Calendar
                    className="h-3.5 w-3.5 text-[#22C55E]"
                    aria-hidden="true"
                  />
                  <span>Oferta hasta {formatSpanishDate(activeDealEnd)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Resumen de precios / estado de disponibilidad */}
          {isComingSoon || isBundleOnly ? (
            <section
              aria-label="Disponibilidad en tienda"
              className="rounded-xl border border-[#262B36] bg-[#0F1115] p-4"
            >
              <p className="text-xs font-semibold text-[#F3F4F6]">
                {isComingSoon ? 'Próximamente en Xbox México' : 'No disponible por separado'}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#9CA3AF]">
                {isComingSoon
                  ? deal.releaseDate
                    ? `Este título Play Anywhere todavía no tiene precio individual de venta. Fecha de lanzamiento registrada: ${formatSpanishDate(deal.releaseDate)}.`
                    : 'Este título Play Anywhere todavía no cuenta con precio individual de venta en Xbox Store México.'
                  : 'Este título figura en el catálogo oficial Xbox Play Anywhere pero actualmente no se vende por separado en Xbox México (puede requerir un paquete o suscripción activa).'}
              </p>
            </section>
          ) : (
            <section aria-label="Resumen de precios">
              <div
                className={`grid grid-cols-1 gap-3 ${
                  hasAnyGpPricingInfo ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
                }`}
              >
                {/* Precio público actual */}
                <div className="rounded-xl border border-[#262B36] bg-[#0F1115] p-3.5">
                  <p className="text-xs text-[#9CA3AF]">Precio público actual</p>
                  <p
                    className={`mt-1.5 font-mono text-lg font-bold tabular-nums ${
                      isFree ? 'text-[#22D3EE]' : 'text-[#22C55E]'
                    }`}
                  >
                    {isFree ? 'Gratis' : formatMxn(deal.currentPrice)}
                  </p>
                  {isFree ? (
                    <p className="mt-1 text-[11px] text-[#6B7280]">
                      Descarga sin costo
                    </p>
                  ) : publicSavings > 0 ? (
                    <p className="mt-1 text-[11px] text-[#86EFAC] tabular-nums">
                      Ahorras {formatMxn(publicSavings)} (-{deal.discountPercent}%)
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-[#6B7280]">
                      Lista oficial: {formatMxn(deal.basePrice)}
                    </p>
                  )}
                </div>

                {/* Precio con Game Pass (cuando existe oferta o mínimo histórico GP) */}
                {hasAnyGpPricingInfo && (
                  <div className="rounded-xl border border-[#22C55E]/30 bg-[#0F1115] p-3.5">
                    <p className="text-xs text-[#86EFAC]">Precio con Game Pass</p>
                    <p className="mt-1.5 font-mono text-lg font-bold text-[#22D3EE] tabular-nums">
                      {hasGpDeal && deal.gamePassPrice !== null
                        ? formatMxn(deal.gamePassPrice)
                        : 'Sin oferta GP hoy'}
                    </p>
                    {hasGpDeal && gpSavings > 0 ? (
                      <p className="mt-1 text-[11px] text-[#86EFAC] tabular-nums">
                        Ahorras {formatMxn(gpSavings)} (-
                        {deal.gamePassDiscountPercent}%)
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-[#6B7280]">
                        Aplica el precio público vigente
                      </p>
                    )}
                  </div>
                )}

                {/* Precio base (en modo 3 columnas sin GP deal) */}
                {!hasAnyGpPricingInfo && (
                  <div className="rounded-xl border border-[#262B36] bg-[#0F1115] p-3.5">
                    <p className="text-xs text-[#9CA3AF]">Precio base</p>
                    <p className="mt-1.5 font-mono text-lg font-bold text-[#F3F4F6] tabular-nums">
                      {isFree ? 'Gratis' : formatMxn(deal.basePrice)}
                    </p>
                    <p className="mt-1 text-[11px] text-[#6B7280]">
                      Lista oficial MX
                    </p>
                  </div>
                )}

                {/* Mínimo histórico público */}
                <div className="rounded-xl border border-[#262B36] bg-[#0F1115] p-3.5">
                  <p className="text-xs text-[#9CA3AF]">
                    Mínimo histórico público
                  </p>
                  <p className="mt-1.5 font-mono text-lg font-bold text-[#FCD34D] tabular-nums">
                    {isFree ? 'Gratis' : formatMxn(deal.lowestPrice)}
                  </p>
                  <p className="mt-1 text-[11px] text-[#9CA3AF]">
                    {isFree
                      ? 'Siempre gratuito'
                      : deal.isHistoricalLow
                        ? 'Igualado hoy'
                        : 'Mejor precio sin suscripción'}
                  </p>
                </div>

                {/* Mínimo histórico con Game Pass (independiente) */}
                {hasAnyGpPricingInfo && (
                  <div className="rounded-xl border border-[#262B36] bg-[#0F1115] p-3.5">
                    <p className="text-xs text-[#9CA3AF]">
                      Mínimo histórico Game Pass
                    </p>
                    <p className="mt-1.5 font-mono text-lg font-bold text-[#86EFAC] tabular-nums">
                      {deal.lowestGamePassPrice !== null
                        ? formatMxn(deal.lowestGamePassPrice)
                        : 'Sin registro'}
                    </p>
                    <p className="mt-1 text-[11px] text-[#9CA3AF]">
                      {deal.isGamePassHistoricalLow
                        ? 'Igualado hoy con Game Pass'
                        : 'Mejor oferta exclusiva GP'}
                    </p>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Gráfica escalonada de historial de precios */}
          {isAvailable && (
            <section
              aria-label="Historial de precios"
              className="rounded-xl border border-[#262B36] bg-[#0F1115] p-4"
            >
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#F3F4F6]">
                  Historial de precios (MXN)
                </h3>
                <span className="text-[11px] text-[#9CA3AF] tabular-nums">
                  {isLoadingHistory
                    ? 'Cargando historial…'
                    : `${historyPoints.length} ${
                        historyPoints.length === 1 ? 'registro' : 'registros'
                      }`}
                </span>
              </div>

              {isLoadingHistory ? (
                <div className="flex h-56 items-center justify-center rounded-lg border border-[#262B36]/60 bg-[#181B22]/40">
                  <div className="space-y-2 text-center">
                    <div className="mx-auto h-5 w-36 animate-pulse rounded bg-[#262B36]" />
                    <div className="mx-auto h-3 w-48 animate-pulse rounded bg-[#262B36]/60" />
                  </div>
                </div>
              ) : (
                <PriceHistoryChart
                  history={historyPoints}
                  basePrice={deal.basePrice}
                  currentPrice={deal.currentPrice}
                  lowestPrice={deal.lowestPrice}
                  gamePassPrice={deal.gamePassPrice}
                  lowestGamePassPrice={deal.lowestGamePassPrice}
                />
              )}
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
