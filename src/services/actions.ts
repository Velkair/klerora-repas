// Actions métier utilisées par les écrans (toutes passent par le magasin synchronisé).
import { getData, put, putMany, remove, removeMany, uid, updateSettings } from '../data/store';
import type { Expense, PlanEntry, Rating, Recipe, ScheduledNotif, Slot, StockItem, Unit } from '../data/types';
import { addDays, monday, today } from './dates';
import { generate, entryId } from './planner';
import { purchasedToStock, type ShopLine } from './shopping';
import { leftoverLimit } from './stock';

export function setMeal(date: string, slot: Slot, recipeId: string) {
  const d = getData();
  const cur = d.plan.get(entryId(date, slot));
  return put('plan', { id: entryId(date, slot), date, slot, recipeId, servings: cur?.servings ?? d.settings.servings, locked: cur?.locked });
}

export function setFree(date: string, slot: Slot, text: string) {
  const d = getData();
  const cur = d.plan.get(entryId(date, slot));
  return put('plan', { id: entryId(date, slot), date, slot, free: text.trim() || 'Repas libre', servings: cur?.servings ?? d.settings.servings, locked: true });
}

export function clearMeal(date: string, slot: Slot) {
  return remove('plan', entryId(date, slot));
}

export function setServings(date: string, slot: Slot, servings: number) {
  const cur = getData().plan.get(entryId(date, slot));
  if (cur) return put('plan', { ...cur, servings });
}

export function toggleLock(date: string, slot: Slot) {
  const cur = getData().plan.get(entryId(date, slot));
  if (cur) return put('plan', { ...cur, locked: !cur.locked });
}

/** Déplace un repas ; si la case d'arrivée est occupée, les deux repas sont échangés. */
export async function moveMeal(from: { date: string; slot: Slot }, to: { date: string; slot: Slot }) {
  const d = getData();
  const a = d.plan.get(entryId(from.date, from.slot));
  const b = d.plan.get(entryId(to.date, to.slot));
  if (!a) return;
  const writes: PlanEntry[] = [{ ...a, id: entryId(to.date, to.slot), date: to.date, slot: to.slot }];
  if (b) writes.push({ ...b, id: entryId(from.date, from.slot), date: from.date, slot: from.slot });
  await putMany('plan', writes);
  if (!b) await remove('plan', entryId(from.date, from.slot));
}

export function applyEntries(entries: PlanEntry[]) {
  return putMany('plan', entries);
}

/** Planifie ou replanifie une période. */
export function planRange(from: string, days: number, mode: 'fill' | 'regenerate', weekBudget?: number) {
  const d = getData();
  const entries = generate(d.ctx, { from, days, mode, weekBudget });
  return putMany('plan', entries).then(() => entries.length);
}

/** Planifie l'année entière à partir d'aujourd'hui (ne touche pas aux repas déjà prévus). */
export async function planYear() {
  const d = getData();
  const start = d.settings.planStart && d.settings.planStart <= today() ? d.settings.planStart : today();
  if (!d.settings.planStart) await updateSettings({ planStart: monday(today()) });
  const from = today() > start ? today() : start;
  const days = 365 - Math.max(0, Math.round((Date.parse(from) - Date.parse(start)) / 86_400_000));
  return planRange(from, Math.max(days, 7), 'fill');
}

export function rate(recipeId: string, patch: Partial<Rating>) {
  const cur = getData().ratings.get(recipeId) ?? { id: recipeId };
  return put('ratings', { ...cur, ...patch, id: recipeId });
}

/** « Je n'aime pas » : la recette n'est plus proposée, et elle est retirée des repas futurs non verrouillés. */
export async function dislike(recipeId: string) {
  await rate(recipeId, { disliked: true, fav: false });
  const d = getData();
  const t = today();
  const future = [...d.plan.values()].filter((e) => e.recipeId === recipeId && e.date >= t && !e.locked);
  for (const e of future) {
    const [rep] = generate(d.ctx, { from: e.date, days: 1, mode: 'regenerate' }).filter((x) => x.slot === e.slot);
    if (rep) await put('plan', rep);
  }
  return future.length;
}

// ---------- Recettes ----------

export function saveRecipe(r: Recipe) {
  return put('recipes', { ...r, custom: true });
}

export function deleteRecipe(r: Recipe) {
  if (r.baseId || r.custom) {
    // Variante ou création du foyer : suppression ; une variante fait réapparaître la recette d'origine
    return remove('recipes', r.id);
  }
  return put('recipes', { ...r, hidden: true });
}

