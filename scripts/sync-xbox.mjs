/**
 * XDeals MX - Recolector exclusivo de juegos Xbox Play Anywhere México (MXN)
 *
 * Combina fuentes oficiales públicas de Microsoft Store / Xbox para descubrir
 * el catálogo completo de títulos Xbox Play Anywhere:
 *   1. Xbox Browse API (`emerald.xboxservices.com/xboxcomfd/browse`) filtrado por XPA
 *   2. Catálogos oficiales SIGL v2 de Consola, PC y Maestro (`catalog.gamepass.com/sigls/v2`)
 *   3. Semilla prioritaria de grandes éxitos Xbox Play Anywhere
 *
 * Luego consulta precios reales en MXN en `displaycatalog.mp.microsoft.com/v7.0/products`,
 * guarda ÚNICAMENTE títulos verificados como Xbox Play Anywhere (`XPA` o
 * `Windows.Xbox` + `Windows.Desktop`), limpia cualquier registro previo que no sea
 * Play Anywhere en Supabase y registra `price_history` solo cuando cambia el precio.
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
const BATCH_DELAY_MS = 140;
const MAX_BROWSE_PAGES = 120;

// Catálogos públicos oficiales de Microsoft (SIGL v2) en México
const CATALOG_SIGL_LISTS = [
  {
    name: 'Catálogo Game Pass PC MX',
    url: `https://catalog.gamepass.com/sigls/v2?id=fdd9e2a7-0fee-49f6-ad69-4354098401ff&language=es-mx&market=${MARKET}`,
    marksGamePass: true,
  },
  {
    name: 'Catálogo Game Pass Consola MX',
    url: `https://catalog.gamepass.com/sigls/v2?id=f6f1f99f-9b49-4ccd-b3bf-4d9767a77f5e&language=es-mx&market=${MARKET}`,
    marksGamePass: true,
  },
  {
    name: 'Catálogo Game Pass Maestro MX',
    url: `https://catalog.gamepass.com/sigls/v2?id=29a81209-df6f-41fd-a528-2ae6b91f719c&language=es-mx&market=${MARKET}`,
    marksGamePass: true,
  },
];

// Semilla curada de títulos populares confirmados como Xbox Play Anywhere
// (incluye éxitos que no están en Game Pass)
const PLAY_ANYWHERE_SEED_BIGIDS = [
  '9NKX70BBCDRN', // Forza Horizon 5
  '9NP1P1WFS0LB', // Halo Infinite (Campaña)
  '9P8DL6W0JBB8', // Hades
  '9MW9469V91LM', // Hollow Knight: Edición Corazón Vacío
  '9NJRX71M5X9P', // Cuphead
  '9P2N57MC619K', // Sea of Thieves
  '9NKK6Z0K3RH2', // Persona 3 Reload
  '9NCJSXWWTPMT', // Starfield
  '9NFTC552K3GJ', // Hi-Fi RUSH
  '9P4X1256R84R', // Lies of P
  '9N8CD0XZKLP4', // Ori and the Will of the Wisps
  '9NB722193X22', // Psychonauts 2
  'C2KDNLT2H7DM', // Gears 5
  '9PLKVSWR299F', // Forza Motorsport
  '9PJTHRNWR6BF', // Grounded
  '9P923G32248P', // Pentiment
  '9N1VP62F05N6', // Monster Hunter Rise
  '9N779F1P4D9R', // Persona 5 Royal
  '9N5DV8310XP7', // Metaphor: ReFantazio
  '9PBDC0XZ8TXK', // Dragon Quest XI S
  '9NXCSWLSTLVP', // Yakuza: Like a Dragon
  '9P050F5K6M6K', // Like a Dragon: Infinite Wealth
  '9N4DV1L5540T', // Indiana Jones y el Gran Círculo
  '9NBLGGH4T7GG', // Resident Evil 7 biohazard
  '9P3J32CTXLRZ', // Verificado por DisplayCatalog (se filtrará si no es XPA)
  '9N4WZV5S2S8J', // Palworld
  '9PD5SC6J42C3', // Vampire Survivors
  '9NBLGGH537BL', // Forza Horizon 4 / clásicos Xbox
  '9N1718B3Q56D', // Balatro
  '9P8PSCRQ93L8', // Avowed
  '9N6X4M4N6G8J', // Senua's Saga: Hellblade II
  '9NBLGGH404XM', // Halo Wars 2
  '9NBLGGH51L23', // Gears of War 4
  '9N4J1B9M97K9', // Age of Empires IV
  '9N43KF9L7S1S', // Age of Mythology: Retold
  '9P429004M04M', // Microsoft Flight Simulator 2024
  '9P9L53J93J34', // Streets of Rage 4
  '9NBLGGH4R54R', // Recore
];

const MS_HEADERS = {
  'MS-CV': 'DGU1mcuYo0WMMp+F.1',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'es-MX,es;q=0.9,en;q=0.8',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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
  if (year < 2020 || year > 2100) return null;
  return parsed.toISOString();
}

function detectPlayAnywhere(product) {
  // 1. Atributo oficial explícito XPA en Properties.Attributes
  const attributes = product?.Properties?.Attributes;
  if (Array.isArray(attributes)) {
    const hasXpa = attributes.some((attr) => {
      const name = typeof attr?.Name === 'string' ? attr.Name.toUpperCase() : '';
      return name === 'XPA' || name === 'XBOXPLAYANYWHERE';
    });
    if (hasXpa) return true;
  }

  // 2. Paquetes descargables reales (Sku.Properties.Packages) que cubren Consola + PC
  // NOTA: NO usar Availabilities.Conditions.ClientConditions.AllowedPlatforms porque
  // ese campo indica dónde se puede COMPRAR en la tienda web, no dónde se puede JUGAR.
  const packagePlatforms = new Set();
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
                packagePlatforms.add(String(dep.PlatformName));
              }
            }
          }
        }
      }
    }
  }

  return (
    packagePlatforms.has('Windows.Xbox') &&
    packagePlatforms.has('Windows.Desktop')
  );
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

async function fetchJsonWithRetry(url, options = {}, retries = 2) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          ...MS_HEADERS,
          ...(options.headers || {}),
        },
        signal: AbortSignal.timeout(18_000),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await sleep(800 * (attempt + 1));
      }
    }
  }
  throw lastError;
}

/**
 * Extrae todos los ProductId (bigIds de 12 caracteres) de una respuesta de
 * `emerald.xboxservices.com/xboxcomfd/browse` para el filtro Play Anywhere (XPA).
 */
