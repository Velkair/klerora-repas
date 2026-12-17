// Sport et nutrition : besoins indicatifs, entraînements, catégories de repas, filtres nutritionnels.
import { useEffect, useMemo, useState } from 'react';
import { useData, put, remove, uid, updateSettings } from '../../data/store';
import { WEEKDAY_NAMES, addDays, shortDate, today } from '../../services/dates';
import { NEEDS_DISCLAIMER, estimateNeeds } from '../../services/needs';
import { checkRecipe, matchesSport, perPortion, SPORT_CATS, type SportCat } from '../../services/nutrition';
import * as A from '../../services/actions';
import { Icon } from '../components/Icon';
import { RecipeLine } from '../components/recipe';
import { Empty, Field, Sheet, Top, toast } from '../components/ui';

const TYPES = ['Course à pied', 'Musculation', 'Vélo', 'Natation', 'Marche', 'Sport collectif', 'Préparation physique', 'Autre'];

export function Sport() {
  const d = useData();
  const [cat, setCat] = useState<SportCat | null>(null);
  const [custom, setCustom] = useState(false);
  const [addW, setAddW] = useState(false);
  const [addT, setAddT] = useState(false);
  const [help, setHelp] = useState(false);
  const t = today();
  const upcoming = d.workouts.filter((w) => w.date >= addDays(t, -7)).slice(0, 12);
  const counts = useMemo(() => Object.fromEntries(SPORT_CATS.map((c) => [c.id, d.recipes.filter((r) => matchesSport(r, c.id, d.ings) && checkRecipe(r, d.settings, d.ings).ok).length])), [d.version]);

  return (
    <div className="screen">
      <Top title="Sport et nutrition" eyebrow="Manger selon ses entraînements" />
      <ImportFromShortcut />

      <div className="section-title">Repères quotidiens (indicatifs)</div>
      {d.persons.length ? (
        <div className="stack">
          {d.persons.map((p) => {
            const n = estimateNeeds(p);
            return (
              <div key={p.id} className="card pad row">
                <div className="logo" style={{ width: 42, height: 42, fontSize: 20, margin: 0, borderRadius: 12 }}>{p.sex === 'femme' ? '👩' : '👨'}</div>
                <div className="grow"><div style={{ fontWeight: 650 }}>{p.name}</div><div className="small muted">≈ {n.kcal} kcal / jour · protéines {n.protMin}–{n.protMax} g</div></div>
              </div>
            );
          })}
          <p className="small muted">{NEEDS_DISCLAIMER}</p>
        </div>
      ) : <p className="small muted">Renseigne les personnes du foyer dans le Profil pour voir des repères.</p>}

      <div className="section-title"><span>Semaine type d’entraînement</span><button className="link" onClick={() => setAddT(true)}>+ Ajouter</button></div>
      {d.settings.training.length ? (
        <div className="card list">
          {d.settings.training.slice().sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7)).map((tr, i) => (
            <div key={i} className="list-btn">
              <span style={{ fontSize: 20 }}>{tr.long ? '🏃' : '💪'}</span>
              <div className="grow"><div style={{ fontWeight: 600, textTransform: 'capitalize' }}>{WEEKDAY_NAMES[tr.weekday]}</div><div className="small muted">{tr.type} · {tr.minutes} min{tr.long ? ' · sortie longue' : ''}</div></div>
              <button className="icon-btn" aria-label="Retirer" onClick={() => updateSettings({ training: d.settings.training.filter((x) => x !== tr) })}><Icon name="close" size={16} /></button>
            </div>
          ))}
        </div>
      ) : <p className="small muted">Indique tes jours d’entraînement habituels : le planning propose des repas de récupération ces jours-là et des repas riches en glucides la veille d’une sortie longue.</p>}

      <div className="section-title"><span>Séances ponctuelles</span><button className="link" onClick={() => setAddW(true)}>+ Ajouter</button></div>
      {upcoming.length ? (
        <div className="card list">
          {upcoming.map((w) => (
            <div key={w.id} className="list-btn">
              <span style={{ fontSize: 20 }}>{w.long ? '🏃' : '⚡'}</span>
              <div className="grow"><div style={{ fontWeight: 600 }}>{w.type}</div><div className="small muted">{shortDate(w.date)} · {w.minutes} min{w.long ? ' · sortie longue' : ''}</div></div>
              <button className="icon-btn" aria-label="Supprimer" onClick={() => remove('workouts', w.id)}><Icon name="trash" size={16} /></button>
            </div>
          ))}
        </div>
      ) : <p className="small muted">Une course, un match, une randonnée… ajoute-les pour adapter les repas autour.</p>}
      {(d.settings.training.length > 0 || upcoming.length > 0) && (
        <button className="btn secondary block" style={{ marginTop: 10 }} onClick={async () => { await A.planRange(t, 14, 'regenerate'); toast('Les 2 prochaines semaines tiennent compte des entraînements'); }}>Adapter les 2 prochaines semaines</button>
      )}

      <button className="card pad row" style={{ marginTop: 14, width: '100%', textAlign: 'left' }} onClick={() => setHelp(true)}>
        <span style={{ fontSize: 22 }}>⌚</span>
        <div className="grow"><div style={{ fontWeight: 600 }}>Connexion à l’app Forme (Fitness)</div><div className="small muted">Importer tes entraînements, avec ton accord</div></div>
        <Icon name="chevronR" size={18} />
      </button>

      <div className="section-title">Repas selon le besoin</div>
      <div className="grid2">
        {SPORT_CATS.map((c) => (
          <button key={c.id} className="card pad" style={{ textAlign: 'left' }} onClick={() => setCat(c.id)}>
            <div style={{ fontSize: 24 }}>{c.emoji}</div>
            <div style={{ fontWeight: 650, marginTop: 4, lineHeight: 1.2 }}>{c.label}</div>
            <div className="small muted">{counts[c.id]} recette{counts[c.id] > 1 ? 's' : ''}</div>
          </button>
        ))}
      </div>
      <button className="btn secondary block" style={{ marginTop: 12 }} onClick={() => setCustom(true)}><Icon name="filter" size={18} />Filtrer par besoins nutritionnels</button>

      {cat && <CatSheet cat={cat} onClose={() => setCat(null)} />}
      {custom && <MacroSheet onClose={() => setCustom(false)} />}
      {addW && <WorkoutSheet onClose={() => setAddW(false)} />}
      {addT && <TrainingSheet onClose={() => setAddT(false)} />}
      {help && <FitnessHelp onClose={() => setHelp(false)} />}
    </div>
  );
}

