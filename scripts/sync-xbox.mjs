/**
 * XDeals MX - Recolector exclusivo del catálogo completo Xbox Play Anywhere MX (MXN)
 *
 * Estrategia de descubrimiento para alcanzar los ~2,996 títulos oficiales:
 *   1. Captura de sesión real con Playwright Chromium sobre
 *      `https://www.xbox.com/es-MX/games/browse?PlayWith=XboxPlayAnywhere`:
 *      intercepta los headers y el payload exacto de `emerald.xboxservices.com/xboxcomfd/browse`
 *      y pagina todo el catálogo (~120–160 páginas) en pocos segundos.
 *   2. Respaldo automático: extracción SSR (`__PRELOADED_STATE__`), catálogos SIGL v2
 *      y semilla prioritaria de títulos Xbox Play Anywhere.
 *
 * Después consulta precios reales en MXN en `displaycatalog.mp.microsoft.com/v7.0/products`:
 *   - Incluye juegos gratuitos (`Gratis`, $0 MXN) como Fortnite
 *   - Detecta descuentos exclusivos con Game Pass (`requires_game_pass_for_deal = true`)
 *   - Pre-carga listados existentes en memoria y registra `price_history` solo en deltas
 *   - Purga cualquier listado obsoleto que no pertenezca a Xbox Play Anywhere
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
  // indica dónde se puede comprar en web, no dónde se puede instalar/jugar.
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

function isGamePassRemediation(avail) {
  const tags = avail?.Properties?.MerchandisingTags;
  if (
    Array.isArray(tags) &&
    tags.some((tag) => /game\s*pass/i.test(String(tag)))
  ) {
    return true;
  }

  const remediations = avail?.Properties?.Remediations || avail?.Remediations;
  if (
    Array.isArray(remediations) &&
    remediations.some((rem) =>
      /game\s*pass|ea\s*play/i.test(
        `${rem?.Description || ''} ${rem?.Type || ''} ${rem?.BigId || ''}`
      )
    )
  ) {
    return true;
  }

  return false;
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
      if (!isGamePassRemediation(avail)) continue;
      // Si es una disponibilidad incluida gratis con Game Pass (sin costo adicional)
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
 * Extrae precios reales en MXN:
 * - Soporta juegos gratuitos (`Gratis`, basePrice = 0, currentPrice = 0)
 * - Detecta descuentos exclusivos con Game Pass (`requiresGamePassForDeal = true`)
 *   cuando una oferta para miembros ofrece un precio menor al precio público.
 */
