import type { CurationFilter } from './curation';

export type SortOption = 'discount_desc' | 'price_asc' | 'title_asc';

export type AvailabilityStatus =
  | 'available'
  | 'free'
  | 'coming_soon'
  | 'bundle_only';

export type AvailabilityFilter = 'all' | AvailabilityStatus;

export type HandheldCompatibility =
  | 'verified'
  | 'playable'
  | 'unsupported'
  | 'unknown';

export type HandheldFilter = 'all' | 'playable_any' | HandheldCompatibility;

export interface PricePoint {
  id: string;
  basePrice: number;
  salePrice: number;
  gamePassPrice?: number | null;
  recordedAt: string;
}

export interface GameDeal {
  listingId: string;
  gameId: string;
  title: string;
  slug: string;
  coverUrl: string | null;
  publisher: string;
  releaseDate: string | null;
  storeProductId: string;
  market: string;
  currency: string;
  isPlayAnywhere: true;
  isGamePass: boolean;
  availabilityStatus: AvailabilityStatus;
  handheldCompatibility: HandheldCompatibility;
  isFree: boolean;
  requiresGamePassForDeal: boolean;
  hasExclusiveGamePassDeal: boolean;
  basePrice: number;
  currentPrice: number;
  lowestPrice: number;
  discountPercent: number;
  gamePassPrice: number | null;
  lowestGamePassPrice: number | null;
  gamePassDiscountPercent: number;
  bestDiscountPercent: number;
  isHistoricalLow: boolean;
  isGamePassHistoricalLow: boolean;
  dealEndsAt: string | null;
  gamePassDealEndsAt: string | null;
  storeUrl: string;
  updatedAt: string;
  priceHistory: PricePoint[];
  priceHistoryLoaded?: boolean;
}

export type DataSourceMode = 'supabase' | 'demo' | 'demo_fallback';

export interface DealsResponse {
  deals: GameDeal[];
  mode: DataSourceMode;
  errorMessage?: string;
}

export interface FilterState {
  searchQuery: string;
  onlyOnSale: boolean;
  onlyGamePassDeals: boolean;
  onlyHistoricalLow: boolean;
  onlyGamePass: boolean;
  availabilityFilter: AvailabilityFilter;
  maxPriceMxn: number | null;
  handheldFilter: HandheldFilter;
  curationFilter: CurationFilter;
  hidePartialPlayAnywhere: boolean;
  selectedListId: string | null;
  hideOwned: boolean;
  sortBy: SortOption;
}
