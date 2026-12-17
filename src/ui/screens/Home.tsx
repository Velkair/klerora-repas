// Accueil : repas du jour, rappels, budget et courses de la semaine.
import { useMemo } from 'react';
import { updateSettings, useData } from '../../data/store';
import * as A from '../../services/actions';
import { weekBudget } from '../../services/budget';
import { addDays, longDate, monday, today } from '../../services/dates';
import { dueNow } from '../../services/notifs';
import { euros, perPortion } from '../../services/nutrition';
import { eligible, entryId } from '../../services/planner';
import { buildList, listTotals } from '../../services/shopping';
import { freshness } from '../../services/stock';
import { Icon } from '../components/Icon';
import { cuisineOf, MealCard, Thumb } from '../components/recipe';
import { Progress, Ring, toast } from '../components/ui';
import { go, openAssistant, openPicker, openRecipe, startQuestionnaire } from '../nav';
import { SyncBadge } from '../components/SyncBadge';

export function Home() {
  const d = useData();
  const t = today();
  const week = monday(t);
  const h = new Date().getHours();
  const hello = h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir';
  const name = d.persons[0]?.name;
  const lines = useMemo(() => buildList({ week, plan: d.plan, recipes: d.recipeMap, ings: d.ings, stock: d.stock, checks: d.shopChecks, manual: d.shopManual, prices: d.prices, enseigne: d.settings.enseigne }), [d.version]);
  const shop = listTotals(lines);
  const wb = useMemo(() => weekBudget(week, d.plan, d.recipeMap, d.ings, d.prices, d.settings, d.expenses, shop.total), [d.version]);
  const due = dueNow(d.notifs);
  const urgent = d.stock.filter((s) => ['expired', 'urgent', 'soon', 'check'].includes(freshness(s).level));
  const planned = [...d.plan.values()].filter((e) => e.date >= t).length;
  const poolSize = useMemo(() => eligible(d.ctx).length, [d.version]);

  // Nutrition du jour (indicative)
  const todayMeals = (['dejeuner', 'diner'] as const).map((s) => d.plan.get(entryId(t, s))).map((e) => (e?.recipeId ? d.recipeMap.get(e.recipeId) : undefined)).filter(Boolean);
  const kcal = todayMeals.reduce((a, r) => a + perPortion(r!, d.ings).kcal, 0);
  const prot = todayMeals.reduce((a, r) => a + perPortion(r!, d.ings).prot, 0);

  // Repas à la une : le prochain repas de la journée
  const featSlot = h < 14 ? 'dejeuner' : 'diner';
  const featDate = h >= 21 ? addDays(t, 1) : t;
  const featE = d.plan.get(entryId(featDate, h >= 21 ? 'dejeuner' : featSlot));
  const featR = featE?.recipeId ? d.recipeMap.get(featE.recipeId) : undefined;
  const otherSlot = featSlot === 'dejeuner' ? 'diner' : 'dejeuner';
  const featLabel = h >= 21 ? 'Demain midi' : featSlot === 'dejeuner' ? 'Ce midi' : 'Ce soir';

  return (
    <div className="screen">
      <div className="top" style={{ alignItems: 'flex-start' }}>
        <div className="grow">
          <div className="greeting-date">{longDate(t)}</div>
          <h1 className="title-xl" style={{ marginTop: 6 }}>{hello}{name ? <>,<br />{name}</> : ''}</h1>
        </div>
        <SyncBadge />
      </div>

      {featR ? (
        <div className="feature" style={{ marginBottom: 14 }}>
          <div className="plate-wrap"><Thumb recipe={featR} size={150} /></div>
          <div className="eyebrow">{featLabel} · {cuisineOf(featR.cuisine).label}</div>
          <h2>{featR.name}</h2>
          <p className="desc">{featR.desc}</p>
          <div className="stats3">
            <div><b>{featR.prep + featR.cook}</b><span>minutes</span></div>
            <div><b>{perPortion(featR, d.ings).kcal}</b><span>kcal</span></div>
            <div><b>{perPortion(featR, d.ings).prot} g</b><span>protéines</span></div>
          </div>
          <div className="actions">
            <button className="btn" onClick={() => openRecipe(featR.id, featDate, featE!.slot)}>Voir la recette</button>
            {featDate >= t && <button className="btn gold" onClick={() => openPicker(featDate, featE!.slot)}>Changer</button>}
          </div>
        </div>
      ) : null}

      {d.persons.length === 0 && (
        <div className="card pad stack" style={{ marginBottom: 14, boxShadow: 'var(--shadow), inset 0 0 0 1px rgba(176,144,90,0.35)' }}>
          <div className="eyebrow" style={{ marginBottom: 0 }}>Profil incomplet</div>
          <div className="rname">Qui mange à la maison ?</div>
          <div className="small muted">Renseignez l’âge, la taille, le poids et l’objectif de chacun, vos allergies et vos goûts : les repas et les quantités s’adaptent.</div>
          <button className="btn block" onClick={() => startQuestionnaire()}>Remplir le questionnaire</button>
        </div>
      )}
      {planned < 14 && (
        <div className="card pad stack" style={{ marginBottom: 14 }}>
          <div style={{ fontWeight: 650 }}>Votre année de repas n’est pas encore planifiée</div>
          <div className="small muted">L’app prépare 365 jours de déjeuners et dîners variés, de saison, adaptés à votre budget et à vos allergies. Vous pourrez tout modifier.</div>
          <button className="btn block" onClick={async () => { const n = await A.planYear(); toast(`${n} repas planifiés`); }}>Planifier l’année</button>
        </div>
      )}
      {(d.settings.planVersion ?? 1) < 2 && planned >= 14 && (
        <div className="card pad stack" style={{ marginBottom: 14 }}>
          <div style={{ fontWeight: 650 }}>Nouveau : plus de viande blanche, moins de végétarien</div>
          <div className="small muted">Les plats végétaliens sont remplacés par des recettes au poulet ou à la dinde, et le planning vise environ {d.settings.vegPerWeek ?? 2} repas végétariens par semaine (réglable dans Profil → Alimentation). Mettre à jour les repas à venir ? Les repas verrouillés et les repas libres sont conservés.</div>
          <div className="grid2">
            <button className="btn" onClick={async () => { const n = await A.planRange(today(), 365, 'regenerate'); await updateSettings({ planVersion: 2 }); toast(`${n} repas mis à jour`); }}>Mettre à jour</button>
            <button className="btn secondary" onClick={() => updateSettings({ planVersion: 2 })}>Garder l’actuel</button>
          </div>
        </div>
      )}
      {poolSize < 14 && (
        <div className="alert" style={{ marginBottom: 14 }}><Icon name="info" size={18} /><span>Avec votre profil, seules {poolSize} recettes de la base sont compatibles : certaines reviendront plus souvent. Ajoutez vos propres recettes pour plus de variété.</span></div>
      )}

      <div className="section-title"><span>{featR && h < 21 ? (otherSlot === 'diner' ? 'Ce soir' : 'Ce midi') : 'Aujourd’hui'}</span><button className="link" onClick={() => go('planning')}>Planning</button></div>
      <div className="stack">
        {(!featR || h >= 21) && <MealCard date={t} slot="dejeuner" />}
        {(!featR || h >= 21 || otherSlot === 'diner') && <MealCard date={t} slot="diner" />}
        {featR && h < 21 && otherSlot === 'dejeuner' && <MealCard date={t} slot="dejeuner" />}
      </div>
      {kcal > 0 && <p className="small muted" style={{ margin: '8px 2px 0' }}>Déjeuner + dîner : environ {kcal} kcal et {prot} g de protéines par personne (estimation).</p>}

      {(due.length > 0 || urgent.length > 0 || wb.risk !== 'ok') && (
        <>
          <div className="section-title">À faire</div>
          <div className="card list">
            {wb.risk !== 'ok' && (
              <button className="list-btn" onClick={() => go('budget')}>
                <span style={{ fontSize: 20 }}>💶</span>
                <div className="grow"><div style={{ fontWeight: 600 }}>{wb.risk === 'over' ? 'Budget de la semaine dépassé' : 'Budget de la semaine à surveiller'}</div><div className="small muted">Des alternatives moins chères sont proposées.</div></div>
                <Icon name="chevronR" size={18} />
              </button>
            )}
            {due.map((n) => (
              <div key={n.id} className="list-btn">
                <span style={{ fontSize: 20 }}>{n.kind === 'thaw' ? '🧊' : n.kind === 'shopping' ? '🛒' : n.kind === 'expiry' ? '⏳' : n.kind === 'planning' ? '🗓️' : '👩‍🍳'}</span>
                <div className="grow"><div style={{ fontWeight: 600 }}>{n.title}</div><div className="small muted">{n.body}</div></div>
                <span className="small muted">{new Date(n.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            ))}
            {urgent.slice(0, 4).map((s) => {
              const f = freshness(s);
              return (
                <button key={s.id} className="list-btn" onClick={() => go('stocks')}>
                  <span style={{ fontSize: 20 }}>{f.level === 'expired' ? '🗑️' : '⏳'}</span>
                  <div className="grow"><div style={{ fontWeight: 600 }}>{s.name}</div><div className="small" style={{ color: f.level === 'expired' ? 'var(--danger)' : 'var(--warning)' }}>{f.label}</div></div>
                  <Icon name="chevronR" size={18} />
                </button>
              );
            })}
          </div>
        </>
      )}

      <div className="section-title">Cette semaine</div>
      <div className="grid2">
        <button className="card pad" style={{ textAlign: 'left' }} onClick={() => go('budget')}>
          <div className="row">
            <Ring value={(wb.mealsCost / 0.85 / d.settings.budgetMax) * 100} size={58} />
            <div className="grow"><div className="big-num" style={{ fontSize: 24 }}>{euros(wb.mealsCost / 0.85, 0)}</div><div className="small muted">prévus sur {euros(d.settings.budgetMax, 0)}</div></div>
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>Dépensé : {euros(wb.spent, 0)}</div>
        </button>
        <button className="card pad" style={{ textAlign: 'left' }} onClick={() => go('courses')}>
          <div className="big-num" style={{ fontSize: 24 }}>{shop.done}<span className="muted" style={{ fontSize: 17 }}> / {shop.count}</span></div>
          <div className="small muted" style={{ margin: '4px 0 10px' }}>produits achetés · ~{euros(shop.remaining, 0)} restant</div>
          <Progress value={shop.count ? (shop.done / shop.count) * 100 : 0} />
        </button>
      </div>

      <div className="section-title">Demain</div>
      <div className="stack">
        <MealCard date={addDays(t, 1)} slot="dejeuner" compact />
        <MealCard date={addDays(t, 1)} slot="diner" compact />
      </div>

      <button className="card pad row" style={{ marginTop: 16, width: '100%', textAlign: 'left' }} onClick={() => openAssistant()}>
        <span className="logo"><Icon name="sparkle" size={20} /></span>
        <div className="grow"><div className="rname">Assistant</div><div className="small muted">« Remplace le dîner de mercredi », « Une semaine à 80 € »…</div></div>
        <Icon name="chevronR" size={18} />
      </button>
    </div>
  );
}
