// Budget alimentaire : prévision, dépenses réelles, historique mensuel, alternatives et prix par enseigne.
import { useMemo, useState } from 'react';
import { useData, updateSettings } from '../../data/store';
import { ENSEIGNES, RAYONS } from '../../data/types';
import { PRICE_SOURCE } from '../../data/ingredients';
import * as A from '../../services/actions';
import { cheaperAlternatives, monthlyHistory, weekBudget } from '../../services/budget';
import { addDays, iso, monday, monthShort, parse, shortDate, today, weekLabel } from '../../services/dates';
import { euros } from '../../services/nutrition';
import { eligible } from '../../services/planner';
import { buildList, listTotals } from '../../services/shopping';
import { Icon } from '../components/Icon';
import { Confirm, Empty, Field, Progress, Segmented, Sheet, Top, toast } from '../components/ui';

export function Budget() {
  const [tab, setTab] = useState<'semaine' | 'historique' | 'prix'>('semaine');
  return (
    <div className="screen">
      <Top title="Budget" eyebrow="Alimentation du foyer" />
      <Segmented value={tab} onChange={setTab} options={[{ id: 'semaine', label: 'Semaine' }, { id: 'historique', label: 'Historique' }, { id: 'prix', label: 'Prix' }]} />
      {tab === 'semaine' && <WeekTab />}
      {tab === 'historique' && <HistoryTab />}
      {tab === 'prix' && <PricesTab />}
    </div>
  );
}

