/**
 * Main-thread handle on the ML Web Worker: starts it lazily, preloads models quietly,
 * and turns each photograph into a promise. Depends on the worker protocol types and
 * the worker module itself (bundled by Vite).
 */
import type { StudioBackend, StudioEvent, StudioModel, StudioRequest, StudioResult, StudioStage } from '../workers/mlProtocol';

/** Readiness of the studio, for the quiet "Preparing your personal studio…" line. */
export type StudioState =
  | { phase: 'idle' | 'warming' | 'failed' }
  | { phase: 'ready'; backend: StudioBackend; model: StudioModel };

interface Pending {
  resolve: (result: StudioResult) => void;
  reject: (error: Error) => void;
  onStage: (stage: StudioStage) => void;
}

/**
 * Owner of the worker and its in-flight requests.
 *
 * @remarks Use {@link getStudio} rather than constructing this directly; one worker
 * serves the whole app so models are loaded only once.
 */
export class StudioClient {
  private worker: Worker | null = null;
  private readonly pending = new Map<string, Pending>();
  private readonly listeners = new Set<(state: StudioState) => void>();
  private current: StudioState = { phase: 'idle' };

  /**
   * Current readiness.
   *
   * @returns The latest state.
   */
  get state(): StudioState {
    return this.current;
  }

  /**
   * Subscribes to readiness changes.
   *
   * @param listener - Called with each new state.
   * @returns A function that removes the subscription.
   */
  subscribe(listener: (state: StudioState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Starts loading the models in the background. Safe to call repeatedly.
   *
   * @returns Nothing; progress is reported through {@link subscribe}.
   */
  warm(): void {
    if (this.current.phase === 'warming' || this.current.phase === 'ready') return;
    this.setState({ phase: 'warming' });
    this.send({ type: 'warm' });
  }

  /**
   * Processes one photograph.
   *
   * @param id - Caller-chosen unique id.
   * @param file - The photograph.
   * @param onStage - Called as the worker moves through its steps.
   * @returns The studio result, or a rejection carrying an internal `KAPAAT_*` code.
   */
  process(id: string, file: Blob, onStage: (stage: StudioStage) => void): Promise<StudioResult> {
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onStage });
      this.send({ type: 'process', id, file });
    });
  }

  /** Updates and broadcasts the state. */
  private setState(next: StudioState): void {
    this.current = next;
    this.listeners.forEach((listener) => listener(next));
  }

  /** Creates the worker on first use. */
  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('../workers/mlStudio.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<StudioEvent>) => this.handle(event.data);
    worker.onerror = () => this.crash();
    this.worker = worker;
    return worker;
  }

  /** Posts a request to the worker. */
  private send(request: StudioRequest): void {
    this.ensureWorker().postMessage(request);
  }

  /** Routes one worker event. */
  private handle(event: StudioEvent): void {
    switch (event.type) {
      case 'ready':
        this.setState({ phase: 'ready', backend: event.backend, model: event.model });
        break;
      case 'warm-failed':
        this.setState({ phase: 'failed' });
        break;
      case 'stage':
        this.pending.get(event.id)?.onStage(event.stage);
        break;
      case 'result':
        this.pending.get(event.id)?.resolve(event.result);
        this.pending.delete(event.id);
        break;
      case 'error':
        this.pending.get(event.id)?.reject(new Error(event.message));
        this.pending.delete(event.id);
        break;
    }
  }

  /** Recovers from a worker crash (for example the phone killed it for memory). */
  private crash(): void {
    this.worker?.terminate();
    this.worker = null;
    this.pending.forEach((entry) => entry.reject(new Error('KAPAAT_NO_MODEL')));
    this.pending.clear();
    this.setState({ phase: 'failed' });
  }
}

let instance: StudioClient | undefined;

/**
 * The app-wide studio.
 *
 * @returns The single shared {@link StudioClient}, created on first call.
 */
export function getStudio(): StudioClient {
  instance ??= new StudioClient();
  return instance;
}
