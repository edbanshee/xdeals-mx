import { useEffect, useState, type FormEvent } from 'react';
import { Check, Trash2, X } from 'lucide-react';
import {
  LIST_ACCENTS,
  LIST_ACCENT_META,
  LIST_DESC_MAX,
  LIST_NAME_MAX,
  type ListAccent,
  type ListSystemKind,
  type UserList,
} from '../types/lists';

interface ListEditorModalProps {
  isOpen: boolean;
  editingList: UserList | null;
  onClose: () => void;
  onSave: (payload: {
    name: string;
    description: string;
    accent: ListAccent;
    systemKind: ListSystemKind;
  }) => Promise<boolean>;
  onDelete?: (listId: string) => Promise<boolean>;
}

export function ListEditorModal({
  isOpen,
  editingList,
  onClose,
  onSave,
  onDelete,
}: ListEditorModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [accent, setAccent] = useState<ListAccent>('blue');
  const [isOwnedCollection, setIsOwnedCollection] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingList) {
      setName(editingList.name);
      setDescription(editingList.description);
      setAccent(editingList.accent);
      setIsOwnedCollection(editingList.systemKind === 'owned');
    } else {
      setName('');
      setDescription('');
      setAccent('blue');
      setIsOwnedCollection(false);
    }
    setError(null);
    setConfirmingDelete(false);
    setIsSubmitting(false);
  }, [isOpen, editingList]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Escribe un nombre para tu lista.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    const systemKind: ListSystemKind = isOwnedCollection
      ? 'owned'
      : editingList?.systemKind === 'wishlist'
        ? 'wishlist'
        : 'custom';

    const ok = await onSave({
      name: trimmedName.slice(0, LIST_NAME_MAX),
      description: description.trim().slice(0, LIST_DESC_MAX),
      accent,
      systemKind,
    });

    setIsSubmitting(false);
    if (ok) {
      onClose();
    } else {
      setError('No se pudo guardar la lista. Intenta nuevamente.');
    }
  };

  const handleDelete = async () => {
    if (!editingList || !onDelete) return;
    setIsSubmitting(true);
    const ok = await onDelete(editingList.id);
    setIsSubmitting(false);
    if (ok) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="list-editor-title"
    >
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#2B303B] bg-[#1A1D22] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2B303B] px-5 py-4">
          <h2
            id="list-editor-title"
            className="font-display text-base font-bold text-[#F2F4F7]"
          >
            {editingList ? 'Editar lista' : 'Nueva lista'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B303B] bg-[#22262E] text-[#A3AAB5] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="list-name-input"
                className="text-xs font-semibold text-[#D1D5DB]"
              >
                Nombre de la lista
              </label>
              <span className="text-[11px] text-[#747C89] tabular-nums">
                {name.length}/{LIST_NAME_MAX}
              </span>
            </div>
            <input
              id="list-name-input"
              type="text"
              maxLength={LIST_NAME_MAX}
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Ej. Saga Metro, Resident Evil, Pendientes..."
              className="mt-1.5 h-10 w-full rounded-lg border border-[#2B303B] bg-[#14171C] px-3 text-sm text-[#F2F4F7] placeholder-[#747C89] transition-colors focus:border-[#78C894] focus:outline-none focus:ring-1 focus:ring-[#78C894]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="list-desc-input"
                className="text-xs font-semibold text-[#D1D5DB]"
              >
                Descripción{' '}
                <span className="font-normal text-[#747C89]">(opcional)</span>
              </label>
              <span className="text-[11px] text-[#747C89] tabular-nums">
                {description.length}/{LIST_DESC_MAX}
              </span>
            </div>
            <textarea
              id="list-desc-input"
              rows={2}
              maxLength={LIST_DESC_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Nota breve para identificar esta colección..."
              className="mt-1.5 w-full resize-none rounded-lg border border-[#2B303B] bg-[#14171C] px-3 py-2 text-sm text-[#F2F4F7] placeholder-[#747C89] transition-colors focus:border-[#78C894] focus:outline-none focus:ring-1 focus:ring-[#78C894]"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#D1D5DB]">
              Color identificador
            </span>
            <div className="mt-2 flex items-center gap-2.5">
              {LIST_ACCENTS.map((item) => {
                const meta = LIST_ACCENT_META[item];
                const selected = accent === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setAccent(item)}
                    aria-label={`Color ${meta.label}`}
                    aria-pressed={selected}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894] ${
                      meta.swatchClass
                    } ${selected ? 'scale-105 ring-2 ring-[#F2F4F7] ring-offset-2 ring-offset-[#1A1D22]' : 'opacity-75 hover:opacity-100'}`}
                  >
                    {selected && (
                      <Check
                        className="h-4 w-4 text-[#121417]"
                        strokeWidth={2.8}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#2B303B] bg-[#14171C] p-3">
            <input
              type="checkbox"
              checked={isOwnedCollection}
              onChange={(e) => setIsOwnedCollection(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#3A404E] bg-[#22262E] accent-[#107C10]"
            />
            <span className="text-xs leading-relaxed text-[#C9CFD9]">
              <span className="block font-semibold text-[#F2F4F7]">
                Marcar como biblioteca de juegos comprados
              </span>
              Los títulos en esta lista se ocultarán al activar el filtro
              «Ocultar los que ya tengo».
            </span>
          </label>

          {error && (
            <p className="rounded-lg bg-[#2E2023] px-3 py-2 text-xs text-[#DF8E92]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2B303B] pt-4">
            {editingList && onDelete ? (
              confirmingDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleDelete}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2E2023] px-3 text-xs font-semibold text-[#DF8E92] transition-colors hover:bg-[#3A272B] disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Confirmar borrado</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="h-9 rounded-lg px-2.5 text-xs font-medium text-[#A3AAB5] hover:text-white"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#DF8E92] transition-colors hover:bg-[#2E2023]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Eliminar lista</span>
                </button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-lg border border-[#2B303B] bg-[#22262E] px-3.5 text-xs font-semibold text-[#D1D5DB] transition-colors hover:bg-[#2B303B] hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="h-9 rounded-lg bg-[#107C10] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#158A15] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
              >
                {isSubmitting
                  ? 'Guardando…'
                  : editingList
                    ? 'Guardar cambios'
                    : 'Crear lista'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
