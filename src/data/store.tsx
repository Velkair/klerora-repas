// Magasin de données de l'app : mémoire + IndexedDB + synchronisation du foyer.
// Chaque écriture est horodatée ; à la réception, la version la plus récente gagne.
import { useSyncExternalStore } from 'react';
import * as db from './db';
import type { StoredItem } from './db';
import { BASE_INGREDIENTS } from './ingredients';
import { BASE_RECIPES } from './recipes';
import {
  COLLECTIONS, DEFAULT_SETTINGS, type CollectionName, type Collections, type Expense, type HouseholdSettings, type Ingredient,
  type Person, type Photo, type PlanEntry, type PriceEntry, type Rating, type Recipe, type ScheduledNotif, type ShopCheck,
  type ShopManual, type StockItem, type Workout,
} from './types';
import * as sync from '../services/sync';
import type { RemoteItem } from '../services/sync';
import type { PlanContext } from '../services/planner';
import type { IngMap } from '../services/nutrition';

type Rec = { item: StoredItem };
const mem = new Map<string, Rec>(); // clé `${kind}/${id}`
let version = 0;
let ready = false;
const listeners = new Set<() => void>();

const keyOf = (kind: string, id: string) => `${kind}/${id}`;

function emit() {
  version++;
  snapshot = null;
  listeners.forEach((l) => l());
}

export function uid(prefix = '') {
  const r = crypto.getRandomValues(new Uint32Array(2));
  return `${prefix}${Date.now().toString(36)}${r[0].toString(36)}${r[1].toString(36)}`.slice(0, 24);
}

/** Horodatage strictement croissant (évite deux écritures au même milliseconde). */
let lastTs = 0;
function stamp(): string {
  const now = Math.max(Date.now(), lastTs + 1);
  lastTs = now;
  return new Date(now).toISOString();
}

export async function init() {
  const items = await db.allItems();
  for (const it of items) mem.set(it.key, { item: it });
  ready = true;
  void db.persist();
  emit();
  await sync.start(applyRemote, () => [...mem.values()].map((r) => r.item));
}

async function applyRemote(items: RemoteItem[]) {
  const changed: StoredItem[] = [];
  for (const r of items) {
    if (!COLLECTIONS.includes(r.kind)) continue;
    const key = keyOf(r.kind, r.id);
    const cur = mem.get(key)?.item;
    if (cur && cur.updated_at > r.updated_at) continue;
    if (cur && cur.updated_at === r.updated_at) continue;
    const it: StoredItem = { key, kind: r.kind, id: r.id, data: r.data, deleted: r.deleted, updated_at: r.updated_at };
    mem.set(key, { item: it });
    changed.push(it);
  }
  if (changed.length) {
    await db.putItems(changed);
    emit();
  }
}

type WithId = { id: string; updatedAt?: number };

export async function putMany<K extends CollectionName>(kind: K, values: Collections[K][]) {
  if (!values.length) return;
  const items: StoredItem[] = values.map((v) => {
    const ts = stamp();
    const data = { ...(v as WithId), updatedAt: Date.parse(ts) };
    const it: StoredItem = { key: keyOf(kind, (v as WithId).id), kind, id: (v as WithId).id, data, deleted: false, updated_at: ts };
    mem.set(it.key, { item: it });
    return it;
  });
  emit();
  await db.putItems(items);
  await sync.enqueue(items);
}

export function put<K extends CollectionName>(kind: K, value: Collections[K]) {
  return putMany(kind, [value]);
}

export async function removeMany(kind: CollectionName, ids: string[]) {
  if (!ids.length) return;
  const items: StoredItem[] = ids.map((id) => {
    const it: StoredItem = { key: keyOf(kind, id), kind, id, data: null, deleted: true, updated_at: stamp() };
    mem.set(it.key, { item: it });
    return it;
  });
  emit();
  await db.putItems(items);
  await sync.enqueue(items);
}

export function remove(kind: CollectionName, id: string) {
  return removeMany(kind, [id]);
}

export function updateSettings(patch: Partial<HouseholdSettings>) {
  return put('settings', { ...getData().settings, ...patch, id: 'foyer' });
}

