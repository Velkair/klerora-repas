// Synchronisation du foyer : les modifications partent vers le serveur et arrivent
// en direct sur le téléphone de l'autre personne.
// Principe : base locale d'abord (hors connexion), file d'attente d'envoi,
// curseur de réception, temps réel, et « la modification la plus récente gagne ».
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config';
import * as db from '../data/db';
import type { StoredItem } from '../data/db';
import type { CollectionName } from '../data/types';

export interface RemoteItem {
  kind: CollectionName;
  id: string;
  data: unknown;
  deleted: boolean;
  updated_at: string;
}

export interface Household {
  id: string;
  code: string;
  name: string;
}

export interface Member {
  user_id: string;
  display_name: string;
  joined_at: string;
}

export type SyncStatus = 'off' | 'syncing' | 'ok' | 'offline' | 'error';

export interface SyncState {
  configured: boolean;
  household: Household | null;
  status: SyncStatus;
  lastSync: string | null;
  pending: number;
  error: string | null;
  userId: string | null;
}

interface Meta {
  id: 'sync';
  household: Household | null;
  cursor: string | null;
  lastSync: string | null;
}

type ApplyRemote = (items: RemoteItem[]) => Promise<void>;
type CollectAll = () => StoredItem[];

const PAGE = 400;

let client: SupabaseClient | null = null;
let channel: RealtimeChannel | null = null;
let applyRemote: ApplyRemote | null = null;
let collectAll: CollectAll | null = null;
let meta: Meta = { id: 'sync', household: null, cursor: null, lastSync: null };
let state: SyncState = {
  configured: !!(SUPABASE_URL && SUPABASE_ANON_KEY),
  household: null,
  status: 'off',
  lastSync: null,
  pending: 0,
  error: null,
  userId: null,
};
const listeners = new Set<(s: SyncState) => void>();
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let pullTimer: ReturnType<typeof setTimeout> | null = null;
let running: Promise<void> | null = null;
let again = false;
let listenersAdded = false;

function set(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l(state));
}

export const getState = () => state;

export function subscribe(l: (s: SyncState) => void) {
  listeners.add(l);
  l(state);
  return () => {
    listeners.delete(l);
  };
}

export function sb(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'klerora-repas-auth' },
      realtime: { params: { eventsPerSecond: 5 } },
    });
  }
  return client;
}

async function saveMeta() {
  await db.putRaw('meta', [meta]);
}

/** Connexion anonyme : chaque téléphone a son identité, sans mot de passe ; l'accès aux données passe par le code du foyer. */
export async function ensureAuth(): Promise<string> {
  const { data } = await sb().auth.getSession();
  if (data.session?.user) {
    set({ userId: data.session.user.id });
    return data.session.user.id;
  }
  const res = await sb().auth.signInAnonymously();
  if (res.error || !res.data.user) throw new Error(frenchError(res.error?.message));
  set({ userId: res.data.user.id });
  return res.data.user.id;
}

export function frenchError(msg?: string): string {
  const m = (msg ?? '').toLowerCase();
  if (m.includes('invalid_code')) return "Ce code foyer n'existe pas. Vérifie-le (format FOYER-XXXXXX).";
  if (m.includes('household_full')) return 'Ce foyer est complet.';
  if (m.includes('not_member')) return 'Tu ne fais plus partie de ce foyer.';
  if (m.includes('anonymous') && m.includes('disabled')) return "La connexion n'est pas activée sur le serveur.";
  if (m.includes('fetch') || m.includes('network') || m.includes('failed')) return 'Pas de connexion Internet.';
  return msg ? `Erreur de synchronisation : ${msg}` : 'Erreur de synchronisation inconnue.';
}

// ---------- File d'attente ----------

export async function enqueue(items: StoredItem[]) {
  if (!meta.household || !items.length) return;
  await db.putRaw('outbox', items);
  set({ pending: (await db.getAll('outbox')).length });
  schedulePush(500);
}

function schedulePush(ms = 500) {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void syncNow(), ms);
}

function schedulePull(ms = 300) {
  if (pullTimer) clearTimeout(pullTimer);
  pullTimer = setTimeout(() => void syncNow(), ms);
}

// ---------- Cycle de synchronisation ----------

async function push() {
  const hh = meta.household!;
  const out = await db.getAll<StoredItem>('outbox');
  // Les photos sont plus lourdes : petits paquets
  for (let i = 0; i < out.length; ) {
    const batch: StoredItem[] = [];
    let size = 0;
    while (i < out.length && batch.length < PAGE && size < 900_000) {
      const it = out[i++];
      size += JSON.stringify(it.data ?? null).length;
      batch.push(it);
    }
    const payload = batch.map(({ kind, id, data, deleted, updated_at }) => ({ kind, id, data, deleted, updated_at }));
    const { error } = await sb().rpc('push_repas_items', { p_household: hh.id, p_items: payload });
    if (error) throw new Error(frenchError(error.message));
    // On ne retire que les entrées non modifiées pendant l'envoi
    const now = await db.getAll<StoredItem>('outbox');
    const sent = new Map(batch.map((b) => [b.key, b.updated_at]));
    await db.removeKeys('outbox', now.filter((e) => sent.get(e.key) === e.updated_at).map((e) => e.key));
  }
}