function extractProductIdsFromBrowsePayload(payload) {
  const ids = new Set();

  if (payload?.productSummaries && typeof payload.productSummaries === 'object') {
    for (const key of Object.keys(payload.productSummaries)) {
      if (/^[A-Z0-9]{12}$/i.test(key)) ids.add(key.toUpperCase());
    }
  }

  const channels = payload?.channels;
  if (channels && typeof channels === 'object') {
    for (const channel of Object.values(channels)) {
      const products = Array.isArray(channel?.products) ? channel.products : [];
      for (const item of products) {
        const pid = item?.productId || item?.id;
        if (typeof pid === 'string' && /^[A-Z0-9]{12}$/i.test(pid)) {
          ids.add(pid.toUpperCase());
        }
      }
    }
  }

  return ids;
}

function extractContinuationToken(payload) {
  if (typeof payload?.encodedCT === 'string' && payload.encodedCT.length > 0) {
    return payload.encodedCT;
  }
  const channels = payload?.channels;
  if (channels && typeof channels === 'object') {
    for (const channel of Object.values(channels)) {
      if (
        typeof channel?.encodedCT === 'string' &&
        channel.encodedCT.length > 0
      ) {
        return channel.encodedCT;
      }
    }
  }
  return null;
}

function findPlayAnywhereFilterValue(node, parentGroup = null, pathKeys = []) {
  if (!node || typeof node !== 'object') return null;

  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findPlayAnywhereFilterValue(item, parentGroup, pathKeys);
      if (found) return found;
    }
    return null;
  }

  // Detectar si este objeto representa un grupo de filtros padre
  const looksLikeGroup =
    Array.isArray(node.filters) ||
    Array.isArray(node.values) ||
    Array.isArray(node.options) ||
    Array.isArray(node.items);
  const currentGroup = looksLikeGroup ? node : parentGroup;

  const label = String(
    node.title || node.label || node.name || node.displayName || node.id || ''
  );
  const value = String(
    node.value || node.filter || node.filterValue || node.id || ''
  );

  if (
    (/play\s*anywhere/i.test(label) ||
      /^xpa$/i.test(value) ||
      /playanywhere/i.test(value)) &&
    !looksLikeGroup
  ) {
    return {
      encodedFilter: node.encodedFilter || node.filterString || null,
      parentKey:
        currentGroup?.id ||
        currentGroup?.key ||
        currentGroup?.name ||
        currentGroup?.filterKey ||
        currentGroup?.type ||
        pathKeys[pathKeys.length - 1] ||
        null,
      value: node.value || node.id || 'XboxPlayAnywhere',
      path: pathKeys.join('.'),
      optionSample: node,
      groupMeta: currentGroup
        ? {
            id: currentGroup.id,
            key: currentGroup.key,
            name: currentGroup.name,
            title: currentGroup.title,
            filterKey: currentGroup.filterKey,
            type: currentGroup.type,
          }
        : null,
    };
  }

  for (const [k, child] of Object.entries(node)) {
    if (child && typeof child === 'object') {
      const found = findPlayAnywhereFilterValue(child, currentGroup, [
        ...pathKeys,
        k,
      ]);
      if (found) return found;
    }
  }

  return null;
}