function WeekTab() {
  const d = useData();
  const [week, setWeek] = useState(monday(today()));
  const [add, setAdd] = useState(false);
  const [edit, setEdit] = useState(false);
  const lines = useMemo(() => buildList({ week, plan: d.plan, recipes: d.recipeMap, ings: d.ings, stock: d.stock, checks: d.shopChecks, manual: d.shopManual, prices: d.prices, enseigne: d.settings.enseigne }), [d.version, week]);
  const shop = listTotals(lines);
  const wb = weekBudget(week, d.plan, d.recipeMap, d.ings, d.prices, d.settings, d.expenses, shop.total);
  const forecast = wb.mealsCost / 0.85;
  const planIds = new Set(wb.meals.map((m) => m.recipe.id));
  const alts = useMemo(() => cheaperAlternatives(wb, eligible(d.ctx), d.ings, d.prices, d.settings, planIds), [d.version, week]);
  const end = addDays(week, 6);
  const exp = d.expenses.filter((e) => e.date >= week && e.date <= end);
  const t = today();
  return (
    <>
      <div className="week-nav">
        <button className="icon-btn" aria-label="Semaine précédente" onClick={() => setWeek(addDays(week, -7))}><Icon name="chevronL" /></button>
        <b>{weekLabel(week)}</b>
        <button className="icon-btn" aria-label="Semaine suivante" onClick={() => setWeek(addDays(week, 7))}><Icon name="chevronR" /></button>
      </div>
      {wb.risk !== 'ok' && (
        <div className={`alert ${wb.risk === 'over' ? 'danger' : ''}`} style={{ marginBottom: 12 }}>
          <Icon name="alert" size={18} />
          <span>{wb.risk === 'over' ? `Le budget de ${euros(d.settings.budgetMax, 0)} risque d’être dépassé.` : 'Vous approchez du budget de la semaine.'} {alts.length ? 'Voici des alternatives moins chères et aussi équilibrées.' : ''}</span>
        </div>
      )}
      <div className="card pad stack">
        <div className="row">
          <div className="grow">
            <div className="small muted">Budget hebdomadaire</div>
            <div className="big-num">{euros(d.settings.budgetMin, 0)} – {euros(d.settings.budgetMax, 0)}</div>
          </div>
          <button className="mini" onClick={() => setEdit(true)}><Icon name="edit" size={14} />Modifier</button>
        </div>
        <div>
          <div className="row small"><span className="grow">Prévision</span><b>{euros(forecast, 0)}</b></div>
          <Progress value={(forecast / d.settings.budgetMax) * 100} color={forecast > d.settings.budgetMax ? 'var(--danger)' : undefined} />
        </div>
        <div>
          <div className="row small"><span className="grow">Dépensé</span><b>{euros(wb.spent, 0)}</b></div>
          <Progress value={(wb.spent / d.settings.budgetMax) * 100} color={wb.spent > d.settings.budgetMax ? 'var(--danger)' : 'var(--forest)'} />
        </div>
      </div>
      <div className="kpis" style={{ marginTop: 10 }}>
        <div className="card kpi"><b>{euros(wb.mealsCost)}</b><span>Coût estimé des {wb.meals.length} repas</span></div>
        <div className="card kpi"><b>{euros(shop.total)}</b><span>Coût estimé des courses (stocks déduits)</span></div>
        <div className="card kpi"><b>{euros(wb.spent)}</b><span>Dépenses réelles</span></div>
        <div className="card kpi"><b style={{ color: wb.remaining < 0 ? 'var(--danger)' : undefined }}>{euros(wb.remaining)}</b><span>Budget restant</span></div>
      </div>
      <p className="small muted" style={{ margin: '8px 2px 0' }}>Prévision = coût des déjeuners et dîners + environ 15 % pour petits-déjeuners et basiques. {PRICE_SOURCE} ; vos prix corrigés sont prioritaires.</p>

      {alts.length > 0 && (
        <>
          <div className="section-title">Alternatives moins chères</div>
          <div className="card list">
            {alts.map((a) => (
              <div key={a.entry.id} className="list-btn">
                <div className="grow">
                  <div className="small muted">{shortDate(a.entry.date)} · {a.from.name}</div>
                  <div style={{ fontWeight: 600 }}>→ {a.to.name}</div>
                  <div className="small" style={{ color: 'var(--accent)' }}>−{euros(a.saving)} · protéines et calories proches</div>
                </div>
                {a.entry.date >= t && <button className="mini accent" onClick={async () => { await A.setMeal(a.entry.date, a.entry.slot, a.to.id); toast(`Économie : ${euros(a.saving)}`); }}>Remplacer</button>}
              </div>
            ))}
          </div>
        </>
      )}

      <div className="section-title"><span>Dépenses de la semaine</span><button className="link" onClick={() => setAdd(true)}>+ Ajouter</button></div>
      {exp.length ? (
        <div className="card list">{exp.map((e) => <ExpenseRow key={e.id} id={e.id} />)}</div>
      ) : (
        <p className="small muted">Aucune dépense. Elle s’ajoute automatiquement quand vous terminez vos courses, ou à la main.</p>
      )}
      {add && <ExpenseSheet onClose={() => setAdd(false)} />}
      {edit && <BudgetSheet onClose={() => setEdit(false)} />}
    </>
  );
}

function ExpenseRow({ id }: { id: string }) {
  const d = useData();
  const e = d.expenses.find((x) => x.id === id)!;
  const [del, setDel] = useState(false);
  return (
    <div className="list-btn">
      <span style={{ fontSize: 20 }}>🧾</span>
      <div className="grow"><div style={{ fontWeight: 600 }}>{euros(e.amount)}</div><div className="small muted">{shortDate(e.date)} · {e.enseigne}{e.note ? ` · ${e.note}` : ''}</div></div>
      <button className="icon-btn" aria-label="Supprimer" onClick={() => setDel(true)}><Icon name="trash" size={16} /></button>
      {del && <Confirm title="Supprimer la dépense ?" text={`${euros(e.amount)} · ${e.enseigne}`} onConfirm={() => A.deleteExpense(e.id)} onClose={() => setDel(false)} />}
    </div>
  );
}

