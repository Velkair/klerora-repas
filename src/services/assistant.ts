// Assistant intégré : comprend des demandes en français et agit sur le planning,
// les recettes, les stocks et la liste de courses. Fonctionne hors connexion,
// gratuitement, et passe toujours par les mêmes règles de sécurité (allergies,
// intolérances, régime, aliments détestés) que le planning.
import { CUISINES, type PlanEntry, type Recipe, type Slot } from '../data/types';
import { addDays, longDate, monday, today, weekday } from './dates';
import { checkRecipe, euros, FILTERS, matchesFilter, matchesSport, perPortion, recipeCost, SPORT_CATS, totalTime, type Filter, type SportCat } from './nutrition';
import { eligible, entryId, generate, SLOT_LABEL, suggestions, type PlanContext } from './planner';
import { cookWithStock } from './stock';
import type { StockItem } from '../data/types';

export type AssistantAction =
  | { kind: 'replace'; date: string; slot: Slot; recipeId: string; label: string }
  | { kind: 'applyPlan'; entries: PlanEntry[]; label: string }
  | { kind: 'navigate'; to: string; label: string }
  | { kind: 'addShop'; name: string; label: string }
  | { kind: 'dislike'; recipeId: string; label: string };

export interface AssistantReply {
  text: string;
  recipes?: Recipe[];
  actions?: AssistantAction[];
  /** Repas concerné (pour « je n'aime pas ce plat » au message suivant). */
  focus?: { date: string; slot: Slot };
}

export interface AssistantMemory {
  focus?: { date: string; slot: Slot };
}

export function norm(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();
}

const DAY_WORDS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const NUMBERS: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10 };

/** Trouve la date et le créneau évoqués dans la phrase. */
export function parseWhen(t: string, ref = today()): { date?: string; slot?: Slot } {
  let date: string | undefined;
  let slot: Slot | undefined;
  if (/\b(ce soir)\b/.test(t)) { date = ref; slot = 'diner'; }
  if (/\b(ce midi)\b/.test(t)) { date = ref; slot = 'dejeuner'; }
  if (/\baujourd hui\b/.test(t)) date = ref;
  if (/\bapres[- ]demain\b/.test(t)) date = addDays(ref, 2);
  else if (/\bdemain\b/.test(t)) date = addDays(ref, 1);
  if (/\bhier\b/.test(t)) date = addDays(ref, -1);
  const prochain = /prochain/.test(t);
  DAY_WORDS.forEach((w, i) => {
    if (new RegExp(`\\b${w}\\b`).test(t)) {
      let d = ref;
      for (let k = 0; k < 7; k++) {
        if (weekday(d) === i) break;
        d = addDays(d, 1);
      }
      if (prochain && d === ref) d = addDays(d, 7);
      else if (prochain && monday(d) === monday(ref)) d = addDays(d, 7);
      date = d;
    }
  });
  if (/\b(dejeuner|midi|dej)\b/.test(t)) slot = 'dejeuner';
  if (/\b(diner|soir|souper)\b/.test(t)) slot = 'diner';
  return { date, slot };
}

function parseCount(t: string, def = 5): number {
  const m = t.match(/\b(\d{1,2})\b/);
  if (m) return Math.min(12, Math.max(1, Number(m[1])));
  for (const [w, n] of Object.entries(NUMBERS)) if (new RegExp(`\\b${w}\\b`).test(t)) return n;
  return def;
}

function findRecipeByName(t: string, recipes: Recipe[]): Recipe | undefined {
  let best: { r: Recipe; score: number } | undefined;
  for (const r of recipes) {
    const words = norm(r.name).split(' ').filter((w) => w.length > 3);
    const score = words.filter((w) => t.includes(w)).length / Math.max(1, words.length);
    if (score >= 0.5 && (!best || score > best.score)) best = { r, score };
  }
  return best?.r;
}

function whenLabel(date: string, slot: Slot) {
  return `${SLOT_LABEL[slot].toLowerCase()} ${date === today() ? "d'aujourd'hui" : `de ${longDate(date)}`}`;
}

export interface AssistantDeps {
  ctx: PlanContext;
  stock: StockItem[];
  shopCount: number;
  shopTotal: number;
}

