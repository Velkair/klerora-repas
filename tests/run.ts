// Tests des moteurs (planning, nutrition, courses, sécurité, assistant)
import { BASE_INGREDIENTS } from '../src/data/ingredients';
import { BASE_RECIPES } from '../src/data/recipes';
import { DEFAULT_SETTINGS, type HouseholdSettings, type PlanEntry } from '../src/data/types';
import { perPortion, recipeCost, checkRecipe, recipeAllergens, isVegetarian, isVegan, forbiddenAllergens } from '../src/services/nutrition';
import { generate, varietyStats, type PlanContext } from '../src/services/planner';
import { buildList, listTotals } from '../src/services/shopping';
import { weekBudget } from '../src/services/budget';
import { ask } from '../src/services/assistant';
import { addDays, monday, today } from '../src/services/dates';
import { computeNotifs, toICS } from '../src/services/notifs';
import { findTimers } from '../src/services/timers';

let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.log('ÉCHEC :', m); } };
const ings = new Map(BASE_INGREDIENTS.map((i) => [i.id, i]));
const ids = new Set<string>();
for (const i of BASE_INGREDIENTS) { ok(!ids.has(i.id), `ingrédient en double ${i.id}`); ids.add(i.id); }
const rids = new Set<string>();
for (const r of BASE_RECIPES) {
  ok(!rids.has(r.id), `recette en double ${r.id}`); rids.add(r.id);
  for (const ri of r.ingredients) ok(ings.has(ri.id) && Number.isFinite(ri.qty) && ri.qty > 0, `${r.id}: ingrédient ${ri.id} ${ri.qty}`);
  ok(r.steps.length >= 4, `${r.id}: étapes`);
}
console.log('Recettes', BASE_RECIPES.length, '— ingrédients', BASE_INGREDIENTS.length);
const rows = BASE_RECIPES.map((r) => ({ id: r.id, ...perPortion(r, ings), cost: +recipeCost(r, ings).perPortion.toFixed(2) }));
for (const x of rows) {
  const r = BASE_RECIPES.find((y) => y.id === x.id)!;
  const main = r.meals.includes('diner');
  if (main) ok(x.kcal >= 300 && x.kcal <= 1150, `${x.id}: kcal ${x.kcal}`);
  if (main) ok(x.cost >= 0.6 && x.cost <= 7, `${x.id}: coût ${x.cost}`);
}
const sorted = [...rows].sort((a, b) => a.kcal - b.kcal);
console.log('kcal min', sorted.slice(0, 4).map((x) => `${x.id} ${x.kcal}`).join(' | '));
console.log('kcal max', sorted.slice(-4).map((x) => `${x.id} ${x.kcal}`).join(' | '));
const byCost = [...rows].sort((a, b) => a.cost - b.cost);
console.log('coût min', byCost.slice(0, 3).map((x) => `${x.id} ${x.cost}`).join(' | '), '— max', byCost.slice(-3).map((x) => `${x.id} ${x.cost}`).join(' | '));

function ctxFor(s: HouseholdSettings): PlanContext {
  return { recipes: BASE_RECIPES, ings, settings: s, ratings: new Map(), plan: new Map(), workouts: [], prices: new Map() };
}
const settings = { ...DEFAULT_SETTINGS, seed: 7 };
const ctx = ctxFor(settings);
const t0 = Date.now();
const start = today();
const year = generate(ctx, { from: start, days: 365, mode: 'fill' });
console.log('Génération 365 j :', year.length, 'repas en', Date.now() - t0, 'ms');
ok(year.length === 730, 'année complète = 730 repas');
for (const e of year) ctx.plan.set(e.id, e);
const v = varietyStats(ctx, start, 365);
console.log('Variété : recettes distinctes', v.distinct, '— répétitions < 7 j :', v.repeats7, '— cuisines', JSON.stringify(Object.fromEntries(v.cuisines)));
ok(v.repeats7 === 0, 'aucune répétition sur 7 jours');
const recMap = new Map(BASE_RECIPES.map((r) => [r.id, r]));
const weeks: number[] = [];
for (let w = 1; w < 52; w++) {
  const wk = addDays(monday(start), 7 * w);
  weeks.push(weekBudget(wk, ctx.plan, recMap, ings, new Map(), settings, []).mealsCost / 0.85);
}
const avg = weeks.reduce((a, b) => a + b, 0) / weeks.length;
console.log('Budget hebdo estimé : moy', avg.toFixed(1), 'min', Math.min(...weeks).toFixed(1), 'max', Math.max(...weeks).toFixed(1));
ok(avg <= 100 && avg >= 55, 'budget moyen dans la cible');
// saison : % de repas hors saison
const monthOf = (d: string) => Number(d.slice(5, 7));
let off = 0;
for (const e of year) { const r = recMap.get(e.recipeId!)!; const ms = r.ingredients.map((i) => ings.get(i.id)!).filter((i) => i.months); if (ms.some((i) => !i.months!.includes(monthOf(e.date)))) off++; }
console.log('Repas avec un produit hors saison :', off, `(${(off / 7.3).toFixed(1)} %)`);

