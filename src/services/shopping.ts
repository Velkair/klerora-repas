// Liste de courses automatique : regroupement, addition, mise à l'échelle,
// déduction des stocks, classement par rayon. Recalculée à chaque changement du planning.
import type { Ingredient, PlanEntry, PriceEntry, Rayon, Recipe, ShopCheck, ShopManual, StockItem } from '../data/types';
import { addDays, today } from './dates';
import { grams, lineCost, scaleQty, unitPrice, type IngMap } from './nutrition';
import { SLOTS, entryId } from './planner';

export interface ShopLine {
  key: string; // `ing:${id}` ou `man:${id}`
  ingredient?: Ingredient;
  name: string;
  rayon: Rayon;
  /** Quantité nécessaire pour les repas. */
  needed: number;
  /** Quantité déduite grâce aux stocks. */
  fromStock: number;
  /** Quantité à acheter. */
  toBuy: number;
  unit: Ingredient['unit'];
  qtyText?: string;
  pantry: boolean;
  usedIn: { recipeId: string; date: string }[];
  cost: number;
  realPrice: boolean;
  checked: boolean;
  /** Entièrement couvert par le stock : rien à acheter. */
  covered: boolean;
  manual?: ShopManual;
}

/** Besoins par ingrédient des repas planifiés entre `from` (inclus) et `to` (exclu). */
export function consumption(plan: Map<string, PlanEntry>, recipes: Map<string, Recipe>, from: string, to: string): Map<string, number> {
  const out = new Map<string, number>();
  if (from >= to) return out;
  let d = from;
  for (let guard = 0; d < to && guard < 800; guard++) {
    for (const slot of SLOTS) {
      const e = plan.get(entryId(d, slot));
      const r = e?.recipeId ? recipes.get(e.recipeId) : undefined;
      if (!r) continue;
      for (const ri of r.ingredients) out.set(ri.id, (out.get(ri.id) ?? 0) + scaleQty(ri.qty, r.servings, e!.servings || r.servings));
    }
    d = addDays(d, 1);
  }
  return out;
}

/**
 * Quantité de stock utilisable pour un ingrédient à une date donnée : produits non périmés,
 * moins ce que les repas planifiés depuis leur achat auront consommé.
 */
export function usableStock(stock: StockItem[], ing: Ingredient, onDate: string, plan?: Map<string, PlanEntry>, recipes?: Map<string, Recipe>): number {
  let total = 0;
  let since: string | null = null;
  for (const s of stock) {
    if (s.ingredientId !== ing.id || s.leftover) continue;
    if (s.limit && s.limitKind !== 'DDM' && s.limit < onDate) continue; // DLC dépassée : jamais utilisée
    if (s.limit && s.limitKind === 'DDM' && s.limit < onDate) continue; // DDM dépassée : à vérifier, pas compté
    total += toIngUnit(ing, s.qty, s.unit);
    if (s.bought && (!since || s.bought < since)) since = s.bought;
  }
  if (total > 0 && since && plan && recipes) total -= consumption(plan, recipes, since, onDate).get(ing.id) ?? 0;
  return Math.max(0, total);
}

/** Convertit une quantité saisie dans une autre unité vers l'unité de l'ingrédient. */
export function toIngUnit(ing: Ingredient, qty: number, unit: Ingredient['unit']): number {
  if (unit === ing.unit) return qty;
  const g = unit === 'g' ? qty : unit === 'ml' ? qty * (ing.density ?? 1) : qty * (ing.gPerUnit ?? 100);
  if (ing.unit === 'g') return g;
  if (ing.unit === 'ml') return g / (ing.density ?? 1);
  return g / (ing.gPerUnit ?? 100);
}

export interface BuildArgs {
  week: string; // lundi
  plan: Map<string, PlanEntry>;
  recipes: Map<string, Recipe>;
  ings: IngMap;
  stock: StockItem[];
  checks: Map<string, ShopCheck>;
  manual: ShopManual[];
  prices: Map<string, PriceEntry>;
  enseigne: string;
}

