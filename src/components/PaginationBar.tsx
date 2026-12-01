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
      className="mt-5 flex flex-col items-center justify-between gap-2.5 rounded-xl border border-[#2B303B] bg-[#1A1D22] px-3 py-2.5 sm:mt-8 sm:flex-row sm:gap-4 sm:px-5 sm:py-3.5"
    >
      {/* Rango visible */}
      <p className="whitespace-nowrap text-[11px] text-[#A3AAB5] tabular-nums sm:text-xs">
        Mostrando{' '}
        <span className="font-semibold text-[#F2F4F7]">
          {startItem.toLocaleString('es-MX')}–{endItem.toLocaleString('es-MX')}
        </span>{' '}
        de{' '}
        <span className="font-semibold text-[#F2F4F7]">
          {totalItems.toLocaleString('es-MX')}
        </span>{' '}
        juegos
      </p>

      {/* Controles numerados */}
      <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          aria-label="Página anterior"
          className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#2B303B] bg-[#22262E] px-2 text-[11px] font-semibold text-[#F2F4F7] transition-colors hover:border-[#3A404E] hover:bg-[#2A2F3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] disabled:cursor-not-allowed disabled:opacity-40 sm:h-10 sm:px-3 sm:text-xs"
        >
          <ChevronLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Anterior</span>
        </button>

        {pageTokens.map((token) => {
          if (typeof token !== 'number') {
            return (
              <span
                key={token}
                aria-hidden="true"
                className="inline-flex h-8 w-6 items-center justify-center text-xs text-[#747C89] sm:h-10 sm:w-8"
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
              className={`inline-flex h-8 min-w-8 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border px-2 text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] sm:h-10 sm:min-w-10 sm:px-2.5 sm:text-xs ${
                isCurrent
                  ? 'border-[#107C10] bg-[#107C10] text-white'
                  : 'border-[#2B303B] bg-[#22262E] text-[#D1D5DB] hover:border-[#3A404E] hover:bg-[#2A2F3A] hover:text-white'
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
          className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#2B303B] bg-[#22262E] px-2 text-[11px] font-semibold text-[#F2F4F7] transition-colors hover:border-[#3A404E] hover:bg-[#2A2F3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] disabled:cursor-not-allowed disabled:opacity-40 sm:h-10 sm:px-3 sm:text-xs"
        >
          <span className="hidden sm:inline">Siguiente</span>
          <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Selector directo de página */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <label
          htmlFor="page-jump-select"
          className="whitespace-nowrap text-[11px] text-[#A3AAB5] sm:text-xs"
        >
          Ir a página
        </label>
        <select
          id="page-jump-select"
          value={currentPage}
          onChange={(e) => onPageChange(Number(e.target.value))}
          className="h-8 rounded-lg border border-[#2B303B] bg-[#22262E] px-2 text-[11px] font-semibold text-[#F2F4F7] tabular-nums transition-colors hover:border-[#3A404E] focus:border-[#78C894] focus:outline-none focus:ring-1 focus:ring-[#78C894] sm:h-10 sm:px-3 sm:text-xs"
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
