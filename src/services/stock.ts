// Stocks, restes et sécurité alimentaire.
// Règles volontairement prudentes, inspirées des recommandations générales des
// autorités sanitaires françaises (ANSES, ministère de l'Agriculture – DGAL) :
//  • DLC (« à consommer jusqu'au ») dépassée : ne jamais consommer.
//  • DDM (« à consommer de préférence avant ») dépassée : qualité non garantie ;
//    l'app ne le propose plus dans les recettes et invite à vérifier soi-même.
//  • Restes cuisinés : au réfrigérateur sous 2 h, consommer sous 2 jours (riz : 1 jour).
//  • Décongélation au réfrigérateur, jamais à température ambiante ; ne jamais recongeler un produit décongelé cru.
import type { Recipe, StockItem } from '../data/types';
import { addDays, diffDays, today } from './dates';
import type { IngMap } from './nutrition';
import { recipeAllergens } from './nutrition';

export type Freshness = 'expired' | 'check' | 'urgent' | 'soon' | 'ok' | 'none';

export interface StockStatus {
  level: Freshness;
  label: string;
  days?: number;
}

export function freshness(s: StockItem, on = today()): StockStatus {
  if (!s.limit) return { level: 'none', label: 'Sans date' };
  const d = diffDays(s.limit, on);
  const isDDM = s.limitKind === 'DDM';
  if (d < 0) {
    return isDDM
      ? { level: 'check', label: 'DDM dépassée : à vérifier', days: d }
      : { level: 'expired', label: s.leftover ? 'Reste trop ancien : à jeter' : 'DLC dépassée : à jeter', days: d };
  }
  if (d === 0) return { level: 'urgent', label: isDDM ? 'DDM aujourd’hui' : "À consommer aujourd'hui", days: d };
  if (d === 1) return { level: 'urgent', label: 'À consommer demain au plus tard', days: d };
  if (d <= 3) return { level: 'soon', label: `Encore ${d} jours`, days: d };
  return { level: 'ok', label: `Encore ${d} jours`, days: d };
}

/** Date limite prudente pour un reste cuisiné, selon le plat. */
export function leftoverLimit(cooked: string, recipe?: Recipe, ings?: IngMap): string {
  const hasRice = recipe?.ingredients.some((i) => i.id.startsWith('riz'));
  const hasSeafood = recipe && ings ? recipeAllergens(recipe, ings).some((a) => a === 'poisson' || a === 'crustaces' || a === 'mollusques') : false;
  if (hasRice || hasSeafood) return addDays(cooked, 1);
  return addDays(cooked, 2);
}

export const SAFETY_TIPS = [
  'Mets les restes au réfrigérateur (4 °C maximum) dans les 2 heures après la cuisson, dans une boîte fermée.',
  'Restes cuisinés : 2 jours maximum au réfrigérateur ; riz, poisson et fruits de mer : 1 jour.',
  'Réchauffe les restes une seule fois, jusqu’à ce qu’ils soient bien chauds à cœur.',
  'DLC dépassée (« à consommer jusqu’au ») : ne pas consommer, même si le produit semble bon.',
  'DDM dépassée (« de préférence avant ») : la qualité n’est plus garantie. Vérifie l’emballage, l’aspect et l’odeur ; en cas de doute, ne consomme pas.',
  'Décongèle au réfrigérateur (la veille), jamais à température ambiante, et ne recongèle pas un produit cru décongelé.',
  'Au congélateur (−18 °C), les restes gardent leurs qualités environ 3 mois ; note la date sur la boîte.',
];

export const SAFETY_SOURCE = 'Recommandations générales ANSES et ministère de l’Agriculture (DGAL). En cas de doute, ne consomme pas.';

/** Le produit peut-il être utilisé dans une suggestion de recette ? (jamais si la sécurité est incertaine) */
export function safeToUse(s: StockItem, on = today()) {
  const f = freshness(s, on).level;
  return f !== 'expired' && f !== 'check';
}

export interface StockSuggestion {
  recipe: Recipe;
  have: string[];
  missing: string[];
  coverage: number;
  urgentUsed: number;
}

/** Recettes réalisables avec les produits disponibles, en priorité ceux qui arrivent à échéance. */
export function cookWithStock(recipes: Recipe[], stock: StockItem[], ings: IngMap, allowed: (r: Recipe) => boolean): StockSuggestion[] {
  const usable = stock.filter((s) => s.ingredientId && safeToUse(s) && !s.leftover);
  const byIng = new Map<string, StockItem[]>();
  for (const s of usable) byIng.set(s.ingredientId!, [...(byIng.get(s.ingredientId!) ?? []), s]);
  const out: StockSuggestion[] = [];
  for (const r of recipes) {
    if (!allowed(r)) continue;
    const key = r.ingredients.filter((i) => !ings.get(i.id)?.pantry);
    if (!key.length) continue;
    const have: string[] = [];
    const missing: string[] = [];
    let urgentUsed = 0;
    for (const ri of key) {
      const items = byIng.get(ri.id);
      const name = ings.get(ri.id)?.name ?? ri.id;
      if (items?.length) {
        have.push(name);
        if (items.some((i) => ['urgent', 'soon'].includes(freshness(i).level))) urgentUsed++;
      } else missing.push(name);
    }
    if (!have.length) continue;
    out.push({ recipe: r, have, missing, coverage: have.length / key.length, urgentUsed });
  }
  return out.sort((a, b) => b.urgentUsed - a.urgentUsed || b.coverage - a.coverage || a.missing.length - b.missing.length);
}
