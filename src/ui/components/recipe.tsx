// Composants liés aux recettes : visuel, carte repas, fiche complète, remplacement, éditeur.
import { useMemo, useRef, useState } from 'react';
import { useData } from '../../data/store';
import { ALLERGENS, CUISINES, RAYONS, type PlanEntry, type Recipe, type Slot } from '../../data/types';
import { NUTRITION_SOURCE, PRICE_SOURCE } from '../../data/ingredients';
import * as A from '../../services/actions';
import { addDays, longDate, relDay, today } from '../../services/dates';
import {
  checkRecipe, euros, FILTERS, fmtQty, matchesFilter, offSeason, perPortion, recipeAllergens, recipeCost, recipeNutriTotal,
  safetyIssues, scaleQty, totalTime, type Filter,
} from '../../services/nutrition';
import { cheaperIngredients } from '../../services/budget';
import { entryId, SLOT_LABEL, suggestions } from '../../services/planner';
import { close, open, openEditor, openPicker, openRecipe, useOverlay } from '../nav';
import { Icon } from './Icon';
import { Confirm, Empty, Field, Sheet, Stepper, toast } from './ui';

export const cuisineOf = (id: string) => CUISINES.find((c) => c.id === id) ?? CUISINES[9];

export function Thumb({ recipe, size = 64, big = false }: { recipe?: Recipe; size?: number; big?: boolean }) {
  const { photos } = useData();
  const photo = recipe ? photos.get(recipe.id) : undefined;
  const hue = recipe ? cuisineOf(recipe.cuisine).hue : 120;
  if (big) {
    return (
      <div className="hero" style={{ ['--h' as string]: hue }} aria-hidden="true">
        {photo ? <img className="photo" src={photo.data} alt="" /> : <div className="plate"><span className="emo">{recipe?.emoji ?? '🍽️'}</span></div>}
        <span className="tag">{photo ? 'Photo du foyer' : 'Illustration'}</span>
      </div>
    );
  }
  return (
    <div className="thumb" style={{ ['--h' as string]: hue, width: size, height: size }} aria-hidden="true">
      {photo ? <img src={photo.data} alt="" /> : <span className="emo" style={{ fontSize: size * 0.46 }}>{recipe?.emoji ?? '🍽️'}</span>}
    </div>
  );
}

export function RecipeLine({ recipe, right, onClick }: { recipe: Recipe; right?: React.ReactNode; onClick?: () => void }) {
  const { ings, ratings } = useData();
  const n = perPortion(recipe, ings);
  const c = recipeCost(recipe, ings);
  const fav = ratings.get(recipe.id)?.fav;
  return (
    <button className="list-btn" onClick={onClick ?? (() => openRecipe(recipe.id))}>
      <Thumb recipe={recipe} size={56} />
      <div className="grow">
        <div className="rname">{fav ? <span style={{ color: 'var(--gold)' }}>♥ </span> : null}{recipe.name}</div>
        <div className="meta-line">{cuisineOf(recipe.cuisine).label}<i>·</i>{totalTime(recipe)} min<i>·</i>{n.kcal} kcal<i>·</i>{n.prot} g prot.<i>·</i>~{euros(c.perPortion)}</div>
      </div>
      {right ?? <Icon name="chevronR" size={18} />}
    </button>
  );
}

export function MealCard({ date, slot, compact = false }: { date: string; slot: Slot; compact?: boolean }) {
  const d = useData();
  const e = d.plan.get(entryId(date, slot));
  const r = e?.recipeId ? d.recipeMap.get(e.recipeId) : undefined;
  const [menu, setMenu] = useState(false);
  const past = date < today();
  if ((!e || (!r && !e.free)) && past) {
    return <div className="card past-empty">{SLOT_LABEL[slot]} · pas de repas enregistré</div>;
  }
  if (!e || (!r && !e.free)) {
    return (
      <div className="card">
        <button className="meal" onClick={() => openPicker(date, slot)}>
          <div className="thumb empty-plate" style={{ ['--h' as string]: 40, width: 56, height: 56 }}><Icon name="plus" /></div>
          <div className="grow">
            <div className="slot">{SLOT_LABEL[slot]}</div>
            <div className="muted">Aucun repas prévu — choisir</div>
          </div>
        </button>
      </div>
    );
  }
  const issues = r ? safetyIssues(r, d.settings, d.ings) : [];
  const n = r ? perPortion(r, d.ings) : null;
  return (
    <div className="card">
      <div role="button" tabIndex={0} className={`meal ${e.free ? 'free' : ''}`} onClick={() => (r ? openRecipe(r.id, date, slot) : setMenu(!menu))}>
        {r ? <Thumb recipe={r} size={compact ? 52 : 68} /> : <div className="thumb" style={{ ['--h' as string]: 40, width: compact ? 52 : 68, height: compact ? 52 : 68 }}><span className="emo" style={{ fontSize: 26 }}>🍴</span></div>}
        <div className="grow">
          <div className="slot">{SLOT_LABEL[slot]} {e.locked && <Icon name="lock" size={12} />} {e.servings !== d.settings.servings && <span>· {e.servings} pers.</span>}</div>
          <div className="name">{r ? r.name : e.free}</div>
          {r && n && !compact && <div className="meta-line">{totalTime(r)} min<i>·</i>{n.kcal} kcal<i>·</i>{n.prot} g protéines</div>}
          {issues.length > 0 && <div className="small" style={{ color: 'var(--danger)', fontWeight: 600 }}>⚠️ Contient : {issues.join(', ')}</div>}
        </div>
        <button className="icon-btn" aria-label="Actions" onClick={(ev) => { ev.stopPropagation(); setMenu(!menu); }}><Icon name="more" /></button>
      </div>
      {menu && <MealActions date={date} slot={slot} onClose={() => setMenu(false)} />}
    </div>
  );
}

