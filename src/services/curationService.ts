import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { sanitizeProductId } from './listsService';
import {
  CURATION_NOTE_MAX,
  CURATION_PRESETS,
  CURATION_TITLE_MAX,
  deriveCurationStatus,
  type CatalogCuration,
  type CurationFlags,
  type CurationPresetId,
  type CurationSaveInput,
  type CurationStatus,
} from '../types/curation';
import type { GameDeal } from '../types/deals';

const COLLECTION_NAME = 'catalogCurations';

function requireDb(): Firestore {
  if (!db) {
    throw new Error('Firebase Firestore no está configurado en este entorno.');
  }
  return db;
}

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function sanitizeText(raw: string, maxLen: number): string {
  return raw.trim().slice(0, maxLen);
}

function parseStatus(raw: unknown, fallbackFlags: CurationFlags): CurationStatus {
  if (raw === 'verified' || raw === 'partial' || raw === 'excluded') {
    return raw;
  }
  return deriveCurationStatus(fallbackFlags);
}

export function subscribeCatalogCurations(
  onData: (curations: CatalogCuration[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const firestore = requireDb();
  const colRef = collection(firestore, COLLECTION_NAME);

  return onSnapshot(
    colRef,
    (snapshot) => {
      const items: CatalogCuration[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const crossBuy = Boolean(d.crossBuy);
        const crossSave = Boolean(d.crossSave);
        const sharedAchievements = Boolean(d.sharedAchievements);
        const status = parseStatus(d.status, {
          crossBuy,
          crossSave,
          sharedAchievements,
        });
        return {
          productId:
            typeof d.productId === 'string' && d.productId.trim()
              ? d.productId
              : docSnap.id,
          titleSnapshot:
            typeof d.titleSnapshot === 'string' ? d.titleSnapshot : '',
          status,
          crossBuy,
          crossSave,
          sharedAchievements,
          note: typeof d.note === 'string' ? d.note : '',
          updatedByUid:
            typeof d.updatedByUid === 'string' ? d.updatedByUid : '',
          createdAtMs: toMillis(d.createdAt),
          updatedAtMs: toMillis(d.updatedAt),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveCatalogCuration(
  adminUid: string,
  input: CurationSaveInput,
  hasExistingDoc: boolean
): Promise<CatalogCuration> {
  const firestore = requireDb();
  const productId = sanitizeProductId(input.productId);
  const titleSnapshot =
    sanitizeText(input.titleSnapshot, CURATION_TITLE_MAX) || 'Juego Xbox';
  const note = sanitizeText(input.note, CURATION_NOTE_MAX);
  const crossBuy = Boolean(input.crossBuy);
  const crossSave = Boolean(input.crossSave);
  // Si se descarta (ni crossBuy ni crossSave), sharedAchievements pasa a false por claridad
  const sharedAchievements =
    !crossBuy && !crossSave ? false : Boolean(input.sharedAchievements);
  const status = deriveCurationStatus({
    crossBuy,
    crossSave,
    sharedAchievements,
  });

  const docPath = `${COLLECTION_NAME}/${productId}`;
  const docRef = doc(firestore, COLLECTION_NAME, productId);
  const now = serverTimestamp();

  if (hasExistingDoc) {
    try {
      await updateDoc(docRef, {
        titleSnapshot,
        status,
        crossBuy,
        crossSave,
        sharedAchievements,
        note,
        updatedByUid: adminUid,
        updatedAt: now,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(docRef, {
        productId,
        titleSnapshot,
        status,
        crossBuy,
        crossSave,
        sharedAchievements,
        note,
        updatedByUid: adminUid,
        createdAt: now,
        updatedAt: now,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }

  const nowMs = Date.now();
  return {
    productId,
    titleSnapshot,
    status,
    crossBuy,
    crossSave,
    sharedAchievements,
    note,
    updatedByUid: adminUid,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
}

export async function deleteCatalogCuration(productIdRaw: string): Promise<void> {
  const firestore = requireDb();
  const productId = sanitizeProductId(productIdRaw);
  const docPath = `${COLLECTION_NAME}/${productId}`;
  const docRef = doc(firestore, COLLECTION_NAME, productId);

  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export type BulkActionMode = CurationPresetId | 'reset_unverified';

export interface BulkCurationOperation {
  productId: string;
  titleSnapshot: string;
  action: BulkActionMode;
  note: string;
}

export async function batchApplyCatalogCurations(
  adminUid: string,
  operations: BulkCurationOperation[],
  existingProductIds: Set<string>,
  onProgress?: (processed: number, total: number) => void
): Promise<number> {
  if (operations.length === 0) return 0;

  const firestore = requireDb();
  const CHUNK_SIZE = 350;
  let processed = 0;

  // Deduplicar por productId conservando la última operación
  const deduped = new Map<string, BulkCurationOperation>();
  for (const op of operations) {
    const pid = sanitizeProductId(op.productId);
    deduped.set(pid, { ...op, productId: pid });
  }
  const uniqueOps = Array.from(deduped.values());

  try {
    for (let i = 0; i < uniqueOps.length; i += CHUNK_SIZE) {
      const chunk = uniqueOps.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(firestore);
      const now = serverTimestamp();

      for (const op of chunk) {
        const docRef = doc(firestore, COLLECTION_NAME, op.productId);
        const exists = existingProductIds.has(op.productId);

        if (op.action === 'reset_unverified') {
          if (exists) {
            batch.delete(docRef);
          }
          continue;
        }

        const preset = CURATION_PRESETS[op.action];
        const titleSnapshot =
          sanitizeText(op.titleSnapshot, CURATION_TITLE_MAX) || 'Juego Xbox';
        const note = sanitizeText(op.note, CURATION_NOTE_MAX);

        if (exists) {
          batch.update(docRef, {
            titleSnapshot,
            status: preset.status,
            crossBuy: preset.flags.crossBuy,
            crossSave: preset.flags.crossSave,
            sharedAchievements: preset.flags.sharedAchievements,
            note,
            updatedByUid: adminUid,
            updatedAt: now,
          });
        } else {
          batch.set(docRef, {
            productId: op.productId,
            titleSnapshot,
            status: preset.status,
            crossBuy: preset.flags.crossBuy,
            crossSave: preset.flags.crossSave,
            sharedAchievements: preset.flags.sharedAchievements,
            note,
            updatedByUid: adminUid,
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      await batch.commit();
      processed += chunk.length;
      onProgress?.(processed, uniqueOps.length);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, COLLECTION_NAME);
  }

  return uniqueOps.length;
}

// ---------------------------------------------------------------------------
// Utilidades de emparejamiento para carga masiva y exportación de respaldos
// ---------------------------------------------------------------------------

export function normalizeMatchKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseActionToken(rawToken: string): BulkActionMode | null {
  const token = normalizeMatchKey(rawToken);
  if (!token) return null;

  if (
    token === 'excluded' ||
    token === 'descartado' ||
    token === 'descartar' ||
    token === 'falso' ||
    token === 'false' ||
    token === 'none' ||
    token === 'ninguno' ||
    token === 'no'
  ) {
    return 'excluded';
  }

  if (
    token === 'verified' ||
    token === 'verificado' ||
    token === 'full' ||
    token === 'completo' ||
    token === 'si' ||
    token === 'yes' ||
    token === 'true'
  ) {
    return 'verified';
  }

  if (
    token === 'only cross buy' ||
    token === 'solo cross buy' ||
    token === 'only crossbuy' ||
    token === 'solo crossbuy' ||
    token === 'cross buy' ||
    token === 'crossbuy' ||
    token === 'only_cross_buy'
  ) {
    return 'only_cross_buy';
  }

  if (
    token === 'only cross save' ||
    token === 'solo cross save' ||
    token === 'only crosssave' ||
    token === 'solo crosssave' ||
    token === 'cross save' ||
    token === 'crosssave' ||
    token === 'only_cross_save'
  ) {
    return 'only_cross_save';
  }

  if (
    token === 'no shared achievements' ||
    token === 'sin logros' ||
    token === 'sin logros compartidos' ||
    token === 'no achievements' ||
    token === 'no_shared_achievements'
  ) {
    return 'no_shared_achievements';
  }

  if (
    token === 'unverified' ||
    token === 'sin comprobar' ||
    token === 'reset' ||
    token === 'restablecer'
  ) {
    return 'reset_unverified';
  }

  return null;
}

function splitStructuredLine(line: string): string[] {
  // Soporta separador por tabulador, punto y coma o coma respetando comillas
  const delimiter = line.includes('\t')
    ? '\t'
    : line.includes(';')
      ? ';'
      : ',';
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  result.push(current.trim());
  return result;
}

export interface BulkPreviewMatch {
  lineNumber: number;
  rawInput: string;
  deal: GameDeal;
  matchKind: 'exact_id' | 'exact_title' | 'partial_title';
  action: BulkActionMode;
  note: string;
}

export interface BulkPreviewAmbiguous {
  lineNumber: number;
  rawInput: string;
  candidates: GameDeal[];
  action: BulkActionMode;
  note: string;
}

export interface BulkPreviewUnmatched {
  lineNumber: number;
  rawInput: string;
}

export interface BulkParseResult {
  matched: BulkPreviewMatch[];
  ambiguous: BulkPreviewAmbiguous[];
  unmatched: BulkPreviewUnmatched[];
}

export function parseBulkCurationInput(
  rawText: string,
  defaultAction: BulkActionMode,
  defaultNote: string,
  allDeals: GameDeal[]
): BulkParseResult {
  const byId = new Map<string, GameDeal>();
  const byNormalizedTitle = new Map<string, GameDeal[]>();
  const indexedDeals: Array<{ deal: GameDeal; normTitle: string }> = [];

  for (const deal of allDeals) {
    const pid = sanitizeProductId(deal.storeProductId).toLowerCase();
    byId.set(pid, deal);
    const normTitle = normalizeMatchKey(deal.title);
    indexedDeals.push({ deal, normTitle });
    const existingList = byNormalizedTitle.get(normTitle);
    if (existingList) {
      existingList.push(deal);
    } else {
      byNormalizedTitle.set(normTitle, [deal]);
    }
  }

  const matched: BulkPreviewMatch[] = [];
  const ambiguous: BulkPreviewAmbiguous[] = [];
  const unmatched: BulkPreviewUnmatched[] = [];

  const lines = rawText.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine || rawLine.startsWith('#')) continue;

    // Saltar posible encabezado CSV
    const lowerHeader = rawLine.toLowerCase();
    if (
      i === 0 &&
      (lowerHeader.startsWith('productid,') ||
        lowerHeader.startsWith('product_id,') ||
        lowerHeader.startsWith('titulo,') ||
        lowerHeader.startsWith('title,'))
    ) {
      continue;
    }

    const columns = splitStructuredLine(rawLine);
    let queryTerm = columns[0]?.trim() ?? '';
    let lineAction: BulkActionMode = defaultAction;
    let lineNote = defaultNote.trim();

    if (columns.length >= 2) {
      const parsedAction = parseActionToken(columns[1]);
      if (parsedAction) {
        lineAction = parsedAction;
        if (columns.length >= 3 && columns.slice(2).join(', ').trim()) {
          lineNote = columns.slice(2).join(', ').trim();
        }
      } else {
        // Si la segunda columna NO es un estado válido, quizá el título tenía una coma
        const fullNorm = normalizeMatchKey(rawLine);
        if (byNormalizedTitle.has(fullNorm)) {
          queryTerm = rawLine;
        } else if (columns[1].trim()) {
          lineNote = columns.slice(1).join(', ').trim();
        }
      }
    }

    if (!queryTerm) continue;

    // 1. Coincidencia exacta por storeProductId
    const idCandidate = byId.get(queryTerm.toLowerCase());
    if (idCandidate) {
      matched.push({
        lineNumber: i + 1,
        rawInput: rawLine,
        deal: idCandidate,
        matchKind: 'exact_id',
        action: lineAction,
        note: lineNote,
      });
      continue;
    }

    // 2. Coincidencia exacta por título normalizado
    const normQuery = normalizeMatchKey(queryTerm);
    if (!normQuery) {
      unmatched.push({ lineNumber: i + 1, rawInput: rawLine });
      continue;
    }

    const exactTitles = byNormalizedTitle.get(normQuery);
    if (exactTitles && exactTitles.length === 1) {
      matched.push({
        lineNumber: i + 1,
        rawInput: rawLine,
        deal: exactTitles[0],
        matchKind: 'exact_title',
        action: lineAction,
        note: lineNote,
      });
      continue;
    }
    if (exactTitles && exactTitles.length > 1) {
      ambiguous.push({
        lineNumber: i + 1,
        rawInput: rawLine,
        candidates: exactTitles.slice(0, 8),
        action: lineAction,
        note: lineNote,
      });
      continue;
    }

    // 3. Coincidencia parcial por subcadena cuando el término tiene al menos 4 caracteres
    if (normQuery.length >= 4) {
      const partialMatches = indexedDeals
        .filter(
          (entry) =>
            entry.normTitle.includes(normQuery) ||
            (entry.normTitle.length >= 5 && normQuery.includes(entry.normTitle))
        )
        .map((entry) => entry.deal);

      if (partialMatches.length === 1) {
        matched.push({
          lineNumber: i + 1,
          rawInput: rawLine,
          deal: partialMatches[0],
          matchKind: 'partial_title',
          action: lineAction,
          note: lineNote,
        });
        continue;
      }

      if (partialMatches.length > 1 && partialMatches.length <= 10) {
        ambiguous.push({
          lineNumber: i + 1,
          rawInput: rawLine,
          candidates: partialMatches,
          action: lineAction,
          note: lineNote,
        });
        continue;
      }
    }

    unmatched.push({ lineNumber: i + 1, rawInput: rawLine });
  }

  return { matched, ambiguous, unmatched };
}

function escapeCsvField(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildCurationsCsv(curations: CatalogCuration[]): string {
  const header =
    'productId,title,status,crossBuy,crossSave,sharedAchievements,note,updatedAt';
  const rows = curations.map((c) =>
    [
      escapeCsvField(c.productId),
      escapeCsvField(c.titleSnapshot),
      escapeCsvField(c.status),
      String(c.crossBuy),
      String(c.crossSave),
      String(c.sharedAchievements),
      escapeCsvField(c.note),
      new Date(c.updatedAtMs).toISOString(),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
