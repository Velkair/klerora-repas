// Recettes : recherche, filtres (rapide, économique, protéiné…), cuisines, favoris.
import { useMemo, useState } from 'react';
import { BASE_RECIPES } from '../../data/recipes';
import { put, useData } from '../../data/store';
import { CUISINES, type Cuisine } from '../../data/types';
import { today } from '../../services/dates';
import { checkRecipe, FILTERS, matchesFilter, perPortion, recipeCost, totalTime, type Filter } from '../../services/nutrition';
import { Icon } from '../components/Icon';
import { RecipeLine } from '../components/recipe';
import { Empty, Segmented, Top } from '../components/ui';
import { openEditor } from '../nav';

type Kind = 'plats' | 'matin' | 'favoris';
type Sort = 'nom' | 'temps' | 'cout' | 'proteines' | 'kcal';

export function Recipes() {
  const d = useData();
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<Filter[]>([]);
  const [cuisine, setCuisine] = useState<Cuisine | null>(null);
  const [kind, setKind] = useState<Kind>('plats');
  const [sort, setSort] = useState<Sort>('nom');
  const [onlyOk, setOnlyOk] = useState(true);
  const month = Number(today().slice(5, 7));
  const list = useMemo(() => {
    const ql = q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    return d.recipes
      .filter((r) => (kind === 'matin' ? r.meals.includes('petitdej') || r.meals.includes('collation') : kind === 'favoris' ? d.ratings.get(r.id)?.fav : r.meals.includes('dejeuner') || r.meals.includes('diner')))
      .filter((r) => !cuisine || r.cuisine === cuisine)
      .filter((r) => filters.every((f) => matchesFilter(r, f, d.ings, month)))
      .filter((r) => !onlyOk || checkRecipe(r, d.settings, d.ings).ok)
      .filter((r) => !ql || norm(r.name).includes(ql) || r.ingredients.some((i) => norm(d.ings.get(i.id)?.name ?? '').includes(ql)))
      .sort((a, b) => {
        if (sort === 'temps') return totalTime(a) - totalTime(b);
        if (sort === 'cout') return recipeCost(a, d.ings, d.prices, d.settings.enseigne).perPortion - recipeCost(b, d.ings, d.prices, d.settings.enseigne).perPortion;
        if (sort === 'proteines') return perPortion(b, d.ings).prot - perPortion(a, d.ings).prot;
        if (sort === 'kcal') return perPortion(a, d.ings).kcal - perPortion(b, d.ings).kcal;
        return a.name.localeCompare(b.name, 'fr');
      });
  }, [d.version, q, filters, cuisine, kind, sort, onlyOk]);
  const hidden = BASE_RECIPES.filter((b) => !d.recipeMap.has(b.id));

  return (
    <div className="screen">
      <Top title="Recettes" eyebrow={`${d.recipes.length} recettes · 10 cuisines`} right={<button className="icon-btn" aria-label="Nouvelle recette" onClick={() => openEditor()}><Icon name="plus" /></button>} />
      <div className="search" style={{ marginBottom: 10 }}><Icon name="search" size={18} /><input className="input" placeholder="Plat ou ingrédient (ex. poulet, lentilles)…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Segmented value={kind} onChange={setKind} options={[{ id: 'plats', label: 'Plats' }, { id: 'matin', label: 'Matin & collations' }, { id: 'favoris', label: 'Favoris' }]} />
      <div className="chips" style={{ margin: '12px 0 8px' }}>
        {FILTERS.map((f) => (
          <button key={f.id} className={`filter ${filters.includes(f.id as Filter) ? 'on' : ''}`} title={f.rule} onClick={() => setFilters(filters.includes(f.id as Filter) ? filters.filter((x) => x !== f.id) : [...filters, f.id as Filter])}>{f.label}</button>
        ))}
      </div>
      <div className="chips" style={{ marginBottom: 10 }}>
        <button className={`filter ${!cuisine ? 'on' : ''}`} onClick={() => setCuisine(null)}>Toutes cuisines</button>
        {CUISINES.map((c) => <button key={c.id} className={`filter ${cuisine === c.id ? 'on' : ''}`} onClick={() => setCuisine(cuisine === c.id ? null : c.id)}>{c.emoji} {c.label}</button>)}
      </div>
      <div className="row" style={{ marginBottom: 10 }}>
        <select className="input" style={{ minHeight: 38, padding: '6px 36px 6px 12px', width: 'auto', fontSize: 14 }} value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Trier">
          <option value="nom">Trier : A → Z</option>
          <option value="temps">Plus rapides</option>
          <option value="cout">Moins chères</option>
          <option value="proteines">Plus de protéines</option>
          <option value="kcal">Plus légères</option>
        </select>
        <label className="row small grow" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <span className="muted">Compatibles profil</span>
          <button className={`switch ${onlyOk ? 'on' : ''}`} role="switch" aria-checked={onlyOk} onClick={() => setOnlyOk(!onlyOk)} />
        </label>
      </div>
      <div className="small muted" style={{ margin: '0 2px 8px' }}>{list.length} résultat{list.length > 1 ? 's' : ''}{filters.length ? ` · ${filters.map((f) => FILTERS.find((x) => x.id === f)!.rule).join(' · ')}` : ''}</div>
      {list.length ? (
        <div className="card list">{list.map((r) => <RecipeLine key={r.id} recipe={r} />)}</div>
      ) : (
        <Empty title="Aucune recette" text={kind === 'favoris' ? 'Touche ♥ sur une recette pour l’ajouter aux favoris.' : 'Essaie avec moins de filtres.'} />
      )}
      {hidden.length > 0 && (
        <>
          <div className="section-title">Recettes masquées</div>
          <div className="card list">
            {hidden.map((r) => (
              <div key={r.id} className="list-btn"><span className="grow">{r.name}</span><button className="mini accent" onClick={() => put('recipes', { ...r, hidden: false, custom: false })}>Réafficher</button></div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
