import type { HandheldCompatibility } from '../types/deals';

export interface HandheldMeta {
  status: HandheldCompatibility;
  shortLabel: string;
  officialLabel: string;
  drawerTitle: string;
  drawerDescription: string;
  badgeClasses: string;
  drawerContainerClasses: string;
  drawerTitleClasses: string;
}

export const HANDHELD_META: Record<HandheldCompatibility, HandheldMeta> = {
  verified: {
    status: 'verified',
    shortLabel: 'Optimizado portátil',
    officialLabel: 'Optimizado para dispositivos portátiles',
    drawerTitle: 'Optimizado para dispositivos portátiles',
    drawerDescription:
      'Verificado por Xbox para ejecutarse con fluidez en PC portátiles como ROG Xbox Ally: controles integrados listos desde el inicio, interfaz legible en pantalla compacta y rendimiento ajustado sin configuración adicional.',
    badgeClasses:
      'border-[#22C55E]/40 bg-[#107C10]/20 text-[#86EFAC]',
    drawerContainerClasses:
      'border-[#22C55E]/35 bg-[#107C10]/10',
    drawerTitleClasses: 'text-[#86EFAC]',
  },
  playable: {
    status: 'playable',
    shortLabel: 'Mayormente compatible',
    officialLabel: 'Mayormente compatible',
    drawerTitle: 'Mayormente compatible en portátiles',
    drawerDescription:
      'Jugable en PC portátiles como ROG Xbox Ally, aunque puede requerir ajustes menores dentro del juego (como escalar texto, cambiar resolución o usar el teclado táctil ocasionalmente en menús o lanzadores).',
    badgeClasses:
      'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FCD34D]',
    drawerContainerClasses:
      'border-[#F59E0B]/35 bg-[#F59E0B]/10',
    drawerTitleClasses: 'text-[#FCD34D]',
  },
  unsupported: {
    status: 'unsupported',
    shortLabel: 'No compatible',
    officialLabel: 'No compatible',
    drawerTitle: 'No compatible con dispositivos portátiles',
    drawerDescription:
      'Xbox marca este título como no compatible actualmente en PC portátiles como ROG Xbox Ally (por requisitos técnicos, sistema antitrampas o falta de soporte de controles en formato portátil). Sí funciona en tu consola Xbox o PC de escritorio compatible.',
    badgeClasses:
      'border-[#EF4444]/35 bg-[#EF4444]/12 text-[#FCA5A5]',
    drawerContainerClasses:
      'border-[#EF4444]/35 bg-[#EF4444]/10',
    drawerTitleClasses: 'text-[#FCA5A5]',
  },
  unknown: {
    status: 'unknown',
    shortLabel: 'No probado',
    officialLabel: 'No probado',
    drawerTitle: 'Aún no probado en dispositivos portátiles',
    drawerDescription:
      'Microsoft todavía no ha publicado una evaluación oficial de compatibilidad portátil para este juego. Al ser Xbox Play Anywhere puedes instalarlo en tu ROG Xbox Ally, pero el rendimiento o la lectura en pantalla aún no están certificados.',
    badgeClasses:
      'border-[#374151] bg-[#1F2430]/70 text-[#9CA3AF]',
    drawerContainerClasses:
      'border-[#262B36] bg-[#0F1115]',
    drawerTitleClasses: 'text-[#D1D5DB]',
  },
};

export function getHandheldMeta(status: HandheldCompatibility): HandheldMeta {
  return HANDHELD_META[status] ?? HANDHELD_META.unknown;
}