export function ask(input: string, deps: AssistantDeps, mem: AssistantMemory): AssistantReply {
  const t = norm(input);
  const { ctx } = deps;
  const ref = today();
  const recipesById = new Map(ctx.recipes.map((r) => [r.id, r]));

  if (!t) return help();

  // 1) « Je n'aime pas ce plat »
  if (/(n aime pas|aime pas|pas aime|deteste|plus jamais|beurk)/.test(t)) {
    const named = findRecipeByName(t, ctx.recipes);
    let focus = mem.focus;
    const w = parseWhen(t, ref);
    if (w.date) focus = { date: w.date, slot: w.slot ?? 'diner' };
    if (!focus && !named) focus = nextMeal(ctx, ref);
    const entry = focus ? ctx.plan.get(entryId(focus.date, focus.slot)) : undefined;
    const r = named ?? (entry?.recipeId ? recipesById.get(entry.recipeId) : undefined);
    if (!r) return { text: "Je n'ai pas trouvé le plat dont tu parles. Dis-moi par exemple : « Je n'aime pas le dîner de mercredi »." };
    const target = focus && entry?.recipeId === r.id ? focus : findEntryOf(ctx, r.id, ref);
    const alts = target ? suggestions({ ...ctx, ratings: new Map([...ctx.ratings, [r.id, { id: r.id, disliked: true }]]) }, target.date, target.slot, 4) : [];
    const actions: AssistantAction[] = [{ kind: 'dislike', recipeId: r.id, label: `Ne plus proposer « ${r.name} »` }];
    if (target) alts.forEach((a) => actions.push({ kind: 'replace', date: target.date, slot: target.slot, recipeId: a.id, label: `Remplacer par ${a.name}` }));
    return {
      text: target
        ? `Compris. « ${r.name} » ne sera plus proposé si tu confirmes. Voici d'autres idées pour le ${whenLabel(target.date, target.slot)} :`
        : `Compris. Je peux retirer « ${r.name} » des propositions futures.`,
      recipes: alts, actions, focus: target,
    };
  }

  // 2) Remplacer un repas
  if (/(remplac|change|autre chose|modifi|propose autre)/.test(t) && !/semaine/.test(t)) {
    const w = parseWhen(t, ref);
    const date = w.date ?? mem.focus?.date ?? ref;
    const slot = w.slot ?? mem.focus?.slot ?? 'diner';
    const alts = suggestions(ctx, date, slot, 4);
    if (!alts.length) return { text: "Je n'ai pas trouvé d'autre recette compatible avec ton profil pour ce repas. Tu peux élargir les cuisines ou le régime dans le Profil." };
    const cur = ctx.plan.get(entryId(date, slot));
    const curR = cur?.recipeId ? recipesById.get(cur.recipeId) : undefined;
    return {
      text: `${curR ? `Actuellement : « ${curR.name} ». ` : ''}Voici 4 idées pour le ${whenLabel(date, slot)}${w.slot ? '' : ' (je suppose le dîner, précise « midi » sinon)'} :`,
      recipes: alts,
      actions: alts.map((a) => ({ kind: 'replace' as const, date, slot, recipeId: a.id, label: `Choisir ${a.name}` })),
      focus: { date, slot },
    };
  }

  // 3) Une semaine à X €
  const budget = t.match(/(\d+(?:[.,]\d+)?)\s*(€|e\b|eur|euros?)/);
  if (/semaine/.test(t) && budget) {
    const amount = Number(budget[1].replace(',', '.'));
    const nextWeek = /prochaine|suivante/.test(t) || weekday(ref) === 0;
    const from = nextWeek ? addDays(monday(ref), 7) : ref;
    const end = addDays(monday(from), 6);
    const days = Math.max(1, Math.round((new Date(end).getTime() - new Date(from).getTime()) / 86_400_000) + 1);
    const entries = generate(ctx, { from, days, mode: 'regenerate', weekBudget: amount });
    const cost = entries.reduce((a, e) => {
      const r = recipesById.get(e.recipeId!);
      return a + (r ? recipeCost(r, ctx.ings, ctx.prices, ctx.settings.enseigne).perPortion * e.servings : 0);
    }, 0);
    const full = cost / 0.85;
    const ok = full <= amount * 1.03;
    return {
      text: `Voici une proposition pour la semaine ${nextWeek ? 'prochaine' : 'en cours'} (${entries.length} repas) : coût estimé des repas ${euros(cost)}, soit environ ${euros(full)} avec petits-déjeuners et basiques. ${ok ? `C'est dans ton objectif de ${euros(amount, 0)}.` : `C'est un peu au-dessus de ${euros(amount, 0)} : avec ton profil, c'est le plus économique que je trouve sans sacrifier l'équilibre.`} Les repas verrouillés et les repas libres sont conservés.`,
      recipes: entries.map((e) => recipesById.get(e.recipeId!)!).filter(Boolean),
      actions: [{ kind: 'applyPlan', entries, label: 'Appliquer ce planning' }],
    };
  }

  // 4) Que cuisiner avec mon frigo ?
  if (/(frigo|stock|placard|congel|ce que j ai|avec ce qu|restes?)/.test(t) && !/ajout/.test(t)) {
    const usable = deps.stock.filter((s) => s.ingredientId);
    if (!usable.length) {
      return { text: "Ton stock est vide pour l'instant. Ajoute ce que tu as dans le frigo, le congélateur et les placards, et je te dirai quoi cuisiner.", actions: [{ kind: 'navigate', to: 'stocks', label: 'Ouvrir mes stocks' }] };
    }
    const sug = cookWithStock(eligible(ctx), deps.stock, ctx.ings, () => true).slice(0, 5);
    if (!sug.length) return { text: "Aucune recette compatible n'utilise tes produits actuels. Essaie d'ajouter quelques produits de base au stock." };
    const text = sug.map((s) => `• ${s.recipe.name} — tu as ${s.have.length}/${s.have.length + s.missing.length} ingrédients${s.missing.length ? ` (manque : ${s.missing.slice(0, 3).join(', ')}${s.missing.length > 3 ? '…' : ''})` : ''}`).join('\n');
    return { text: `Avec ce que tu as (en priorité les produits qui arrivent à échéance) :\n${text}`, recipes: sug.map((s) => s.recipe) };
  }

  // 5) Liste de courses
  if (/(course|liste)/.test(t) && !/ajout/.test(t)) {
    return {
      text: deps.shopCount
        ? `Ta liste de la semaine est prête : ${deps.shopCount} produits, environ ${euros(deps.shopTotal)} (estimation). Elle se recalcule toute seule quand tu changes un repas.`
        : "Ta liste de la semaine est vide : planifie d'abord quelques repas.",
      actions: [{ kind: 'navigate', to: 'courses', label: 'Ouvrir la liste de courses' }],
    };
  }

  // 6) Ajouter un produit à la liste
  const add = t.match(/ajout\w*\s+(?:du |de la |des |de l |un |une |le |la |les )?(.+?)\s+(?:a|dans|sur) (?:la |ma )?liste/);
  if (add) {
    const raw = input.trim().replace(/^ajoute[rz]?\s+/i, '').replace(/\s+(à|a|dans|sur)\s+(la |ma )?liste.*$/i, '').trim();
    const stripped = raw.replace(/^(du|de la|des|de l'|de l’|un|une|le|la|les|l'|l’)\s*/i, '').trim();
    const name = stripped.charAt(0).toUpperCase() + stripped.slice(1);
    return { text: `J'ajoute « ${name} » à la liste de courses de la semaine ?`, actions: [{ kind: 'addShop', name, label: `Ajouter « ${name} »` }] };
  }

  // 7) Qu'est-ce qu'on mange ?
  if (/(on mange|au menu|menu|quoi manger|qu est ce qu)/.test(t)) {
    const w = parseWhen(t, ref);
    const date = w.date ?? ref;
    const slots: Slot[] = w.slot ? [w.slot] : ['dejeuner', 'diner'];
    const parts = slots.map((s) => {
      const e = ctx.plan.get(entryId(date, s));
      const r = e?.recipeId ? recipesById.get(e.recipeId) : undefined;
      return `${SLOT_LABEL[s]} : ${r ? r.name : e?.free ?? 'rien de prévu'}`;
    });
    const rs = slots.map((s) => ctx.plan.get(entryId(date, s))?.recipeId).filter(Boolean).map((id) => recipesById.get(id!)!).filter(Boolean);
    return { text: `${date === ref ? "Aujourd'hui" : longDate(date)} :\n${parts.join('\n')}`, recipes: rs, focus: { date, slot: slots[slots.length - 1] } };
  }

  // 8) Propose N repas …
  if (/(propos|idee|suggere|donne|trouve|cherche|recette)/.test(t)) {
    const n = parseCount(t);
    const filters: Filter[] = [];
    const sport: SportCat[] = [];
    if (/protei/.test(t)) filters.push('proteine');
    if (/vege|sans viande/.test(t)) filters.push('vegetarien');
    if (/rapide|vite|presse/.test(t)) filters.push('rapide');
    if (/leger|light/.test(t)) filters.push('leger');
    if (/econom|pas cher|petit budget/.test(t)) filters.push('economique');
    if (/gourmand|reconfort/.test(t)) filters.push('gourmand');
    if (/famil|enfant/.test(t)) filters.push('familial');
    if (/saison/.test(t)) filters.push('saison');
    if (/batch|avance|congel/.test(t)) filters.push('batch');
    if (/recup/.test(t)) sport.push('recuperation');
    if (/avant (l |un |mon )?(entrainement|seance|sport)/.test(t)) sport.push('avant-entrainement');
    if (/apres (l |un |mon )?(entrainement|seance|sport)/.test(t)) sport.push('apres-entrainement');
    if (/sortie longue|marathon|trail/.test(t)) sport.push(/apres/.test(t) ? 'apres-sortie-longue' : 'avant-sortie-longue');
    if (/petit[- ]?dej/.test(t)) sport.push('petitdej-sportif');
    if (/collation|snack|en-cas|encas/.test(t)) sport.push('collation');
    const cuisine = CUISINES.find((c) => t.includes(norm(c.label).slice(0, 6)));
    const month = Number(ref.slice(5, 7));
    const snackWanted = sport.includes('petitdej-sportif') || sport.includes('collation');
    const pool = (snackWanted ? ctx.recipes.filter((r) => checkRecipe(r, ctx.settings, ctx.ings).ok && !ctx.ratings.get(r.id)?.disliked) : eligible(ctx))
      .filter((r) => filters.every((f) => matchesFilter(r, f, ctx.ings, month)))
      .filter((r) => sport.every((c) => matchesSport(r, c, ctx.ings)))
      .filter((r) => !cuisine || r.cuisine === cuisine.id);
    if (!pool.length) return { text: 'Aucune recette compatible avec ton profil ne correspond à tous ces critères. Essaie avec moins de critères.' };
    const sorted = [...pool].sort((a, b) => {
      if (filters.includes('proteine') || sport.length) return perPortion(b, ctx.ings).prot - perPortion(a, ctx.ings).prot;
      if (filters.includes('rapide')) return totalTime(a) - totalTime(b);
      if (filters.includes('economique')) return recipeCost(a, ctx.ings).perPortion - recipeCost(b, ctx.ings).perPortion;
      return 0;
    });
    // Un peu de hasard parmi les meilleurs pour varier
    const top = sorted.slice(0, Math.max(n * 2, n));
    const seed = Date.now();
    const picked = top.map((r, i) => ({ r, k: ((seed >> (i % 16)) ^ (i * 2654435761)) % 1000 })).sort((a, b) => a.k - b.k).slice(0, n).map((x) => x.r);
    const crit = [...filters.map((f) => FILTERS.find((x) => x.id === f)!.label.toLowerCase()), ...sport.map((c) => SPORT_CATS.find((x) => x.id === c)!.label.toLowerCase()), ...(cuisine ? [cuisine.label.toLowerCase()] : [])];
    return { text: `Voici ${picked.length} idée${picked.length > 1 ? 's' : ''}${crit.length ? ` (${crit.join(', ')})` : ''}, toutes compatibles avec ton profil :`, recipes: picked };
  }

  return help();
}

