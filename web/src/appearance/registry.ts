import type { ReactNode } from 'react';

export type GroupId = 'theme' | 'text' | 'layout' | 'effects' | 'modules' | 'screens' | 'share';

export const GROUPS: GroupId[] = ['theme', 'text', 'layout', 'effects', 'modules', 'screens', 'share'];

export interface LookItem {
  id: string;
  group: GroupId;
  acc: string | null;
  sub?: string;
  label: string;
  search: string;
  adv?: boolean;
  changed?: boolean;
  node: ReactNode;
}

export interface AccDef {
  key: string;
  group: GroupId;
  title: string;
  reset?: () => void;
}

/** Deep JSON equality helper for default-comparison checks. */
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Persist a small key-value pair in the shared xo-kv IndexedDB store (used by the service worker for clock24). */
export function kvSet(key: string, value: unknown): Promise<void> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open('xo-kv', 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('kv'); };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(value, key);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); resolve(); };
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
