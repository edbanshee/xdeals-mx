import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Loader2,
  LogIn,
  Plus,
} from 'lucide-react';
import { useUserLists } from '../contexts/UserListsContext';
import { sanitizeProductId } from '../services/listsService';
import { LIST_ACCENT_META, LIST_NAME_MAX } from '../types/lists';

interface CardListPopoverProps {
  productId: string;
  title: string;
  onOpenChange?: (open: boolean) => void;
}

export function CardListPopover({
  productId,
  title,
  onOpenChange,
}: CardListPopoverProps) {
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

  const [isOpen, setIsOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const cleanProductId = sanitizeProductId(productId);
  const memberListIds = productToListIds.get(cleanProductId);
  const savedCount = memberListIds?.size ?? 0;

  let isOwned = false;
  if (memberListIds) {
    for (const id of memberListIds) {
      if (ownedListIds.has(id)) {
        isOwned = true;
        break;
      }
    }
  }

  useEffect(() => {
    onOpenChange?.(isOpen);
  }, [isOpen, onOpenChange]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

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
    <div ref={containerRef} className="absolute left-2.5 top-2.5 z-20">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        aria-expanded={isOpen}
        aria-label={
          savedCount > 0
            ? `Guardado en ${savedCount} ${savedCount === 1 ? 'lista' : 'listas'}. Editar listas de ${title}`
            : `Guardar ${title} en una lista`
        }
        title={
          isOwned
            ? 'En tu biblioteca (clic para gestionar listas)'
            : savedCount > 0
              ? `En ${savedCount} ${savedCount === 1 ? 'lista' : 'listas'}`
              : 'Guardar en una lista'
        }
        className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold shadow-sm backdrop-blur-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] ${
          isOwned
            ? 'bg-[#1D2C24]/95 text-[#78C894] hover:bg-[#24382D]'
            : savedCount > 0
              ? 'bg-[#202935]/95 text-[#7EAAD8] hover:bg-[#273342]'
              : 'bg-[#121417]/80 text-[#D1D5DB] hover:bg-[#1A1D22] hover:text-white'
        }`}
      >
        {isOwned ? (
          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : savedCount > 0 ? (
          <BookmarkCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        {savedCount > 0 && (
          <span className="text-[11px] tabular-nums">{savedCount}</span>
        )}
      </button>

      {isOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-label={`Listas para ${title}`}
          className="absolute left-0 top-10 z-30 w-64 overflow-hidden rounded-xl border border-[#2B303B] bg-[#1A1D22] shadow-2xl"
        >
          {!user ? (
            <div className="p-3.5">
              <p className="text-xs font-semibold text-[#F2F4F7]">
                Guarda juegos en tus listas
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#A3AAB5]">
                Inicia sesión con Google para organizar los juegos que ya tienes,
                tus deseados o listas por saga.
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
              <div className="border-b border-[#2B303B] px-3 py-2">
                <p className="truncate text-[11px] font-semibold text-[#A3AAB5]">
                  Guardar en listas
                </p>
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
      )}
    </div>
  );
}
