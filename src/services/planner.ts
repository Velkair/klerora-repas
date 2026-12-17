// Planification automatique des repas sur l'année.
// La variété est un vrai critère : pas de répétition sur 7 jours glissants, rotation
// des cuisines et des protéines, saisonnalité, budget hebdomadaire et entraînements.
import type { HouseholdSettings, PlanEntry, PriceEntry, Rating, Recipe, Slot, Workout } from '../data/types';
import { addDays, diffDays, monday, month, today, weekday } from './dates';
import { checkRecipe, isVegetarian, matchesSport, perPortion, recipeCost, recipeMonths, totalTime, type IngMap } from './nutrition';

export interface PlanContext {
  recipes: Recipe[];
  ings: IngMap;
  settings: HouseholdSettings;
  ratings: Map<string, Rating>;
  plan: Map<string, PlanEntry>;
  workouts: Workout[];
  prices: Map<string, PriceEntry>;
}

export const SLOTS: Slot[] = ['dejeuner', 'diner'];
export const SLOT_LABEL: Record<Slot, string> = { dejeuner: 'Déjeuner', diner: 'Dîner' };
export const entryId = (date: string, slot: Slot) => `${date}_${slot}`;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Recettes utilisables pour les repas principaux, compatibles avec le profil. */
export function eligible(ctx: PlanContext): Recipe[] {
  return ctx.recipes.filter((r) => {
    if (!r.meals.includes('dejeuner') && !r.meals.includes('diner')) return false;
    if (ctx.ratings.get(r.id)?.disliked) return false;
    return checkRecipe(r, ctx.settings, ctx.ings).ok;
  });
}

export interface TrainingInfo {
  type: string;
  minutes: number;
  long: boolean;
}

export function trainingOn(ctx: Pick<PlanContext, 'settings' | 'workouts'>, date: string): TrainingInfo | null {
  const w = ctx.workouts.find((x) => x.date === date);
  if (w) return w;
  const t = ctx.settings.training.find((x) => x.weekday === weekday(date));
  return t ?? null;
}

interface Hist {
  date: string;
  slot: Slot;
  recipe: Recipe;
}

const RED = new Set(['boeuf', 'porc', 'agneau']);
const SEA = new Set(['poisson', 'fruits-de-mer']);

function budgetPerMeal(s: HouseholdSettings) {
  const mid = (s.budgetMin + s.budgetMax) / 2;
  // ~85 % du budget pour les déjeuners et dîners, le reste pour petits-déjeuners et basiques
  return (mid * 0.85) / 14;
}

interface Feat {
  cost: number;
  months: Set<number>;
  veg: boolean;
  kcal: number;
  prot: number;
  time: number;
  postLong: boolean;
  postTraining: boolean;
  preLong: boolean;
  likes: number;
}

/** Caractéristiques pré-calculées de chaque recette (évite de les recalculer des milliers de fois). */
function features(ctx: PlanContext): Map<string, Feat> {
  const out = new Map<string, Feat>();
  for (const r of ctx.recipes) {
    const n = perPortion(r, ctx.ings);
    out.set(r.id, {
      cost: recipeCost(r, ctx.ings, ctx.prices, ctx.settings.enseigne).perPortion,
      months: new Set(recipeMonths(r, ctx.ings)),
      veg: isVegetarian(r, ctx.ings),
      kcal: n.kcal,
      prot: n.prot,
      time: totalTime(r),
      postLong: matchesSport(r, 'apres-sortie-longue', ctx.ings),
      postTraining: matchesSport(r, 'apres-entrainement', ctx.ings),
      preLong: matchesSport(r, 'avant-sortie-longue', ctx.ings),
      likes: r.ingredients.filter((i) => ctx.settings.likes.includes(i.id)).length,
    });
  }
  return out;
}

const dayNum = (d: string) => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000);

/** État de l'historique calculé une fois par créneau (et non par recette candidate). */
interface SlotState {
  day: number;
  lastSeen: Map<string, number>;
  prev?: Recipe;
  recentCuisine: Map<string, number>; // 6 derniers repas
  fortnightCuisine: Map<string, number>; // 14 derniers repas
  redCount: number;
  seaCount: number;
  vegCount: number;
  tr: TrainingInfo | null;
  trNext: TrainingInfo | null;
}

