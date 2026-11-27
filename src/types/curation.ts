export type CurationStatus = 'verified' | 'partial' | 'excluded';

export type EffectiveCurationStatus = CurationStatus | 'unverified';

export type CurationFilter =
  | 'all'
  | 'verified'
  | 'partial'
  | 'only_cross_buy'
  | 'only_cross_save'
  | 'no_shared_achievements'
  | 'unverified';

export type CurationPresetId =
  | 'verified'
  | 'only_cross_buy'
  | 'only_cross_save'
  | 'no_shared_achievements'
  | 'excluded';

export interface CurationFlags {
  crossBuy: boolean;
  crossSave: boolean;
  sharedAchievements: boolean;
}

export interface CatalogCuration extends CurationFlags {
  productId: string;
  titleSnapshot: string;
  status: CurationStatus;
  note: string;
  updatedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CurationSaveInput extends CurationFlags {
  productId: string;
  titleSnapshot: string;
  note: string;
}

// Constantes sincronizadas con firebase-blueprint.json y firestore.rules
export const CURATION_TITLE_MAX = 200;
export const CURATION_NOTE_MAX = 240;

const RAW_ADMIN_EMAIL =
  typeof import.meta.env.VITE_ADMIN_EMAIL === 'string' &&
  import.meta.env.VITE_ADMIN_EMAIL.trim()
    ? import.meta.env.VITE_ADMIN_EMAIL.trim()
    : 'theneonspartan@gmail.com';

export const ADMIN_EMAIL = RAW_ADMIN_EMAIL.replace(/^["']+|["']+$/g, '')
  .trim()
  .toLowerCase();

export function deriveCurationStatus(flags: CurationFlags): CurationStatus {
  if (!flags.crossBuy && !flags.crossSave) {
    return 'excluded';
  }
  if (flags.crossBuy && flags.crossSave && flags.sharedAchievements) {
    return 'verified';
  }
  return 'partial';
}

export const CURATION_PRESETS: Record<
  CurationPresetId,
  {
    id: CurationPresetId;
    label: string;
    shortLabel: string;
    description: string;
    flags: CurationFlags;
    status: CurationStatus;
  }
> = {
  verified: {
    id: 'verified',
    label: 'Verificado completo',
    shortLabel: 'Verificado',
    description: 'Cross-Buy, Cross-Save y logros compartidos confirmados.',
    flags: { crossBuy: true, crossSave: true, sharedAchievements: true },
    status: 'verified',
  },
  only_cross_buy: {
    id: 'only_cross_buy',
    label: 'Solo Cross-Buy',
    shortLabel: 'Solo Cross-Buy',
    description: 'Compra única en Xbox y PC, pero sin guardado cruzado.',
    flags: { crossBuy: true, crossSave: false, sharedAchievements: true },
    status: 'partial',
  },
  only_cross_save: {
    id: 'only_cross_save',
    label: 'Solo Cross-Save',
    shortLabel: 'Solo Cross-Save',
    description: 'Comparte progreso, pero exige comprar consola y PC aparte.',
    flags: { crossBuy: false, crossSave: true, sharedAchievements: true },
    status: 'partial',
  },
  no_shared_achievements: {
    id: 'no_shared_achievements',
    label: 'Sin logros compartidos',
    shortLabel: 'Sin logros',
    description: 'Cross-Buy y Cross-Save activos, listas de logros separadas.',
    flags: { crossBuy: true, crossSave: true, sharedAchievements: false },
    status: 'partial',
  },
  excluded: {
    id: 'excluded',
    label: 'Descartar juego',
    shortLabel: 'Descartado',
    description: 'Ni Cross-Buy ni Cross-Save. Se oculta del catálogo público.',
    flags: { crossBuy: false, crossSave: false, sharedAchievements: false },
    status: 'excluded',
  },
};

export interface CurationBadgeMeta {
  effectiveStatus: EffectiveCurationStatus;
  shortLabel: string;
  fullLabel: string;
  description: string;
  tone: 'green' | 'amber' | 'blue' | 'rose' | 'neutral';
  badgeClasses: string;
  panelClasses: string;
  titleClasses: string;
}

export function getCurationBadgeMeta(
  curation?: CatalogCuration | null
): CurationBadgeMeta {
  if (!curation) {
    return {
      effectiveStatus: 'unverified',
      shortLabel: 'Sin comprobar',
      fullLabel: 'Play Anywhere sin comprobar',
      description:
        'Microsoft incluye la etiqueta oficial Play Anywhere, pero sus capacidades reales (Cross-Buy, Cross-Save y logros) aún no se han comprobado manualmente.',
      tone: 'neutral',
      badgeClasses: 'bg-[#252A34] text-[#9AA2B0]',
      panelClasses: 'border-[#2B303B] bg-[#1C2027]',
      titleClasses: 'text-[#C9CFD9]',
    };
  }

  if (curation.status === 'verified') {
    return {
      effectiveStatus: 'verified',
      shortLabel: 'Verificado',
      fullLabel: 'Play Anywhere verificado',
      description:
        'Comprobado manualmente: incluye compra única (Cross-Buy), progreso sincronizado (Cross-Save) y logros compartidos entre consola Xbox y PC.',
      tone: 'green',
      badgeClasses: 'bg-[#1D2C24] text-[#78C894]',
      panelClasses: 'border-[#2B303B] bg-[#17211C]',
      titleClasses: 'text-[#78C894]',
    };
  }

  if (curation.status === 'excluded') {
    return {
      effectiveStatus: 'excluded',
      shortLabel: 'Descartado',
      fullLabel: 'Descartado (No es Play Anywhere)',
      description:
        'No cumple con Cross-Buy ni con Cross-Save. Oculto del catálogo público.',
      tone: 'rose',
      badgeClasses: 'bg-[#2E2023] text-[#DF8E92]',
      panelClasses: 'border-[#3A272B] bg-[#251A1D]',
      titleClasses: 'text-[#DF8E92]',
    };
  }

  // Parciales
  if (curation.crossBuy && !curation.crossSave) {
    const label = curation.sharedAchievements
      ? 'Solo Cross-Buy'
      : 'Solo Cross-Buy · Sin logros';
    return {
      effectiveStatus: 'partial',
      shortLabel: label,
      fullLabel: `Play Anywhere parcial: ${label}`,
      description: curation.sharedAchievements
        ? 'Una sola compra desbloquea el juego en Xbox y PC, pero las partidas guardadas no se transfieren entre plataformas.'
        : 'Una sola compra desbloquea Xbox y PC, pero no comparte partidas guardadas ni lista de logros.',
      tone: 'amber',
      badgeClasses: 'bg-[#2D271C] text-[#DFB76A]',
      panelClasses: 'border-[#3D3424] bg-[#241F17]',
      titleClasses: 'text-[#DFB76A]',
    };
  }

  if (!curation.crossBuy && curation.crossSave) {
    const label = curation.sharedAchievements
      ? 'Solo Cross-Save'
      : 'Solo Cross-Save · Sin logros';
    return {
      effectiveStatus: 'partial',
      shortLabel: label,
      fullLabel: `Play Anywhere parcial: ${label}`,
      description: curation.sharedAchievements
        ? 'El progreso se sincroniza entre Xbox y PC, pero se necesita comprar cada versión por separado.'
        : 'Comparte progreso guardado, pero requiere comprar consola y PC por separado y tiene listas de logros independientes.',
      tone: 'blue',
      badgeClasses: 'bg-[#1E2733] text-[#8DB4E2]',
      panelClasses: 'border-[#2A3748] bg-[#171F29]',
      titleClasses: 'text-[#8DB4E2]',
    };
  }

  // crossBuy && crossSave && !sharedAchievements
  return {
    effectiveStatus: 'partial',
    shortLabel: 'Sin logros compartidos',
    fullLabel: 'Play Anywhere parcial: Sin logros compartidos',
    description:
      'Incluye compra única y guardado cruzado entre Xbox y PC, pero consola y PC manejan listas de logros separadas.',
    tone: 'rose',
    badgeClasses: 'bg-[#2E2023] text-[#DF8E92]',
    panelClasses: 'border-[#3A272B] bg-[#241A1D]',
    titleClasses: 'text-[#DF8E92]',
  };
}

export function matchesCurationFilter(
  curation: CatalogCuration | undefined,
  filter: CurationFilter,
  hidePartial: boolean
): boolean {
  if (hidePartial && curation?.status === 'partial') {
    return false;
  }

  switch (filter) {
    case 'all':
      return true;
    case 'verified':
      return curation?.status === 'verified';
    case 'partial':
      return curation?.status === 'partial';
    case 'only_cross_buy':
      return Boolean(
        curation?.status === 'partial' &&
          curation.crossBuy &&
          !curation.crossSave
      );
    case 'only_cross_save':
      return Boolean(
        curation?.status === 'partial' &&
          !curation.crossBuy &&
          curation.crossSave
      );
    case 'no_shared_achievements':
      return Boolean(
        curation?.status === 'partial' && !curation.sharedAchievements
      );
    case 'unverified':
      return !curation;
    default:
      return true;
  }
}
