import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
  ShieldCheck,
  Square,
  Upload,
  X,
} from 'lucide-react';
import { useCuration } from '../contexts/CurationContext';
import {
  buildCurationsCsv,
  downloadTextFile,
  parseBulkCurationInput,
  type BulkActionMode,
  type BulkCurationOperation,
  type BulkParseResult,
} from '../services/curationService';
import { sanitizeProductId } from '../services/listsService';
import {
  CURATION_NOTE_MAX,
  CURATION_PRESETS,
  deriveCurationStatus,
  type CatalogCuration,
  type CurationPresetId,
} from '../types/curation';
import type { GameDeal } from '../types/deals';
import { CurationBadge } from './CurationBadge';
import { GameCover } from './GameCover';

interface AdminCurationPanelProps {
  isOpen: boolean;
  onClose: () => void;
  allDeals: GameDeal[];
}

type PanelTab =
  | 'unverified'
  | 'all'
  | 'verified'
  | 'partial'
  | 'excluded'
  | 'bulk';

const ROWS_PER_PAGE = 40;

const BULK_ACTION_LABELS: Record<BulkActionMode, string> = {
  excluded: 'Descartar (ni Cross-Buy ni Cross-Save)',
  verified: 'Verificado completo (Cross-Buy + Cross-Save + Logros)',
  only_cross_buy: 'Solo Cross-Buy (sin Cross-Save)',
  only_cross_save: 'Solo Cross-Save (sin Cross-Buy)',
  no_shared_achievements: 'Sin logros compartidos',
  reset_unverified: 'Restablecer a «Sin comprobar»',
};

const BULK_ACTION_SHORT: Record<BulkActionMode, string> = {
  excluded: 'Descartado',
  verified: 'Verificado',
  only_cross_buy: 'Solo Cross-Buy',
  only_cross_save: 'Solo Cross-Save',
  no_shared_achievements: 'Sin logros',
  reset_unverified: 'Sin comprobar',
};

