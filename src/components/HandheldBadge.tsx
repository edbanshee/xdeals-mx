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
      : 'gap-1 rounded px-2 py-0.5 text-[11px]';

  const iconClasses = size === 'md' ? 'h-3.5 w-3.5 shrink-0' : 'h-3 w-3 shrink-0';

  return (
    <span
      title={`Compatibilidad portátil: ${meta.officialLabel}`}
      className={`inline-flex items-center border font-semibold whitespace-nowrap ${sizeClasses} ${meta.badgeClasses}`}
    >
      <HandheldStatusIcon status={status} className={iconClasses} />
      <span>{label}</span>
    </span>
  );
}
