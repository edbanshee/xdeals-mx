export type ListSystemKind = 'owned' | 'wishlist' | 'custom';

export type ListAccent = 'green' | 'blue' | 'amber' | 'rose' | 'slate';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  defaultListsSeeded: boolean;
}

export interface UserList {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  systemKind: ListSystemKind;
  accent: ListAccent;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserListItem {
  id: string;
  ownerId: string;
  listId: string;
  productId: string;
  title: string;
  addedAtMs: number;
}

// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const LIST_NAME_MIN = 1;
export const LIST_NAME_MAX = 60;
export const LIST_DESC_MAX = 160;
export const ITEM_TITLE_MAX = 200;
export const PRODUCT_ID_MAX = 64;
export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export const LIST_ACCENTS: ListAccent[] = [
  'green',
  'blue',
  'amber',
  'rose',
  'slate',
];

export const LIST_ACCENT_META: Record<
  ListAccent,
  {
    label: string;
    dotClass: string;
    softBgClass: string;
    softTextClass: string;
    swatchClass: string;
  }
> = {
  green: {
    label: 'Verde',
    dotClass: 'bg-[#78C894]',
    softBgClass: 'bg-[#1D2C24]',
    softTextClass: 'text-[#78C894]',
    swatchClass: 'bg-[#58B979]',
  },
  blue: {
    label: 'Azul',
    dotClass: 'bg-[#7EAAD8]',
    softBgClass: 'bg-[#202935]',
    softTextClass: 'text-[#7EAAD8]',
    swatchClass: 'bg-[#6F9ED0]',
  },
  amber: {
    label: 'Ámbar',
    dotClass: 'bg-[#DFB76A]',
    softBgClass: 'bg-[#2D271C]',
    softTextClass: 'text-[#DFB76A]',
    swatchClass: 'bg-[#D6AD5C]',
  },
  rose: {
    label: 'Coral',
    dotClass: 'bg-[#DF8E92]',
    softBgClass: 'bg-[#2E2023]',
    softTextClass: 'text-[#DF8E92]',
    swatchClass: 'bg-[#D27D82]',
  },
  slate: {
    label: 'Pizarra',
    dotClass: 'bg-[#9AA2B0]',
    softBgClass: 'bg-[#252A34]',
    softTextClass: 'text-[#C9CFD9]',
    swatchClass: 'bg-[#8C94A3]',
  },
};