export function AdminCurationPanel({
  isOpen,
  onClose,
  allDeals,
}: AdminCurationPanelProps) {
  const {
    curationsMap,
    curationsList,
    curationsError,
    pendingProductIds,
    saveCuration,
    resetCuration,
    batchApplyCurations,
  } = useCuration();

  const [activeTab, setActiveTab] = useState<PanelTab>('unverified');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Estado para edición detallada en línea de una fila
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [draftCrossBuy, setDraftCrossBuy] = useState(true);
  const [draftCrossSave, setDraftCrossSave] = useState(true);
  const [draftSharedAch, setDraftSharedAch] = useState(true);
  const [draftNote, setDraftNote] = useState('');

  // Estado para carga masiva
  const [bulkRawText, setBulkRawText] = useState('');
  const [bulkDefaultAction, setBulkDefaultAction] =
    useState<BulkActionMode>('excluded');
  const [bulkDefaultNote, setBulkDefaultNote] = useState('');
  const [bulkPreview, setBulkPreview] = useState<BulkParseResult | null>(null);
  const [selectedMatchLines, setSelectedMatchLines] = useState<Set<number>>(
    () => new Set()
  );
  const [resolvedAmbiguous, setResolvedAmbiguous] = useState<
    Record<number, string>
  >({});
  const [isApplyingBulk, setIsApplyingBulk] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{
    processed: number;
    total: number;
  } | null>(null);
  const [bulkDoneSummary, setBulkDoneSummary] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const stats = useMemo(() => {
    let verified = 0;
    let partial = 0;
    let excluded = 0;
    let unverified = 0;

    for (const deal of allDeals) {
      const pid = sanitizeProductId(deal.storeProductId);
      const cur = curationsMap.get(pid);
      if (!cur) unverified++;
      else if (cur.status === 'verified') verified++;
      else if (cur.status === 'partial') partial++;
      else if (cur.status === 'excluded') excluded++;
    }

    return {
      total: allDeals.length,
      unverified,
      verified,
      partial,
      excluded,
    };
  }, [allDeals, curationsMap]);

  const filteredRows = useMemo(() => {
    if (activeTab === 'bulk') return [];
    const q = searchQuery.trim().toLowerCase();

    return allDeals
      .filter((deal) => {
        const pid = sanitizeProductId(deal.storeProductId);
        const cur = curationsMap.get(pid);

        if (activeTab === 'unverified' && cur) return false;
        if (activeTab === 'verified' && cur?.status !== 'verified') return false;
        if (activeTab === 'partial' && cur?.status !== 'partial') return false;
        if (activeTab === 'excluded' && cur?.status !== 'excluded') return false;

        if (q) {
          const inTitle = deal.title.toLowerCase().includes(q);
          const inPublisher = deal.publisher.toLowerCase().includes(q);
          const inId = deal.storeProductId.toLowerCase().includes(q);
          const inNote = cur?.note.toLowerCase().includes(q) ?? false;
          if (!inTitle && !inPublisher && !inId && !inNote) return false;
        }
        return true;
      })
      .sort((a, b) => a.title.localeCompare(b.title, 'es-MX'));
  }, [allDeals, curationsMap, activeTab, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * ROWS_PER_PAGE;
    return filteredRows.slice(start, start + ROWS_PER_PAGE);
  }, [filteredRows, safePage]);

  const totalPendingBulkOps = useMemo(() => {
    if (!bulkPreview) return 0;
    const directCount = bulkPreview.matched.filter((m) =>
      selectedMatchLines.has(m.lineNumber)
    ).length;
    const ambiguousCount = Object.values(resolvedAmbiguous).filter(Boolean).length;
    return directCount + ambiguousCount;
  }, [bulkPreview, selectedMatchLines, resolvedAmbiguous]);

  if (!isOpen) return null;

  const openInlineEditor = (deal: GameDeal, cur?: CatalogCuration) => {
    const pid = sanitizeProductId(deal.storeProductId);
    if (editingProductId === pid) {
      setEditingProductId(null);
      return;
    }
    setEditingProductId(pid);
    setDraftCrossBuy(cur ? cur.crossBuy : true);
    setDraftCrossSave(cur ? cur.crossSave : true);
    setDraftSharedAch(cur ? cur.sharedAchievements : true);
    setDraftNote(cur ? cur.note : '');
  };

  const handleQuickPreset = async (deal: GameDeal, presetId: CurationPresetId) => {
    const preset = CURATION_PRESETS[presetId];
    const pid = sanitizeProductId(deal.storeProductId);
    const existingNote = curationsMap.get(pid)?.note ?? '';
    await saveCuration({
      productId: pid,
      titleSnapshot: deal.title,
      crossBuy: preset.flags.crossBuy,
      crossSave: preset.flags.crossSave,
      sharedAchievements: preset.flags.sharedAchievements,
      note: existingNote,
    });
    if (editingProductId === pid) {
      setEditingProductId(null);
    }
  };

  const handleSaveInline = async (deal: GameDeal) => {
    const pid = sanitizeProductId(deal.storeProductId);
    const ok = await saveCuration({
      productId: pid,
      titleSnapshot: deal.title,
      crossBuy: draftCrossBuy,
      crossSave: draftCrossSave,
      sharedAchievements: draftSharedAch,
      note: draftNote,
    });
    if (ok) {
      setEditingProductId(null);
    }
  };

  const handleCopyId = async (productId: string) => {
    try {
      await navigator.clipboard.writeText(productId);
      setCopiedId(productId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === productId ? null : prev));
      }, 1500);
    } catch {
      // ignorar si el navegador bloquea portapapeles
    }
  };

  const handleExportCsv = () => {
    const csv = buildCurationsCsv(curationsList);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `xplay-curaciones-${stamp}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  const handleExportJson = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `xplay-curaciones-${stamp}.json`,
      JSON.stringify(curationsList, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleAnalyzeBulk = () => {
    setBulkDoneSummary(null);
    const parsed = parseBulkCurationInput(
      bulkRawText,
      bulkDefaultAction,
      bulkDefaultNote,
      allDeals
    );
    setBulkPreview(parsed);
    setSelectedMatchLines(new Set(parsed.matched.map((m) => m.lineNumber)));
    setResolvedAmbiguous({});
  };

  const toggleMatchSelection = (lineNumber: number) => {
    setSelectedMatchLines((prev) => {
      const next = new Set(prev);
      if (next.has(lineNumber)) next.delete(lineNumber);
      else next.add(lineNumber);
      return next;
    });
  };

  const handleExecuteBulk = async () => {
    if (!bulkPreview || isApplyingBulk) return;
    const ops: BulkCurationOperation[] = [];

    for (const m of bulkPreview.matched) {
      if (!selectedMatchLines.has(m.lineNumber)) continue;
      ops.push({
        productId: sanitizeProductId(m.deal.storeProductId),
        titleSnapshot: m.deal.title,
        action: m.action,
        note: m.note,
      });
    }

    for (const amb of bulkPreview.ambiguous) {
      const pickedId = resolvedAmbiguous[amb.lineNumber];
      if (!pickedId) continue;
      const pickedDeal = amb.candidates.find(
        (c) => sanitizeProductId(c.storeProductId) === pickedId
      );
      if (!pickedDeal) continue;
      ops.push({
        productId: pickedId,
        titleSnapshot: pickedDeal.title,
        action: amb.action,
        note: amb.note,
      });
    }

    if (ops.length === 0) return;

    setIsApplyingBulk(true);
    setBulkProgress({ processed: 0, total: ops.length });
    const applied = await batchApplyCurations(ops, (processed, total) => {
      setBulkProgress({ processed, total });
    });
    setIsApplyingBulk(false);
    setBulkProgress(null);

    if (applied > 0) {
      setBulkDoneSummary(
        `Se aplicaron ${applied} ${applied === 1 ? 'cambio' : 'cambios'} en Firestore.`
      );
      setBulkPreview(null);
      setBulkRawText('');
    }
  };

  const draftDerivedStatus = deriveCurationStatus({
    crossBuy: draftCrossBuy,
    crossSave: draftCrossSave,
    sharedAchievements: draftSharedAch,
  });

  const tabs: Array<{ id: PanelTab; label: string; count?: number }> = [
    { id: 'unverified', label: 'Sin comprobar', count: stats.unverified },
    { id: 'all', label: 'Todos', count: stats.total },
    { id: 'verified', label: 'Verificados', count: stats.verified },
    { id: 'partial', label: 'Parciales', count: stats.partial },
    { id: 'excluded', label: 'Descartados', count: stats.excluded },
    { id: 'bulk', label: 'Carga masiva' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-curation-title"
    >
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#2B303B] bg-[#1A1D22] shadow-2xl sm:h-[92vh]">
        {/* Encabezado */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#2B303B] px-3.5 py-3 sm:gap-3 sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1D2C24] text-[#78C894] sm:h-9 sm:w-9">
              <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="admin-curation-title"
                className="truncate font-display text-sm font-bold text-[#F2F4F7] sm:text-lg"
              >
                Administrador de Curación Play Anywhere
              </h2>
              <p className="hidden text-xs text-[#A3AAB5] sm:block">
                Tus etiquetas y descartes viven en Firestore por Xbox Product ID
                sin interferir con el sync diario.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={curationsList.length === 0}
              onClick={handleExportCsv}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2B303B] bg-[#22262E] px-2 text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-[#2B303B] hover:text-white disabled:opacity-40 sm:px-2.5"
              title="Exportar curaciones a CSV"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#78C894]" />
              <span className="hidden sm:inline">CSV</span>
            </button>

            <button
              type="button"
              disabled={curationsList.length === 0}
              onClick={handleExportJson}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2B303B] bg-[#22262E] px-2 text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-[#2B303B] hover:text-white disabled:opacity-40 sm:px-2.5"
              title="Exportar respaldo JSON"
            >
              <Download className="h-3.5 w-3.5 text-[#7EAAD8]" />
              <span className="hidden sm:inline">JSON</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar administrador de curación"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B303B] bg-[#22262E] text-[#A3AAB5] transition-colors hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Barra de pestañas y buscador */}
        <div className="flex flex-col gap-2 border-b border-[#2B303B] bg-[#14171C] px-3.5 py-2.5 sm:gap-3 sm:px-5 sm:py-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Vistas de curación"
            className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:flex-wrap sm:gap-1.5 sm:overflow-visible sm:pb-0"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setPage(1);
                    setEditingProductId(null);
                  }}
                  className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors sm:h-8 sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                    selected
                      ? 'bg-[#262B35] text-white'
                      : 'text-[#A3AAB5] hover:bg-[#22262E] hover:text-[#F2F4F7]'
                  }`}
                >
                  {tab.id === 'bulk' && (
                    <Upload className="h-3.5 w-3.5 text-[#7EAAD8]" />
                  )}
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span className="rounded bg-[#1A1D22] px-1 py-0.5 text-[10px] tabular-nums text-[#9AA2B0] sm:px-1.5 sm:text-[11px]">
                      {tab.count.toLocaleString('es-MX')}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {activeTab !== 'bulk' && (
            <div className="relative w-full lg:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C94A3]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar título, estudio o ID..."
                className="h-8 w-full rounded-lg border border-[#2B303B] bg-[#1A1D22] pl-8 pr-7 text-xs text-[#F2F4F7] placeholder-[#747C89] focus:border-[#78C894] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPage(1);
                  }}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#8C94A3] hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {curationsError && (
          <div className="border-b border-[#3A272B] bg-[#2E2023] px-5 py-2 text-xs text-[#DF8E92]">
            {curationsError}
          </div>
        )}

        {/* Contenido principal */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {activeTab === 'bulk' ? (
            <div className="mx-auto max-w-4xl space-y-5">
              {bulkDoneSummary && (
                <div className="flex items-center gap-2 rounded-xl bg-[#1D2C24] px-4 py-3 text-xs font-medium text-[#78C894]">
                  <BadgeCheck className="h-4 w-4 shrink-0" />
                  <span>{bulkDoneSummary}</span>
                </div>
              )}

              <div className="rounded-xl border border-[#2B303B] bg-[#14171C] p-4 sm:p-5">
                <h3 className="font-display text-sm font-bold text-[#F2F4F7]">
                  Importar lista comunitaria o CSV en lote
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#A3AAB5]">
                  Pega un juego por línea usando su{' '}
                  <span className="text-[#F2F4F7]">título</span> o{' '}
                  <span className="text-[#F2F4F7]">Xbox Product ID</span>. Si
                  pegas un CSV o columnas separadas por coma, punto y coma o
                  tabulador con formato{' '}
                  <span className="text-[#D1D5DB]">
                    título_o_id, estado, nota
                  </span>
                  , se respetará el estado por fila (ej.{' '}
                  <span className="text-[#D1D5DB]">
                    descartado, solo cross-buy, solo cross-save, sin logros,
                    verificado
                  </span>
                  ).
                </p>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="bulk-default-action"
                      className="block text-xs font-medium text-[#C9CFD9]"
                    >
                      Acción por defecto (para líneas sin columna de estado)
                    </label>
                    <select
                      id="bulk-default-action"
                      value={bulkDefaultAction}
                      onChange={(e) =>
                        setBulkDefaultAction(e.target.value as BulkActionMode)
                      }
                      className="mt-1.5 h-9 w-full rounded-lg border border-[#2B303B] bg-[#1A1D22] px-2.5 text-xs text-[#F2F4F7] focus:border-[#78C894] focus:outline-none"
                    >
                      {(Object.keys(BULK_ACTION_LABELS) as BulkActionMode[]).map(
                        (modeKey) => (
                          <option key={modeKey} value={modeKey}>
                            {BULK_ACTION_LABELS[modeKey]}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="bulk-default-note"
                      className="block text-xs font-medium text-[#C9CFD9]"
                    >
                      Nota pública por defecto (opcional)
                    </label>
                    <input
                      id="bulk-default-note"
                      type="text"
                      maxLength={CURATION_NOTE_MAX}
                      value={bulkDefaultNote}
                      onChange={(e) => setBulkDefaultNote(e.target.value)}
                      placeholder="Ej. Reportado en lista comunitaria Play Anywhere"
                      className="mt-1.5 h-9 w-full rounded-lg border border-[#2B303B] bg-[#1A1D22] px-3 text-xs text-[#F2F4F7] placeholder-[#747C89] focus:border-[#78C894] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <label
                    htmlFor="bulk-textarea"
                    className="block text-xs font-medium text-[#C9CFD9]"
                  >
                    Lista de juegos o IDs (uno por línea)
                  </label>
                  <textarea
                    id="bulk-textarea"
                    rows={7}
                    value={bulkRawText}
                    onChange={(e) => setBulkRawText(e.target.value)}
                    placeholder={
                      '9NBLGGH5L9XT\nHollow Knight: Silksong, verificado, Confirmado en PC y Xbox\nEjemplo Sin Cross-Save, solo cross-buy, Progreso local en PC'
                    }
                    className="mt-1.5 w-full rounded-xl border border-[#2B303B] bg-[#1A1D22] p-3 text-xs leading-relaxed text-[#F2F4F7] placeholder-[#6B7380] focus:border-[#78C894] focus:outline-none"
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[#8C94A3]">
                    Siempre verás una vista previa de coincidencias antes de
                    guardar.
                  </span>
                  <button
                    type="button"
                    disabled={!bulkRawText.trim()}
                    onClick={handleAnalyzeBulk}
                    className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#107C10] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#158A15] disabled:opacity-40"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>Previsualizar coincidencias</span>
                  </button>
                </div>
              </div>

              {bulkPreview && (
                <div className="space-y-4">
                  {/* Resumen de previsualización */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2B303B] bg-[#14171C] px-4 py-3">
                    <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
                      <span className="text-[#78C894]">
                        <strong>{bulkPreview.matched.length}</strong> coincidencias
                      </span>
                      <span className="text-[#DFB76A]">
                        <strong>{bulkPreview.ambiguous.length}</strong> ambiguos
                      </span>
                      <span className="text-[#DF8E92]">
                        <strong>{bulkPreview.unmatched.length}</strong> sin
                        encontrar
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={totalPendingBulkOps === 0 || isApplyingBulk}
                      onClick={handleExecuteBulk}
                      className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#107C10] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#158A15] disabled:opacity-40"
                    >
                      {isApplyingBulk ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>
                            Aplicando {bulkProgress?.processed ?? 0}/
                            {bulkProgress?.total ?? totalPendingBulkOps}...
                          </span>
                        </>
                      ) : (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>
                            Aplicar {totalPendingBulkOps}{' '}
                            {totalPendingBulkOps === 1 ? 'cambio' : 'cambios'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Coincidencias exactas */}
                  {bulkPreview.matched.length > 0 && (
                    <div className="rounded-xl border border-[#2B303B] bg-[#14171C]">
                      <div className="flex items-center justify-between border-b border-[#2B303B] px-4 py-2.5">
                        <h4 className="text-xs font-semibold text-[#F2F4F7]">
                          Coincidencias listas para aplicar
                        </h4>
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedMatchLines(
                                new Set(
                                  bulkPreview.matched.map((m) => m.lineNumber)
                                )
                              )
                            }
                            className="text-[#7EAAD8] hover:underline"
                          >
                            Marcar todos
                          </button>
                          <span className="text-[#4B5563]">·</span>
                          <button
                            type="button"
                            onClick={() => setSelectedMatchLines(new Set())}
                            className="text-[#A3AAB5] hover:underline"
                          >
                            Desmarcar
                          </button>
                        </div>
                      </div>

                      <div className="max-h-72 divide-y divide-[#2B303B]/70 overflow-y-auto">
                        {bulkPreview.matched.map((m) => {
                          const isChecked = selectedMatchLines.has(m.lineNumber);
                          return (
                            <button
                              key={`${m.lineNumber}-${m.deal.storeProductId}`}
                              type="button"
                              onClick={() => toggleMatchSelection(m.lineNumber)}
                              className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-xs transition-colors hover:bg-[#1E222A]"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                {isChecked ? (
                                  <CheckSquare className="h-4 w-4 shrink-0 text-[#78C894]" />
                                ) : (
                                  <Square className="h-4 w-4 shrink-0 text-[#6B7380]" />
                                )}
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-[#F2F4F7]">
                                    {m.deal.title}
                                  </p>
                                  <p className="truncate text-[11px] text-[#8C94A3]">
                                    Línea {m.lineNumber} · {m.deal.storeProductId}
                                    {m.matchKind === 'partial_title' &&
                                      ' · Coincidencia aproximada'}
                                    {m.note ? ` · Nota: ${m.note}` : ''}
                                  </p>
                                </div>
                              </div>
                              <span className="shrink-0 rounded bg-[#22262E] px-2 py-0.5 text-[11px] font-medium text-[#D1D5DB]">
                                {BULK_ACTION_SHORT[m.action]}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Ambiguos */}
                  {bulkPreview.ambiguous.length > 0 && (
                    <div className="rounded-xl border border-[#3D3424] bg-[#1E1A14]">
                      <div className="border-b border-[#3D3424] px-4 py-2.5">
                        <h4 className="text-xs font-semibold text-[#DFB76A]">
                          Coincidencias ambiguas (elige el título correcto)
                        </h4>
                      </div>
                      <div className="divide-y divide-[#3D3424]/70">
                        {bulkPreview.ambiguous.map((amb) => (
                          <div
                            key={amb.lineNumber}
                            className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 text-xs">
                              <p className="truncate font-medium text-[#F2F4F7]">
                                Línea {amb.lineNumber}: «{amb.rawInput}»
                              </p>
                              <p className="text-[11px] text-[#A3AAB5]">
                                Acción: {BULK_ACTION_SHORT[amb.action]}
                              </p>
                            </div>
                            <select
                              value={resolvedAmbiguous[amb.lineNumber] ?? ''}
                              onChange={(e) =>
                                setResolvedAmbiguous((prev) => ({
                                  ...prev,
                                  [amb.lineNumber]: e.target.value,
                                }))
                              }
                              className="h-8 w-full rounded-lg border border-[#3D3424] bg-[#14171C] px-2.5 text-xs text-[#F2F4F7] sm:w-72"
                            >
                              <option value="">Omitir esta línea</option>
                              {amb.candidates.map((cand) => {
                                const pid = sanitizeProductId(
                                  cand.storeProductId
                                );
                                return (
                                  <option key={pid} value={pid}>
                                    {cand.title} ({cand.storeProductId})
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* No encontrados */}
                  {bulkPreview.unmatched.length > 0 && (
                    <div className="rounded-xl border border-[#3A272B] bg-[#21181A] px-4 py-3">
                      <h4 className="text-xs font-semibold text-[#DF8E92]">
                        No encontrados en tu catálogo actual (
                        {bulkPreview.unmatched.length})
                      </h4>
                      <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto text-[11px] text-[#C9CFD9]">
                        {bulkPreview.unmatched.map((u) => (
                          <li key={u.lineNumber} className="truncate">
                            Línea {u.lineNumber}: {u.rawInput}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : paginatedRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#2B303B] bg-[#14171C] px-6 py-16 text-center">
              <HelpCircle className="h-9 w-9 text-[#747C89]" />
              <h3 className="mt-3 font-display text-base font-bold text-[#F2F4F7]">
                No hay juegos en esta vista
              </h3>
              <p className="mt-1 max-w-md text-xs text-[#A3AAB5]">
                {searchQuery
                  ? 'Prueba con otro título, estudio o Product ID.'
                  : activeTab === 'excluded'
                    ? 'Aún no has descartado ningún juego del catálogo.'
                    : 'Todos los juegos de esta categoría ya fueron gestionados.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {paginatedRows.map((deal) => {
                const pid = sanitizeProductId(deal.storeProductId);
                const cur = curationsMap.get(pid);
                const isPending = pendingProductIds.has(pid);
                const isEditing = editingProductId === pid;
                const isExcluded = cur?.status === 'excluded';

                return (
                  <div
                    key={deal.listingId}
                    className="rounded-xl border border-[#2B303B] bg-[#14171C] transition-colors hover:border-[#3A404E]"
                  >
                    <div className="flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between">
                      {/* Info del juego */}
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-[#1A1D22]">
                          <GameCover
                            src={deal.coverUrl}
                            title={deal.title}
                            publisher={deal.publisher}
                          />
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-semibold text-[#F2F4F7]">
                              {deal.title}
                            </p>
                            <CurationBadge curation={cur} size="sm" />
                          </div>

                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#8C94A3]">
                            <span className="truncate">{deal.publisher}</span>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => void handleCopyId(deal.storeProductId)}
                              className="inline-flex items-center gap-1 rounded px-1 py-0.5 font-mono text-[10px] text-[#9AA2B0] hover:bg-[#22262E] hover:text-white"
                              title="Copiar Xbox Product ID"
                            >
                              <span>{deal.storeProductId}</span>
                              {copiedId === deal.storeProductId ? (
                                <Check className="h-2.5 w-2.5 text-[#78C894]" />
                              ) : (
                                <Copy className="h-2.5 w-2.5" />
                              )}
                            </button>
                            {cur?.note && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate text-[#C9CFD9]">
                                  Nota: {cur.note}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Acciones rápidas 1 clic */}
                      <div className="flex flex-wrap items-center gap-1.5 lg:shrink-0">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => void handleQuickPreset(deal, 'verified')}
                          className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                            cur?.status === 'verified'
                              ? 'bg-[#1D2C24] text-[#78C894]'
                              : 'bg-[#22262E] text-[#D1D5DB] hover:bg-[#1D2C24] hover:text-[#78C894]'
                          }`}
                          title="Cross-Buy + Cross-Save + Logros compartidos"
                        >
                          <BadgeCheck className="h-3 w-3" />
                          <span>Verificado</span>
                        </button>

                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            void handleQuickPreset(deal, 'only_cross_buy')
                          }
                          className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                            cur?.status === 'partial' &&
                            cur.crossBuy &&
                            !cur.crossSave
                              ? 'bg-[#2D271C] text-[#DFB76A]'
                              : 'bg-[#22262E] text-[#D1D5DB] hover:bg-[#2D271C] hover:text-[#DFB76A]'
                          }`}
                        >
                          <span>Solo Cross-Buy</span>
                        </button>

                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            void handleQuickPreset(deal, 'only_cross_save')
                          }
                          className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                            cur?.status === 'partial' &&
                            !cur.crossBuy &&
                            cur.crossSave
                              ? 'bg-[#1E2733] text-[#8DB4E2]'
                              : 'bg-[#22262E] text-[#D1D5DB] hover:bg-[#1E2733] hover:text-[#8DB4E2]'
                          }`}
                        >
                          <span>Solo Cross-Save</span>
                        </button>

                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            void handleQuickPreset(
                              deal,
                              'no_shared_achievements'
                            )
                          }
                          className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                            cur?.status === 'partial' &&
                            cur.crossBuy &&
                            cur.crossSave &&
                            !cur.sharedAchievements
                              ? 'bg-[#2E2023] text-[#DF8E92]'
                              : 'bg-[#22262E] text-[#D1D5DB] hover:bg-[#2E2023] hover:text-[#DF8E92]'
                          }`}
                        >
                          <span>Sin logros</span>
                        </button>

                        {isExcluded ? (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              void resetCuration(deal.storeProductId, deal.title)
                            }
                            className="inline-flex h-7 items-center gap-1 rounded-md bg-[#1D2C24] px-2 text-[11px] font-semibold text-[#78C894] transition-colors hover:bg-[#24392E] disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Restaurar</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              void handleQuickPreset(deal, 'excluded')
                            }
                            className="inline-flex h-7 items-center gap-1 rounded-md bg-[#2E2023] px-2 text-[11px] font-medium text-[#DF8E92] transition-colors hover:bg-[#3A272B] disabled:opacity-50"
                            title="Ocultar totalmente del catálogo público"
                          >
                            <Ban className="h-3 w-3" />
                            <span>Descartar</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => openInlineEditor(deal, cur)}
                          aria-expanded={isEditing}
                          className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors ${
                            isEditing
                              ? 'bg-[#2B303B] text-white'
                              : 'bg-[#22262E] text-[#A3AAB5] hover:bg-[#2B303B] hover:text-white'
                          }`}
                          title="Editar detalles y nota"
                        >
                          {isPending ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Pencil className="h-3 w-3" />
                          )}
                          <span>Detalle</span>
                        </button>
                      </div>
                    </div>

                    {/* Editor expandible en línea */}
                    {isEditing && (
                      <div className="border-t border-[#2B303B] bg-[#1A1D22] p-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {[
                            {
                              label: 'Cross-Buy',
                              checked: draftCrossBuy,
                              toggle: () => setDraftCrossBuy((v) => !v),
                            },
                            {
                              label: 'Cross-Save',
                              checked: draftCrossSave,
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
                              disabled={flag.disabled}
                              aria-pressed={flag.checked}
                              onClick={flag.toggle}
                              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors disabled:opacity-40 ${
                                flag.checked
                                  ? 'bg-[#1D2C24] text-[#78C894]'
                                  : 'bg-[#22262E] text-[#A3AAB5] hover:text-white'
                              }`}
                            >
                              {flag.checked ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <X className="h-3.5 w-3.5 text-[#DF8E92]" />
                              )}
                              <span>{flag.label}</span>
                            </button>
                          ))}

                          <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-[#A3AAB5]">
                            <AlertTriangle className="h-3 w-3 text-[#7EAAD8]" />
                            <span>
                              Estado resultante:{' '}
                              <strong className="text-[#F2F4F7]">
                                {draftDerivedStatus === 'verified'
                                  ? 'Verificado completo'
                                  : draftDerivedStatus === 'excluded'
                                    ? 'Descartado (oculto)'
                                    : 'Play Anywhere parcial'}
                              </strong>
                            </span>
                          </span>
                        </div>

                        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                          <input
                            type="text"
                            maxLength={CURATION_NOTE_MAX}
                            value={draftNote}
                            onChange={(e) => setDraftNote(e.target.value)}
                            placeholder="Nota pública breve (opcional, máx. 240 caracteres)..."
                            className="h-8 min-w-0 flex-1 rounded-lg border border-[#2B303B] bg-[#14171C] px-3 text-xs text-[#F2F4F7] placeholder-[#747C89] focus:border-[#78C894] focus:outline-none"
                          />
                          <div className="flex items-center gap-1.5">
                            {cur && (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={async () => {
                                  const ok = await resetCuration(
                                    deal.storeProductId,
                                    deal.title
                                  );
                                  if (ok) setEditingProductId(null);
                                }}
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#22262E] px-2.5 text-xs font-medium text-[#A3AAB5] hover:bg-[#2B303B] hover:text-white"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Sin comprobar</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => void handleSaveInline(deal)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#107C10] px-3 text-xs font-semibold text-white hover:bg-[#158A15] disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Guardar</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Paginación del panel */}
        {activeTab !== 'bulk' && filteredRows.length > ROWS_PER_PAGE && (
          <div className="flex items-center justify-between border-t border-[#2B303B] bg-[#14171C] px-5 py-3 text-xs text-[#A3AAB5] tabular-nums">
            <span>
              Mostrando {(safePage - 1) * ROWS_PER_PAGE + 1}–
              {Math.min(safePage * ROWS_PER_PAGE, filteredRows.length)} de{' '}
              {filteredRows.length.toLocaleString('es-MX')} juegos
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#2B303B] bg-[#22262E] px-2.5 text-xs text-[#F2F4F7] hover:bg-[#2B303B] disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Anterior</span>
              </button>
              <span className="px-2">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#2B303B] bg-[#22262E] px-2.5 text-xs text-[#F2F4F7] hover:bg-[#2B303B] disabled:opacity-40"
              >
                <span>Siguiente</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
