// Connexion au serveur de synchronisation (Supabase, projet « klerora-projets »).
// Ces deux valeurs sont PUBLIQUES par conception : elles identifient le serveur, mais
// ne donnent accès à aucune donnée. Chaque ligne est protégée par les règles RLS :
// seuls les membres d'un foyer peuvent lire ou écrire les données de ce foyer.
// Aucune donnée personnelle n'est stockée dans le code ni sur GitHub.
export const SUPABASE_URL = 'https://nbunrerqizjcegkdixja.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_GeaapTkMLimvjQueV16ntg_oSYFFoTl';

export const APP_NAME = 'Klerora - Repas';
export const APP_VERSION = '1.0.0';

/** Clé publique des notifications push (VAPID) — publique par conception. */
export const VAPID_PUBLIC_KEY = 'BD0Achoul2S8cm8Zqy85Uha_iu6sQl4v4OaxqF0zkGUY8L_l0Koqf1SA0r4OpnKo7Tyhy4sHgDR51ZkytDupjzQ';
