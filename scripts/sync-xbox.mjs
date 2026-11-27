/**
 * XDeals MX - Recolector exclusivo del catálogo completo Xbox Play Anywhere MX (MXN)
 *
 * Estrategia de descubrimiento para cubrir los ~2,912+ títulos oficiales:
 *   1. Captura de sesión real con Playwright Chromium sobre
 *      `https://www.xbox.com/es-MX/games/browse?PlayWith=XboxPlayAnywhere`:
 *      intercepta `emerald.xboxservices.com/xboxcomfd/browse`, recolecta todos los
 *      BigIds y extrae los `productSummaries` (incluyendo `specificPrices` oficiales
 *      con los precios públicos vs ofertas exclusivas `con Game Pass`).
 *   2. Cruce con `displaycatalog.mp.microsoft.com/v7.0/products?market=MX&languages=es-MX`:
 *      - Almacena precio público (`current_price`, `lowest_price`) y precio con Game Pass
 *        (`game_pass_price`, `lowest_game_pass_price`) de forma totalmente independiente.
 *      - Incluye juegos gratuitos (`free`), lanzamientos futuros (`coming_soon`) y
 *        títulos incluidos en paquetes (`bundle_only`).
 *      - Registra `price_history` únicamente cuando cambia el precio público o Game Pass.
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
const BATCH_DELAY_MS = 90;
const UPSERT_CONCURRENCY = 8;
const MAX_BROWSE_PAGES = 180;
const MAX_EXPECTED_XPA_TOTAL = 6000;
const XBOX_XPA_BROWSE_URL =
  'https://www.xbox.com/es-MX/games/browse?PlayWith=XboxPlayAnywhere';
const XBOX_BROWSE_API_URL = `https://emerald.xboxservices.com/xboxcomfd/browse?locale=${LANGUAGE}`;

// BigIds oficiales de suscripciones Xbox Game Pass / EA Play / Xbox Live Gold en DisplayCatalog
const SUBSCRIPTION_BIGIDS = new Set([
  'CFQ7TTC0K6L8', // Game Pass Consola / Standard
  'CFQ7TTC0KGQ8', // PC Game Pass
  'CFQ7TTC0K5DJ', // Game Pass Ultimate
  'CFQ7TTC0P85B', // Game Pass Core / Essential
  'CFQ7TTC0KHS0', // Xbox Game Pass Ultimate (variante)
  'CFQ7TTC0QH5H', // Game Pass Friends & Family
  'CFQ7TTC0K5DH', // EA Play
  'CFQ7TTC0K6L7', // Game Pass (legacy)
]);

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
  '9N4WZV5S2S8J', // Palworld
  '9PD5SC6J42C3', // Vampire Survivors
  '9N1718B3Q56D', // Balatro
  '9P8PSCRQ93L8', // Avowed
  '9N6X4M4N6G8J', // Senua's Saga: Hellblade II
  '9NBLGGH404XM', // Halo Wars 2
  '9NBLGGH51L23', // Gears of War 4
  '9N4J1B9M97K9', // Age of Empires IV
  '9N43KF9L7S1S', // Age of Mythology: Retold
  '9P429004M04M', // Microsoft Flight Simulator 2024
  '9P9L53J93J34', // Streets of Rage 4
  'BT5P2X999VH2', // Fortnite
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

function pickBestCoverImage(localized, browseSummary) {
  const images = localized?.Images;
  if (Array.isArray(images) && images.length > 0) {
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
    if (fallback) return normalizeImageUrl(fallback.Uri);
  }

  if (browseSummary?.coverUrl) {
    return normalizeImageUrl(browseSummary.coverUrl);
  }

  return null;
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
  const trimmed = rawDate.trim();
  // Microsoft `xboxcomfd` devuelve fechas UTC en formato `MM/DD/YYYY HH:MM:SS`
  const usMatch = trimmed.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}):(\d{2}))?$/
  );
  let parsed;
  if (usMatch) {
    const [, mm, dd, yyyy, hh = '0', mi = '0', ss = '0'] = usMatch;
    parsed = new Date(
      Date.UTC(
        Number(yyyy),
        Number(mm) - 1,
        Number(dd),
        Number(hh),
        Number(mi),
        Number(ss)
      )
    );
  } else {
    parsed = new Date(trimmed);
  }
  if (Number.isNaN(parsed.getTime())) return null;
  const year = parsed.getUTCFullYear();
  if (year < 2020 || year > 2100) return null;
  return parsed.toISOString();
}

function isFutureReleaseDate(isoDateStr) {
  if (!isoDateStr) return false;
  const parsed = new Date(`${isoDateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.getTime() > Date.now() + 86_400_000;
}

function detectPlayAnywhere(product) {
  const attributes = product?.Properties?.Attributes;
  if (Array.isArray(attributes)) {
    const hasXpa = attributes.some((attr) => {
      const name = typeof attr?.Name === 'string' ? attr.Name.toUpperCase() : '';
      return name === 'XPA' || name === 'XBOXPLAYANYWHERE';
    });
    if (hasXpa) return true;
  }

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

function isSubscriptionProductId(rawId, extraPassIds = null) {
  const id = String(rawId || '').trim().toUpperCase();
  if (!id) return false;
  if (SUBSCRIPTION_BIGIDS.has(id)) return true;
  if (/^CFQ7TTC0/i.test(id)) return true;
  if (extraPassIds && extraPassIds.has(id)) return true;
  return false;
}

function hasSubscriptionSignal(obj, extraPassIds = null) {
  if (!obj || typeof obj !== 'object') return false;

  const tags =
    obj?.Properties?.MerchandisingTags ||
    obj?.merchandisingTags ||
    obj?.tags ||
    obj?.badges ||
    obj?.filters;
  if (
    Array.isArray(tags) &&
    tags.some((tag) =>
      /game\s*pass|xgp|ea\s*play|gold|legacy.*discount|member|subscription/i.test(
        String(tag)
      )
    )
  ) {
    return true;
  }

  const remediations =
    obj?.Properties?.Remediations ||
    obj?.Remediations ||
    obj?.remediations ||
    [];
  if (Array.isArray(remediations) && remediations.length > 0) {
    for (const rem of remediations) {
      const bigId = String(
        rem?.BigId || rem?.bigId || rem?.productId || rem?.ProductId || ''
      ).toUpperCase();
      if (isSubscriptionProductId(bigId, extraPassIds)) return true;
      const text = `${rem?.Description || ''} ${rem?.Type || ''} ${rem?.type || ''} ${bigId}`;
      if (/game\s*pass|xgp|ea\s*play|gold|upsell|subscription/i.test(text)) {
        return true;
      }
    }
  }

  const affirmationId = String(
    obj?.AffirmationId ||
      obj?.affirmationId ||
      obj?.affirmationProductId ||
      obj?.passProductId ||
      obj?.Properties?.AffirmationId ||
      ''
  ).toUpperCase();
  if (isSubscriptionProductId(affirmationId, extraPassIds)) {
    return true;
  }

  const eligibility = String(
    obj?.OrderManagementData?.Price?.Eligibility ||
      obj?.eligibility ||
      obj?.priceType ||
      obj?.discountedBy ||
      ''
  );
  if (/game\s*pass|xgp|gold|ea\s*play|subscription|member/i.test(eligibility)) {
    return true;
  }

  const resourceSets = obj?.Conditions?.ResourceSetIds;
  if (
    Array.isArray(resourceSets) &&
    resourceSets.some(
      (id) =>
        isSubscriptionProductId(id, extraPassIds) ||
        /game\s*pass|xgp|gold|ea\s*play|subscription/i.test(String(id))
    )
  ) {
    return true;
  }

  return false;
}

function detectGamePassIncluded(product, knownGamePassIds, browseSummary) {
  const productId = product?.ProductId?.toUpperCase();
  if (productId && knownGamePassIds.has(productId)) {
    return true;
  }

  if (browseSummary?.includedInGamePass) {
    return true;
  }

  const skuAvailabilities = product?.DisplaySkuAvailabilities;
  if (!Array.isArray(skuAvailabilities)) return false;

  for (const entry of skuAvailabilities) {
    const availabilities = entry?.Availabilities;
    if (!Array.isArray(availabilities)) continue;

    for (const avail of availabilities) {
      if (!hasSubscriptionSignal(avail)) continue;
      const listPrice = Number(avail?.OrderManagementData?.Price?.ListPrice ?? -1);
      const actions = Array.isArray(avail?.Actions) ? avail.Actions : [];
      if (
        actions.includes('Fulfill') ||
        actions.includes('License') ||
        listPrice === 0
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Mapea el campo oficial `hhVerified.deviceEvaluation` de Xbox Store MX
 * a nuestro enum normalizado de compatibilidad con PC Handheld (ROG Xbox Ally):
 *   1 -> 'verified'    (Optimizado para dispositivos portátiles)
 *   3 -> 'playable'    (Mayormente compatible)
 *   2 -> 'unsupported' (No compatible)
 *   ∅ -> 'unknown'     (No probado)
 */
function parseHandheldCompatibility(hhVerified) {
  const code = Number(hhVerified?.deviceEvaluation);
  if (code === 1) return 'verified';
  if (code === 3) return 'playable';
  if (code === 2) return 'unsupported';
  return 'unknown';
}

/**
 * Extrae un resumen compacto del objeto de resumen devuelto por
 * `emerald.xboxservices.com/xboxcomfd/browse` o `productSummaries` para conocer
 * la clasificación oficial de precios públicos vs descuentos exclusivos `con GAME PASS`,
 * así como la compatibilidad oficial con dispositivos portátiles (`hhVerified`).
 */
