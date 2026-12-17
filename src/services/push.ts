// Notifications push sur iPhone (iOS 16.4+, app ajoutée à l'écran d'accueil).
import { VAPID_PUBLIC_KEY } from '../config';
import { currentHousehold, ensureAuth, sb } from './sync';

export type PushState = 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on' | 'no-household';

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function b64ToBytes(b64: string): Uint8Array {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const s = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export async function pushState(): Promise<PushState> {
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (isIOS && !isStandalone()) return 'needs-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (!currentHousehold()) return 'no-household';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

/** À appeler depuis un geste de l'utilisateur (obligatoire sur iPhone). */
export async function enablePush(): Promise<PushState> {
  const hh = currentHousehold();
  if (!hh) return 'no-household';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC_KEY) as BufferSource });
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await ensureAuth();
  const { error } = await sb().from('repas_push_subs').upsert({ endpoint: json.endpoint, household_id: hh.id, p256dh: json.keys.p256dh, auth: json.keys.auth }, { onConflict: 'endpoint' });
  if (error) throw new Error(error.message);
  return 'on';
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await ensureAuth().catch(() => null);
    await sb().from('repas_push_subs').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  }
}

export async function testPush(): Promise<{ sent: number; subscriptions: number }> {
  await ensureAuth();
  const { data, error } = await sb().functions.invoke('repas-push', { body: { test: true } });
  if (error) throw new Error(error.message);
  return data as { sent: number; subscriptions: number };
}
