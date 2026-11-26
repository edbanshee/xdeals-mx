import { useEffect } from 'react';
import {
  Calendar,
  ExternalLink,
  Gamepad2,
  Monitor,
  Trophy,
  X,
} from 'lucide-react';
import type { GameDeal } from '../types/deals';
import {
  formatMxn,
  formatSpanishDate,
} from '../services/dataService';
import { GameCover } from './GameCover';
import { PriceHistoryChart } from './PriceHistoryChart';

interface GameDetailDrawerProps {
  deal: GameDeal | null;
  onClose: () => void;
}

export function GameDetailDrawer({ deal, onClose }: GameDetailDrawerProps) {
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

  if (!deal) return null;

  const isDiscounted = deal.discountPercent > 0 && deal.currentPrice < deal.basePrice;
  const savings = Math.max(0, deal.basePrice - deal.currentPrice);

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
            {isDiscounted && (
              <span className="absolute right-3 top-3 rounded-md bg-[#107C10] px-2.5 py-1 font-mono text-sm font-bold text-white shadow-md tabular-nums">
                -{deal.discountPercent}%
              </span>
            )}
          </div>

          {/* Insignias activas + botón externo Xbox Store */}
          <div className="space-y-4">
            {(deal.isPlayAnywhere || deal.isGamePass || deal.isHistoricalLow) && (
              <div className="flex flex-wrap items-center gap-2">
                {deal.isPlayAnywhere && (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#06B6D4]/45 bg-[#06B6D4]/15 px-2.5 py-1 text-xs font-semibold text-[#22D3EE]">
                    <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Xbox Play Anywhere</span>
                  </span>
                )}
                {deal.isGamePass && (
                  <span className="inline-flex items-center rounded-md border border-[#22C55E]/40 bg-[#107C10]/20 px-2.5 py-1 text-xs font-semibold text-[#86EFAC]">
                    Incluido en Game Pass
                  </span>
                )}
                {deal.isHistoricalLow && (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#F59E0B]/45 bg-[#F59E0B]/15 px-2.5 py-1 text-xs font-semibold text-[#FCD34D]">
                    <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mínimo histórico</span>
                  </span>
                )}
              </div>
            )}

            {/* Explicación breve de Play Anywhere (solo si aplica) */}
            {deal.isPlayAnywhere && (
              <div className="rounded-xl border border-[#06B6D4]/30 bg-[#06B6D4]/8 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#22D3EE]">
                  <Gamepad2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Compatible con Xbox Play Anywhere</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#D1D5DB]">
                  Al comprar este título digital una sola vez en Xbox Store
                  México, podrás jugarlo tanto en consolas Xbox como en PC con
                  Windows, manteniendo sincronizados tus avances, complementos y
                  logros sin costo adicional.
                </p>
              </div>
            )}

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

              {isDiscounted && deal.dealEndsAt && (
                <div className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#262B36] bg-[#0F1115] px-3.5 py-2.5 text-xs text-[#9CA3AF] tabular-nums">
                  <Calendar className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden="true" />
                  <span>Oferta hasta {formatSpanishDate(deal.dealEndsAt)}</span>
                </div>
              )}
            </div>
          </div>

          {/* 3 KPIs: Precio actual, Precio base y Mínimo histórico */}
          <section aria-label="Resumen de precios">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#262B36] bg-[#0F1115] p-3.5">
                <p className="text-xs text-[#9CA3AF]">Precio actual</p>
                <p className="mt-1.5 font-mono text-lg font-bold text-[#22C55E] tabular-nums">
                  {formatMxn(deal.currentPrice)}
                </p>
                {savings > 0 ? (
                  <p className="mt-1 text-[11px] text-[#86EFAC] tabular-nums">
                    Ahorras {formatMxn(savings)}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-[#6B7280]">Sin descuento</p>
                )}
              </div>

              <div className="rounded-xl border border-[#262B36] bg-[#0F1115] p-3.5">
                <p className="text-xs text-[#9CA3AF]">Precio base</p>
                <p className="mt-1.5 font-mono text-lg font-bold text-[#F3F4F6] tabular-nums">
                  {formatMxn(deal.basePrice)}
                </p>
                <p className="mt-1 text-[11px] text-[#6B7280]">
                  Lista oficial MX
                </p>
              </div>

              <div className="rounded-xl border border-[#262B36] bg-[#0F1115] p-3.5">
                <p className="text-xs text-[#9CA3AF]">Mínimo histórico</p>
                <p className="mt-1.5 font-mono text-lg font-bold text-[#FCD34D] tabular-nums">
                  {formatMxn(deal.lowestPrice)}
                </p>
                <p className="mt-1 text-[11px] text-[#9CA3AF]">
                  {deal.isHistoricalLow
                    ? 'Igualado hoy'
                    : 'Mejor precio registrado'}
                </p>
              </div>
            </div>
          </section>

          {/* Gráfica escalonada de historial de precios */}
          <section
            aria-label="Historial de precios"
            className="rounded-xl border border-[#262B36] bg-[#0F1115] p-4"
          >
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#F3F4F6]">
                Historial de precios (MXN)
              </h3>
              <span className="text-[11px] text-[#9CA3AF] tabular-nums">
                {deal.priceHistory.length}{' '}
                {deal.priceHistory.length === 1 ? 'registro' : 'registros'}
              </span>
            </div>

            <PriceHistoryChart
              history={deal.priceHistory}
              basePrice={deal.basePrice}
              currentPrice={deal.currentPrice}
              lowestPrice={deal.lowestPrice}
            />
          </section>
        </div>
      </aside>
    </div>
  );
}
