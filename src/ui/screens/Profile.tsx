// Profil : foyer et synchronisation, personnes, alimentation, budget, équipement, notifications, données.
import { useEffect, useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import { clearInviteCode, startQuestionnaire, takeInviteCode } from '../nav';
import { exportJSON, getData, importJSON, put, remove, uid, updateSettings, useData, wipeLocal } from '../../data/store';
import { NUTRITION_SOURCE, PRICE_SOURCE } from '../../data/ingredients';
import {
  ACTIVITIES, ALLERGENS, CUISINES, DIETS, ENSEIGNES, EQUIPMENTS, GOALS, INTOLERANCES, type Allergen, type Cuisine, type Diet,
  type Equipment, type HouseholdSettings, type Intolerance, type Person,
} from '../../data/types';
import { APP_NAME, APP_VERSION } from '../../config';
import * as A from '../../services/actions';
import { WEEKDAY_NAMES } from '../../services/dates';
import { computeNotifs, toICS } from '../../services/notifs';
import { estimateNeeds, NEEDS_DISCLAIMER } from '../../services/needs';
import { disablePush, enablePush, pushState, testPush, type PushState } from '../../services/push';
import { SAFETY_SOURCE } from '../../services/stock';
import * as sync from '../../services/sync';
import { Icon } from '../components/Icon';
import { Confirm, Field, Segmented, Sheet, Stepper, SwitchRow, Top, shareFile, toast } from '../components/ui';
import { useSync } from '../components/SyncBadge';

export function Profile() {
  const d = useData();
  const [sheet, setSheet] = useState<null | 'person' | 'diet' | 'tastes' | 'budget' | 'equip' | 'notifs' | 'data'>(null);
  const [person, setPerson] = useState<Person | null>(null);
  const s = d.settings;
  return (
    <div className="screen">
      <Top title="Réglages" eyebrow={s.householdName} assistant={false} />

      <Household />

      {d.persons.length === 0 && (
        <div className="card pad stack" style={{ marginTop: 18, boxShadow: 'var(--shadow), inset 0 0 0 1px rgba(176,144,90,0.35)' }}>
          <div className="eyebrow" style={{ marginBottom: 0 }}>Profil incomplet</div>
          <div className="rname">Présentez-vous en 2 minutes</div>
          <div className="small muted">Âge, taille, poids, objectif, allergies, goûts et budget : l’app adapte les repas et les quantités à chacun.</div>
          <button className="btn block" onClick={() => startQuestionnaire()}>Remplir le questionnaire</button>
        </div>
      )}

      <div className="section-title"><span>Personnes du foyer</span><button className="link" onClick={() => { setPerson(null); setSheet('person'); }}>+ Ajouter</button></div>
      <div className="card list">
        {d.persons.map((p) => {
          const n = estimateNeeds(p);
          return (
            <button key={p.id} className="list-btn" onClick={() => { setPerson(p); setSheet('person'); }}>
              <span style={{ fontSize: 22 }}>{p.sex === 'femme' ? '👩' : '👨'}</span>
              <div className="grow"><div style={{ fontWeight: 600 }}>{p.name}</div><div className="small muted">{p.age} ans · {p.height} cm · {p.weight} kg · ≈ {n.kcal} kcal/j</div></div>
              <Icon name="chevronR" size={18} />
            </button>
          );
        })}
        {!d.persons.length && <div className="list-btn muted">Aucune personne renseignée</div>}
        <div className="row" style={{ padding: '12px 14px' }}>
          <div className="grow"><div style={{ fontWeight: 500 }}>Portions par repas</div><div className="small muted">Quantités des recettes et des courses</div></div>
          <Stepper value={s.servings} onChange={(v) => updateSettings({ servings: v })} />
        </div>
      </div>

      <div className="section-title">Alimentation</div>
      <div className="card list">
        <Item icon="🥗" title="Régime, allergies, intolérances" sub={[DIETS.find((x) => x.id === s.diet)?.label, ...s.allergies.map((a) => ALLERGENS.find((x) => x.id === a)?.label), ...s.intolerances.map((i) => INTOLERANCES.find((x) => x.id === i)?.label)].filter(Boolean).join(' · ')} onClick={() => setSheet('diet')} />
        <Item icon="😋" title="Goûts et cuisines" sub={`${s.likes.length} aimés · ${s.dislikes.length} détestés`} onClick={() => setSheet('tastes')} />
        <Item icon="💶" title="Budget et enseigne" sub={`${s.budgetMin} – ${s.budgetMax} € / semaine · ${s.enseigne}`} onClick={() => setSheet('budget')} />
        <Item icon="🍳" title="Équipement de cuisine" sub={s.equipment.map((e) => EQUIPMENTS.find((x) => x.id === e)?.label).join(', ')} onClick={() => setSheet('equip')} />
      </div>

      <button className="btn secondary block" style={{ marginTop: 12 }} onClick={() => startQuestionnaire()}><Icon name="repeat" size={18} />Refaire le questionnaire</button>

      <div className="section-title">Application</div>
      <div className="card list">
        <Item icon="🔔" title="Notifications et rappels" sub={s.notifs.enabled ? 'Activés' : 'Désactivés'} onClick={() => setSheet('notifs')} />
        <Item icon="💾" title="Données et sauvegarde" sub="Exporter, importer, réinitialiser" onClick={() => setSheet('data')} />
        <div className="row" style={{ padding: '12px 14px' }}>
          <span className="grow" style={{ fontWeight: 500 }}>Apparence</span>
          <select className="input" style={{ width: 'auto', minHeight: 36, padding: '4px 32px 4px 10px', fontSize: 14 }} value={s.theme} onChange={(e) => updateSettings({ theme: e.target.value as HouseholdSettings['theme'] })}>
            <option value="auto">Automatique</option><option value="clair">Clair</option><option value="sombre">Sombre</option>
          </select>
        </div>
      </div>

      <div className="card pad" style={{ marginTop: 18 }}>
        <div style={{ fontWeight: 650 }}>{APP_NAME} <span className="muted small">v{APP_VERSION}</span></div>
        <div className="small muted" style={{ marginTop: 6 }}>
          Nutrition : {NUTRITION_SOURCE} — valeurs estimées. Prix : {PRICE_SOURCE}. Sécurité alimentaire : {SAFETY_SOURCE} Les repères de besoins ne remplacent pas un avis médical. Une création Klerora.
        </div>
      </div>

      {sheet === 'person' && <PersonSheet person={person} onClose={() => setSheet(null)} />}
      {sheet === 'diet' && <Sheet title="Régime et allergies" onClose={() => setSheet(null)}><DietEditor /></Sheet>}
      {sheet === 'tastes' && <Sheet title="Goûts et cuisines" onClose={() => setSheet(null)}><TastesEditor /></Sheet>}
      {sheet === 'budget' && <Sheet title="Budget et enseigne" onClose={() => setSheet(null)}><BudgetEditor /></Sheet>}
      {sheet === 'equip' && <Sheet title="Équipement" onClose={() => setSheet(null)}><EquipEditor /></Sheet>}
      {sheet === 'notifs' && <NotifSheet onClose={() => setSheet(null)} />}
      {sheet === 'data' && <DataSheet onClose={() => setSheet(null)} />}
    </div>
  );
}

function Item({ icon, title, sub, onClick }: { icon: string; title: string; sub?: string; onClick: () => void }) {
  return (
    <button className="list-btn" onClick={onClick}>
      <span style={{ fontSize: 22 }}>{icon}</span>
      <div className="grow" style={{ minWidth: 0 }}><div style={{ fontWeight: 600 }}>{title}</div>{sub && <div className="small muted ellipsis">{sub}</div>}</div>
      <Icon name="chevronR" size={18} />
    </button>
  );
}

// ---------- Foyer partagé ----------

export function inviteLink(code: string) {
  return `${location.origin}${location.pathname}#rejoindre=${code}`;
}

function QrCode({ text, size = 180 }: { text: string; size?: number }) {
  const svg = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }, [text]);
  return <div className="qr" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function Household() {
  const s = useSync();
  const d = useData();
  const [members, setMembers] = useState<sync.Member[]>([]);
  const [invite] = useState(() => (s.household ? null : takeInviteCode()));
  const [mode, setMode] = useState<null | 'create' | 'join'>(invite ? 'join' : null);
  const [leave, setLeave] = useState(false);
  const [qr, setQr] = useState(false);
  useEffect(() => { if (s.household) sync.members().then(setMembers).catch(() => undefined); }, [s.household?.id, s.lastSync]);
  const share = async () => {
    const code = s.household!.code;
    const text = `Rejoins notre foyer sur Klerora - Repas : ouvre ce lien sur ton iPhone (Safari), puis ajoute l’app à l’écran d’accueil.\n${inviteLink(code)}\nCode du foyer : ${code}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Klerora - Repas', text });
      else { await navigator.clipboard?.writeText(text); toast('Invitation copiée'); }
    } catch { /* partage annulé */ }
  };
  const statusText = !s.household ? '' : s.status === 'ok' ? `Synchronisé${s.lastSync ? ` à ${new Date(s.lastSync).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}` : s.status === 'offline' ? `Hors connexion · ${s.pending} modification${s.pending > 1 ? 's' : ''} en attente` : s.status === 'syncing' ? 'Synchronisation…' : s.error ?? '';
  return (
    <>
      <div className="section-title" style={{ marginTop: 6 }}>Foyer et synchronisation</div>
      {s.household ? (
        <div className="card pad stack">
          <div className="row">
            <span className="ico-round gold"><Icon name="people" size={20} /></span>
            <div className="grow"><div className="rname">{s.household.name}</div><div className="small muted">{members.length ? members.map((m) => m.display_name || 'Sans nom').join(' · ') : 'Foyer partagé'}</div></div>
            <button className="icon-btn" aria-label="Synchroniser maintenant" onClick={() => sync.syncNow()}><Icon name="sync" size={18} /></button>
          </div>
          <div className="code-box">
            <div className="eyebrow" style={{ marginBottom: 4 }}>Code de synchronisation</div>
            <div className="code">{s.household.code}</div>
            <div className="small muted">{statusText}</div>
          </div>
          <div className="grid2">
            <button className="btn secondary" onClick={async () => { await navigator.clipboard?.writeText(s.household!.code); toast('Code copié'); }}><Icon name="copy" size={18} />Copier</button>
            <button className="btn secondary" onClick={() => setQr(true)}><Icon name="grid" size={18} />QR code</button>
          </div>
          <button className="btn block" onClick={share}><Icon name="share" size={18} />Inviter mon conjoint</button>
          <PushControl />
          <button className="btn ghost block" style={{ color: 'var(--danger)' }} onClick={() => setLeave(true)}>Quitter le foyer sur ce téléphone</button>
        </div>
      ) : (
        <div className="card pad stack">
          <div className="small muted">Partagez le même planning, la même liste de courses et le même budget avec votre conjoint·e, en direct sur vos deux iPhone. Sans compte ni mot de passe : un simple code suffit.</div>
          <div className="banner"><Icon name="info" size={18} /><span><b>Vous avez déjà un foyer dans Klerora - Projets ?</b> Touchez « Rejoindre » et saisissez le même code (FOYER-…) : vos deux applis partageront le même foyer.</span></div>
          <div className="grid2">
            <button className="btn" onClick={() => setMode('join')}>Rejoindre</button>
            <button className="btn secondary" onClick={() => setMode('create')}>Créer un foyer</button>
          </div>
        </div>
      )}
      {mode && <HouseholdSheet mode={mode} initialCode={invite ?? undefined} hasData={d.plan.size > 0 || d.persons.length > 0} onClose={() => setMode(null)} />}
      {qr && s.household && (
        <Sheet title="Inviter avec un QR code" onClose={() => setQr(false)}>
          <div className="stack" style={{ justifyItems: 'center', textAlign: 'center' }}>
            <div className="qr-frame"><QrCode text={inviteLink(s.household.code)} size={210} /></div>
            <div className="code">{s.household.code}</div>
            <p className="small muted" style={{ maxWidth: 320 }}>Sur l’autre iPhone, ouvre l’appareil photo et vise ce code : Safari ouvre Klerora - Repas avec le code déjà rempli. Ajoute ensuite l’app à l’écran d’accueil.</p>
          </div>
        </Sheet>
      )}
      {leave && <Confirm title="Quitter le foyer ?" text="Les données restent sur ce téléphone mais ne seront plus partagées. Vous pourrez rejoindre à nouveau avec le code." confirmLabel="Quitter" onConfirm={async () => { await sync.leaveHousehold(); toast('Foyer quitté'); }} onClose={() => setLeave(false)} />}
    </>
  );
}

export function HouseholdSheet({ mode, hasData, onClose, onDone, initialCode }: { mode: 'create' | 'join'; hasData: boolean; onClose: () => void; onDone?: () => void; initialCode?: string }) {
  const d = getData();
  const [name, setName] = useState(d.persons[0]?.name ?? '');
  const [hname, setHname] = useState(d.settings.householdName || 'Notre foyer');
  const [code, setCode] = useState(initialCode ?? '');
  const [share, setShare] = useState(!hasData ? false : true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true);
    setErr('');
    try {
      if (mode === 'create') {
        await updateSettings({ householdName: hname });
        await sync.createHousehold(hname, name);
      } else {
        const c = code.trim().toUpperCase().replace(/^(?!FOYER-)/, 'FOYER-');
        await sync.joinHousehold(c, name, share);
        clearInviteCode();
        location.hash = 'accueil';
      }
      toast(mode === 'create' ? 'Foyer créé' : 'Foyer rejoint · synchronisation en cours');
      onClose();
      onDone?.();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title={mode === 'create' ? 'Créer le foyer' : 'Rejoindre un foyer'} onClose={onClose} z={70}>
      <div className="stack">
        <Field label="Ton prénom (visible par l’autre membre)"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        {mode === 'create' ? (
          <Field label="Nom du foyer"><input className="input" value={hname} onChange={(e) => setHname(e.target.value)} /></Field>
        ) : (
          <>
            <Field label="Code du foyer"><input className="input" value={code} placeholder="FOYER-XXXXXX" autoCapitalize="characters" onChange={(e) => setCode(e.target.value)} /></Field>
            {hasData && <div className="card"><SwitchRow label="Ajouter mes données au foyer" hint="Sinon, ce téléphone reprend uniquement les données du foyer" on={share} onChange={setShare} /></div>}
            <div className="small muted">Le code se trouve dans les réglages de l’autre téléphone, ou dans Klerora - Projets si vous l’utilisez déjà : c’est le même foyer.</div>
          </>
        )}
        {err && <div className="alert danger"><Icon name="alert" size={18} /><span>{err}</span></div>}
        <button className="btn block" disabled={busy || !name.trim() || (mode === 'join' && code.trim().length < 6)} onClick={go}>{busy ? 'Connexion…' : mode === 'create' ? 'Créer et obtenir le code' : 'Rejoindre'}</button>
        <div className="small muted">Aucun compte ni mot de passe : le code suffit. Les données sont protégées sur le serveur, seuls les membres du foyer y ont accès.</div>
      </div>
    </Sheet>
  );
}

function PushControl() {
  const [st, setSt] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { pushState().then(setSt).catch(() => setSt('unsupported')); }, []);
  if (!st) return null;
  const msg: Record<PushState, string> = {
    'needs-install': 'Pour recevoir les notifications sur iPhone : Safari → Partager → « Sur l’écran d’accueil », puis ouvre l’app depuis l’icône.',
    unsupported: 'Ce navigateur ne gère pas les notifications. Utilise l’export Calendrier (Profil → Notifications).',
    denied: 'Notifications refusées : Réglages iPhone → Notifications → Klerora - Repas.',
    'no-household': 'Crée ou rejoins un foyer pour activer les notifications.',
    off: 'Recevoir les rappels (repas, courses, décongélation, dates limites) sur ce téléphone.',
    on: 'Notifications activées sur ce téléphone.',
  };
  return (
    <div className="card" style={{ background: 'var(--surface-2)', padding: 14 }}>
      <div className="row"><span style={{ fontSize: 20 }}>🔔</span><div className="grow small">{msg[st]}</div></div>
      {(st === 'off' || st === 'on') && (
        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          {st === 'off' ? (
            <button className="btn grow" disabled={busy} onClick={async () => { setBusy(true); try { setSt(await enablePush()); toast('Notifications activées'); } catch (e) { toast((e as Error).message, { error: true }); } setBusy(false); }}>Activer</button>
          ) : (
            <>
              <button className="btn secondary grow" disabled={busy} onClick={async () => { setBusy(true); try { const r = await testPush(); toast(r.sent ? 'Notification de test envoyée' : 'Aucun appareil abonné', { error: !r.sent }); } catch (e) { toast((e as Error).message, { error: true }); } setBusy(false); }}>Tester</button>
              <button className="btn ghost" onClick={async () => { await disablePush(); setSt('off'); }}>Désactiver</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- Éditeurs réutilisés par le questionnaire ----------

export function PersonForm({ value, onChange }: { value: Person; onChange: (p: Person) => void }) {
  const set = (patch: Partial<Person>) => onChange({ ...value, ...patch });
  const n = estimateNeeds(value);
  return (
    <div className="stack">
      <Field label="Prénom"><input className="input" value={value.name} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Segmented value={value.sex} onChange={(v) => set({ sex: v })} options={[{ id: 'femme', label: 'Femme' }, { id: 'homme', label: 'Homme' }]} />
      <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
        <Field label="Âge"><input className="input" inputMode="numeric" value={value.age || ''} onChange={(e) => set({ age: Number(e.target.value) || 0 })} /></Field>
        <Field label="Taille (cm)"><input className="input" inputMode="numeric" value={value.height || ''} onChange={(e) => set({ height: Number(e.target.value) || 0 })} /></Field>
        <Field label="Poids (kg)"><input className="input" inputMode="decimal" value={value.weight || ''} onChange={(e) => set({ weight: Number(e.target.value.replace(',', '.')) || 0 })} /></Field>
      </div>
      <Field label="Activité physique"><select className="input" value={value.activity} onChange={(e) => set({ activity: e.target.value as Person['activity'] })}>{ACTIVITIES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></Field>
      <Field label="Objectif"><select className="input" value={value.goal} onChange={(e) => set({ goal: e.target.value as Person['goal'] })}>{GOALS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select></Field>
      {value.age > 0 && value.height > 0 && value.weight > 0 && <div className="small muted">Repère : ≈ {n.kcal} kcal et {n.protMin}–{n.protMax} g de protéines par jour. {NEEDS_DISCLAIMER}</div>}
    </div>
  );
}

export const newPerson = (name = ''): Person => ({ id: uid('p'), name, sex: 'homme', age: 30, height: 175, weight: 72, activity: 'modere', goal: 'forme' });

function PersonSheet({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const [p, setP] = useState<Person>(person ?? newPerson());
  const [del, setDel] = useState(false);
  return (
    <Sheet title={person ? person.name : 'Nouvelle personne'} onClose={onClose}>
      <PersonForm value={p} onChange={setP} />
      <div className="stack" style={{ marginTop: 14 }}>
        <button className="btn block" disabled={!p.name.trim()} onClick={async () => { await put('persons', p); if (!person) await updateSettings({ servings: getData().persons.length }); onClose(); }}>Enregistrer</button>
        {person && <button className="btn ghost block" style={{ color: 'var(--danger)' }} onClick={() => setDel(true)}>Retirer du foyer</button>}
      </div>
      {del && <Confirm title="Retirer cette personne ?" text={p.name} confirmLabel="Retirer" onConfirm={async () => { await remove('persons', p.id); onClose(); }} onClose={() => setDel(false)} />}
    </Sheet>
  );
}

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

export function DietEditor() {
  const s = useData().settings;
  return (
    <div className="stack">
      <Field label="Régime alimentaire"><select className="input" value={s.diet} onChange={(e) => updateSettings({ diet: e.target.value as Diet })}>{DIETS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Field>
      {s.diet !== 'vegetarien' && s.diet !== 'vegan' && (
        <div className="row">
          <div className="grow"><div style={{ fontWeight: 500 }}>Repas végétariens par semaine</div><div className="small muted">Environ, sur 14 repas. Les autres contiennent viande ou poisson.</div></div>
          <Stepper value={s.vegPerWeek ?? 2} min={0} max={14} onChange={(v) => updateSettings({ vegPerWeek: v })} />
        </div>
      )}
      <div className="field"><span>Allergies (jamais proposées)</span>
        <div className="pick">{ALLERGENS.map((a) => <button key={a.id} className={`bad ${s.allergies.includes(a.id) ? 'on' : ''}`} onClick={() => updateSettings({ allergies: toggle<Allergen>(s.allergies, a.id) })}>{a.label}</button>)}</div>
      </div>
      <div className="field"><span>Intolérances</span>
        <div className="pick">{INTOLERANCES.map((a) => <button key={a.id} className={`bad ${s.intolerances.includes(a.id) ? 'on' : ''}`} onClick={() => updateSettings({ intolerances: toggle<Intolerance>(s.intolerances, a.id) })}>{a.label}</button>)}</div>
      </div>
      <div className="small muted">Les recettes et l’assistant ne proposent jamais un ingrédient exclu. Pour une allergie sévère, vérifiez toujours les étiquettes : un produit du commerce peut contenir des traces.</div>
    </div>
  );
}

const TASTE_IDS = ['poulet-filet', 'boeuf-hache-15', 'porc-filet', 'saumon', 'cabillaud', 'crevettes', 'oeuf', 'tofu', 'lentilles-corail', 'pois-chiches', 'champignons', 'courgette', 'aubergine', 'poivron', 'brocoli', 'chou-fleur', 'epinards', 'patate-douce', 'butternut', 'avocat', 'chevre', 'feta', 'mozzarella', 'olives', 'lait-coco', 'coriandre', 'piment', 'pates', 'riz-basmati', 'quinoa', 'semoule', 'moules', 'agneau', 'lardons', 'endive', 'fenouil'];

export function TastesEditor() {
  const d = useData();
  const s = d.settings;
  return (
    <div className="stack">
      <div className="field"><span>J’aime (proposé plus souvent)</span>
        <div className="pick">{TASTE_IDS.map((id) => <button key={id} className={s.likes.includes(id) ? 'on' : ''} onClick={() => updateSettings({ likes: toggle(s.likes, id), dislikes: s.dislikes.filter((x) => x !== id) })}>{d.ings.get(id)?.name}</button>)}</div>
      </div>
      <div className="field"><span>Je n’aime pas (jamais proposé)</span>
        <div className="pick">{TASTE_IDS.map((id) => <button key={id} className={`bad ${s.dislikes.includes(id) ? 'on' : ''}`} onClick={() => updateSettings({ dislikes: toggle(s.dislikes, id), likes: s.likes.filter((x) => x !== id) })}>{d.ings.get(id)?.name}</button>)}</div>
      </div>
      <div className="field"><span>Cuisines</span>
        <div className="card list">
          {CUISINES.map((c) => {
            const w = s.cuisines[c.id] ?? 1;
            return (
              <div key={c.id} className="row" style={{ padding: '8px 12px' }}>
                <span className="grow">{c.emoji} {c.label}</span>
                <div className="segmented" style={{ width: 210 }}>
                  {[[0, 'Jamais'], [1, 'Normal'], [2, 'Souvent']].map(([v, l]) => <button key={v} className={w === v ? 'on' : ''} onClick={() => updateSettings({ cuisines: { ...s.cuisines, [c.id]: v as number } as Record<Cuisine, number> })}>{l}</button>)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="small muted">La variété reste un critère fort : même les cuisines « Souvent » ne reviennent pas tous les jours.</div>
    </div>
  );
}

export function BudgetEditor() {
  const s = useData().settings;
  const [min, setMin] = useState(String(s.budgetMin));
  const [max, setMax] = useState(String(s.budgetMax));
  const save = () => { const a = Number(min.replace(',', '.')) || 0; updateSettings({ budgetMin: a, budgetMax: Math.max(a, Number(max.replace(',', '.')) || 0) }); };
  return (
    <div className="stack">
      <div className="grid2">
        <Field label="Budget min (€/semaine)"><input className="input" inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} onBlur={save} /></Field>
        <Field label="Budget max (€/semaine)"><input className="input" inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} onBlur={save} /></Field>
      </div>
      <Field label="Enseigne principale"><select className="input" value={s.enseigne} onChange={(e) => updateSettings({ enseigne: e.target.value })}>{ENSEIGNES.filter((x) => x !== 'Boulangerie').map((x) => <option key={x}>{x}</option>)}</select></Field>
      <div className="small muted">Pain : boulangerie traditionnelle. Fruits et légumes : Grand Frais en référence. Les prix restent des estimations tant que vous n’avez pas saisi vos prix réels.</div>
    </div>
  );
}

export function EquipEditor() {
  const s = useData().settings;
  return (
    <div className="stack">
      <div className="pick">{EQUIPMENTS.map((e) => <button key={e.id} className={s.equipment.includes(e.id) ? 'on' : ''} onClick={() => updateSettings({ equipment: toggle<Equipment>(s.equipment, e.id) })}>{e.label}</button>)}</div>
      <div className="small muted">Les recettes qui demandent un appareil absent (four, mixeur…) ne sont pas proposées.</div>
    </div>
  );
}

function NotifSheet({ onClose }: { onClose: () => void }) {
  const d = useData();
  const n = d.settings.notifs;
  const set = (patch: Partial<typeof n>) => updateSettings({ notifs: { ...n, ...patch } });
  return (
    <Sheet title="Notifications" onClose={onClose}>
      <div className="card list">
        <SwitchRow label="Rappels activés" on={n.enabled} onChange={(v) => set({ enabled: v })} />
        <SwitchRow label="Préparation des repas" hint={`${n.prepLunch} et ${n.prepDinner}`} on={n.prep} onChange={(v) => set({ prep: v })} />
        {n.prep && (
          <div className="grid2" style={{ padding: '0 14px 12px' }}>
            <Field label="Déjeuner"><input className="input" type="time" value={n.prepLunch} onChange={(e) => set({ prepLunch: e.target.value })} /></Field>
            <Field label="Dîner"><input className="input" type="time" value={n.prepDinner} onChange={(e) => set({ prepDinner: e.target.value })} /></Field>
          </div>
        )}
        <SwitchRow label="Jour de courses" hint={`${WEEKDAY_NAMES[n.shoppingDay]} à ${n.shoppingTime}`} on={n.shopping} onChange={(v) => set({ shopping: v })} />
        {n.shopping && (
          <div className="grid2" style={{ padding: '0 14px 12px' }}>
            <select className="input" value={n.shoppingDay} onChange={(e) => set({ shoppingDay: +e.target.value })}>{[1, 2, 3, 4, 5, 6, 0].map((w) => <option key={w} value={w}>{WEEKDAY_NAMES[w]}</option>)}</select>
            <input className="input" type="time" value={n.shoppingTime} onChange={(e) => set({ shoppingTime: e.target.value })} />
          </div>
        )}
        <SwitchRow label="Décongélation" hint="La veille à 20 h, si un plat prévu en a besoin" on={n.thaw} onChange={(v) => set({ thaw: v })} />
        <SwitchRow label="Produits qui expirent" hint="La veille de la date limite, à 9 h" on={n.expiry} onChange={(v) => set({ expiry: v })} />
        <SwitchRow label="Planification de la semaine" hint={`${WEEKDAY_NAMES[n.planningDay]} à ${n.planningTime}`} on={n.planning} onChange={(v) => set({ planning: v })} />
      </div>
      <div className="section-title">Sans notifications push</div>
      <p className="small muted" style={{ marginTop: 0 }}>Ajoute les rappels des 14 prochains jours à ton Calendrier iPhone (avec alertes). À refaire chaque semaine si besoin.</p>
      <button className="btn secondary block" onClick={() => shareFile('klerora-repas-rappels.ics', toICS(computeNotifs(d.settings, d.plan, d.recipeMap, d.ings, d.stock)), 'text/calendar')}><Icon name="calendar" size={18} />Exporter vers le Calendrier</button>
    </Sheet>
  );
}

function DataSheet({ onClose }: { onClose: () => void }) {
  const [wipe, setWipe] = useState(false);
  return (
    <Sheet title="Données" onClose={onClose}>
      <div className="stack">
        <button className="btn secondary block" onClick={() => shareFile(`klerora-repas-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`, exportJSON(), 'application/json')}><Icon name="download" size={18} />Exporter une sauvegarde</button>
        <label className="btn secondary block">
          <Icon name="upload" size={18} />Importer une sauvegarde
          <input type="file" accept="application/json,.json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { await importJSON(await f.text()); toast('Sauvegarde importée'); } catch (err) { toast((err as Error).message, { error: true }); } }} />
        </label>
        <button className="btn secondary block" onClick={async () => { const n = await A.planYear(); toast(n ? `${n} repas planifiés` : 'Année déjà complète'); }}>Compléter le planning de l’année</button>
        <button className="btn ghost block" style={{ color: 'var(--danger)' }} onClick={() => setWipe(true)}>Effacer les données de ce téléphone</button>
        <div className="small muted">Les données sont stockées sur le téléphone et, si un foyer est créé, sur le serveur sécurisé du foyer. Rien n’est stocké dans le code de l’app ni sur GitHub.</div>
      </div>
      {wipe && <Confirm title="Tout effacer sur ce téléphone ?" text="Le foyer en ligne n’est pas supprimé : vous pourrez le rejoindre à nouveau avec son code." confirmLabel="Effacer" onConfirm={async () => { await wipeLocal(); location.hash = 'accueil'; location.reload(); }} onClose={() => setWipe(false)} />}
    </Sheet>
  );
}
