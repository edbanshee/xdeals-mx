import { AlertCircle, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import type { HandheldCompatibility } from '../types/deals';
import { getHandheldMeta } from '../utils/handheld';

interface HandheldBadgeProps {
  status: HandheldCompatibility;
  size?: 'sm' | 'md';
  showOfficialLabel?: boolean;
}

export function HandheldStatusIcon({
  status,
  className = 'h-3 w-3',
}: {
  status: HandheldCompatibility;
  className?: string;
}) {
  if (status === 'verified') {
    return <CheckCircle2 className={className} aria-hidden="true" />;
  }
  if (status === 'playable') {
    return <AlertCircle className={className} aria-hidden="true" />;
  }
  if (status === 'unsupported') {
    return <XCircle className={className} aria-hidden="true" />;
  }
  return <HelpCircle className={className} aria-hidden="true" />;
}

export function HandheldBadge({
  status,
  size = 'sm',
  showOfficialLabel = false,
}: HandheldBadgeProps) {
  const meta = getHandheldMeta(status);
  const label = showOfficialLabel ? meta.officialLabel : meta.shortLabel;

  const sizeClasses =
    size === 'md'
      ? 'gap-1.5 rounded-md px-2.5 py-1 text-xs'
      : 'max-w-full gap-0.5 rounded px-1.5 py-0.5 text-[9.5px] leading-tight sm:gap-1 sm:px-2 sm:text-[11px]';

  const iconClasses =
    size === 'md'
      ? 'h-3.5 w-3.5 shrink-0'
      : 'h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3';

  return (
    <span
      title={`Compatibilidad portátil: ${meta.officialLabel}`}
      className={`inline-flex items-center font-medium whitespace-nowrap ${sizeClasses} ${meta.badgeClasses}`}
    >
      <HandheldStatusIcon status={status} className={iconClasses} />
      <span className="truncate">{label}</span>
    </span>
  );
}
