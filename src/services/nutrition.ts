// Calculs dérivés des recettes : poids, nutrition, coût, filtres, saison, compatibilité du profil.
import { INTOLERANCE_ALLERGENS } from '../data/ingredients';
import type { Allergen, HouseholdSettings, Ingredient, PriceEntry, Recipe, Unit } from '../data/types';

export type IngMap = Map<string, Ingredient>;

export interface Nutri {
  kcal: number;
  prot: number;
  gluc: number;
  lip: number;
  fib: number;
}

/** Poids en grammes d'une quantité exprimée dans l'unité de l'ingrédient. */
export function grams(ing: Ingredient, qty: number): number {
  if (ing.unit === 'g') return qty;
  if (ing.unit === 'ml') return qty * (ing.density ?? 1);
  return qty * (ing.gPerUnit ?? 100);
}

/** Nutrition totale d'une recette (toutes portions). */
export function recipeNutriTotal(r: Recipe, ings: IngMap): { total: Nutri; estimated: boolean; missing: string[] } {
  const total: Nutri = { kcal: 0, prot: 0, gluc: 0, lip: 0, fib: 0 };
  const missing: string[] = [];
  let estimated = false;
  for (const ri of r.ingredients) {
    const ing = ings.get(ri.id);
    if (!ing) {
      missing.push(ri.id);
      continue;
    }
    if (ing.custom) estimated = true;
    const g = grams(ing, ri.qty) / 100;
    total.kcal += ing.nutri[0] * g;
    total.prot += ing.nutri[1] * g;
    total.gluc += ing.nutri[2] * g;
    total.lip += ing.nutri[3] * g;
    total.fib += ing.nutri[4] * g;
  }
  return { total, estimated: estimated || missing.length > 0, missing };
}

const cache = new WeakMap<Recipe, Nutri>();

/** Nutrition d'une portion (arrondie). */
export function perPortion(r: Recipe, ings: IngMap): Nutri {
  const hit = cache.get(r);
  if (hit) return hit;
  const { total } = recipeNutriTotal(r, ings);
  const s = r.servings || 1;
  const n = {
    kcal: Math.round(total.kcal / s),
    prot: Math.round(total.prot / s),
    gluc: Math.round(total.gluc / s),
    lip: Math.round(total.lip / s),
    fib: Math.round((total.fib / s) * 10) / 10,
  };
  cache.set(r, n);
  return n;
}

export function clearNutriCache() {
  // Les WeakMap se vident d'elles-mêmes quand les recettes changent d'objet.
}

/** Prix unitaire à utiliser : le dernier prix réel saisi par le foyer pour l'enseigne choisie, sinon l'estimation. */
export function unitPrice(ing: Ingredient, prices: PriceEntry[] | Map<string, PriceEntry>, enseigne?: string): { price: number; real: boolean; enseigne: string } {
  const map = prices instanceof Map ? prices : new Map(prices.map((p) => [p.id, p]));
  if (enseigne) {
    const p = map.get(`${ing.id}|${enseigne}`);
    if (p) return { price: p.price, real: true, enseigne };
  }
  // Sinon, le prix réel le plus récent toutes enseignes confondues
  let best: PriceEntry | undefined;
  for (const p of map.values()) if (p.ingredientId === ing.id && (!best || p.date > best.date)) best = p;
  if (best) return { price: best.price, real: true, enseigne: best.enseigne };
  return { price: ing.price, real: false, enseigne: ing.enseigne };
}

/** Coût d'une quantité d'ingrédient (prix au kg, au litre ou à la pièce). */
export function lineCost(ing: Ingredient, qty: number, price: number): number {
  if (ing.unit === 'pc') return qty * price;
  return (qty / 1000) * price;
}

