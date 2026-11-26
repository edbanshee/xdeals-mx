/**
 * XDeals MX - Recolector automático de precios de Xbox México (MXN)
 *
 * Consulta las APIs públicas de Microsoft Store para el mercado MX (es-MX),
 * detecta compatibilidad con Xbox Play Anywhere y Game Pass, actualiza
 * `games` y `store_listings` en Supabase y registra entradas en `price_history`
 * únicamente cuando el precio cambia respecto al último registro guardado.
 *
 * Variables de entorno requeridas:
 *   SUPABASE_URL (o VITE_SUPABASE_URL)
 *   SUPABASE_SERVICE_ROLE_KEY
 */

import { createClient } from '@supabase/supabase-js';

const MARKET = 'MX';
const LANGUAGE = 'es-MX';
const CURRENCY = 'MXN';
const BATCH_SIZE = 20;
const ITEMS_PER_LIST = 100;

const RECO_LISTS = [
  {
    name: 'Ofertas (Deal)',
    url: `https://reco-public.rec.mp.microsoft.com/channels/Reco/V8.0/Lists/Computed/Deal?Market=${MARKET}&Language=${LANGUAGE}&ItemTypes=Game&deviceFamily=Windows.Xbox&count=${ITEMS_PER_LIST}`,
  },
  {
    name: 'Más vendidos (TopPaid)',
    url: `https://reco-public.rec.mp.microsoft.com/channels/Reco/V8.0/Lists/Computed/TopPaid?Market=${MARKET}&Language=${LANGUAGE}&ItemTypes=Game&deviceFamily=Windows.Xbox&count=${ITEMS_PER_LIST}`,
  },
];

const MS_HEADERS = {
  'MS-CV': 'DGU1mcuYo0WMMp+F.1',
  Accept: 'application/json',
  'User-Agent': 'XDealsMX-Collector/1.0',
};

function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

function normalizeImageUrl(uri) {
  if (!uri || typeof uri !== 'string') return null;
  if (uri.startsWith('//')) return `https:${uri}`;
  return uri;
}

function pickBestCoverImage(localized) {
  const images = localized?.Images;
  if (!Array.isArray(images) || images.length === 0) return null;

  const preferredPurposes = [
    'TitledHeroArt',
    'SuperHeroArt',
    'BrandedKeyArt',
    'BoxArt',
    'Poster',
    'FeaturePromotionalSquareArt',
  ];

  for (const purpose of preferredPurposes) {
    const match = images.find(
      (img) =>
        img?.ImagePurpose?.toLowerCase() === purpose.toLowerCase() && img?.Uri
    );
    if (match) return normalizeImageUrl(match.Uri);
  }

  const fallback = images.find((img) => img?.Uri);
  return fallback ? normalizeImageUrl(fallback.Uri) : null;
}

function parseValidReleaseDate(rawDate) {
  if (!rawDate || typeof rawDate !== 'string') return null;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return null;
  const year = parsed.getUTCFullYear();
  if (year < 1990 || year > 2100) return null;
  return parsed.toISOString().slice(0, 10);
}

function parseValidDealEndDate(rawDate) {
  if (!rawDate || typeof rawDate !== 'string') return null;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return null;
  const year = parsed.getUTCFullYear();
  // Microsoft usa años lejanos como 2799 o 9999 cuando no hay fecha límite real
  if (year < 2020 || year > 2100) return null;
  return parsed.toISOString();
}

