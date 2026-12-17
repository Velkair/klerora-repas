# Klerora - Repas

**Votre année de repas, planifiée pour vous.** Application iPhone (web app installable) qui organise les déjeuners et dîners du foyer sur 365 jours, propose des recettes variées et équilibrées, calcule les quantités, génère la liste de courses et suit le budget — partagée en direct entre deux téléphones.

Une création **Klerora** · gratuite · hébergée sur GitHub Pages.

## Installer sur iPhone

1. Ouvrir le lien de l’app dans **Safari**.
2. Bouton **Partager** → **Sur l’écran d’accueil** → **Ajouter**.
3. Ouvrir l’app depuis l’icône (nécessaire pour les notifications).

**Pour le conjoint** : dans Réglages → Foyer et synchronisation, touchez « Inviter mon conjoint » (lien qui pré-remplit le code) ou « QR code » (à scanner avec l’appareil photo). Le code `FOYER-XXXXXX` est aussi affiché en haut du menu Plus. Le planning, les courses et le budget arrivent tout seuls.

## Fonctionnalités

| Écran | Contenu |
|---|---|
| Accueil | Repas du jour, rappels, budget et courses de la semaine, repas de demain |
| Planning | Vues jour, semaine, mois, année · remplacer, déplacer, verrouiller, repas libre, nombre de personnes, historique |
| Recettes | 108 fiches complètes, 10 cuisines, 9 filtres, favoris, notes, « je n’ai pas aimé », recettes et photos du foyer |
| Courses | Liste automatique regroupée par rayon, stocks déduits, cochée en direct à deux, ajout manuel, partage |
| Stocks | Frigo / congélateur / placard, DLC et DDM, restes, idées anti-gaspillage, règles de sécurité |
| Budget | Prévision, dépenses réelles, restant, alertes, alternatives moins chères, historique mensuel, prix réels par enseigne |
| Sport et nutrition | Repères indicatifs, semaine d’entraînement, 9 catégories, filtres nutritionnels, import via Raccourcis |
| Réglages | Code de synchronisation, invitation par lien et QR code, personnes, régime, allergies, goûts, budget, équipement, notifications, sauvegarde |

**Assistant** (bouton ✨) : « Remplace le dîner de mercredi », « Fais-moi une semaine à 80 € », « Propose cinq repas riches en protéines », « Que puis-je cuisiner avec ce que j’ai ? », « Je n’aime pas ce plat », « Prépare ma liste de courses ». Il fonctionne hors connexion et ne propose jamais un ingrédient interdit par le profil.

## Fiabilité des données

- **Nutrition** : calculée à partir des quantités réelles et des valeurs moyennes de la table **Ciqual (ANSES)** ; toujours affichée comme **estimation**.
- **Prix** : estimations de prix moyens en grande distribution, clairement signalées ; chaque prix peut être remplacé par le prix réellement payé, par enseigne (E.Leclerc, Lidl, Carrefour, Grand Frais, boulangerie).
- **Sécurité alimentaire** : règles prudentes (DLC jamais dépassée, DDM à vérifier, restes 1 à 2 jours) ; un produit dont la sécurité est incertaine n’est jamais proposé.
- **Besoins** : repères indicatifs (Mifflin-St Jeor), jamais présentés comme un avis médical.
- **Photos** : illustrations honnêtes (emoji de la cuisine) ou photo prise par le foyer — jamais une photo d’un autre plat.

## Architecture

- **React 18 + TypeScript + Vite**, publié automatiquement sur **GitHub Pages** par GitHub Actions à chaque modification (`.github/workflows/deploy.yml`).
- **Hors connexion d’abord** : toutes les données sont dans IndexedDB sur le téléphone ; service worker pour l’app.
- **Synchronisation** : Supabase (PostgreSQL), même serveur et même système de foyer que *Klerora - Projets*. File d’attente hors ligne, réception par curseur, temps réel, « la modification la plus récente gagne ». Règles RLS : seuls les membres d’un foyer accèdent à ses données. Schéma : `supabase/schema.sql`.
- **Notifications** : Web Push (iOS 16.4+). Les rappels sont calculés sur le téléphone, envoyés par la fonction `supabase/functions/repas-push` toutes les 5 minutes. Clés stockées dans le coffre-fort chiffré du serveur. Alternative : export Calendrier (.ics).
- **Aucune donnée personnelle dans le code** : `src/config.ts` ne contient que l’adresse publique du serveur et des clés publiques par conception.

```
src/
  data/        types, ingrédients (Ciqual), recettes, base locale, magasin synchronisé
  services/    planning 365 j, nutrition, courses, budget, stocks, rappels, assistant, synchro, push
  ui/          écrans et composants
tests/run.ts   tests des moteurs (npm test)
supabase/      schéma et fonction d’envoi des notifications
```

## Validation

`npm test` vérifie : 108 recettes cohérentes, 730 repas générés en ~0,1 s, aucune répétition sur 7 jours, budget moyen dans la cible, aucune violation d’allergie ou de régime sur 5 profils, liste sans doublons, stocks déduits (et non comptés deux fois d’une semaine à l’autre), recalcul après remplacement, quantités selon le nombre de personnes, assistant, rappels et export Calendrier.
