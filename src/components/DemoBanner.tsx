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
      className="border-b border-[#2B303B] bg-[#181B20] text-[#D1D5DB]"
    >
      <div className="mx-auto flex max-w-[1920px] items-center justify-between gap-4 px-4 py-2 text-xs sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          <Info className="h-3.5 w-3.5 shrink-0 text-[#7EAAD8]" aria-hidden="true" />
          <p className="truncate">{message}</p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar aviso de modo demo"
          className="shrink-0 rounded p-1 text-[#A3AAB5] transition-colors hover:bg-[#22262E] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