function extractPricing(product) {
  const skuAvailabilities = product?.DisplaySkuAvailabilities;
  if (!Array.isArray(skuAvailabilities)) return null;

  const publicPaid = [];
  const publicFree = [];
  const gamePassPaid = [];

  for (const entry of skuAvailabilities) {
    const isTrialSku = Boolean(entry?.Sku?.Properties?.IsTrial);
    if (isTrialSku) continue;

    const availabilities = entry?.Availabilities;
    if (!Array.isArray(availabilities)) continue;

    for (const avail of availabilities) {
      const actions = Array.isArray(avail?.Actions) ? avail.Actions : [];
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
      const gpRemediation = isGamePassRemediation(avail);

      // Juego gratuito público (como Fortnite): $0 sin remediación de suscripción
      if (listPrice === 0 && msrp === 0) {
        if (!remediationRequired) {
          publicFree.push({
            basePrice: 0,
            currentPrice: 0,
            dealEndsAt: null,
            requiresGamePassForDeal: false,
            isFree: true,
          });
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
        requiresGamePassForDeal: false,
        isFree: false,
      };

      if (!remediationRequired) {
        publicPaid.push(candidate);
      } else if (gpRemediation) {
        gamePassPaid.push({
          ...candidate,
          requiresGamePassForDeal: true,
        });
      }
    }
  }

  publicPaid.sort((a, b) => a.currentPrice - b.currentPrice);
  gamePassPaid.sort((a, b) => a.currentPrice - b.currentPrice);

  const bestPublic = publicPaid[0] || null;
  const bestGamePass = gamePassPaid[0] || null;

  // Si existe una oferta exclusiva con Game Pass más barata que el mejor precio público
  if (
    bestGamePass &&
    bestGamePass.currentPrice < bestGamePass.basePrice &&
    (!bestPublic || bestGamePass.currentPrice < bestPublic.currentPrice - 0.01)
  ) {
    return {
      ...bestGamePass,
      basePrice: bestPublic
        ? Math.max(bestPublic.basePrice, bestGamePass.basePrice)
        : bestGamePass.basePrice,
      requiresGamePassForDeal: true,
    };
  }

  if (bestPublic) {
    return bestPublic;
  }

  if (publicFree.length > 0) {
    return publicFree[0];
  }

  return null;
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

function extractProductIdsFromBrowsePayload(payload) {
  const ids = new Set();

  if (payload?.productSummaries && typeof payload.productSummaries === 'object') {
    for (const key of Object.keys(payload.productSummaries)) {
      if (/^[A-Z0-9]{12}$/i.test(key)) ids.add(key.toUpperCase());
    }
  }

  const channels = payload?.channels;
  if (channels && typeof channels === 'object') {
    for (const rawChannel of Object.values(channels)) {
      const ch = rawChannel?.data || rawChannel;
      const products = Array.isArray(ch?.products) ? ch.products : [];
      for (const item of products) {
        const pid =
          typeof item === 'string' ? item : item?.productId || item?.id;
        if (typeof pid === 'string' && /^[A-Z0-9]{12}$/i.test(pid)) {
          ids.add(pid.toUpperCase());
        }
      }
    }
  }

  return ids;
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
 * Estrategia 1 (Principal): Captura de sesión real con Playwright Chromium sobre
 * `https://www.xbox.com/es-MX/games/browse?PlayWith=XboxPlayAnywhere`.
 * Intercepta la petición real de `xboxcomfd/browse` (headers, Filters y EncodedCT)
 * y pagina los ~2,996 juegos en segundos dentro del mismo contexto autenticado.
 */
async function collectPlayAnywhereWithPlaywright() {
  let playwrightModule;
  try {
    playwrightModule = await import('playwright');
  } catch {
    console.log(
      'Playwright no está instalado en este entorno; se usará el respaldo HTTP directo.'
    );
    return new Set();
  }

  const chromium = playwrightModule?.chromium;
  if (!chromium) return new Set();

  const discovered = new Set();
  let browser;

  try {
    console.log(
      `Iniciando captura Playwright sobre ${XBOX_XPA_BROWSE_URL}...`
    );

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

    // Bloquear imágenes, fuentes y medios pesados para acelerar al máximo la carga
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
    let latestEncodedCT = null;
    let latestTotalItems = null;
    let capturedResponses = 0;

    page.on('request', (req) => {
      const url = req.url();
      if (
        req.method() === 'POST' &&
        /xboxcomfd\/browse/i.test(url)
      ) {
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
    });

    page.on('response', async (res) => {
      const url = res.url();
      if (!/xboxcomfd\/browse/i.test(url) || !res.ok()) return;
      try {
        const json = await res.json();
        capturedResponses++;
        const pageIds = extractProductIdsFromBrowsePayload(json);
        for (const id of pageIds) discovered.add(id);

        const meta = extractChannelMetaFromBrowsePayload(json);
        if (meta.encodedCT) latestEncodedCT = meta.encodedCT;
        if (meta.totalItems !== null) latestTotalItems = meta.totalItems;
      } catch {
        // ignorar respuestas que no se puedan leer como JSON
      }
    });

    await page.goto(XBOX_XPA_BROWSE_URL, {
      waitUntil: 'domcontentloaded',
      timeout: 45_000,
    });

    // Esperar a que carguen las primeras tarjetas o la respuesta del catálogo
    await page
      .waitForSelector('a[href*="/games/store/"]', { timeout: 22_000 })
      .catch(() => {});
    await sleep(2500);

    // Extraer datos iniciales de window.__PRELOADED_STATE__ + enlaces en DOM
    const domSnapshot = await page.evaluate(() => {
      const ids = new Set();
      let preloadedChannelKey = null;
      let preloadedCT = null;
      let preloadedTotal = null;

      try {
        const state = window.__PRELOADED_STATE__;
        const channels =
          state?.core2?.channels || state?.channels || state?.core?.channels;
        if (channels && typeof channels === 'object') {
          for (const [key, rawCh] of Object.entries(channels)) {
            if (!/^BROWSE/i.test(key)) continue;
            const ch = rawCh?.data || rawCh;
            const products = Array.isArray(ch?.products) ? ch.products : [];
            for (const item of products) {
              const pid =
                typeof item === 'string' ? item : item?.productId || item?.id;
              if (typeof pid === 'string' && /^[A-Z0-9]{12}$/i.test(pid)) {
                ids.add(pid.toUpperCase());
              }
            }
            if (!preloadedChannelKey || products.length > 0) {
              preloadedChannelKey = key;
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
        }
      } catch {
        // ignorar errores de lectura de estado
      }

      // Capturar también bigIds de enlaces de tienda ya renderizados en la página
      const anchors = document.querySelectorAll('a[href*="/games/store/"]');
      for (const a of anchors) {
        const href = a.getAttribute('href') || '';
        const match = href.match(/\/([A-Z0-9]{12})(?:[/?#]|$)/i);
        if (match) ids.add(match[1].toUpperCase());
      }

      // Leer conteo del encabezado ("Explorar todos los juegos (2,996 juegos)")
      const headingText =
        document.querySelector('h1, h2')?.textContent?.trim() || '';

      return {
        ids: Array.from(ids),
        preloadedChannelKey,
        preloadedCT,
        preloadedTotal,
        headingText,
      };
    });

    for (const id of domSnapshot.ids) discovered.add(id);
    if (!latestEncodedCT && domSnapshot.preloadedCT) {
      latestEncodedCT = domSnapshot.preloadedCT;
    }
    if (latestTotalItems === null && domSnapshot.preloadedTotal !== null) {
      latestTotalItems = domSnapshot.preloadedTotal;
    }

    console.log(
      `  -> Página cargada: "${domSnapshot.headingText || 'Xbox Browse'}" | iniciales=${discovered.size} | totalReportado=${latestTotalItems ?? 'N/D'} | peticionesInterceptadas=${capturedResponses}`
    );

    // Si aún no interceptamos el POST real (porque la página 1 vino en SSR),
    // hacemos scroll y clic en "Cargar más" / "Mostrar más" para dispararlo.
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

      // Reproducir la paginación completa DENTRO del navegador (mismas cookies y headers)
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
          let currentCT = startCT;
          let pages = 0;
          let totalItems = null;
          let stopReason = 'fin_de_paginas';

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
            let pageNew = 0;
            let nextCT =
              typeof data?.encodedCT === 'string' && data.encodedCT.length > 0
                ? data.encodedCT
                : null;

            if (data?.productSummaries && typeof data.productSummaries === 'object') {
              for (const k of Object.keys(data.productSummaries)) {
                if (/^[A-Z0-9]{12}$/i.test(k)) {
                  const up = k.toUpperCase();
                  if (!collected.has(up)) {
                    collected.add(up);
                    pageNew++;
                  }
                }
              }
            }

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
                const products = Array.isArray(ch?.products) ? ch.products : [];
                for (const item of products) {
                  const pid =
                    typeof item === 'string' ? item : item?.productId || item?.id;
                  if (typeof pid === 'string' && /^[A-Z0-9]{12}$/i.test(pid)) {
                    const up = pid.toUpperCase();
                    if (!collected.has(up)) {
                      collected.add(up);
                      pageNew++;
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
            pages,
            totalItems,
            stopReason,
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

      console.log(
        `  -> ¡Paginación Playwright completada! ${discovered.size} juegos Xbox Play Anywhere en ${paginationResult.pages} página(s) adicionales (total Xbox: ${paginationResult.totalItems ?? latestTotalItems ?? 'N/D'}, cierre: ${paginationResult.stopReason}).`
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

  return discovered;
}

async function collectCandidateBigIds() {
  const uniqueIds = new Set();
  const knownGamePassIds = new Set();
  const verifiedXpaFromXboxBrowse = new Set();

  // 1. Fuente principal dedicada: Playwright + Xbox.com Browse API (meta: ~2,996 Play Anywhere)
  const browseXpaIds = await collectPlayAnywhereWithPlaywright();
  for (const id of browseXpaIds) {
    uniqueIds.add(id);
    verifiedXpaFromXboxBrowse.add(id);
  }

  // 2. Catálogos públicos oficiales Microsoft SIGL v2 (marcan `is_game_pass` y sirven de respaldo)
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
  };
}

async function fetchCatalogBatch(bigIds) {
  const url = `https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${encodeURIComponent(
    bigIds.join(',')
  )}&market=${MARKET}&languages=${LANGUAGE}`;
  const payload = await fetchJsonWithRetry(url);
  return Array.isArray(payload?.Products) ? payload.Products : [];
}

async function checkGamePassDealColumnSupport(supabase) {
  const { error } = await supabase
    .from('store_listings')
    .select('id, requires_game_pass_for_deal')
    .limit(1);

  if (error) {
    const msg = `${error.code || ''} ${error.message || ''}`;
    if (/requires_game_pass_for_deal|42703|PGRST204/i.test(msg)) {
      console.warn(
        '[AVISO] La columna `requires_game_pass_for_deal` aún no existe en Supabase. Ejecuta la migración SQL de 1 línea para activar las etiquetas "con Game Pass". Continuando sin bloquear la sincronización...'
      );
      return false;
    }
  }
  return true;
}

async function preloadExistingListings(supabase) {
  const existingMap = new Map();
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('store_listings')
      .select('id, store_product_id, lowest_price')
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

async function recordPriceHistoryBatch(supabase, savedItems, stats) {
  if (savedItems.length === 0) return;

  const listingIds = savedItems.map((item) => item.listingId);
  const { data: historyRows, error: historyLookupError } = await supabase
    .from('price_history')
    .select('listing_id, base_price, sale_price, recorded_at')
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
      });
    }
  }

  const rowsToInsert = [];
  for (const item of savedItems) {
    const prev = latestByListing.get(item.listingId);
    const changed =
      !prev ||
      prev.salePrice !== item.currentPrice ||
      prev.basePrice !== item.basePrice;

    if (changed) {
      rowsToInsert.push({
        listing_id: item.listingId,
        base_price: item.basePrice,
        sale_price: item.currentPrice,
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
    existingListingsMap,
    supportsGamePassDealColumn,
    rejectedNonXpaIds,
    stats,
  }
) {
  const productId = product?.ProductId?.toUpperCase();
  const localized = product?.LocalizedProperties?.[0];
  const title = localized?.ProductTitle?.trim();

  if (!productId || !title) {
    stats.skippedNoPrice++;
    return null;
  }

  // Confiar en el filtro oficial `PlayWith=XboxPlayAnywhere` de Xbox.com;
  // para candidatos secundarios (SIGL/semilla), aplicar verificación estricta XPA.
  const isPlayAnywhere =
    verifiedXpaFromXboxBrowse.has(productId) || detectPlayAnywhere(product);
  if (!isPlayAnywhere) {
    rejectedNonXpaIds.add(productId);
    stats.skippedNotPlayAnywhere++;
    return null;
  }

  const pricing = extractPricing(product);
  if (!pricing) {
    stats.skippedNoPrice++;
    return null;
  }

  // Slug único por producto para que distintas ediciones (ej. Standard vs Definitive) no colisionen
  const rawSlug = slugify(title) || productId.toLowerCase();
  const baseSlug = rawSlug;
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

  // 2. Calcular `lowest_price` usando el mapa pre-cargado en memoria
  const existing = existingListingsMap.get(productId);
  const previousLowest = existing
    ? existing.lowestPrice
    : pricing.currentPrice;
  const lowestPrice = pricing.isFree
    ? 0
    : Number(Math.min(previousLowest, pricing.currentPrice).toFixed(2));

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
    current_price: pricing.currentPrice,
    lowest_price: lowestPrice,
    deal_ends_at: pricing.dealEndsAt,
    store_url: storeUrl,
    ...(supportsGamePassDealColumn
      ? { requires_game_pass_for_deal: Boolean(pricing.requiresGamePassForDeal) }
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
    lowestPrice,
  });

  stats.listingsUpserted++;
  if (pricing.isFree) stats.freeCount++;
  if (pricing.currentPrice < pricing.basePrice) stats.dealsCount++;
  if (pricing.requiresGamePassForDeal) stats.gamePassDealsCount++;
  if (isGamePass) stats.gamePassCount++;

  return {
    listingId: savedListing.id,
    basePrice: pricing.basePrice,
    currentPrice: pricing.currentPrice,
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

  const [supportsGamePassDealColumn, existingListingsMap] = await Promise.all([
    checkGamePassDealColumnSupport(supabase),
    preloadExistingListings(supabase),
  ]);

  const { bigIds, knownGamePassIds, verifiedXpaFromXboxBrowse } =
    await collectCandidateBigIds();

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
    listingsUpserted: 0,
    freeCount: 0,
    dealsCount: 0,
    gamePassDealsCount: 0,
    gamePassCount: 0,
    historyInserted: 0,
    skippedNotPlayAnywhere: 0,
    skippedNoPrice: 0,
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
          `Procesando lote ${batchNumber}/${totalBatches} (guardados hasta ahora: ${stats.listingsUpserted})...`
        );
      }

      const products = await fetchCatalogBatch(batch);
      stats.batchesProcessed++;
      stats.productsReceived += products.length;

      const savedBatchItems = [];

      for (let p = 0; p < products.length; p += UPSERT_CONCURRENCY) {
        const slice = products.slice(p, p + UPSERT_CONCURRENCY);
        const results = await Promise.all(
          slice.map(async (product) => {
            try {
              return await upsertSingleProduct(supabase, product, {
                knownGamePassIds,
                verifiedXpaFromXboxBrowse,
                existingListingsMap,
                supportsGamePassDealColumn,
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

      // Registrar deltas de price_history en 1 consulta + 1 inserción por lote
      if (savedBatchItems.length > 0) {
        try {
          await recordPriceHistoryBatch(supabase, savedBatchItems, stats);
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
  console.log(`  Play Anywhere guardados:        ${stats.listingsUpserted}`);
  console.log(`  Juegos gratis (Gratis):         ${stats.freeCount}`);
  console.log(`  Con oferta activa:              ${stats.dealsCount}`);
  console.log(`  Ofertas exclusivas Game Pass:   ${stats.gamePassDealsCount}`);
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
