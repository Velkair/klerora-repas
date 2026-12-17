// Stocks et restes : produits disponibles, dates limites, idées anti-gaspillage, sécurité alimentaire.
import { useMemo, useState } from 'react';
import { useData } from '../../data/store';
import type { DateKind, StockItem, StockPlace, Unit } from '../../data/types';
import * as A from '../../services/actions';
import { today, shortDate } from '../../services/dates';
import { checkRecipe, fmtQty } from '../../services/nutrition';
import { usableStock } from '../../services/shopping';
import { cookWithStock, freshness, SAFETY_SOURCE, SAFETY_TIPS } from '../../services/stock';
import { Icon } from '../components/Icon';
import { RecipeLine } from '../components/recipe';
import { Confirm, Empty, Field, Segmented, Sheet, Top, toast } from '../components/ui';

const PLACES: { id: StockPlace; label: string; emoji: string }[] = [
  { id: 'frigo', label: 'Réfrigérateur', emoji: '🧊' },
  { id: 'congelateur', label: 'Congélateur', emoji: '❄️' },
  { id: 'placard', label: 'Placard', emoji: '🫙' },
];

const COLOR: Record<string, string> = { expired: 'danger', check: 'warning', urgent: 'danger', soon: 'warning', ok: 'accent', none: '' };

export function Stock() {
  const d = useData();
  const [place, setPlace] = useState<'tout' | StockPlace>('tout');
  const [edit, setEdit] = useState<Partial<StockItem> | null>(null);
  const [tips, setTips] = useState(false);
  const items = d.stock.filter((s) => place === 'tout' || s.place === place);
  const sugg = useMemo(() => cookWithStock(d.recipes.filter((r) => r.meals.includes('diner')), d.stock, d.ings, (r) => checkRecipe(r, d.settings, d.ings).ok && !d.ratings.get(r.id)?.disliked).slice(0, 5), [d.version]);
  const expired = d.stock.filter((s) => freshness(s).level === 'expired');
  const t = today();

  return (
    <div className="screen">
      <Top title="Stocks" eyebrow="Frigo, congélateur, placards et restes" right={<button className="icon-btn" aria-label="Ajouter un produit" onClick={() => setEdit({ place: 'frigo', unit: 'g', qty: 1, bought: t, limitKind: 'DLC' })}><Icon name="plus" /></button>} />
      <Segmented value={place} onChange={setPlace} options={[{ id: 'tout', label: 'Tout' }, ...PLACES.map((p) => ({ id: p.id, label: p.label.replace('Réfrigérateur', 'Frigo').replace('Congélateur', 'Congél.') }))]} />

      {expired.length > 0 && (
        <div className="alert danger" style={{ marginTop: 12 }}>
          <Icon name="alert" size={18} />
          <div className="grow"><b>{expired.length} produit{expired.length > 1 ? 's' : ''} à jeter</b><br />Date limite de consommation dépassée : ne pas consommer.
            <div style={{ marginTop: 8 }}><button className="mini danger" onClick={async () => { for (const s of expired) await A.deleteStock(s.id); toast('Produits retirés'); }}>Retirer de mes stocks</button></div>
          </div>
        </div>
      )}

      <div className="section-title">{items.length} produit{items.length > 1 ? 's' : ''}</div>
      {items.length === 0 ? (
        <Empty title="Rien en stock" text="Ajoute ce que tu as : l’app le déduit de la liste de courses et te propose des recettes pour éviter le gaspillage.">
          <button className="btn" onClick={() => setEdit({ place: place === 'tout' ? 'frigo' : place, unit: 'g', qty: 1, bought: t, limitKind: 'DLC' })}>Ajouter un produit</button>
        </Empty>
      ) : (
        <div className="card list">
          {items.map((s) => {
            const f = freshness(s);
            const ing = s.ingredientId ? d.ings.get(s.ingredientId) : undefined;
            const left = ing && s.bought ? usableStock([s], ing, t, d.plan, d.recipeMap) : null;
            return (
              <button key={s.id} className="list-btn" onClick={() => setEdit(s)}>
                <span style={{ fontSize: 22 }}>{s.leftover ? '🥡' : PLACES.find((p) => p.id === s.place)?.emoji}</span>
                <div className="grow">
                  <div style={{ fontWeight: 600 }}>{s.name}</div>
                  <div className="small muted">
                    {s.leftover ? `${s.qty} portion${s.qty > 1 ? 's' : ''}` : ing ? fmtQty(s.qty, s.unit, ing) : `${s.qty} ${s.unit === 'pc' ? '' : s.unit}`}
                    {left !== null && left < (ing ? s.qty : 0) - 0.001 ? ` · reste ~${fmtQty(left, ing!.unit, ing)} après les repas prévus` : ''}
                    {s.limit ? ` · ${s.limitKind ?? 'DLC'} ${shortDate(s.limit)}` : ''}
                  </div>
                </div>
                {f.level !== 'none' && <span className={`chip ${COLOR[f.level]}`}>{f.level === 'ok' ? `J−${f.days}` : f.label.split(':')[0]}</span>}
              </button>
            );
          })}
        </div>
      )}

      <div className="section-title">Que cuisiner avec ce que j’ai ?</div>
      {sugg.length ? (
        <div className="card list">
          {sugg.map((s) => (
            <RecipeLine key={s.recipe.id} recipe={s.recipe} right={<span className={`chip ${s.coverage >= 0.75 ? 'accent' : ''}`}>{s.have.length}/{s.have.length + s.missing.length}</span>} />
          ))}
        </div>
      ) : (
        <p className="small muted">Ajoute des produits pour obtenir des idées de recettes. Les produits dont la sécurité est incertaine (date dépassée) ne sont jamais proposés.</p>
      )}

      <button className="card pad row" style={{ marginTop: 16, width: '100%', textAlign: 'left' }} onClick={() => setTips(true)}>
        <span style={{ fontSize: 22 }}>🛡️</span>
        <div className="grow"><div style={{ fontWeight: 600 }}>Règles de conservation</div><div className="small muted">DLC, DDM, restes, décongélation</div></div>
        <Icon name="chevronR" size={18} />
      </button>

      {edit && <StockEditor item={edit} onClose={() => setEdit(null)} />}
      {tips && (
        <Sheet title="Conservation et sécurité" onClose={() => setTips(false)}>
          <div className="card list">{SAFETY_TIPS.map((x, i) => <div key={i} className="step" style={{ padding: '12px 14px' }}><span className="num">{i + 1}</span><span>{x}</span></div>)}</div>
          <p className="small muted" style={{ marginTop: 10 }}>{SAFETY_SOURCE}</p>
        </Sheet>
      )}
    </div>
  );
}