function slotState(ctx: PlanContext, hist: Hist[], date: string, feat: Map<string, Feat>): SlotState {
  const day = dayNum(date);
  const lastSeen = new Map<string, number>();
  for (const h of hist) lastSeen.set(h.recipe.id, dayNum(h.date));
  const count = (arr: Hist[]) => {
    const m = new Map<string, number>();
    for (const h of arr) m.set(h.recipe.cuisine, (m.get(h.recipe.cuisine) ?? 0) + 1);
    return m;
  };
  let redCount = 0;
  let seaCount = 0;
  let vegCount = 0;
  for (let i = hist.length - 1; i >= 0 && i >= hist.length - 16; i--) {
    const h = hist[i];
    if (day - dayNum(h.date) >= 7) break;
    if (RED.has(h.recipe.protein)) redCount++;
    if (SEA.has(h.recipe.protein)) seaCount++;
    if (feat.get(h.recipe.id)?.veg) vegCount++;
  }
  return {
    day, lastSeen, prev: hist[hist.length - 1]?.recipe,
    recentCuisine: count(hist.slice(-6)), fortnightCuisine: count(hist.slice(-14)),
    redCount, seaCount, vegCount,
    tr: trainingOn(ctx, date), trNext: trainingOn(ctx, addDays(date, 1)),
  };
}

interface ScoreArgs {
  ctx: PlanContext;
  r: Recipe;
  date: string;
  slot: Slot;
  st: SlotState;
  usage: Map<string, number>;
  rand: () => number;
  targetCost: number;
  servings: number;
  feat: Map<string, Feat>;
  budgetWeight: number;
}

function score({ ctx, r, date, slot, st, usage, rand, targetCost, servings, feat, budgetWeight }: ScoreArgs): number {
  const { settings } = ctx;
  const f = feat.get(r.id)!;
  let s = rand() * 0.6;

  // Saison
  if (f.months.has(month(date))) s += 0.45;
  else s -= 1.1;

  // Récence (la répétition sur 7 jours est interdite avant le calcul du score)
  const last = st.lastSeen.get(r.id);
  if (last !== undefined) {
    const d = st.day - last;
    if (d < 14) s -= 0.7;
    else if (d < 28) s -= 0.3;
    else if (d < 45) s -= 0.1;
  }
  s -= (usage.get(r.id) ?? 0) * 0.04;

  // Rotation des cuisines et des protéines
  if (st.prev && st.prev.cuisine === r.cuisine) s -= 0.45;
  const sameCuisine = st.recentCuisine.get(r.cuisine) ?? 0;
  if (sameCuisine >= 2) s -= 0.35 * (sameCuisine - 1);
  const fortnight = st.fortnightCuisine.get(r.cuisine) ?? 0;
  if (fortnight > 3) s -= 0.2 * (fortnight - 3);
  if (st.prev && st.prev.protein === r.protein) s -= 0.5;
  if (RED.has(r.protein) && st.redCount >= 3) s -= 0.7;
  if (SEA.has(r.protein) && st.seaCount < 2) s += 0.35;
  // Repas végétariens : on vise le nombre choisi dans le profil (2 par semaine par défaut)
  if (settings.diet !== 'vegetarien' && settings.diet !== 'vegan') {
    const target = settings.vegPerWeek ?? 2;
    if (f.veg) s += st.vegCount < target ? 0.3 : -1.2 - 0.4 * (st.vegCount - target);
  }

  // Préférences
  const rt = ctx.ratings.get(r.id);
  if (rt?.fav) s += 0.3;
  if (rt?.stars) s += (rt.stars - 3) * 0.15;
  s += Math.min(f.likes, 2) * 0.15;
  if (settings.cuisines[r.cuisine] === 2) s += 0.3;

  // Budget
  const cost = f.cost * servings;
  if (targetCost > 0) {
    const ratio = cost / targetCost;
    if (ratio > 1) s -= Math.min(1.5 * budgetWeight, (ratio - 1) * 1.1 * budgetWeight);
    else s += (1 - ratio) * 0.15 * budgetWeight;
  }

  // Rythme : déjeuners de semaine plus rapides, dîners plus légers
  const wd = weekday(date);
  const weekend = wd === 0 || wd === 6;
  if (slot === 'dejeuner' && !weekend) s += f.time <= 30 ? 0.3 : f.time > 60 ? -0.6 : 0;
  if (!weekend && f.time > 90) s -= 0.5;
  if (slot === 'diner' && f.kcal <= 650) s += 0.15;

  // Entraînements
  if (st.tr) {
    if (st.tr.long && slot === 'dejeuner' && f.postLong) s += 0.5;
    if (slot === 'diner' && f.postTraining) s += 0.35;
  }
  if (st.trNext?.long && slot === 'diner' && f.preLong) s += 0.55;
  if (settings.diet !== 'vegan' && f.prot >= 30 && (st.tr || settings.training.length >= 3)) s += 0.1;

  return s;
}

