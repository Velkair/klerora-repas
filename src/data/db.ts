// Base locale (IndexedDB) : tout fonctionne hors connexion, la synchro suit quand le réseau revient.
import { openDB, type IDBPDatabase } from 'idb';
import type { CollectionName } from './types';

export interface StoredItem {
  key: string; // `${kind}/${id}`
  kind: CollectionName;
  id: string;
  data: unknown;
  deleted: boolean;
  updated_at: string;
}

const DB_NAME = 'klerora-repas';
const DB_VERSION = 1;
let dbp: Promise<IDBPDatabase> | null = null;

function db() {
  if (!dbp) {
    dbp = openDB(DB_NAME, DB_VERSION, {
      upgrade(d) {
        if (!d.objectStoreNames.contains('items')) d.createObjectStore('items', { keyPath: 'key' });
        if (!d.objectStoreNames.contains('outbox')) d.createObjectStore('outbox', { keyPath: 'key' });
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'id' });
      },
    });
  }
  return dbp;
}

export async function allItems(): Promise<StoredItem[]> {
  return (await db()).getAll('items') as Promise<StoredItem[]>;
}

export async function putItems(items: StoredItem[]) {
  if (!items.length) return;
  const d = await db();
  const tx = d.transaction('items', 'readwrite');
  await Promise.all([...items.map((i) => tx.store.put(i)), tx.done]);
}

export async function getAll<T>(store: 'outbox' | 'meta'): Promise<T[]> {
  return (await db()).getAll(store) as Promise<T[]>;
}

export async function get<T>(store: 'meta', id: string): Promise<T | undefined> {
  return (await db()).get(store, id) as Promise<T | undefined>;
}

export async function putRaw(store: 'outbox' | 'meta', values: unknown[]) {
  if (!values.length) return;
  const d = await db();
  const tx = d.transaction(store, 'readwrite');
  await Promise.all([...values.map((v) => tx.store.put(v)), tx.done]);
}

export async function removeKeys(store: 'outbox' | 'items', keys: string[]) {
  if (!keys.length) return;
  const d = await db();
  const tx = d.transaction(store, 'readwrite');
  await Promise.all([...keys.map((k) => tx.store.delete(k)), tx.done]);
}

export async function clear(store: 'outbox' | 'items' | 'meta') {
  await (await db()).clear(store);
}

/** Demande au navigateur de ne pas effacer les données locales (iOS peut sinon les purger). */
export async function persist() {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist();
  } catch {
    /* sans effet si non pris en charge */
  }
}
