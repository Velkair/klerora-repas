// Rappels : préparation des repas, courses, décongélation, produits qui expirent,
// planification de la semaine. Ils sont calculés ici, affichés dans l'app,
// envoyés en notification push (si activée) et exportables vers le Calendrier iPhone.
import type { HouseholdSettings, PlanEntry, Recipe, ScheduledNotif, StockItem } from '../data/types';
import { addDays, nextWeekday, today, weekday } from './dates';
import type { IngMap } from './nutrition';
import { SLOTS, entryId } from './planner';
import { freshness } from './stock';

function at(date: string, time: string): string {
  const [h, m] = time.split(':').map(Number);
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(y, mo - 1, d, h, m, 0).toISOString();
}

/** Ingrédients d'une recette à sortir du congélateur la veille. */
export function thawNeeds(r: Recipe, ings: IngMap, stock: StockItem[]): string[] {
  const out: string[] = [];
  for (const ri of r.ingredients) {
    const ing = ings.get(ri.id);
    if (!ing) continue;
    const frozenProtein = ing.rayon === 'surgeles' && (ing.kind === 'poisson' || ing.kind === 'volaille' || ing.kind === 'boeuf' || ing.kind === 'porc');
    const inFreezer = stock.some((s) => s.ingredientId === ing.id && s.place === 'congelateur' && ['viandes', 'poissons', 'surgeles'].includes(ing.rayon) && ing.kind !== 'vegetal');
    if (frozenProtein || inFreezer) out.push(ing.name);
  }
  return out;
}

export function computeNotifs(s: HouseholdSettings, plan: Map<string, PlanEntry>, recipes: Map<string, Recipe>, ings: IngMap, stock: StockItem[], days = 14): ScheduledNotif[] {
  const n = s.notifs;
  if (!n.enabled) return [];
  const out: ScheduledNotif[] = [];
  const start = today();
  for (let i = 0; i < days; i++) {
    const d = addDays(start, i);
    for (const slot of SLOTS) {
      const e = plan.get(entryId(d, slot));
      const r = e?.recipeId ? recipes.get(e.recipeId) : undefined;
      if (!r) continue;
      if (n.prep) {
        const total = r.prep + r.cook;
        out.push({
          id: `prep_${d}_${slot}`, kind: 'prep', at: at(d, slot === 'dejeuner' ? n.prepLunch : n.prepDinner),
          title: slot === 'dejeuner' ? 'Au menu ce midi' : 'Au menu ce soir',
          body: `${r.name} — environ ${total} min de préparation.`,
        });
      }
      if (n.thaw) {
        const items = thawNeeds(r, ings, stock);
        if (items.length) {
          out.push({
            id: `thaw_${d}_${slot}`, kind: 'thaw', at: at(addDays(d, -1), '20:00'),
            title: 'Décongélation pour demain',
            body: `Sors du congélateur et place au réfrigérateur : ${items.join(', ')} (pour « ${r.name} »).`,
          });
        }
      }
    }
  }
  if (n.shopping) {
    for (let w = 0; w < 2; w++) {
      const d = nextWeekday(addDays(start, w * 7), n.shoppingDay);
      out.push({ id: `shop_${d}`, kind: 'shopping', at: at(d, n.shoppingTime), title: 'Jour de courses', body: 'Ta liste de courses de la semaine est prête dans Klerora - Repas.' });
    }
  }
  if (n.planning) {
    for (let w = 0; w < 2; w++) {
      const d = nextWeekday(addDays(start, w * 7), n.planningDay);
      out.push({ id: `plan_${d}`, kind: 'planning', at: at(d, n.planningTime), title: 'Planning de la semaine', body: 'Jette un œil aux repas de la semaine prochaine et ajuste si besoin.' });
    }
  }
  if (n.expiry) {
    for (const it of stock) {
      if (!it.limit || it.limitKind === 'DDM') continue;
      const f = freshness(it);
      if (f.level === 'expired') continue;
      const day = addDays(it.limit, -1) >= start ? addDays(it.limit, -1) : it.limit;
      out.push({ id: `exp_${it.id}_${it.limit}`, kind: 'expiry', at: at(day, '09:00'), title: 'Produit à consommer vite', body: `${it.name} : à consommer avant le ${it.limit.split('-').reverse().join('/')}.` });
    }
  }
  const now = Date.now();
  return out.filter((x) => new Date(x.at).getTime() > now - 3600_000).sort((a, b) => a.at.localeCompare(b.at));
}

/** Rappels du jour à afficher dans l'app (échus ou dans les 12 prochaines heures). */
export function dueNow(list: ScheduledNotif[]): ScheduledNotif[] {
  const now = Date.now();
  return list.filter((x) => {
    const t = new Date(x.at).getTime();
    return t <= now + 12 * 3600_000 && t >= now - 6 * 3600_000;
  });
}

function icsDate(isoStr: string) {
  return isoStr.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function esc(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/** Fichier calendrier (.ics) avec alertes, à ouvrir sur l'iPhone pour les ajouter au Calendrier. */
export function toICS(list: ScheduledNotif[]): string {
  const stamp = icsDate(new Date().toISOString());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Klerora//Repas//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Klerora - Repas'];
  for (const n of list) {
    const start = icsDate(n.at);
    const end = icsDate(new Date(new Date(n.at).getTime() + 15 * 60_000).toISOString());
    lines.push(
      'BEGIN:VEVENT', `UID:${n.id}@repas.klerora.com`, `DTSTAMP:${stamp}`, `DTSTART:${start}`, `DTEND:${end}`,
      `SUMMARY:${esc(n.title)}`, `DESCRIPTION:${esc(n.body)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(n.title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export const isWeekend = (d: string) => weekday(d) === 0 || weekday(d) === 6;
