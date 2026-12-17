-- Klerora - Repas — schéma du serveur de synchronisation (Supabase, projet « klerora-projets »).
-- Déjà appliqué sur le serveur : ce fichier sert de documentation et de reprise.
-- Les tables households / household_members et les fonctions create_household,
-- join_household, is_member, touch_item sont partagées avec Klerora - Projets
-- (un même code foyer fonctionne pour les deux applis).

-- Données du foyer : un enregistrement JSON par élément (planning, courses, stocks…)
create table if not exists public.repas_items (
  household_id uuid not null references public.households(id) on delete cascade,
  kind text not null check (kind in ('settings','persons','plan','recipes','ingredients','ratings','stock','shopChecks','shopManual','prices','expenses','workouts','photos','notifs')),
  id text not null,
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null,            -- horodatage du téléphone (la plus récente gagne)
  server_updated_at timestamptz not null default clock_timestamp(), -- curseur de réception
  updated_by uuid default auth.uid(),
  primary key (household_id, kind, id)
);
create index if not exists repas_items_pull on public.repas_items (household_id, server_updated_at);
alter table public.repas_items enable row level security;
create policy repas_items_read on public.repas_items for select to authenticated using (public.is_member(household_id));
create trigger repas_items_touch before insert or update on public.repas_items for each row execute function public.touch_item();

-- Écriture groupée, réservée aux membres, « la modification la plus récente gagne »
-- create or replace function public.push_repas_items(p_household uuid, p_items jsonb) returns integer … (voir migration klerora_repas_sync)

alter publication supabase_realtime add table public.repas_items;

-- Notifications push
create table if not exists public.repas_push_subs (
  endpoint text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  p256dh text not null, auth text not null,
  created_at timestamptz not null default now()
);  -- RLS : chacun ne voit et ne gère que ses propres abonnements
create table if not exists public.repas_push_sent (
  household_id uuid not null references public.households(id) on delete cascade,
  notif_id text not null, sent_at timestamptz not null default now(),
  primary key (household_id, notif_id)
);  -- RLS sans règle : accessible uniquement au serveur

-- Clés VAPID et secret de la tâche planifiée : dans le coffre-fort chiffré (Vault),
-- lus par la fonction public.repas_push_config() réservée au rôle service_role.
-- Jamais dans le code ni sur GitHub.

-- Tâche planifiée : toutes les 5 minutes, appel de la fonction Edge « repas-push »
-- select cron.schedule('repas-push-every-5min', '*/5 * * * *', $$ select net.http_post(...) $$);