function summarizeBrowseProduct(rawInput, productIdHint = null) {
  const raw = rawInput?.data && typeof rawInput.data === 'object' ? rawInput.data : rawInput;
  if (!raw || typeof raw !== 'object') return null;

  const resolvedId = String(
    productIdHint || raw?.productId || raw?.id || raw?.bigId || ''
  ).toUpperCase();

  const includedPassesSet = new Set(
    Array.isArray(raw?.includedWithPassesProductIds)
      ? raw.includedWithPassesProductIds.map((id) => String(id).toUpperCase())
      : []
  );

  const topRemediations = Array.isArray(raw?.specificPrices?.remediations)
    ? raw.specificPrices.remediations
    : [];
  const remediationIdsSet = new Set(
    topRemediations
      .map((r) => String(r?.remediationId || r?.id || '').toUpperCase())
      .filter(Boolean)
  );

  const includedInGamePass = Boolean(
    raw?.includedInGamePass ||
      includedPassesSet.size > 0 ||
      topRemediations.length > 0 ||
      (Array.isArray(raw?.passMetadata?.passes) && raw.passMetadata.passes.length > 0)
  );

  const rawPurchaseables = [];
  if (Array.isArray(raw?.specificPrices?.purchaseable)) {
    rawPurchaseables.push(...raw.specificPrices.purchaseable);
  } else if (
    raw?.specificPrices &&
    typeof raw.specificPrices === 'object' &&
    (raw.specificPrices.listPrice !== undefined || raw.specificPrices.msrp !== undefined)
  ) {
    rawPurchaseables.push(raw.specificPrices);
  }
  if (rawPurchaseables.length === 0) {
    if (Array.isArray(raw?.prices)) {
      rawPurchaseables.push(...raw.prices);
    } else if (raw?.price && typeof raw.price === 'object') {
      rawPurchaseables.push(raw.price);
    }
  }

  const parsedPrices = [];
  for (const p of rawPurchaseables) {
    if (!p || typeof p !== 'object') continue;
    const listPrice = Number(p?.listPrice ?? p?.salePrice ?? p?.currentPrice);
    const msrp = Number(p?.msrp ?? p?.basePrice ?? p?.listPrice);
    if (Number.isNaN(listPrice) && Number.isNaN(msrp)) continue;

    const affId = String(
      p?.eligibilityInfo?.productId ||
        p?.affirmationProductId ||
        p?.affirmationId ||
        p?.passProductId ||
        ''
    ).toUpperCase();
    const remId = String(p?.remediationId || '').toUpperCase();
    const eligKind = String(p?.eligibilityInfo?.eligibility || '').trim();
    const eligType = String(p?.eligibilityInfo?.type || '').trim();
    const isDiscounted =
      !Number.isNaN(listPrice) && !Number.isNaN(msrp) && listPrice < msrp - 0.01;

    const isRemediation = /^remediation$/i.test(eligKind);
    const isGamePassEligType =
      /game\s*pass|xgp|ea\s*play|gold|ubisoft|member|subscription/i.test(
        eligType
      );

    const hasGamePassBadge = Boolean(
      (isRemediation &&
        (isGamePassEligType || isSubscriptionProductId(affId, includedPassesSet))) ||
        p?.hasXGPBadge ||
        p?.isGamePass ||
        p?.isGamePassDiscount ||
        p?.isSubscriptionPrice ||
        p?.isDiscountedByPass ||
        p?.isMemberDiscount ||
        p?.isGoldDiscount ||
        p?.remediationRequired ||
        (remId && remediationIdsSet.has(remId)) ||
        (Array.isArray(p?.remediations) && p.remediations.length > 0) ||
        (Array.isArray(p?.affirmations) && p.affirmations.length > 0) ||
        isSubscriptionProductId(affId, includedPassesSet) ||
        (affId && isDiscounted && includedInGamePass) ||
        hasSubscriptionSignal(p, includedPassesSet) ||
        /game\s*pass|xgp|ea\s*play|gold|member|subscription/i.test(
          `${p?.priceType || ''} ${p?.eligibility || ''} ${eligType} ${p?.discountedBy || ''} ${affId} ${JSON.stringify(p?.tags || p?.badges || p?.filters || '')}`
        )
    );

    // Remediación no ligada a suscripción (ej. descuento por poseer otro juego previo)
    const isOtherRemediation = Boolean(isRemediation && !hasGamePassBadge);

    parsedPrices.push({
      listPrice: Number.isNaN(listPrice) ? 0 : Number(listPrice.toFixed(2)),
      msrp: Number.isNaN(msrp) ? 0 : Number(msrp.toFixed(2)),
      discountPercentage: Number(p?.discountPercentage ?? 0),
      endDate: parseValidDealEndDate(
        p?.endDate || p?.endDateUtc || p?.endDateTimeUtc
      ),
      hasGamePassBadge,
      isOtherRemediation,
      rawMeta: {
        eligibility: eligKind || p?.eligibility || null,
        eligType: eligType || null,
        eligProductId: affId || null,
      },
    });
  }

  const coverUrl =
    raw?.images?.titledHeroArt?.url ||
    raw?.images?.superHeroArt?.url ||
    raw?.images?.boxArt?.url ||
    raw?.images?.poster?.url ||
    null;

  return {
    title: raw?.title || raw?.productTitle || null,
    releaseDate: parseValidReleaseDate(raw?.releaseDate || raw?.originalReleaseDate),
    isPreOrder: Boolean(raw?.isPreOrder || raw?.availability === 'PreOrder'),
    isBundle: Boolean(raw?.isBundle),
    includedInGamePass,
    handheldCompatibility: parseHandheldCompatibility(raw?.hhVerified),
    coverUrl,
    purchaseables: parsedPrices,
    rawSpecificPrices:
      resolvedId === '9MW15L8FRT9P' || resolvedId === '9N8KMNW6942X'
        ? raw?.specificPrices ?? raw?.price ?? null
        : null,
  };
}

/**
 * Resuelve en simultáneo:
 *  - Precio público (`basePrice`, `publicCurrentPrice`, `publicDealEndsAt`)
 *  - Precio exclusivo con Game Pass (`gamePassPrice`, `gamePassDealEndsAt`) si es < público
 *  - Estado de disponibilidad (`available`, `free`, `coming_soon`, `bundle_only`)
 */
