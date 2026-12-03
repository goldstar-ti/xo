import { useSyncExternalStore } from 'react';

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};

/** Subscribes to location.hash changes. */
export function useHash(): string {
  return useSyncExternalStore(subscribe, () => location.hash);
}

/** Parses a hash string into { name, params }; empty hash yields home. */
export function route(hash = location.hash): { name: string; params: string[] } {
  const parts = hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
  return { name: parts[0] || 'home', params: parts.slice(1) };
}