/** Efface toutes les données de ce téléphone (le foyer en ligne n'est pas touché). */
export async function wipeLocal() {
  mem.clear();
  await db.clear('items');
  await sync.resetLocal();
  emit();
}

/** Sauvegarde complète en JSON. */
export function exportJSON(): string {
  const out: Record<string, unknown[]> = {};
  for (const { item } of mem.values()) {
    if (item.deleted) continue;
    (out[item.kind] ??= []).push(item.data);
  }
  return JSON.stringify({ app: 'klerora-repas', version: 1, exportedAt: new Date().toISOString(), data: out }, null, 1);
}

export async function importJSON(text: string) {
  const parsed = JSON.parse(text) as { app?: string; data?: Record<string, WithId[]> };
  if (parsed.app !== 'klerora-repas' || !parsed.data) throw new Error("Ce fichier n'est pas une sauvegarde Klerora - Repas.");
  for (const kind of COLLECTIONS) {
    const list = parsed.data[kind];
    if (Array.isArray(list) && list.length) await putMany(kind, list as never[]);
  }
}

// ---------- Lecture ----------

function list<K extends CollectionName>(kind: K): Collections[K][] {
  const out: Collections[K][] = [];
  const prefix = `${kind}/`;
  for (const [k, r] of mem) if (k.startsWith(prefix) && !r.item.deleted && r.item.data) out.push(r.item.data as Collections[K]);
  return out;
}

export interface Data {
  ready: boolean;
  version: number;
  settings: HouseholdSettings;
  persons: Person[];
  plan: Map<string, PlanEntry>;
  recipes: Recipe[];
  recipeMap: Map<string, Recipe>;
  ings: IngMap;
  ingredients: Ingredient[];
  ratings: Map<string, Rating>;
  stock: StockItem[];
  shopChecks: Map<string, ShopCheck>;
  shopManual: ShopManual[];
  prices: Map<string, PriceEntry>;
  expenses: Expense[];
  workouts: Workout[];
  photos: Map<string, Photo>;
  notifs: ScheduledNotif[];
  ctx: PlanContext;
}

let snapshot: Data | null = null;

export function getData(): Data {
  if (snapshot) return snapshot;
  const saved = list('settings').find((s) => s.id === 'foyer');
  const settings: HouseholdSettings = { ...DEFAULT_SETTINGS, ...(saved ?? {}), notifs: { ...DEFAULT_SETTINGS.notifs, ...(saved?.notifs ?? {}) } };
  const customIngs = list('ingredients');
  const ingredients = [...BASE_INGREDIENTS.filter((b) => !customIngs.some((c) => c.id === b.id)), ...customIngs];
  const ings: IngMap = new Map(ingredients.map((i) => [i.id, i]));
  const custom = list('recipes');
  const recipes = [...BASE_RECIPES.filter((b) => !custom.some((c) => c.id === b.id)), ...custom].filter((r) => !r.hidden);
  const recipeMap = new Map(recipes.map((r) => [r.id, r]));
  const plan = new Map(list('plan').map((p) => [p.id, p]));
  const ratings = new Map(list('ratings').map((r) => [r.id, r]));
  const prices = new Map(list('prices').map((p) => [p.id, p]));
  const workouts = list('workouts').sort((a, b) => a.date.localeCompare(b.date));
  const data: Data = {
    ready, version, settings,
    persons: list('persons').sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    plan, recipes, recipeMap, ings, ingredients, ratings,
    stock: list('stock').sort((a, b) => (a.limit ?? '9999').localeCompare(b.limit ?? '9999')),
    shopChecks: new Map(list('shopChecks').map((c) => [c.id, c])),
    shopManual: list('shopManual'),
    prices,
    expenses: list('expenses').sort((a, b) => b.date.localeCompare(a.date)),
    workouts,
    photos: new Map(list('photos').map((p) => [p.id, p])),
    notifs: list('notifs').sort((a, b) => a.at.localeCompare(b.at)),
    ctx: { recipes, ings, settings, ratings, plan, workouts, prices },
  };
  snapshot = data;
  return data;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useData(): Data {
  return useSyncExternalStore(subscribe, getData);
}
