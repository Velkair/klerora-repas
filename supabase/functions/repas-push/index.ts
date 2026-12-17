// Klerora - Repas : envoi des notifications push.
// Appelée toutes les 5 minutes par pg_cron (en-tête x-cron-secret), ou par l'app
// pour une notification de test (jeton de l'utilisateur connecté).
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Sub = { endpoint: string; p256dh: string; auth: string; household_id: string };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: cfg, error: cfgErr } = await sb.rpc('repas_push_config');
  if (cfgErr || !cfg?.private) return json({ error: 'config' }, 500);
  webpush.setVapidDetails('mailto:contact@klerora.com', cfg.public, cfg.private);

  const send = async (s: Sub, payload: unknown) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 3600, urgency: 'normal' });
      return true;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await sb.from('repas_push_subs').delete().eq('endpoint', s.endpoint);
      return false;
    }
  };

  // Notification de test demandée depuis l'app
  if (req.headers.get('x-cron-secret') !== cfg.cron) {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: u } = await sb.auth.getUser(token);
    if (!u?.user) return json({ error: 'forbidden' }, 403);
    const { data: subs } = await sb.from('repas_push_subs').select('endpoint,p256dh,auth,household_id').eq('user_id', u.user.id);
    let ok = 0;
    for (const s of (subs ?? []) as Sub[]) if (await send(s, { title: 'Klerora - Repas', body: 'Les notifications fonctionnent sur ce téléphone 👍', url: './' })) ok++;
    return json({ sent: ok, subscriptions: subs?.length ?? 0 });
  }

  // Envoi planifié
  const now = new Date();
  const from = new Date(now.getTime() - 20 * 60_000);
  const { data: due, error } = await sb
    .from('repas_items')
    .select('household_id,id,data')
    .eq('kind', 'notifs')
    .eq('deleted', false)
    .lte('data->>at', now.toISOString())
    .gte('data->>at', from.toISOString())
    .limit(500);
  if (error) return json({ error: error.message }, 500);
  let sent = 0;
  for (const n of due ?? []) {
    // Marquer d'abord comme envoyée (évite les doublons si deux exécutions se chevauchent)
    const { data: claimed } = await sb.from('repas_push_sent').upsert({ household_id: n.household_id, notif_id: n.id }, { onConflict: 'household_id,notif_id', ignoreDuplicates: true }).select();
    if (!claimed?.length) continue;
    const { data: subs } = await sb.from('repas_push_subs').select('endpoint,p256dh,auth,household_id').eq('household_id', n.household_id);
    const d = n.data as { title: string; body: string; kind: string };
    for (const s of (subs ?? []) as Sub[]) if (await send(s, { title: d.title, body: d.body, tag: n.id, url: d.kind === 'shopping' ? './#courses' : './' })) sent++;
  }
  // Ménage
  const old = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  await sb.from('repas_push_sent').delete().lt('sent_at', old);
  await sb.from('repas_items').delete().eq('kind', 'notifs').eq('deleted', true).lt('server_updated_at', old);
  return json({ due: due?.length ?? 0, sent });
});
