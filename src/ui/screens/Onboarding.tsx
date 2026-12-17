// Questionnaire de première utilisation (ou rejoindre directement le foyer de son conjoint).
import { useState } from 'react';
import { getData, putMany, removeMany, updateSettings, useData } from '../../data/store';
import type { Person } from '../../data/types';
import * as A from '../../services/actions';
import { monday, today } from '../../services/dates';
import { useSync } from '../components/SyncBadge';
import { endQuestionnaire, takeInviteCode } from '../nav';
import { BudgetEditor, DietEditor, EquipEditor, HouseholdSheet, PersonForm, TastesEditor, newPerson } from './Profile';

const STEPS = ['Bienvenue', 'Foyer', 'Personnes', 'Alimentation', 'Goûts', 'Budget', 'Cuisine', 'Partage', 'C’est parti'];

export function Onboarding({ edit = false }: { edit?: boolean }) {
  const d = useData();
  const s = useSync();
  const [step, setStep] = useState(edit ? 1 : 0);
  const [count, setCount] = useState(edit ? Math.max(1, d.settings.servings) : 2);
  const [persons, setPersons] = useState<Person[]>(() => (d.persons.length ? d.persons : [newPerson('Alexandre'), { ...newPerson(''), sex: 'femme', height: 165, weight: 60 }]));
  const [pi, setPi] = useState(0);
  const [invite] = useState(() => takeInviteCode());
  const [hh, setHh] = useState<null | 'create' | 'join'>(invite ? 'join' : null);
  const [busy, setBusy] = useState(false);
  const next = () => setStep((x) => Math.min(STEPS.length - 1, x + 1));
  const back = () => (edit && step <= 1 ? endQuestionnaire() : setStep((x) => Math.max(0, x - 1)));

  // Rejoint un foyer déjà configuré : on attend ses données
  if (!edit && s.household && step === 0 && !d.settings.onboarded) {
    return (
      <div className="onb">
        <img className="onb-icon" src="./icon-192.png" alt="" />
        <h1 className="title-xl">Foyer rejoint</h1>
        <p className="muted">Récupération du planning, des courses et du profil du foyer… {s.status === 'syncing' ? '' : s.error ?? ''}</p>
        <div className="onb-foot">
          <button className="btn secondary block" onClick={() => setStep(1)}>Configurer moi-même</button>
        </div>
      </div>
    );
  }

  const finish = async () => {
    setBusy(true);
    if (edit) {
      // Profil modifié : les repas à venir sont recalculés (repas verrouillés et libres conservés)
      await A.planRange(today(), 365, 'regenerate');
      setBusy(false);
      endQuestionnaire();
      return;
    }
    await updateSettings({ onboarded: true, planVersion: 2, planStart: monday(today()), seed: Math.floor(Math.random() * 1e6) });
    await A.planYear();
    setBusy(false);
  };

  const content = (
    <div className="onb">
      <div className="onb-steps">{STEPS.map((x, i) => <i key={x} className={i <= step ? 'on' : ''} />)}</div>

      {step === 0 && (
        <>
          <div className="welcome-plate"><img src="./icon-192.png" alt="" /></div>
          <div className="eyebrow">Klerora · Maison</div>
          <h1 className="title-xl">Votre année de repas.</h1>
          <p>Des recettes variées et de saison, planifiées pour vous sur 365 jours. La liste de courses se fait seule, le budget est tenu, et tout est partagé avec votre conjoint·e.</p>
          <div className="onb-foot">
            <button className="btn block" onClick={next}>Configurer notre foyer</button>
            <button className="btn gold block" onClick={() => setHh('join')}>Rejoindre le foyer de mon conjoint</button>
            <p className="small" style={{ textAlign: 'center', margin: '4px 0 0' }}>Votre conjoint·e a déjà configuré l’app ? Rejoignez son foyer avec son code : tout est déjà prêt.</p>
          </div>
        </>
      )}

      {step === 1 && (
        <>
          {edit && <div className="eyebrow">Modifier le profil</div>}
          <h1 className="title-xl">Votre foyer</h1>
          <p className="muted">Pour combien de personnes cuisinez-vous ? Chaque personne renseigne ensuite son âge, sa taille, son poids et son objectif.</p>
          <div className="pick" style={{ margin: '12px 0' }}>{[1, 2, 3, 4, 5, 6].map((n) => <button key={n} className={count === n ? 'on' : ''} onClick={() => setCount(n)}>{n} personne{n > 1 ? 's' : ''}</button>)}</div>
          <p className="small muted">Toutes les quantités et la liste de courses s’adaptent. Modifiable à tout moment, même repas par repas.</p>
          <div className="onb-foot">
            <button className="btn block" onClick={() => { const ps = [...persons]; const want = Math.max(1, Math.min(count, 6)); while (ps.length < want) ps.push(newPerson('')); setPersons(ps.slice(0, want)); setPi(0); next(); }}>Continuer</button>
            <button className="btn ghost block" onClick={back}>Retour</button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <h1 className="title-xl">{persons.length > 1 ? `Personne ${pi + 1} sur ${persons.length}` : 'Vous'}</h1>
          <p className="muted">Pour des repères nutritionnels indicatifs (jamais un avis médical).</p>
          <PersonForm value={persons[pi]} onChange={(p) => setPersons(persons.map((x, i) => (i === pi ? p : x)))} />
          <div className="onb-foot">
            <button className="btn block" disabled={!persons[pi].name.trim()} onClick={() => { if (pi < persons.length - 1) setPi(pi + 1); else next(); }}>Continuer</button>
            <button className="btn ghost block" onClick={() => (pi > 0 ? setPi(pi - 1) : back())}>Retour</button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <h1 className="title-xl">Alimentation</h1>
          <p className="muted">Régime, allergies et intolérances : ces ingrédients ne seront jamais proposés.</p>
          <DietEditor />
          <div className="onb-foot"><button className="btn block" onClick={next}>Continuer</button><button className="btn ghost block" onClick={back}>Retour</button></div>
        </>
      )}

      {step === 4 && (
        <>
          <h1 className="title-xl">Vos goûts</h1>
          <p className="muted">Facultatif : affinez ce que vous aimez ou non. Par défaut, une cuisine saine, équilibrée et très variée.</p>
          <TastesEditor />
          <div className="onb-foot"><button className="btn block" onClick={next}>Continuer</button><button className="btn ghost block" onClick={back}>Retour</button></div>
        </>
      )}

      {step === 5 && (
        <>
          <h1 className="title-xl">Budget</h1>
          <p className="muted">Budget alimentaire de la semaine pour tout le foyer.</p>
          <BudgetEditor />
          <div className="onb-foot"><button className="btn block" onClick={next}>Continuer</button><button className="btn ghost block" onClick={back}>Retour</button></div>
        </>
      )}

      {step === 6 && (
        <>
          <h1 className="title-xl">Votre cuisine</h1>
          <p className="muted">Quel équipement avez-vous ?</p>
          <EquipEditor />
          <div className="onb-foot">
            <button className="btn block" onClick={async () => {
              const keep = persons.filter((p) => p.name.trim());
              await putMany('persons', keep);
              const gone = getData().persons.filter((p) => !keep.some((k) => k.id === p.id)).map((p) => p.id);
              if (gone.length) await removeMany('persons', gone);
              await updateSettings({ servings: count });
              next();
            }}>Continuer</button>
            <button className="btn ghost block" onClick={back}>Retour</button>
          </div>
        </>
      )}

      {step === 7 && (
        <>
          <h1 className="title-xl">Partager avec votre conjoint·e</h1>
          <p className="muted">Créez le foyer pour avoir le même planning, la même liste de courses (cochée en direct) et le même budget sur vos deux iPhone. Sans compte ni mot de passe.</p>
          {s.household ? (
            <div className="card pad" style={{ textAlign: 'center' }}>
              <div className="small muted">Code du foyer à donner à votre conjoint·e</div>
              <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '0.08em' }}>{s.household.code}</div>
            </div>
          ) : null}
          <div className="onb-foot">
            {s.household ? <button className="btn block" onClick={next}>Continuer</button> : <button className="btn block" onClick={() => setHh('create')}>Créer notre foyer partagé</button>}
            {!s.household && <button className="btn secondary block" onClick={() => setHh('join')}>J’ai déjà un code (Klerora - Projets)</button>}
            {!s.household && <button className="btn ghost block" onClick={next}>Plus tard</button>}
            <button className="btn ghost block" onClick={back}>Retour</button>
          </div>
        </>
      )}

      {step === 8 && (
        <>
          <img className="onb-icon" src="./icon-192.png" alt="" />
          <div className="eyebrow">Dernière étape</div>
          <h1 className="title-xl">Tout est prêt.</h1>
          {edit ? <p className="muted">Vos repas à venir vont être recalculés selon votre nouveau profil. Les repas verrouillés 🔒 et les repas libres sont conservés.</p> : <p className="muted">L’app va planifier les déjeuners et dîners des 365 prochains jours : variés, de saison, dans votre budget et sans vos allergènes. Vous pourrez remplacer, déplacer ou verrouiller n’importe quel repas.</p>}
          <div className="onb-foot">
            <button className="btn block" disabled={busy} onClick={finish}>{busy ? 'Planification…' : edit ? 'Mettre à jour nos repas' : 'Planifier notre année'}</button>
            <button className="btn ghost block" onClick={back}>Retour</button>
          </div>
        </>
      )}

      {hh && <HouseholdSheet mode={hh} initialCode={invite ?? undefined} hasData={getData().plan.size > 0 || getData().persons.length > 0} onClose={() => setHh(null)} onDone={() => setStep(7)} />}
    </div>
  );
  return step === 0 ? <div className="welcome-wrap">{content}</div> : content;
}