import { Gamepad2, Search, X } from 'lucide-react';
import type { Platform } from '../types/deals';

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  activePlatform: Platform;
  onPlatformChange: (platform: Platform) => void;
}

export function Header({
  searchQuery,
  onSearchChange,
  activePlatform,
  onPlatformChange,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#262B36] bg-[#0F1115]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:px-8">
        {/* Marca */}
        <a
          href="#catalogo"
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] rounded-md"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#107C10] text-white">
            <Gamepad2 className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <span className="font-display text-lg font-extrabold tracking-tight text-white">
            XDeals <span className="text-[#22C55E]">MX</span>
          </span>
        </a>

        {/* Buscador instantáneo */}
        <div className="order-3 w-full lg:order-2 lg:max-w-md lg:flex-1">
          <label htmlFor="game-search-input" className="sr-only">
            Buscar juego por título o publisher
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
              placeholder="Buscar título o estudio en Xbox México..."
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

        {/* Selector de plataformas */}
        <nav
          aria-label="Selector de plataformas"
          className="order-2 flex shrink-0 items-center gap-1 rounded-lg border border-[#262B36] bg-[#181B22] p-1 lg:order-3"
        >
          <button
            type="button"
            onClick={() => onPlatformChange('xbox')}
            aria-pressed={activePlatform === 'xbox'}
            className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
              activePlatform === 'xbox'
                ? 'bg-[#107C10] text-white'
                : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            Xbox
          </button>

          <button
            type="button"
            disabled
            title="Nintendo eShop México próximamente"
            className="flex shrink-0 cursor-not-allowed items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium text-[#6B7280] opacity-75"
          >
            <span>Nintendo</span>
            <span className="hidden text-[10px] font-normal text-[#9CA3AF]/70 sm:inline">
              Próximamente
            </span>
          </button>

          <button
            type="button"
            disabled
            title="PlayStation Store México próximamente"
            className="flex shrink-0 cursor-not-allowed items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium text-[#6B7280] opacity-75"
          >
            <span>PlayStation</span>
            <span className="hidden text-[10px] font-normal text-[#9CA3AF]/70 sm:inline">
              Próximamente
            </span>
          </button>
        </nav>
      </div>
    </header>
  );
}