function MealActions({ date, slot, onClose }: { date: string; slot: Slot; onClose: () => void }) {
  const d = useData();
  const e = d.plan.get(entryId(date, slot));
  const r = e?.recipeId ? d.recipeMap.get(e.recipeId) : undefined;
  const [move, setMove] = useState(false);
  const past = date < today();
  if (!e) return null;
  const act = (fn: () => unknown) => { void fn(); onClose(); };
  return (
    <Sheet title="" onClose={onClose} z={60}>
      <div className="row" style={{ marginBottom: 14 }}>
        {r ? <Thumb recipe={r} size={60} /> : <div className="thumb" style={{ ['--h' as string]: 40, width: 60, height: 60 }}><span className="emo" style={{ fontSize: 26 }}>🍴</span></div>}
        <div className="grow">
          <div className="eyebrow" style={{ marginBottom: 2 }}>{SLOT_LABEL[slot]} · {relDay(date)}</div>
          <div className="rname" style={{ fontSize: 20 }}>{r ? r.name : e.free}</div>
        </div>
      </div>
      <div className="card list">
        {r && <button className="list-btn" onClick={() => act(() => openRecipe(r.id, date, slot))}><span className="ico-round gold"><Icon name="book" size={18} /></span><span className="grow">Voir la recette</span><Icon name="chevronR" size={18} /></button>}
        {r && <button className="list-btn" onClick={() => act(() => open({ cook: { id: r.id, servings: e.servings } }))}><span className="ico-round gold"><Icon name="fire" size={18} /></span><span className="grow">Cuisiner maintenant</span><Icon name="chevronR" size={18} /></button>}
        {!past && <button className="list-btn" onClick={() => act(() => openPicker(date, slot))}><span className="ico-round gold"><Icon name="swap" size={18} /></span><span className="grow">Remplacer ce repas</span><Icon name="chevronR" size={18} /></button>}
        <button className="list-btn" onClick={() => setMove(true)}><span className="ico-round gold"><Icon name="move" size={18} /></span><span className="grow">Déplacer à un autre jour</span><Icon name="chevronR" size={18} /></button>
        <div className="list-btn"><span className="ico-round gold"><Icon name="people" size={18} /></span><span className="grow">Nombre de personnes</span><Stepper value={e.servings} onChange={(v) => A.setServings(date, slot, v)} /></div>
        {!past && <button className="list-btn" onClick={() => act(() => A.toggleLock(date, slot))}><span className="ico-round gold"><Icon name={e.locked ? 'unlock' : 'lock'} size={18} /></span><span className="grow">{e.locked ? 'Déverrouiller' : 'Verrouiller'}<div className="small muted">{e.locked ? 'Pourra être remplacé par une nouvelle planification' : 'Ne sera jamais remplacé automatiquement'}</div></span></button>}
        {r && <button className="list-btn" onClick={() => act(() => setLeftover(r))}><span className="ico-round gold"><Icon name="box" size={18} /></span><span className="grow">Enregistrer des restes</span><Icon name="chevronR" size={18} /></button>}
      </div>
      <button className="btn ghost block" style={{ color: 'var(--danger)', marginTop: 10 }} onClick={() => act(() => A.clearMeal(date, slot))}>Retirer du planning</button>
      {move && <MoveSheet date={date} slot={slot} onClose={() => { setMove(false); onClose(); }} />}
    </Sheet>
  );
}

