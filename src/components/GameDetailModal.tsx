import { useEffect, useState, type FormEvent } from 'react';
import {
  BadgeCheck,
  Ban,
  Bookmark,
  Calendar,
  Check,
  ExternalLink,
  HelpCircle,
  Layers,
  Loader2,
  LogIn,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import { useCuration } from '../contexts/CurationContext';
import { useUserLists } from '../contexts/UserListsContext';
import { sanitizeProductId } from '../services/listsService';
import {
  CURATION_NOTE_MAX,
  CURATION_PRESETS,
  deriveCurationStatus,
  getCurationBadgeMeta,
  type CurationPresetId,
} from '../types/curation';
import type { GameDeal, PricePoint } from '../types/deals';
import {
  fetchPriceHistoryForListing,
  formatMxn,
  formatSpanishDate,
} from '../services/dataService';
import { LIST_ACCENT_META, LIST_NAME_MAX } from '../types/lists';
import { getHandheldMeta } from '../utils/handheld';
import { CurationBadge, CurationStatusIcon } from './CurationBadge';
import { GameCover } from './GameCover';
import { HandheldBadge, HandheldStatusIcon } from './HandheldBadge';
import { PriceHistoryChart } from './PriceHistoryChart';

interface GameDetailModalProps {
  deal: GameDeal | null;
  onClose: () => void;
}

export function GameDetailModal({ deal, onClose }: GameDetailModalProps) {
  const {
    user,
    isSigningIn,
    lists,
    productToListIds,
    pendingKeys,
    signInWithGoogle,
    toggleGameInList,
    createList,
  } = useUserLists();

  const {
    isAdmin,
    getCuration,
    saveCuration,
    resetCuration,
    pendingProductIds,
  } = useCuration();

  const [historyPoints, setHistoryPoints] = useState<PricePoint[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [isCreatingList, setIsCreatingList] = useState(false);

  // Estado del editor rápido de curación (solo admin)
  const [draftCrossBuy, setDraftCrossBuy] = useState(true);
  const [draftCrossSave, setDraftCrossSave] = useState(true);
  const [draftSharedAch, setDraftSharedAch] = useState(true);
  const [draftNote, setDraftNote] = useState('');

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
    setNewListName('');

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

  const activeCuration = deal ? getCuration(deal.storeProductId) : undefined;

  useEffect(() => {
    if (!deal) return;
    if (activeCuration) {
      setDraftCrossBuy(activeCuration.crossBuy);
      setDraftCrossSave(activeCuration.crossSave);
      setDraftSharedAch(activeCuration.sharedAchievements);
      setDraftNote(activeCuration.note);
    } else {
      setDraftCrossBuy(true);
      setDraftCrossSave(true);
      setDraftSharedAch(true);
      setDraftNote('');
    }
  }, [deal, activeCuration]);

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
  const curationMeta = getCurationBadgeMeta(activeCuration);
  const cleanProductId = sanitizeProductId(deal.storeProductId);
  const isSavingCuration = pendingProductIds.has(cleanProductId);
  const memberListIds = productToListIds.get(cleanProductId);

  const draftDerivedStatus = deriveCurationStatus({
    crossBuy: draftCrossBuy,
    crossSave: draftCrossSave,
    sharedAchievements: draftSharedAch,
  });

  const handleApplyPreset = async (presetId: CurationPresetId) => {
    const preset = CURATION_PRESETS[presetId];
    setDraftCrossBuy(preset.flags.crossBuy);
    setDraftCrossSave(preset.flags.crossSave);
    setDraftSharedAch(preset.flags.sharedAchievements);

    const ok = await saveCuration({
      productId: cleanProductId,
      titleSnapshot: deal.title,
      crossBuy: preset.flags.crossBuy,
      crossSave: preset.flags.crossSave,
      sharedAchievements: preset.flags.sharedAchievements,
      note: draftNote,
    });
    if (ok && presetId === 'excluded') {
      onClose();
    }
  };

  const handleSaveCustomCuration = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await saveCuration({
      productId: cleanProductId,
      titleSnapshot: deal.title,
      crossBuy: draftCrossBuy,
      crossSave: draftCrossSave,
      sharedAchievements: draftSharedAch,
      note: draftNote,
    });
    if (ok && draftDerivedStatus === 'excluded') {
      onClose();
    }
  };

  const handleQuickCreateList = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed || isCreatingList) return;
    setIsCreatingList(true);
    const id = await createList(
      { name: trimmed, accent: 'blue', systemKind: 'custom' },
      { productId: cleanProductId, title: deal.title }
    );
    setIsCreatingList(false);
    if (id) {
      setNewListName('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-game-title"
    >
      {/* Fondo oscurecido */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal ancho centrado de 2 columnas */}
      <div className="relative z-10 flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#2B303B] bg-[#1A1D22] shadow-2xl sm:max-h-[92vh]">
        {/* Encabezado */}
        <div className="flex items-center justify-between gap-3 border-b border-[#2B303B] px-3.5 py-3 sm:gap-4 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2
              id="modal-game-title"
              className="truncate font-display text-base font-bold text-[#F2F4F7] sm:text-xl"
            >
              {deal.title}
            </h2>
            <p className="mt-0.5 truncate text-[11px] text-[#A3AAB5] sm:text-xs">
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
            aria-label="Cerrar detalle del juego"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#2B303B] bg-[#22262E] text-[#A3AAB5] transition-colors hover:border-[#3A404E] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Cuerpo en 2 columnas */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Columna izquierda: Portada, insignias, CTA, listas y compatibilidad */}
            <div className="space-y-4 lg:col-span-5">
              {/* Portada */}
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-[#2B303B] bg-[#121417]">
                <GameCover
                  src={deal.coverUrl}
                  title={deal.title}
                  publisher={deal.publisher}
                />
                {deal.bestDiscountPercent > 0 && (
                  <span className="absolute right-3 top-3 rounded-md bg-[#107C10] px-2.5 py-1 text-sm font-bold text-white shadow-md tabular-nums">
                    -{deal.bestDiscountPercent}%
                  </span>
                )}
              </div>

              {/* Etiquetas suaves sin borde */}
              <div className="flex flex-wrap items-center gap-1.5">
                <CurationBadge curation={activeCuration} size="md" />
                <HandheldBadge
                  status={deal.handheldCompatibility}
                  size="md"
                  showOfficialLabel
                />
                {deal.isGamePass && (
                  <span className="inline-flex items-center rounded-md bg-[#1D2C24] px-2.5 py-1 text-xs font-medium text-[#78C894]">
                    Incluido en Game Pass
                  </span>
                )}
                {hasGpDeal && (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[#1D2C24] px-2.5 py-1 text-xs font-medium text-[#78C894]">
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Oferta con Game Pass</span>
                  </span>
                )}
                {deal.isHistoricalLow && (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[#2D271C] px-2.5 py-1 text-xs font-medium text-[#DFB76A]">
                    <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mínimo histórico público</span>
                  </span>
                )}
                {deal.isGamePassHistoricalLow && (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[#1D2C24] px-2.5 py-1 text-xs font-medium text-[#78C894]">
                    <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mínimo histórico con Game Pass</span>
                  </span>
                )}
              </div>

              {/* Botón principal externo + fecha de vigencia */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <a
                  href={deal.storeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#107C10] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#158A15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
                >
                  <span>Ver en Xbox Store</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>

                {deal.bestDiscountPercent > 0 && activeDealEnd && (
                  <div className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#2B303B] bg-[#20242C] px-3 text-xs text-[#A3AAB5] tabular-nums">
                    <Calendar
                      className="h-3.5 w-3.5 text-[#78C894]"
                      aria-hidden="true"
                    />
                    <span>Hasta {formatSpanishDate(activeDealEnd)}</span>
                  </div>
                )}
              </div>

              {/* Bloque dedicado: Tus listas */}
              <div className="rounded-xl border border-[#2B303B] bg-[#14171C] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F2F4F7]">
                    <Bookmark
                      className="h-3.5 w-3.5 text-[#7EAAD8]"
                      aria-hidden="true"
                    />
                    <span>Tus listas</span>
                  </div>
                  {user && memberListIds && memberListIds.size > 0 && (
                    <span className="text-[11px] text-[#78C894] tabular-nums">
                      En {memberListIds.size}{' '}
                      {memberListIds.size === 1 ? 'lista' : 'listas'}
                    </span>
                  )}
                </div>

                {!user ? (
                  <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-[#A3AAB5]">
                      Inicia sesión con Google para guardar este juego.
                    </p>
                    <button
                      type="button"
                      disabled={isSigningIn}
                      onClick={() => {
                        void signInWithGoogle();
                      }}
                      className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#22262E] px-3 text-xs font-semibold text-[#F2F4F7] transition-colors hover:bg-[#2B303B] disabled:opacity-60"
                    >
                      {isSigningIn ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#78C894]" />
                      ) : (
                        <LogIn
                          className="h-3.5 w-3.5 text-[#78C894]"
                          aria-hidden="true"
                        />
                      )}
                      <span>Google</span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {lists.map((list) => {
                        const checked = memberListIds?.has(list.id) ?? false;
                        const pendingKey = `${list.id}__${cleanProductId}`;
                        const isPending = pendingKeys.has(pendingKey);
                        const accentMeta = LIST_ACCENT_META[list.accent];

                        return (
                          <button
                            key={list.id}
                            type="button"
                            disabled={isPending}
                            aria-pressed={checked}
                            onClick={() =>
                              toggleGameInList(list.id, {
                                productId: cleanProductId,
                                title: deal.title,
                              })
                            }
                            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] ${
                              checked
                                ? `${accentMeta.softBgClass} ${accentMeta.softTextClass}`
                                : 'bg-[#22262E] text-[#D1D5DB] hover:bg-[#2B303B] hover:text-white'
                            }`}
                          >
                            {isPending ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : checked ? (
                              <Check className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <span
                                className={`h-2 w-2 rounded-full ${accentMeta.dotClass}`}
                                aria-hidden="true"
                              />
                            )}
                            <span className="max-w-[150px] truncate">
                              {list.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <form
                      onSubmit={handleQuickCreateList}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        maxLength={LIST_NAME_MAX}
                        value={newListName}
                        onChange={(e) => setNewListName(e.target.value)}
                        placeholder="Crear lista y agregar juego..."
                        aria-label="Crear nueva lista y agregar este juego"
                        className="h-8 min-w-0 flex-1 rounded-lg border border-[#2B303B] bg-[#1A1D22] px-2.5 text-xs text-[#F2F4F7] placeholder-[#747C89] focus:border-[#78C894] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!newListName.trim() || isCreatingList}
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#22262E] px-2.5 text-xs font-semibold text-[#F2F4F7] transition-colors hover:bg-[#2B303B] disabled:opacity-40"
                      >
                        {isCreatingList ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus
                            className="h-3.5 w-3.5 text-[#78C894]"
                            aria-hidden="true"
                          />
                        )}
                        <span>Crear</span>
                      </button>
                    </form>
                  </div>
                )}
              </div>

              {/* Bloque dedicado: Compatibilidad portátil (ROG Xbox Ally / PC Handheld) */}
              <div
                className={`rounded-xl border p-3.5 ${handheldMeta.drawerContainerClasses}`}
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
                  <span className="text-[11px] font-medium text-[#8C94A3]">
                    PC Handheld · ROG Xbox Ally
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#C9CFD9]">
                  {handheldMeta.drawerDescription}
                </p>
              </div>

              {/* Bloque dedicado: Verificación Xbox Play Anywhere */}
              <div
                className={`rounded-xl border p-3.5 ${curationMeta.panelClasses}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    className={`flex items-center gap-2 text-xs font-semibold ${curationMeta.titleClasses}`}
                  >
                    <CurationStatusIcon
                      status={curationMeta.effectiveStatus}
                      className="h-4 w-4 shrink-0"
                    />
                    <span>{curationMeta.fullLabel}</span>
                  </div>
                  <span className="text-[11px] font-medium text-[#8C94A3]">
                    Xbox + PC
                  </span>
                </div>

                {/* Matriz de los 3 pilares Play Anywhere */}
                <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                  {(
                    [
                      {
                        label: 'Cross-Buy',
                        value: activeCuration
                          ? activeCuration.crossBuy
                          : null,
                      },
                      {
                        label: 'Cross-Save',
                        value: activeCuration
                          ? activeCuration.crossSave
                          : null,
                      },
                      {
                        label: 'Logros',
                        value: activeCuration
                          ? activeCuration.sharedAchievements
                          : null,
                      },
                    ] as const
                  ).map((pillar) => (
                    <div
                      key={pillar.label}
                      className="flex flex-col items-center justify-center rounded-lg bg-[#14171C]/80 px-2 py-2 text-center"
                    >
                      <span className="text-[10px] font-medium text-[#9AA2B0]">
                        {pillar.label}
                      </span>
                      <span
                        className={`mt-1 inline-flex items-center gap-1 text-[11px] font-semibold ${
                          pillar.value === true
                            ? 'text-[#78C894]'
                            : pillar.value === false
                              ? 'text-[#DF8E92]'
                              : 'text-[#9AA2B0]'
                        }`}
                      >
                        {pillar.value === true ? (
                          <>
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>Sí</span>
                          </>
                        ) : pillar.value === false ? (
                          <>
                            <X className="h-3 w-3" aria-hidden="true" />
                            <span>No</span>
                          </>
                        ) : (
                          <>
                            <HelpCircle
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            <span>Sin comp.</span>
                          </>
                        )}
                      </span>
                    </div>
                  ))}
                </div>

                <p className="mt-2 text-xs leading-relaxed text-[#C9CFD9]">
                  {curationMeta.description}
                </p>

                {activeCuration?.note && (
                  <p className="mt-2 rounded-lg bg-[#14171C]/90 px-2.5 py-2 text-xs leading-relaxed text-[#E5E7EB]">
                    <span className="font-semibold text-[#A3AAB5]">Nota: </span>
                    {activeCuration.note}
                  </p>
                )}
              </div>

              {/* Editor rápido de curación (visible solo para el administrador) */}
              {isAdmin && (
                <form
                  onSubmit={handleSaveCustomCuration}
                  className="rounded-xl border border-[#2B303B] bg-[#14171C] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F2F4F7]">
                      <ShieldCheck
                        className="h-3.5 w-3.5 text-[#78C894]"
                        aria-hidden="true"
                      />
                      <span>Curación rápida (Admin)</span>
                    </div>
                    <span className="font-mono text-[10px] text-[#747C89]">
                      {cleanProductId}
                    </span>
                  </div>

                  {/* Atajos de 1 clic */}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={isSavingCuration}
                      onClick={() => void handleApplyPreset('verified')}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-[#1D2C24] px-2 text-[11px] font-medium text-[#78C894] transition-colors hover:bg-[#24392E] disabled:opacity-50"
                    >
                      <BadgeCheck className="h-3 w-3" />
                      <span>Verificado</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSavingCuration}
                      onClick={() => void handleApplyPreset('only_cross_buy')}
                      className="inline-flex h-7 items-center rounded-md bg-[#2D271C] px-2 text-[11px] font-medium text-[#DFB76A] transition-colors hover:bg-[#3A3224] disabled:opacity-50"
                    >
                      Solo Cross-Buy
                    </button>
                    <button
                      type="button"
                      disabled={isSavingCuration}
                      onClick={() => void handleApplyPreset('only_cross_save')}
                      className="inline-flex h-7 items-center rounded-md bg-[#1E2733] px-2 text-[11px] font-medium text-[#8DB4E2] transition-colors hover:bg-[#263242] disabled:opacity-50"
                    >
                      Solo Cross-Save
                    </button>
                    <button
                      type="button"
                      disabled={isSavingCuration}
                      onClick={() =>
                        void handleApplyPreset('no_shared_achievements')
                      }
                      className="inline-flex h-7 items-center rounded-md bg-[#2E2023] px-2 text-[11px] font-medium text-[#DF8E92] transition-colors hover:bg-[#3A272B] disabled:opacity-50"
                    >
                      Sin logros
                    </button>
                    <button
                      type="button"
                      disabled={isSavingCuration}
                      onClick={() => void handleApplyPreset('excluded')}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-[#3A2226] px-2 text-[11px] font-semibold text-[#F0A3A7] transition-colors hover:bg-[#492A2F] disabled:opacity-50"
                    >
                      <Ban className="h-3 w-3" />
                      <span>Descartar</span>
                    </button>
                  </div>

                  {/* Interruptores individuales */}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {[
                      {
                        label: 'Cross-Buy',
                        checked: draftCrossBuy,
                        disabled: false,
                        toggle: () => setDraftCrossBuy((v) => !v),
                      },
                      {
                        label: 'Cross-Save',
                        checked: draftCrossSave,
                        disabled: false,
                        toggle: () => setDraftCrossSave((v) => !v),
                      },
                      {
                        label: 'Logros compartidos',
                        checked:
                          !draftCrossBuy && !draftCrossSave
                            ? false
                            : draftSharedAch,
                        disabled: !draftCrossBuy && !draftCrossSave,
                        toggle: () => setDraftSharedAch((v) => !v),
                      },
                    ].map((flag) => (
                      <button
                        key={flag.label}
                        type="button"
                        disabled={flag.disabled || isSavingCuration}
                        aria-pressed={flag.checked}
                        onClick={flag.toggle}
                        className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors disabled:opacity-40 ${
                          flag.checked
                            ? 'bg-[#222B26] text-[#78C894]'
                            : 'bg-[#22262E] text-[#9AA2B0] hover:text-white'
                        }`}
                      >
                        {flag.checked ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <X className="h-3 w-3 text-[#DF8E92]" />
                        )}
                        <span>{flag.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Nota pública */}
                  <div className="mt-2.5">
                    <input
                      type="text"
                      maxLength={CURATION_NOTE_MAX}
                      value={draftNote}
                      onChange={(e) => setDraftNote(e.target.value)}
                      placeholder="Nota pública breve (opcional)..."
                      aria-label="Nota pública de verificación Play Anywhere"
                      className="h-8 w-full rounded-lg border border-[#2B303B] bg-[#1A1D22] px-2.5 text-xs text-[#F2F4F7] placeholder-[#747C89] focus:border-[#78C894] focus:outline-none"
                    />
                  </div>

                  {/* Acciones Guardar / Restablecer */}
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    {activeCuration ? (
                      <button
                        type="button"
                        disabled={isSavingCuration}
                        onClick={() =>
                          void resetCuration(cleanProductId, deal.title)
                        }
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#22262E] px-2.5 text-xs font-medium text-[#A3AAB5] transition-colors hover:bg-[#2B303B] hover:text-white disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Sin comprobar</span>
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#747C89]">
                        {draftNote.length}/{CURATION_NOTE_MAX}
                      </span>
                    )}

                    <button
                      type="submit"
                      disabled={isSavingCuration}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#107C10] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#158A15] disabled:opacity-50"
                    >
                      {isSavingCuration ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      <span>Guardar curación</span>
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Columna derecha: Precios comparados + Gráfica de historial */}
            <div className="space-y-4 lg:col-span-7">
              {/* Aviso contextual si la oferta requiere Game Pass */}
              {hasGpDeal && deal.gamePassPrice !== null && (
                <div className="rounded-xl bg-[#1D2C24] p-3.5">
                  <p className="text-xs leading-relaxed text-[#D8E8DE]">
                    Descuento exclusivo para suscriptores de{' '}
                    <span className="font-semibold text-white">
                      Xbox Game Pass
                    </span>{' '}
                    a{' '}
                    <span className="font-semibold text-[#78C894] tabular-nums">
                      {formatMxn(deal.gamePassPrice)}
                    </span>
                    . Sin suscripción, el precio público actual es{' '}
                    <span className="font-semibold text-white tabular-nums">
                      {formatMxn(deal.currentPrice)}
                    </span>
                    .
                  </p>
                </div>
              )}

              {/* Resumen de precios o disponibilidad */}
              {isComingSoon || isBundleOnly ? (
                <section
                  aria-label="Disponibilidad en tienda"
                  className="rounded-xl border border-[#2B303B] bg-[#14171C] p-5"
                >
                  <p className="font-display text-sm font-bold text-[#F2F4F7]">
                    {isComingSoon
                      ? 'Próximamente en Xbox México'
                      : 'No disponible por separado'}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#A3AAB5]">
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
                    <div className="rounded-xl border border-[#2B303B] bg-[#14171C] p-3.5">
                      <p className="text-xs text-[#A3AAB5]">
                        Precio público actual
                      </p>
                      <p
                        className={`mt-1.5 font-display text-lg font-bold tabular-nums ${
                          isFree ? 'text-[#7EAAD8]' : 'text-[#78C894]'
                        }`}
                      >
                        {isFree ? 'Gratis' : formatMxn(deal.currentPrice)}
                      </p>
                      {isFree ? (
                        <p className="mt-1 text-[11px] text-[#747C89]">
                          Descarga sin costo
                        </p>
                      ) : publicSavings > 0 ? (
                        <p className="mt-1 text-[11px] text-[#78C894] tabular-nums">
                          Ahorras {formatMxn(publicSavings)} (-
                          {deal.discountPercent}%)
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-[#747C89] tabular-nums">
                          Lista oficial: {formatMxn(deal.basePrice)}
                        </p>
                      )}
                    </div>

                    {/* Precio con Game Pass */}
                    {hasAnyGpPricingInfo && (
                      <div className="rounded-xl border border-[#2B303B] bg-[#14171C] p-3.5">
                        <p className="text-xs text-[#7EAAD8]">
                          Precio con Game Pass
                        </p>
                        <p className="mt-1.5 font-display text-lg font-bold text-[#7EAAD8] tabular-nums">
                          {hasGpDeal && deal.gamePassPrice !== null
                            ? formatMxn(deal.gamePassPrice)
                            : 'Sin oferta GP hoy'}
                        </p>
                        {hasGpDeal && gpSavings > 0 ? (
                          <p className="mt-1 text-[11px] text-[#78C894] tabular-nums">
                            Ahorras {formatMxn(gpSavings)} (-
                            {deal.gamePassDiscountPercent}%)
                          </p>
                        ) : (
                          <p className="mt-1 text-[11px] text-[#747C89]">
                            Aplica el precio público vigente
                          </p>
                        )}
                      </div>
                    )}

                    {/* Precio base (cuando no hay oferta GP) */}
                    {!hasAnyGpPricingInfo && (
                      <div className="rounded-xl border border-[#2B303B] bg-[#14171C] p-3.5">
                        <p className="text-xs text-[#A3AAB5]">Precio base</p>
                        <p className="mt-1.5 font-display text-lg font-bold text-[#F2F4F7] tabular-nums">
                          {isFree ? 'Gratis' : formatMxn(deal.basePrice)}
                        </p>
                        <p className="mt-1 text-[11px] text-[#747C89]">
                          Lista oficial MX
                        </p>
                      </div>
                    )}

                    {/* Mínimo histórico público */}
                    <div className="rounded-xl border border-[#2B303B] bg-[#14171C] p-3.5">
                      <p className="text-xs text-[#A3AAB5]">
                        Mínimo histórico público
                      </p>
                      <p className="mt-1.5 font-display text-lg font-bold text-[#DFB76A] tabular-nums">
                        {isFree ? 'Gratis' : formatMxn(deal.lowestPrice)}
                      </p>
                      <p className="mt-1 text-[11px] text-[#A3AAB5]">
                        {isFree
                          ? 'Siempre gratuito'
                          : deal.isHistoricalLow
                            ? 'Igualado hoy'
                            : 'Mejor precio sin suscripción'}
                      </p>
                    </div>

                    {/* Mínimo histórico con Game Pass */}
                    {hasAnyGpPricingInfo && (
                      <div className="rounded-xl border border-[#2B303B] bg-[#14171C] p-3.5">
                        <p className="text-xs text-[#A3AAB5]">
                          Mínimo histórico Game Pass
                        </p>
                        <p className="mt-1.5 font-display text-lg font-bold text-[#78C894] tabular-nums">
                          {deal.lowestGamePassPrice !== null
                            ? formatMxn(deal.lowestGamePassPrice)
                            : 'Sin registro'}
                        </p>
                        <p className="mt-1 text-[11px] text-[#A3AAB5]">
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
                  className="rounded-xl border border-[#2B303B] bg-[#14171C] p-4"
                >
                  <div className="mb-3 flex items-baseline justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-[#F2F4F7]">
                      Historial de precios (MXN)
                    </h3>
                    <span className="text-[11px] text-[#A3AAB5] tabular-nums">
                      {isLoadingHistory
                        ? 'Cargando historial…'
                        : `${historyPoints.length} ${
                            historyPoints.length === 1
                              ? 'registro'
                              : 'registros'
                          }`}
                    </span>
                  </div>

                  {isLoadingHistory ? (
                    <div className="flex h-72 items-center justify-center rounded-lg border border-[#2B303B]/60 bg-[#1A1D22]/40">
                      <div className="space-y-2 text-center">
                        <div className="mx-auto h-5 w-36 animate-pulse rounded bg-[#2B303B]" />
                        <div className="mx-auto h-3 w-48 animate-pulse rounded bg-[#2B303B]/60" />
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
                      heightClass="h-72"
                    />
                  )}
                </section>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