function resolveDualPricing(product, browseSummary, isGamePassIncluded, releaseDate) {
  const browsePublicPaid = [];
  const browseGamePassPaid = [];
  const dcPublicPaid = [];
  const dcGamePassPaid = [];
  const publicFree = [];

  // Mapa auxiliar de fechas de fin de oferta desde DisplayCatalog por precio exacto
  const dcEndDateByPrice = new Map();

  // 1. Evaluar precios oficiales de Xbox Browse / Product Details (`specificPrices.purchaseable`)
  if (browseSummary && Array.isArray(browseSummary.purchaseables)) {
    for (const p of browseSummary.purchaseables) {
      if (p.isOtherRemediation) continue;
      if (p.listPrice < 0 || p.msrp < 0) continue;

      if (p.listPrice === 0 && p.msrp === 0) {
        if (!p.hasGamePassBadge) {
          publicFree.push({ basePrice: 0, currentPrice: 0, dealEndsAt: null });
        }
        continue;
      }

      const effectiveBase = p.msrp > 0 ? Math.max(p.msrp, p.listPrice) : p.listPrice;
      const effectiveCurrent = p.listPrice > 0 ? p.listPrice : effectiveBase;
      const candidate = {
        basePrice: Number(effectiveBase.toFixed(2)),
        currentPrice: Number(effectiveCurrent.toFixed(2)),
        dealEndsAt: effectiveCurrent < effectiveBase ? p.endDate : null,
      };

      if (p.hasGamePassBadge) {
        browseGamePassPaid.push(candidate);
      } else {
        browsePublicPaid.push(candidate);
      }
    }
  }

  // 2. Evaluar disponibilidades de DisplayCatalog MX (verificación y fechas exactas)
  const skuAvailabilities = product?.DisplaySkuAvailabilities;
  let sawPreOrderAction = Boolean(browseSummary?.isPreOrder);

  if (Array.isArray(skuAvailabilities)) {
    for (const entry of skuAvailabilities) {
      if (entry?.Sku?.Properties?.IsTrial) continue;
      const availabilities = entry?.Availabilities;
      if (!Array.isArray(availabilities)) continue;

      for (const avail of availabilities) {
        const actions = Array.isArray(avail?.Actions) ? avail.Actions : [];
        if (actions.includes('PreOrder')) {
          sawPreOrderAction = true;
        }
        const canAcquire =
          actions.includes('Purchase') || actions.includes('Free');
        if (!canAcquire) continue;

        const price = avail?.OrderManagementData?.Price;
        if (!price) continue;

        const listPrice = Number(price.ListPrice);
        const msrp = Number(price.MSRP);
        if (Number.isNaN(listPrice) || Number.isNaN(msrp)) continue;
        if (listPrice < 0 || msrp < 0) continue;

        const remediationRequired = Boolean(avail?.RemediationRequired);
        const subSignal = hasSubscriptionSignal(avail);
        const isMemberOnly = remediationRequired || subSignal;

        if (listPrice === 0 && msrp === 0) {
          if (!isMemberOnly) {
            publicFree.push({ basePrice: 0, currentPrice: 0, dealEndsAt: null });
          }
          continue;
        }

        const effectiveBase = msrp > 0 ? Math.max(msrp, listPrice) : listPrice;
        const effectiveCurrent = listPrice > 0 ? listPrice : effectiveBase;
        const endDate =
          effectiveCurrent < effectiveBase
            ? parseValidDealEndDate(avail?.Conditions?.EndDate)
            : null;

        const candidate = {
          basePrice: Number(effectiveBase.toFixed(2)),
          currentPrice: Number(effectiveCurrent.toFixed(2)),
          dealEndsAt: endDate,
        };

        if (endDate) {
          const priceKey = candidate.currentPrice.toFixed(2);
          if (!dcEndDateByPrice.has(priceKey)) {
            dcEndDateByPrice.set(priceKey, endDate);
          }
        }

        if (isMemberOnly) {
          dcGamePassPaid.push(candidate);
        } else {
          dcPublicPaid.push(candidate);
        }
      }
    }
  }

  // Enriquecer fechas de fin de oferta en candidatos de Browse cuando DisplayCatalog sí la trae
  const enrichWithEndDate = (c) => {
    if (c.dealEndsAt || c.currentPrice >= c.basePrice) return c;
    const matchedEnd = dcEndDateByPrice.get(c.currentPrice.toFixed(2)) || null;
    return matchedEnd ? { ...c, dealEndsAt: matchedEnd } : c;
  };

  const hasBrowseClassification =
    browsePublicPaid.length > 0 || browseGamePassPaid.length > 0;

  let publicPaid = [];
  let gamePassPaid = [];

  if (hasBrowseClassification) {
    // Priorizar la clasificación oficial de Xbox Browse para evitar que DisplayCatalog
    // contamine `publicPaid` con un precio exclusivo `con GAME PASS`.
    gamePassPaid = [
      ...browseGamePassPaid.map(enrichWithEndDate),
      ...dcGamePassPaid,
    ];

    const isFlaggedAsGamePassPrice = (priceVal) =>
      gamePassPaid.some((gp) => Math.abs(gp.currentPrice - priceVal) < 0.02);

    if (browsePublicPaid.length > 0) {
      publicPaid = browsePublicPaid.map(enrichWithEndDate);
    } else {
      publicPaid = dcPublicPaid.filter(
        (c) => !isFlaggedAsGamePassPrice(c.currentPrice)
      );
    }
  } else {
    gamePassPaid = [...dcGamePassPaid];
    const isFlaggedAsGamePassPrice = (priceVal) =>
      gamePassPaid.some((gp) => Math.abs(gp.currentPrice - priceVal) < 0.02);

    publicPaid = dcPublicPaid.filter(
      (c) => !isFlaggedAsGamePassPrice(c.currentPrice)
    );
  }

  // 3. Regla de desambiguación secundaria para juegos incluidos en Game Pass:
  // Si existen dos precios distintos en `publicPaid` donde el mayor equivale al MSRP
  // y el menor comparte el mismo MSRP (clásico 10–20% de descuento de suscriptor).
  if (
    isGamePassIncluded &&
    gamePassPaid.length === 0 &&
    publicPaid.length >= 2
  ) {
    const distinctPrices = new Map();
    for (const c of publicPaid) {
      const prev = distinctPrices.get(c.currentPrice);
      if (!prev || (!prev.dealEndsAt && c.dealEndsAt)) {
        distinctPrices.set(c.currentPrice, c);
      }
    }
    const sortedDistinct = Array.from(distinctPrices.values()).sort(
      (a, b) => a.currentPrice - b.currentPrice
    );
    const lowest = sortedDistinct[0];
    const highest = sortedDistinct[sortedDistinct.length - 1];
    if (
      lowest &&
      highest &&
      lowest.currentPrice < highest.currentPrice - 0.01 &&
      Math.abs(highest.currentPrice - highest.basePrice) < 0.02 &&
      Math.abs(lowest.basePrice - highest.basePrice) < 0.02
    ) {
      gamePassPaid.push(lowest);
      publicPaid = publicPaid.filter(
        (c) => Math.abs(c.currentPrice - lowest.currentPrice) > 0.01
      );
    }
  }

  // Elegir mejor precio público y mejor precio con Game Pass
  publicPaid.sort((a, b) => a.currentPrice - b.currentPrice);
  gamePassPaid.sort((a, b) => a.currentPrice - b.currentPrice);

  const bestPublic = publicPaid[0] || null;
  const bestGamePass = gamePassPaid[0] || null;

  // Caso A: Existe al menos precio público o precio de suscriptor Game Pass
  if (bestPublic || bestGamePass) {
    const basePrice = Number(
      Math.max(
        bestPublic?.basePrice ?? 0,
        bestGamePass?.basePrice ?? 0
      ).toFixed(2)
    );

    // Si solo llegó el precio con Game Pass (sin fila pública), el precio público es el precio base (MSRP)
    const publicCurrentPrice = bestPublic
      ? bestPublic.currentPrice
      : basePrice;
    const publicDealEndsAt = bestPublic?.dealEndsAt ?? null;

    // Solo guardamos `gamePassPrice` si es estrictamente menor que el precio público vigente
    const hasExclusiveGamePassDeal = Boolean(
      bestGamePass &&
        bestGamePass.currentPrice > 0 &&
        bestGamePass.currentPrice < publicCurrentPrice - 0.01
    );

    return {
      availabilityStatus: 'available',
      basePrice,
      publicCurrentPrice,
      publicDealEndsAt,
      gamePassPrice: hasExclusiveGamePassDeal ? bestGamePass.currentPrice : null,
      gamePassDealEndsAt: hasExclusiveGamePassDeal
        ? bestGamePass.dealEndsAt
        : null,
      requiresGamePassForDeal: hasExclusiveGamePassDeal,
    };
  }

  // Caso B: Juego gratuito público (ej. Fortnite)
  if (publicFree.length > 0) {
    return {
      availabilityStatus: 'free',
      basePrice: 0,
      publicCurrentPrice: 0,
      publicDealEndsAt: null,
      gamePassPrice: null,
      gamePassDealEndsAt: null,
      requiresGamePassForDeal: false,
    };
  }

  // Caso C: Sin precio individual comprable → Próximamente o No disponible por separado
  const isComingSoon =
    sawPreOrderAction ||
    isFutureReleaseDate(releaseDate) ||
    isFutureReleaseDate(browseSummary?.releaseDate);

  return {
    availabilityStatus: isComingSoon ? 'coming_soon' : 'bundle_only',
    basePrice: 0,
    publicCurrentPrice: 0,
    publicDealEndsAt: null,
    gamePassPrice: null,
    gamePassDealEndsAt: null,
    requiresGamePassForDeal: false,
  };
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

function ingestSummaryContainer(container, idsSet, summariesMap) {
  if (!container || typeof container !== 'object') return;

  if (Array.isArray(container)) {
    for (const rawItem of container) {
      const s = rawItem?.data && typeof rawItem.data === 'object' ? rawItem.data : rawItem;
      if (!s || typeof s !== 'object') continue;
      const pid = s.productId || s.id || s.bigId || s.ProductId;
      if (typeof pid === 'string' && /^[A-Z0-9]{12}$/i.test(pid)) {
        const up = pid.toUpperCase();
        idsSet.add(up);
        if (s.specificPrices || s.price || s.prices || s.title || s.productTitle) {
          const parsed = summarizeBrowseProduct(s, up);
          if (parsed) summariesMap.set(up, parsed);
        }
      }
    }
    return;
  }

  for (const [key, rawItem] of Object.entries(container)) {
    const s = rawItem?.data && typeof rawItem.data === 'object' ? rawItem.data : rawItem;
    const candidatePid = /^[A-Z0-9]{12}$/i.test(key)
      ? key
      : s?.productId || s?.id || s?.bigId || s?.ProductId;
    if (typeof candidatePid === 'string' && /^[A-Z0-9]{12}$/i.test(candidatePid)) {
      const up = candidatePid.toUpperCase();
      idsSet.add(up);
      if (
        s &&
        typeof s === 'object' &&
        (s.specificPrices || s.price || s.prices || s.title || s.productTitle)
      ) {
        const parsed = summarizeBrowseProduct(s, up);
        if (parsed) summariesMap.set(up, parsed);
      }
    }
  }
}

function extractProductIdsAndSummaries(payload, idsSet, summariesMap) {
  if (!payload || typeof payload !== 'object') return;

  if (payload.productSummaries) {
    ingestSummaryContainer(payload.productSummaries, idsSet, summariesMap);
  }
  if (payload.products) {
    ingestSummaryContainer(payload.products, idsSet, summariesMap);
  }

  const channels = payload.channels;
  if (channels && typeof channels === 'object') {
    for (const rawChannel of Object.values(channels)) {
      const ch = rawChannel?.data || rawChannel;
      if (ch?.productSummaries) {
        ingestSummaryContainer(ch.productSummaries, idsSet, summariesMap);
      }
      const products = Array.isArray(ch?.products) ? ch.products : [];
      for (const item of products) {
        const pid =
          typeof item === 'string'
            ? item
            : item?.productId || item?.id || item?.bigId;
        if (typeof pid === 'string' && /^[A-Z0-9]{12}$/i.test(pid)) {
          const up = pid.toUpperCase();
          idsSet.add(up);
          if (
            item &&
            typeof item === 'object' &&
            (item.specificPrices || item.price || item.prices)
          ) {
            const parsed = summarizeBrowseProduct(item, up);
            if (parsed) summariesMap.set(up, parsed);
          }
        }
      }
    }
  }
}

function extractChannelMetaFromBrowsePayload(payload) {
  const channels = payload?.channels;
  if (channels && typeof channels === 'object') {
    for (const [key, rawChannel] of Object.entries(channels)) {
      const ch = rawChannel?.data || rawChannel;
      if (ch && typeof ch === 'object') {
        const total =
          typeof ch.totalItems === 'number'
            ? ch.totalItems
            : typeof ch.totalCount === 'number'
              ? ch.totalCount
              : typeof ch.count === 'number'
                ? ch.count
                : null;
        return {
          channelKey: key,
          totalItems: total,
          encodedCT:
            typeof ch.encodedCT === 'string' && ch.encodedCT.length > 0
              ? ch.encodedCT
              : null,
        };
      }
    }
  }
  return {
    channelKey: null,
    totalItems:
      typeof payload?.totalItems === 'number'
        ? payload.totalItems
        : typeof payload?.totalCount === 'number'
          ? payload.totalCount
          : null,
    encodedCT:
      typeof payload?.encodedCT === 'string' && payload.encodedCT.length > 0
        ? payload.encodedCT
        : null,
  };
}

function sanitizeBrowserHeaders(rawHeaders = {}) {
  const allowed = {};
  const forwardKeys = new Set([
    'accept',
    'accept-language',
    'authorization',
    'content-type',
    'ms-cv',
    'x-ms-api-version',
    'x-s2s-authorization',
    'x-ms-client-request-id',
  ]);

  for (const [k, v] of Object.entries(rawHeaders)) {
    const lower = k.toLowerCase();
    if (forwardKeys.has(lower) && typeof v === 'string' && v.length > 0) {
      allowed[k] = v;
    }
  }

  if (!allowed['content-type'] && !allowed['Content-Type']) {
    allowed['Content-Type'] = 'application/json';
  }
  return allowed;
}

/**
 * Estrategia principal: Captura de sesión real con Playwright Chromium sobre
 * `https://www.xbox.com/es-MX/games/browse?PlayWith=XboxPlayAnywhere`.
 * Además de los ~2,912 BigIds, captura `productSummaries` con precios oficiales
 * públicos y de Game Pass para cada juego.
 */
async function collectPlayAnywhereWithPlaywright() {
  const discovered = new Set();
  const browseSummariesMap = new Map();

  let playwrightModule;
  try {
    playwrightModule = await import('playwright');
  } catch {
    console.log(
      'Playwright no está instalado en este entorno; se usará el respaldo HTTP directo.'
    );
    return { ids: discovered, browseSummariesMap };
  }

  const chromium = playwrightModule?.chromium;
  if (!chromium) return { ids: discovered, browseSummariesMap };

  let browser;

  try {
    console.log(`Iniciando captura Playwright sobre ${XBOX_XPA_BROWSE_URL}...`);

    browser = await chromium.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
      ],
    });

    const context = await browser.newContext({
      locale: 'es-MX',
      viewport: { width: 1440, height: 900 },
      userAgent: MS_HEADERS['User-Agent'],
    });

    const page = await context.newPage();

    await page.route('**/*', (route) => {
      const resourceType = route.request().resourceType();
      if (
        resourceType === 'image' ||
        resourceType === 'media' ||
        resourceType === 'font'
      ) {
        return route.abort();
      }
      return route.continue();
    });

    let capturedRequest = null;
    let capturedSummariesRequest = null;
    let latestEncodedCT = null;
    let latestTotalItems = null;
    let capturedResponses = 0;
    const observedXboxFdEndpoints = new Set();

    page.on('request', (req) => {
      const url = req.url();
      if (/emerald\.xboxservices\.com\/xboxcomfd\//i.test(url)) {
        try {
          const u = new URL(url);
          if (observedXboxFdEndpoints.size < 12) {
            observedXboxFdEndpoints.add(`${req.method()} ${u.pathname}`);
          }
        } catch {
          // ignorar
        }
      }

      if (req.method() === 'POST' && /xboxcomfd\/browse/i.test(url)) {
        const postData = req.postData();
        if (postData) {
          try {
            const parsedBody = JSON.parse(postData);
            const hasPlayFilter =
              parsedBody?.Filters && parsedBody.Filters !== 'e30=';
            if (!capturedRequest || hasPlayFilter || parsedBody?.EncodedCT) {
              capturedRequest = {
                url,
                headers: sanitizeBrowserHeaders(req.headers()),
                body: parsedBody,
              };
            }
          } catch {
            // ignorar cuerpos no JSON
          }
        }
      }

      if (
        /xboxcomfd\/(?:productSummaries|products)/i.test(url) &&
        !capturedSummariesRequest
      ) {
        let parsedBody = null;
        const postData = req.postData();
        if (postData) {
          try {
            parsedBody = JSON.parse(postData);
          } catch {
            parsedBody = null;
          }
        }
        capturedSummariesRequest = {
          method: req.method(),
          url,
          headers: sanitizeBrowserHeaders(req.headers()),
          body: parsedBody,
        };
      }
    });

    page.on('response', async (res) => {
      const url = res.url();
      if (
        !/xboxcomfd\/(?:browse|productSummaries|products)/i.test(url) ||
        !res.ok()
      ) {
        return;
      }
      try {
        const json = await res.json();
        capturedResponses++;
        extractProductIdsAndSummaries(json, discovered, browseSummariesMap);

        if (/xboxcomfd\/browse/i.test(url)) {
          const meta = extractChannelMetaFromBrowsePayload(json);
          if (meta.encodedCT) latestEncodedCT = meta.encodedCT;
          if (meta.totalItems !== null) latestTotalItems = meta.totalItems;
        }
      } catch {
        // ignorar respuestas no JSON
      }
    });

    await page.goto(XBOX_XPA_BROWSE_URL, {
      waitUntil: 'domcontentloaded',
      timeout: 45_000,
    });

    await page
      .waitForSelector('a[href*="/games/store/"]', { timeout: 22_000 })
      .catch(() => {});
    await sleep(2500);

    // Extraer estado inicial de __PRELOADED_STATE__ (soporta Arreglo, Mapa y envoltorios `.data`)
    const domSnapshot = await page.evaluate(() => {
      const ids = new Set();
      const rawSummaries = {};
      let preloadedCT = null;
      let preloadedTotal = null;

      const pickSummaryFields = (s, pid) => ({
        productId: pid,
        title: s.title || s.productTitle || null,
        releaseDate: s.releaseDate || s.originalReleaseDate || null,
        isPreOrder: s.isPreOrder ?? null,
        isBundle: s.isBundle ?? null,
        includedInGamePass: s.includedInGamePass ?? null,
        includedWithPassesProductIds: s.includedWithPassesProductIds ?? null,
        availability: s.availability ?? null,
        images: s.images ?? null,
        specificPrices: s.specificPrices ?? null,
        price: s.price ?? null,
        prices: s.prices ?? null,
        badges: s.badges ?? null,
        passMetadata: s.passMetadata ?? null,
        hhVerified: s.hhVerified ?? null,
      });

      const tryRecordSummary = (rawItem, keyHint = null) => {
        const s =
          rawItem?.data && typeof rawItem.data === 'object'
            ? rawItem.data
            : rawItem;
        if (!s || typeof s !== 'object') return false;
        const pid =
          (typeof keyHint === 'string' && /^[A-Z0-9]{12}$/i.test(keyHint)
            ? keyHint
            : null) ||
          s.productId ||
          s.id ||
          s.bigId;
        if (typeof pid !== 'string' || !/^[A-Z0-9]{12}$/i.test(pid)) return false;
        if (!s.specificPrices && !s.price && !s.prices) return false;
        const up = pid.toUpperCase();
        ids.add(up);
        rawSummaries[up] = pickSummaryFields(s, up);
        return true;
      };

      try {
        const state = window.__PRELOADED_STATE__ || window.__INITIAL_STATE__;
        const channels =
          state?.core2?.channels || state?.channels || state?.core?.channels;
        if (channels && typeof channels === 'object') {
          for (const [key, rawCh] of Object.entries(channels)) {
            if (!/^BROWSE/i.test(key)) continue;
            const ch = rawCh?.data || rawCh;
            const products = Array.isArray(ch?.products) ? ch.products : [];
            for (const item of products) {
              const pid =
                typeof item === 'string'
                  ? item
                  : item?.productId || item?.id || item?.bigId;
              if (typeof pid === 'string' && /^[A-Z0-9]{12}$/i.test(pid)) {
                ids.add(pid.toUpperCase());
                tryRecordSummary(item, pid);
              }
            }
            if (typeof ch?.encodedCT === 'string' && ch.encodedCT.length > 0) {
              preloadedCT = ch.encodedCT;
            }
            if (typeof ch?.totalItems === 'number') {
              preloadedTotal = ch.totalItems;
            } else if (typeof ch?.totalCount === 'number') {
              preloadedTotal = ch.totalCount;
            }
          }
        }

        // Búsqueda acotada en __PRELOADED_STATE__ para encontrar `productSummaries` sin importar su ruta exacta
        if (state && typeof state === 'object') {
          const queue = [{ node: state, depth: 0 }];
          const visited = new Set();
          let steps = 0;

          while (queue.length > 0 && steps < 18000) {
            const { node, depth } = queue.shift();
            if (!node || typeof node !== 'object' || visited.has(node)) continue;
            visited.add(node);
            steps++;

            if (Array.isArray(node)) {
              for (let idx = 0; idx < node.length; idx++) {
                const item = node[idx];
                if (item && typeof item === 'object') {
                  if (!tryRecordSummary(item) && depth < 7 && idx < 80) {
                    queue.push({ node: item, depth: depth + 1 });
                  }
                }
              }
            } else {
              for (const [k, v] of Object.entries(node)) {
                if (!v || typeof v !== 'object') continue;
                if (tryRecordSummary(v, k)) continue;
                if (depth < 7) {
                  queue.push({ node: v, depth: depth + 1 });
                }
              }
            }
          }
        }
      } catch {
        // ignorar errores de lectura
      }

      const anchors = document.querySelectorAll('a[href*="/games/store/"]');
      for (const a of anchors) {
        const href = a.getAttribute('href') || '';
        const match = href.match(/\/([A-Z0-9]{12})(?:[/?#]|$)/i);
        if (match) ids.add(match[1].toUpperCase());
      }

      const headingText =
        document.querySelector('h1, h2')?.textContent?.trim() || '';

      return {
        ids: Array.from(ids),
        rawSummaries,
        preloadedCT,
        preloadedTotal,
        headingText,
      };
    });

    for (const id of domSnapshot.ids) discovered.add(id);
    for (const [pid, rawSum] of Object.entries(domSnapshot.rawSummaries || {})) {
      const parsed = summarizeBrowseProduct(rawSum, pid);
      if (parsed) browseSummariesMap.set(pid, parsed);
    }
    if (!latestEncodedCT && domSnapshot.preloadedCT) {
      latestEncodedCT = domSnapshot.preloadedCT;
    }
    if (latestTotalItems === null && domSnapshot.preloadedTotal !== null) {
      latestTotalItems = domSnapshot.preloadedTotal;
    }

    console.log(
      `  -> Página cargada: "${domSnapshot.headingText || 'Xbox Browse'}" | iniciales=${discovered.size} | resúmenesSSR=${browseSummariesMap.size} | totalReportado=${latestTotalItems ?? 'N/D'}`
    );

    if (!capturedRequest) {
      await page.evaluate(() =>
        window.scrollTo(0, document.body.scrollHeight)
      );
      await sleep(1200);

      const loadMoreClicked = await page.evaluate(() => {
        const buttons = Array.from(
          document.querySelectorAll('button, a[role="button"]')
        );
        const target = buttons.find((el) =>
          /cargar\s+m[aá]s|mostrar\s+m[aá]s|load\s+more|ver\s+m[aá]s/i.test(
            el.textContent || ''
          )
        );
        if (target) {
          target.click();
          return target.textContent?.trim() || 'Cargar más';
        }
        return null;
      });

      if (loadMoreClicked) {
        console.log(
          `  -> Botón "${loadMoreClicked}" activado para capturar el filtro real de Xbox...`
        );
        for (let w = 0; w < 20; w++) {
          if (capturedRequest) break;
          await sleep(400);
        }
        // Esperar brevemente por si Xbox dispara un POST posterior de `productSummaries`
        await sleep(900);
      }
    }

    if (capturedRequest) {
      const reqBody = capturedRequest.body || {};
      const filterPreview =
        typeof reqBody.Filters === 'string'
          ? (() => {
              try {
                return Buffer.from(reqBody.Filters, 'base64')
                  .toString('utf8')
                  .slice(0, 140);
              } catch {
                return reqBody.Filters.slice(0, 80);
              }
            })()
          : 'N/D';

      console.log(
        `  -> Petición real capturada: Channel=${reqBody.ChannelKeyToBeUsedInResponse || 'BROWSE_'} | Filters=${filterPreview} | hasCT=${Boolean(latestEncodedCT || reqBody.EncodedCT)}`
      );

      // Reproducir la paginación completa DENTRO del navegador recolectando IDs + productSummaries (Arreglo y Mapa)
      const paginationResult = await page.evaluate(
        async ({
          apiUrl,
          headers,
          baseBody,
          startCT,
          maxPages,
          maxExpectedTotal,
          existingIds,
        }) => {
          const collected = new Set(existingIds);
          const summaries = {};
          let currentCT = startCT;
          let pages = 0;
          let totalItems = null;
          let stopReason = 'fin_de_paginas';
          let firstPageShape = null;

          const pickSummaryFields = (s, pid) => ({
            productId: pid,
            title: s.title || s.productTitle || null,
            releaseDate: s.releaseDate || s.originalReleaseDate || null,
            isPreOrder: s.isPreOrder ?? null,
            isBundle: s.isBundle ?? null,
            includedInGamePass: s.includedInGamePass ?? null,
            includedWithPassesProductIds: s.includedWithPassesProductIds ?? null,
            availability: s.availability ?? null,
            images: s.images ?? null,
            specificPrices: s.specificPrices ?? null,
            price: s.price ?? null,
            prices: s.prices ?? null,
            badges: s.badges ?? null,
            passMetadata: s.passMetadata ?? null,
            hhVerified: s.hhVerified ?? null,
          });

          const ingestContainer = (container) => {
            if (!container || typeof container !== 'object') return 0;
            let addedHere = 0;

            if (Array.isArray(container)) {
              for (const rawItem of container) {
                const s =
                  rawItem?.data && typeof rawItem.data === 'object'
                    ? rawItem.data
                    : rawItem;
                if (!s || typeof s !== 'object') continue;
                const pid = s.productId || s.id || s.bigId || s.ProductId;
                if (typeof pid === 'string' && /^[A-Z0-9]{12}$/i.test(pid)) {
                  const up = pid.toUpperCase();
                  if (!collected.has(up)) {
                    collected.add(up);
                    addedHere++;
                  }
                  if (s.specificPrices || s.price || s.prices || s.title) {
                    summaries[up] = pickSummaryFields(s, up);
                  }
                }
              }
              return addedHere;
            }

            for (const [k, rawItem] of Object.entries(container)) {
              const s =
                rawItem?.data && typeof rawItem.data === 'object'
                  ? rawItem.data
                  : rawItem;
              const pid = /^[A-Z0-9]{12}$/i.test(k)
                ? k
                : s?.productId || s?.id || s?.bigId || s?.ProductId;
              if (typeof pid === 'string' && /^[A-Z0-9]{12}$/i.test(pid)) {
                const up = pid.toUpperCase();
                if (!collected.has(up)) {
                  collected.add(up);
                  addedHere++;
                }
                if (
                  s &&
                  typeof s === 'object' &&
                  (s.specificPrices || s.price || s.prices || s.title)
                ) {
                  summaries[up] = pickSummaryFields(s, up);
                }
              }
            }
            return addedHere;
          };

          while (pages < maxPages && currentCT) {
            const payloadBody = {
              ...baseBody,
              ReturnFilters: false,
              EncodedCT: currentCT,
            };

            const res = await fetch(apiUrl, {
              method: 'POST',
              headers,
              credentials: 'include',
              body: JSON.stringify(payloadBody),
            });

            if (!res.ok) {
              stopReason = `HTTP ${res.status}`;
              break;
            }

            const data = await res.json();

            if (!firstPageShape) {
              const ps = data?.productSummaries;
              const sampleItem = Array.isArray(ps)
                ? ps[0]
                : ps && typeof ps === 'object'
                  ? Object.values(ps)[0]
                  : null;
              const sampleObj =
                sampleItem?.data && typeof sampleItem.data === 'object'
                  ? sampleItem.data
                  : sampleItem;
              firstPageShape = {
                topKeys: Object.keys(data || {}).slice(0, 12),
                psType: Array.isArray(ps)
                  ? `array(${ps.length})`
                  : ps && typeof ps === 'object'
                    ? `object(${Object.keys(ps).length})`
                    : String(typeof ps),
                sampleKeys:
                  sampleObj && typeof sampleObj === 'object'
                    ? Object.keys(sampleObj).slice(0, 15)
                    : [],
              };
            }

            let pageNew = 0;
            let nextCT =
              typeof data?.encodedCT === 'string' && data.encodedCT.length > 0
                ? data.encodedCT
                : null;

            pageNew += ingestContainer(data?.productSummaries);
            pageNew += ingestContainer(data?.products);

            const channels = data?.channels;
            if (channels && typeof channels === 'object') {
              for (const rawCh of Object.values(channels)) {
                const ch = rawCh?.data || rawCh;
                if (typeof ch?.totalItems === 'number') {
                  totalItems = ch.totalItems;
                } else if (typeof ch?.totalCount === 'number') {
                  totalItems = ch.totalCount;
                }
                if (typeof ch?.encodedCT === 'string' && ch.encodedCT.length > 0) {
                  nextCT = ch.encodedCT;
                }
                pageNew += ingestContainer(ch?.productSummaries);
                const products = Array.isArray(ch?.products) ? ch.products : [];
                for (const item of products) {
                  const pid =
                    typeof item === 'string'
                      ? item
                      : item?.productId || item?.id || item?.bigId;
                  if (typeof pid === 'string' && /^[A-Z0-9]{12}$/i.test(pid)) {
                    const up = pid.toUpperCase();
                    if (!collected.has(up)) {
                      collected.add(up);
                      pageNew++;
                    }
                    if (
                      item &&
                      typeof item === 'object' &&
                      (item.specificPrices || item.price || item.prices)
                    ) {
                      summaries[up] = pickSummaryFields(item, up);
                    }
                  }
                }
              }
            }

            pages++;

            if (totalItems !== null && totalItems > maxExpectedTotal) {
              stopReason = `total_excede_limite_${totalItems}`;
              break;
            }
            if (!nextCT || nextCT === currentCT || pageNew === 0) {
              stopReason = !nextCT ? 'sin_mas_cursor' : 'sin_nuevos_ids';
              break;
            }

            currentCT = nextCT;
            await new Promise((r) => setTimeout(r, 85));
          }

          return {
            ids: Array.from(collected),
            summaries,
            pages,
            totalItems,
            stopReason,
            firstPageShape,
          };
        },
        {
          apiUrl: capturedRequest.url || XBOX_BROWSE_API_URL,
          headers: capturedRequest.headers,
          baseBody: reqBody,
          startCT: latestEncodedCT || reqBody.EncodedCT || null,
          maxPages: MAX_BROWSE_PAGES,
          maxExpectedTotal: MAX_EXPECTED_XPA_TOTAL,
          existingIds: Array.from(discovered),
        }
      );

      for (const id of paginationResult.ids) discovered.add(id);
      for (const [pid, rawSum] of Object.entries(paginationResult.summaries || {})) {
        const parsed = summarizeBrowseProduct(rawSum, pid);
        if (parsed) browseSummariesMap.set(pid, parsed);
      }

      if (paginationResult.firstPageShape) {
        console.log(
          `  -> Estructura browse pág.1: keys=${JSON.stringify(paginationResult.firstPageShape.topKeys)} | productSummaries=${paginationResult.firstPageShape.psType} | sampleKeys=${JSON.stringify(paginationResult.firstPageShape.sampleKeys)}`
        );
      }

      // Si `xboxcomfd/browse` solo devolvió IDs (o faltan resúmenes de precio),
      // hidratar los IDs faltantes vía `xboxcomfd/productSummaries` desde el mismo navegador.
      const missingSummaryIds = Array.from(discovered).filter(
        (id) => !browseSummariesMap.has(id)
      );

      if (
        missingSummaryIds.length > 0 &&
        (capturedSummariesRequest || browseSummariesMap.size < discovered.size * 0.85)
      ) {
        const hydrateResult = await page.evaluate(
          async ({
            idsToHydrate,
            summariesReq,
            fallbackHeaders,
            locale,
          }) => {
            const hydrated = {};
            const BATCH = 50;
            let statusNote = 'ok';
            let batchesOk = 0;

            const pickSummaryFields = (s, pid) => ({
              productId: pid,
              title: s.title || s.productTitle || null,
              releaseDate: s.releaseDate || s.originalReleaseDate || null,
              isPreOrder: s.isPreOrder ?? null,
              isBundle: s.isBundle ?? null,
              includedInGamePass: s.includedInGamePass ?? null,
              includedWithPassesProductIds: s.includedWithPassesProductIds ?? null,
              availability: s.availability ?? null,
              images: s.images ?? null,
              specificPrices: s.specificPrices ?? null,
              price: s.price ?? null,
              prices: s.prices ?? null,
              badges: s.badges ?? null,
              passMetadata: s.passMetadata ?? null,
              hhVerified: s.hhVerified ?? null,
            });

            const ingest = (container) => {
              if (!container || typeof container !== 'object') return 0;
              let count = 0;
              if (Array.isArray(container)) {
                for (const rawItem of container) {
                  const s =
                    rawItem?.data && typeof rawItem.data === 'object'
                      ? rawItem.data
                      : rawItem;
                  const pid = s?.productId || s?.id || s?.bigId;
                  if (typeof pid === 'string' && /^[A-Z0-9]{12}$/i.test(pid)) {
                    const up = pid.toUpperCase();
                    hydrated[up] = pickSummaryFields(s, up);
                    count++;
                  }
                }
                return count;
              }
              for (const [k, rawItem] of Object.entries(container)) {
                const s =
                  rawItem?.data && typeof rawItem.data === 'object'
                    ? rawItem.data
                    : rawItem;
                const pid = /^[A-Z0-9]{12}$/i.test(k)
                  ? k
                  : s?.productId || s?.id || s?.bigId;
                if (
                  typeof pid === 'string' &&
                  /^[A-Z0-9]{12}$/i.test(pid) &&
                  s &&
                  typeof s === 'object'
                ) {
                  const up = pid.toUpperCase();
                  hydrated[up] = pickSummaryFields(s, up);
                  count++;
                }
              }
              return count;
            };

            const baseUrl =
              summariesReq?.url ||
              `https://emerald.xboxservices.com/xboxcomfd/productSummaries?locale=${locale}`;
            const method = summariesReq?.method || 'POST';
            const headers = summariesReq?.headers || fallbackHeaders;
            const templateBody = summariesReq?.body || { products: [] };

            for (let i = 0; i < idsToHydrate.length; i += BATCH) {
              const chunk = idsToHydrate.slice(i, i + BATCH);
              let reqUrl = baseUrl;
              let fetchOpts = {
                method,
                headers,
                credentials: 'include',
              };

              if (method === 'GET') {
                const u = new URL(baseUrl);
                if (u.searchParams.has('ids')) {
                  u.searchParams.set('ids', chunk.join(','));
                } else {
                  u.searchParams.set('productIds', chunk.join(','));
                }
                reqUrl = u.toString();
              } else {
                const bodyObj = { ...templateBody };
                if (Array.isArray(bodyObj.productIds)) {
                  bodyObj.productIds = chunk;
                } else if (Array.isArray(bodyObj.Products)) {
                  bodyObj.Products = chunk;
                } else {
                  bodyObj.products = chunk;
                }
                fetchOpts.body = JSON.stringify(bodyObj);
              }

              try {
                const res = await fetch(reqUrl, fetchOpts);
                if (!res.ok) {
                  statusNote = `HTTP ${res.status}`;
                  if (i === 0) break;
                  continue;
                }
                const json = await res.json();
                const found =
                  ingest(json?.productSummaries) +
                  ingest(json?.products) +
                  (Array.isArray(json) ? ingest(json) : 0);
                if (found > 0) batchesOk++;
                if (i === 0 && found === 0) {
                  statusNote = `sin_resumenes_keys=${Object.keys(json || {}).slice(0, 8).join(',')}`;
                  break;
                }
              } catch (err) {
                statusNote = String(err?.message || err);
                if (i === 0) break;
              }

              await new Promise((r) => setTimeout(r, 60));
            }

            return { hydrated, batchesOk, statusNote };
          },
          {
            idsToHydrate: missingSummaryIds,
            summariesReq: capturedSummariesRequest,
            fallbackHeaders: capturedRequest.headers,
            locale: LANGUAGE,
          }
        );

        let newlyHydrated = 0;
        for (const [pid, rawSum] of Object.entries(hydrateResult.hydrated || {})) {
          const parsed = summarizeBrowseProduct(rawSum, pid);
          if (parsed) {
            browseSummariesMap.set(pid, parsed);
            newlyHydrated++;
          }
        }

        console.log(
          `  -> Hidratación productSummaries: +${newlyHydrated} resúmenes (lotes OK: ${hydrateResult.batchesOk}, estado: ${hydrateResult.statusNote}, endpoints: ${Array.from(observedXboxFdEndpoints).join(', ') || 'ninguno'})`
        );
      }

      console.log(
        `  -> ¡Paginación Playwright completada! ${discovered.size} juegos Xbox Play Anywhere (${browseSummariesMap.size} resúmenes de precio) en ${paginationResult.pages} página(s) adicionales (total Xbox: ${paginationResult.totalItems ?? latestTotalItems ?? 'N/D'}, cierre: ${paginationResult.stopReason}).`
      );
    } else {
      console.warn(
        `  [AVISO] No se interceptó petición POST de xboxcomfd/browse (se capturaron ${discovered.size} IDs iniciales del DOM/SSR).`
      );
    }
  } catch (error) {
    console.warn(
      `  [AVISO] Falló captura con Playwright (${formatErrorDetail(error)}).`
    );
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }

  return { ids: discovered, browseSummariesMap };
}

async function collectCandidateBigIds() {
  const uniqueIds = new Set();
  const knownGamePassIds = new Set();
  const verifiedXpaFromXboxBrowse = new Set();

  // 1. Fuente principal dedicada: Playwright + Xbox.com Browse API
  const { ids: browseXpaIds, browseSummariesMap } =
    await collectPlayAnywhereWithPlaywright();
  for (const id of browseXpaIds) {
    uniqueIds.add(id);
    verifiedXpaFromXboxBrowse.add(id);
  }

  // 2. Catálogos públicos oficiales Microsoft SIGL v2 (marcan `is_game_pass`)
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
    verifiedXpaFromXboxBrowse,
    browseSummariesMap,
  };
}