function CatSheet({ cat, onClose }: { cat: SportCat; onClose: () => void }) {
  const d = useData();
  const c = SPORT_CATS.find((x) => x.id === cat)!;
  const list = d.recipes.filter((r) => matchesSport(r, cat, d.ings) && checkRecipe(r, d.settings, d.ings).ok).sort((a, b) => perPortion(b, d.ings).prot - perPortion(a, d.ings).prot);
  return (
    <Sheet title={c.label} onClose={onClose}>
      <p className="small muted" style={{ marginTop: 0 }}>Critère : {c.rule} (valeurs par portion, estimées).</p>
      {list.length ? <div className="card list">{list.map((r) => <RecipeLine key={r.id} recipe={r} />)}</div> : <Empty title="Aucune recette compatible" />}
    </Sheet>
  );
}

function MacroSheet({ onClose }: { onClose: () => void }) {
  const d = useData();
  const [prot, setProt] = useState(25);
  const [kcalMax, setKcalMax] = useState(800);
  const [glucMin, setGlucMin] = useState(0);
  const [fibMin, setFibMin] = useState(0);
  const list = d.recipes.filter((r) => { const n = perPortion(r, d.ings); return n.prot >= prot && n.kcal <= kcalMax && n.gluc >= glucMin && n.fib >= fibMin && checkRecipe(r, d.settings, d.ings).ok; });
  return (
    <Sheet title="Besoins nutritionnels" onClose={onClose}>
      <div className="stack">
        <Field label={`Protéines minimum : ${prot} g`}><input type="range" min={0} max={60} step={5} value={prot} onChange={(e) => setProt(+e.target.value)} /></Field>
        <Field label={`Calories maximum : ${kcalMax} kcal`}><input type="range" min={300} max={1200} step={50} value={kcalMax} onChange={(e) => setKcalMax(+e.target.value)} /></Field>
        <Field label={`Glucides minimum : ${glucMin} g`}><input type="range" min={0} max={120} step={10} value={glucMin} onChange={(e) => setGlucMin(+e.target.value)} /></Field>
        <Field label={`Fibres minimum : ${fibMin} g`}><input type="range" min={0} max={15} step={1} value={fibMin} onChange={(e) => setFibMin(+e.target.value)} /></Field>
        <div className="small muted">{list.length} recette{list.length > 1 ? 's' : ''} · valeurs par portion (estimations)</div>
        {list.length ? <div className="card list">{list.map((r) => <RecipeLine key={r.id} recipe={r} />)}</div> : <Empty title="Aucune recette" text="Assouplis un critère." />}
      </div>
    </Sheet>
  );
}