function detectPlayAnywhere(product) {
  // 1. Atributo explícito XPA en Properties.Attributes
  const attributes = product?.Properties?.Attributes;
  if (Array.isArray(attributes)) {
    const hasXpa = attributes.some(
      (attr) =>
        typeof attr?.Name === 'string' && attr.Name.toUpperCase() === 'XPA'
    );
    if (hasXpa) return true;
  }

  // 2. Combinación de plataformas permitidas Windows.Xbox + Windows.Desktop
  const platformSet = new Set();
  const skuAvailabilities = product?.DisplaySkuAvailabilities;
  if (Array.isArray(skuAvailabilities)) {
    for (const entry of skuAvailabilities) {
      const packages = entry?.Sku?.Properties?.Packages;
      if (Array.isArray(packages)) {
        for (const pkg of packages) {
          const deps = pkg?.PlatformDependencies;
          if (Array.isArray(deps)) {
            for (const dep of deps) {
              if (dep?.PlatformName) {
                platformSet.add(String(dep.PlatformName));
              }
            }
          }
        }
      }

      const availabilities = entry?.Availabilities;
      if (Array.isArray(availabilities)) {
        for (const avail of availabilities) {
          const allowed = avail?.Conditions?.ClientConditions?.AllowedPlatforms;
          if (Array.isArray(allowed)) {
            for (const plat of allowed) {
              if (plat?.PlatformName) {
                platformSet.add(String(plat.PlatformName));
              }
            }
          }
        }
      }
    }
  }

  return platformSet.has('Windows.Xbox') && platformSet.has('Windows.Desktop');
}

function detectGamePass(product) {
  const skuAvailabilities = product?.DisplaySkuAvailabilities;
  if (!Array.isArray(skuAvailabilities)) return false;

  for (const entry of skuAvailabilities) {
    const availabilities = entry?.Availabilities;
    if (!Array.isArray(availabilities)) continue;

    for (const avail of availabilities) {
      const tags = avail?.Properties?.MerchandisingTags;
      if (
        Array.isArray(tags) &&
        tags.some((tag) => /gamepass/i.test(String(tag)))
      ) {
        return true;
      }

      const remediations = avail?.RemediationRequired
        ? avail?.Properties?.Remediations || avail?.Remediations
        : avail?.Properties?.Remediations;
      if (
        Array.isArray(remediations) &&
        remediations.some((rem) =>
          /game\s*pass/i.test(
            `${rem?.Description || ''} ${rem?.Type || ''} ${rem?.BigId || ''}`
          )
        )
      ) {
        return true;
      }
    }
  }

  return false;
}

function extractPricing(product) {
  const skuAvailabilities = product?.DisplaySkuAvailabilities;
  if (!Array.isArray(skuAvailabilities)) return null;

  const candidates = [];

  for (const entry of skuAvailabilities) {
    const availabilities = entry?.Availabilities;
    if (!Array.isArray(availabilities)) continue;

    for (const avail of availabilities) {
      const actions = Array.isArray(avail?.Actions) ? avail.Actions : [];
      if (!actions.includes('Purchase')) continue;

      const price = avail?.OrderManagementData?.Price;
      if (!price) continue;

      const listPrice = Number(price.ListPrice);
      const msrp = Number(price.MSRP);
      if (Number.isNaN(listPrice) || Number.isNaN(msrp)) continue;

      // Descartar registros de suscripción pura con precio 0 si no tienen MSRP
      if (listPrice <= 0 && msrp <= 0) continue;

      const effectiveBase = msrp > 0 ? Math.max(msrp, listPrice) : listPrice;
      const effectiveCurrent = listPrice > 0 ? listPrice : effectiveBase;
      const remediationRequired = Boolean(avail?.RemediationRequired);
      const endDate =
        effectiveCurrent < effectiveBase
          ? parseValidDealEndDate(avail?.Conditions?.EndDate)
          : null;

      candidates.push({
        basePrice: Number(effectiveBase.toFixed(2)),
        currentPrice: Number(effectiveCurrent.toFixed(2)),
        dealEndsAt: endDate,
        remediationRequired,
      });
    }
  }

  if (candidates.length === 0) return null;

  // Preferir disponibilidad sin remediación obligatoria (compra directa al público)
  // y entre ellas la de menor precio actual (para capturar el descuento público activo)
  const publicRetail = candidates.filter((c) => !c.remediationRequired);
  const pool = publicRetail.length > 0 ? publicRetail : candidates;

  pool.sort((a, b) => a.currentPrice - b.currentPrice);
  return pool[0];
}