async function fetchCatalogBatch(bigIds) {
  const url = `https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${encodeURIComponent(
    bigIds.join(',')
  )}&market=${MARKET}&languages=${LANGUAGE}`;
  const payload = await fetchJsonWithRetry(url);
  return Array.isArray(payload?.Products) ? payload.Products : [];
}

/**
 * Consulta `GET /xboxcomfd/products/{productId}?locale=es-MX` que es el único endpoint
 * público de Xbox Store que incluye tanto precios públicos (`eligibility: "None"`) como
 * todos los descuentos exclusivos para suscriptores (`eligibility: "Remediation"`,
 * `type: "GamePass" | "PCGamePass" | "EAPlay"`).
 */
async function fetchXboxProductDetailSummary(productId) {
  const url = `https://emerald.xboxservices.com/xboxcomfd/products/${encodeURIComponent(
    productId
  )}?locale=${LANGUAGE}`;

  for (let attempt = 0; attempt <= 1; attempt++) {
    try {
      const res = await fetch(url, {
        headers: MS_HEADERS,
        signal: AbortSignal.timeout(10_000),
      });
      if (res.status === 404) return null;
      if (res.status === 429 || res.status >= 500) {
        if (attempt === 0) {
          await sleep(600);
          continue;
        }
        return null;
      }
      if (!res.ok) return null;
      const json = await res.json();
      const summaries = Array.isArray(json?.productSummaries)
        ? json.productSummaries
        : json?.productSummaries && typeof json.productSummaries === 'object'
          ? Object.values(json.productSummaries)
          : [];
      const matched =
        summaries.find(
          (item) =>
            String(item?.productId || item?.id || '').toUpperCase() === productId
        ) || summaries[0];
      if (!matched) return null;
      return summarizeBrowseProduct(matched, productId);
    } catch {
      if (attempt === 0) {
        await sleep(500);
        continue;
      }
      return null;
    }
  }
  return null;
}

