/** Atlas's map store as Connect writes it: each write one undo step of Atlas's history. */
export interface StoreView {
  readonly atlasStore: {
    getState(): unknown;
    /** Atlas's history: `transaction(fn)` makes every write of `fn` one undo step. */
    temporal?: { getState(): unknown };
  };
}

export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export function transact<T>(view: StoreView, run: () => T): T {
  const history = view.atlasStore.temporal?.getState();
  return isObject(history) && typeof history.transaction === 'function' ? (history.transaction as (fn: () => T) => T).call(history, run) : run();
}