async function fetchBrowseRaw(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      ...MS_HEADERS,
      'Content-Type': 'application/json',
      'x-ms-api-version': '1.1',
      Origin: 'https://www.xbox.com',
      Referer: 'https://www.xbox.com/es-MX/games/browse',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(18_000),
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status} ${response.statusText} - ${text.slice(0, 220)}`
    );
  }
  return JSON.parse(text);
}

async function collectPlayAnywhereFromXboxBrowse() {
  const discovered = new Set();
  const browseUrl = `https://emerald.xboxservices.com/xboxcomfd/browse?locale=${LANGUAGE}`;

  try {
    console.log('Consultando filtros oficiales en Xbox Browse API...');
    const initPayload = await fetchBrowseRaw(browseUrl, {
      ChannelKeyToBeUsedInResponse: 'BROWSE_',
      Filters: 'e30=',
      ReturnFilters: true,
    });

    const filterRoot =
      initPayload?.filters ||
      initPayload?.filterGroups ||
      initPayload?.facets ||
      initPayload;
    const xpaMatch = findPlayAnywhereFilterValue(filterRoot);

    const xpaVal = xpaMatch?.value || 'XboxPlayAnywhere';
    const parentKey = xpaMatch?.parentKey || 'Capabilities';

    console.log(
      `  -> Filtro Play Anywhere en Xbox.com: ${JSON.stringify({
        parentKey,
        value: xpaVal,
        path: xpaMatch?.path,
        groupMeta: xpaMatch?.groupMeta,
        optionSample: xpaMatch?.optionSample,
      })}`
    );

    const candidateFilterStrings = [];
    const pushBase64Json = (obj) => {
      const encoded = Buffer.from(JSON.stringify(obj)).toString('base64');
      if (!candidateFilterStrings.includes(encoded)) {
        candidateFilterStrings.push(encoded);
      }
    };

    if (xpaMatch?.encodedFilter && typeof xpaMatch.encodedFilter === 'string') {
      candidateFilterStrings.push(xpaMatch.encodedFilter);
    }

    // Variantes JSON Base64 usando la clave padre exacta + variantes Xbox Browse conocidas
    const keysToTry = Array.from(
      new Set([
        parentKey,
        String(parentKey).toLowerCase(),
        'capabilities',
        'Capabilities',
        'playWith',
        'PlayWith',
        'features',
        'Features',
      ])
    ).filter(Boolean);

    for (const key of keysToTry) {
      pushBase64Json({ [key]: [xpaVal] });
      pushBase64Json({ [key]: xpaVal });
    }
    pushBase64Json({ filters: { [parentKey]: [xpaVal] } });
    pushBase64Json({ [parentKey]: { [xpaVal]: true } });
    pushBase64Json({ capabilities: ['XPA'] });

    for (const encodedFilters of candidateFilterStrings) {
      let encodedCT = null;
      let pagesFetched = 0;

      try {
        while (pagesFetched < MAX_BROWSE_PAGES) {
          const payload = await fetchBrowseRaw(browseUrl, {
            ChannelKeyToBeUsedInResponse: 'BROWSE_',
            Filters: encodedFilters,
            ReturnFilters: false,
            ...(encodedCT ? { EncodedCT: encodedCT } : {}),
          });

          const pageIds = extractProductIdsFromBrowsePayload(payload);
          let newInPage = 0;
          for (const id of pageIds) {
            if (!discovered.has(id)) {
              discovered.add(id);
              newInPage++;
            }
          }

          pagesFetched++;
          const nextCT = extractContinuationToken(payload);

          if (pagesFetched === 1 && pageIds.size === 0) {
            break;
          }
          if (!nextCT || nextCT === encodedCT || newInPage === 0) {
            break;
          }
          encodedCT = nextCT;
          await sleep(140);
        }

        if (discovered.size > 0) {
          const decodedUsed = Buffer.from(encodedFilters, 'base64').toString('utf8');
          console.log(
            `  -> ¡Xbox Browse API conectado! Filtro=${decodedUsed} | ${discovered.size} juegos Play Anywhere en ${pagesFetched} página(s).`
          );
          return discovered;
        }
      } catch {
        // Probar siguiente variante silenciosamente
      }
    }

    console.warn(
      '  [AVISO] Ninguna variante de filtro fue aceptada por Xbox Browse API (usando catálogos SIGL + semilla).'
    );
  } catch (error) {
    console.warn(
      `  [AVISO] Xbox Browse API no disponible (${formatErrorDetail(error)}).`
    );
  }

  return discovered;
}