function hasAnyPaidAvailability(product, browseSummary) {
  if (
    browseSummary?.purchaseables?.some(
      (p) => p.listPrice > 0 || p.msrp > 0
    )
  ) {
    return true;
  }

  for (const entry of product?.DisplaySkuAvailabilities || []) {
    if (entry?.Sku?.Properties?.IsTrial) continue;
    for (const avail of entry?.Availabilities || []) {
      const actions = Array.isArray(avail?.Actions) ? avail.Actions : [];
      if (!actions.includes('Purchase') && !actions.includes('Free')) continue;
      const pr = avail?.OrderManagementData?.Price;
      if (pr && (Number(pr.ListPrice) > 0 || Number(pr.MSRP) > 0)) {
        return true;
      }
    }
  }
  return false;
}

async function enrichBatchWithXboxProductDetails(
  products,
  { verifiedXpaFromXboxBrowse, browseSummariesMap, stats }
) {
  const candidates = [];
  for (const product of products) {
    const productId = product?.ProductId?.toUpperCase();
    if (!productId) continue;
    const isPlayAnywhere =
      verifiedXpaFromXboxBrowse.has(productId) || detectPlayAnywhere(product);
    if (!isPlayAnywhere) continue;
    const existingSummary = browseSummariesMap.get(productId) || null;
    if (!hasAnyPaidAvailability(product, existingSummary) && existingSummary) {
      continue;
    }
    candidates.push(productId);
  }

  const DETAIL_CONCURRENCY = 12;
  for (let i = 0; i < candidates.length; i += DETAIL_CONCURRENCY) {
    const slice = candidates.slice(i, i + DETAIL_CONCURRENCY);
    const enrichedList = await Promise.all(
      slice.map(async (pid) => ({
        pid,
        summary: await fetchXboxProductDetailSummary(pid),
      }))
    );

    for (const { pid, summary } of enrichedList) {
      if (summary) {
        const prev = browseSummariesMap.get(pid);
        if (
          summary.handheldCompatibility === 'unknown' &&
          prev?.handheldCompatibility &&
          prev.handheldCompatibility !== 'unknown'
        ) {
          summary.handheldCompatibility = prev.handheldCompatibility;
        }
        browseSummariesMap.set(pid, summary);
        stats.detailEnrichedCount++;
      }
    }
  }
}