// Plus aucun plat végétalien ; environ 2 repas végétariens par semaine
{
  const veganMain = BASE_RECIPES.filter((r) => r.meals.includes('diner') && isVegan(r, ings));
  ok(veganMain.length === 0, `aucun plat végétalien (${veganMain.map((r) => r.id).join(', ')})`);
  const vegs = year.filter((e) => isVegetarian(recMap.get(e.recipeId!)!, ings)).length;
  const white = year.filter((e) => recMap.get(e.recipeId!)!.protein === 'volaille').length;
  console.log(`Végétariens : ${(vegs / 52).toFixed(1)} par semaine — volaille : ${(white / 52).toFixed(1)} par semaine`);
  ok(vegs / 52 <= 3, 'environ 2 repas végétariens par semaine');
}

// Allergies et régimes
for (const s of [
  { ...settings, allergies: ['gluten', 'lait'] as any },
  { ...settings, diet: 'vegetarien' as const },
  { ...settings, diet: 'vegetarien' as const, allergies: ['arachides'] as any },
  { ...settings, intolerances: ['lactose'] as any, allergies: ['poisson', 'crustaces', 'mollusques'] as any },
  { ...settings, diet: 'sans-porc' as const, allergies: ['oeufs'] as any },
]) {
  const c = ctxFor(s);
  const plan = generate(c, { from: start, days: 56, mode: 'fill' });
  const forb = forbiddenAllergens(s);
  let bad = 0;
  for (const e of plan) {
    const r = recMap.get(e.recipeId!)!;
    if (recipeAllergens(r, ings).some((a) => forb.has(a))) bad++;
    if ((s.diet === 'vegetarien' || s.diet === 'vegan') && !isVegetarian(r, ings)) bad++;
    if (!checkRecipe(r, s, ings).ok) bad++;
  }
  for (const e of plan) c.plan.set(e.id, e);
  const vv = varietyStats(c, start, 56);
  console.log(`Profil ${s.diet} ${[...forb].join('+') || '-'} : ${plan.length} repas, ${vv.distinct} distincts, répét. ${vv.repeats7}, violations ${bad}`);
  ok(bad === 0, 'aucune violation allergie/régime');
}

// Courses
const wk = addDays(monday(start), 7);
const lines = buildList({ week: wk, plan: ctx.plan, recipes: recMap, ings, stock: [{ id: 's1', ingredientId: 'oignon', name: 'Oignon', qty: 2, unit: 'pc', place: 'placard' }, { id: 's2', ingredientId: 'oeuf', name: 'Œuf', qty: 360, unit: 'g', place: 'frigo', limit: addDays(start, -1), limitKind: 'DLC' }], checks: new Map(), manual: [], prices: new Map(), enseigne: 'E.Leclerc' });
const keys = lines.map((l) => l.key);
ok(new Set(keys).size === keys.length, 'pas de doublons');
const oignon = lines.find((l) => l.key === 'ing:oignon');
if (oignon) { ok(oignon.fromStock === Math.min(2, oignon.needed), 'stock oignon déduit'); console.log('Oignons : besoin', oignon.needed, 'stock', oignon.fromStock, 'à acheter', oignon.toBuy); }
const oeuf = lines.find((l) => l.key === 'ing:oeuf');
if (oeuf) ok(oeuf.fromStock === 0, 'oeufs périmés non déduits');
const tot = listTotals(lines);
console.log('Liste semaine :', tot.count, 'produits, total', tot.total.toFixed(2), '€');

// Recalcul après remplacement
const e0 = ctx.plan.get(`${wk}_diner`)!;
const before = buildList({ week: wk, plan: ctx.plan, recipes: recMap, ings, stock: [], checks: new Map(), manual: [], prices: new Map(), enseigne: 'x' });
const p2 = new Map(ctx.plan); p2.set(e0.id, { ...e0, recipeId: 'moules-marinieres' });
const after = buildList({ week: wk, plan: p2, recipes: recMap, ings, stock: [], checks: new Map(), manual: [], prices: new Map(), enseigne: 'x' });
ok(after.some((l) => l.key === 'ing:moules') && JSON.stringify(before) !== JSON.stringify(after), 'liste recalculée après remplacement');
// Portions
const p3 = new Map(ctx.plan); p3.set(e0.id, { ...e0, servings: 4 });
const r0 = recMap.get(e0.recipeId!)!; const ing0 = r0.ingredients[0].id;
const q2 = before.find((l) => l.key === `ing:${ing0}`)!.needed;
const q4 = buildList({ week: wk, plan: p3, recipes: recMap, ings, stock: [], checks: new Map(), manual: [], prices: new Map(), enseigne: 'x' }).find((l) => l.key === `ing:${ing0}`)!.needed;
ok(Math.abs(q4 - q2 - r0.ingredients[0].qty) < 1e-6, 'quantités adaptées au nombre de personnes');

