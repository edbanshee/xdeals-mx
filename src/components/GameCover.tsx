import { useState } from 'react';
import { Gamepad2 } from 'lucide-react';

interface GameCoverProps {
  src: string | null;
  title: string;
  publisher: string;
  className?: string;
}

const FALLBACK_GRADIENTS = [
  'from-[#132A1E] via-[#181B22] to-[#0F1115]',
  'from-[#0E2733] via-[#181B22] to-[#0F1115]',
  'from-[#241E30] via-[#181B22] to-[#0F1115]',
  'from-[#292017] via-[#181B22] to-[#0F1115]',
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
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, #9CA3AF 1px, transparent 0)',
            backgroundSize: '20px 20px',
          }}
        />
        <Gamepad2
          className="relative mb-2.5 h-8 w-8 text-[#22C55E]/70"
          aria-hidden="true"
        />
        <p className="relative line-clamp-2 font-display text-sm font-bold text-[#F3F4F6]">
          {title}
        </p>
        <p className="relative mt-1 truncate max-w-full text-[11px] text-[#9CA3AF]">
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