export interface GenerateOptions {
  from: string;
  days: number;
  /** 'fill' : ne remplace que les créneaux vides ; 'regenerate' : remplace tout sauf les repas verrouillés, libres et passés. */
  mode: 'fill' | 'regenerate';
  /** Budget hebdomadaire spécifique (ex. « une semaine à 80 € »). */
  weekBudget?: number;
  servings?: number;
}

/** Génère des repas ; renvoie uniquement les entrées créées ou modifiées. */
export function generate(ctx: PlanContext, opt: GenerateOptions): PlanEntry[] {
  const pool = eligible(ctx);
  const out: PlanEntry[] = [];
  if (!pool.length) return out;
  const servings = opt.servings ?? ctx.settings.servings;
  const recipesById = new Map(ctx.recipes.map((r) => [r.id, r]));
  const feat = features(ctx);
  const costOf = (r: Recipe) => feat.get(r.id)?.cost ?? 0;
  const budgetWeight = opt.weekBudget ? 3 : 1.7;

  // Historique des 30 jours qui précèdent
  const hist: Hist[] = [];
  const usage = new Map<string, number>();
  const push = (date: string, slot: Slot, recipeId?: string) => {
    const r = recipeId ? recipesById.get(recipeId) : undefined;
    if (!r) return;
    hist.push({ date, slot, recipe: r });
    usage.set(r.id, (usage.get(r.id) ?? 0) + 1);
  };
  for (let i = 30; i >= 1; i--) {
    const d = addDays(opt.from, -i);
    for (const slot of SLOTS) push(d, slot, ctx.plan.get(entryId(d, slot))?.recipeId);
  }

  const todayS = today();
  let weekKey = '';
  let weekSpent = 0;
  let weekLeft = 14;
  const perMeal = opt.weekBudget ? (opt.weekBudget * 0.85) / 14 : budgetPerMeal(ctx.settings);
  const weekTotal = perMeal * 14 * (servings / Math.max(1, ctx.settings.servings));

  for (let i = 0; i < opt.days; i++) {
    const date = addDays(opt.from, i);
    const wk = monday(date);
    if (wk !== weekKey) {
      weekKey = wk;
      weekSpent = 0;
      weekLeft = 14;
      // Repas déjà fixés de la semaine (avant `from` ou conservés) : comptés dans le budget
      for (let j = 0; j < 7; j++) {
        const d = addDays(wk, j);
        if (d >= date) break;
        for (const slot of SLOTS) {
          const e = ctx.plan.get(entryId(d, slot));
          const r = e?.recipeId ? recipesById.get(e.recipeId) : undefined;
          if (r) weekSpent += costOf(r) * (e!.servings || servings);
          weekLeft--;
        }
      }
    }
    for (const slot of SLOTS) {
      const id = entryId(date, slot);
      const existing = ctx.plan.get(id);
      const keep = date < todayS || existing?.locked || existing?.free || (opt.mode === 'fill' && existing?.recipeId);
      if (keep) {
        const r = existing?.recipeId ? recipesById.get(existing.recipeId) : undefined;
        if (r) {
          push(date, slot, r.id);
          weekSpent += costOf(r) * (existing!.servings || servings);
        }
        weekLeft--;
        continue;
      }
      const rand = rng(hash(`${ctx.settings.seed}|${id}`));
      const target = weekLeft > 0 ? Math.max(1, (weekTotal - weekSpent) / weekLeft) : perMeal;
      // Interdit : même recette dans les 7 derniers jours
      const st = slotState(ctx, hist, date, feat);
      const banned = new Set<string>();
      for (const [rid, d] of st.lastSeen) if (st.day - d < 7) banned.add(rid);
      let candidates = pool.filter((r) => !banned.has(r.id));
      if (!candidates.length) candidates = pool;
      let best: Recipe | null = null;
      let bestScore = -Infinity;
      for (const r of candidates) {
        const sc = score({ ctx, r, date, slot, st, usage, rand, targetCost: target, servings, feat, budgetWeight });
        if (sc > bestScore) {
          bestScore = sc;
          best = r;
        }
      }
      if (!best) continue;
      const entry: PlanEntry = { id, date, slot, recipeId: best.id, servings: existing?.servings ?? servings };
      out.push(entry);
      push(date, slot, best.id);
      weekSpent += costOf(best) * entry.servings;
      weekLeft--;
    }
  }
  return out;
}