export function buildList(a: BuildArgs): ShopLine[] {
  const need = new Map<string, { qty: number; used: { recipeId: string; date: string }[] }>();
  const t = today();
  for (let i = 0; i < 7; i++) {
    const date = addDays(a.week, i);
    if (date < t) continue; // jours passés : déjà achetés et consommés
    for (const slot of SLOTS) {
      const e = a.plan.get(entryId(date, slot));
      if (!e?.recipeId) continue;
      const r = a.recipes.get(e.recipeId);
      if (!r) continue;
      for (const ri of r.ingredients) {
        const cur = need.get(ri.id) ?? { qty: 0, used: [] };
        cur.qty += scaleQty(ri.qty, r.servings, e.servings || r.servings);
        if (!cur.used.some((u) => u.recipeId === r.id && u.date === date)) cur.used.push({ recipeId: r.id, date });
        need.set(ri.id, cur);
      }
    }
  }
  const lines: ShopLine[] = [];
  const startDate = a.week > today() ? a.week : today();
  for (const [id, n] of need) {
    const ing = a.ings.get(id);
    if (!ing) continue;
    const key = `ing:${id}`;
    const chk = a.checks.get(`${a.week}|${key}`);
    if (chk?.removed) continue;
    const stockQty = usableStock(a.stock, ing, startDate, a.plan, a.recipes);
    const fromStock = Math.min(stockQty, n.qty);
    const toBuy = Math.max(0, n.qty - fromStock);
    const up = unitPrice(ing, a.prices, a.enseigne);
    lines.push({
      key, ingredient: ing, name: ing.name, rayon: ing.rayon, needed: n.qty, fromStock, toBuy, unit: ing.unit,
      pantry: !!ing.pantry, usedIn: n.used, cost: lineCost(ing, toBuy, up.price), realPrice: up.real,
      checked: !!chk?.checked,
      covered: toBuy <= 0.0001,
    });
  }
  for (const m of a.manual) {
    if (m.week !== a.week) continue;
    lines.push({
      key: `man:${m.id}`, name: m.name, rayon: m.rayon, needed: 0, fromStock: 0, toBuy: 0, unit: 'pc', qtyText: m.qty,
      pantry: false, usedIn: [], cost: 0, realPrice: false, checked: !!m.checked, covered: false, manual: m,
    });
  }
  return lines.sort((x, y) => x.name.localeCompare(y.name, 'fr'));
}

export function listTotals(lines: ShopLine[]) {
  let total = 0;
  let remaining = 0;
  let count = 0;
  let done = 0;
  for (const l of lines) {
    if (l.pantry || l.covered) continue;
    total += l.cost;
    if (!l.checked) remaining += l.cost;
    count++;
    if (l.checked) done++;
  }
  return { total, remaining, count, done };
}

/** Ce qui entre dans le stock quand on a fini ses courses : le surplus acheté au-delà des besoins n'est pas connu, on ajoute la quantité achetée. */
export function purchasedToStock(lines: ShopLine[], dateIso: string): Omit<StockItem, 'id'>[] {
  return lines
    .filter((l) => l.checked && l.ingredient && l.toBuy > 0 && !l.pantry)
    .map((l) => {
      const ing = l.ingredient!;
      const place = ing.rayon === 'surgeles' ? 'congelateur' : ['viandes', 'poissons', 'laitiers'].includes(ing.rayon) ? 'frigo' : ing.rayon === 'fruits-legumes' ? 'frigo' : 'placard';
      return { ingredientId: ing.id, name: ing.name, qty: l.toBuy, unit: ing.unit, place: place as StockItem['place'], bought: dateIso };
    });
}

export function gramsOf(ing: Ingredient, qty: number) {
  return grams(ing, qty);
}