function ExpenseSheet({ onClose }: { onClose: () => void }) {
  const d = useData();
  const [v, setV] = useState({ amount: '', date: today(), enseigne: d.settings.enseigne, note: '' });
  const n = Number(v.amount.replace(',', '.'));
  return (
    <Sheet title="Nouvelle dépense" onClose={onClose}>
      <div className="stack">
        <Field label="Montant (€)"><input className="input" inputMode="decimal" autoFocus value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} /></Field>
        <div className="grid2">
          <Field label="Date"><input className="input" type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></Field>
          <Field label="Enseigne"><select className="input" value={v.enseigne} onChange={(e) => setV({ ...v, enseigne: e.target.value })}>{ENSEIGNES.map((x) => <option key={x}>{x}</option>)}<option>Marché</option><option>Autre</option></select></Field>
        </div>
        <Field label="Note"><input className="input" value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} placeholder="Facultatif" /></Field>
        <button className="btn block" disabled={!(n > 0)} onClick={async () => { await A.saveExpense({ amount: n, date: v.date, enseigne: v.enseigne, note: v.note || undefined }); toast('Dépense ajoutée'); onClose(); }}>Ajouter</button>
      </div>
    </Sheet>
  );
}

function BudgetSheet({ onClose }: { onClose: () => void }) {
  const d = useData();
  const [min, setMin] = useState(String(d.settings.budgetMin));
  const [max, setMax] = useState(String(d.settings.budgetMax));
  return (
    <Sheet title="Budget hebdomadaire" onClose={onClose}>
      <div className="stack">
        <div className="grid2">
          <Field label="Minimum (€)"><input className="input" inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} /></Field>
          <Field label="Maximum (€)"><input className="input" inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} /></Field>
        </div>
        <p className="small muted">Le planning vise le milieu de la fourchette et vous alerte avant le maximum.</p>
        <button className="btn block" onClick={async () => { const a = Number(min.replace(',', '.')) || 0; const b = Math.max(a, Number(max.replace(',', '.')) || 0); await updateSettings({ budgetMin: a, budgetMax: b }); onClose(); }}>Enregistrer</button>
      </div>
    </Sheet>
  );
}

function HistoryTab() {
  const d = useData();
  const t = today();
  const months = Array.from({ length: 6 }, (_, i) => { const p = parse(`${t.slice(0, 7)}-01`); p.setMonth(p.getMonth() - 4 + i); return iso(p).slice(0, 7); });
  const rows = useMemo(() => monthlyHistory([...d.plan.values()], d.recipeMap, d.ings, d.prices, d.settings, d.expenses, months), [d.version]);
  const max = Math.max(1, ...rows.map((r) => Math.max(r.forecast, r.real)));
  const cur = rows.find((r) => r.key === t.slice(0, 7))!;
  return (
    <>
      <div className="card pad" style={{ marginTop: 14 }}>
        <div className="small muted">Prévision et dépenses réelles par mois</div>
        <div className="bars">
          {rows.map((r) => (
            <div key={r.key} className="col">
              <div className="pair">
                <div className="bf" style={{ height: `${(r.forecast / max) * 100}%` }} title={`Prévision ${euros(r.forecast, 0)}`} />
                <div className="br" style={{ height: `${(r.real / max) * 100}%` }} title={`Réel ${euros(r.real, 0)}`} />
              </div>
              <small>{monthShort(Number(r.key.slice(5)))}</small>
            </div>
          ))}
        </div>
        <div className="legend"><span><i style={{ background: 'var(--sage-soft)' }} />Prévision</span><span><i style={{ background: 'var(--forest)' }} />Dépenses réelles</span></div>
      </div>
      <div className="section-title">Comparaison</div>
      <div className="card list">
        {rows.slice().reverse().map((r) => {
          const diff = r.real - r.forecast;
          return (
            <div key={r.key} className="list-btn">
              <div className="grow"><div style={{ fontWeight: 600, textTransform: 'capitalize' }}>{monthShort(Number(r.key.slice(5)))} {r.key.slice(0, 4)}</div><div className="small muted">Prévu {euros(r.forecast, 0)} · Réel {euros(r.real, 0)}</div></div>
              {r.real > 0 && <span className={`chip ${diff > 0 ? 'danger' : 'accent'}`}>{diff > 0 ? '+' : ''}{euros(diff, 0)}</span>}
            </div>
          );
        })}
      </div>
      {cur && cur.real === 0 && <p className="small muted" style={{ marginTop: 8 }}>Les dépenses réelles s’ajoutent quand vous terminez vos courses (onglet Courses) ou dans l’onglet Semaine.</p>}
    </>
  );
}