function nextMeal(ctx: PlanContext, ref: string): { date: string; slot: Slot } | undefined {
  const h = new Date().getHours();
  const order: { date: string; slot: Slot }[] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(ref, i);
    for (const s of ['dejeuner', 'diner'] as Slot[]) {
      if (i === 0 && s === 'dejeuner' && h >= 15) continue;
      order.push({ date: d, slot: s });
    }
  }
  return order.find((o) => ctx.plan.get(entryId(o.date, o.slot))?.recipeId);
}

function findEntryOf(ctx: PlanContext, recipeId: string, ref: string): { date: string; slot: Slot } | undefined {
  for (let i = 0; i < 14; i++) {
    const d = addDays(ref, i);
    for (const s of ['dejeuner', 'diner'] as Slot[]) if (ctx.plan.get(entryId(d, s))?.recipeId === recipeId) return { date: d, slot: s };
  }
  return undefined;
}

export function help(): AssistantReply {
  return {
    text: "Je peux t'aider à organiser vos repas. Essaie par exemple :\n• « Remplace le dîner de mercredi »\n• « Fais-moi une semaine à 80 € »\n• « Propose cinq repas riches en protéines »\n• « Que puis-je cuisiner avec ce que j'ai dans mon frigo ? »\n• « Je n'aime pas ce plat, propose autre chose »\n• « Prépare ma liste de courses »\n• « Ajoute du café à la liste »\n• « Qu'est-ce qu'on mange ce soir ? »",
  };
}

export const EXAMPLES = [
  'Remplace le dîner de mercredi',
  'Fais-moi une semaine à 80 €',
  'Propose cinq repas riches en protéines',
  "Que puis-je cuisiner avec ce que j'ai dans mon frigo ?",
  "Je n'aime pas ce plat, propose autre chose",
  'Prépare ma liste de courses',
];
