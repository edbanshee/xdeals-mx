import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationBarProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

type PageToken = number | 'ellipsis-left' | 'ellipsis-right';

function buildPageTokens(currentPage: number, totalPages: number): PageToken[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  const tokens: PageToken[] = [1];

  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) {
    tokens.push('ellipsis-left');
  }

  for (let p = start; p <= end; p++) {
    tokens.push(p);
  }

  if (end < totalPages - 1) {
    tokens.push('ellipsis-right');
  }

  tokens.push(totalPages);
  return tokens;
}

export function PaginationBar({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
}: PaginationBarProps) {
  if (totalPages <= 1) return null;

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);
  const pageTokens = buildPageTokens(currentPage, totalPages);

  return (
    <nav
      aria-label="Paginación del catálogo"
      className="mt-8 flex flex-col items-center justify-between gap-4 rounded-xl border border-[#262B36] bg-[#181B22] px-4 py-3.5 sm:flex-row sm:px-5"
    >
      {/* Rango visible */}
      <p className="whitespace-nowrap text-xs text-[#9CA3AF] tabular-nums">
        Mostrando{' '}
        <span className="font-semibold text-[#F3F4F6]">
          {startItem.toLocaleString('es-MX')}–{endItem.toLocaleString('es-MX')}
        </span>{' '}
        de{' '}
        <span className="font-semibold text-[#F3F4F6]">
          {totalItems.toLocaleString('es-MX')}
        </span>{' '}
        juegos
      </p>

      {/* Controles numerados */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          aria-label="Página anterior"
          className="inline-flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#262B36] bg-[#0F1115] px-3 text-xs font-semibold text-[#F3F4F6] transition-colors hover:border-[#374151] hover:bg-[#1F242E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Anterior</span>
        </button>

        {pageTokens.map((token) => {
          if (typeof token !== 'number') {
            return (
              <span
                key={token}
                aria-hidden="true"
                className="inline-flex h-10 w-8 items-center justify-center font-mono text-xs text-[#6B7280]"
              >
                …
              </span>
            );
          }

          const isCurrent = token === currentPage;
          return (
            <button
              key={token}
              type="button"
              onClick={() => onPageChange(token)}
              aria-current={isCurrent ? 'page' : undefined}
              className={`inline-flex h-10 min-w-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border px-2.5 font-mono text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
                isCurrent
                  ? 'border-[#22C55E] bg-[#107C10] text-white'
                  : 'border-[#262B36] bg-[#0F1115] text-[#D1D5DB] hover:border-[#374151] hover:bg-[#1F242E] hover:text-white'
              }`}
            >
              {token}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          aria-label="Página siguiente"
          className="inline-flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#262B36] bg-[#0F1115] px-3 text-xs font-semibold text-[#F3F4F6] transition-colors hover:border-[#374151] hover:bg-[#1F242E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="hidden sm:inline">Siguiente</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Selector directo de página */}
      <div className="flex items-center gap-2">
        <label
          htmlFor="page-jump-select"
          className="whitespace-nowrap text-xs text-[#9CA3AF]"
        >
          Ir a página
        </label>
        <select
          id="page-jump-select"
          value={currentPage}
          onChange={(e) => onPageChange(Number(e.target.value))}
          className="h-10 rounded-lg border border-[#262B36] bg-[#0F1115] px-3 font-mono text-xs font-semibold text-[#F3F4F6] tabular-nums transition-colors hover:border-[#374151] focus:border-[#22C55E] focus:outline-none focus:ring-1 focus:ring-[#22C55E]"
        >
          {Array.from({ length: totalPages }, (_, idx) => {
            const pageNum = idx + 1;
            return (
              <option key={pageNum} value={pageNum}>
                {pageNum} / {totalPages}
              </option>
            );
          })}
        </select>
      </div>
    </nav>
  );
}
