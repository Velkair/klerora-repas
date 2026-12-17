// Planning : vues jour, semaine, mois et année ; génération automatique ; historique.
import { useMemo, useState } from 'react';
import { useData } from '../../data/store';
import { CUISINES } from '../../data/types';
import * as A from '../../services/actions';
import { addDays, dayShort, longDate, monday, monthName, parse, today, weekDays, weekLabel, iso } from '../../services/dates';
import { MAIN_MEALS_SHARE, estimateNeeds } from '../../services/needs';
import { euros, perPortion, recipeCost } from '../../services/nutrition';
import { entryId, trainingOn, varietyStats } from '../../services/planner';
import { Icon } from '../components/Icon';
import { MealCard } from '../components/recipe';
import { Confirm, Progress, Segmented, Top, toast } from '../components/ui';

type View = 'jour' | 'semaine' | 'mois' | 'annee';
let lastView: View = 'semaine';
let lastDate = today();

export function Planning() {
  const d = useData();
  const [view, setViewS] = useState<View>(lastView);
  const [date, setDateS] = useState(lastDate);
  const setView = (v: View) => { lastView = v; setViewS(v); };
  const setDate = (x: string) => { lastDate = x; setDateS(x); };
  return (
    <div className="screen">
      <Top title="Planning" right={<button className="icon-btn" aria-label="Aujourd’hui" onClick={() => setDate(today())}><Icon name="calendar" /></button>} />
      <Segmented value={view} onChange={setView} options={[{ id: 'jour', label: 'Jour' }, { id: 'semaine', label: 'Semaine' }, { id: 'mois', label: 'Mois' }, { id: 'annee', label: 'Année' }]} />
      {view === 'jour' && <DayView date={date} setDate={setDate} />}
      {view === 'semaine' && <WeekView date={date} setDate={setDate} />}
      {view === 'mois' && <MonthView date={date} setDate={setDate} openDay={(x) => { setDate(x); setView('jour'); }} />}
      {view === 'annee' && <YearView openMonth={(x) => { setDate(x); setView('mois'); }} />}
      {d.plan.size === 0 && <p className="small muted" style={{ textAlign: 'center' }}>Astuce : « Planifier l’année » remplit automatiquement les 730 repas.</p>}
    </div>
  );
}

