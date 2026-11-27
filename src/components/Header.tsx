import { Gamepad2, Monitor, Search, X } from 'lucide-react';

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
}

export function Header({ searchQuery, onSearchChange }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#262B36] bg-[#0F1115]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:px-8">
        {/* Marca */}
        <a
          href="#catalogo"
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#107C10] text-white">
            <Gamepad2 className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <span className="font-display text-lg font-extrabold tracking-tight text-white">
            XDeals <span className="text-[#22C55E]">MX</span>
          </span>
        </a>

        {/* Buscador instantáneo */}
        <div className="order-3 w-full lg:order-2 lg:max-w-2xl lg:flex-1">
          <label htmlFor="game-search-input" className="sr-only">
            Buscar juego Xbox Play Anywhere por título o publisher
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]"
              aria-hidden="true"
            />
            <input
              id="game-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar título o estudio Play Anywhere..."
              className="h-10 w-full rounded-lg border border-[#262B36] bg-[#181B22] pl-10 pr-9 text-sm text-[#F3F4F6] placeholder-[#6B7280] transition-colors focus:border-[#22C55E] focus:outline-none focus:ring-1 focus:ring-[#22C55E]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#9CA3AF] transition-colors hover:bg-[#262B36] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Enfoque exclusivo Play Anywhere */}
        <div className="order-2 flex shrink-0 items-center gap-2 whitespace-nowrap text-xs text-[#22D3EE] lg:order-3">
          <span className="inline-flex items-center gap-1" aria-hidden="true">
            <Gamepad2 className="h-3.5 w-3.5" />
            <span className="text-[10px] text-[#9CA3AF]">+</span>
            <Monitor className="h-3.5 w-3.5" />
          </span>
          <span className="font-semibold">Xbox Play Anywhere</span>
          <span className="hidden text-[#6B7280] sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden font-mono text-[#9CA3AF] sm:inline">MXN</span>
        </div>
      </div>
    </header>
  );
}