function MoveSheet({ date, slot, onClose }: { date: string; slot: Slot; onClose: () => void }) {
  const [to, setTo] = useState(addDays(date, 1) < today() ? today() : addDays(date, 1));
  const [toSlot, setToSlot] = useState<Slot>(slot);
  return (
    <Sheet title="Déplacer le repas" onClose={onClose} z={70}>
      <div className="stack">
        <DayPicker value={to} onChange={setTo} />
        <div className="segmented"><button className={toSlot === 'dejeuner' ? 'on' : ''} onClick={() => setToSlot('dejeuner')}>Déjeuner</button><button className={toSlot === 'diner' ? 'on' : ''} onClick={() => setToSlot('diner')}>Dîner</button></div>
        <p className="small muted" style={{ margin: 0 }}>Si un repas est déjà prévu à cet endroit, les deux repas sont échangés. La liste de courses se met à jour toute seule.</p>
        <button className="btn block" onClick={async () => { await A.moveMeal({ date, slot }, { date: to, slot: toSlot }); toast('Repas déplacé'); onClose(); }}>Déplacer · {relDay(to)}</button>
      </div>
    </Sheet>
  );
}

/** Choix rapide d'un jour parmi les 3 prochaines semaines. */
export function DayPicker({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  const t = today();
  const days = Array.from({ length: 21 }, (_, k) => addDays(t, k));
  return (
    <div className="day-picker">
      {days.map((x) => {
        const dt = new Date(`${x}T12:00:00`);
        return (
          <button key={x} className={x === value ? 'on' : ''} onClick={() => onChange(x)}>
            <span>{x === t ? 'Auj.' : dt.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}</span>
            <b>{dt.getDate()}</b>
          </button>
        );
      })}
    </div>
  );
}

/** Planifier une recette : choix du jour et du repas, en un geste. */
export function ScheduleSheet() {
  const ov = useOverlay();
  const d = useData();
  const o = ov.schedule;
  const [date, setDate] = useState(today());
  const [slot, setSlot] = useState<Slot>('diner');
  const r = o ? d.recipeMap.get(o.id) : undefined;
  if (!o || !r) return null;
  const cur = d.plan.get(entryId(date, slot));
  const curName = cur?.recipeId ? d.recipeMap.get(cur.recipeId)?.name : cur?.free;
  return (
    <Sheet title="Planifier" onClose={() => close('schedule')} z={75}>
      <div className="stack">
        <div className="row"><Thumb recipe={r} size={52} /><div className="rname grow">{r.name}</div></div>
        <DayPicker value={date} onChange={setDate} />
        <div className="segmented"><button className={slot === 'dejeuner' ? 'on' : ''} onClick={() => setSlot('dejeuner')}>Déjeuner</button><button className={slot === 'diner' ? 'on' : ''} onClick={() => setSlot('diner')}>Dîner</button></div>
        {curName && <div className="banner"><Icon name="info" size={18} /><span>Remplacera « {curName} ».</span></div>}
        <button className="btn block" onClick={async () => { await A.setMeal(date, slot, r.id); close('schedule'); toast(`${SLOT_LABEL[slot]} · ${relDay(date)} : c’est noté`); }}>Planifier · {SLOT_LABEL[slot].toLowerCase()} {date === today() ? 'aujourd’hui' : relDay(date).toLowerCase()}</button>
      </div>
    </Sheet>
  );
}

let setLeftover: (r: Recipe) => void = () => undefined;



/** Fenêtre « mettre les restes au frais » (montée une fois dans l'app). */
export function LeftoverHost() {
  const [r, setR] = useState<Recipe | null>(null);
  const [portions, setPortions] = useState(1);
  const [place, setPlace] = useState<'frigo' | 'congelateur'>('frigo');
  setLeftover = (x) => { setR(x); setPortions(1); };
  if (!r) return null;
  return (
    <Sheet title="Enregistrer des restes" onClose={() => setR(null)} z={70}>
      <div className="stack">
        <div style={{ fontWeight: 600 }}>{r.name}</div>
        <div className="row"><span className="grow">Portions restantes</span><Stepper value={portions} onChange={setPortions} /></div>
        <div className="segmented">
          <button className={place === 'frigo' ? 'on' : ''} onClick={() => setPlace('frigo')}>Réfrigérateur</button>
          <button className={place === 'congelateur' ? 'on' : ''} onClick={() => setPlace('congelateur')}>Congélateur</button>
        </div>
        <div className="banner"><Icon name="info" size={18} /><span>{place === 'frigo' ? 'Mets-les au frais dans les 2 heures, dans une boîte fermée. L’app calcule une date limite prudente (1 à 2 jours selon le plat) et te prévient.' : 'Au congélateur, les restes gardent leurs qualités environ 3 mois. Décongèle-les au réfrigérateur.'}</span></div>
        <button className="btn block" onClick={async () => { await A.addLeftover(r, today(), portions, place); setR(null); toast('Restes ajoutés aux stocks'); }}>Ajouter aux stocks</button>
      </div>
    </Sheet>
  );
}

// ---------- Fiche recette ----------

export function RecipeSheet() {
  const ov = useOverlay();
  const d = useData();
  const o = ov.recipe;
  const r = o ? d.recipeMap.get(o.id) : undefined;
  const entry = o?.date && o.slot ? d.plan.get(entryId(o.date, o.slot)) : undefined;
  const [servings, setServings] = useState<number | null>(null);
  const [del, setDel] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  if (!o) return null;
  if (!r) return <Sheet title="Recette" onClose={() => close('recipe')}><Empty title="Recette introuvable" /></Sheet>;
  const s = servings ?? entry?.servings ?? d.settings.servings;
  const n = perPortion(r, d.ings);
  const nt = recipeNutriTotal(r, d.ings);
  const cost = recipeCost(r, d.ings, d.prices, d.settings.enseigne);
  const rating = d.ratings.get(r.id);
  const verdict = checkRecipe(r, d.settings, d.ings);
  const allergens = recipeAllergens(r, d.ings);
  const month = Number(today().slice(5, 7));
  const off = offSeason(r, d.ings, month);
  const savings = cheaperIngredients(r, d.ings, d.prices, d.settings.enseigne);
  const filters = FILTERS.filter((f) => matchesFilter(r, f.id as Filter, d.ings, month));

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      await A.setPhoto(r.id, await compressImage(file));
      toast('Photo ajoutée');
    } catch {
      toast("Impossible de lire cette photo", { error: true });
    }
  };

  return (
    <Sheet title="" onClose={() => close('recipe')} right={<button className="icon-btn" aria-label="Favori" onClick={() => A.rate(r.id, { fav: !rating?.fav, disliked: false })} style={{ color: rating?.fav ? 'var(--danger)' : undefined }}><Icon name={rating?.fav ? 'heartFill' : 'heart'} /></button>}>
      <Thumb recipe={r} big />
      <div className="chips" style={{ marginTop: 18, marginBottom: 4 }}>
        <span className="chip gold">{cuisineOf(r.cuisine).label}</span>
        {filters.map((f) => <span key={f.id} className="chip">{f.label}</span>)}
        {r.custom && <span className="chip warning">Recette du foyer</span>}
      </div>
      <h2 className="title-xl recipe-title">{r.name}</h2>
      <p className="recipe-desc">{r.desc}</p>
      {entry && o.date && o.slot && <div className="chip accent" style={{ marginBottom: 12 }}>{SLOT_LABEL[o.slot]} · {relDay(o.date)}</div>}

      {!verdict.ok && (
        <div className="alert danger" style={{ marginBottom: 12 }}><Icon name="alert" size={18} /><div><b>Pas compatible avec votre profil</b><br />{verdict.reasons.join(' · ')}</div></div>
      )}
      {off.length > 0 && <div className="alert" style={{ marginBottom: 12 }}><Icon name="info" size={18} /><span>Hors saison ce mois-ci : {off.map((i) => i.name.toLowerCase()).join(', ')}.</span></div>}

      <div className="kpis three">
        <div className="card kpi"><b>{r.prep} min</b><span>Préparation</span></div>
        <div className="card kpi"><b>{r.cook} min</b><span>Cuisson</span></div>
        <div className="card kpi"><b>{totalTime(r)} min</b><span>Total</span></div>
      </div>

      <div className="section-title">Valeurs par portion</div>
      <div className="macros">
        <div><b>{n.kcal}</b><span>kcal</span></div>
        <div><b>{n.prot} g</b><span>Protéines</span></div>
        <div><b>{n.gluc} g</b><span>Glucides</span></div>
        <div><b>{n.lip} g</b><span>Lipides</span></div>
        <div><b>{n.fib.toLocaleString('fr-FR')} g</b><span>Fibres</span></div>
      </div>
      <div className="estimate"><Icon name="info" size={14} /><span>Valeurs <b>estimées</b> : calculées à partir des quantités de la recette et de la {NUTRITION_SOURCE}.{nt.estimated ? ' Certains ingrédients ajoutés par le foyer ont des valeurs non vérifiées.' : ''}</span></div>

      <div className="section-title">Coût estimé</div>
      <div className="card pad row">
        <div className="grow"><div className="big-num" style={{ fontSize: 24 }}>{euros(cost.perPortion * s)}</div><div className="small muted">pour {s} personne{s > 1 ? 's' : ''} · {euros(cost.perPortion)} par portion</div></div>
        <span className={`chip ${cost.real ? 'accent' : 'warning'}`}>{cost.real ? 'Prix réels' : 'Estimation'}</span>
      </div>
      {!cost.real && <div className="estimate"><Icon name="info" size={14} /><span>{PRICE_SOURCE}. Corrige les prix réellement payés dans Budget → Prix.</span></div>}
      {savings.length > 0 && <div className="estimate"><Icon name="euro" size={14} /><span>Pour économiser : {savings.map((x) => `${x.from.toLowerCase()} → ${x.to.toLowerCase()} (−${euros(x.saving)})`).join(' ; ')}.</span></div>}

      <div className="section-title"><span>Ingrédients</span><Stepper value={s} onChange={setServings} suffix="pers." /></div>
      <div className="card list" style={{ padding: '0 14px' }}>
        {r.ingredients.map((ri, i) => {
          const ing = d.ings.get(ri.id);
          const q = scaleQty(ri.qty, r.servings, s);
          const blocked = ing && (ing.allergens ?? []).some((a) => d.settings.allergies.includes(a));
          return (
            <div key={i} className={`ing-row ${blocked ? 'blocked' : ''}`}>
              <span>{ing?.name ?? ri.id}{ri.note ? ` (${ri.note})` : ''}{blocked ? ' ⚠️' : ''}</span>
              <span className="q">{ing ? fmtQty(q, ing.unit, ing) : q}</span>
            </div>
          );
        })}
      </div>
      {allergens.length > 0 && <p className="small muted" style={{ margin: '8px 2px 0' }}>Allergènes : {allergens.map((a) => ALLERGENS.find((x) => x.id === a)?.label).join(', ')}. Vérifie toujours les étiquettes des produits achetés.</p>}

      <div className="section-title">Préparation</div>
      <div className="card" style={{ padding: '4px 14px' }}>
        {r.steps.map((st, i) => (
          <div key={i} className="step"><span className="num">{i + 1}</span><span>{st}</span></div>
        ))}
      </div>
      {r.keep && <p className="small muted" style={{ margin: '8px 2px 0' }}>🧊 {r.keep}</p>}

      <div className="section-title">Votre avis</div>
      <div className="card pad stack">
        <div className="stars" role="radiogroup" aria-label="Note">
          {[1, 2, 3, 4, 5].map((k) => (
            <button key={k} className={(rating?.stars ?? 0) >= k ? 'on' : ''} aria-label={`${k} étoile${k > 1 ? 's' : ''}`} onClick={() => A.rate(r.id, { stars: k, disliked: k <= 1 ? rating?.disliked : false })}>★</button>
          ))}
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <button className={`mini ${rating?.fav ? 'accent' : ''}`} onClick={() => A.rate(r.id, { fav: !rating?.fav, disliked: false })}><Icon name="heart" size={15} />{rating?.fav ? 'Favori' : 'Ajouter aux favoris'}</button>
          {rating?.disliked ? (
            <button className="mini" onClick={() => A.rate(r.id, { disliked: false })}>Proposer de nouveau</button>
          ) : (
            <button className="mini danger" onClick={async () => { const n2 = await A.dislike(r.id); toast(n2 ? `Ne sera plus proposé · ${n2} repas remplacé${n2 > 1 ? 's' : ''}` : 'Ne sera plus proposé'); }}><Icon name="thumbDown" size={15} />Je n’ai pas aimé</button>
          )}
        </div>
      </div>

      <div className="recipe-cta">
        <button className="btn" onClick={() => open({ cook: { id: r.id, servings: s } })}><Icon name="fire" size={18} />Cuisiner</button>
        {o.date && o.slot && o.date >= today() ? (
          <button className="btn secondary" onClick={() => openPicker(o.date!, o.slot!)}><Icon name="swap" size={18} />Remplacer</button>
        ) : (
          <button className="btn secondary" onClick={() => open({ schedule: { id: r.id } })}><Icon name="calendar" size={18} />Planifier</button>
        )}
      </div>
      <div className="recipe-links">
        <button onClick={() => openEditor(r.custom ? r.id : undefined, r.custom ? undefined : r.id)}><Icon name="edit" size={16} />Modifier</button>
        <button onClick={() => fileRef.current?.click()}><Icon name="photo" size={16} />{d.photos.get(r.id) ? 'Changer la photo' : 'Ma photo'}</button>
        {d.photos.get(r.id) && <button onClick={() => A.setPhoto(r.id, null)}><Icon name="close" size={16} />Retirer la photo</button>}
        {o.date && o.slot && <button onClick={() => open({ schedule: { id: r.id } })}><Icon name="calendar" size={16} />Planifier un autre jour</button>}
        <button className="danger" onClick={() => setDel(true)}><Icon name="trash" size={16} />{r.custom ? (r.baseId ? 'Version d’origine' : 'Supprimer') : 'Masquer'}</button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
      {del && <Confirm title={r.custom ? 'Supprimer ?' : 'Masquer la recette ?'} text={r.custom ? 'Cette recette du foyer sera supprimée sur vos deux téléphones.' : 'Elle ne sera plus proposée ni affichée. Les repas déjà planifiés restent.'} confirmLabel={r.custom ? 'Supprimer' : 'Masquer'} onConfirm={async () => { await A.deleteRecipe(r); close('recipe'); toast('C’est fait'); }} onClose={() => setDel(false)} />}
    </Sheet>
  );
}

