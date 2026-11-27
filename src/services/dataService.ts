import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEMO_DEALS } from '../data/demoDeals';
import type { DealsResponse, GameDeal, PricePoint } from '../types/deals';

interface RawGameRow {
  id: string;
  title: string;
  slug: string;
  cover_url: string | null;
  publisher: string | null;
  release_date: string | null;
}

interface RawPriceHistoryRow {
  id: string;
  base_price: number | string;
  sale_price: number | string;
  recorded_at: string;
}

interface RawListingRow {
  id: string;
  game_id: string;
  store_product_id: string;
  market: string;
  currency: string;
  is_play_anywhere: boolean;
  is_game_pass: boolean;
  requires_game_pass_for_deal?: boolean | null;
  base_price: number | string;
  current_price: number | string;
  lowest_price: number | string;
  discount_percent: number | null;
  deal_ends_at: string | null;
  store_url: string | null;
  updated_at: string;
  games: RawGameRow | RawGameRow[] | null;
}

const SUPABASE_PAGE_SIZE = 1000;
let cachedClient: SupabaseClient | null = null;
const priceHistoryCache = new Map<string, PricePoint[]>();

function isConfiguredEnvValue(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (
    trimmed.includes('TU-PROYECTO') ||
    trimmed.includes('TU_SUPABASE') ||
    trimmed.includes('YOUR_SUPABASE')
  ) {
    return false;
  }
  return true;
}

export function isSupabaseConfigured(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  return isConfiguredEnvValue(url) && isConfiguredEnvValue(anonKey);
}

function normalizeSupabaseUrl(rawUrl: string): string {
  return rawUrl
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(
      normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL),
      import.meta.env.VITE_SUPABASE_ANON_KEY.trim(),
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );
  }
  return cachedClient;
}

function buildSelectClause(includeGamePassDealColumn: boolean): string {
  return `
    id,
    game_id,
    store_product_id,
    market,
    currency,
    is_play_anywhere,
    is_game_pass,
    ${includeGamePassDealColumn ? 'requires_game_pass_for_deal,' : ''}
    base_price,
    current_price,
    lowest_price,
    discount_percent,
    deal_ends_at,
    store_url,
    updated_at,
    games!inner (
      id,
      title,
      slug,
      cover_url,
      publisher,
      release_date
    )
  `;
}

function isMissingGamePassDealColumnError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const pgErr = err as { code?: string; message?: string; details?: string };
  const combined = `${pgErr.code ?? ''} ${pgErr.message ?? ''} ${pgErr.details ?? ''}`;
  return /requires_game_pass_for_deal|42703|PGRST204/i.test(combined);
}

function mapRowToDeal(row: RawListingRow): GameDeal | null {
  const game = Array.isArray(row.games) ? row.games[0] : row.games;
  if (!game) return null;

  const basePrice = Number(row.base_price ?? 0);
  const currentPrice = Number(row.current_price ?? 0);
  const lowestPrice = Number(row.lowest_price ?? currentPrice);
  const isFree = basePrice === 0 && currentPrice === 0;

  const computedDiscount = isFree
    ? 0
    : typeof row.discount_percent === 'number'
      ? row.discount_percent
      : basePrice > 0 && currentPrice < basePrice
        ? Math.round(((basePrice - currentPrice) / basePrice) * 100)
        : 0;

  const isHistoricalLow =
    !isFree && computedDiscount > 0 && currentPrice <= lowestPrice + 0.01;

  const fallbackStoreUrl = `https://www.xbox.com/es-MX/games/store/${game.slug}/${row.store_product_id}`;

  const initialPoint: PricePoint = {
    id: `${row.id}-current`,
    basePrice,
    salePrice: currentPrice,
    recordedAt: row.updated_at || new Date().toISOString(),
  };

  return {
    listingId: row.id,
    gameId: game.id,
    title: game.title,
    slug: game.slug,
    coverUrl: game.cover_url,
    publisher: game.publisher || 'Editor no especificado',
    releaseDate: game.release_date,
    storeProductId: row.store_product_id,
    market: row.market || 'MX',
    currency: row.currency || 'MXN',
    isPlayAnywhere: true,
    isGamePass: Boolean(row.is_game_pass),
    requiresGamePassForDeal: Boolean(
      row.requires_game_pass_for_deal && computedDiscount > 0
    ),
    isFree,
    basePrice,
    currentPrice,
    lowestPrice,
    discountPercent: computedDiscount,
    isHistoricalLow,
    dealEndsAt: row.deal_ends_at,
    storeUrl: row.store_url || fallbackStoreUrl,
    updatedAt: row.updated_at,
    priceHistory: [initialPoint],
    priceHistoryLoaded: false,
  };
}

