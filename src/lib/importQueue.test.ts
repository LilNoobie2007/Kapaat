/**
 * Unit tests for the import-queue state machine. Depends on Vitest and the queue module.
 */
import { describe, expect, it } from 'vitest';
import { EMPTY_QUEUE, importReducer, nextToProcess, type ImportState } from './importQueue';
import type { StudioResult } from '../workers/mlProtocol';

const result = (over: Partial<StudioResult> = {}): StudioResult => ({
  cutout: new Blob(['c']),
  thumb: new Blob(['t']),
  width: 100,
  height: 200,
  dominantHex: '#1f3a32',
  accentHex: '#b85d3b',
  palette: [],
  categories: [
    { id: 'kurta', score: 0.8 },
    { id: 'kurti', score: 0.1 },
  ],
  fabrics: [{ id: 'cotton', score: 0.5 }],
  taggerAvailable: true,
  ...over,
});

const added = (): ImportState =>
  importReducer(EMPTY_QUEUE, { type: 'add', entries: [{ id: 'a', fileName: 'a.jpg' }, { id: 'b', fileName: 'b.jpg' }] });

describe('import queue', () => {
  it('queues photographs and processes them one at a time', () => {
    let state = added();
    expect(nextToProcess(state)?.id).toBe('a');
    state = importReducer(state, { type: 'start', id: 'a' });
    expect(nextToProcess(state)).toBeUndefined();
    state = importReducer(state, { type: 'done', id: 'a', result: result(), previewUrl: 'blob:x' });
    expect(nextToProcess(state)?.id).toBe('b');
  });

  it('pre-selects the best guesses so one tap confirms', () => {
    const state = importReducer(added(), { type: 'done', id: 'a', result: result(), previewUrl: 'blob:x' });
    const item = state.items[0];
    expect(item?.status).toBe('review');
    expect(item?.category).toBe('kurta');
    expect(item?.fabric).toBe('cotton');
    expect(item?.dominantHex).toBe('#1f3a32');
  });

  it('does not pre-select an unsure fabric or a missing tagger', () => {
    const state = importReducer(added(), {
      type: 'done',
      id: 'a',
      result: result({ fabrics: [{ id: 'silk', score: 0.2 }], categories: [], taggerAvailable: false }),
      previewUrl: 'blob:x',
    });
    expect(state.items[0]?.fabric).toBeNull();
    expect(state.items[0]?.category).toBeNull();
  });

  it('lets the member change category, fabric and swap the colours', () => {
    let state = importReducer(added(), { type: 'done', id: 'a', result: result(), previewUrl: 'blob:x' });
    state = importReducer(state, { type: 'setCategory', id: 'a', category: 'kurti' });
    state = importReducer(state, { type: 'setFabric', id: 'a', fabric: null });
    state = importReducer(state, { type: 'swapColors', id: 'a' });
    expect(state.items[0]).toMatchObject({ category: 'kurti', fabric: null, dominantHex: '#b85d3b', accentHex: '#1f3a32' });
  });

  it('does not swap when there is no accent', () => {
    let state = importReducer(added(), { type: 'done', id: 'a', result: result({ accentHex: null }), previewUrl: 'blob:x' });
    state = importReducer(state, { type: 'swapColors', id: 'a' });
    expect(state.items[0]?.dominantHex).toBe('#1f3a32');
  });

  it('keeps a failed save in review, and retry re-queues a failed photo', () => {
    let state = importReducer(added(), { type: 'done', id: 'a', result: result(), previewUrl: 'blob:x' });
    state = importReducer(state, { type: 'saving', id: 'a' });
    state = importReducer(state, { type: 'saveFailed', id: 'a', message: 'oops' });
    expect(state.items[0]).toMatchObject({ status: 'review', error: 'oops' });
    state = importReducer(state, { type: 'fail', id: 'b', message: 'no garment' });
    state = importReducer(state, { type: 'retry', id: 'b' });
    expect(state.items[1]).toMatchObject({ status: 'queued', error: undefined });
  });

  it('removes items without touching the others and never mutates', () => {
    const before = added();
    const snapshot = JSON.stringify(before);
    const after = importReducer(before, { type: 'remove', id: 'a' });
    expect(JSON.stringify(before)).toBe(snapshot);
    expect(after.items.map((i) => i.id)).toEqual(['b']);
  });
});
