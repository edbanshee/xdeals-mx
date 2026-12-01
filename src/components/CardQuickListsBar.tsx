import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Heart,
  ListChecks,
  ListPlus,
  Loader2,
  LogIn,
  Plus,
  X,
} from 'lucide-react';
import { useUserLists } from '../contexts/UserListsContext';
import { sanitizeProductId } from '../services/listsService';
import { LIST_ACCENT_META, LIST_NAME_MAX } from '../types/lists';

interface CardQuickListsBarProps {
  productId: string;
  title: string;
  onPopoverOpenChange?: (open: boolean) => void;
}

export function CardQuickListsBar({
  productId,
  title,
  onPopoverOpenChange,
}: CardQuickListsBarProps) {
  const {
    user,
    isSigningIn,
    lists,
    productToListIds,
    ownedListIds,
    pendingKeys,
    signInWithGoogle,
    toggleGameInList,
    createList,
  } = useUserLists();

  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isAutoCreatingOwned, setIsAutoCreatingOwned] = useState(false);
  const [isAutoCreatingWishlist, setIsAutoCreatingWishlist] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  const cleanProductId = sanitizeProductId(productId);
  const memberListIds = productToListIds.get(cleanProductId);

  const primaryOwnedList =
    lists.find((l) => l.systemKind === 'owned') ?? null;
  const primaryWishlist =
    lists.find((l) => l.systemKind === 'wishlist') ?? null;

  let matchedOwnedListId: string | null = null;
  if (memberListIds) {
    for (const id of memberListIds) {
      if (ownedListIds.has(id)) {
        matchedOwnedListId = id;
        break;
      }
    }
  }
  const isOwned = matchedOwnedListId !== null;

  const isWishlisted = primaryWishlist
    ? (memberListIds?.has(primaryWishlist.id) ?? false)
    : false;

  let customSavedCount = 0;
  if (memberListIds && memberListIds.size > 0) {
    for (const list of lists) {
      if (list.systemKind === 'custom' && memberListIds.has(list.id)) {
        customSavedCount++;
      }
    }
  }

  const ownedPending =
    isAutoCreatingOwned ||
    (matchedOwnedListId
      ? pendingKeys.has(`${matchedOwnedListId}__${cleanProductId}`)
      : primaryOwnedList
        ? pendingKeys.has(`${primaryOwnedList.id}__${cleanProductId}`)
        : false);

  const wishlistPending =
    isAutoCreatingWishlist ||
    (primaryWishlist
      ? pendingKeys.has(`${primaryWishlist.id}__${cleanProductId}`)
      : false);

  useEffect(() => {
    onPopoverOpenChange?.(isPopoverOpen);
  }, [isPopoverOpen, onPopoverOpenChange]);

  useEffect(() => {
    if (!isPopoverOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsPopoverOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsPopoverOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPopoverOpen]);

  const handleToggleOwned = async () => {
    if (!user) {
      setIsPopoverOpen(true);
      return;
    }
    if (ownedPending) return;

    const targetListId = matchedOwnedListId ?? primaryOwnedList?.id ?? null;
    if (targetListId) {
      await toggleGameInList(targetListId, {
        productId: cleanProductId,
        title,
      });
      return;
    }

    setIsAutoCreatingOwned(true);
    await createList(
      {
        name: 'Ya lo tengo',
        description: 'Juegos que ya están en tu biblioteca Xbox o PC.',
        accent: 'green',
        systemKind: 'owned',
      },
      { productId: cleanProductId, title }
    );
    setIsAutoCreatingOwned(false);
  };

  const handleToggleWishlist = async () => {
    if (!user) {
      setIsPopoverOpen(true);
      return;
    }
    if (wishlistPending) return;

    if (primaryWishlist) {
      await toggleGameInList(primaryWishlist.id, {
        productId: cleanProductId,
        title,
      });
      return;
    }

    setIsAutoCreatingWishlist(true);
    await createList(
      {
        name: 'Deseados',
        description: 'Títulos que estás siguiendo para comprar en oferta.',
        accent: 'blue',
        systemKind: 'wishlist',
      },
      { productId: cleanProductId, title }
    );
    setIsAutoCreatingWishlist(false);
  };

  const handleQuickCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed || isCreating) return;

    setIsCreating(true);
    const createdId = await createList(
      { name: trimmed, accent: 'blue', systemKind: 'custom' },
      { productId: cleanProductId, title }
    );
    setIsCreating(false);
    if (createdId) {
      setNewListName('');
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative rounded-b-[11px] border-t border-[#2B303B] bg-[#16191E] px-1.5 py-1.5 sm:px-2.5 sm:py-2"
    >
      <div className="flex items-center gap-1 sm:gap-1.5">
        {/* Botón rápido 1: Ya lo tengo */}
        <button
          type="button"
          disabled={ownedPending}
          aria-pressed={isOwned}
          aria-label={
            isOwned
              ? `Quitar ${title} de Ya lo tengo`
              : `Marcar ${title} en Ya lo tengo`
          }
          title={isOwned ? 'En tu lista Ya lo tengo' : 'Añadir a Ya lo tengo'}
          onClick={() => {
            void handleToggleOwned();
          }}
          className={`inline-flex h-7 min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] disabled:opacity-60 sm:h-8 sm:rounded-lg sm:px-2 ${
            isOwned
              ? 'bg-[#1D2C24] text-[#78C894] hover:bg-[#24382D]'
              : 'bg-[#20242C] text-[#A3AAB5] hover:bg-[#282D37] hover:text-[#F2F4F7]'
          }`}
        >
          {ownedPending ? (
            <Loader2
              className="h-3.5 w-3.5 shrink-0 animate-spin"
              aria-hidden="true"
            />
          ) : (
            <Check
              className={`h-3.5 w-3.5 shrink-0 ${isOwned ? '' : 'opacity-75'}`}
              aria-hidden="true"
            />
          )}
          <span className="hidden truncate sm:inline">Lo tengo</span>
        </button>

        {/* Botón rápido 2: Deseados */}
        <button
          type="button"
          disabled={wishlistPending}
          aria-pressed={isWishlisted}
          aria-label={
            isWishlisted
              ? `Quitar ${title} de Deseados`
              : `Añadir ${title} a Deseados`
          }
          title={isWishlisted ? 'En tu lista Deseados' : 'Añadir a Deseados'}
          onClick={() => {
            void handleToggleWishlist();
          }}
          className={`inline-flex h-7 min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] disabled:opacity-60 sm:h-8 sm:rounded-lg sm:px-2 ${
            isWishlisted
              ? 'bg-[#202935] text-[#7EAAD8] hover:bg-[#273342]'
              : 'bg-[#20242C] text-[#A3AAB5] hover:bg-[#282D37] hover:text-[#F2F4F7]'
          }`}
        >
          {wishlistPending ? (
            <Loader2
              className="h-3.5 w-3.5 shrink-0 animate-spin"
              aria-hidden="true"
            />
          ) : (
            <Heart
              className={`h-3.5 w-3.5 shrink-0 ${
                isWishlisted ? 'fill-current' : 'opacity-75'
              }`}
              aria-hidden="true"
            />
          )}
          <span className="hidden truncate sm:inline">Deseado</span>
        </button>

        {/* Botón rápido 3: + Listas (selector de cualquier lista) */}
        <button
          type="button"
          aria-expanded={isPopoverOpen}
          aria-label={`Agregar o quitar ${title} en cualquier lista`}
          title={
            customSavedCount > 0
              ? `En ${customSavedCount} ${customSavedCount === 1 ? 'lista personalizada' : 'listas personalizadas'}`
              : 'Añadir a cualquier lista'
          }
          onClick={() => setIsPopoverOpen((prev) => !prev)}
          className={`inline-flex h-7 min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] sm:h-8 sm:flex-none sm:shrink-0 sm:rounded-lg sm:px-2 ${
            customSavedCount > 0 || isPopoverOpen
              ? 'bg-[#262B35] text-[#F2F4F7] hover:bg-[#2E3440]'
              : 'bg-[#20242C] text-[#A3AAB5] hover:bg-[#282D37] hover:text-[#F2F4F7]'
          }`}
        >
          {customSavedCount > 0 ? (
            <ListChecks
              className="h-3.5 w-3.5 shrink-0 text-[#7EAAD8]"
              aria-hidden="true"
            />
          ) : (
            <ListPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">Listas</span>
          {customSavedCount > 0 && (
            <span className="rounded bg-[#1A1D22] px-1 py-0.25 text-[9.5px] font-bold text-[#7EAAD8] tabular-nums sm:text-[10px]">
              {customSavedCount}
            </span>
          )}
        </button>
      </div>

      {/* Selector de listas: hoja inferior centrada en móvil (sin recortes en 2 columnas) y popover hacia arriba en sm+ */}
      {isPopoverOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[1px] sm:hidden"
            onClick={() => setIsPopoverOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label={`Listas para ${title}`}
            className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-sm overflow-hidden rounded-xl border border-[#2B303B] bg-[#1A1D22] shadow-2xl sm:absolute sm:inset-auto sm:bottom-full sm:right-0 sm:z-30 sm:mx-0 sm:mb-2 sm:w-64 sm:max-w-none"
          >
            {!user ? (
              <div className="p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-[#F2F4F7]">
                    Guarda juegos en tus listas
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsPopoverOpen(false)}
                    aria-label="Cerrar selector de listas"
                    className="-mr-1 -mt-1 rounded p-1 text-[#8C94A3] hover:text-white sm:hidden"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#A3AAB5]">
                  Inicia sesión con Google para marcar los que ya tienes, guardar
                  deseados o crear listas por saga.
                </p>
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={async () => {
                    await signInWithGoogle();
                  }}
                  className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#107C10] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#158A15] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
                >
                  {isSigningIn ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Continuar con Google</span>
                </button>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between gap-2 border-b border-[#2B303B] px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold text-[#A3AAB5]">
                      Guardar en cualquier lista
                    </p>
                    <p className="truncate text-xs font-semibold text-[#F2F4F7] sm:hidden">
                      {title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsPopoverOpen(false)}
                    aria-label="Cerrar selector de listas"
                    className="rounded p-1 text-[#8C94A3] hover:text-white sm:hidden"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

              <div className="max-h-52 space-y-0.5 overflow-y-auto p-1.5">
                {lists.length === 0 ? (
                  <p className="px-2 py-3 text-center text-xs text-[#747C89]">
                    Aún no tienes listas creadas.
                  </p>
                ) : (
                  lists.map((list) => {
                    const checked = memberListIds?.has(list.id) ?? false;
                    const pendingKey = `${list.id}__${cleanProductId}`;
                    const isPending = pendingKeys.has(pendingKey);
                    const accentMeta = LIST_ACCENT_META[list.accent];

                    return (
                      <button
                        key={list.id}
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          toggleGameInList(list.id, {
                            productId: cleanProductId,
                            title,
                          })
                        }
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] ${
                          checked
                            ? `${accentMeta.softBgClass} ${accentMeta.softTextClass}`
                            : 'text-[#D1D5DB] hover:bg-[#22262E] hover:text-white'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${accentMeta.dotClass}`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{list.name}</span>
                        </span>
                        <span className="shrink-0">
                          {isPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : checked ? (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : null}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleQuickCreate}
                className="flex items-center gap-1.5 border-t border-[#2B303B] bg-[#14171C] p-2"
              >
                <input
                  type="text"
                  maxLength={LIST_NAME_MAX}
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="Nueva lista (ej. Saga Halo)..."
                  aria-label="Crear nueva lista y guardar este juego"
                  className="h-8 min-w-0 flex-1 rounded-md border border-[#2B303B] bg-[#1A1D22] px-2 text-xs text-[#F2F4F7] placeholder-[#747C89] focus:border-[#78C894] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newListName.trim() || isCreating}
                  aria-label="Crear lista y añadir juego"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#107C10] text-white transition-colors hover:bg-[#158A15] disabled:opacity-40"
                >
                  {isCreating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                </button>
              </form>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
