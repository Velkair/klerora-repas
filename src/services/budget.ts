// Budget alimentaire : prévision par semaine, dépenses réelles, historique mensuel,
// alternatives moins chères à équilibre nutritionnel comparable.
import type { Expense, HouseholdSettings, PlanEntry, PriceEntry, Recipe } from '../data/types';
import { addDays, monday } from './dates';
import { checkRecipe, perPortion, recipeCost, type IngMap } from './nutrition';
import { SLOTS, entryId } from './planner';

export interface WeekBudget {
  week: string;
  budget: number;
  budgetMin: number;
  mealsCost: number;
  meals: { entry: PlanEntry; recipe: Recipe; cost: number }[];
  spent: number;
  remaining: number;
  risk: 'ok' | 'watch' | 'over';
}

export function weekBudget(week: string, plan: Map<string, PlanEntry>, recipes: Map<string, Recipe>, ings: IngMap, prices: Map<string, PriceEntry>, s: HouseholdSettings, expenses: Expense[], shoppingCost?: number): WeekBudget {
  const meals: WeekBudget['meals'] = [];
  let mealsCost = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(week, i);
    for (const slot of SLOTS) {
      const e = plan.get(entryId(d, slot));
      const r = e?.recipeId ? recipes.get(e.recipeId) : undefined;
      if (!e || !r) continue;
      const cost = recipeCost(r, ings, prices, s.enseigne).perPortion * (e.servings || s.servings);
      mealsCost += cost;
      meals.push({ entry: e, recipe: r, cost });
    }
  }
  const end = addDays(week, 6);
  const spent = expenses.filter((x) => x.date >= week && x.date <= end).reduce((a, x) => a + x.amount, 0);
  const forecast = Math.max(mealsCost / 0.85, shoppingCost ?? 0);
  const risk = forecast > s.budgetMax || spent > s.budgetMax ? 'over' : forecast > s.budgetMax * 0.92 || spent > s.budgetMax * 0.85 ? 'watch' : 'ok';
  return { week, budget: s.budgetMax, budgetMin: s.budgetMin, mealsCost, meals, spent, remaining: s.budgetMax - spent, risk };
}

export interface MonthRow {
  key: string; // AAAA-MM
  forecast: number;
  real: number;
}

/** Historique mensuel : prévision (coût des repas planifiés, rapporté au budget complet) et dépenses réelles. */
export function monthlyHistory(plan: PlanEntry[], recipes: Map<string, Recipe>, ings: IngMap, prices: Map<string, PriceEntry>, s: HouseholdSettings, expenses: Expense[], months: string[]): MonthRow[] {
  return months.map((key) => {
    let f = 0;
    for (const e of plan) {
      if (!e.date.startsWith(key) || !e.recipeId) continue;
      const r = recipes.get(e.recipeId);
      if (r) f += recipeCost(r, ings, prices, s.enseigne).perPortion * (e.servings || s.servings);
    }
    const real = expenses.filter((x) => x.date.startsWith(key)).reduce((a, x) => a + x.amount, 0);
    return { key, forecast: f / 0.85, real };
  });
}

export interface Cheaper {
  from: Recipe;
  entry: PlanEntry;
  to: Recipe;
  saving: number;
}

/** Pour les repas les plus chers de la semaine, une alternative moins chère avec des protéines et calories proches. */
export function cheaperAlternatives(wb: WeekBudget, pool: Recipe[], ings: IngMap, prices: Map<string, PriceEntry>, s: HouseholdSettings, planIds: Set<string>): Cheaper[] {
  const sorted = [...wb.meals].sort((a, b) => b.cost - a.cost).slice(0, 4);
  const out: Cheaper[] = [];
  const used = new Set<string>();
  for (const m of sorted) {
    const n = perPortion(m.recipe, ings);
    const serv = m.entry.servings || s.servings;
    let best: { r: Recipe; cost: number } | null = null;
    for (const r of pool) {
      if (r.id === m.recipe.id || planIds.has(r.id) || used.has(r.id)) continue;
      if (!r.meals.includes('dejeuner') && !r.meals.includes('diner')) continue;
      if (!checkRecipe(r, s, ings).ok) continue;
      const nn = perPortion(r, ings);
      if (nn.prot < n.prot * 0.8 || Math.abs(nn.kcal - n.kcal) > n.kcal * 0.25) continue;
      const cost = recipeCost(r, ings, prices, s.enseigne).perPortion * serv;
      if (cost < m.cost * 0.75 && (!best || cost < best.cost)) best = { r, cost };
    }
    if (best) {
      used.add(best.r.id);
      out.push({ from: m.recipe, entry: m.entry, to: best.r, saving: m.cost - best.cost });
    }
  }
  return out;
}

/** Ingrédients pouvant être remplacés par un équivalent moins cher. */
export function cheaperIngredients(recipe: Recipe, ings: IngMap, prices: Map<string, PriceEntry>, enseigne: string) {
  const out: { from: string; to: string; saving: number }[] = [];
  for (const ri of recipe.ingredients) {
    const ing = ings.get(ri.id);
    const eq = ing?.equivalent ? ings.get(ing.equivalent) : undefined;
    if (!ing || !eq || eq.unit !== ing.unit) continue;
    const a = recipeCost({ ...recipe, ingredients: [ri] }, ings, prices, enseigne).total;
    const b = recipeCost({ ...recipe, ingredients: [{ ...ri, id: eq.id }] }, ings, prices, enseigne).total;
    if (b < a * 0.85) out.push({ from: ing.name, to: eq.name, saving: a - b });
  }
  return out;
}

export function weekOf(date: string) {
  return monday(date);
}