/** Coût estimé de la recette (toutes portions), au prorata des quantités utilisées. */
export function recipeCost(r: Recipe, ings: IngMap, prices: Map<string, PriceEntry> = new Map(), enseigne?: string): { total: number; perPortion: number; real: boolean } {
  let total = 0;
  let realAll = true;
  for (const ri of r.ingredients) {
    const ing = ings.get(ri.id);
    if (!ing) continue;
    const up = unitPrice(ing, prices, enseigne);
    if (!up.real) realAll = false;
    total += lineCost(ing, ri.qty, up.price);
  }
  return { total, perPortion: total / (r.servings || 1), real: realAll };
}

export function totalTime(r: Recipe) {
  return r.prep + r.cook;
}

/** Allergènes contenus dans une recette. */
export function recipeAllergens(r: Recipe, ings: IngMap): Allergen[] {
  const s = new Set<Allergen>();
  for (const ri of r.ingredients) ings.get(ri.id)?.allergens?.forEach((a) => s.add(a));
  return [...s];
}

export function isVegetarian(r: Recipe, ings: IngMap) {
  return r.ingredients.every((ri) => {
    const k = ings.get(ri.id)?.kind;
    return k !== 'boeuf' && k !== 'volaille' && k !== 'porc' && k !== 'agneau' && k !== 'poisson' && k !== 'fruits-de-mer';
  });
}

export function isVegan(r: Recipe, ings: IngMap) {
  return isVegetarian(r, ings) && r.ingredients.every((ri) => {
    const k = ings.get(ri.id)?.kind;
    return k !== 'oeuf' && k !== 'laitier' && k !== 'miel';
  });
}

/** Mois où la recette est de saison (intersection des saisons de ses légumes et fruits frais). */
export function recipeMonths(r: Recipe, ings: IngMap): number[] {
  let m = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  for (const ri of r.ingredients) {
    const ing = ings.get(ri.id);
    if (ing?.months) m = new Set([...m].filter((x) => ing.months!.includes(x)));
  }
  return [...m];
}

export function inSeason(r: Recipe, ings: IngMap, monthNum: number) {
  return recipeMonths(r, ings).includes(monthNum);
}

/** Ingrédients hors saison pour un mois donné. */
export function offSeason(r: Recipe, ings: IngMap, monthNum: number): Ingredient[] {
  return r.ingredients.map((ri) => ings.get(ri.id)).filter((i): i is Ingredient => !!i?.months && !i.months.includes(monthNum));
}

export type Filter = 'rapide' | 'economique' | 'proteine' | 'vegetarien' | 'leger' | 'gourmand' | 'familial' | 'saison' | 'batch';
export const FILTERS: { id: Filter; label: string; rule: string }[] = [
  { id: 'rapide', label: 'Rapide', rule: '30 min maximum au total' },
  { id: 'economique', label: 'Économique', rule: '2,50 € maximum par portion (estimé)' },
  { id: 'proteine', label: 'Protéiné', rule: '30 g de protéines ou plus par portion' },
  { id: 'vegetarien', label: 'Végétarien', rule: 'Sans viande ni poisson' },
  { id: 'leger', label: 'Léger', rule: '550 kcal maximum par portion' },
  { id: 'gourmand', label: 'Gourmand', rule: 'Plats plaisir' },
  { id: 'familial', label: 'Familial', rule: 'Plaît à tout le monde' },
  { id: 'saison', label: 'De saison', rule: 'Légumes et fruits du mois' },
  { id: 'batch', label: 'Batch cooking', rule: 'Se prépare à l’avance et se conserve' },
];

export function matchesFilter(r: Recipe, f: Filter, ings: IngMap, monthNum: number): boolean {
  switch (f) {
    case 'rapide': return totalTime(r) <= 30;
    case 'economique': return recipeCost(r, ings).perPortion <= 2.5;
    case 'proteine': return perPortion(r, ings).prot >= 30;
    case 'vegetarien': return isVegetarian(r, ings);
    case 'leger': return perPortion(r, ings).kcal <= 550;
    case 'gourmand': return r.tags.includes('gourmand');
    case 'familial': return r.tags.includes('familial');
    case 'saison': return inSeason(r, ings, monthNum) && r.ingredients.some((ri) => ings.get(ri.id)?.months);
    case 'batch': return r.tags.includes('batch');
  }
}

