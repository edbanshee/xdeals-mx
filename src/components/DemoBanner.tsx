import { Info, X } from 'lucide-react';
import type { DataSourceMode } from '../types/deals';

interface DemoBannerProps {
  mode: DataSourceMode;
  errorMessage?: string;
  onDismiss: () => void;
}

export function DemoBanner({ mode, errorMessage, onDismiss }: DemoBannerProps) {
  if (mode === 'supabase') return null;

  const message =
    errorMessage ||
    'Modo Demo: conecta Supabase para ver datos reales de Xbox México (MXN).';

  return (
    <div
      role="status"
      className="border-b border-[#262B36] bg-[#141821] text-[#D1D5DB]"
    >
      <div className="mx-auto flex max-w-[1920px] items-center justify-between gap-4 px-4 py-2 text-xs sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5 min-w-0">
          <Info className="h-3.5 w-3.5 shrink-0 text-[#22D3EE]" aria-hidden="true" />
          <p className="truncate">{message}</p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar aviso de modo demo"
          className="shrink-0 rounded p-1 text-[#9CA3AF] transition-colors hover:bg-[#262B36] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