export async function fetchDeals(): Promise<DealsResponse> {
  const supabase = getSupabaseClient();

  if (!supabase) {
    return {
      deals: DEMO_DEALS,
      mode: 'demo',
    };
  }

  try {
    const allRows: RawListingRow[] = [];
    let includeGamePassDealColumn = true;
    let from = 0;

    // Pagina de 1,000 en 1,000 sin unir price_history para mantener carga inicial < 1s
    while (true) {
      const to = from + SUPABASE_PAGE_SIZE - 1;
      const { data, error } = await supabase
        .from('store_listings')
        .select(buildSelectClause(includeGamePassDealColumn))
        .eq('platform', 'xbox')
        .eq('market', 'MX')
        .eq('is_play_anywhere', true)
        .order('discount_percent', { ascending: false })
        .order('current_price', { ascending: true })
        .range(from, to);

      if (error) {
        if (
          includeGamePassDealColumn &&
          from === 0 &&
          isMissingGamePassDealColumnError(error)
        ) {
          includeGamePassDealColumn = false;
          continue;
        }
        throw error;
      }

      const page = (data ?? []) as unknown as RawListingRow[];
      allRows.push(...page);

      if (page.length < SUPABASE_PAGE_SIZE) {
        break;
      }
      from += SUPABASE_PAGE_SIZE;
    }

    const mapped = allRows
      .map(mapRowToDeal)
      .filter((item): item is GameDeal => item !== null);

    if (mapped.length === 0) {
      return {
        deals: DEMO_DEALS,
        mode: 'demo_fallback',
        errorMessage:
          'Supabase conectado, pero aún no hay juegos Xbox Play Anywhere guardados. Ejecuta el workflow de GitHub Actions para sincronizar.',
      };
    }

    return {
      deals: mapped,
      mode: 'supabase',
    };
  } catch (err) {
    console.error('[XDeals MX] Error al consultar Supabase:', err);
    let message = 'No se pudo consultar Supabase en este momento.';
    if (err instanceof Error && err.message) {
      message = err.message;
    } else if (err && typeof err === 'object') {
      const pgErr = err as {
        message?: string;
        code?: string;
        details?: string;
      };
      const parts = [
        pgErr.code ? `[${pgErr.code}]` : '',
        pgErr.message || '',
        pgErr.details || '',
      ].filter(Boolean);
      if (parts.length > 0) {
        message = parts.join(' ');
      }
    }
    return {
      deals: DEMO_DEALS,
      mode: 'demo_fallback',
      errorMessage: `Mostrando catálogo demo por error de conexión con Supabase: ${message}`,
    };
  }
}

/**
 * Carga el historial de precios bajo demanda al abrir un juego (con caché en sesión).
 * Evita descargar decenas de miles de filas de price_history en la carga inicial.
 */
export async function fetchPriceHistoryForListing(
  deal: GameDeal
): Promise<PricePoint[]> {
  if (deal.priceHistoryLoaded) {
    return deal.priceHistory;
  }

  const cached = priceHistoryCache.get(deal.listingId);
  if (cached) {
    return cached;
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    return deal.priceHistory;
  }

  try {
    const { data, error } = await supabase
      .from('price_history')
      .select('id, base_price, sale_price, recorded_at')
      .eq('listing_id', deal.listingId)
      .order('recorded_at', { ascending: true })
      .limit(180);

    if (error) {
      throw error;
    }

    const rows = (data ?? []) as RawPriceHistoryRow[];
    const mapped: PricePoint[] = rows.map((point) => ({
      id: point.id,
      basePrice: Number(point.base_price ?? deal.basePrice),
      salePrice: Number(point.sale_price ?? deal.currentPrice),
      recordedAt: point.recorded_at,
    }));

    const result = mapped.length > 0 ? mapped : deal.priceHistory;
    priceHistoryCache.set(deal.listingId, result);
    return result;
  } catch (err) {
    console.error('[XDeals MX] Error al cargar price_history bajo demanda:', err);
    return deal.priceHistory;
  }
}

const mxnFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMxn(amount: number): string {
  return `${mxnFormatter.format(amount)} MXN`;
}

export function formatMxnCompact(amount: number): string {
  return mxnFormatter.format(amount);
}

export function formatSpanishDate(dateStr: string | null): string {
  if (!dateStr) return 'Fecha no disponible';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible';
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatShortChartDate(dateStr: string): string {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}