// ---------- Sport et nutrition : catégories calculées à partir des macros ----------

export type SportCat = 'riche-proteines' | 'recuperation' | 'avant-entrainement' | 'apres-entrainement' | 'petitdej-sportif' | 'collation' | 'avant-sortie-longue' | 'apres-sortie-longue' | 'repos';
export const SPORT_CATS: { id: SportCat; label: string; emoji: string; rule: string }[] = [
  { id: 'riche-proteines', label: 'Repas riches en protéines', emoji: '💪', rule: '≥ 30 g de protéines par portion' },
  { id: 'recuperation', label: 'Repas de récupération', emoji: '🔋', rule: '≥ 25 g de protéines et ≥ 50 g de glucides' },
  { id: 'avant-entrainement', label: 'Avant entraînement', emoji: '⏱️', rule: 'Glucides ≥ 45 g, lipides ≤ 20 g, fibres ≤ 9 g (digeste)' },
  { id: 'apres-entrainement', label: 'Après entraînement', emoji: '🏁', rule: '≥ 25 g de protéines et ≥ 40 g de glucides' },
  { id: 'petitdej-sportif', label: 'Petit-déjeuner sportif', emoji: '🌅', rule: 'Petits-déjeuners de la base' },
  { id: 'collation', label: 'Collations', emoji: '🍌', rule: 'Collations de la base' },
  { id: 'avant-sortie-longue', label: 'Avant sortie longue', emoji: '🏃', rule: 'Glucides ≥ 65 g, lipides ≤ 22 g, fibres ≤ 9 g' },
  { id: 'apres-sortie-longue', label: 'Après sortie longue', emoji: '🛁', rule: 'Glucides ≥ 60 g et protéines ≥ 25 g' },
  { id: 'repos', label: 'Journée de repos', emoji: '😌', rule: '≤ 600 kcal et ≥ 6 g de fibres' },
];

export function matchesSport(r: Recipe, c: SportCat, ings: IngMap): boolean {
  const n = perPortion(r, ings);
  const main = r.meals.includes('dejeuner') || r.meals.includes('diner');
  switch (c) {
    case 'riche-proteines': return n.prot >= 30;
    case 'recuperation': return n.prot >= 25 && n.gluc >= 50;
    case 'avant-entrainement': return n.gluc >= 45 && n.lip <= 20 && n.fib <= 9;
    case 'apres-entrainement': return n.prot >= 25 && n.gluc >= 40;
    case 'petitdej-sportif': return r.meals.includes('petitdej');
    case 'collation': return r.meals.includes('collation');
    case 'avant-sortie-longue': return main && n.gluc >= 65 && n.lip <= 22 && n.fib <= 9;
    case 'apres-sortie-longue': return main && n.gluc >= 60 && n.prot >= 25;
    case 'repos': return main && n.kcal <= 600 && n.fib >= 6;
  }
}

// ---------- Compatibilité avec le profil (allergies, régime, goûts, équipement) ----------

export interface Verdict {
  ok: boolean;
  reasons: string[];
}

export function forbiddenAllergens(s: HouseholdSettings): Set<string> {
  const out = new Set<string>(s.allergies);
  for (const i of s.intolerances) (INTOLERANCE_ALLERGENS[i] ?? []).forEach((a) => out.add(a));
  return out;
}