/** Photo compressée (JPEG ~ 900 px) pour rester légère à synchroniser. */
export async function compressImage(file: File, max = 900): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const ratio = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * ratio);
    c.height = Math.round(img.height * ratio);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.72);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------- Remplacer un repas ----------

export function PickerSheet() {
  const ov = useOverlay();
  const d = useData();
  const p = ov.picker;
  const [q, setQ] = useState('');
  const [f, setF] = useState<Filter | null>(null);
  const [free, setFree] = useState('');
  const month = Number(today().slice(5, 7));
  const sugg = useMemo(() => (p ? suggestions(d.ctx, p.date, p.slot, 5) : []), [p, d.version]);
  if (!p) return null;
  const all = d.recipes
    .filter((r) => r.meals.includes('dejeuner') || r.meals.includes('diner'))
    .filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()) || r.ingredients.some((i) => d.ings.get(i.id)?.name.toLowerCase().includes(q.toLowerCase())))
    .filter((r) => !f || matchesFilter(r, f, d.ings, month))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const choose = async (r: Recipe) => {
    const issues = safetyIssues(r, d.settings, d.ings);
    if (issues.length && !confirm(`⚠️ Cette recette contient un allergène exclu de votre profil : ${issues.join(', ')}. La choisir quand même ?`)) return;
    await A.setMeal(p.date, p.slot, r.id);
    close('picker');
    toast(`${r.name} · liste de courses et budget recalculés`);
  };
  return (
    <Sheet title={`${SLOT_LABEL[p.slot]} · ${relDay(p.date)}`} onClose={() => close('picker')} z={60}>
      <div className="section-title" style={{ marginTop: 0 }}>Suggestions pour vous</div>
      <div className="card list">
        {sugg.length ? sugg.map((r) => <RecipeLine key={r.id} recipe={r} onClick={() => choose(r)} right={<span className="mini accent">Choisir</span>} />) : <Empty title="Aucune suggestion" text="Élargis tes préférences dans le Profil." />}
      </div>
      <div className="section-title">Repas libre</div>
      <div className="row">
        <input className="input grow" placeholder="Restaurant, invités, reste du frigo…" value={free} onChange={(e) => setFree(e.target.value)} />
        <button className="btn" disabled={!free.trim()} onClick={async () => { await A.setFree(p.date, p.slot, free); close('picker'); toast('Repas libre ajouté'); }}>OK</button>
      </div>
      <div className="section-title">Toutes les recettes</div>
      <div className="search" style={{ marginBottom: 10 }}><Icon name="search" size={18} /><input className="input" placeholder="Nom ou ingrédient…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="chips" style={{ marginBottom: 10 }}>
        {FILTERS.map((x) => <button key={x.id} className={`filter ${f === x.id ? 'on' : ''}`} onClick={() => setF(f === x.id ? null : (x.id as Filter))}>{x.label}</button>)}
      </div>
      <div className="card list">
        {all.slice(0, 80).map((r) => {
          const ok = checkRecipe(r, d.settings, d.ings).ok;
          return <RecipeLine key={r.id} recipe={r} onClick={() => choose(r)} right={ok ? <span className="mini">Choisir</span> : <span className="chip danger">Profil</span>} />;
        })}
      </div>
    </Sheet>
  );
}