function PricesTab() {
  const d = useData();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<string | null>(null);
  const list = d.ingredients.filter((i) => !q || i.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const corrected = new Set([...d.prices.values()].map((p) => p.ingredientId));
  return (
    <>
      <div className="banner" style={{ marginTop: 14 }}><Icon name="info" size={18} /><span>Les prix affichés sont des <b>estimations</b> ({PRICE_SOURCE.toLowerCase()}), jamais des prix relevés en magasin. Saisissez les prix réellement payés par enseigne : ils remplacent l’estimation partout (recettes, courses, budget).</span></div>
      <div className="search" style={{ margin: '12px 0' }}><Icon name="search" size={18} /><input className="input" placeholder="Ingrédient…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {list.length === 0 ? <Empty title="Aucun ingrédient" /> : (
        <div className="card list">
          {list.slice(0, q ? 60 : 200).map((i) => {
            const unit = i.unit === 'pc' ? '/ pièce' : i.unit === 'ml' ? '/ L' : '/ kg';
            const real = [...d.prices.values()].filter((p) => p.ingredientId === i.id);
            return (
              <button key={i.id} className="list-btn" onClick={() => setEdit(i.id)}>
                <div className="grow">
                  <div style={{ fontWeight: 500 }}>{i.name}</div>
                  <div className="small muted">{RAYONS.find((r) => r.id === i.rayon)?.label} · estimé {euros(i.price)} {unit}</div>
                  {real.map((p) => <div key={p.id} className="small" style={{ color: 'var(--accent)' }}>{p.enseigne} : {euros(p.price)} {unit} (payé le {shortDate(p.date)})</div>)}
                </div>
                {corrected.has(i.id) ? <span className="chip accent">Réel</span> : <span className="chip">Estimé</span>}
              </button>
            );
          })}
        </div>
      )}
      {edit && <PriceSheet id={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function PriceSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const d = useData();
  const i = d.ings.get(id)!;
  const [enseigne, setEnseigne] = useState(d.settings.enseigne);
  const cur = d.prices.get(`${id}|${enseigne}`);
  const [val, setVal] = useState(cur ? String(cur.price) : '');
  const unit = i.unit === 'pc' ? 'par pièce' : i.unit === 'ml' ? 'au litre' : 'au kilo';
  return (
    <Sheet title={i.name} onClose={onClose}>
      <div className="stack">
        <Field label="Enseigne"><select className="input" value={enseigne} onChange={(e) => { setEnseigne(e.target.value); const p = d.prices.get(`${id}|${e.target.value}`); setVal(p ? String(p.price) : ''); }}>{ENSEIGNES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label={`Prix payé ${unit} (€)`}><input className="input" inputMode="decimal" value={val} placeholder={`Estimation : ${i.price.toFixed(2)}`} onChange={(e) => setVal(e.target.value)} /></Field>
        <p className="small muted">Astuce : le prix au kilo ou au litre est indiqué sur l’étiquette du rayon.</p>
        <button className="btn block" disabled={!(Number(val.replace(',', '.')) > 0)} onClick={async () => { await A.setRealPrice(id, enseigne, Number(val.replace(',', '.'))); toast('Prix enregistré'); onClose(); }}>Enregistrer</button>
        {cur && <button className="btn ghost block" onClick={async () => { await A.clearRealPrice(id, enseigne); onClose(); }}>Revenir à l’estimation</button>}
      </div>
    </Sheet>
  );
}
