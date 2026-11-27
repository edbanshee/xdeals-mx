import { useState } from 'react';
import { Gamepad2 } from 'lucide-react';

interface GameCoverProps {
  src: string | null;
  title: string;
  publisher: string;
  className?: string;
}

const FALLBACK_GRADIENTS = [
  'from-[#1E2A23] via-[#1A1D22] to-[#121417]',
  'from-[#1E2530] via-[#1A1D22] to-[#121417]',
  'from-[#25212C] via-[#1A1D22] to-[#121417]',
  'from-[#2A241C] via-[#1A1D22] to-[#121417]',
];

function pickGradient(title: string): string {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) % FALLBACK_GRADIENTS.length;
  }
  return FALLBACK_GRADIENTS[Math.abs(hash) % FALLBACK_GRADIENTS.length];
}

export function GameCover({
  src,
  title,
  publisher,
  className = '',
}: GameCoverProps) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br p-5 text-center ${pickGradient(
          title
        )} ${className}`}
        aria-label={`Portada alternativa de ${title}`}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-12"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, #9AA2B0 1px, transparent 0)',
            backgroundSize: '20px 20px',
          }}
        />
        <Gamepad2
          className="relative mb-2.5 h-8 w-8 text-[#78C894]/70"
          aria-hidden="true"
        />
        <p className="relative line-clamp-2 font-display text-sm font-bold text-[#F2F4F7]">
          {title}
        </p>
        <p className="relative mt-1 max-w-full truncate text-[11px] text-[#A3AAB5]">
          {publisher}
        </p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`Portada de ${title}`}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${className}`}
    />
  );
}