function WorkoutSheet({ onClose, preset }: { onClose: () => void; preset?: { type: string; minutes: number; long: boolean; date: string } }) {
  const [v, setV] = useState(preset ?? { type: TYPES[0], minutes: 45, long: false, date: today() });
  return (
    <Sheet title="Séance" onClose={onClose} z={70}>
      <div className="stack">
        <Field label="Activité"><select className="input" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value })}>{[...new Set([v.type, ...TYPES])].map((x) => <option key={x}>{x}</option>)}</select></Field>
        <div className="grid2">
          <Field label="Date"><input className="input" type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></Field>
          <Field label="Durée (min)"><input className="input" inputMode="numeric" value={v.minutes} onChange={(e) => setV({ ...v, minutes: Number(e.target.value) || 0 })} /></Field>
        </div>
        <div className="row"><span className="grow">Sortie longue (≥ 90 min d’endurance)</span><button className={`switch ${v.long ? 'on' : ''}`} role="switch" aria-checked={v.long} onClick={() => setV({ ...v, long: !v.long })} /></div>
        <button className="btn block" onClick={async () => { await put('workouts', { id: uid('w'), ...v }); toast('Séance ajoutée'); onClose(); }}>Ajouter</button>
      </div>
    </Sheet>
  );
}

function TrainingSheet({ onClose }: { onClose: () => void }) {
  const d = useData();
  const [v, setV] = useState({ weekday: 2, type: TYPES[0], minutes: 45, long: false });
  return (
    <Sheet title="Jour d’entraînement" onClose={onClose}>
      <div className="stack">
        <Field label="Jour"><select className="input" value={v.weekday} onChange={(e) => setV({ ...v, weekday: +e.target.value })}>{[1, 2, 3, 4, 5, 6, 0].map((w) => <option key={w} value={w}>{WEEKDAY_NAMES[w]}</option>)}</select></Field>
        <Field label="Activité"><select className="input" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value })}>{TYPES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Durée (min)"><input className="input" inputMode="numeric" value={v.minutes} onChange={(e) => setV({ ...v, minutes: Number(e.target.value) || 0 })} /></Field>
        <div className="row"><span className="grow">Sortie longue</span><button className={`switch ${v.long ? 'on' : ''}`} role="switch" aria-checked={v.long} onClick={() => setV({ ...v, long: !v.long })} /></div>
        <button className="btn block" onClick={async () => { await updateSettings({ training: [...d.settings.training.filter((x) => x.weekday !== v.weekday), v] }); onClose(); }}>Enregistrer</button>
      </div>
    </Sheet>
  );
}

/** Lien appelé par un Raccourci iPhone : #sport?seance=Course à pied|60|1|2026-12-20 */
function ImportFromShortcut() {
  const [preset, setPreset] = useState<{ type: string; minutes: number; long: boolean; date: string } | null>(null);
  useEffect(() => {
    const m = location.hash.match(/seance=([^&]+)/);
    if (!m) return;
    const [type, minutes, long, date] = decodeURIComponent(m[1]).split('|');
    setPreset({ type: type || 'Entraînement', minutes: Math.round(Number(minutes) || 45), long: long === '1' || Number(minutes) >= 90, date: /^\d{4}-\d{2}-\d{2}$/.test(date ?? '') ? date : today() });
    history.replaceState(null, '', '#sport');
  }, []);
  if (!preset) return null;
  return (
    <>
      <div className="banner" style={{ marginBottom: 6 }}><span>⌚</span><span>Séance reçue depuis un Raccourci. Vérifie-la puis confirme pour l’ajouter.</span></div>
      <WorkoutSheet preset={preset} onClose={() => setPreset(null)} />
    </>
  );
}

function FitnessHelp({ onClose }: { onClose: () => void }) {
  const url = `${location.origin}${location.pathname}#sport?seance=`;
  return (
    <Sheet title="App Forme / Santé" onClose={onClose}>
      <div className="stack">
        <p style={{ margin: 0 }}>Apple ne permet pas aux web apps de lire directement les données Santé et Forme. Pour garder ton accord à chaque fois, la connexion passe par l’app <b>Raccourcis</b> : rien n’est envoyé sans que tu confirmes.</p>
        <div className="card list">
          {[
            'Ouvre Raccourcis → onglet Automatisation → « + » → « Entraînement Apple Watch » (ou « Heure de la journée » le soir).',
            'Ajoute l’action « Rechercher des échantillons de santé » : type Entraînements, date aujourd’hui, limite 1.',
            'Ajoute « Texte » : Type|Durée en minutes|1 si sortie longue|date (ex. Course à pied|75|0|2026-12-20).',
            `Ajoute « Ouvrir les URL » avec : ${url} suivi du texte.`,
            'Klerora - Repas s’ouvre et te demande de confirmer la séance : le planning s’adapte ensuite.',
          ].map((x, i) => <div key={i} className="step" style={{ padding: '12px 14px' }}><span className="num">{i + 1}</span><span>{x}</span></div>)}
        </div>
        <button className="btn secondary block" onClick={async () => { await navigator.clipboard?.writeText(url); toast('Adresse copiée'); }}><Icon name="copy" size={18} />Copier l’adresse pour le Raccourci</button>
        <p className="small muted">Tu peux aussi simplement saisir ta semaine type ou tes séances à la main ici.</p>
      </div>
    </Sheet>
  );
}