function DayView({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const d = useData();
  const meals = (['dejeuner', 'diner'] as const).map((s) => d.plan.get(entryId(date, s))).map((e) => (e?.recipeId ? d.recipeMap.get(e.recipeId) : undefined));
  const tot = meals.reduce((a, r) => { if (!r) return a; const n = perPortion(r, d.ings); return { kcal: a.kcal + n.kcal, prot: a.prot + n.prot, gluc: a.gluc + n.gluc, fib: a.fib + n.fib }; }, { kcal: 0, prot: 0, gluc: 0, fib: 0 });
  const tr = trainingOn(d.ctx, date);
  return (
    <>
      <div className="week-nav">
        <button className="icon-btn" aria-label="Jour précédent" onClick={() => setDate(addDays(date, -1))}><Icon name="chevronL" /></button>
        <b style={{ textTransform: 'capitalize' }}>{longDate(date)}</b>
        <button className="icon-btn" aria-label="Jour suivant" onClick={() => setDate(addDays(date, 1))}><Icon name="chevronR" /></button>
      </div>
      {date < today() && <div className="chip" style={{ marginBottom: 10 }}>Repas passés (historique)</div>}
      {tr && <div className="banner" style={{ marginBottom: 12 }}><span>🏃</span><span>{tr.type} · {tr.minutes} min{tr.long ? ' (sortie longue)' : ''} : les repas privilégient la récupération.</span></div>}
      <div className="stack">
        <MealCard date={date} slot="dejeuner" />
        <MealCard date={date} slot="diner" />
      </div>
      {tot.kcal > 0 && (
        <>
          <div className="section-title">Apport du jour</div>
          <p className="small muted" style={{ margin: '-6px 2px 10px' }}>Déjeuner + dîner, par personne (estimation)</p>
          <div className="card pad stack">
            <div className="macros" style={{ gridTemplateColumns: 'repeat(4,1fr)' }}>
              <div><b>{tot.kcal}</b><span>kcal</span></div>
              <div><b>{tot.prot} g</b><span>Protéines</span></div>
              <div><b>{tot.gluc} g</b><span>Glucides</span></div>
              <div><b>{Math.round(tot.fib)} g</b><span>Fibres</span></div>
            </div>
            {d.persons.map((p) => {
              const nd = estimateNeeds(p);
              const target = nd.kcal * MAIN_MEALS_SHARE;
              return (
                <div key={p.id}>
                  <div className="row small"><span className="grow">{p.name}</span><span className="muted">{Math.round((tot.kcal / target) * 100)} % du repère pour 2 repas</span></div>
                  <Progress value={(tot.kcal / target) * 100} />
                </div>
              );
            })}
            <div className="small muted">Repère indicatif ({Math.round(MAIN_MEALS_SHARE * 100)} % des besoins estimés pour le déjeuner et le dîner). Ajuste les portions selon ta faim.</div>
          </div>
        </>
      )}
      {date >= today() && (
        <button className="btn secondary block" style={{ marginTop: 14 }} onClick={async () => { await A.planRange(date, 1, 'regenerate'); toast('Journée replanifiée'); }}>
          <Icon name="repeat" size={18} />Proposer d’autres repas pour ce jour
        </button>
      )}
    </>
  );
}

function WeekView({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const d = useData();
  const mon = monday(date);
  const days = weekDays(mon);
  const [confirm, setConfirm] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const cost = days.reduce((a, x) => a + (['dejeuner', 'diner'] as const).reduce((b, s) => {
    const e = d.plan.get(entryId(x, s));
    const r = e?.recipeId ? d.recipeMap.get(e.recipeId) : undefined;
    return b + (r ? recipeCost(r, d.ings, d.prices, d.settings.enseigne).perPortion * e!.servings : 0);
  }, 0), 0);
  const v = varietyStats(d.ctx, mon, 7);
  const t = today();
  return (
    <>
      <div className="week-nav">
        <button className="icon-btn" aria-label="Semaine précédente" onClick={() => setDate(addDays(mon, -7))}><Icon name="chevronL" /></button>
        <div style={{ textAlign: 'center' }}><b>{weekLabel(mon)}</b><div className="small muted">{v.meals} repas · {v.cuisines.size} cuisines · ~{euros(cost, 0)}</div></div>
        <button className="icon-btn" aria-label="Semaine suivante" onClick={() => setDate(addDays(mon, 7))}><Icon name="chevronR" /></button>
      </div>
      {days.some((x) => x < t) && addDays(mon, 6) >= t && (
        <button className="btn ghost block" style={{ marginBottom: 8 }} onClick={() => setShowPast(!showPast)}>{showPast ? 'Masquer les jours passés' : `Voir les jours passés (${days.filter((x) => x < t).length})`}</button>
      )}
      {days.filter((x) => showPast || x >= t || addDays(mon, 6) < t).map((x) => (
        <div key={x} className="day-block">
          <div className={`day-head ${x === t ? 'today' : ''}`}><b>{longDate(x)}</b>{trainingOn(d.ctx, x) && <span>🏃 {trainingOn(d.ctx, x)!.type}</span>}</div>
          <div className="stack" style={{ gap: 8, opacity: x < t ? 0.75 : 1 }}>
            <MealCard date={x} slot="dejeuner" compact />
            <MealCard date={x} slot="diner" compact />
          </div>
        </div>
      ))}
      {addDays(mon, 6) >= t && (
        <div className="stack" style={{ marginTop: 10 }}>
          <button className="btn secondary block" onClick={() => setConfirm(true)}><Icon name="repeat" size={18} />Proposer une autre semaine</button>
          <button className="btn ghost block" onClick={async () => { const n = await A.planRange(mon < t ? t : mon, mon < t ? 7 - Math.round((parse(t).getTime() - parse(mon).getTime()) / 86400000) : 7, 'fill'); toast(n ? `${n} repas ajoutés` : 'La semaine est déjà complète'); }}>Compléter les repas manquants</button>
        </div>
      )}
      {confirm && <Confirm title="Replanifier la semaine ?" text="Les repas à venir sont remplacés par de nouvelles propositions. Les repas verrouillés 🔒, les repas libres et les jours passés sont conservés." confirmLabel="Replanifier" danger={false} onConfirm={async () => { await A.planRange(mon < t ? t : mon, 7 - Math.max(0, Math.round((parse(t).getTime() - parse(mon).getTime()) / 86400000)), 'regenerate'); toast('Nouvelle semaine proposée'); }} onClose={() => setConfirm(false)} />}
    </>
  );
}

function MonthView({ date, setDate, openDay }: { date: string; setDate: (d: string) => void; openDay: (d: string) => void }) {
  const d = useData();
  const first = `${date.slice(0, 7)}-01`;
  const start = monday(first);
  const m = Number(date.slice(5, 7));
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i)).filter((x, i) => i < 35 || Number(x.slice(5, 7)) === m);
  const prevMonth = () => { const p = parse(first); p.setMonth(p.getMonth() - 1); setDate(iso(p)); };
  const nextMonth = () => { const p = parse(first); p.setMonth(p.getMonth() + 1); setDate(iso(p)); };
  const t = today();
  return (
    <>
      <div className="week-nav">
        <button className="icon-btn" aria-label="Mois précédent" onClick={prevMonth}><Icon name="chevronL" /></button>
        <b style={{ textTransform: 'capitalize' }}>{monthName(m)} {date.slice(0, 4)}</b>
        <button className="icon-btn" aria-label="Mois suivant" onClick={nextMonth}><Icon name="chevronR" /></button>
      </div>
      <div className="month-grid">
        {weekDays(start).map((x) => <div key={x} className="wd">{dayShort(x).slice(0, 3)}</div>)}
        {cells.map((x) => {
          const l = d.plan.get(entryId(x, 'dejeuner'));
          const n = d.plan.get(entryId(x, 'diner'));
          const em = (e?: typeof l) => (e?.recipeId ? d.recipeMap.get(e.recipeId)?.emoji : e?.free ? '🍴' : '·');
          return (
            <button key={x} className={`mcell ${Number(x.slice(5, 7)) !== m ? 'out' : ''} ${x === t ? 'today' : ''}`} onClick={() => openDay(x)} aria-label={longDate(x)}>
              <span className="n">{Number(x.slice(8))}</span>
              <span className="e">{em(l)}</span>
              <span className="e">{em(n)}</span>
            </button>
          );
        })}
      </div>
      <p className="small muted" style={{ marginTop: 10 }}>En haut le déjeuner, en bas le dîner. Touche un jour pour le détail.</p>
    </>
  );
}

