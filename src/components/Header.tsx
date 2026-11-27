import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  Gamepad2,
  Loader2,
  LogIn,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useCuration } from '../contexts/CurationContext';
import { useUserLists } from '../contexts/UserListsContext';
import type { SortOption } from '../types/deals';

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  sortBy: SortOption;
  onSortChange: (value: SortOption) => void;
  totalCount: number;
  filteredCount: number;
  activeFilterCount: number;
  isDesktopSidebarOpen: boolean;
  onToggleDesktopSidebar: () => void;
  onOpenMobileSidebar: () => void;
  onOpenCreateList: () => void;
  onOpenAdminCuration: () => void;
}

export function Header({
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  totalCount,
  filteredCount,
  activeFilterCount,
  isDesktopSidebarOpen,
  onToggleDesktopSidebar,
  onOpenMobileSidebar,
  onOpenCreateList,
  onOpenAdminCuration,
}: HeaderProps) {
  const { user, authReady, isSigningIn, signInWithGoogle, signOutUser, lists } =
    useUserLists();
  const { isAdmin, curationsList } = useCuration();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.photoURL]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  const userInitial = (
    user?.displayName?.trim()?.[0] ||
    user?.email?.trim()?.[0] ||
    'U'
  ).toUpperCase();

  const firstName =
    user?.displayName?.trim().split(/\s+/)[0] ||
    user?.email?.split('@')[0] ||
    'Cuenta';

  return (
    <header className="sticky top-0 z-30 border-b border-[#2B303B] bg-[#14171C]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-2.5 sm:px-6 lg:flex-nowrap lg:gap-x-5 lg:px-8">
        {/* Izquierda: botón Mostrar/Ocultar filtros */}
        <div className="order-1 flex shrink-0 items-center">
          <button
            type="button"
            onClick={onToggleDesktopSidebar}
            aria-expanded={isDesktopSidebarOpen}
            className="hidden h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#2B303B] bg-[#22262E] px-3 text-xs font-semibold text-[#F2F4F7] transition-colors hover:border-[#3A404E] hover:bg-[#282D37] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] lg:inline-flex"
          >
            {isDesktopSidebarOpen ? (
              <>
                <PanelLeftClose
                  className="h-3.5 w-3.5 text-[#A3AAB5]"
                  aria-hidden="true"
                />
                <span>Ocultar filtros</span>
              </>
            ) : (
              <>
                <PanelLeftOpen
                  className="h-3.5 w-3.5 text-[#78C894]"
                  aria-hidden="true"
                />
                <span>Mostrar filtros</span>
                {activeFilterCount > 0 && (
                  <span className="rounded bg-[#1D2C24] px-1.5 py-0.5 text-[11px] font-semibold text-[#78C894] tabular-nums">
                    {activeFilterCount}
                  </span>
                )}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#2B303B] bg-[#22262E] px-3 text-xs font-semibold text-[#F2F4F7] transition-colors hover:border-[#3A404E] hover:bg-[#282D37] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] lg:hidden"
          >
            <SlidersHorizontal
              className="h-3.5 w-3.5 text-[#78C894]"
              aria-hidden="true"
            />
            <span>Filtros</span>
            {activeFilterCount > 0 && (
              <span className="rounded bg-[#1D2C24] px-1.5 py-0.5 text-[11px] font-semibold text-[#78C894] tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Centro: Buscador + contador + selector de orden */}
        <div className="order-3 flex w-full flex-wrap items-center gap-2.5 lg:order-2 lg:flex-1 lg:flex-nowrap lg:gap-4">
          <div className="min-w-[180px] flex-1 lg:max-w-lg">
            <label htmlFor="game-search-input" className="sr-only">
              Buscar juego por título o estudio
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C94A3]"
                aria-hidden="true"
              />
              <input
                id="game-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Buscar título o estudio..."
                className="h-9 w-full rounded-lg border border-[#2B303B] bg-[#1E2229] pl-9 pr-8 text-sm text-[#F2F4F7] placeholder-[#747C89] transition-colors focus:border-[#78C894] focus:outline-none focus:ring-1 focus:ring-[#78C894]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#A3AAB5] transition-colors hover:bg-[#2B303B] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <p className="hidden whitespace-nowrap text-xs text-[#A3AAB5] tabular-nums xl:block">
              <span className="font-semibold text-[#F2F4F7]">
                {filteredCount.toLocaleString('es-MX')}
              </span>{' '}
              de {totalCount.toLocaleString('es-MX')} juegos
            </p>

            <div className="flex items-center gap-1.5">
              <ArrowUpDown
                className="h-3.5 w-3.5 shrink-0 text-[#8C94A3]"
                aria-hidden="true"
              />
              <label htmlFor="sort-select" className="sr-only">
                Ordenar catálogo
              </label>
              <select
                id="sort-select"
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value as SortOption)}
                className="h-9 rounded-lg border border-[#2B303B] bg-[#22262E] px-2.5 text-xs font-medium text-[#F2F4F7] transition-colors hover:border-[#3A404E] focus:border-[#78C894] focus:outline-none focus:ring-1 focus:ring-[#78C894]"
              >
                <option value="discount_desc">Mayor descuento</option>
                <option value="price_asc">Menor precio</option>
                <option value="title_asc">A–Z</option>
              </select>
            </div>
          </div>
        </div>

        {/* Derecha: Acceso Curación (solo admin) + Cuenta de Google + Marca XPlay Anywhere Deals */}
        <div className="order-2 flex shrink-0 items-center gap-2.5 lg:order-3 lg:gap-3">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdminCuration}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#2B303B] bg-[#1D2C24] px-2.5 text-xs font-semibold text-[#78C894] transition-colors hover:border-[#3A4D41] hover:bg-[#24392E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
              title="Abrir administrador de curación Play Anywhere"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Curación</span>
              {curationsList.length > 0 && (
                <span className="rounded bg-[#14171C]/70 px-1.5 py-0.5 text-[10px] tabular-nums text-[#C9CFD9]">
                  {curationsList.length}
                </span>
              )}
            </button>
          )}
          {authReady && (
            <div ref={menuRef} className="relative">
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((prev) => !prev)}
                    aria-expanded={accountMenuOpen}
                    aria-label="Menú de cuenta de usuario"
                    className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border border-[#2B303B] bg-[#22262E] pl-1.5 pr-2.5 text-xs font-medium text-[#F2F4F7] transition-colors hover:border-[#3A404E] hover:bg-[#282D37] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
                  >
                    {user.photoURL && !avatarFailed ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || 'Avatar de usuario'}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarFailed(true)}
                        className="h-6 w-6 rounded-md object-cover"
                      />
                    ) : (
                      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1D2C24] text-[11px] font-bold text-[#78C894]">
                        {userInitial}
                      </span>
                    )}
                    <span className="hidden max-w-[100px] truncate sm:inline">
                      {firstName}
                    </span>
                    <ChevronDown
                      className="h-3.5 w-3.5 text-[#8C94A3]"
                      aria-hidden="true"
                    />
                  </button>

                  {accountMenuOpen && (
                    <div className="absolute right-0 top-11 z-40 w-60 overflow-hidden rounded-xl border border-[#2B303B] bg-[#1A1D22] shadow-2xl">
                      <div className="border-b border-[#2B303B] px-3.5 py-3">
                        <p className="truncate text-xs font-semibold text-[#F2F4F7]">
                          {user.displayName || 'Usuario'}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[#8C94A3]">
                          {user.email}
                        </p>
                        <p className="mt-1.5 text-[11px] text-[#78C894] tabular-nums">
                          {lists.length}{' '}
                          {lists.length === 1
                            ? 'lista activa'
                            : 'listas activas'}
                        </p>
                      </div>

                      <div className="p-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            onOpenCreateList();
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-[#22262E] hover:text-white"
                        >
                          <Plus
                            className="h-3.5 w-3.5 text-[#78C894]"
                            aria-hidden="true"
                          />
                          <span>Crear nueva lista</span>
                        </button>

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setAccountMenuOpen(false);
                              onOpenAdminCuration();
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#78C894] transition-colors hover:bg-[#1D2C24]"
                          >
                            <ShieldCheck
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Panel de curación</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={async () => {
                            setAccountMenuOpen(false);
                            await signOutUser();
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#DF8E92] transition-colors hover:bg-[#2E2023]"
                        >
                          <LogOut
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Cerrar sesión</span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={() => {
                    void signInWithGoogle();
                  }}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#2B303B] bg-[#22262E] px-3 text-xs font-semibold text-[#F2F4F7] transition-colors hover:border-[#3A404E] hover:bg-[#282D37] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
                >
                  {isSigningIn ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#78C894]" />
                  ) : (
                    <LogIn
                      className="h-3.5 w-3.5 text-[#78C894]"
                      aria-hidden="true"
                    />
                  )}
                  <span>Iniciar sesión</span>
                </button>
              )}
            </div>
          )}

          <a
            href="#catalogo"
            className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#107C10] text-white">
              <Gamepad2 className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="hidden font-display text-[15px] font-bold tracking-tight text-[#F2F4F7] sm:inline sm:text-base">
              XPlay Anywhere <span className="text-[#78C894]">Deals</span>
            </span>
          </a>
        </div>
      </div>
    </header>
  );
}
