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
import { MealCard } from '../components/recipe';
import { Progress, Ring, toast } from '../components/ui';
import { go, openAssistant } from '../nav';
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

  return (
    <div className="screen">
      <div className="top">
        <div className="grow">
          <div className="eyebrow">{longDate(t).replace(/^./, (c) => c.toUpperCase())}</div>
          <h1 className="title-xl">{hello}{name ? ` ${name}` : ''}</h1>
        </div>
        <SyncBadge />
      </div>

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

      <div className="section-title" style={{ marginTop: 6 }}><span>Aujourd’hui</span><button className="link" onClick={() => go('planning')}>Planning</button></div>
      <div className="stack">
        <MealCard date={t} slot="dejeuner" />
        <MealCard date={t} slot="diner" />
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
            <div className="grow"><div style={{ fontWeight: 700 }}>{euros(wb.mealsCost / 0.85, 0)}</div><div className="small muted">prévu / {euros(d.settings.budgetMax, 0)}</div></div>
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>Dépensé : {euros(wb.spent, 0)}</div>
        </button>
        <button className="card pad" style={{ textAlign: 'left' }} onClick={() => go('courses')}>
          <div style={{ fontWeight: 700 }}>🛒 {shop.done}/{shop.count}</div>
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
        <div className="logo" style={{ width: 42, height: 42, fontSize: 20, margin: 0, borderRadius: 12 }}>✨</div>
        <div className="grow"><div style={{ fontWeight: 650 }}>Assistant</div><div className="small muted">« Remplace le dîner de mercredi », « Une semaine à 80 € »…</div></div>
        <Icon name="chevronR" size={18} />
      </button>
    </div>
  );
}
