import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  HelpCircle,
} from 'lucide-react';
import {
  getCurationBadgeMeta,
  type CatalogCuration,
  type EffectiveCurationStatus,
} from '../types/curation';

export function CurationStatusIcon({
  status,
  className = 'h-3.5 w-3.5 shrink-0',
}: {
  status: EffectiveCurationStatus;
  className?: string;
}) {
  if (status === 'verified') {
    return <BadgeCheck className={className} aria-hidden="true" />;
  }
  if (status === 'partial') {
    return <AlertTriangle className={className} aria-hidden="true" />;
  }
  if (status === 'excluded') {
    return <Ban className={className} aria-hidden="true" />;
  }
  return <HelpCircle className={className} aria-hidden="true" />;
}

interface CurationBadgeProps {
  curation?: CatalogCuration | null;
  size?: 'sm' | 'md';
}

export function CurationBadge({ curation, size = 'sm' }: CurationBadgeProps) {
  const meta = getCurationBadgeMeta(curation);

  const sizeClasses =
    size === 'sm'
      ? 'max-w-full px-1.5 py-0.5 text-[9.5px] leading-tight gap-0.5 rounded sm:px-2 sm:text-[11px] sm:gap-1'
      : 'px-2.5 py-1 text-xs gap-1.5 rounded-md';

  const iconClasses =
    size === 'sm'
      ? 'h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3'
      : 'h-3.5 w-3.5 shrink-0';

  return (
    <span
      title={meta.description}
      className={`inline-flex items-center font-medium whitespace-nowrap ${sizeClasses} ${meta.badgeClasses}`}
    >
      <CurationStatusIcon
        status={meta.effectiveStatus}
        className={iconClasses}
      />
      <span className="truncate">{meta.shortLabel}</span>
    </span>
  );
}