async function fetchJsonWithRetry(url, retries = 2) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, { headers: MS_HEADERS });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function collectBigIds() {
  const uniqueIds = new Set();

  for (const list of RECO_LISTS) {
    try {
      console.log(`Consultando lista Microsoft Reco: ${list.name}...`);
      const payload = await fetchJsonWithRetry(list.url);
      const items = Array.isArray(payload?.Items) ? payload.Items : [];
      let added = 0;
      for (const item of items) {
        if (item?.Id && typeof item.Id === 'string') {
          if (!uniqueIds.has(item.Id)) added++;
          uniqueIds.add(item.Id);
        }
      }
      console.log(`  -> Recibidos ${items.length} elementos (${added} nuevos bigIds).`);
    } catch (error) {
      console.error(`  [ERROR] Falló la consulta de ${list.name}:`, error.message);
    }
  }

  return Array.from(uniqueIds);
}

async function fetchCatalogBatch(bigIds) {
  const url = `https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${encodeURIComponent(
    bigIds.join(',')
  )}&market=${MARKET}&languages=${LANGUAGE}`;
  const payload = await fetchJsonWithRetry(url);
  return Array.isArray(payload?.Products) ? payload.Products : [];
}

async function syncProductToSupabase(supabase, product, stats) {
  const productId = product?.ProductId;
  const localized = product?.LocalizedProperties?.[0];
  const title = localized?.ProductTitle?.trim();

  if (!productId || !title) {
    stats.skipped++;
    return;
  }

  const pricing = extractPricing(product);
  if (!pricing) {
    stats.skipped++;
    return;
  }

  const baseSlug = slugify(title) || productId.toLowerCase();
  const coverUrl = pickBestCoverImage(localized);
  const publisher =
    localized?.PublisherName?.trim() ||
    localized?.DeveloperName?.trim() ||
    'Desconocido';
  const releaseDate = parseValidReleaseDate(
    product?.MarketProperties?.[0]?.OriginalReleaseDate
  );
  const isPlayAnywhere = detectPlayAnywhere(product);
  const isGamePass = detectGamePass(product);
  const storeUrl = `https://www.xbox.com/es-MX/games/store/${baseSlug}/${productId}`;

  // 1. Upsert del juego en la tabla maestra `games`
  const { data: gameRow, error: gameError } = await supabase
    .from('games')
    .upsert(
      {
        title,
        slug: baseSlug,
        cover_url: coverUrl,
        publisher,
        release_date: releaseDate,
      },
      { onConflict: 'slug' }
    )
    .select('id')
    .single();

  if (gameError || !gameRow) {
    throw new Error(`Error al guardar en games (${title}): ${gameError?.message}`);
  }

  // 2. Consultar listado existente para conservar/recalcular `lowest_price`
  const { data: existingListing, error: lookupError } = await supabase
    .from('store_listings')
    .select('id, lowest_price')
    .eq('platform', 'xbox')
    .eq('store_product_id', productId)
    .eq('market', MARKET)
    .maybeSingle();

  if (lookupError) {
    throw new Error(
      `Error al consultar store_listings (${productId}): ${lookupError.message}`
    );
  }

  const previousLowest = existingListing
    ? Number(existingListing.lowest_price)
    : pricing.currentPrice;
  const lowestPrice = Number(
    Math.min(previousLowest, pricing.currentPrice).toFixed(2)
  );

  // 3. Upsert en `store_listings`
  const { data: savedListing, error: listingError } = await supabase
    .from('store_listings')
    .upsert(
      {
        game_id: gameRow.id,
        platform: 'xbox',
        store_product_id: productId,
        market: MARKET,
        currency: CURRENCY,
        is_play_anywhere: isPlayAnywhere,
        is_game_pass: isGamePass,
        base_price: pricing.basePrice,
        current_price: pricing.currentPrice,
        lowest_price: lowestPrice,
        deal_ends_at: pricing.dealEndsAt,
        store_url: storeUrl,
      },
      { onConflict: 'platform,store_product_id,market' }
    )
    .select('id')
    .single();

  if (listingError || !savedListing) {
    throw new Error(
      `Error al guardar en store_listings (${title}): ${listingError?.message}`
    );
  }

  stats.listingsUpserted++;
  if (isPlayAnywhere) stats.playAnywhereCount++;
  if (pricing.currentPrice < pricing.basePrice) stats.dealsCount++;

  // 4. Insertar en `price_history` ÚNICAMENTE si el precio cambió
  const { data: lastHistory, error: historyLookupError } = await supabase
    .from('price_history')
    .select('base_price, sale_price')
    .eq('listing_id', savedListing.id)
    .order('recorded_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (historyLookupError) {
    throw new Error(
      `Error al leer price_history (${title}): ${historyLookupError.message}`
    );
  }

  const priceChanged =
    !lastHistory ||
    Number(lastHistory.sale_price) !== pricing.currentPrice ||
    Number(lastHistory.base_price) !== pricing.basePrice;

  if (priceChanged) {
    const { error: insertHistoryError } = await supabase
      .from('price_history')
      .insert({
        listing_id: savedListing.id,
        base_price: pricing.basePrice,
        sale_price: pricing.currentPrice,
      });

    if (insertHistoryError) {
      throw new Error(
        `Error al insertar price_history (${title}): ${insertHistoryError.message}`
      );
    }

    stats.historyInserted++;
  }
}

