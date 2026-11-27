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
    badgeClasses: 'bg-[#1D2C24] text-[#78C894]',
    drawerContainerClasses: 'border-[#2B303B] bg-[#20242C]',
    drawerTitleClasses: 'text-[#78C894]',
  },
  playable: {
    status: 'playable',
    shortLabel: 'Mayormente compatible',
    officialLabel: 'Mayormente compatible',
    drawerTitle: 'Mayormente compatible en portátiles',
    drawerDescription:
      'Jugable en PC portátiles como ROG Xbox Ally, aunque puede requerir ajustes menores dentro del juego (como escalar texto, cambiar resolución o usar el teclado táctil ocasionalmente en menús o lanzadores).',
    badgeClasses: 'bg-[#2D271C] text-[#DFB76A]',
    drawerContainerClasses: 'border-[#2B303B] bg-[#20242C]',
    drawerTitleClasses: 'text-[#DFB76A]',
  },
  unsupported: {
    status: 'unsupported',
    shortLabel: 'No compatible',
    officialLabel: 'No compatible',
    drawerTitle: 'No compatible con dispositivos portátiles',
    drawerDescription:
      'Xbox marca este título como no compatible actualmente en PC portátiles como ROG Xbox Ally (por requisitos técnicos, sistema antitrampas o falta de soporte de controles en formato portátil). Sí funciona en tu consola Xbox o PC de escritorio compatible.',
    badgeClasses: 'bg-[#2E2023] text-[#DF8E92]',
    drawerContainerClasses: 'border-[#2B303B] bg-[#20242C]',
    drawerTitleClasses: 'text-[#DF8E92]',
  },
  unknown: {
    status: 'unknown',
    shortLabel: 'No probado',
    officialLabel: 'No probado',
    drawerTitle: 'Aún no probado en dispositivos portátiles',
    drawerDescription:
      'Microsoft todavía no ha publicado una evaluación oficial de compatibilidad portátil para este juego. Al ser Xbox Play Anywhere puedes instalarlo en tu ROG Xbox Ally, pero el rendimiento o la lectura en pantalla aún no están certificados.',
    badgeClasses: 'bg-[#232730] text-[#9AA2B0]',
    drawerContainerClasses: 'border-[#2B303B] bg-[#20242C]',
    drawerTitleClasses: 'text-[#D1D5DB]',
  },
};

export function getHandheldMeta(status: HandheldCompatibility): HandheldMeta {
  return HANDHELD_META[status] ?? HANDHELD_META.unknown;
}