function YearView({ openMonth }: { openMonth: (d: string) => void }) {
  const d = useData();
  const t = today();
  const startMonth = `${(d.settings.planStart || t).slice(0, 7)}-01`;
  const months = Array.from({ length: 12 }, (_, i) => { const p = parse(startMonth); p.setMonth(p.getMonth() + i); return iso(p); });
  const stats = useMemo(() => varietyStats(d.ctx, d.settings.planStart || t, 365), [d.version]);
  const [busy, setBusy] = useState(false);
  const top = [...stats.cuisines.entries()].sort((a, b) => b[1] - a[1]);
  return (
    <>
      <div className="kpis" style={{ marginTop: 14 }}>
        <div className="card kpi"><b>{stats.meals} / 730</b><span>repas planifiés</span></div>
        <div className="card kpi"><b>{stats.distinct}</b><span>recettes différentes</span></div>
      </div>
      {stats.meals > 0 && (
        <div className="card pad" style={{ marginTop: 10 }}>
          <div className="small muted" style={{ marginBottom: 8 }}>Répartition des cuisines sur l’année</div>
          {top.map(([c, n]) => (
            <div key={c} className="row small" style={{ marginBottom: 6 }}>
              <span style={{ width: 130 }}>{CUISINES.find((x) => x.id === c)?.emoji} {CUISINES.find((x) => x.id === c)?.label}</span>
              <div className="grow"><Progress value={(n / top[0][1]) * 100} /></div>
              <span className="muted" style={{ width: 28, textAlign: 'right' }}>{n}</span>
            </div>
          ))}
          <div className="small muted">Répétitions d’une même recette en moins de 7 jours : <b>{stats.repeats7}</b></div>
        </div>
      )}
      <button className="btn block" style={{ marginTop: 12 }} disabled={busy} onClick={async () => { setBusy(true); const n = await A.planYear(); setBusy(false); toast(n ? `${n} repas planifiés` : 'L’année est déjà complète'); }}>
        {busy ? 'Planification…' : stats.meals >= 700 ? 'Compléter l’année' : 'Planifier l’année'}
      </button>
      <div className="year-grid" style={{ marginTop: 14 }}>
        {months.map((m0) => {
          const p = parse(m0);
          const lead = (p.getDay() + 6) % 7;
          const days = new Date(p.getFullYear(), p.getMonth() + 1, 0).getDate();
          return (
            <button key={m0} className="card ymonth" onClick={() => openMonth(m0)}>
              <b>{monthName(p.getMonth() + 1)} {p.getFullYear()}</b>
              <div className="ydots">
                {Array.from({ length: lead }, (_, i) => <i key={`b${i}`} className="blank" />)}
                {Array.from({ length: days }, (_, i) => {
                  const x = addDays(m0, i);
                  const n = (d.plan.get(entryId(x, 'dejeuner')) ? 1 : 0) + (d.plan.get(entryId(x, 'diner')) ? 1 : 0);
                  return <i key={x} className={`${n ? `p${n}` : ''} ${x < t ? 'past' : ''}`} />;
                })}
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
}
