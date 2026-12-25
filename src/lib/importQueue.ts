/**
 * State machine for the Studio import queue: photographs move from queued through
 * processing and review to saved. Pure reducer, no dependencies beyond types, so the
 * whole flow is unit-tested without a browser.
 */
import type { Fabric, GarmentCategory } from '../types/taxonomy';
import type { StudioResult, StudioStage } from '../workers/mlProtocol';

/** Lifecycle of one photograph. */
export type ImportStatus = 'queued' | 'processing' | 'review' | 'saving' | 'saved' | 'failed';

/**
 * One photograph in the queue.
 *
 * @remarks `category`, `fabric` and the two hexes are the member's *current choices*,
 * pre-filled from the models' best guesses so confirming is a single tap.
 */
export interface ImportItem {
  /** Local id, unique within this session. */
  id: string;
  /** Original file name, shown while queued. */
  fileName: string;
  /** Where the item is in its lifecycle. */
  status: ImportStatus;
  /** Current processing step, while `processing`. */
  stage?: StudioStage;
  /** Worker output, once available. */
  result?: StudioResult;
  /** Object URL for previewing the cutout. */
  previewUrl?: string;
  /** Chosen category, or null if the member has not picked one. */
  category: GarmentCategory | null;
  /** Chosen fabric, or null for "not sure". */
  fabric: Fabric | null;
  /** Chosen main colour. */
  dominantHex: string | null;
  /** Chosen accent colour, or null. */
  accentHex: string | null;
  /** Friendly failure text. */
  error?: string;
}

/** The whole queue. */
export interface ImportState {
  /** Items in the order they were added. */
  items: ImportItem[];
}

/** Everything that can happen to the queue. */
export type ImportAction =
  | { type: 'add'; entries: { id: string; fileName: string }[] }
  | { type: 'start'; id: string }
  | { type: 'stage'; id: string; stage: StudioStage }
  | { type: 'done'; id: string; result: StudioResult; previewUrl: string }
  | { type: 'fail'; id: string; message: string }
  | { type: 'setCategory'; id: string; category: GarmentCategory }
  | { type: 'setFabric'; id: string; fabric: Fabric | null }
  | { type: 'swapColors'; id: string }
  | { type: 'saving'; id: string }
  | { type: 'saved'; id: string }
  | { type: 'saveFailed'; id: string; message: string }
  | { type: 'retry'; id: string }
  | { type: 'remove'; id: string };

/** An empty queue. */
export const EMPTY_QUEUE: ImportState = { items: [] };

/** Minimum model confidence before a fabric guess is pre-selected. */
const FABRIC_CONFIDENCE = 0.35;

/** Applies a patch to one item. */
function patch(state: ImportState, id: string, change: (item: ImportItem) => ImportItem): ImportState {
  return { items: state.items.map((item) => (item.id === id ? change(item) : item)) };
}

/**
 * Reducer for the import queue.
 *
 * @param state - Current queue.
 * @param action - What happened.
 * @returns The next queue; the input is never mutated.
 * @remarks When a result arrives, the top category guess is pre-selected so one tap on
 * "Add to closet" confirms it; the fabric guess is pre-selected only when the model is
 * at least 35% confident, because a wrong fabric silently skews the Humidity rules.
 * `retry` sends a failed item back to the queue; `remove` drops it entirely.
 */
export function importReducer(state: ImportState, action: ImportAction): ImportState {
  switch (action.type) {
    case 'add':
      return {
        items: [
          ...state.items,
          ...action.entries.map(
            (entry): ImportItem => ({
              id: entry.id,
              fileName: entry.fileName,
              status: 'queued',
              category: null,
              fabric: null,
              dominantHex: null,
              accentHex: null,
            }),
          ),
        ],
      };
    case 'start':
      return patch(state, action.id, (item) => ({ ...item, status: 'processing', stage: 'decoding' }));
    case 'stage':
      return patch(state, action.id, (item) => ({ ...item, stage: action.stage }));
    case 'done':
      return patch(state, action.id, (item) => {
        const { result } = action;
        const topFabric = result.fabrics[0];
        return {
          ...item,
          status: 'review',
          result,
          previewUrl: action.previewUrl,
          category: result.categories[0]?.id ?? null,
          fabric: topFabric && topFabric.score >= FABRIC_CONFIDENCE ? topFabric.id : null,
          dominantHex: result.dominantHex,
          accentHex: result.accentHex,
        };
      });
    case 'fail':
      return patch(state, action.id, (item) => ({ ...item, status: 'failed', error: action.message }));
    case 'setCategory':
      return patch(state, action.id, (item) => ({ ...item, category: action.category }));
    case 'setFabric':
      return patch(state, action.id, (item) => ({ ...item, fabric: action.fabric }));
    case 'swapColors':
      return patch(state, action.id, (item) =>
        item.accentHex ? { ...item, dominantHex: item.accentHex, accentHex: item.dominantHex } : item,
      );
    case 'saving':
      return patch(state, action.id, (item) => ({ ...item, status: 'saving', error: undefined }));
    case 'saved':
      return patch(state, action.id, (item) => ({ ...item, status: 'saved' }));
    case 'saveFailed':
      return patch(state, action.id, (item) => ({ ...item, status: 'review', error: action.message }));
    case 'retry':
      return patch(state, action.id, (item) => ({ ...item, status: 'queued', stage: undefined, error: undefined }));
    case 'remove':
      return { items: state.items.filter((item) => item.id !== action.id) };
  }
}

/**
 * Picks the next photograph to process.
 *
 * @param state - Current queue.
 * @returns The first queued item, or `undefined` while one is already processing or
 * nothing is waiting.
 * @remarks Processing is strictly one at a time so a phone never holds several
 * 1024-pixel model passes in memory at once.
 */
export function nextToProcess(state: ImportState): ImportItem | undefined {
  if (state.items.some((item) => item.status === 'processing')) return undefined;
  return state.items.find((item) => item.status === 'queued');
}