async function detectSchemaCapabilities(supabase) {
  const capabilities = {
    hasGamePassDealFlag: true,
    hasDualPricingColumns: true,
    hasHandheldColumn: true,
    hasHistoryGamePassColumn: true,
  };

  const { error: listingsErr } = await supabase
    .from('store_listings')
    .select(
      'id, requires_game_pass_for_deal, game_pass_price, lowest_game_pass_price, game_pass_deal_ends_at, availability_status'
    )
    .limit(1);

  if (listingsErr) {
    const msg = `${listingsErr.code || ''} ${listingsErr.message || ''}`;
    if (/game_pass_price|lowest_game_pass_price|availability_status|42703|PGRST204/i.test(msg)) {
      capabilities.hasDualPricingColumns = false;
      console.warn(
        '[AVISO] Las columnas de doble precio/disponibilidad aún no existen en Supabase. Ejecuta el bloque SQL de migración para activar doble mínimo histórico y Próximamente.'
      );
    }
    const { error: flagErr } = await supabase
      .from('store_listings')
      .select('id, requires_game_pass_for_deal')
      .limit(1);
    if (flagErr) {
      capabilities.hasGamePassDealFlag = false;
    }
  }

  const { error: handheldErr } = await supabase
    .from('store_listings')
    .select('id, handheld_compatibility')
    .limit(1);
  if (handheldErr) {
    capabilities.hasHandheldColumn = false;
    console.warn(
      '[AVISO] La columna handheld_compatibility aún no existe en Supabase. Ejecuta la migración SQL para guardar compatibilidad con dispositivos portátiles.'
    );
  }

  const { error: historyErr } = await supabase
    .from('price_history')
    .select('id, game_pass_price')
    .limit(1);
  if (historyErr) {
    capabilities.hasHistoryGamePassColumn = false;
  }

  return capabilities;
}