export function setPhoto(recipeId: string, data: string | null) {
  return data ? put('photos', { id: recipeId, data }) : remove('photos', recipeId);
}

// ---------- Courses ----------

export const checkKey = (week: string, key: string) => `${week}|${key}`;

export function toggleCheck(week: string, line: ShopLine) {
  if (line.manual) return put('shopManual', { ...line.manual, checked: !line.manual.checked });
  const id = checkKey(week, line.key);
  const cur = getData().shopChecks.get(id);
  return put('shopChecks', { id, checked: !cur?.checked, removed: cur?.removed });
}

export function removeLine(week: string, line: ShopLine) {
  if (line.manual) return remove('shopManual', line.manual.id);
  const id = checkKey(week, line.key);
  return put('shopChecks', { id, removed: true });
}

export function restoreRemoved(week: string) {
  const ids = [...getData().shopChecks.values()].filter((c) => c.id.startsWith(`${week}|`) && c.removed).map((c) => c.id);
  return removeMany('shopChecks', ids);
}

export function addManual(week: string, name: string, rayon: ShopLine['rayon'], qty?: string) {
  return put('shopManual', { id: uid('m'), week, name: name.trim(), qty: qty?.trim() || undefined, rayon });
}

/** Fin des courses : dépense réelle enregistrée, produits achetés ajoutés au stock. */
export async function finishShopping(week: string, lines: ShopLine[], amount: number | null, enseigne: string, addToStock: boolean) {
  const t = today();
  if (amount && amount > 0) await put('expenses', { id: uid('e'), date: t, amount, enseigne, note: 'Courses de la semaine' });
  if (addToStock) {
    const items = purchasedToStock(lines, t).map((s) => ({ ...s, id: uid('s') }) as StockItem);
    await putMany('stock', items);
  }
  // Les cases cochées restent ; rien d'autre à faire
  return week;
}

// ---------- Stocks ----------

export function saveStock(s: Omit<StockItem, 'id'> & { id?: string }) {
  return put('stock', { ...s, id: s.id ?? uid('s') } as StockItem);
}

export function deleteStock(id: string) {
  return remove('stock', id);
}

export function addLeftover(recipe: Recipe, cooked: string, portions: number, place: 'frigo' | 'congelateur') {
  const d = getData();
  const limit = place === 'congelateur' ? addDays(cooked, 90) : leftoverLimit(cooked, recipe, d.ings);
  return put('stock', {
    id: uid('r'), name: `Reste : ${recipe.name}`, qty: portions, unit: 'pc' as Unit, place, bought: cooked,
    limit, limitKind: 'DLC', leftover: true, recipeId: recipe.id,
  });
}

// ---------- Budget ----------

export function saveExpense(e: Omit<Expense, 'id'> & { id?: string }) {
  return put('expenses', { ...e, id: e.id ?? uid('e') } as Expense);
}

export function deleteExpense(id: string) {
  return remove('expenses', id);
}

export function setRealPrice(ingredientId: string, enseigne: string, price: number) {
  return put('prices', { id: `${ingredientId}|${enseigne}`, ingredientId, enseigne, price, date: today() });
}

export function clearRealPrice(ingredientId: string, enseigne: string) {
  return remove('prices', `${ingredientId}|${enseigne}`);
}

// ---------- Rappels planifiés (pour les notifications push) ----------

let lastSig = '';
/** Écrit les rappels à venir s'ils ont changé ; supprime ceux qui ne sont plus d'actualité. */
export async function syncNotifs(next: ScheduledNotif[]) {
  const sig = next.map((n) => `${n.id}|${n.at}|${n.body}`).join('\n');
  if (sig === lastSig) return;
  lastSig = sig;
  const d = getData();
  const cur = new Map(d.notifs.map((n) => [n.id, n]));
  const changed = next.filter((n) => {
    const c = cur.get(n.id);
    return !c || c.at !== n.at || c.body !== n.body || c.title !== n.title;
  });
  const keep = new Set(next.map((n) => n.id));
  const now = Date.now();
  const stale = d.notifs.filter((n) => !keep.has(n.id) && (Date.parse(n.at) > now || Date.parse(n.at) < now - 2 * 86_400_000)).map((n) => n.id);
  if (changed.length) await putMany('notifs', changed);
  if (stale.length) await removeMany('notifs', stale);
}
