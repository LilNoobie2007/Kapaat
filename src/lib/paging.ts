/**
 * Helpers for reading complete tables from Supabase, which returns at most 1,000 rows per
 * request, and for limiting how many downloads run at once. No dependencies.
 */

/** One page of rows or an error, as Supabase returns it. */
export interface PageResult<T> {
  /** Rows, or null on failure. */
  data: T[] | null;
  /** Error, or null on success. */
  error: { message: string } | null;
}

/**
 * Reads every page of a query.
 *
 * @param fetchPage - Fetches rows `from` to `to` inclusive (Supabase `.range` semantics).
 * @param pageSize - Rows per request (default 1,000, Supabase's maximum).
 * @returns All rows in order.
 * @throws Error carrying the database message when any page fails.
 * @remarks Stops at the first page shorter than `pageSize`. The query must have a stable
 * order, or rows can repeat or go missing between pages.
 */
export async function pageAll<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize = 1000,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error || !data) throw new Error(error?.message ?? 'No data returned');
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

/**
 * Creates a limiter that runs at most `max` tasks at the same time.
 *
 * @param max - Maximum simultaneous tasks.
 * @returns A function that queues a task and resolves with its result.
 * @remarks Keeps a closet of hundreds of thumbnails from opening hundreds of connections
 * at once on a phone.
 */
export function createLimiter(max: number): <T>(task: () => Promise<T>) => Promise<T> {
  let running = 0;
  const waiting: Array<() => void> = [];
  const release = (): void => {
    running--;
    waiting.shift()?.();
  };
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (running >= max) await new Promise<void>((resolve) => waiting.push(resolve));
    running++;
    try {
      return await task();
    } finally {
      release();
    }
  };
}