async function preloadExistingListings(supabase, hasDualPricingColumns) {
  const existingMap = new Map();
  const pageSize = 1000;
  let from = 0;

  const selectCols = hasDualPricingColumns
    ? 'id, store_product_id, lowest_price, lowest_game_pass_price, game_pass_price'
    : 'id, store_product_id, lowest_price';

  while (true) {
    const { data, error } = await supabase
      .from('store_listings')
      .select(selectCols)
      .eq('platform', 'xbox')
      .eq('market', MARKET)
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(
        `Error al pre-cargar store_listings existentes: ${error.message}`
      );
    }

    const rows = data || [];
    for (const row of rows) {
      existingMap.set(String(row.store_product_id).toUpperCase(), {
        id: row.id,
        lowestPrice: Number(row.lowest_price),
        lowestGamePassPrice:
          row.lowest_game_pass_price !== null &&
          row.lowest_game_pass_price !== undefined
            ? Number(row.lowest_game_pass_price)
            : null,
      });
    }

    if (rows.length < pageSize) break;
    from += pageSize;
  }

  console.log(
    `Pre-cargados ${existingMap.size} listados existentes de Supabase en memoria.`
  );
  return existingMap;
}

async function recordPriceHistoryBatch(
  supabase,
  savedItems,
  hasHistoryGamePassColumn,
  stats
) {
  // Solo registrar historial de precios para títulos con algún precio real (> 0)
  const trackableItems = savedItems.filter(
    (item) =>
      item.availabilityStatus === 'available' &&
      (item.basePrice > 0 || item.publicCurrentPrice > 0)
  );
  if (trackableItems.length === 0) return;

  const listingIds = trackableItems.map((item) => item.listingId);
  const selectCols = hasHistoryGamePassColumn
    ? 'listing_id, base_price, sale_price, game_pass_price, recorded_at'
    : 'listing_id, base_price, sale_price, recorded_at';

  const { data: historyRows, error: historyLookupError } = await supabase
    .from('price_history')
    .select(selectCols)
    .in('listing_id', listingIds)
    .order('recorded_at', { ascending: false });

  if (historyLookupError) {
    throw new Error(
      `Error al leer price_history por lote: ${historyLookupError.message}`
    );
  }

  const latestByListing = new Map();
  for (const row of historyRows || []) {
    if (!latestByListing.has(row.listing_id)) {
      latestByListing.set(row.listing_id, {
        basePrice: Number(row.base_price),
        salePrice: Number(row.sale_price),
        gamePassPrice:
          row.game_pass_price !== null && row.game_pass_price !== undefined
            ? Number(row.game_pass_price)
            : null,
      });
    }
  }

  const rowsToInsert = [];
  for (const item of trackableItems) {
    const prev = latestByListing.get(item.listingId);
    const changed =
      !prev ||
      prev.salePrice !== item.publicCurrentPrice ||
      prev.basePrice !== item.basePrice ||
      (hasHistoryGamePassColumn && prev.gamePassPrice !== item.gamePassPrice);

    if (changed) {
      rowsToInsert.push({
        listing_id: item.listingId,
        base_price: item.basePrice,
        sale_price: item.publicCurrentPrice,
        ...(hasHistoryGamePassColumn
          ? { game_pass_price: item.gamePassPrice }
          : {}),
      });
    }
  }

  if (rowsToInsert.length > 0) {
    const { error: insertError } = await supabase
      .from('price_history')
      .insert(rowsToInsert);

    if (insertError) {
      throw new Error(
        `Error al insertar lote en price_history: ${insertError.message}`
      );
    }

    stats.historyInserted += rowsToInsert.length;
  }
}

