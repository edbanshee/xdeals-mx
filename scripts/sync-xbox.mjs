/**
 * XDeals MX - Recolector automático de precios de Xbox México (MXN)
 *
 * Obtiene `bigIds` combinando múltiples fuentes oficiales de Microsoft Store
 * (Reco Deal/TopPaid, Catálogo oficial Game Pass Console/PC SIGL v2 y catálogo
 * curado de títulos populares/Play Anywhere), consulta metadatos y precios reales
 * en MXN en `displaycatalog.mp.microsoft.com/v7.0/products`, detecta Xbox Play
 * Anywhere y Game Pass, actualiza `games` y `store_listings` en Supabase y guarda
 * `price_history` únicamente cuando el precio cambia.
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
const MAX_TOTAL_BIGIDS = 500;

const RECO_LISTS = [
  {
    name: 'Microsoft Reco - Ofertas (Deal)',
    url: `https://reco-public.rec.mp.microsoft.com/channels/Reco/V8.0/Lists/Computed/Deal?Market=${MARKET}&Language=es&ItemTypes=Game&deviceFamily=Windows.Xbox&count=${ITEMS_PER_LIST}`,
  },
  {
    name: 'Microsoft Reco - Más vendidos (TopPaid)',
    url: `https://reco-public.rec.mp.microsoft.com/channels/Reco/V8.0/Lists/Computed/TopPaid?Market=${MARKET}&Language=es&ItemTypes=Game&deviceFamily=Windows.Xbox&count=${ITEMS_PER_LIST}`,
  },
];

// Catálogos públicos oficiales de Microsoft (SIGL v2) en México
const CATALOG_SIGL_LISTS = [
  {
    name: 'Catálogo Game Pass Consola MX',
    url: `https://catalog.gamepass.com/sigls/v2?id=f6f1f99f-9b49-4ccd-b3bf-4d9767a77f5e&language=es-mx&market=${MARKET}`,
    marksGamePass: true,
  },
  {
    name: 'Catálogo Game Pass PC / Play Anywhere MX',
    url: `https://catalog.gamepass.com/sigls/v2?id=fdd9e2a7-0fee-49f6-ad69-4354098401ff&language=es-mx&market=${MARKET}`,
    marksGamePass: true,
  },
];

// Lista base de grandes éxitos y títulos clave de Xbox Play Anywhere en MX
// Garantiza cobertura de los juegos más buscados incluso si Reco falla temporalmente.
const FEATURED_SEED_BIGIDS = [
  '9NKX70BBCDRN', // Forza Horizon 5
  '9NP1P1WFS0LB', // Halo Infinite (Campaña)
  '9P8DL6W0JBB8', // Hades
  '9MW9469V91LM', // Hollow Knight: Voidheart Edition
  '9P3J32CTXLRZ', // Elden Ring
  'BX3M8L83BBRW', // Cyberpunk 2077
  '9NJRX71M5X9P', // Cuphead
  '9P2N57MC619K', // Sea of Thieves
  '9NKK6Z0K3RH2', // Persona 3 Reload
  '9N7JCPPCPN37', // Resident Evil 4
  '9NCJSXWWTPMT', // Starfield
  '9NFTC552K3GJ', // Hi-Fi RUSH
  '9P4X1256R84R', // Lies of P
  '9N8CD0XZKLP4', // Ori and the Will of the Wisps
  '9NB722193X22', // Psychonauts 2
  'C2KDNLT2H7DM', // Gears 5
  '9PLKVSWR299F', // Forza Motorsport
  '9PJTHrnWR6BF', // Grounded
  '9P923G32248P', // Pentiment
  'C3D891Z6TNQM', // Stardew Valley
  'BQSCNS1T8PHQ', // Dead Cells
  '9N1VP62F05N6', // Monster Hunter Rise
  '9N779F1P4D9R', // Persona 5 Royal
  '9N5DV8310XP7', // Metaphor: ReFantazio
  '9PBDC0XZ8TXK', // Dragon Quest XI S
  '9NXCSWLSTLVP', // Yakuza: Like a Dragon
  '9P050F5K6M6K', // Like a Dragon: Infinite Wealth
  '9PN098QTCLDX', // Alan Wake 2
  '9ND58LQTG09T', // Baldur's Gate 3
  '9N2ZDN7NWQKV', // Red Dead Redemption 2
  'C261457LTTJP', // The Witcher 3: Wild Hunt
  'BQD5WRR5XGGR', // Sekiro: Shadows Die Twice
  '9NPHW1G0SS7L', // Diablo IV
  '9N4DV1L5540T', // Indiana Jones and the Great Circle
];

const MS_HEADERS = {
  'MS-CV': 'DGU1mcuYo0WMMp+F.1',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'es-MX,es;q=0.9,en;q=0.8',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

function formatErrorDetail(error) {
  if (!error) return 'Error desconocido';
  const cause = error.cause;
  if (cause) {
    const code = cause.code ? `[${cause.code}] ` : '';
    const msg = cause.message || String(cause);
    return `${error.message} (${code}${msg})`;
  }
  return error.message || String(error);
}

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

function detectGamePass(product, knownGamePassIds) {
  const productId = product?.ProductId?.toUpperCase();
  if (productId && knownGamePassIds.has(productId)) {
    return true;
  }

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

  const publicRetail = candidates.filter((c) => !c.remediationRequired);
  const pool = publicRetail.length > 0 ? publicRetail : candidates;

  pool.sort((a, b) => a.currentPrice - b.currentPrice);
  return pool[0];
}

async function fetchJsonWithRetry(url, retries = 2) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        headers: MS_HEADERS,
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 900 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function collectBigIds() {
  const uniqueIds = new Set();
  const knownGamePassIds = new Set();

  // 1. Semilla prioritaria de grandes éxitos y Xbox Play Anywhere en MX
  for (const rawId of FEATURED_SEED_BIGIDS) {
    const id = rawId.trim().toUpperCase();
    if (id) uniqueIds.add(id);
  }
  console.log(
    `Semilla prioritaria Xbox MX cargada (${uniqueIds.size} títulos clave).`
  );

  // 2. Fuentes Microsoft Reco (si siguen activas en la red del runner)
  for (const list of RECO_LISTS) {
    try {
      console.log(`Consultando ${list.name}...`);
      const payload = await fetchJsonWithRetry(list.url);
      const items = Array.isArray(payload?.Items) ? payload.Items : [];
      let added = 0;
      for (const item of items) {
        const id =
          typeof item?.Id === 'string' ? item.Id.trim().toUpperCase() : '';
        if (id && !uniqueIds.has(id)) {
          uniqueIds.add(id);
          added++;
        }
      }
      console.log(
        `  -> Recibidos ${items.length} elementos (${added} nuevos bigIds).`
      );
    } catch (error) {
      console.warn(
        `  [AVISO] ${list.name} no disponible (${formatErrorDetail(error)}), continuando con catálogos oficiales.`
      );
    }
  }

  // 3. Catálogos públicos oficiales Microsoft SIGL v2 (Consola + PC / Play Anywhere)
  const siglPools = [];
  for (const list of CATALOG_SIGL_LISTS) {
    try {
      console.log(`Consultando ${list.name}...`);
      const payload = await fetchJsonWithRetry(list.url);
      const entries = Array.isArray(payload) ? payload : [];
      const ids = [];
      for (const entry of entries) {
        const id =
          typeof entry?.id === 'string' ? entry.id.trim().toUpperCase() : '';
        if (!id) continue;
        if (list.marksGamePass) {
          knownGamePassIds.add(id);
        }
        ids.push(id);
      }
      siglPools.push(ids);
      console.log(`  -> Catálogo recibido (${ids.length} juegos válidos).`);
    } catch (error) {
      console.warn(
        `  [AVISO] No se pudo consultar ${list.name}: ${formatErrorDetail(error)}`
      );
    }
  }

  // Intercalar y muestrear de la A a la Z entre Consola y PC/Play Anywhere
  const maxPoolLen = Math.max(0, ...siglPools.map((pool) => pool.length));
  const interleaved = [];
  for (let i = 0; i < maxPoolLen; i++) {
    for (const pool of siglPools) {
      if (i < pool.length) interleaved.push(pool[i]);
    }
  }

  const remainingSlots = Math.max(0, MAX_TOTAL_BIGIDS - uniqueIds.size);
  if (remainingSlots > 0 && interleaved.length > 0) {
    const step = Math.max(1, interleaved.length / remainingSlots);
    for (
      let cursor = 0;
      cursor < interleaved.length && uniqueIds.size < MAX_TOTAL_BIGIDS;
      cursor += step
    ) {
      const id = interleaved[Math.floor(cursor)];
      if (id) uniqueIds.add(id);
    }
    // Completar huecos restantes por si hubo duplicados entre Consola y PC
    for (const id of interleaved) {
      if (uniqueIds.size >= MAX_TOTAL_BIGIDS) break;
      uniqueIds.add(id);
    }
  }

  return {
    bigIds: Array.from(uniqueIds).slice(0, MAX_TOTAL_BIGIDS),
    knownGamePassIds,
  };
}

async function fetchCatalogBatch(bigIds) {
  const url = `https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${encodeURIComponent(
    bigIds.join(',')
  )}&market=${MARKET}&languages=${LANGUAGE}`;
  const payload = await fetchJsonWithRetry(url);
  return Array.isArray(payload?.Products) ? payload.Products : [];
}

async function syncProductToSupabase(supabase, product, knownGamePassIds, stats) {
  const productId = product?.ProductId?.toUpperCase();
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
  const isGamePass = detectGamePass(product, knownGamePassIds);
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
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { bigIds, knownGamePassIds } = await collectBigIds();
  if (bigIds.length === 0) {
    console.error('[ERROR] No se obtuvo ningún bigId para consultar.');
    process.exit(1);
  }

  console.log(
    `Total de bigIds únicos por consultar en DisplayCatalog MX: ${bigIds.length} (Game Pass detectados: ${knownGamePassIds.size})`
  );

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
          await syncProductToSupabase(supabase, product, knownGamePassIds, stats);
        } catch (itemError) {
          stats.errors++;
          console.error(`  [ERROR producto]`, formatErrorDetail(itemError));
        }
      }
    } catch (batchError) {
      stats.errors++;
      console.error(
        `  [ERROR lote ${batchNumber}] Falló DisplayCatalog:`,
        formatErrorDetail(batchError)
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
  console.error('[ERROR NO CONTROLADO]', formatErrorDetail(err));
  process.exit(1);
});