// Stock consommé par les repas : un achat de cette semaine ne doit pas fausser la semaine suivante
{
  const ingId = recMap.get(ctx.plan.get(`${start}_diner`)!.recipeId!)!.ingredients[0].id;
  const ing = ings.get(ingId)!;
  const need1 = consumptionTest(ingId);
  function consumptionTest(id: string) { return buildList({ week: monday(start), plan: ctx.plan, recipes: recMap, ings, stock: [], checks: new Map(), manual: [], prices: new Map(), enseigne: 'x' }).find((l) => l.key === `ing:${id}`)?.needed ?? 0; }
  const stock = [{ id: 'z', ingredientId: ingId, name: ing.name, qty: need1, unit: ing.unit, place: 'frigo' as const, bought: start }];
  const now = buildList({ week: monday(start), plan: ctx.plan, recipes: recMap, ings, stock, checks: new Map(), manual: [], prices: new Map(), enseigne: 'x' }).find((l) => l.key === `ing:${ingId}`)!;
  ok(now.covered, 'acheté cette semaine : couvert');
  const nextW = buildList({ week: addDays(monday(start), 7), plan: ctx.plan, recipes: recMap, ings, stock, checks: new Map(), manual: [], prices: new Map(), enseigne: 'x' }).find((l) => l.key === `ing:${ingId}`);
  ok(!nextW || nextW.fromStock === 0, 'semaine suivante : stock déjà consommé, non déduit');
}

// Assistant
const deps = { ctx, stock: [{ id: 'a', ingredientId: 'poulet-filet', name: 'Poulet', qty: 300, unit: 'g' as const, place: 'frigo' as const, limit: addDays(start, 1), limitKind: 'DLC' as const }, { id: 'b', ingredientId: 'riz-basmati', name: 'Riz', qty: 500, unit: 'g' as const, place: 'placard' as const }], shopCount: 30, shopTotal: 70 };
for (const q of ['Remplace le dîner de mercredi', 'Fais-moi une semaine à 80 €', 'Propose cinq repas riches en protéines', "Que puis-je cuisiner avec ce que j'ai dans mon frigo ?", "Je n'aime pas ce plat, propose autre chose", 'Prépare ma liste de courses', 'Ajoute du café à la liste', "Qu'est-ce qu'on mange ce soir ?", 'propose 3 recettes végétariennes rapides', 'blabla']) {
  const r = ask(q, deps, {});
  console.log(`> ${q}\n  ${r.text.split('\n')[0].slice(0, 150)} [${r.recipes?.length ?? 0} recettes, ${r.actions?.length ?? 0} actions]`);
}
const wk80 = ask('Fais-moi une semaine prochaine à 70 €', deps, {});
console.log('  70 € →', wk80.text.slice(0, 200));
const prot = ask('Propose cinq repas riches en protéines', deps, {});
ok(prot.recipes!.length === 5 && prot.recipes!.every((r) => perPortion(r, ings).prot >= 30), 'protéines ≥ 30 g');
const alg = ask('propose 5 idées', { ...deps, ctx: { ...ctx, settings: { ...settings, allergies: ['gluten'] as any } } }, {});
ok(alg.recipes!.every((r) => !recipeAllergens(r, ings).includes('gluten')), 'assistant respecte les allergies');

// Notifications
const notifs = computeNotifs(settings, ctx.plan, recMap, ings, [], 14);
console.log('Rappels sur 14 j :', notifs.length, '— décongélation :', notifs.filter((n) => n.kind === 'thaw').length);
ok(toICS(notifs).includes('BEGIN:VALARM'), 'export calendrier');

// Minuteurs du mode cuisine
{
  const t1 = findTimers('Couvre et laisse mijoter 2 h 30 à feu très doux');
  const t2 = findTimers('Cuis les pâtes 10 min, puis ajoute 2 à 3 min de cuisson');
  ok(t1[0]?.seconds === 9000 && t2.map((t) => t.seconds).join(',') === '600,180', `minuteurs détectés (${JSON.stringify([t1, t2])})`);
  let withTimer = 0, steps = 0;
  for (const r of BASE_RECIPES) for (const st of r.steps) { steps++; if (findTimers(st).length) withTimer++; }
  console.log(`Mode cuisine : ${withTimer} étapes sur ${steps} ont un minuteur`);
}

console.log(fails ? `\n${fails} ÉCHEC(S)` : '\nTous les tests passent ✅');
process.exit(fails ? 1 : 0);