async function collectCandidateBigIds() {
  const uniqueIds = new Set();
  const knownGamePassIds = new Set();

  // 1. Fuente principal dedicada: Xbox.com Browse API filtrada por XPA
  const browseXpaIds = await collectPlayAnywhereFromXboxBrowse();
  for (const id of browseXpaIds) {
    uniqueIds.add(id);
  }

  // 2. Catálogos públicos oficiales Microsoft SIGL v2 (Consola + PC + Maestro)
  // Todos se verifican después en DisplayCatalog para conservar SOLO los Play Anywhere
  for (const list of CATALOG_SIGL_LISTS) {
    try {
      console.log(`Consultando ${list.name}...`);
      const payload = await fetchJsonWithRetry(list.url);
      const entries = Array.isArray(payload) ? payload : [];
      let added = 0;
      for (const entry of entries) {
        const id =
          typeof entry?.id === 'string' ? entry.id.trim().toUpperCase() : '';
        if (!id) continue;
        if (list.marksGamePass) {
          knownGamePassIds.add(id);
        }
        if (!uniqueIds.has(id)) {
          uniqueIds.add(id);
          added++;
        }
      }
      console.log(
        `  -> Catálogo recibido (${entries.length} registros, +${added} candidatos nuevos).`
      );
    } catch (error) {
      console.warn(
        `  [AVISO] No se pudo consultar ${list.name}: ${formatErrorDetail(error)}`
      );
    }
  }

  // 3. Semilla curada de éxitos Xbox Play Anywhere
  let seedAdded = 0;
  for (const rawId of PLAY_ANYWHERE_SEED_BIGIDS) {
    const id = rawId.trim().toUpperCase();
    if (id && !uniqueIds.has(id)) {
      uniqueIds.add(id);
      seedAdded++;
    }
  }
  console.log(
    `Semilla Xbox Play Anywhere verificada (+${seedAdded} candidatos prioritarios).`
  );

  return {
    bigIds: Array.from(uniqueIds),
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

async function syncProductToSupabase(
  supabase,
  product,
  knownGamePassIds,
  rejectedNonXpaIds,
  stats
) {
  const productId = product?.ProductId?.toUpperCase();
  const localized = product?.LocalizedProperties?.[0];
  const title = localized?.ProductTitle?.trim();

  if (!productId || !title) {
    stats.skippedNoPrice++;
    return;
  }

  // FILTRO ESTRICTO: Solo guardar títulos Xbox Play Anywhere reales
  const isPlayAnywhere = detectPlayAnywhere(product);
  if (!isPlayAnywhere) {
    rejectedNonXpaIds.add(productId);
    stats.skippedNotPlayAnywhere++;
    return;
  }

  const pricing = extractPricing(product);
  if (!pricing) {
    stats.skippedNoPrice++;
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
        is_play_anywhere: true,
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
  if (pricing.currentPrice < pricing.basePrice) stats.dealsCount++;
  if (isGamePass) stats.gamePassCount++;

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

async function cleanupNonPlayAnywhereRecords(supabase, rejectedNonXpaIds) {
  let totalRemoved = 0;

  try {
    const { data: removedFalse, error: delFalseError } = await supabase
      .from('store_listings')
      .delete()
      .eq('is_play_anywhere', false)
      .select('id');

    if (delFalseError) {
      console.warn(
        `[AVISO] No se pudieron limpiar registros is_play_anywhere=false: ${delFalseError.message}`
      );
    } else {
      totalRemoved += removedFalse?.length ?? 0;
    }

    const rejectedArray = Array.from(rejectedNonXpaIds);
    for (let i = 0; i < rejectedArray.length; i += 100) {
      const chunk = rejectedArray.slice(i, i + 100);
      const { data: removedChunk, error: delChunkError } = await supabase
        .from('store_listings')
        .delete()
        .eq('platform', 'xbox')
        .eq('market', MARKET)
        .in('store_product_id', chunk)
        .select('id');

      if (delChunkError) {
        console.warn(
          `[AVISO] Error al purgar lote de no-Play Anywhere: ${delChunkError.message}`
        );
      } else {
        totalRemoved += removedChunk?.length ?? 0;
      }
    }

    if (totalRemoved > 0) {
      console.log(
        `Limpieza completada: ${totalRemoved} listados que no son Play Anywhere fueron eliminados de Supabase.`
      );
    }
  } catch (err) {
    console.warn('[AVISO] Error durante limpieza:', formatErrorDetail(err));
  }
}

async function main() {
  console.log('===========================================================');
  console.log('XDeals MX - Sincronización Exclusiva Xbox Play Anywhere MX');
  console.log(`Fecha UTC: ${new Date().toISOString()}`);
  console.log('===========================================================');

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

  const { bigIds, knownGamePassIds } = await collectCandidateBigIds();
  if (bigIds.length === 0) {
    console.error('[ERROR] No se obtuvo ningún candidato para consultar.');
    process.exit(1);
  }

  console.log(
    `Total de candidatos únicos por verificar en DisplayCatalog MX: ${bigIds.length}`
  );

  const rejectedNonXpaIds = new Set();
  const stats = {
    batchesProcessed: 0,
    productsReceived: 0,
    listingsUpserted: 0,
    dealsCount: 0,
    gamePassCount: 0,
    historyInserted: 0,
    skippedNotPlayAnywhere: 0,
    skippedNoPrice: 0,
    errors: 0,
  };

  for (let i = 0; i < bigIds.length; i += BATCH_SIZE) {
    const batch = bigIds.slice(i, i + BATCH_SIZE);
    const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(bigIds.length / BATCH_SIZE);

    try {
      console.log(
        `Verificando lote ${batchNumber}/${totalBatches} (${batch.length} candidatos)...`
      );
      const products = await fetchCatalogBatch(batch);
      stats.batchesProcessed++;
      stats.productsReceived += products.length;

      for (const product of products) {
        try {
          await syncProductToSupabase(
            supabase,
            product,
            knownGamePassIds,
            rejectedNonXpaIds,
            stats
          );
        } catch (itemError) {
          stats.errors++;
          console.error(`  [ERROR producto]`, formatErrorDetail(itemError));
        }
      }

      if (i + BATCH_SIZE < bigIds.length) {
        await sleep(BATCH_DELAY_MS);
      }
    } catch (batchError) {
      stats.errors++;
      console.error(
        `  [ERROR lote ${batchNumber}] Falló DisplayCatalog:`,
        formatErrorDetail(batchError)
      );
    }
  }

  // Elimina cualquier listado anterior que no sea Xbox Play Anywhere
  if (stats.listingsUpserted > 0) {
    await cleanupNonPlayAnywhereRecords(supabase, rejectedNonXpaIds);
  }

  console.log('===========================================================');
  console.log('Resumen de sincronización Xbox Play Anywhere MX:');
  console.log(`  Lotes verificados:              ${stats.batchesProcessed}`);
  console.log(`  Productos revisados:            ${stats.productsReceived}`);
  console.log(`  Play Anywhere guardados:        ${stats.listingsUpserted}`);
  console.log(`  Con oferta activa:              ${stats.dealsCount}`);
  console.log(`  Incluidos en Game Pass:         ${stats.gamePassCount}`);
  console.log(`  Cambios de precio nuevos:       ${stats.historyInserted}`);
  console.log(`  Descartados (no Play Anywhere): ${stats.skippedNotPlayAnywhere}`);
  console.log(`  Omitidos (sin precio venta):    ${stats.skippedNoPrice}`);
  console.log(`  Errores:                        ${stats.errors}`);
  console.log('===========================================================');

  if (stats.listingsUpserted === 0) {
    console.error(
      '[ERROR] No se logró guardar ningún juego Play Anywhere en Supabase.'
    );
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[ERROR NO CONTROLADO]', formatErrorDetail(err));
  process.exit(1);
});
