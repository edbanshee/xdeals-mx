export type SortOption = 'discount_desc' | 'price_asc' | 'title_asc';

export interface PricePoint {
  id: string;
  basePrice: number;
  salePrice: number;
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
  requiresGamePassForDeal: boolean;
  isFree: boolean;
  basePrice: number;
  currentPrice: number;
  lowestPrice: number;
  discountPercent: number;
  isHistoricalLow: boolean;
  dealEndsAt: string | null;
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
  onlyHistoricalLow: boolean;
  onlyGamePass: boolean;
  onlyFree: boolean;
  sortBy: SortOption;
}