/** Meilleures alternatives pour remplacer un repas. */
export function suggestions(ctx: PlanContext, date: string, slot: Slot, n = 6, filter?: (r: Recipe) => boolean): Recipe[] {
  const pool = eligible(ctx).filter((r) => (filter ? filter(r) : true));
  const feat = features(ctx);
  const current = ctx.plan.get(entryId(date, slot))?.recipeId;
  const recipesById = new Map(ctx.recipes.map((r) => [r.id, r]));
  const hist: Hist[] = [];
  const usage = new Map<string, number>();
  for (let i = 21; i >= -7; i--) {
    const d = addDays(date, -i);
    for (const s of SLOTS) {
      if (d === date && s === slot) continue;
      const rid = ctx.plan.get(entryId(d, s))?.recipeId;
      const r = rid ? recipesById.get(rid) : undefined;
      if (r && i > 0) hist.push({ date: d, slot: s, recipe: r });
      if (r) usage.set(r.id, (usage.get(r.id) ?? 0) + 1);
    }
  }
  const near = new Set<string>();
  for (let i = -6; i <= 6; i++) {
    const d = addDays(date, i);
    for (const s of SLOTS) {
      if (d === date && s === slot) continue;
      const rid = ctx.plan.get(entryId(d, s))?.recipeId;
      if (rid) near.add(rid);
    }
  }
  const rand = rng(hash(`${date}|${slot}|${Date.now() >> 16}`));
  const servings = ctx.plan.get(entryId(date, slot))?.servings ?? ctx.settings.servings;
  const st = slotState(ctx, hist, date, feat);
  return pool
    .filter((r) => r.id !== current && !near.has(r.id))
    .map((r) => ({ r, s: score({ ctx, r, date, slot, st, usage, rand, targetCost: budgetPerMeal(ctx.settings) * (servings / Math.max(1, ctx.settings.servings)), servings, feat, budgetWeight: 1 }) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.r);
}

/** Indicateurs de variété sur une période. */
export function varietyStats(ctx: PlanContext, from: string, days: number) {
  const ids: string[] = [];
  const cuisines = new Map<string, number>();
  let repeats7 = 0;
  const lastSeen = new Map<string, string>();
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    for (const s of SLOTS) {
      const e = ctx.plan.get(entryId(d, s));
      if (!e?.recipeId) continue;
      const r = ctx.recipes.find((x) => x.id === e.recipeId);
      if (!r) continue;
      ids.push(r.id);
      cuisines.set(r.cuisine, (cuisines.get(r.cuisine) ?? 0) + 1);
      const prev = lastSeen.get(r.id);
      if (prev && diffDays(d, prev) < 7) repeats7++;
      lastSeen.set(r.id, d);
    }
  }
  return { meals: ids.length, distinct: new Set(ids).size, cuisines, repeats7 };
}