/** Un ingrédient est-il interdit par le profil ? Renvoie la raison, sinon null. */
export function ingredientBlock(ing: Ingredient | undefined, s: HouseholdSettings, forbidden = forbiddenAllergens(s)): string | null {
  if (!ing) return null;
  for (const a of ing.allergens ?? []) if (forbidden.has(a)) return `${ing.name} contient un allergène exclu (${a})`;
  const k = ing.kind;
  const meat = k === 'boeuf' || k === 'volaille' || k === 'porc' || k === 'agneau';
  const sea = k === 'poisson' || k === 'fruits-de-mer';
  if ((s.diet === 'vegetarien' || s.diet === 'vegan') && (meat || sea)) return `${ing.name} : régime végétarien`;
  if (s.diet === 'pescetarien' && meat) return `${ing.name} : régime pescétarien`;
  if (s.diet === 'vegan' && (k === 'oeuf' || k === 'laitier' || k === 'miel')) return `${ing.name} : régime végétalien`;
  if (s.diet === 'sans-porc' && k === 'porc') return `${ing.name} : sans porc`;
  if (s.intolerances.includes('alcool-cuisson') && k === 'alcool') return `${ing.name} : sans alcool`;
  if (s.dislikes.includes(ing.id)) return `${ing.name} fait partie des aliments détestés`;
  return null;
}

export function checkRecipe(r: Recipe, s: HouseholdSettings, ings: IngMap): Verdict {
  const forbidden = forbiddenAllergens(s);
  const reasons: string[] = [];
  for (const ri of r.ingredients) {
    const why = ingredientBlock(ings.get(ri.id), s, forbidden);
    if (why) reasons.push(why);
  }
  for (const e of r.equipment ?? []) if (!s.equipment.includes(e)) reasons.push(`Nécessite : ${e}`);
  if (s.cuisines[r.cuisine] === 0) reasons.push('Cuisine désactivée dans le profil');
  return { ok: reasons.length === 0, reasons };
}

/** Sécurité stricte (allergies, intolérances et régime uniquement) : utilisée partout, même pour les recettes choisies à la main. */
export function safetyIssues(r: Recipe, s: HouseholdSettings, ings: IngMap): string[] {
  const forbidden = forbiddenAllergens(s);
  const out: string[] = [];
  for (const ri of r.ingredients) {
    const ing = ings.get(ri.id);
    if (!ing) continue;
    for (const a of ing.allergens ?? []) if (forbidden.has(a)) out.push(`${ing.name} (${a})`);
  }
  return [...new Set(out)];
}

// ---------- Mise à l'échelle et affichage des quantités ----------

export function scaleQty(qty: number, from: number, to: number) {
  return (qty * to) / (from || 1);
}

export function fmtQty(qty: number, unit: Unit, ing?: Ingredient): string {
  if (unit === 'pc') {
    const r = Math.round(qty * 4) / 4;
    const whole = Math.floor(r);
    const frac = r - whole;
    const fracS = frac === 0.25 ? '¼' : frac === 0.5 ? '½' : frac === 0.75 ? '¾' : '';
    const n = whole === 0 && fracS ? fracS : `${whole || ''}${fracS}` || String(Math.round(qty * 10) / 10);
    const label = ing?.name.toLowerCase() ?? '';
    if (label.includes('botte')) return `${n} botte${r > 1 ? 's' : ''}`;
    if (label.includes('gousse')) return `${n} gousse${r > 1 ? 's' : ''}`;
    return n === '0' ? '¼' : n;
  }
  if (unit === 'g') {
    if (qty >= 1000) return `${(Math.round(qty / 50) * 50 / 1000).toLocaleString('fr-FR')} kg`;
    if (qty < 10) return `${Math.max(1, Math.round(qty))} g`;
    return `${Math.round(qty / 5) * 5} g`;
  }
  if (qty >= 1000) return `${(Math.round(qty / 50) * 50 / 1000).toLocaleString('fr-FR')} L`;
  if (qty < 15) return `${Math.max(1, Math.round(qty))} ml`;
  return `${Math.round(qty / 5) * 5} ml`;
}

export function euros(n: number, digits = 2): string {
  return n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits });
}