async function pull() {
  const hh = meta.household!;
  for (let guard = 0; guard < 500; guard++) {
    let q = sb()
      .from('repas_items')
      .select('kind,id,data,deleted,updated_at,server_updated_at')
      .eq('household_id', hh.id)
      .order('server_updated_at', { ascending: true })
      .limit(PAGE);
    if (meta.cursor) q = q.gt('server_updated_at', meta.cursor);
    const { data, error } = await q;
    if (error) throw new Error(frenchError(error.message));
    if (!data?.length) break;
    await applyRemote?.(data as RemoteItem[]);
    meta.cursor = (data[data.length - 1] as { server_updated_at: string }).server_updated_at;
    await saveMeta();
    if (data.length < PAGE) break;
  }
}

export async function syncNow(): Promise<void> {
  if (!state.configured || !meta.household) return;
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      if (!navigator.onLine) {
        set({ status: 'offline' });
        break;
      }
      set({ status: 'syncing', error: null });
      try {
        await ensureAuth();
        await push();
        await pull();
        meta.lastSync = new Date().toISOString();
        await saveMeta();
        set({ status: 'ok', lastSync: meta.lastSync, pending: (await db.getAll('outbox')).length });
        ensureRealtime();
      } catch (e) {
        const msg = (e as Error).message;
        set({ status: navigator.onLine ? 'error' : 'offline', error: msg, pending: (await db.getAll('outbox')).length });
        if (msg.includes('ne fais plus partie')) await forgetHousehold();
        break;
      }
    } while (again);
  })();
  try {
    await running;
  } finally {
    running = null;
  }
}

function ensureRealtime() {
  if (channel || !meta.household) return;
  const hid = meta.household.id;
  channel = sb()
    .channel(`repas-${hid}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'repas_items', filter: `household_id=eq.${hid}` }, () => schedulePull(350))
    .subscribe();
}

function stopRealtime() {
  if (channel) {
    void sb().removeChannel(channel);
    channel = null;
  }
}

// ---------- Démarrage ----------

export async function start(apply: ApplyRemote, collect: CollectAll) {
  applyRemote = apply;
  collectAll = collect;
  const saved = await db.get<Meta>('meta', 'sync');
  if (saved) meta = saved;
  set({ household: meta.household, lastSync: meta.lastSync, pending: (await db.getAll('outbox')).length });
  if (!state.configured || !meta.household) return;
  if (!listenersAdded) {
    listenersAdded = true;
    window.addEventListener('online', () => schedulePull(200));
    window.addEventListener('offline', () => set({ status: 'offline' }));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') schedulePull(200);
    });
    setInterval(() => {
      if (document.visibilityState === 'visible') void syncNow();
    }, 60_000);
  }
  void syncNow();
}

async function attach(hh: Household, shareLocal: boolean) {
  stopRealtime();
  meta = { id: 'sync', household: hh, cursor: null, lastSync: null };
  await saveMeta();
  set({ household: hh });
  // Ce qui existe déjà sur ce téléphone rejoint le foyer (sauf si on préfère partir des données du foyer)
  if (shareLocal) await enqueue(collectAll?.() ?? []);
  await start(applyRemote!, collectAll!);
  await syncNow();
}

export async function createHousehold(name: string, displayName: string) {
  await ensureAuth();
  const { data, error } = await sb().rpc('create_household', { p_name: name, p_display_name: displayName });
  if (error) throw new Error(frenchError(error.message));
  const r = data as { id: string; code: string };
  await attach({ id: r.id, code: r.code, name: name.trim() || 'Notre foyer' }, true);
}

export async function joinHousehold(code: string, displayName: string, shareLocal: boolean) {
  await ensureAuth();
  const { data, error } = await sb().rpc('join_household', { p_code: code, p_display_name: displayName });
  if (error) throw new Error(frenchError(error.message));
  const r = data as { id: string; code: string; name: string };
  await attach({ id: r.id, code: r.code, name: r.name }, shareLocal);
}

export async function members(): Promise<Member[]> {
  if (!meta.household) return [];
  await ensureAuth();
  const { data, error } = await sb().from('household_members').select('user_id,display_name,joined_at').eq('household_id', meta.household.id).order('joined_at');
  if (error) throw new Error(frenchError(error.message));
  return (data ?? []) as Member[];
}

async function forgetHousehold() {
  stopRealtime();
  meta = { id: 'sync', household: null, cursor: null, lastSync: null };
  await saveMeta();
  await db.clear('outbox');
  set({ household: null, status: 'off', pending: 0, lastSync: null });
}

/** Quitter le foyer : les données restent sur ce téléphone mais ne sont plus partagées. */
export async function leaveHousehold() {
  const hh = meta.household;
  if (hh && navigator.onLine) await ensureAuth().catch(() => null);
  if (hh && state.userId) await sb().from('household_members').delete().eq('household_id', hh.id).eq('user_id', state.userId);
  await forgetHousehold();
}

export async function resetLocal() {
  await forgetHousehold();
}

export function currentHousehold() {
  return meta.household;
}