// ---------- Créer / modifier une recette ----------

export function EditorSheet() {
  const ov = useOverlay();
  const d = useData();
  const o = ov.editor;
  const base = o ? d.recipeMap.get(o.id ?? o.fromId ?? '') : undefined;
  const [r, setR] = useState<Recipe | null>(null);
  const [pick, setPick] = useState('');
  const [newIng, setNewIng] = useState(false);
  if (!o) return null;
  const cur: Recipe = r ?? (base ? { ...base, ingredients: base.ingredients.map((i) => ({ ...i })), steps: [...base.steps], ...(o.fromId ? { id: `${base.id}`, baseId: base.id } : {}) } : {
    id: `perso-${Date.now().toString(36)}`, name: '', desc: '', cuisine: 'francaise', emoji: '🍽️', servings: 2, prep: 15, cook: 20,
    ingredients: [], steps: [''], meals: ['dejeuner', 'diner'], tags: [], protein: 'vegetal', custom: true,
  });
  const upd = (patch: Partial<Recipe>) => setR({ ...cur, ...patch });
  const n = perPortion({ ...cur }, d.ings);
  const matches = pick.length >= 2 ? d.ingredients.filter((i) => i.name.toLowerCase().includes(pick.toLowerCase())).slice(0, 8) : [];
  const valid = cur.name.trim() && cur.ingredients.length && cur.steps.some((s) => s.trim());
  const exit = () => { setR(null); close('editor'); };
  return (
    <Sheet title={o.fromId ? 'Modifier pour le foyer' : o.id ? 'Modifier' : 'Nouvelle recette'} onClose={exit} z={70} right={<button className="btn ghost" style={{ padding: 0, height: 40 }} disabled={!valid} onClick={async () => { await A.saveRecipe({ ...cur, steps: cur.steps.filter((s) => s.trim()), custom: true }); toast('Recette enregistrée'); exit(); openRecipe(cur.id); }}>OK</button>}>
      <div className="stack">
        {o.fromId && <div className="banner"><Icon name="info" size={18} /><span>Ta version remplace la recette d’origine pour le foyer. Tu pourras revenir à l’originale à tout moment.</span></div>}
        <Field label="Nom du plat"><input className="input" value={cur.name} onChange={(e) => upd({ name: e.target.value })} /></Field>
        <Field label="Description"><textarea className="input" value={cur.desc} onChange={(e) => upd({ desc: e.target.value })} /></Field>
        <div className="grid2">
          <Field label="Cuisine"><select className="input" value={cur.cuisine} onChange={(e) => upd({ cuisine: e.target.value as Recipe['cuisine'] })}>{CUISINES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></Field>
          <Field label="Emoji"><input className="input" value={cur.emoji} maxLength={4} onChange={(e) => upd({ emoji: e.target.value || '🍽️' })} /></Field>
        </div>
        <div className="grid2">
          <Field label="Préparation (min)"><input className="input" type="number" inputMode="numeric" value={cur.prep} onChange={(e) => upd({ prep: Number(e.target.value) || 0 })} /></Field>
          <Field label="Cuisson (min)"><input className="input" type="number" inputMode="numeric" value={cur.cook} onChange={(e) => upd({ cook: Number(e.target.value) || 0 })} /></Field>
        </div>
        <div className="row"><span className="grow" style={{ fontWeight: 500 }}>Quantités pour</span><Stepper value={cur.servings} onChange={(v) => upd({ servings: v })} suffix="pers." /></div>
        <Field label="Protéine principale">
          <select className="input" value={cur.protein} onChange={(e) => upd({ protein: e.target.value as Recipe['protein'] })}>
            {[['vegetal', 'Végétale'], ['oeuf', 'Œufs'], ['volaille', 'Volaille'], ['boeuf', 'Bœuf'], ['porc', 'Porc'], ['agneau', 'Agneau'], ['poisson', 'Poisson'], ['fruits-de-mer', 'Fruits de mer']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <div className="pick">
          {(['gourmand', 'familial', 'batch'] as const).map((t) => <button key={t} className={cur.tags.includes(t) ? 'on' : ''} onClick={() => upd({ tags: cur.tags.includes(t) ? cur.tags.filter((x) => x !== t) : [...cur.tags, t] })}>{t === 'batch' ? 'Batch cooking' : t === 'gourmand' ? 'Gourmand' : 'Familial'}</button>)}
        </div>

        <div className="section-title">Ingrédients</div>
        <div className="card list" style={{ padding: '0 12px' }}>
          {cur.ingredients.map((ri, i) => {
            const ing = d.ings.get(ri.id);
            return (
              <div key={i} className="row" style={{ padding: '8px 0' }}>
                <span className="grow small">{ing?.name ?? ri.id}</span>
                <input className="input" style={{ width: 84, minHeight: 38, padding: '6px 10px' }} type="number" inputMode="decimal" value={ri.qty} onChange={(e) => { const ingredients = [...cur.ingredients]; ingredients[i] = { ...ri, qty: Number(e.target.value) || 0 }; upd({ ingredients }); }} />
                <span className="small muted" style={{ width: 28 }}>{ing?.unit === 'pc' ? 'pc' : ing?.unit}</span>
                <button className="icon-btn" aria-label="Retirer" onClick={() => upd({ ingredients: cur.ingredients.filter((_, k) => k !== i) })}><Icon name="close" size={16} /></button>
              </div>
            );
          })}
        </div>
        <div className="search"><Icon name="search" size={18} /><input className="input" placeholder="Ajouter un ingrédient…" value={pick} onChange={(e) => setPick(e.target.value)} /></div>
        {matches.length > 0 && <div className="card list">{matches.map((m) => <button key={m.id} className="list-btn" onClick={() => { upd({ ingredients: [...cur.ingredients, { id: m.id, qty: m.unit === 'pc' ? 1 : 100 }] }); setPick(''); }}><span className="grow">{m.name}</span><span className="small muted">{m.unit === 'pc' ? 'pièce' : m.unit}</span></button>)}</div>}
        {pick.length >= 2 && <button className="btn ghost" onClick={() => setNewIng(true)}>+ Créer l’ingrédient « {pick} »</button>}
        <div className="small muted">Par portion : {n.kcal} kcal · {n.prot} g protéines (estimation calculée).</div>

        <div className="section-title">Étapes</div>
        {cur.steps.map((st, i) => (
          <div key={i} className="row" style={{ alignItems: 'flex-start' }}>
            <span className="num" style={{ marginTop: 12, width: 24, height: 24, borderRadius: 12, background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{i + 1}</span>
            <textarea className="input grow" style={{ minHeight: 64 }} value={st} onChange={(e) => { const steps = [...cur.steps]; steps[i] = e.target.value; upd({ steps }); }} />
            <button className="icon-btn" style={{ marginTop: 8 }} aria-label="Supprimer l’étape" onClick={() => upd({ steps: cur.steps.filter((_, k) => k !== i) })}><Icon name="close" size={16} /></button>
          </div>
        ))}
        <button className="btn secondary" onClick={() => upd({ steps: [...cur.steps, ''] })}>+ Ajouter une étape</button>
        <Field label="Conservation des restes"><input className="input" value={cur.keep ?? ''} placeholder="Ex. 2 jours au réfrigérateur" onChange={(e) => upd({ keep: e.target.value })} /></Field>
      </div>
      {newIng && <NewIngredient name={pick} onClose={() => setNewIng(false)} onCreated={(id, unit) => { upd({ ingredients: [...cur.ingredients, { id, qty: unit === 'pc' ? 1 : 100 }] }); setPick(''); setNewIng(false); }} />}
    </Sheet>
  );
}

function NewIngredient({ name, onClose, onCreated }: { name: string; onClose: () => void; onCreated: (id: string, unit: 'g' | 'ml' | 'pc') => void }) {
  const [al, setAl] = useState<string[]>([]);
  const [v, setV] = useState({ name, unit: 'g' as 'g' | 'ml' | 'pc', rayon: 'epicerie' as (typeof RAYONS)[number]['id'], price: '', g: '100', kcal: '', prot: '', gluc: '', lip: '', fib: '' });
  const num = (s: string) => Number(s.replace(',', '.')) || 0;
  return (
    <Sheet title="Nouvel ingrédient" onClose={onClose} z={90}>
      <div className="stack">
        <Field label="Nom"><input className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <div className="grid2">
          <Field label="Unité"><select className="input" value={v.unit} onChange={(e) => setV({ ...v, unit: e.target.value as 'g' })}><option value="g">grammes</option><option value="ml">millilitres</option><option value="pc">pièce</option></select></Field>
          <Field label="Rayon"><select className="input" value={v.rayon} onChange={(e) => setV({ ...v, rayon: e.target.value as 'epicerie' })}>{RAYONS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Field>
        </div>
        <div className="grid2">
          <Field label={v.unit === 'pc' ? 'Prix par pièce (€)' : v.unit === 'ml' ? 'Prix au litre (€)' : 'Prix au kilo (€)'}><input className="input" inputMode="decimal" value={v.price} onChange={(e) => setV({ ...v, price: e.target.value })} /></Field>
          {v.unit === 'pc' && <Field label="Poids d’une pièce (g)"><input className="input" inputMode="decimal" value={v.g} onChange={(e) => setV({ ...v, g: e.target.value })} /></Field>}
        </div>
        <div className="field"><span>Allergènes contenus</span><div className="pick">{ALLERGENS.map((a) => <button key={a.id} className={`bad ${al.includes(a.id) ? 'on' : ''}`} onClick={() => setAl(al.includes(a.id) ? al.filter((x) => x !== a.id) : [...al, a.id])}>{a.label}</button>)}</div></div>
        <div className="small muted">Valeurs pour 100 g (sur l’emballage). Laisse vide si tu ne sais pas : la recette sera marquée « estimée ».</div>
        <div className="grid2">
          <input className="input" placeholder="kcal" inputMode="decimal" value={v.kcal} onChange={(e) => setV({ ...v, kcal: e.target.value })} />
          <input className="input" placeholder="Protéines (g)" inputMode="decimal" value={v.prot} onChange={(e) => setV({ ...v, prot: e.target.value })} />
          <input className="input" placeholder="Glucides (g)" inputMode="decimal" value={v.gluc} onChange={(e) => setV({ ...v, gluc: e.target.value })} />
          <input className="input" placeholder="Lipides (g)" inputMode="decimal" value={v.lip} onChange={(e) => setV({ ...v, lip: e.target.value })} />
          <input className="input" placeholder="Fibres (g)" inputMode="decimal" value={v.fib} onChange={(e) => setV({ ...v, fib: e.target.value })} />
        </div>
        <button className="btn block" disabled={!v.name.trim()} onClick={async () => {
          const id = `perso-${v.name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-4)}`;
          const { put } = await import('../../data/store');
          await put('ingredients', { id, name: v.name.trim(), unit: v.unit, gPerUnit: v.unit === 'pc' ? num(v.g) : undefined, rayon: v.rayon, price: num(v.price), enseigne: 'Saisi par le foyer', nutri: [num(v.kcal), num(v.prot), num(v.gluc), num(v.lip), num(v.fib)], custom: true, kind: al.includes('lait') ? 'laitier' : 'vegetal', allergens: al as never });
          onCreated(id, v.unit);
        }}>Créer</button>
        <div className="small muted">Indique bien ses allergènes : ils sont ensuite contrôlés comme pour les autres ingrédients. Pour la viande ou le poisson, préfère un ingrédient existant (le régime alimentaire est vérifié grâce à eux).</div>
      </div>
    </Sheet>
  );
}

export { open };