async function upsertSingleProduct(
  supabase,
  product,
  {
    knownGamePassIds,
    verifiedXpaFromXboxBrowse,
    browseSummariesMap,
    existingListingsMap,
    capabilities,
    rejectedNonXpaIds,
    stats,
  }
) {
  const productId = product?.ProductId?.toUpperCase();
  const localized = product?.LocalizedProperties?.[0];
  const browseSummary = productId ? browseSummariesMap.get(productId) || null : null;
  const title = localized?.ProductTitle?.trim() || browseSummary?.title?.trim();

  if (!productId || !title) {
    stats.skippedNoMeta++;
    return null;
  }

  const isPlayAnywhere =
    verifiedXpaFromXboxBrowse.has(productId) || detectPlayAnywhere(product);
  if (!isPlayAnywhere) {
    rejectedNonXpaIds.add(productId);
    stats.skippedNotPlayAnywhere++;
    return null;
  }

  const releaseDate =
    parseValidReleaseDate(
      product?.MarketProperties?.[0]?.OriginalReleaseDate
    ) ||
    browseSummary?.releaseDate ||
    null;

  const isGamePass = detectGamePassIncluded(
    product,
    knownGamePassIds,
    browseSummary
  );

  const pricing = resolveDualPricing(
    product,
    browseSummary,
    isGamePass,
    releaseDate
  );

  const handheldCompatibility =
    browseSummary?.handheldCompatibility || 'unknown';

  // Diagnóstico puntual de 1 línea para verificar detección en Escape the Backrooms y Black Ops 7
  if (productId === '9MW15L8FRT9P' || productId === '9N8KMNW6942X') {
    console.log(
      `  [DIAG ${productId}] "${title}" status=${pricing.availabilityStatus} hh=${handheldCompatibility} base=${pricing.basePrice} public=${pricing.publicCurrentPrice} gp=${pricing.gamePassPrice} reqGP=${pricing.requiresGamePassForDeal} prices=${JSON.stringify(
        (browseSummary?.purchaseables ?? []).map((p) => ({
          lp: p.listPrice,
          msrp: p.msrp,
          gp: p.hasGamePassBadge,
          elig: p.rawMeta?.eligibility,
          type: p.rawMeta?.eligType,
        }))
      )}`
    );
  }

  const baseSlug = slugify(title) || productId.toLowerCase();
  const coverUrl = pickBestCoverImage(localized, browseSummary);
  const publisher =
    localized?.PublisherName?.trim() ||
    localized?.DeveloperName?.trim() ||
    'Desconocido';
  const storeUrl = `https://www.xbox.com/es-MX/games/store/${baseSlug}/${productId}`;

  // 1. Upsert del juego en `games`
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

  // 2. Calcular ambos mínimos históricos de forma independiente
  const existing = existingListingsMap.get(productId);

  let publicLowestPrice = 0;
  let lowestGamePassPrice = existing?.lowestGamePassPrice ?? null;

  if (pricing.availabilityStatus === 'available') {
    const prevPublicLowest = existing?.lowestPrice;

    // Auto-reparación única: si una ejecución anterior guardó el precio de Game Pass
    // dentro de `lowest_price` (cuando aún no existía `lowest_game_pass_price`),
    // restauramos `lowest_price` al precio público y migramos el dato a `lowest_game_pass_price`.
    const wasPollutedByGamePass =
      pricing.gamePassPrice !== null &&
      existing &&
      existing.lowestGamePassPrice === null &&
      Math.abs(existing.lowestPrice - pricing.gamePassPrice) < 0.02;

    if (
      prevPublicLowest !== undefined &&
      prevPublicLowest > 0 &&
      !wasPollutedByGamePass
    ) {
      publicLowestPrice = Number(
        Math.min(prevPublicLowest, pricing.publicCurrentPrice).toFixed(2)
      );
    } else {
      publicLowestPrice = pricing.publicCurrentPrice;
    }

    if (pricing.gamePassPrice !== null) {
      lowestGamePassPrice =
        lowestGamePassPrice !== null && lowestGamePassPrice > 0
          ? Number(
              Math.min(lowestGamePassPrice, pricing.gamePassPrice).toFixed(2)
            )
          : pricing.gamePassPrice;
    }
  } else {
    publicLowestPrice = 0;
  }

  // 3. Upsert en `store_listings`
  const listingPayload = {
    game_id: gameRow.id,
    platform: 'xbox',
    store_product_id: productId,
    market: MARKET,
    currency: CURRENCY,
    is_play_anywhere: true,
    is_game_pass: isGamePass,
    base_price: pricing.basePrice,
    current_price: pricing.publicCurrentPrice,
    lowest_price: publicLowestPrice,
    deal_ends_at: pricing.publicDealEndsAt,
    store_url: storeUrl,
    ...(capabilities.hasGamePassDealFlag
      ? { requires_game_pass_for_deal: Boolean(pricing.requiresGamePassForDeal) }
      : {}),
    ...(capabilities.hasDualPricingColumns
      ? {
          availability_status: pricing.availabilityStatus,
          game_pass_price: pricing.gamePassPrice,
          lowest_game_pass_price: lowestGamePassPrice,
          game_pass_deal_ends_at: pricing.gamePassDealEndsAt,
        }
      : {}),
    ...(capabilities.hasHandheldColumn
      ? { handheld_compatibility: handheldCompatibility }
      : {}),
  };

  const { data: savedListing, error: listingError } = await supabase
    .from('store_listings')
    .upsert(listingPayload, { onConflict: 'platform,store_product_id,market' })
    .select('id')
    .single();

  if (listingError || !savedListing) {
    throw new Error(
      `Error al guardar en store_listings (${title}): ${listingError?.message}`
    );
  }

  existingListingsMap.set(productId, {
    id: savedListing.id,
    lowestPrice: publicLowestPrice,
    lowestGamePassPrice,
  });

  stats.listingsUpserted++;
  if (pricing.availabilityStatus === 'free') stats.freeCount++;
  if (pricing.availabilityStatus === 'coming_soon') stats.comingSoonCount++;
  if (pricing.availabilityStatus === 'bundle_only') stats.bundleOnlyCount++;
  if (
    pricing.availabilityStatus === 'available' &&
    pricing.publicCurrentPrice < pricing.basePrice
  ) {
    stats.publicDealsCount++;
  }
  if (pricing.gamePassPrice !== null) {
    stats.gamePassDealsCount++;
  }
  if (isGamePass) stats.gamePassCount++;
  if (handheldCompatibility === 'verified') stats.handheldVerified++;
  else if (handheldCompatibility === 'playable') stats.handheldPlayable++;
  else if (handheldCompatibility === 'unsupported') stats.handheldUnsupported++;
  else stats.handheldUnknown++;

  return {
    listingId: savedListing.id,
    availabilityStatus: pricing.availabilityStatus,
    basePrice: pricing.basePrice,
    publicCurrentPrice: pricing.publicCurrentPrice,
    gamePassPrice: pricing.gamePassPrice,
  };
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

  const capabilities = await detectSchemaCapabilities(supabase);
  const existingListingsMap = await preloadExistingListings(
    supabase,
    capabilities.hasDualPricingColumns
  );

  const {
    bigIds,
    knownGamePassIds,
    verifiedXpaFromXboxBrowse,
    browseSummariesMap,
  } = await collectCandidateBigIds();

  if (bigIds.length === 0) {
    console.error('[ERROR] No se obtuvo ningún candidato para consultar.');
    process.exit(1);
  }

  console.log(
    `Total de candidatos únicos por verificar en DisplayCatalog MX: ${bigIds.length} (${verifiedXpaFromXboxBrowse.size} directos de Xbox Play Anywhere)`
  );

  const rejectedNonXpaIds = new Set();
  const stats = {
    batchesProcessed: 0,
    productsReceived: 0,
    detailEnrichedCount: 0,
    listingsUpserted: 0,
    freeCount: 0,
    comingSoonCount: 0,
    bundleOnlyCount: 0,
    publicDealsCount: 0,
    gamePassDealsCount: 0,
    gamePassCount: 0,
    handheldVerified: 0,
    handheldPlayable: 0,
    handheldUnsupported: 0,
    handheldUnknown: 0,
    historyInserted: 0,
    skippedNotPlayAnywhere: 0,
    skippedNoMeta: 0,
    errors: 0,
  };

  const totalBatches = Math.ceil(bigIds.length / BATCH_SIZE);

  for (let i = 0; i < bigIds.length; i += BATCH_SIZE) {
    const batch = bigIds.slice(i, i + BATCH_SIZE);
    const batchNumber = Math.floor(i / BATCH_SIZE) + 1;

    try {
      if (
        batchNumber === 1 ||
        batchNumber === totalBatches ||
        batchNumber % 10 === 0
      ) {
        console.log(
          `Procesando lote ${batchNumber}/${totalBatches} (guardados: ${stats.listingsUpserted}, ofertas GP: ${stats.gamePassDealsCount})...`
        );
      }

      const products = await fetchCatalogBatch(batch);
      stats.batchesProcessed++;
      stats.productsReceived += products.length;

      // Enriquecer cada título Play Anywhere de pago con `xboxcomfd/products/{id}`
      // para capturar el 100% de precios públicos vs descuentos exclusivos `con Game Pass`.
      await enrichBatchWithXboxProductDetails(products, {
        verifiedXpaFromXboxBrowse,
        browseSummariesMap,
        stats,
      });

      const savedBatchItems = [];

      for (let p = 0; p < products.length; p += UPSERT_CONCURRENCY) {
        const slice = products.slice(p, p + UPSERT_CONCURRENCY);
        const results = await Promise.all(
          slice.map(async (product) => {
            try {
              return await upsertSingleProduct(supabase, product, {
                knownGamePassIds,
                verifiedXpaFromXboxBrowse,
                browseSummariesMap,
                existingListingsMap,
                capabilities,
                rejectedNonXpaIds,
                stats,
              });
            } catch (itemError) {
              stats.errors++;
              console.error(`  [ERROR producto]`, formatErrorDetail(itemError));
              return null;
            }
          })
        );

        for (const item of results) {
          if (item) savedBatchItems.push(item);
        }
      }

      if (savedBatchItems.length > 0) {
        try {
          await recordPriceHistoryBatch(
            supabase,
            savedBatchItems,
            capabilities.hasHistoryGamePassColumn,
            stats
          );
        } catch (histError) {
          stats.errors++;
          console.error(
            `  [ERROR historial lote ${batchNumber}]`,
            formatErrorDetail(histError)
          );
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

  if (stats.listingsUpserted > 0) {
    await cleanupNonPlayAnywhereRecords(supabase, rejectedNonXpaIds);
  }

  console.log('===========================================================');
  console.log('Resumen de sincronización Xbox Play Anywhere MX:');
  console.log(`  Lotes verificados:              ${stats.batchesProcessed}`);
  console.log(`  Productos revisados:            ${stats.productsReceived}`);
  console.log(`  Precios detallados Xbox:        ${stats.detailEnrichedCount}`);
  console.log(`  Play Anywhere guardados:        ${stats.listingsUpserted}`);
  console.log(`  Juegos gratis (Gratis):         ${stats.freeCount}`);
  console.log(`  Próximamente:                   ${stats.comingSoonCount}`);
  console.log(`  No disponibles por separado:    ${stats.bundleOnlyCount}`);
  console.log(`  Ofertas públicas activas:       ${stats.publicDealsCount}`);
  console.log(`  Ofertas exclusivas Game Pass:   ${stats.gamePassDealsCount}`);
  console.log(`  Incluidos en Game Pass:         ${stats.gamePassCount}`);
  console.log(`  Portátil - Optimizados:         ${stats.handheldVerified}`);
  console.log(`  Portátil - Mayormente comp.:    ${stats.handheldPlayable}`);
  console.log(`  Portátil - No compatibles:      ${stats.handheldUnsupported}`);
  console.log(`  Portátil - No probados:         ${stats.handheldUnknown}`);
  console.log(`  Cambios de precio nuevos:       ${stats.historyInserted}`);
  console.log(`  Descartados (no Play Anywhere): ${stats.skippedNotPlayAnywhere}`);
  console.log(`  Omitidos (sin metadatos):       ${stats.skippedNoMeta}`);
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