async function main() {
  console.log('=====================================================');
  console.log('XDeals MX - Inicio de sincronización Xbox México (MXN)');
  console.log(`Fecha UTC: ${new Date().toISOString()}`);
  console.log('=====================================================');

  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      '[ERROR FATAL] Faltan variables de entorno requeridas: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.'
    );
    console.error(
      'Configúralas en GitHub Secrets (Settings > Secrets and variables > Actions) o en tu archivo .env local.'
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const bigIds = await collectBigIds();
  if (bigIds.length === 0) {
    console.error(
      '[ERROR] No se obtuvo ningún bigId desde reco-public.rec.mp.microsoft.com.'
    );
    process.exit(1);
  }

  console.log(`Total de bigIds únicos por consultar: ${bigIds.length}`);

  const stats = {
    batchesProcessed: 0,
    productsReceived: 0,
    listingsUpserted: 0,
    playAnywhereCount: 0,
    dealsCount: 0,
    historyInserted: 0,
    skipped: 0,
    errors: 0,
  };

  for (let i = 0; i < bigIds.length; i += BATCH_SIZE) {
    const batch = bigIds.slice(i, i + BATCH_SIZE);
    const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(bigIds.length / BATCH_SIZE);

    try {
      console.log(
        `Procesando lote ${batchNumber}/${totalBatches} (${batch.length} productos)...`
      );
      const products = await fetchCatalogBatch(batch);
      stats.batchesProcessed++;
      stats.productsReceived += products.length;

      for (const product of products) {
        try {
          await syncProductToSupabase(supabase, product, stats);
        } catch (itemError) {
          stats.errors++;
          console.error(`  [ERROR producto]`, itemError.message);
        }
      }
    } catch (batchError) {
      stats.errors++;
      console.error(
        `  [ERROR lote ${batchNumber}] Falló DisplayCatalog:`,
        batchError.message
      );
    }
  }

  console.log('=====================================================');
  console.log('Resumen de sincronización Xbox MX:');
  console.log(`  Lotes procesados:         ${stats.batchesProcessed}`);
  console.log(`  Productos recibidos:      ${stats.productsReceived}`);
  console.log(`  Listados actualizados:    ${stats.listingsUpserted}`);
  console.log(`  Con oferta activa:        ${stats.dealsCount}`);
  console.log(`  Xbox Play Anywhere:       ${stats.playAnywhereCount}`);
  console.log(`  Cambios de precio nuevos: ${stats.historyInserted}`);
  console.log(`  Omitidos (sin precio):    ${stats.skipped}`);
  console.log(`  Errores:                  ${stats.errors}`);
  console.log('=====================================================');

  if (stats.listingsUpserted === 0) {
    console.error(
      '[ERROR] No se logró guardar ningún juego en Supabase. Revisa los logs anteriores.'
    );
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[ERROR NO CONTROLADO]', err);
  process.exit(1);
});
