import { useMemo, useSyncExternalStore } from 'react';
import * as store from '/js/store.js';

/** A value read from the shared store, recomputed whenever the items change (and when deps change). */
export function useStore<T>(select: (s: typeof store) => T, deps: readonly unknown[] = []): T {
  const rev = useSyncExternalStore(store.watch, store.version);
  return useMemo(() => select(store), [rev, ...deps]);
}

export { store };