function StockEditor({ item, onClose }: { item: Partial<StockItem>; onClose: () => void }) {
  const d = useData();
  const [v, setV] = useState<Partial<StockItem>>(item);
  const [q, setQ] = useState('');
  const [del, setDel] = useState(false);
  const matches = q.length >= 2 ? d.ingredients.filter((i) => i.name.toLowerCase().includes(q.toLowerCase())).slice(0, 6) : [];
  const ing = v.ingredientId ? d.ings.get(v.ingredientId) : undefined;
  const valid = (v.name ?? '').trim() && (v.qty ?? 0) > 0;
  return (
    <Sheet title={item.id ? 'Modifier' : 'Ajouter au stock'} onClose={onClose}>
      <div className="stack">
        {!item.id && !v.leftover && (
          <>
            <div className="search"><Icon name="search" size={18} /><input className="input" placeholder="Chercher un ingrédient de la base…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            {matches.length > 0 && <div className="card list">{matches.map((m) => <button key={m.id} className="list-btn" onClick={() => { setV({ ...v, ingredientId: m.id, name: m.name, unit: m.unit, qty: m.unit === 'pc' ? 1 : m.unit === 'ml' ? 500 : 250, place: m.rayon === 'surgeles' ? 'congelateur' : ['epicerie', 'feculents'].includes(m.rayon) ? 'placard' : 'frigo', limitKind: ['epicerie', 'feculents', 'surgeles'].includes(m.rayon) ? 'DDM' : 'DLC' }); setQ(''); }}><span className="grow">{m.name}</span><span className="small muted">{m.rayon}</span></button>)}</div>}
            <div className="small muted">Un produit lié à la base est déduit automatiquement de la liste de courses.</div>
          </>
        )}
        <Field label="Nom"><input className="input" value={v.name ?? ''} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <div className="grid2">
          <Field label={v.leftover ? 'Portions' : 'Quantité'}><input className="input" inputMode="decimal" value={v.qty ?? ''} onChange={(e) => setV({ ...v, qty: Number(e.target.value.replace(',', '.')) || 0 })} /></Field>
          {!v.leftover && <Field label="Unité"><select className="input" value={v.unit} onChange={(e) => setV({ ...v, unit: e.target.value as Unit })}><option value="g">grammes</option><option value="ml">ml</option><option value="pc">pièce(s)</option></select></Field>}
        </div>
        {ing && v.unit !== ing.unit && <div className="small muted">Converti automatiquement ({ing.unit === 'pc' ? `1 pièce ≈ ${ing.gPerUnit} g` : `unité de la base : ${ing.unit}`}).</div>}
        <Field label="Rangement"><select className="input" value={v.place} onChange={(e) => setV({ ...v, place: e.target.value as StockPlace })}>{PLACES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></Field>
        <div className="grid2">
          <Field label="Date d’achat"><input className="input" type="date" value={v.bought ?? ''} onChange={(e) => setV({ ...v, bought: e.target.value })} /></Field>
          <Field label="Date limite"><input className="input" type="date" value={v.limit ?? ''} onChange={(e) => setV({ ...v, limit: e.target.value || undefined })} /></Field>
        </div>
        {!v.leftover && (
          <div className="segmented">
            {(['DLC', 'DDM'] as DateKind[]).map((k) => <button key={k} className={v.limitKind === k ? 'on' : ''} onClick={() => setV({ ...v, limitKind: k })}>{k === 'DLC' ? 'DLC « à consommer jusqu’au »' : 'DDM « de préférence avant »'}</button>)}
          </div>
        )}
        {v.leftover && <div className="banner"><Icon name="info" size={18} /><span>Restes : date limite calculée prudemment. Ne la repousse pas : en cas de doute, ne consomme pas.</span></div>}
        <button className="btn block" disabled={!valid} onClick={async () => { await A.saveStock(v as StockItem); toast('Enregistré'); onClose(); }}>Enregistrer</button>
        {item.id && <button className="btn ghost block" style={{ color: 'var(--danger)' }} onClick={() => setDel(true)}>{v.leftover ? 'Restes mangés / jetés' : 'Utilisé / retirer du stock'}</button>}
      </div>
      {del && <Confirm title="Retirer du stock ?" text={v.name ?? ''} confirmLabel="Retirer" onConfirm={async () => { await A.deleteStock(item.id!); onClose(); }} onClose={() => setDel(false)} />}
    </Sheet>
  );
}
